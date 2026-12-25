'use client'

import Link from 'next/link'
import Mascot from '@/components/atoms/Mascot'
import Sparkle from '@/components/atoms/Sparkle'
import StitchedCard from '@/components/atoms/StitchedCard'

/** Solicitações pendentes da versão atual, sem inferir envio ou leitura. */
import type { ProximoPasso } from './FilaDoDia'

export type ItemParado = {
  id: string
  arte: string
  cliente: string
  dias: number
  aberto: boolean | null
  href: string
}

const ESQUENTA_A_PARTIR_DE = 4

export default function ParadoNoCliente({
  itens,
  proximoPasso = null,
}: {
  itens: ItemParado[]
  proximoPasso?: ProximoPasso
}) {
  const aindaNaoMandei = itens.length === 0 && proximoPasso !== null

  return (
    <StitchedCard className="h-full px-6 py-5">
      <h2 className="flex items-center gap-1.5 font-display text-base font-semibold">
        <Sparkle className="size-4" /> {aindaNaoMandei ? 'Prepare a revisão' : 'Aguardando decisão'}
      </h2>

      {itens.length === 0 ? (
        <div className="flex flex-1 items-center gap-3">
          <Mascot pose="arte" size={64} decorative className="shrink-0" />
          <p className="text-sm font-semibold text-muted-foreground">
          {proximoPasso === 'arte'
            ? 'Nada compartilhado ainda — primeiro sobe a arte, depois vai o link.'
            : proximoPasso === 'link'
              ? 'Você ainda não mandou nenhum link. É ele que põe a arte na mão do cliente.'
              : 'Nenhuma aprovação pendente da versão atual nas suas artes.'}
          </p>
        </div>
      ) : (
        <ul className="flex flex-col">
          {itens.map((item) => (
            <li key={item.id} className="border-b last:border-b-0">
              <Link
                href={item.href}
                className="-mx-2 flex items-start justify-between gap-3 rounded-2xl px-2 py-2.5 transition-colors hover:bg-lilac-soft/70"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">{item.arte}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {item.aberto === null
                      ? `Decisão solicitada a ${item.cliente}`
                      : item.aberto
                      ? `Há acesso registrado no link; aprovação pendente`
                      : `Sem acesso registrado no link`}
                  </span>
                </span>
                <span
                  className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-extrabold tabular-nums ${
                    item.dias >= ESQUENTA_A_PARTIR_DE
                      ? 'bg-butter text-[#7a5510] shadow-sticker-sm dark:text-[#ffe9b0]'
                      : 'bg-lilac-soft text-muted-foreground'
                  }`}
                >
                  {item.dias === 0 ? 'hoje' : item.dias === 1 ? '1 dia' : `${item.dias} dias`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </StitchedCard>
  )
}
