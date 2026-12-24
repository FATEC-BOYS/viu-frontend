import Link from "next/link";
import Mascot from "@/components/atoms/Mascot";
import StickerButton from "@/components/atoms/StickerButton";
import { cn } from "@/lib/utils";

/**
 * Estado vazio tcholinha: a mascote dorme enquanto não tem nada.
 * No escuro o texto troca para a Abigail (só CSS).
 */
export default function EmptyState({
  title = "Nenhum projeto por aqui ainda…",
  description,
  actionLabel,
  onAction,
  actionHref,
  className,
}: {
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  actionHref?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "paper-grid stitched relative grid place-items-center rounded-[var(--radius)] border border-border bg-lilac-soft/40 px-6 py-12 text-center",
        className,
      )}
    >
      <Mascot pose="dormindo" size={170} decorative />
      <h3 className="mt-2 font-display text-2xl font-semibold">{title}</h3>
      <p className="mt-1 max-w-md text-sm font-semibold text-muted-foreground">
        {description ?? (
          <>
            <span className="dark:hidden">A Winkie tá tirando um cochilo enquanto isso. Que tal acordar ela com a primeira arte?</span>
            <span className="hidden dark:inline">A Abigail tá tirando um cochilo de piscadinha eterna. Que tal acordar ela com a primeira arte?</span>
          </>
        )}
      </p>
      {actionLabel && actionHref && (
        <StickerButton tone="mint" size="lg" className="mt-5" asChild>
          <Link href={actionHref}>{actionLabel}</Link>
        </StickerButton>
      )}
      {actionLabel && !actionHref && onAction && (
        <StickerButton tone="mint" size="lg" className="mt-5" onClick={onAction}>
          {actionLabel}
        </StickerButton>
      )}
    </div>
  );
}
