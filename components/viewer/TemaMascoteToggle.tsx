"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import StickerButton from "@/components/atoms/StickerButton";

/**
 * Claro = Winkie, escuro = Abigail. O botão diz o nome de quem entra,
 * não "tema escuro": é assim que a Alessandra chama os dois modos.
 */
export default function TemaMascoteToggle({ className, compacto = false }: { className?: string; compacto?: boolean }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [montado, setMontado] = useState(false);
  useEffect(() => setMontado(true), []);
  const escuro = montado && resolvedTheme === "dark";
  return (
    <StickerButton
      type="button"
      tone="ghost"
      size="sm"
      className={className}
      aria-label={escuro ? "Mudar para o modo Winkie, tema claro" : "Mudar para o modo Abigail, tema escuro"}
      onClick={() => setTheme(escuro ? "light" : "dark")}
    >
      {compacto ? (escuro ? "☀️" : "🌙") : escuro ? "☀️ Winkie" : "🌙 Abigail"}
    </StickerButton>
  );
}
