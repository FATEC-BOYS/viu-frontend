import Mascot, { type MascotPose } from "@/components/atoms/Mascot";
import { cn } from "@/lib/utils";

/** Mascote + balãozinho de fala. Winkie no claro, Abigail no escuro. */
export default function MascotMessage({
  pose = "oi",
  title,
  children,
  className,
}: {
  pose?: MascotPose;
  title?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-end gap-3", className)}>
      <Mascot pose={pose} size={92} decorative />
      <div className="stitched relative mb-2 max-w-sm rounded-3xl rounded-bl-md border border-border bg-card px-5 py-4 shadow-card">
        {title && <p className="font-display text-lg font-semibold">{title}</p>}
        {children && <div className="text-sm font-semibold text-muted-foreground">{children}</div>}
      </div>
    </div>
  );
}
