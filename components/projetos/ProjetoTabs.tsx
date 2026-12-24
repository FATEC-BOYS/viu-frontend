"use client";
import { useAuth } from '@/contexts/AuthContext';
import { podeVerFinanceiro } from '@/lib/financeiro';

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export type ProjetoTabKey = "overview" | "artes" | "tasks" | "approval" | "activity" | "billing";

const TABS: { key: ProjetoTabKey; label: string }[] = [
  { key: "overview", label: "Visão Geral" },
  { key: "artes", label: "Artes" },
  { key: "tasks", label: "Tarefas" },
  { key: "approval", label: "Aprovação" },
  /**
   * "Atividade" ao lado de "Tarefas" lia como coisa a fazer, quando é o
   * histórico do que já aconteceu. A chave continua `activity` porque é o
   * que o `?tab=` dos links existentes usa.
   */
  { key: "activity", label: "Linha do tempo" },
  { key: "billing", label: "Fatura" },
];

export default function ProjetoTabs({
  current,
  onChange,
  top = 64,
  className,
}: {
  current: ProjetoTabKey;
  onChange: (key: ProjetoTabKey) => void;
  top?: number;
  className?: string;
}) {
  /*
   * Rolando a trilha, a aba atual pode nascer fora da vista: dá para estar em
   * "Fatura" e ver só "Visão Geral … Aprovação", sem nada destacado — a tela
   * deixa de dizer onde você está. Trazê-la para o campo de visão a cada troca
   * resolve, inclusive quando a troca vem do `?tab=` da URL.
   */
  const { user } = useAuth();
  const trilhaRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const ativa = trilhaRef.current?.querySelector<HTMLElement>('[data-ativa="true"]');
    ativa?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [current]);

  return (
    <div
      className={cn("sticky z-40 rounded-full border bg-card/90 shadow-sticker-sm backdrop-blur", className)}
      style={{ top }}
    >
      {/*
        Seis abas não cabem em 390px, e sem rolagem elas esticavam a página
        inteira: a barra de cima saía da tela e o conteúdo aparecia deslocado,
        com "Projetos / Projeto" cortado na esquerda. `overflow-x-auto` faz a
        própria trilha rolar; `whitespace-nowrap` + `shrink-0` impedem que os
        rótulos se espremam em três linhas antes disso.
      */}
      <nav ref={trilhaRef} className="flex items-center gap-1.5 overflow-x-auto p-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TABS.filter(t => t.key !== "billing" || podeVerFinanceiro(user?.tipo)).map((t) => (
          <button
            key={t.key}
            data-ativa={current === t.key}
            aria-current={current === t.key ? "page" : undefined}
            onClick={() => onChange(t.key)}
            className={cn(
              "shrink-0 whitespace-nowrap rounded-full px-4 py-2 font-display text-sm font-semibold transition-all",
              current === t.key
                ? "bg-pink text-[#7a2d52] shadow-sticker-sm dark:text-[#5c1f3d]"
                : "text-muted-foreground hover:bg-lilac-soft hover:text-ink"
            )}
          >
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
