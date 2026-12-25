"use client";
import AdminOnly from '@/components/layout/AdminOnly';

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  buscarArteDetail,
  type ArteDetail,
  type AprovacaoDaArte,
  type FeedbackDaArte,
  type TarefaDaArte,
  deleteArteById,
} from "@/lib/artes";
import { getArtePreviewUrls, getArteDownloadUrl } from "@/lib/storage";
import { statusLabel as tarefaStatusLabel, prioridadeLabel, formatDateBR } from "@/lib/tarefas";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import Mascot from "@/components/atoms/Mascot";
import StickerButton from "@/components/atoms/StickerButton";
import ErroDeConsulta from "@/components/layout/ErroDeConsulta";
import SeloLicenca from "@/components/licenca/SeloLicenca";
import { fraseDeRodadas, passouDoCombinado } from "@/lib/artes";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import {
  Loader2, Download, Trash2, PlusCircle,
  CheckCircle2, CalendarClock, UserRound,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";

import NovaVersaoDialog from "./NovaVersaoDialog";
import VersoesList from "./VersoesList";

type TabKey = "resumo" | "feedbacks" | "tarefas" | "aprovacoes" | "versoes";

const fmtData = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString("pt-BR") : "—";
const fmtDataHora = (d?: string | null) =>
  d
    ? new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })
    : "—";

/*
 * Status da arte no sistema de pills (#197): manteiga espera, rosa aprovou,
 * lilás pede ajuste — o mesmo vocabulário das aprovações abaixo, para a
 * designer não reaprender a cor a cada aba.
 */
function StatusArtePill({ status }: { status?: string }) {
  const map: Record<string, { variant: "butter" | "pink" | "lilac" | "sky"; label: string }> = {
    EM_ANALISE: { variant: "butter", label: "Em análise" },
    APROVADO: { variant: "pink", label: "Aprovado ♡" },
    REJEITADO: { variant: "lilac", label: "Ajustes pedidos" },
    REVISAO: { variant: "sky", label: "Em revisão" },
  };
  const conf = (status && map[status]) || { variant: "butter" as const, label: status ?? "—" };
  return (
    <Badge variant={conf.variant} className="gap-1.5">
      <span aria-hidden className="size-1.5 rounded-full bg-current opacity-60" />
      {conf.label}
    </Badge>
  );
}

/** Contadorzinho na aba: quantos itens esperam do outro lado. */
function Contador({ n }: { n: number }) {
  if (!n) return null;
  return (
    <span
      aria-label={`${n} ${n === 1 ? "item" : "itens"}`}
      className="grid min-w-5 place-items-center rounded-full bg-lilac-soft px-1 text-[11px] font-extrabold leading-5 text-ink"
    >
      {n}
    </span>
  );
}

/*
 * Vazio honesto de aba: a mascote dorme, o texto diz o que falta — sem
 * fingir que é erro, e sem o cinza tracejado que lê como defeito.
 */
function VazioDaAba({ titulo, descricao }: { titulo: string; descricao: string }) {
  return (
    <div className="paper-grid stitched relative grid place-items-center rounded-[var(--radius)] border border-border bg-lilac-soft/40 px-6 py-8 text-center">
      <Mascot pose="dormindo" size={110} decorative />
      <h3 className="mt-1 font-display text-lg font-semibold">{titulo}</h3>
      <p className="mt-1 max-w-sm text-sm font-semibold text-muted-foreground">{descricao}</p>
    </div>
  );
}

function CarregandoAba({ rotulo }: { rotulo: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground" role="status">
      <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
      {rotulo}
    </div>
  );
}

/*
 * Feedback como balãozinho de conversa costurado: quem falou, em qual versão,
 * e se já foi resolvido. Resposta (parentId) entra recuada, como conversa.
 */
function FeedbackCard({ feedback }: { feedback: FeedbackDaArte }) {
  const resolvido = Boolean(feedback.resolvidoEm);
  return (
    <article
      className={cn(
        "stitched relative rounded-[var(--radius)] border border-border bg-card px-5 py-4 shadow-card",
        feedback.parentId && "ml-6",
      )}
    >
      <header className="flex flex-wrap items-center gap-2">
        <span className="font-display text-sm font-semibold">
          {feedback.autor?.nome ?? "Alguém"}
        </span>
        <span className="text-xs font-semibold text-muted-foreground">
          {fmtDataHora(feedback.criadoEm)}
        </span>
        <span className="ml-auto flex flex-wrap items-center gap-1.5">
          {feedback.versaoNumero != null && (
            <Badge variant="neutral">v{feedback.versaoNumero}</Badge>
          )}
          {resolvido ? (
            <Badge variant="mint" className="gap-1">
              <CheckCircle2 aria-hidden /> Resolvido
            </Badge>
          ) : (
            <Badge variant="butter">Em aberto</Badge>
          )}
        </span>
      </header>
      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{feedback.conteudo}</p>
      {resolvido && (
        <p className="mt-2 text-xs font-semibold text-muted-foreground">
          Resolvido em {fmtData(feedback.resolvidoEm)}
        </p>
      )}
    </article>
  );
}

const TAREFA_STATUS: Record<string, "butter" | "sky" | "mint" | "neutral"> = {
  PENDENTE: "butter",
  EM_ANDAMENTO: "sky",
  CONCLUIDA: "mint",
  CANCELADA: "neutral",
};
const TAREFA_PRIORIDADE: Record<string, "pink" | "lilac" | "neutral"> = {
  ALTA: "pink",
  MEDIA: "lilac",
  BAIXA: "neutral",
};

function TarefaCard({ tarefa }: { tarefa: TarefaDaArte }) {
  return (
    <article className="stitched relative rounded-[var(--radius)] border border-border bg-card px-5 py-4 shadow-card">
      <header className="flex flex-wrap items-start gap-2">
        <h4 className="min-w-0 flex-1 font-display text-sm font-semibold">{tarefa.titulo}</h4>
        <span className="flex shrink-0 flex-wrap items-center gap-1.5">
          {tarefa.status && (
            <Badge variant={TAREFA_STATUS[tarefa.status] ?? "neutral"}>
              {tarefaStatusLabel[tarefa.status] ?? tarefa.status}
            </Badge>
          )}
          {tarefa.prioridade && (
            <Badge variant={TAREFA_PRIORIDADE[tarefa.prioridade] ?? "neutral"}>
              {prioridadeLabel[tarefa.prioridade] ?? tarefa.prioridade}
            </Badge>
          )}
        </span>
      </header>
      {tarefa.descricao && (
        <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
          {tarefa.descricao}
        </p>
      )}
      <footer className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <CalendarClock className="h-3.5 w-3.5" aria-hidden />
          {tarefa.prazo ? `Prazo: ${formatDateBR(tarefa.prazo)}` : "Sem prazo"}
        </span>
        {tarefa.responsavel?.nome && (
          <span className="inline-flex items-center gap-1">
            <UserRound className="h-3.5 w-3.5" aria-hidden />
            {tarefa.responsavel.nome}
          </span>
        )}
      </footer>
    </article>
  );
}

/*
 * Aprovação no vocabulário combinado: Pendente manteiga (esperando), Aprovado
 * rosa (o sim), Ajustes lilás (voltou para a designer — não é um "não" seco).
 */
function AprovacaoCard({ aprovacao }: { aprovacao: AprovacaoDaArte }) {
  const conf =
    aprovacao.status === "APROVADO"
      ? { variant: "pink" as const, label: "Aprovado ♡" }
      : aprovacao.status === "REJEITADO"
        ? { variant: "lilac" as const, label: "Ajustes pedidos" }
        : { variant: "butter" as const, label: "Pendente" };
  return (
    <article className="stitched relative rounded-[var(--radius)] border border-border bg-card px-5 py-4 shadow-card">
      <header className="flex flex-wrap items-center gap-2">
        <Badge variant={conf.variant} className="gap-1.5">
          <span aria-hidden className="size-1.5 rounded-full bg-current opacity-60" />
          {conf.label}
        </Badge>
        {aprovacao.versaoNumero != null && (
          <Badge variant="neutral">v{aprovacao.versaoNumero}</Badge>
        )}
        <span className="ml-auto text-xs font-semibold text-muted-foreground">
          {aprovacao.decididoEm
            ? `Decidido em ${fmtDataHora(aprovacao.decididoEm)}`
            : `Pedido em ${fmtData(aprovacao.criadoEm)}`}
        </span>
      </header>
      {aprovacao.comentario && (
        <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{aprovacao.comentario}</p>
      )}
      <footer className="mt-2 text-xs font-semibold text-muted-foreground">
        {aprovacao.aprovador?.nome
          ? `${aprovacao.status === "PENDENTE" ? "Aguardando" : "Decisão de"} ${aprovacao.aprovador.nome}`
          : "Aprovador não informado"}
        {aprovacao.decididoEm && aprovacao.criadoEm
          ? ` • pedido em ${fmtData(aprovacao.criadoEm)}`
          : null}
      </footer>
    </article>
  );
}

export function ArteQuickLookSheet({
  open,
  onOpenChange,
  arteId,
  defaultTab = "resumo",
  onCreateTask,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  arteId: string | null;
  defaultTab?: TabKey;
  onCreateTask?: (arteId: string) => void;
}) {
  const router = useRouter();

  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState(false);
  const [detail, setDetail] = useState<ArteDetail | null>(null);

  // preview & download
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);

  // excluir
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // nova versão
  const [novaVersaoOpen, setNovaVersaoOpen] = useState(false);

  /*
   * Erro e vazio são coisas diferentes: a consulta que falha mostra o erro
   * com "tentar novamente"; a que volta sem itens mostra o vazio de cada aba.
   * Antes o erro era engolido no lib e os dois viravam o mesmo texto.
   */
  const carregar = useCallback(async () => {
    if (!arteId) return;
    setLoading(true);
    setErro(false);
    try {
      const data = await buscarArteDetail(arteId);
      setDetail(data);
      if (data.arquivo) {
        const { previewUrl } = await getArtePreviewUrls(data.arquivo);
        setPreviewUrl(previewUrl ?? null);
        const dl = await getArteDownloadUrl(data.arquivo);
        setDownloadUrl(dl ?? null);
      }
    } catch {
      setDetail(null);
      setErro(true);
    } finally {
      setLoading(false);
    }
  }, [arteId]);

  useEffect(() => {
    if (!open || !arteId) return;
    setDetail(null);
    setPreviewUrl(null);
    setDownloadUrl(null);
    void carregar();
  }, [open, arteId, carregar]);

  const tabsKey = useMemo(
    () => `${arteId ?? "none"}:${defaultTab}`,
    [arteId, defaultTab]
  );

  // A trilha de abas rola no celular; a ativa não pode nascer fora da vista.
  const trilhaRef = useRef<HTMLDivElement>(null);
  const trazerAtiva = useCallback(() => {
    trilhaRef.current
      ?.querySelector<HTMLElement>('[data-state="active"]')
      ?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, []);
  useEffect(() => {
    if (detail) trazerAtiva();
  }, [detail, trazerAtiva]);

  async function reallyDelete() {
    if (!detail?.id) return;
    try {
      setDeleting(true);
      await deleteArteById(detail.id, { storageMode: "all" });
      toast.success("Arte excluída.");
      onOpenChange(false);
      router.refresh?.();
    } catch (e: any) {
      toast.error(e?.message || "Erro ao excluir a arte.");
    } finally {
      setDeleting(false);
    }
  }

  // Renderiza o preview conforme o tipo
  function PreviewBlock() {
    const tipo = detail?.tipo ?? "";
    const isImg = tipo.startsWith("image/");
    const isVideo = tipo.startsWith("video/");
    const isAudio = tipo.startsWith("audio/");
    const isPdf = tipo === "application/pdf";

    if (isImg && previewUrl) {
      return (
        <div className="aspect-video overflow-hidden rounded-[var(--radius)] border border-border bg-canvas">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewUrl}
            alt={detail?.nome ?? "preview"}
            className="h-full w-full object-contain"
          />
        </div>
      );
    }

    if (isVideo && previewUrl) {
      return (
        <div className="aspect-video overflow-hidden rounded-[var(--radius)] border border-border bg-black">
          <video src={previewUrl} controls className="h-full w-full" />
        </div>
      );
    }

    if (isAudio && previewUrl) {
      return (
        <div className="flex items-center justify-between rounded-[var(--radius)] border border-border p-4">
          <div className="text-sm">
            {detail?.nome ?? "Áudio"}
            <div className="text-xs text-muted-foreground">{detail?.tipo}</div>
          </div>
          <audio src={previewUrl} controls className="w-2/3" />
        </div>
      );
    }

    if (isPdf && previewUrl) {
      return (
        <div className="aspect-video overflow-hidden rounded-[var(--radius)] border border-border bg-canvas">
          <iframe src={previewUrl} className="h-full w-full" title={detail?.nome ?? "PDF"} />
        </div>
      );
    }

    return (
      <div className="grid aspect-video place-items-center rounded-[var(--radius)] border border-dashed border-border bg-lilac-soft/40 text-sm font-semibold text-muted-foreground">
        {downloadUrl ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.open(downloadUrl!, "_blank")}
          >
            <Download className="mr-2 h-4 w-4" />
            Baixar arquivo
          </Button>
        ) : (
          "Sem preview disponível"
        )}
      </div>
    );
  }

  const feedbacks = detail?.feedbacks ?? [];
  const tarefas = detail?.tarefas ?? [];
  const aprovacoes = detail?.aprovacoes ?? [];

  const triggerCls =
    "aba-adesivo shrink-0 whitespace-nowrap rounded-full px-3 py-2 font-display text-sm font-semibold transition-all data-[state=inactive]:text-muted-foreground hover:bg-lilac-soft hover:text-ink";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {/* w-[560px] sozinho estourava o celular: largura cheia até sm. */}
      <SheetContent side="right" className="flex w-full max-w-[100vw] flex-col gap-0 p-0 sm:w-[560px]">
        <SheetHeader className="px-6 pt-6 text-left">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <SheetTitle className="font-display text-xl font-semibold leading-tight">
                {detail?.nome ?? (loading ? "Carregando…" : erro ? "Arte" : "—")}
              </SheetTitle>
              {detail ? (
                <p className="mt-1 truncate text-sm font-semibold text-muted-foreground">
                  {detail.projeto?.nome ?? "Projeto —"} •{" "}
                  {detail.projeto?.cliente?.nome ?? "Cliente —"}
                </p>
              ) : null}
            </div>
            {detail && (
              <div className="flex shrink-0 flex-wrap gap-2">
                <StickerButton size="sm" onClick={() => setNovaVersaoOpen(true)}>
                  <PlusCircle aria-hidden /> Nova versão
                </StickerButton>
                {/*
                  Excluir continua destrutivo, mas sem o bloco vermelho
                  gritando ao lado da ação principal: contorno rosa pastel,
                  que só esquenta no hover. A confirmação segue igual.
                */}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmOpen(true)}
                  disabled={deleting}
                  className="border-pink bg-pink-soft/50 text-[#a63d63] hover:bg-pink-soft hover:text-[#8f2f52] dark:text-pink dark:hover:text-pink"
                >
                  <Trash2 aria-hidden />
                  Excluir
                </Button>
              </div>
            )}
          </div>
        </SheetHeader>

        {loading && !detail ? (
          <div className="px-6 py-6">
            <CarregandoAba rotulo="Carregando a arte…" />
          </div>
        ) : erro ? (
          <div className="px-6 py-6">
            <ErroDeConsulta
              mensagem="Não foi possível carregar os detalhes desta arte."
              tentar={() => void carregar()}
            />
          </div>
        ) : detail ? (
          <Tabs
            key={tabsKey}
            defaultValue={defaultTab}
            onValueChange={trazerAtiva}
            className="flex min-h-0 flex-1 flex-col"
          >
            {/* Trilha pill igual à da tela do projeto: ativa é adesivo rosa. */}
            <div className="px-6 pt-4">
              <div
                ref={trilhaRef}
                className="rounded-full border border-border bg-card/90 shadow-sticker-sm"
              >
                <TabsList className="flex h-auto w-full items-center justify-start gap-1 overflow-x-auto bg-transparent p-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  <TabsTrigger value="resumo" className={triggerCls}>Resumo</TabsTrigger>
                  <TabsTrigger value="feedbacks" className={triggerCls}>
                    Feedbacks <Contador n={feedbacks.length} />
                  </TabsTrigger>
                  <TabsTrigger value="tarefas" className={triggerCls}>
                    Tarefas <Contador n={tarefas.length} />
                  </TabsTrigger>
                  <TabsTrigger value="aprovacoes" className={triggerCls}>
                    Aprovações <Contador n={aprovacoes.length} />
                  </TabsTrigger>
                  <TabsTrigger value="versoes" className={triggerCls}>Versões</TabsTrigger>
                </TabsList>
              </div>
            </div>

            <ScrollArea className="min-h-0 flex-1">
              <div className="min-w-0 px-6 py-6">
                <TabsContent value="resumo" className="mt-0 space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusArtePill status={detail.status} />
                    <Badge variant="neutral">v{detail.versao ?? 1}</Badge>
                    {detail.tipo && <Badge variant="neutral">{detail.tipo}</Badge>}
                  </div>

                  {/* Cláusula 7.1: a peça carrega o próprio estado de licença.
                      Some sozinho quando o projeto não tem fatura. */}
                  <AdminOnly><SeloLicenca licenca={detail.licenca} /></AdminOnly>

                  {/*
                    Cláusula 3.2, na peça. O número existia no banco desde que
                    `versaoNumero` passou a ser carimbado, e nenhuma tela o
                    somava: as duas partes combinavam "3 rodadas" e nenhuma
                    conseguia dizer em qual estava.

                    Passar do combinado não é erro — a 3.3 manda orçar à parte.
                    Por isso o aviso informa em vez de bloquear: quem decide
                    cobrar a rodada extra é o designer, não a tela.
                  */}
                  {detail.rodadas ? (
                    <div
                      className={cn(
                        'rounded-[var(--radius)] border px-4 py-3 text-sm',
                        passouDoCombinado(detail.rodadas)
                          ? 'border-butter bg-butter-soft/60'
                          : 'border-border bg-lilac-soft/40',
                      )}
                    >
                      <span className="font-semibold">{fraseDeRodadas(detail.rodadas)}</span>
                      {passouDoCombinado(detail.rodadas) ? (
                        <span className="text-muted-foreground">
                          {' '}
                          — as excedentes são orçadas à parte.
                        </span>
                      ) : null}
                      {detail.rodadas.semVersao > 0 ? (
                        /*
                          Comentários anteriores ao carimbo de versão. Ficam
                          fora da conta e são declarados: atribuí-los por data
                          daria um palpite indistinguível de um registro, e este
                          número vira argumento em disputa.
                        */
                        <p className="mt-1 text-xs text-muted-foreground">
                          {detail.rodadas.semVersao}{' '}
                          {detail.rodadas.semVersao === 1
                            ? 'comentário antigo sem versão registrada não entra na conta.'
                            : 'comentários antigos sem versão registrada não entram na conta.'}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {detail.descricao ? (
                    <p className="text-sm leading-relaxed text-muted-foreground">{detail.descricao}</p>
                  ) : null}

                  <dl className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Autor</dt>
                      <dd className="mt-0.5 font-semibold">{detail.autor?.nome ?? "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Projeto</dt>
                      <dd className="mt-0.5 font-semibold">{detail.projeto?.nome ?? "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Cliente</dt>
                      <dd className="mt-0.5 font-semibold">{detail.projeto?.cliente?.nome ?? "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Criado em</dt>
                      <dd className="mt-0.5 font-semibold">{fmtData(detail.criado_em)}</dd>
                    </div>
                  </dl>

                  <PreviewBlock />
                </TabsContent>

                <TabsContent value="feedbacks" className="mt-0">
                  {loading ? (
                    <CarregandoAba rotulo="Carregando feedbacks…" />
                  ) : feedbacks.length === 0 ? (
                    <VazioDaAba
                      titulo="Nenhum feedback ainda"
                      descricao="Quando o cliente comentar nesta arte, a conversa aparece aqui — com a versão comentada e o que já foi resolvido."
                    />
                  ) : (
                    <div className="space-y-3">
                      {feedbacks.map((f) => (
                        <FeedbackCard key={f.id} feedback={f} />
                      ))}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="tarefas" className="mt-0">
                  {loading ? (
                    <CarregandoAba rotulo="Carregando tarefas…" />
                  ) : tarefas.length === 0 ? (
                    <div className="space-y-3">
                      <VazioDaAba
                        titulo="Nenhuma tarefa neste projeto"
                        descricao="As tarefas do projeto desta arte aparecem aqui, com prazo e responsável."
                      />
                      {onCreateTask && (
                        <Button variant="outline" size="sm" onClick={() => onCreateTask(detail.id)}>
                          <PlusCircle aria-hidden /> Nova tarefa
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {tarefas.map((t) => (
                        <TarefaCard key={t.id} tarefa={t} />
                      ))}
                      {onCreateTask && (
                        <Button variant="outline" size="sm" onClick={() => onCreateTask(detail.id)}>
                          <PlusCircle aria-hidden /> Nova tarefa
                        </Button>
                      )}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="aprovacoes" className="mt-0">
                  {loading ? (
                    <CarregandoAba rotulo="Carregando aprovações…" />
                  ) : aprovacoes.length === 0 ? (
                    <VazioDaAba
                      titulo="Nenhuma aprovação pedida ainda"
                      descricao="Quando uma versão for enviada para aprovação, a decisão — e o comentário de quem decidiu — fica registrada aqui."
                    />
                  ) : (
                    <div className="space-y-3">
                      {aprovacoes.map((a) => (
                        <AprovacaoCard key={a.id} aprovacao={a} />
                      ))}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="versoes" className="mt-0">
                  <VersoesList arteId={detail.id} />
                </TabsContent>
              </div>
            </ScrollArea>
          </Tabs>
        ) : (
          <div className="px-6 py-6">
            <VazioDaAba
              titulo="Nada para mostrar"
              descricao="Abra uma arte para ver o resumo, os feedbacks e as versões dela."
            />
          </div>
        )}
      </SheetContent>

      {/* Confirm delete */}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir arte?</AlertDialogTitle>
            <AlertDialogDescription>
              Essa ação não pode ser desfeita. Vai excluir a arte, feedbacks,
              aprovações e versões relacionadas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={reallyDelete} disabled={deleting}>
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Nova versão */}
      {detail && (
        <NovaVersaoDialog
          open={novaVersaoOpen}
          onOpenChange={setNovaVersaoOpen}
          arte={detail}
          onCreated={() => {
            toast.success("Nova versão criada");
            router.refresh();
          }}
        />
      )}
    </Sheet>
  );
}
