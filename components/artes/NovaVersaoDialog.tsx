"use client";

import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { createNovaVersao, type ArteDetail } from "@/lib/artes";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Upload, Loader2 } from "lucide-react";
import { validarTamanho } from "@/lib/uploadLimits";
import { cn } from "@/lib/utils";
import { ACCEPT_ARTE, FORMATOS_ACEITOS, formatoDoArquivo, rotuloDoArquivo } from "./wizard/helpers";

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  arte: ArteDetail;
  onCreated?: () => void; // refetch caller
};

/*
 * Um feedback como o detalhe da arte o entrega. O tipo sai do próprio
 * `ArteDetail` em vez de uma cópia local: se o formato do detalhe mudar,
 * este diálogo acompanha em vez de continuar lendo o formato antigo.
 */
type FeedbackDaArte = NonNullable<ArteDetail["feedbacks"]>[number];

function textoDoFeedback(feedback: FeedbackDaArte): string {
  const conteudo = typeof feedback?.conteudo === "string" ? feedback.conteudo.trim() : "";
  if (conteudo) return conteudo;
  // Feedback em áudio pode vir sem transcrição: dizer o que é, em vez de
  // uma linha em branco que parece defeito da tela.
  return feedback?.tipo === "AUDIO" ? "Feedback em áudio" : "(sem texto)";
}

function dataDoFeedback(feedback: FeedbackDaArte): string | null {
  if (!feedback?.criadoEm) return null;
  const data = new Date(feedback.criadoEm);
  return Number.isNaN(data.getTime()) ? null : data.toLocaleDateString("pt-BR");
}

export default function NovaVersaoDialog({
  open,
  onOpenChange,
  arte,
  onCreated,
}: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [novoNome, setNovoNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [feedbacksSelecionados, setFeedbacksSelecionados] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  /*
   * Os feedbacks que dá para marcar: os desta arte, sem repetidos, com os
   * ainda abertos primeiro — são eles que uma versão nova normalmente
   * atende. Os já resolvidos continuam na lista, marcados como resolvidos:
   * escondê-los faria a pessoa achar que o comentário sumiu, e vincular a
   * versão a um pedido já resolvido na mão continua sendo um registro
   * legítimo. Dentro de cada grupo, o mais recente primeiro.
   */
  const feedbacks = useMemo<FeedbackDaArte[]>(() => {
    const vistos = new Set<string>();
    const unicos = (arte?.feedbacks ?? []).filter((feedback) => {
      if (!feedback?.id || vistos.has(feedback.id)) return false;
      vistos.add(feedback.id);
      return true;
    });
    const quando = (feedback: FeedbackDaArte) => {
      const tempo = feedback?.criadoEm ? new Date(feedback.criadoEm).getTime() : NaN;
      return Number.isNaN(tempo) ? 0 : tempo;
    };
    return [...unicos].sort((a, b) => {
      const resolvidoA = a?.resolvidoEm ? 1 : 0;
      const resolvidoB = b?.resolvidoEm ? 1 : 0;
      return resolvidoA - resolvidoB || quando(b) - quando(a);
    });
  }, [arte?.feedbacks]);

  /*
   * A seleção na ordem da lista, e só com ids que continuam nesta arte.
   * Se o detalhe recarregar com outra arte enquanto o diálogo está aberto,
   * id da arte anterior não viaja junto — e, se viajar, o servidor o
   * descarta sem travar o upload.
   */
  const feedbackIdsSelecionados = useMemo(
    () => feedbacks.filter((f) => feedbacksSelecionados.has(f.id)).map((f) => f.id),
    [feedbacks, feedbacksSelecionados],
  );

  const nomeSugerido = useMemo(() => {
    if (!arte?.nome) return "";
    // ex: "Peça Final v2" → "Peça Final v<next>"
    const m = arte.nome.match(/v(\d+)\s*$/i);
    if (m) {
      const n = Number(m[1] || "0") + 1;
      return arte.nome.replace(/v(\d+)\s*$/i, `v${n}`);
    }
    // ex: "Peça Final" → "Peça Final v<next>"
    return `${arte.nome} v${(arte?.versao ?? 1) + 1}`;
  }, [arte?.nome, arte?.versao]);

  function resetState() {
    setFile(null);
    setNovoNome("");
    setDescricao("");
    setFeedbacksSelecionados(new Set());
    setSubmitting(false);
    setProgress(0);
    if (inputRef.current) inputRef.current.value = "";
  }

  function fechar() {
    onOpenChange(false);
    resetState();
  }

  function alternarFeedback(id: string, marcado: boolean) {
    setFeedbacksSelecionados((atual) => {
      const proximo = new Set(atual);
      if (marcado) proximo.add(id);
      else proximo.delete(id);
      return proximo;
    });
  }

  async function handleSubmit() {
    if (!file) {
      toast.error("Selecione um arquivo.");
      return;
    }
    // Este diálogo não checava tamanho nenhum: o arquivo subia inteiro para
    // descobrir no fim que o servidor recusava.
    if (!formatoDoArquivo(file)) {
      toast.error(`Você selecionou ${rotuloDoArquivo(file)}, que não é um formato aceito. Aceitos: ${FORMATOS_ACEITOS}.`);
      return;
    }
    const erroTamanho = await validarTamanho(file);
    if (erroTamanho) {
      toast.error(erroTamanho);
      return;
    }
    try {
      setSubmitting(true);
      setProgress(0);
      const mime = file.type || undefined;

      await createNovaVersao({
        arteId: arte.id,
        descricao: descricao.trim() || undefined,
        file,
        mime,
        novoNomeOpcional: novoNome?.trim() ? novoNome.trim() : undefined,
        // Opcional: nenhuma seleção, nenhum campo — o upload não depende
        // de a pessoa ter marcado feedback algum.
        feedbackIds: feedbackIdsSelecionados.length ? feedbackIdsSelecionados : undefined,
        // 99 e não 100: o arquivo terminou de subir, mas o servidor ainda está
        // gravando no R2 e respondendo. Cravar 100 aqui mostraria "concluído"
        // com a requisição em andamento.
        onProgress: (pct) => setProgress(Math.min(pct, 99)),
      });

      setProgress(100);
      toast.success("Nova versão criada com sucesso.");
      onOpenChange(false);
      resetState();
      onCreated?.();
    } catch (e: any) {
      toast.error(e?.message || "Erro ao criar nova versão.");
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (!v) resetState();
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Nova versão</DialogTitle>
          <DialogDescription>
            Envie o arquivo atualizado. A numeração avança e as versões anteriores
            continuam disponíveis no histórico.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-2">
            <Label htmlFor="nova-versao-arquivo">Arquivo</Label>
            <Input
              id="nova-versao-arquivo"
              ref={inputRef}
              type="file"
              accept={ACCEPT_ARTE}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              disabled={submitting}
            />
            <p className="text-xs text-muted-foreground">
              Arquivo atual: <span className="font-mono">v{arte.versao}</span>
            </p>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="nova-versao-nome">Novo nome (opcional)</Label>
            <Input
              id="nova-versao-nome"
              placeholder={nomeSugerido}
              value={novoNome}
              onChange={(e) => setNovoNome(e.target.value)}
              disabled={submitting}
            />
            <p className="text-xs text-muted-foreground">
              Se você não preencher, o nome atual será mantido ({arte.nome}).
            </p>
          </div>

          <div className="grid gap-2">
            <Label id="nova-versao-feedbacks-label">
              Quais feedbacks essa versão atende? (opcional)
            </Label>
            {feedbacks.length === 0 ? (
              <p className="stitched relative rounded-[var(--radius)] border border-dashed bg-card px-3 py-2.5 text-sm font-semibold text-muted-foreground">
                Nenhum feedback registrado nesta arte ainda.
              </p>
            ) : (
              <>
                <ul
                  aria-labelledby="nova-versao-feedbacks-label"
                  className="stitched relative max-h-48 space-y-2 overflow-y-auto rounded-[var(--radius)] border bg-card p-2"
                >
                  {feedbacks.map((feedback) => {
                    const selecionado = feedbacksSelecionados.has(feedback.id);
                    const resolvido = Boolean(feedback.resolvidoEm);
                    const autor = feedback.autor?.nome?.trim() || "—";
                    const texto = textoDoFeedback(feedback);
                    const data = dataDoFeedback(feedback);
                    const checkboxId = `nova-versao-feedback-${feedback.id}`;
                    return (
                      <li key={feedback.id}>
                        <div
                          className={cn(
                            "flex items-start gap-3 rounded-2xl border border-dashed p-3 transition-colors",
                            selecionado
                              ? "border-lilac-deep/60 bg-lilac-soft/70 shadow-sticker-sm"
                              : "hover:bg-lilac-soft/40",
                            resolvido && !selecionado && "opacity-70",
                            submitting && "opacity-60",
                          )}
                        >
                          <Checkbox
                            id={checkboxId}
                            checked={selecionado}
                            onCheckedChange={(v) => alternarFeedback(feedback.id, v === true)}
                            disabled={submitting}
                            aria-label={`Atender feedback de ${autor}: ${texto}`}
                            className="mt-0.5 size-5 rounded-md border-lilac-deep/50 bg-card data-[state=checked]:border-lilac-deep data-[state=checked]:bg-lilac-deep"
                          />
                          <label
                            htmlFor={checkboxId}
                            className={cn(
                              "min-w-0 flex-1",
                              submitting ? "cursor-not-allowed" : "cursor-pointer",
                            )}
                          >
                            <span
                              title={texto}
                              className="line-clamp-2 break-words text-sm font-semibold"
                            >
                              {texto}
                            </span>
                            <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                              <span className="font-bold">{autor}</span>
                              {feedback.versaoNumero != null && (
                                <Badge variant="lilac" className="h-5 px-2 text-[10px]">
                                  v{feedback.versaoNumero}
                                </Badge>
                              )}
                              {data && <span>{data}</span>}
                              {feedback.parentId && (
                                <Badge variant="neutral" className="h-5 px-2 text-[10px]">
                                  resposta
                                </Badge>
                              )}
                              {resolvido && (
                                <Badge variant="mint" className="h-5 px-2 text-[10px]">
                                  Resolvido
                                </Badge>
                              )}
                            </span>
                          </label>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <p className="text-xs text-muted-foreground">
                  {feedbackIdsSelecionados.length
                    ? `${feedbackIdsSelecionados.length} ${feedbackIdsSelecionados.length === 1 ? "feedback selecionado" : "feedbacks selecionados"} — ${feedbackIdsSelecionados.length === 1 ? "ele fica" : "eles ficam"} vinculado${feedbackIdsSelecionados.length === 1 ? "" : "s"} a esta versão.`
                    : "Marque os pedidos que esta versão resolve. Sem marcar nenhum, a versão sobe do mesmo jeito."}
                </p>
              </>
            )}
          </div>

          <div className="grid gap-2">
            <Label htmlFor="resumo-versao">O que mudou nesta versão?</Label>
            <Textarea id="resumo-versao" value={descricao} onChange={e => setDescricao(e.target.value)} disabled={submitting} placeholder="Ex.: Aumentei o logo e ajustei o contraste do fundo." />
            <p className="text-xs text-muted-foreground">Opcional. O cliente verá este resumo ao abrir a versão.</p>
          </div>

          {submitting && (
            <div className="grid gap-2">
              <Label>Enviando</Label>
              <Progress value={progress} />
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="sticker-ghost" onClick={fechar} disabled={submitting}>
            Cancelar
          </Button>
          <Button variant="sticker" onClick={handleSubmit} disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Enviando...
              </>
            ) : (
              <>
                <Upload className="h-4 w-4 mr-2" />
                Criar nova versão
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
