'use client'

import { useEffect, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import StickerButton from '@/components/atoms/StickerButton'
import { cn } from '@/lib/utils'
import type { Cena } from './cenas'
import { trilhas } from './linhaDoTempo'
import estilos from './tour.module.css'

/**
 * O palco: monta as peças da cena e toca a linha do tempo de cada uma.
 *
 * Só desenho, então é escondido de leitor de tela; quem conta a história é o
 * título e o texto. Quem pediu menos movimento vê a cena já no quadro final.
 */
function Palco({ cena }: { cena: Cena }) {
  const palco = useRef<HTMLDivElement>(null)
  const quadro = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = palco.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const caber = new ResizeObserver(() => {
      if (quadro.current)
        quadro.current.style.transform = `scale(${Math.min(el.clientWidth / 360, el.clientHeight / 380)})`
    })
    caber.observe(el)
    return () => caber.disconnect()
  }, [])

  useEffect(() => {
    const el = quadro.current
    if (!el || typeof el.animate !== 'function') return
    const vivas: Animation[] = []
    cena.pecas.forEach((peca, i) => {
      const alvo = el.children[i]
      for (const quadros of trilhas(peca.inicio, peca.passos, cena.total))
        vivas.push(alvo.animate(quadros, { duration: cena.total, fill: 'both' }))
      if (peca.dentro) {
        const { seletor, quadros, inicio, duracao, curva } = peca.dentro
        const pedaco = alvo.querySelector(seletor)
        if (pedaco) vivas.push(pedaco.animate(quadros, { delay: inicio, duration: duracao, easing: curva, fill: 'both' }))
      }
    })
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) vivas.forEach((a) => a.finish())
    return () => vivas.forEach((a) => a.cancel())
  }, [cena])

  return (
    <div
      ref={palco}
      aria-hidden
      className={cn('relative mx-3 min-h-0 flex-1 touch-pan-y overflow-hidden rounded-3xl', estilos.palco, estilos[cena.fundo])}
    >
      <div ref={quadro} className={estilos.cena}>
        {cena.pecas.map((peca, i) => (
          <div key={i} className={cn(estilos.peca, peca.classe)} style={peca.estilo}>{peca.conteudo}</div>
        ))}
      </div>
    </div>
  )
}

export default function Tour({
  cenas, rotuloFinal, onFechar, focoAoSair,
}: {
  cenas: Cena[]
  rotuloFinal: string
  onFechar: () => void
  /** O campo por onde a pessoa começa, quando existe na tela. */
  focoAoSair?: string
}) {
  const [indice, setIndice] = useState(0)
  const [aberto, setAberto] = useState(true)
  const toqueX = useRef<number | null>(null)
  const cena = cenas[indice]
  const ultima = indice === cenas.length - 1

  function fechar() {
    setAberto(false)
    onFechar()
  }
  const ir = (passo: number) => setIndice((i) => Math.min(Math.max(i + passo, 0), cenas.length - 1))

  return (
    <Dialog.Root open={aberto} onOpenChange={(a) => { if (!a) fechar() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[rgb(91_67_112/42%)] backdrop-blur-[7px] dark:bg-[rgb(12_5_22/66%)]" />
        <Dialog.Content
          // Clicar fora não descarta: o tour só aparece sozinho uma vez.
          onInteractOutside={(ev) => ev.preventDefault()}
          onOpenAutoFocus={(ev) => { ev.preventDefault(); (ev.currentTarget as HTMLElement | null)?.focus() }}
          onCloseAutoFocus={(ev) => {
            const campo = focoAoSair ? document.getElementById(focoAoSair) : null
            if (campo) { ev.preventDefault(); campo.focus() }
          }}
          onKeyDown={(ev) => {
            if (ev.key === 'ArrowRight') ir(1)
            if (ev.key === 'ArrowLeft') ir(-1)
          }}
          className="fixed left-1/2 top-1/2 z-50 flex h-[min(calc(100dvh-1.5rem),680px)] w-[min(calc(100vw-1.5rem),460px)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[30px] bg-paper text-ink shadow-sticker outline-none"
        >
          <div className="flex items-center gap-3 pb-1 pl-6 pr-2.5 pt-2.5">
            <div
              role="progressbar"
              aria-label={`Cena ${indice + 1} de ${cenas.length}`}
              aria-valuemin={1}
              aria-valuemax={cenas.length}
              aria-valuenow={indice + 1}
              className="flex flex-1 gap-1.5"
            >
              {cenas.map((_, i) => (
                <span key={i} className="h-[7px] flex-1 overflow-hidden rounded-full bg-lilac-soft">
                  <span className={cn('block h-full origin-left rounded-full bg-pink-deep transition-transform duration-500 motion-reduce:transition-none', i > indice && 'scale-x-0')} />
                </span>
              ))}
            </div>
            <button type="button" onClick={fechar} className="min-h-11 rounded-full px-3.5 font-display text-[15px] font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
              Pular
            </button>
          </div>

          <div
            className="flex min-h-0 flex-1 flex-col"
            onPointerDown={(ev) => { toqueX.current = ev.clientX }}
            onPointerUp={(ev) => {
              if (toqueX.current === null) return
              const andou = ev.clientX - toqueX.current
              toqueX.current = null
              if (Math.abs(andou) > 45) ir(andou < 0 ? 1 : -1)
            }}
          >
            <Palco key={indice} cena={cena} />
          </div>

          <div key={indice} aria-live="polite" className={cn('min-h-[8.25rem] px-6 pt-4', estilos.texto)}>
            <Dialog.Title className="text-balance font-display text-[1.6rem] font-semibold leading-[1.12]">{cena.titulo}</Dialog.Title>
            <Dialog.Description className="mt-1.5 text-pretty font-semibold text-muted-foreground">{cena.texto}</Dialog.Description>
          </div>

          <div className="flex items-center justify-between gap-2 px-4 pb-5 pt-2 sm:px-6">
            <button
              type="button"
              onClick={() => ir(-1)}
              className={cn('min-h-11 rounded-full px-2 font-display text-[15px] font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring', indice === 0 && 'invisible')}
            >
              Voltar
            </button>
            <StickerButton className="h-11 rounded-full px-4 text-[15px] sm:px-5 sm:text-base" onClick={ultima ? fechar : () => ir(1)}>
              {ultima ? rotuloFinal : indice === 0 ? 'Bora!' : 'Continuar'}
            </StickerButton>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
