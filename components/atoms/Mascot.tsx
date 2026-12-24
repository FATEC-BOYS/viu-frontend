import Image from "next/image";
import { cn } from "@/lib/utils";

export type MascotPose = "oi" | "coracao" | "festa" | "dormindo" | "arte";

const ALT: Record<MascotPose, string> = {
  oi: "acena oi",
  coracao: "segura um coração com check de aprovado",
  festa: "comemora com confete",
  dormindo: "dorme enroladinha",
  arte: "olha uma arte emoldurada",
};

/**
 * A mascote troca com o tema: Winkie (branca) no claro, Abigail (pretinha,
 * manchinha branca no peito, piscadinha eterna) no escuro. A troca é só CSS
 * (.dark), sem JS e sem piscar na hidratação.
 */
export default function Mascot({
  pose = "oi",
  size = 160,
  decorative = false,
  className,
}: {
  pose?: MascotPose;
  size?: number;
  decorative?: boolean;
  className?: string;
}) {
  const comum = {
    width: size,
    height: size,
    className: "h-auto w-full drop-shadow-[0_6px_14px_rgb(155_126_217/30%)]",
    style: { width: "100%", height: "auto" } as const,
  };
  return (
    <span
      className={cn("relative inline-block shrink-0", className)}
      style={{ width: size }}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : `Winkie ou Abigail, conforme o tema, ${ALT[pose]}`}
      aria-hidden={decorative || undefined}
    >
      <Image {...comum} src={`/mascote/winkie-${pose}.webp`} alt="" className={cn(comum.className, "dark:hidden")} />
      <Image {...comum} src={`/mascote/abigail-${pose}.webp`} alt="" className={cn(comum.className, "hidden dark:block")} />
    </span>
  );
}
