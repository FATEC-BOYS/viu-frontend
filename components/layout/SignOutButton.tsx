"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import ToggleThemeButton from "./ToggleThemeButton";

export default function SignOutButton() {
  const { signOut } = useAuth();
  const [saindo, setSaindo] = useState(false);

  // O logout agora aguarda o servidor revogar a sessão: sem estado de
  // espera, clique duplo disparava dois encerramentos e a tela parecia
  // travada no intervalo.
  async function sair() {
    if (saindo) return;
    setSaindo(true);
    try {
      await signOut();
    } finally {
      setSaindo(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <ToggleThemeButton />
      <Button variant="outline" onClick={sair} disabled={saindo}>
        {saindo ? "Saindo…" : "Sair"}
      </Button>
    </div>
  );
}
