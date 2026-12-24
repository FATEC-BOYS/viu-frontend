import { cn } from "@/lib/utils";

/** Pedacinho de fita washi colando o card. Posicione com className. */
export default function WashiTape({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "washi pointer-events-none absolute -top-3 left-1/2 z-10 h-6 w-24 -translate-x-1/2 -rotate-3 rounded-[3px]",
        className,
      )}
    />
  );
}
