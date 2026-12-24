"use client";

import type { ProximoPasso } from "@/lib/projects";
import StickerButton from "@/components/atoms/StickerButton";
import Mascot from "@/components/atoms/Mascot";
import Sparkle from "@/components/atoms/Sparkle";

export default function ProximosPassos({
  passos,
  onAction,
}: {
  passos: ProximoPasso[];
  /**
   * Resolver o passo — de quem pode resolvê-lo.
   *
   * Opcional pelo mesmo motivo do `EstadoDoProjeto`: saber o que falta é de
   * quem é do projeto; fazer é do designer. O botão "Resolver" aparecia para
   * o cliente ao lado de "Enviar para aprovação", que é a ação mais do
   * designer que existe.
   */
  onAction?: (p: ProximoPasso) => void;
}) {
  /* "Nada a fazer" não merece uma caixa: o cartão existia para emoldurar uma
     frase, e ficava do mesmo tamanho do quadro de tarefas ao lado. */
  if (!passos?.length) {
    return (
      <div className="flex items-center gap-3 py-2">
        <Mascot pose="dormindo" size={56} decorative />
        <p className="text-sm font-semibold text-muted-foreground">
          Nada esperando por você neste projeto. ♡
        </p>
      </div>
    );
  }

  return (
    <div>
      <h3 className="flex items-center gap-1.5 pb-1 font-display text-base font-semibold"><Sparkle className="size-4 text-spark" /> Próximos passos</h3>

      {/* A borda é de quem agrupa as duas colunas, uma vez só. Aqui havia um
          Card dentro da grade, ao lado de outro Card cheio de Cards. */}
      <ul className="divide-y divide-dashed">
        {passos.map((p, i) => (
          <li key={i} className="flex items-center gap-3 py-2.5">
            {/*
              * Havia um Checkbox `disabled` aqui. Uma caixa que não marca
              * promete uma interação que não existe — e a ação de verdade
              * já é o botão ao lado. A seta que o substituiu também saiu:
              * decorava uma linha que o botão ao lado já explica.
              */}
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{p.label}</div>
              {/* Só `detalhe`, que é texto escrito para uma pessoa. Aqui se
                  imprimia o saco de `meta` inteiro, e o id da arte aparecia
                  na tela como se fosse informação. */}
              {p.detalhe && (
                <div className="truncate text-xs text-muted-foreground">{p.detalhe}</div>
              )}
            </div>
            {onAction && (
              <StickerButton size="sm" tone="ghost" className="shrink-0" onClick={() => onAction(p)}>
                Resolver
              </StickerButton>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
