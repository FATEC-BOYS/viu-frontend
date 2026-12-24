import { cn } from "@/lib/utils";

/** Faísca de 4 pontas, a assinatura do logo. Decorativa por padrão. */
export default function Sparkle({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn("size-4 fill-spark", className)}>
      <path d="M12 0c.9 6.8 4.3 10.2 12 12-7.7 1.8-11.1 5.2-12 12-.9-6.8-4.3-10.2-12-12C7.7 10.2 11.1 6.8 12 0Z" />
    </svg>
  );
}
