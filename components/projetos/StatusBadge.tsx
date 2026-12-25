import { Badge } from "@/components/ui/badge";
import type { Projeto } from "@/lib/projects";
import { statusLabel } from "./types";

/**
 * O estado do projeto, sem roubar o destaque da ação.
 *
 * "Concluído" era `variant="default"` — o terracota cheio da marca, a mesma
 * cor do botão "Novo". O estado MENOS acionável da grade ficava com o maior
 * peso visual da tela, mais forte que "Em andamento", que é onde o trabalho
 * está. Agora é contornado com tinta verde no texto: continua distinguível de
 * relance, e a única coisa cheia na página volta a ser a ação.
 */
export default function StatusBadge({ status }: { status: Projeto["status"] }) {
  return (
    <Badge
      variant={status === "EM_ANDAMENTO" ? "mint" : status === "CONCLUIDO" ? "pink" : status === "CANCELADO" ? "neutral" : "butter"}
className="shrink-0 gap-1.5"
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current opacity-60" />
      {statusLabel(status)}
    </Badge>
  );
}
