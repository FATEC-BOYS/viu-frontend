'use client'

import { Upload, Link2, Check } from 'lucide-react'
import Sparkle from '@/components/atoms/Sparkle'
import StitchedCard from '@/components/atoms/StitchedCard'
import Reveal from './Reveal'

/**
 * Três passos, três verbos, três cards costurados com washi.
 * `scroll-mt` compensa o header fixo na âncora "Ver como funciona".
 */
const PASSOS = [
  {
    icone: Upload,
    titulo: 'Envie',
    texto: 'Organize as artes por projeto e envie novas versões para manter o histórico das entregas.',
    cor: 'bg-lilac-soft text-lilac-deep',
    giro: '-rotate-1',
  },
  {
    icone: Link2,
    titulo: 'Compartilhe',
    texto: 'Envie o link para o cliente visualizar a arte. Para comentar e aprovar, ele entra na conta.',
    cor: 'bg-butter-soft text-butter-deep',
    giro: 'rotate-1',
  },
  {
    icone: Check,
    titulo: 'Aprove',
    texto: 'O cliente comenta na arte, grava um áudio ou registra a aprovação com data e hora.',
    cor: 'bg-mint-soft text-mint-deep',
    giro: '-rotate-1',
  },
]

export default function HowItWorks() {
  return (
    <section id="como-funciona" className="paper-grid scroll-mt-24 px-6 py-20 md:py-28">
      <div className="mx-auto max-w-6xl">
        <Reveal className="max-w-2xl">
          <h2 className="flex items-center gap-3 text-balance font-display text-3xl font-semibold sm:text-4xl">
            Do arquivo ao aceite, em três passos <Sparkle className="size-5 shrink-0" />
          </h2>
          <p className="mt-4 text-pretty text-lg leading-relaxed text-muted-foreground">
            É o mesmo caminho que você já faz hoje — só que sem as partes que se perdem no meio.
          </p>
        </Reveal>

        <ol className="mt-14 grid gap-8 md:grid-cols-3">
          {PASSOS.map(({ icone: Icone, titulo, texto, cor, giro }, i) => (
            <Reveal key={titulo} delay={i * 0.08}>
              <li>
                <StitchedCard washi className={`h-full p-7 ${giro}`}>
                  <div className="flex items-center gap-3">
                    <span className={`grid size-12 shrink-0 place-items-center rounded-full ring-[3px] ring-white ${cor}`}>
                      <Icone aria-hidden className="size-5" strokeWidth={2.25} />
                    </span>
                    <span className="font-display text-sm font-semibold text-muted-foreground">
                      passo 0{i + 1}
                    </span>
                  </div>
                  <h3 className="mt-5 font-display text-2xl font-semibold">{titulo}</h3>
                  <p className="mt-2.5 text-pretty leading-relaxed text-muted-foreground">{texto}</p>
                </StitchedCard>
              </li>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  )
}
