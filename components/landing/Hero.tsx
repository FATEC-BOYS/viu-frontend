'use client'

import Link from 'next/link'
import Mascot from '@/components/atoms/Mascot'
import Sparkle from '@/components/atoms/Sparkle'
import StickerButton from '@/components/atoms/StickerButton'
import StatusPillGroup from '@/components/molecules/StatusPillGroup'
import Reveal from './Reveal'
import ProductFrame from './ProductFrame'

/**
 * `ctaHref` vem de cima porque só a página sabe se há sessão.
 * "Ver como funciona" é âncora — não existe rota de demo no app.
 * Headline do protótipo aprovado: "Mandou a arte. Viu? Aprovou."
 * O resto da copy é a que já existia (claims honestos, sem inventar).
 */
export default function Hero({ ctaHref }: { ctaHref: string }) {
  return (
    <section className="paper-grid relative overflow-hidden px-5 pb-20 pt-14 sm:px-6 md:pb-28 md:pt-20">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[460px] bg-gradient-to-b from-lilac-soft/70 via-pink-soft/40 to-transparent"
      />
      <Sparkle className="absolute left-[6%] top-16 size-5 rotate-12 opacity-70" />
      <Sparkle className="absolute right-[8%] top-28 size-4 -rotate-12 opacity-60" />

      <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-14">
        <Reveal>
          <p className="inline-flex items-center gap-2 rounded-full bg-card px-4 py-1.5 text-sm font-bold text-ink shadow-sticker-sm">
            <Sparkle className="size-3.5" /> Para quem vive de entregar design
          </p>

          <h1 className="mt-6 text-balance font-display text-[2.9rem] font-semibold leading-[1.04] sm:text-6xl">
            Mandou a arte.
            <br />
            <span className="text-pink-deep">Viu?</span> Aprovou.
          </h1>

          <p className="mt-6 max-w-xl text-pretty text-lg leading-relaxed text-muted-foreground">
            Seu cliente comenta no ponto exato da arte, grava um áudio se for mais fácil, e aprova
            com data e hora. Você para de caçar decisão em conversa de WhatsApp.
          </p>

          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <StickerButton tone="pink" size="lg" className="w-full sm:w-auto" asChild>
              <Link href={ctaHref}>Criar conta grátis</Link>
            </StickerButton>
            <StickerButton tone="ghost" size="lg" className="w-full sm:w-auto" asChild>
              <Link href="#como-funciona">Ver como funciona</Link>
            </StickerButton>
          </div>

          <p className="mt-5 text-sm text-muted-foreground">
            Seu cliente abre a arte pelo link, sem instalar nada. Para comentar e aprovar, entra na conta.
          </p>

          <StatusPillGroup className="mt-8" />
        </Reveal>

        <Reveal delay={0.08} className="relative">
          <ProductFrame />
          {/* z-20: a menina fica NA FRENTE das argolas e do card, nunca
              atrás do arame. No mobile ela aparece menorzinha, encostada
              no canto sem sair da tela. */}
          <Mascot
            pose="arte"
            size={118}
            decorative
            className="absolute -bottom-7 left-0 z-20 origin-bottom-left rotate-[-4deg] scale-[0.72] sm:-bottom-9 sm:-left-6 sm:scale-100"
          />
        </Reveal>
      </div>
    </section>
  )
}
