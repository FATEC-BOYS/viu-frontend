'use client'

import { MousePointerClick, Mic, History, FileCheck2 } from 'lucide-react'
import StitchedCard from '@/components/atoms/StitchedCard'
import Reveal from './Reveal'

/** Quatro diferenciais em cards costurados pastel, argumento antes do rótulo. */
const DIFERENCIAIS = [
  {
    icone: MousePointerClick,
    titulo: 'Comentário no ponto exato',
    texto: 'Acaba o “muda aquele negócio ali”. O cliente clica onde está o problema.',
    cor: 'bg-pink-soft text-pink-deep',
  },
  {
    icone: Mic,
    titulo: 'Áudio junto da versão',
    texto: 'A voz do cliente fica salva ao lado da arte certa — não perdida numa conversa.',
    cor: 'bg-lilac-soft text-lilac-deep',
  },
  {
    icone: History,
    titulo: 'Histórico de versões',
    texto: 'Cada ajuste vira uma versão. Dá para ver o que mudou, quando e a pedido de quem.',
    cor: 'bg-butter-soft text-butter-deep',
  },
  {
    icone: FileCheck2,
    titulo: 'Aprovação com data e hora',
    texto: 'O “pode seguir” vira registro. É o que você mostra quando a cobrança vem depois.',
    cor: 'bg-mint-soft text-mint-deep',
  },
]

export default function Differentials() {
  return (
    <section className="border-t-2 border-dashed border-stitch/50 bg-pink-soft/30 px-6 py-20 md:py-28">
      <div className="mx-auto max-w-5xl">
        <Reveal className="max-w-2xl">
          <h2 className="text-balance font-display text-3xl font-semibold sm:text-4xl">
            O que muda no seu dia
          </h2>
        </Reveal>

        <div className="mt-12 grid gap-6 sm:grid-cols-2">
          {DIFERENCIAIS.map(({ icone: Icone, titulo, texto, cor }, i) => (
            <Reveal key={titulo} delay={i * 0.06}>
              <StitchedCard className="h-full p-7">
                <div className="flex items-center gap-3">
                  <span className={`grid size-11 shrink-0 place-items-center rounded-full ring-[3px] ring-white ${cor}`}>
                    <Icone aria-hidden className="size-5" strokeWidth={2.25} />
                  </span>
                  <h3 className="font-display text-lg font-semibold">{titulo}</h3>
                </div>
                <p className="mt-3 text-pretty leading-relaxed text-muted-foreground">{texto}</p>
              </StitchedCard>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}
