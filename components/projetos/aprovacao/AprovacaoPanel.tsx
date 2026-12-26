"use client";

import Thumb from "@/components/layout/Thumb";
import { formatarDia } from '@/lib/diaDeCalendario';
import StickerButton from "@/components/atoms/StickerButton";
import EmptyState from "@/components/molecules/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useState } from "react";
import { BellRing, Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export type AprovadorChip = {
  id: string;
  nome: string;
  avatar?: string | null;
  status: "APROVADO" | "PENDENTE" | "REJEITADO";
  prazo?: string | null; // ISO limite para aprovar
  comentario?: string | null;
};

export type AprovacaoArteRow = {
  aprovacaoId: string;              // id do registro de aprovação ativo (por arte / versão)
  arteId: string;
  arteNome: string;
  versaoAtual: number;
  status: "EM_ANALISE" | "APROVADO" | "REJEITADO" | "PENDENTE";
  criadoEm: string;                 // quando a aprovação foi aberta
  previewUrl?: string | null;
  aprovadores: AprovadorChip[];
};

export type AprovacaoPainel = {
  items: AprovacaoArteRow[];
};

export default function AprovacaoPanel({
  painel,
  onLembrar,
  acoes,
}: {
  painel: AprovacaoPainel;
  onLembrar: (aprovacaoId: string) => Promise<void> | void;
  /** Gatilho do designer. Sem ele o painel só consegue mostrar o que já existe. */
  acoes?: React.ReactNode;
}) {
  const items = painel.items ?? [];
  // Estado por aprovação: sem isto o clique não dizia nada e a designer não
  // sabia se o lembrete tinha saído (o backend notifica, mas em silêncio).
  const [lembrete, setLembrete] = useState<Record<string, "enviando" | "enviado">>({});
  async function lembrar(aprovacaoId: string) {
    if (lembrete[aprovacaoId]) return;
    setLembrete((m) => ({ ...m, [aprovacaoId]: "enviando" }));
    try {
      await onLembrar(aprovacaoId);
      setLembrete((m) => ({ ...m, [aprovacaoId]: "enviado" }));
    } catch {
      // O toast de erro é de quem chama; aqui o botão volta a ficar clicável.
      setLembrete((m) => { const n = { ...m }; delete n[aprovacaoId]; return n; });
    }
  }

  return (
    <div className="space-y-4">
      {acoes && <div className="flex justify-end">{acoes}</div>}

      {/*
        Uma borda para a lista, com fio entre as artes.

        Eram dois cartões lado a lado numa grade `md:grid-cols-2`, e o conteúdo
        saía cortado: "Pend…" no lugar de "Pendente", "Enviar lemb…" no lugar
        do botão. A causa é a de sempre — uma faixa `1fr` nasce com
        `min-width: auto` e se recusa a encolher abaixo do conteúdo, então ela
        crescia para fora do cartão e o `overflow-hidden` do cartão cortava.
        A correção não é mais largura: é `min-w-0` em quem precisa encolher,
        e aqui ela vem por construção.
      */}
      {items.length > 0 && (
        <ul className="stitched relative divide-y divide-dashed rounded-[var(--radius)] border bg-card shadow-card">
          {items.map((it) => {
            const pendentes = it.aprovadores.filter((a) => a.status === "PENDENTE");
            const rejeitados = it.aprovadores.filter((a) => a.status === "REJEITADO").length;
            const aprovado = it.status === "APROVADO";
            const desde = new Date(it.criadoEm).toLocaleDateString("pt-BR");
            const recado =
              rejeitados > 0
                ? "Ajustes pedidos — os comentários estão na arte."
                : pendentes.length > 0
                  ? pendentes.length === 1
                    ? `esperando ${pendentes[0].nome} desde ${desde}`
                    : `esperando ${pendentes.length} pessoas desde ${desde}`
                  : aprovado
                    ? `aprovada em ${desde}`
                    : "ninguém foi convidado para aprovar ainda";

            return (
              <li key={it.aprovacaoId} className="flex items-center gap-3 px-3 py-3 max-sm:flex-wrap">
                {/* Ver ArtesDenseList: `<Image>` cru derruba a página em host não
                    declarado; `Thumb` transforma a falha em ícone. */}
                <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl bg-canvas shadow-sticker-sm ring-2 ring-white dark:ring-white/20">
                  <Thumb src={it.previewUrl} alt={it.arteNome} sizes="48px" iconClassName="h-4 w-4" />
                </div>

                <div className="min-w-0 flex-1 max-sm:basis-[60%]">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="max-w-full truncate font-display font-semibold">{it.arteNome}</span>
                    {/*
                      Contornado, não preenchido. O verde sólido disputava o
                      destaque com "Solicitar aprovação", que é a ação da aba —
                      e um estado não compete com uma ação.
                    */}
                    <Badge variant={aprovado ? "pink" : rejeitados > 0 ? "lilac" : "butter"} className="shrink-0">
                      {aprovado ? "Aprovada ♡" : rejeitados > 0 ? "Ajustes pedidos" : "Pendente"}
                    </Badge>
                    <Badge variant="neutral" className="shrink-0">v{it.versaoAtual}</Badge>
                  </div>
                  <p className="truncate text-xs font-semibold text-muted-foreground">{recado}</p>
                </div>

                {/* O botão antes dos avatares, e não depois, para os avatares
                    ficarem na mesma coluna em toda linha: com o botão por
                    último, a linha sem pendência empurrava o seu avatar para a
                    borda e as duas listas não se alinhavam. */}
                {pendentes.length > 0 && (
                  <StickerButton
                    size="sm"
                    tone={lembrete[it.aprovacaoId] === "enviado" ? "mint" : "ghost"}
                    onClick={() => lembrar(it.aprovacaoId)}
                    disabled={Boolean(lembrete[it.aprovacaoId])}
                    aria-live="polite"
                    className="shrink-0 gap-1"
                  >
                    {lembrete[it.aprovacaoId] === "enviando" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                    ) : lembrete[it.aprovacaoId] === "enviado" ? (
                      <Check className="h-3.5 w-3.5" aria-hidden />
                    ) : (
                      <BellRing className="h-3.5 w-3.5" aria-hidden />
                    )}
                    {/* "Lembrar" sozinho lê como "lembrar-se de algo".
                        Quem clica aqui está cobrando outra pessoa. */}
                    {lembrete[it.aprovacaoId] === "enviando"
                      ? "Enviando…"
                      : lembrete[it.aprovacaoId] === "enviado"
                        ? "Lembrete enviado ♡"
                        : "Enviar lembrete"}
                  </StickerButton>
                )}

                <PilhaDeAprovadores aprovadores={it.aprovadores} />
              </li>
            );
          })}
        </ul>
      )}

      {/*
        Uma linha: "não há nada" não merece a maior caixa da tela.

        O texto depende de quem lê. "Solicite a aprovação de uma arte para o
        cliente decidir" é instrução para o designer, e era o que o CLIENTE
        lia — mandando-o fazer algo que o servidor recusa dele, e falando
        dele mesmo na terceira pessoa. `acoes` é a presença do botão, ou
        seja, exatamente "esta pessoa pode pedir": a mesma condição decide
        as duas coisas, então elas não têm como divergir.
      */}
      {!items.length && (
        <EmptyState
          title="Nenhuma arte em aprovação."
          description={acoes
            ? "Solicite a aprovação de uma arte para o cliente decidir. ♡"
            : "Quando o designer pedir uma decisão, ela aparece aqui. ♡"}
        />
      )}
    </div>
  );
}

/**
 * Quem tem que decidir, e em que pé cada um está.
 *
 * Era uma lista vertical dentro de um `ScrollArea` de 28 de altura, com um
 * chip por pessoa — o bloco mais alto do cartão para, no caso comum, dizer uma
 * linha. O anel da cor do estado carrega a mesma informação sem ocupar altura,
 * e o nome continua alcançável: fica no tooltip e no texto para leitor de tela.
 */
function PilhaDeAprovadores({ aprovadores }: { aprovadores: AprovadorChip[] }) {
  if (!aprovadores.length) {
    return <span className="shrink-0 text-xs text-muted-foreground">sem aprovadores</span>;
  }

  const ANEL: Record<AprovadorChip["status"], string> = {
    APROVADO: "ring-pink",
    REJEITADO: "ring-butter",
    PENDENTE: "ring-lilac",
  };
  const DITO: Record<AprovadorChip["status"], string> = {
    APROVADO: "aprovou",
    REJEITADO: "recusou",
    PENDENTE: "ainda não decidiu",
  };

  return (
    <TooltipProvider>
      <ul className="flex shrink-0 -space-x-1.5">
        {aprovadores.map((ap) => (
          <li key={ap.id}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Avatar className={cn("h-7 w-7 ring-2", ANEL[ap.status])}>
                  {ap.avatar ? (
                    <AvatarImage src={ap.avatar} alt="" />
                  ) : (
                    <AvatarFallback className="text-[10px]">
                      {ap.nome.slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  )}
                  <span className="sr-only">
                    {ap.nome} {DITO[ap.status]}
                  </span>
                </Avatar>
              </TooltipTrigger>
              <TooltipContent side="top">
                <p className="text-xs">
                  {ap.nome} — {DITO[ap.status]}
                  {ap.status === "PENDENTE" && ap.prazo
                    ? ` (prazo: ${formatarDia(ap.prazo)})`
                    : ap.comentario
                      ? `: ${ap.comentario}`
                      : ""}
                </p>
              </TooltipContent>
            </Tooltip>
          </li>
        ))}
      </ul>
    </TooltipProvider>
  );
}
