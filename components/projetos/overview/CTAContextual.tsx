"use client";

import StickerButton from "@/components/atoms/StickerButton";
import { Upload, Send, Flag, type LucideIcon } from "lucide-react";

export type EstadoCTA = "CRIAR_ARTE" | "PEDIR_APROVACAO" | "CONCLUIR";

const MAP: Record<EstadoCTA, { label: string; Icon: LucideIcon; tone: "mint" | "lilac" | "pink" }> = {
  CRIAR_ARTE: { label: "Subir nova arte", Icon: Upload, tone: "mint" },
  PEDIR_APROVACAO: { label: "Pedir aprovação", Icon: Send, tone: "lilac" },
  CONCLUIR: { label: "Concluir projeto", Icon: Flag, tone: "pink" },
};

export default function CTAContextual({
  estado,
  onClick,
  className,
}: {
  estado: EstadoCTA;
  onClick: () => void;
  className?: string;
}) {
  const { label, Icon, tone } = MAP[estado];

  return (
    <div className={className}>
      <StickerButton tone={tone} size="lg" onClick={onClick} className="gap-2">
        <Icon className="h-4 w-4" />
        {label}
      </StickerButton>
    </div>
  );
}
