"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import ToggleThemeButton from "./ToggleThemeButton";

export default function SignOutButton() {
  const { signOut, user } = useAuth();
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

  /*
   * Durante a impersonação este "Sair" some: ele encerraria a sessão do
   * admin, enquanto o botão da faixa encerra só a visualização. Dois
   * "Sair" lado a lado, com efeitos diferentes, é convite a clicar no
   * errado — quem está vendo a conta de outra pessoa sai pela faixa.
   */
  const impersonando = Boolean(user?.impersonacao);

  return (
    <div className="flex items-center gap-2">
      <ToggleThemeButton />
      {!impersonando && (
        <Button variant="outline" onClick={sair} disabled={saindo}>
          {saindo ? "Saindo…" : "Sair"}
        </Button>
      )}
    </div>
  );
}
