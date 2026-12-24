import * as React from "react";
import { Card } from "@/components/ui/card";
import WashiTape from "./WashiTape";
import { cn } from "@/lib/utils";

/** Card com costura tracejada por dentro e washi opcional colando no topo. */
export default function StitchedCard({
  washi = false,
  className,
  children,
  ...props
}: React.ComponentProps<typeof Card> & { washi?: boolean }) {
  return (
    <Card className={cn("stitched relative overflow-visible", className)} {...props}>
      {washi && <WashiTape />}
      {children}
    </Card>
  );
}
