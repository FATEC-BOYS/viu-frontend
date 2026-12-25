"use client";

import Link from "next/link";
import StickerButton from "@/components/atoms/StickerButton";
import Mascot from "@/components/atoms/Mascot";
import Sparkle from "@/components/atoms/Sparkle";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { MoreVertical, ArrowLeft, Users } from "lucide-react";
import type { Projeto } from "@/lib/projects";

type PillTone = "default" | "warning" | "success";

function pillVariant(tone: PillTone) {
  // Status como adesivo pastel, igual ao protótipo tcholinha.
  switch (tone) {
    case "success": return "pink" as const;
    case "warning": return "butter" as const;
    default: return "mint" as const;
  }
}

export default function ProjetoHeader({
  projeto,
  statusPill,
  onEditar,
  onPessoas,
  onDuplicar,
  onPausar,
  onRetomar,
  onCancelar,
  podeEditar = true,
}: {
  projeto: Projeto;
  statusPill?: { label: string; tone: PillTone };
  onEditar: () => void;
  /** Abre o painel de pessoas com acesso e convites do projeto. */
  onPessoas?: () => void;
  onDuplicar: () => void;
  /**
   * O menu tinha "Duplicar", "Exportar" e "Arquivar", os três ligados a
   * `console.log`. "Arquivar" não existe no modelo de dados — os estados são
   * RASCUNHO, EM_ANDAMENTO, PAUSADO, CONCLUIDO e CANCELADO — e chamar de
   * arquivo o que na verdade cancela seria mentir sobre o que o clique faz.
   * "Exportar" não tem formato nem endpoint definidos, então sai daqui: item
   * de menu não é lugar de guardar intenção.
   */
  onPausar: () => void;
  onRetomar: () => void;
  onCancelar: () => void;
  /**
   * Quem está olhando pode MUDAR o projeto?
   *
   * Editar, duplicar, pausar, retomar e cancelar são do designer do projeto —
   * o servidor recusa os outros com 403. Estes botões vinham sem condição, e
   * o cliente via "Editar" e o menu com "Cancelar" no projeto do designer.
   * Medido antes do conserto do backend: o cliente renomeava (200), cancelava
   * (200) e apagava (200) de verdade.
   *
   * "Pessoas" entra junto: conceder e revogar acesso ao projeto é do dono do
   * projeto, não de quem foi convidado para ele.
   */
  podeEditar?: boolean;
}) {
  return (
    /*
     * `flex-wrap` e uma base para o título: sem isso os quatro botões de ação
     * ficavam com a largura inteira no celular e sobravam uns 60px para o nome
     * do projeto, que em `text-3xl` virava uma letra por linha ("Ir" / "U").
     * Agora as ações descem para a linha de baixo quando não cabem.
     */
    <header className="flex flex-wrap items-start justify-between gap-3">
      <Mascot pose="arte" size={76} decorative className="hidden shrink-0 sm:block" />
      <div className="min-w-0 flex-1 basis-64">
        {/* Breadcrumb simples */}
        <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
          <Sparkle className="size-3.5 text-spark" />
          <Link href="/projetos" className="hover:underline">Projetos</Link>
          <span aria-hidden>/</span>
          <span className="truncate">Projeto</span>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="min-w-0 truncate font-display text-2xl font-semibold tracking-tight sm:text-3xl">
            {projeto.nome}
          </h1>

          {statusPill && (
            <Badge variant={pillVariant(statusPill.tone)} className="shrink-0 gap-1.5">
              <span aria-hidden className="size-1.5 rounded-full bg-current opacity-60" />
              {statusPill.label}
            </Badge>
          )}
        </div>

        {projeto.cliente?.nome && (
          <p className="mt-0.5 text-sm font-bold text-muted-foreground">
            para {projeto.cliente.nome} <span aria-hidden>♡</span>
          </p>
        )}
        {projeto.descricao && (
          <p className="text-muted-foreground mt-1 line-clamp-2 max-w-2xl">
            {projeto.descricao}
          </p>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <StickerButton tone="ghost" size="sm" asChild>
          <Link href="/projetos" className="inline-flex items-center gap-2">
            <ArrowLeft className="h-4 w-4" /> Voltar
          </Link>
        </StickerButton>

        {podeEditar && onPessoas && (
          <StickerButton tone="ghost" size="sm" onClick={onPessoas}>
            <Users className="mr-1 h-4 w-4" aria-hidden /> Pessoas
          </StickerButton>
        )}

        {podeEditar && (
          <StickerButton tone="lilac" size="sm" onClick={onEditar}>
            Editar
          </StickerButton>
        )}

        {podeEditar && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <StickerButton tone="ghost" size="sm" aria-label="Mais ações">
              <MoreVertical className="h-4 w-4" />
            </StickerButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem onClick={onDuplicar}>Duplicar projeto</DropdownMenuItem>
            {/* As transições vêm de PROJETO_TRANSITIONS no backend: pausar só
                vale para quem está em andamento, retomar só para quem está
                pausado, e concluído ou cancelado não voltam. */}
            {projeto.status === "EM_ANDAMENTO" && (
              <DropdownMenuItem onClick={onPausar}>Pausar</DropdownMenuItem>
            )}
            {projeto.status === "PAUSADO" && (
              <DropdownMenuItem onClick={onRetomar}>Retomar</DropdownMenuItem>
            )}
            {["RASCUNHO", "EM_ANDAMENTO", "PAUSADO"].includes(projeto.status) && (
              <DropdownMenuItem onClick={onCancelar} className="text-destructive">
                Cancelar projeto
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        )}
      </div>
    </header>
  );
}
