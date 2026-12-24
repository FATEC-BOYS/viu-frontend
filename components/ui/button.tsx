import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-bold transition-all disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90",
        destructive:
          "bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40 dark:bg-destructive/60",
        outline:
          "border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground dark:bg-input/30 dark:border-input dark:hover:bg-input/50",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost:
          "hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent/50",
        link: "text-primary underline-offset-4 hover:underline",
        /* Adesivo glossy do protótipo: contorno branco, brilho em cima,
           levanta e gira um tiquinho no hover. */
        sticker:
          "bg-[linear-gradient(180deg,#ffa4cc,var(--pink-deep))] text-white shadow-sticker [text-shadow:0_1px_2px_rgb(122_45_82/35%)] hover:-translate-y-0.5 hover:-rotate-1 active:scale-[.97]",
        "sticker-mint":
          "bg-[linear-gradient(180deg,#8fe3c2,var(--mint-deep))] text-white shadow-sticker [text-shadow:0_1px_2px_rgb(22_107_77/35%)] hover:-translate-y-0.5 hover:-rotate-1 active:scale-[.97]",
        "sticker-lilac":
          "bg-[linear-gradient(180deg,#c3aef0,var(--lilac-deep))] text-white shadow-sticker [text-shadow:0_1px_2px_rgb(70_48_122/35%)] hover:-translate-y-0.5 hover:-rotate-1 active:scale-[.97]",
        "sticker-ghost":
          "bg-card text-ink shadow-[0_0_0_3px_var(--lilac-soft),0_6px_16px_rgb(155_126_217/16%)] hover:-translate-y-0.5 hover:-rotate-1 active:scale-[.97]",
      },
      size: {
        default: "h-10 px-5 py-2 has-[>svg]:px-4",
        sm: "h-8 gap-1.5 px-3.5 has-[>svg]:px-3",
        lg: "h-12 px-7 text-base has-[>svg]:px-5",
        icon: "size-9",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot : "button"

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
