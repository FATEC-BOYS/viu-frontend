"use client";

import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { createNovaVersao, type ArteDetail } from "@/lib/artes";
import { Button } from "@/components/ui/button";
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
import { ACCEPT_ARTE, FORMATOS_ACEITOS, formatoDoArquivo, rotuloDoArquivo } from "./wizard/helpers";

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  arte: ArteDetail;
  onCreated?: () => void; // refetch caller
};

export default function NovaVersaoDialog({
  open,
  onOpenChange,
  arte,
  onCreated,
}: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [novoNome, setNovoNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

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
    setSubmitting(false);
    setProgress(0);
    if (inputRef.current) inputRef.current.value = "";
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
      <DialogContent className="sm:max-w-lg">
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
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancelar
          </Button>
          <Button onClick={handleSubmit} disabled={submitting}>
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
