'use client'

import Link from 'next/link'
import Mascot from '@/components/atoms/Mascot'
import Sparkle from '@/components/atoms/Sparkle'
import StickerButton from '@/components/atoms/StickerButton'
import Reveal from './Reveal'

/**
 * Fecho com mascote em festa e a resposta de preço que já existia:
 * beta aberto, grátis enquanto durar, sem cartão. Nada inventado.
 */
export default function ClosingCta({ ctaHref }: { ctaHref: string }) {
  return (
    <section className="paper-grid relative overflow-hidden border-t-2 border-dashed border-stitch/50 px-6 py-24 md:py-32">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[360px] bg-gradient-to-t from-pink-soft/70 to-transparent"
      />
      <Sparkle className="absolute left-[12%] top-16 size-5 -rotate-12 opacity-70" />
      <Sparkle className="absolute right-[14%] top-24 size-4 rotate-12 opacity-60" />

      <Reveal className="mx-auto max-w-3xl text-center">
        <Mascot pose="festa" size={150} decorative className="mx-auto" />
        <h2 className="mt-6 text-balance font-display text-3xl font-semibold leading-[1.12] sm:text-4xl md:text-5xl">
          Seu cliente não precisa mudar. Só precisa de um lugar melhor para estar.
        </h2>

        <div className="mt-10 flex flex-col items-center gap-4">
          <StickerButton tone="pink" size="lg" asChild>
            <Link href={ctaHref}>Criar conta grátis</Link>
          </StickerButton>
          <p className="text-sm font-semibold text-muted-foreground">
            O VIU está em beta aberto — grátis enquanto durar, sem cartão.
          </p>
        </div>
      </Reveal>
    </section>
  )
}
