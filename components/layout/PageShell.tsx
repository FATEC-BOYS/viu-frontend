"use client";

import { FadeIn } from "./Motion";
import { cn } from "@/lib/utils";

/**
 * Casca única das páginas do dashboard.
 *
 * Antes cada tela escolhia a própria largura (max-w-3xl, 4xl, 5xl, 6xl, 7xl,
 * e Convites sem nenhuma): navegando, o conteúdo andava pra direita como uma
 * escadinha. Agora é uma medida só — max-w-6xl, mesmo respiro lateral — e
 * quem precisa de coluna mais estreita limita o miolo, não a página.
 */
export const PAGE_SHELL_CLASS = "mx-auto w-full max-w-6xl space-y-6 p-4 pb-16 sm:p-6 sm:pb-20";

export default function PageShell({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <FadeIn className={cn(PAGE_SHELL_CLASS, className)}>{children}</FadeIn>;
}
