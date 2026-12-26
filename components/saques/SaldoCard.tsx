'use client'

import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Wallet, Lock } from 'lucide-react'
import { formatReais, type SaldoInfo } from '@/lib/pagamentos'
import Mascot from '@/components/atoms/Mascot'
import WashiTape from '@/components/atoms/WashiTape'

/**
 * Card de saldo.
 *
 * Saiu de dentro da página para poder ser testado: renderizar a página inteira
 * arrastaria o fetch e o resto do fluxo junto.
 */

// --- animated balance counter ---
function useCountUp(target: number, duration = 900) {
  const [value, setValue] = useState(0)
  const raf = useRef<number>(0)
  const start = useRef<number | null>(null)
  const from = useRef(0)

  useEffect(() => {
    from.current = value
    start.current = null
    cancelAnimationFrame(raf.current)

    function tick(ts: number) {
      if (!start.current) start.current = ts
      const pct = Math.min((ts - start.current) / duration, 1)
      // cubic ease out
      const ease = 1 - Math.pow(1 - pct, 3)
      setValue(Math.round(from.current + (target - from.current) * ease))
      if (pct < 1) raf.current = requestAnimationFrame(tick)
    }

    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [target]) // eslint-disable-line react-hooks/exhaustive-deps

  return value
}

export default function SaldoCard({ info }: { info: SaldoInfo }) {
  const displayCents = useCountUp(info.saldo)
  const temBloqueio = info.saldoBloqueado > 0

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 22 }}
      className="stitched relative rounded-[18px] border border-lilac/60 bg-lilac-soft/40 px-5 py-4"
    >
<WashiTape />
      <div className="relative z-10 flex flex-wrap items-center gap-x-8 gap-y-3">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <span className="grid size-6 place-items-center rounded-full bg-mint-soft"><Wallet className="h-3.5 w-3.5 text-mint-deep" /></span>
            <p className="font-display text-xs font-semibold uppercase tracking-wide text-ink-soft">Saldo disponível</p>
          </div>
          <motion.p className="font-display text-3xl font-semibold tabular-nums text-foreground" key={info.saldo}>
            {formatReais(displayCents)}
          </motion.p>
        </div>
        <div className="flex gap-6">
          <div>
            <p className="text-[11px] text-muted-foreground">Total recebido</p>
            <p className="text-sm font-medium tabular-nums text-mint-deep">{info.totalRecebidoFormatado}</p>
          </div>
          <div>
            <p className="text-[11px] text-muted-foreground">Total sacado</p>
            <p className="text-sm font-medium tabular-nums">{info.totalSacadoFormatado}</p>
          </div>
        </div>
        <Mascot pose="coracao" size={56} decorative className="ml-auto hidden sm:block" />
      </div>
        {/*
          Só aparece quando há algo travado. O saldo acima já vem descontado —
          sem esta linha o número simplesmente encolhe, e o designer não tem
          como saber que o dinheiro existe e está retido, não perdido.
        */}
        {temBloqueio && (
          <div className="relative z-10 mt-3 flex items-start gap-2 rounded-[18px] border border-butter bg-butter-soft/60 px-4 py-3">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-butter-deep" />
            <div>
              <p className="text-[11px] uppercase tracking-wide text-butter-deep">
                Bloqueado em disputa
              </p>
              <p className="text-sm font-medium tabular-nums text-ink">
                {info.saldoBloqueadoFormatado}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Valor retido enquanto a disputa não é resolvida. Ele volta para o
                saldo disponível assim que for resolvida a seu favor.
              </p>
            </div>
          </div>
        )}
    </motion.div>
  )
}
