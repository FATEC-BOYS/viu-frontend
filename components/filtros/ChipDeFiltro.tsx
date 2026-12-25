"use client";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Um filtro como chip: um botão que abre as opções.
 *
 * Isto existe para as duas listas grandes do produto — Artes e Projetos —
 * usarem a mesma barra. Projetos já filtrava assim, numa linha; Artes
 * empilhava quatro linhas de controles antes do primeiro cartão.
 *
 * O chip diz o que está valendo. Esconder um filtro atrás de um botão só é
 * honesto se o botão disser que ele está aplicado: um filtro invisível e ativo
 * faz ler uma lista curta como se fosse tudo o que existe — que é o mesmo erro
 * de mostrar três artes e escrever "3 itens" quando são trinta.
 */
export function ChipPopover({
  label,
  valor,
  ativo,
  icon,
  className,
  children,
}: {
  /** O nome da dimensão: "Cliente", "Status". */
  label: string;
  /** O que está escolhido, quando há escolha. */
  valor?: string | null;
  /**
   * Se o chip deve se anunciar como aplicado. Por padrão, quando há valor.
   * A ordenação passa `false`: ela sempre tem um valor e não esconde nada.
   */
  ativo?: boolean;
  icon?: React.ReactNode;
  /** Visual extra do chip (ex.: adesivo na lista de Artes). */
  className?: string;
  children: React.ReactNode;
}) {
  const aplicado = ativo ?? Boolean(valor);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className={cn(
            "gap-2 rounded-full border-2 font-display font-semibold tracking-wide transition-transform hover:-rotate-1",
            aplicado
              ? "border-transparent bg-lilac text-[#46307a] shadow-sticker-sm hover:bg-lilac dark:text-[#e6dbff]"
              : "border-dashed border-stitch bg-paper text-ink hover:bg-lilac-soft",
            className,
          )}
        >
          {icon}
          {valor ? `${label}: ${valor}` : label}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="stitched w-56 rounded-[var(--radius)] border-border bg-paper p-3 shadow-card">
        {children}
      </PopoverContent>
    </Popover>
  );
}

export function ChipOption({
  selected,
  onClick,
  label,
}: {
  selected?: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <Button
      variant="ghost"
      size="sm"
      className={cn(
        "justify-start rounded-full font-semibold",
        selected
          ? "bg-pink-soft text-ink shadow-sticker-sm hover:bg-pink-soft"
          : "text-ink-soft hover:bg-lilac-soft hover:text-ink",
      )}
      onClick={onClick}
    >
      {selected && <Check className="h-4 w-4 mr-2 text-pink-deep" />}
      <span className="truncate">{label}</span>
    </Button>
  );
}
