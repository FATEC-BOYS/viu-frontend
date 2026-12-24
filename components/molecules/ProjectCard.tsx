import Link from "next/link";
import StitchedCard from "@/components/atoms/StitchedCard";
import StatusPill, { type ProjectStatus } from "@/components/atoms/StatusPill";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

/**
 * Card de projeto do design system (apresentacional).
 * A tela de projetos ainda usa components/projetos/ProjectCard; na
 * substituição tela a tela, ela passa a montar este com os dados reais.
 */
export default function ProjectCard({
  title,
  client,
  status,
  progress,
  progressLabel,
  deadline,
  detail,
  href,
  washi = false,
  className,
}: {
  title: string;
  client?: string;
  status: ProjectStatus;
  /** 0–100; sem valor, a barra some e entra o texto de vazio. */
  progress?: number;
  progressLabel?: string;
  deadline?: string;
  /** Linha de detalhe quando não há progresso para mostrar. */
  detail?: string;
  href?: string;
  washi?: boolean;
  className?: string;
}) {
  const heading = <span className="font-display text-lg font-semibold leading-tight">{title}</span>;
  return (
    <StitchedCard washi={washi} className={cn("gap-3 px-6 py-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {href ? (
            <Link href={href} className="hover:underline focus:outline-none focus:underline">
              {heading}
            </Link>
          ) : (
            heading
          )}
          {client && <p className="truncate text-sm font-semibold text-muted-foreground">{client}</p>}
        </div>
        <StatusPill status={status} className="shrink-0" />
      </div>
      {typeof progress === "number" ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-muted-foreground">
            <span>{progressLabel ?? `${progress}%`}</span>
            {deadline && <span>{deadline}</span>}
          </div>
          <Progress value={progress} aria-label={progressLabel ?? `Progresso de ${title}`} />
        </div>
      ) : (
        <p className="text-xs font-semibold text-muted-foreground">
          {detail ?? "Nenhuma arte neste projeto ainda."}{deadline ? ` ${deadline}` : ""}
        </p>
      )}
    </StitchedCard>
  );
}
