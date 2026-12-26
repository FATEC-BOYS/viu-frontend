"use client";

import { useTheme } from "next-themes";
import { Sun, Moon } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * O ícone sai do CSS (`dark:`), e não do valor do tema: o servidor não sabe o
 * tema de quem abre, então decidir aqui dava um HTML diferente do navegador e
 * o React redesenhava a página inteira para quem usa o escuro.
 */
export default function ToggleThemeButton() {
  // `resolvedTheme`, e não `theme`: em "system" com o aparelho no escuro, o
  // primeiro toque pedia o escuro de novo e parecia não funcionar.
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <Button
      variant="outline"
      size="icon"
      aria-label="Trocar entre tema claro e escuro"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      <Sun className="hidden h-4 w-4 dark:block" aria-hidden />
      <Moon className="h-4 w-4 dark:hidden" aria-hidden />
    </Button>
  );
}
