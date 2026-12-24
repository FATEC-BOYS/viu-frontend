import StatusPill, { type ProjectStatus } from "@/components/atoms/StatusPill";
import { cn } from "@/lib/utils";

const ALL: ProjectStatus[] = ["planejando", "fazendo", "aguardando", "aprovado"];

/** Fileira de adesivos de status (legenda/filtro visual). */
export default function StatusPillGroup({
  statuses = ALL,
  className,
}: {
  statuses?: ProjectStatus[];
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-2.5", className)}>
      {statuses.map((s) => (
        <StatusPill key={s} status={s} />
      ))}
    </div>
  );
}
