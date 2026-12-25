import { Badge } from "@/components/ui/badge";
import type { Projeto } from "@/lib/projects";
import { statusLabel } from "./types";

/**
 * O estado do projeto como adesivo pill, um tom pastel por significado —
 * o mesmo sistema em cartões, quadro, calendário e tela do projeto:
 * aguardando aceite manteiga, em andamento menta, pausado lilás,
 * concluído rosa, cancelado neutro (saiu do fluxo, não compete).
 */
const TOM: Record<Projeto["status"], "butter" | "mint" | "lilac" | "pink" | "neutral"> = {
  RASCUNHO: "butter",
  EM_ANDAMENTO: "mint",
  PAUSADO: "lilac",
  CONCLUIDO: "pink",
  CANCELADO: "neutral",
};

export default function StatusBadge({ status }: { status: Projeto["status"] }) {
  return (
    <Badge variant={TOM[status]} className="shrink-0 gap-1.5">
      <span aria-hidden className="size-1.5 rounded-full bg-current opacity-60" />
      {statusLabel(status)}
    </Badge>
  );
}
