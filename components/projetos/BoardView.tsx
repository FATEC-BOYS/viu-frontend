"use client";

import * as React from "react";
import { Badge } from "@/components/ui/badge";
import Sparkle from "@/components/atoms/Sparkle";
import Mascot from "@/components/atoms/Mascot";
import PeopleStack from "./PeopleStack";
import type { Projeto } from "@/lib/projects";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { motivoDaRecusa } from "@/lib/transicoesDoProjeto";
import { rotuloColunaDoProjeto } from "@/lib/rotulos";

type Status = Projeto["status"];

/*
 * Os títulos das colunas vinham de um mapa daqui — um dos quatro mapas de
 * rótulo de projeto que o front tinha, e que discordavam. Agora vêm de
 * `lib/rotulos`, que guarda a palavra e a forma curta de cabeçalho num lugar
 * só.
 */

// Projeto cancelado não vira coluna — ele sai do fluxo de trabalho, e uma
// coluna vazia permanente só ocupa espaço no quadro.
const COLS: Status[] = ["RASCUNHO", "EM_ANDAMENTO", "PAUSADO", "CONCLUIDO"];

export default function BoardView({
  projects,
  onMove, // (projectId, fromStatus, toStatus)
  onOpen, // opcional: abrir painel/modal ao clicar
}: {
  projects: Projeto[];
  onMove?: (id: string, from: Status, to: Status) => void;
  onOpen?: (p: Projeto) => void;
}) {
  /*
   * Qual cartão está sendo arrastado — e, por consequência, quais colunas
   * podem recebê-lo.
   *
   * Sem isto, toda coluna aceitava todo cartão e o produto só dizia "não"
   * depois: "Aguardando aceite" nem virava requisição (o validador do front
   * conhecia 3 dos 5 status) e sair de "Concluído" levava 500 do servidor —
   * nos dois casos a pessoa lia "Não consegui mover, desfazendo…" e o cartão
   * voltava sozinho, sem nunca saber por quê.
   *
   * `dataTransfer` não serve para isso: durante o `dragover` o navegador
   * esconde os dados por segurança, e é justamente no `dragover` que se decide
   * aceitar ou não o drop. Então o quadro guarda a origem no `dragstart`.
   */
  const [arrastando, setArrastando] = React.useState<{ id: string; de: Status } | null>(null);

  // grupos por status
  const groups = React.useMemo(() => {
    const g: Record<Status, Projeto[]> = {
      RASCUNHO: [],
      EM_ANDAMENTO: [],
      PAUSADO: [],
      CONCLUIDO: [],
      CANCELADO: [],
    };
    for (const p of projects) g[p.status as Status]?.push(p);
    return g;
  }, [projects]);

  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-3 sm:-mx-6 sm:px-6 lg:mx-0 lg:overflow-visible lg:px-0">
      {/*
        No desktop as quatro colunas dividem a largura da tela — antes eram
        420px fixos cada e a última ("Concluído") nascia cortada na borda.
        No celular continua faixa com snap, uma coluna por vez.
      */}
      <div className="flex snap-x snap-mandatory gap-4 lg:grid lg:snap-none lg:grid-cols-4">
        {COLS.map((status) => {
          const recusa = arrastando ? motivoDaRecusa(arrastando.de, status, rotuloColunaDoProjeto) : null;
          return (
            <DroppableColumn
              key={status}
              status={status}
              title={rotuloColunaDoProjeto(status)}
              count={groups[status]?.length ?? 0}
              recusa={recusa}
              vazio={(groups[status]?.length ?? 0) === 0}
              onDropCard={(dragId, from) => {
                if (onMove && from !== status) onMove(dragId, from, status);
              }}
            >
              {(groups[status] ?? []).map((p) => (
                <DraggableCard
                  key={p.id}
                  p={p}
                  onClick={() => onOpen?.(p)}
                  onInicio={() => setArrastando({ id: p.id, de: p.status as Status })}
                  onFim={() => setArrastando(null)}
                />
              ))}
            </DroppableColumn>
          );
        })}
      </div>
    </div>
  );
}

/* ========================= Column (droppable) ========================= */

const TOM_COLUNA: Record<string, { fundo: string; pill: "butter" | "mint" | "lilac" | "pink" }> = {
  RASCUNHO: { fundo: "bg-butter-soft", pill: "butter" },
  EM_ANDAMENTO: { fundo: "bg-mint-soft", pill: "mint" },
  PAUSADO: { fundo: "bg-lilac-soft", pill: "lilac" },
  CONCLUIDO: { fundo: "bg-pink-soft", pill: "pink" },
};

function DroppableColumn({
  status,
  title,
  count,
  recusa,
  vazio,
  onDropCard,
  children,
}: {
  status: Status;
  title: string;
  count: number;
  vazio: boolean;
  /**
   * Por que esta coluna não pode receber o cartão que está na mão — ou `null`
   * quando pode, e `null` também quando não há nada sendo arrastado.
   */
  recusa: string | null;
  onDropCard: (dragId: string, from: Status) => void;
  children: React.ReactNode;
}) {
  const [over, setOver] = React.useState(false);

  const onDragOver = (e: React.DragEvent) => {
    /*
     * `preventDefault` é o que AUTORIZA o drop. Não chamá-lo faz o navegador
     * mostrar o cursor de "não dá" e o `drop` nunca acontecer — a recusa vira
     * a própria mão da pessoa, antes de qualquer requisição.
     */
    if (!recusa) e.preventDefault();
    setOver(true);
  };
  const onDragLeave = () => setOver(false);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setOver(false);
    // Sem `preventDefault` no `dragover` o drop não chega aqui. A guarda fica
    // porque um navegador que mude isso não deve virar uma gravação inválida.
    if (recusa) return;
    const dragId = e.dataTransfer.getData("text/plain");
    const from = (e.dataTransfer.getData("x-from-status") || "") as Status;
    if (!dragId || !from) return;
    onDropCard(dragId, from);
  };

  const tom = TOM_COLUNA[status];
  return (
    <div
      className={cn(
        "stitched flex min-h-64 w-[82vw] max-w-[340px] flex-none snap-start flex-col rounded-[var(--radius)] border border-border shadow-card sm:w-[340px] lg:w-auto lg:max-w-none lg:min-w-0",
        tom.fundo,
      )}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      data-status={status}
    >
      <div className="flex items-center justify-between gap-2 px-5 pb-1 pt-5">
        <h3 className="flex items-center gap-1.5 font-display text-base font-semibold tracking-wide">
          <Sparkle className="size-3.5" />
          {title}
        </h3>
        <Badge variant={tom.pill}>{count}</Badge>
      </div>

      <div
        className={cn(
          "flex flex-1 flex-col gap-3 rounded-b-[var(--radius)] p-4 transition-colors",
          over && !recusa && "bg-paper/60",
          over && recusa && "bg-paper/30",
        )}
      >
        {/*
          O cursor diz "não dá"; esta linha diz por que. As duas aparecem no
          mesmo instante em que a pessoa tenta, que é quando a pergunta existe.
        */}
        {over && recusa && (
          <p className="rounded-2xl border border-dashed border-stitch bg-paper/70 p-2.5 text-xs text-muted-foreground">{recusa}</p>
        )}
        {vazio ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-1 py-6 text-center">
            <Mascot pose="dormindo" size={72} decorative />
            <p className="text-xs font-semibold text-ink-soft">Nada por aqui ainda</p>
            <p className="text-[11px] text-muted-foreground">Arrasta um cartão pra cá quando mudar de fase.</p>
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}

/* ========================= Card (draggable) ========================= */

function DraggableCard({
  p,
  onClick,
  onInicio,
  onFim,
}: {
  p: Projeto;
  onClick?: () => void;
  onInicio?: () => void;
  onFim?: () => void;
}) {
  const onDragStart = (e: React.DragEvent) => {
    e.dataTransfer.setData("text/plain", p.id);
    e.dataTransfer.setData("x-from-status", p.status); // coluna de origem
    e.dataTransfer.effectAllowed = "move";
    onInicio?.();
  };

  return (
    <div
      id={p.id}
      draggable
      onDragStart={onDragStart}
      onDragEnd={() => onFim?.()}
      onClick={onClick}
      className="card-interativo cursor-grab rounded-[20px] border-2 border-dashed border-stitch bg-paper p-4 shadow-sticker-sm transition-transform hover:-rotate-1 active:cursor-grabbing"
      title={p.nome}
      role="button"
    >
      <div className="line-clamp-1 font-display text-base font-semibold tracking-wide">{p.nome}</div>
      <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
        <PeopleStack
          designer={p.designer ? { nome: p.designer.nome } : undefined}
          cliente={p.cliente ? { nome: p.cliente.nome } : undefined}
        />
        <Badge variant={p.prazo ? "sky" : "neutral"} className="ml-2">
          {p.prazo ? format(parseISO(p.prazo), "P", { locale: ptBR }) : "sem prazo"}
        </Badge>
      </div>
    </div>
  );
}
