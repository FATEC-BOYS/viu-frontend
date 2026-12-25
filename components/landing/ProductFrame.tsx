'use client'

import { Check, Mic } from 'lucide-react'
import StatusPill from '@/components/atoms/StatusPill'
import WashiTape from '@/components/atoms/WashiTape'

/**
 * O momento que define o produto, agora como página de caderno: argolas na
 * lateral, washi colando o topo, arte sobre canvas NEUTRO (chrome fofo,
 * canvas calmo) com pinos-adesivo de comentário e a coluna de feedbacks
 * em balõezinhos costurados.
 *
 * Conteúdo fictício e assumidamente exemplo — nome inventado, frase de
 * revisão como as do produto. Honesto desde que ninguém apresente como real.
 */
const ALTURAS_ONDA = [7, 12, 9, 16, 11, 18, 8, 14, 10, 6, 13, 9, 15, 8]

function Pino({ numero, className }: { numero: number; className: string }) {
  return (
    <span
      aria-hidden
      className={`absolute grid size-7 place-items-center rounded-full bg-pink-deep text-[11px] font-bold text-white shadow-sticker-sm ring-[3px] ring-white ${className}`}
    >
      {numero}
    </span>
  )
}

function Argolas() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-y-7 left-0 z-[2] flex flex-col justify-between"
    >
      {Array.from({ length: 7 }).map((_, i) => (
        // Cada argola é centrada NA borda do card (metade fora, metade
        // dentro), como espiral de caderno de verdade — antes ela flutuava
        // inteira dentro do card e parecia um oval solto.
        <span key={i} className="relative block h-[18px] w-9 -translate-x-1/2">
          {/* Furinho no papel, onde a argola entra. */}
          <span className="absolute left-[26px] top-1/2 size-[7px] -translate-y-1/2 rounded-full bg-background shadow-inner ring-1 ring-stitch/80" />
          <span className="absolute inset-0 rounded-full border-[3px] border-lilac-deep/70 shadow-[0_2px_5px_rgb(91_67_112/25%),inset_0_1px_0_rgb(255_255_255/55%)]" />
          {/* Brilhinho metálico no topo do arame. */}
          <span className="absolute left-[5px] top-[2px] h-[3px] w-3 -rotate-[8deg] rounded-full bg-white/70" />
        </span>
      ))}
    </div>
  )
}

export default function ProductFrame() {
  return (
    <div
      role="img"
      aria-label="Ilustração da interface do VIU: uma arte com dois pontos comentados, a coluna de feedbacks ao lado com um comentário de texto, um áudio e a arte aprovada."
      className="stitched relative overflow-visible rounded-[1.75rem] bg-card shadow-card"
    >
      <WashiTape className="-top-3 left-16" />
      <Argolas />

      <div aria-hidden className="flex items-center gap-2 border-b-2 border-dashed border-stitch/50 py-3 pl-14 pr-4">
        <span className="size-2.5 rounded-full bg-pink" />
        <span className="size-2.5 rounded-full bg-butter" />
        <span className="size-2.5 rounded-full bg-mint" />
        <span className="ml-2 truncate text-[11px] font-bold text-muted-foreground">
          Identidade Visual — TechStart · Logo v2
        </span>
        <StatusPill status="aguardando" className="ml-auto hidden shrink-0 sm:inline-flex" />
      </div>

      <div className="grid pl-8 sm:grid-cols-[1fr_250px]">
        {/* Área da arte sobre canvas neutro: cor saturada não encosta. */}
        <div className="relative bg-canvas/25 p-5 sm:p-6">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-canvas shadow-inner">
            <div aria-hidden className="flex h-full flex-col justify-between p-6">
              <div className="space-y-2.5">
                <span className="block h-2.5 w-14 rounded-full bg-white/50" />
                <span className="block h-7 w-3/5 rounded-md bg-white/70" />
                <span className="block h-7 w-2/5 rounded-md bg-white/45" />
              </div>
              <div className="flex items-end justify-between">
                <span className="size-12 rounded-xl bg-white/55" />
                <div className="space-y-1.5">
                  <span className="block h-1.5 w-24 rounded-full bg-white/40" />
                  <span className="block h-1.5 w-16 rounded-full bg-white/40" />
                </div>
              </div>
            </div>
            <Pino numero={1} className="left-[24%] top-[26%]" />
            <Pino numero={2} className="left-[66%] top-[64%]" />
          </div>
        </div>

        {/* Coluna de feedbacks */}
        <div className="space-y-3.5 border-t-2 border-dashed border-stitch/50 p-4 sm:border-l-2 sm:border-t-0">
          <div className="flex gap-2.5">
            <span aria-hidden className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-lilac-soft text-[9px] font-bold text-ink ring-2 ring-white">
              JS
            </span>
            <div className="min-w-0 flex-1 rounded-2xl rounded-bl-sm bg-lilac-soft/60 px-3 py-2">
              <p className="text-[11px] font-bold">
                João Santos <span className="font-normal text-muted-foreground">· ponto 1</span>
              </p>
              <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                A fonte está perfeita, mas o ícone poderia ser um pouco maior.
              </p>
            </div>
          </div>

          <div className="flex gap-2.5">
            <span aria-hidden className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-butter-soft text-[9px] font-bold text-ink ring-2 ring-white">
              JS
            </span>
            <div className="min-w-0 flex-1 rounded-2xl rounded-bl-sm bg-butter-soft/60 px-3 py-2">
              <p className="text-[11px] font-bold">
                João Santos <span className="font-normal text-muted-foreground">· ponto 2</span>
              </p>
              <span className="mt-1 flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1.5">
                <Mic aria-hidden className="size-3 shrink-0 text-pink-deep" />
                <span aria-hidden className="flex items-end gap-[2px]">
                  {ALTURAS_ONDA.map((h, i) => (
                    <span key={i} style={{ height: `${h}px` }} className="w-[2px] rounded-full bg-pink-deep/50" />
                  ))}
                </span>
                <span className="ml-auto text-[10px] tabular-nums text-muted-foreground">0:14</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-2xl bg-mint-soft px-3 py-2.5">
            <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-mint-deep ring-2 ring-white">
              <Check className="size-3.5 text-white" />
            </span>
            <p className="text-[11px] leading-snug">
              <span className="font-bold">Aprovada ♡</span>{' '}
              <span className="text-muted-foreground">por João Santos, 10/09</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
