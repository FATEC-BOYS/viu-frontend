import Image from "next/image";
import { cn } from "@/lib/utils";

/** Wordmark "viu" com faísca rosa; troca claro/escuro só por CSS. */
export default function Logo({ width = 96, className }: { width?: number; className?: string }) {
  const h = Math.round((width * 196) / 390);
  return (
    <span className={cn("inline-block", className)} role="img" aria-label="viu">
      <Image src="/logo/viu-logo.svg" alt="" width={width} height={h} className="dark:hidden" priority />
      <Image src="/logo/viu-logo-dark.svg" alt="" width={width} height={h} className="hidden dark:block" priority />
    </span>
  );
}
