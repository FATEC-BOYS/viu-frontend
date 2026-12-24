import * as React from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Input arredondado com borda lilás; foco ganha o anel do token --ring. */
export default function StitchedInput({ className, ...props }: React.ComponentProps<typeof Input>) {
  return <Input className={cn("border-lilac bg-paper focus-visible:border-lilac-deep", className)} {...props} />;
}
