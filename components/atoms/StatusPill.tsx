import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type ProjectStatus = "planejando" | "fazendo" | "aguardando" | "aprovado";

const MAP: Record<ProjectStatus, { label: string; variant: "butter" | "mint" | "lilac" | "pink" }> = {
  planejando: { label: "Planejando", variant: "butter" },
  fazendo: { label: "Fazendo", variant: "mint" },
  aguardando: { label: "Aguardando cliente", variant: "lilac" },
  aprovado: { label: "Aprovado ♡", variant: "pink" },
};

/** Status do projeto como adesivo pill, igual ao protótipo. */
export default function StatusPill({
  status,
  label,
  className,
}: {
  status: ProjectStatus;
  label?: string;
  className?: string;
}) {
  const s = MAP[status];
  return (
    <Badge variant={s.variant} className={cn("gap-1.5", className)}>
      <span aria-hidden className="size-2 rounded-full bg-white shadow-[inset_0_0_0_2px_rgb(0_0_0/8%)]" />
      {label ?? s.label}
    </Badge>
  );
}
