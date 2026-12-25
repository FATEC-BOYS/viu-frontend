import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex h-6 items-center justify-center rounded-full border px-2.5 py-0 text-[11px] font-extrabold leading-none tracking-wide w-fit whitespace-nowrap shrink-0 align-middle [&>svg]:size-3 gap-1 [&>svg]:pointer-events-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive transition-[color,box-shadow] overflow-hidden",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-primary text-primary-foreground [a&]:hover:bg-primary/90",
        secondary:
          "border-transparent bg-secondary text-secondary-foreground [a&]:hover:bg-secondary/90",
        destructive:
          "border-transparent bg-destructive text-white [a&]:hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40 dark:bg-destructive/60",
        outline:
          "border-border bg-card text-muted-foreground [a&]:hover:bg-accent [a&]:hover:text-accent-foreground",
        /* Neutro (versão, data): mesma altura dos tons, sem competir com status. */
        neutral: "border-border bg-muted/60 text-muted-foreground",
        /* Tons de status do protótipo (adesivo com contorno). */
        butter: "border-transparent bg-butter text-[#7a5510] shadow-sticker-sm dark:text-[#ffe9b0]",
        mint: "border-transparent bg-mint text-[#166b4d] shadow-sticker-sm dark:text-[#c9f5e3]",
        lilac: "border-transparent bg-lilac text-[#46307a] shadow-sticker-sm dark:text-[#e6dbff]",
        pink: "border-transparent bg-pink text-[#7a2d52] shadow-sticker-sm dark:text-[#5c1f3d]",
        sky: "border-transparent bg-sky text-[#245a86] shadow-sticker-sm dark:text-[#d6ecff]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant,
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "span"

  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
