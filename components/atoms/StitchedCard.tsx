import * as React from "react";
import { Card } from "@/components/ui/card";
import WashiTape from "./WashiTape";
import { cn } from "@/lib/utils";

/** Card com costura tracejada por dentro e washi opcional colando no topo.
 *  Padrão de respiro dos cards costurados: px-6 py-5 (a costura fica a 7px
 *  da borda; menos que isso cola o texto na linha tracejada). Quem usa
 *  CardHeader/CardContent já tem px-6 por dentro e não repete o padding. */
export default function StitchedCard({
  washi = false,
  className,
  children,
  ...props
}: React.ComponentProps<typeof Card> & { washi?: boolean }) {
  return (
    <Card className={cn("stitched relative gap-3 overflow-visible", className)} {...props}>
      {washi && <WashiTape />}
      {children}
    </Card>
  );
}
