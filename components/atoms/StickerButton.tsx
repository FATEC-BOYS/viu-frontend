import * as React from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const TONES = {
  pink: "sticker",
  mint: "sticker-mint",
  lilac: "sticker-lilac",
  ghost: "sticker-ghost",
} as const;

/** Botão-adesivo glossy do protótipo. `tone` escolhe o sabor. */
export default function StickerButton({
  tone = "pink",
  className,
  ...props
}: React.ComponentProps<typeof Button> & { tone?: keyof typeof TONES }) {
  return (
    <Button
      variant={TONES[tone]}
      className={cn("font-display font-semibold tracking-wide", className)}
      {...props}
    />
  );
}
