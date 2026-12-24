"use client";

import CTAContextual, { type EstadoCTA } from "./CTAContextual";
import Mascot, { type MascotPose } from "@/components/atoms/Mascot";
import StitchedCard from "@/components/atoms/StitchedCard";

/**
 * A primeira coisa que a Visão Geral precisa responder é "em que pé está
 * isto?" — e a resposta tem que caber em uma linha.
 *
 * Antes, a tela abria com quatro cartões de peso igual (Progresso, Prazos,
 * Orçamento, Pessoas) e a ação principal ficava no canto inferior direito,
 * depois de tudo. Quem abria o projeto lia quatro números e não sabia o que
 * fazer com nenhum deles.
 */
export type EstadoResumo = {
  artesTotal: number;
  artesAprovadas: number;
  artesPendentes: number;
  artesRejeitadas: number;
  prazoProjeto?: string | null;
};

/** A frase é derivada do que já existe — nada aqui é calculado no servidor. */
export function frasePara(r: EstadoResumo): { titulo: string; detalhe: string } {
  if (r.artesTotal === 0) {
    return {
      titulo: "Nenhuma arte ainda",
      detalhe: "A revisão começa quando você sobe a primeira.",
    };
  }
  if (r.artesRejeitadas > 0) {
    return {
      titulo:
        r.artesRejeitadas === 1
          ? "1 arte com ajustes pedidos"
          : `${r.artesRejeitadas} artes com ajustes pedidos`,
      detalhe: "O cliente devolveu com comentários.",
    };
  }
  if (r.artesPendentes > 0) {
    return {
      titulo:
        r.artesPendentes === 1
          ? "1 arte ainda não aprovada"
          : `${r.artesPendentes} artes ainda não aprovadas`,
      detalhe: `${r.artesAprovadas} de ${r.artesTotal} já aprovadas.`,
    };
  }
  if (r.artesAprovadas === r.artesTotal) {
    return {
      titulo: "Tudo aprovado",
      detalhe: `${r.artesTotal} ${r.artesTotal === 1 ? "arte aprovada" : "artes aprovadas"}. Dá para fechar o projeto.`,
    };
  }
  return {
    titulo: `${r.artesTotal} ${r.artesTotal === 1 ? "arte" : "artes"} no projeto`,
    detalhe: "Nenhuma esperando você agora.",
  };
}

export default function EstadoDoProjeto({
  resumo,
  estado,
  onAction,
}: {
  resumo: EstadoResumo;
  estado: EstadoCTA;
  /**
   * A ação, quando ela é de quem está olhando.
   *
   * Opcional porque o cartão serve a duas pessoas com direitos diferentes: o
   * designer vê em que pé está E o que fazer; o cliente vê em que pé está. O
   * botão era incondicional, então a tela do cliente oferecia "Subir nova
   * arte" — que o servidor recusa, e que nem é dele: a peça é a entrega de
   * quem foi contratado.
   */
  onAction?: () => void;
}) {
  const { titulo, detalhe } = frasePara(resumo);
  const pose: MascotPose =
    resumo.artesTotal === 0 ? "dormindo"
    : resumo.artesRejeitadas > 0 ? "arte"
    : resumo.artesPendentes > 0 ? "coracao"
    : "festa";

  return (
    <StitchedCard washi className="flex flex-col gap-4 p-5 pt-7 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-4">
        <Mascot pose={pose} size={88} decorative className="hidden shrink-0 sm:block" />
        <div className="min-w-0">
          <p className="font-display text-xl font-semibold leading-tight">{titulo}</p>
          <p className="mt-1 text-sm font-semibold text-muted-foreground">{detalhe}</p>
        </div>
      </div>
      {/* A ação sobe para o topo: é o que a pessoa veio fazer — quando é ela
          quem faz. Sem `onAction`, fica só a informação. */}
      {onAction && <CTAContextual estado={estado} onClick={onAction} className="shrink-0" />}
    </StitchedCard>
  );
}
