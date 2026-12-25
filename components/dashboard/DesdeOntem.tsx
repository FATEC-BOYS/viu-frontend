'use client'

import Link from 'next/link'
import Sparkle from '@/components/atoms/Sparkle'
import StitchedCard from '@/components/atoms/StitchedCard'

/**
 * O que aconteceu enquanto você não estava.
 *
 * O onboarding responde "como eu começo?" e some. Esta é a pergunta seguinte,
 * a que se faz toda manhã pelos próximos dois anos: o cliente abriu o link, a
 * arte foi aprovada às onze da noite, a fatura caiu. Tudo isso existia
 * espalhado em Notificações e na aba de cada projeto — nada chegava aqui.
 *
 * Não precisou de tabela nova: Notificações já é o log de eventos do VIU.
 * Arte, feedback, aprovação, fatura, pagamento e assinatura escrevem lá a cada
 * mutação. O que faltava era alguém perguntar "e desde ontem?".
 */
import type { ProximoPasso } from './FilaDoDia'

export type Evento = {
  id: string
  titulo: string
  apoio?: string | null
  hora: string
  href?: string | null
}

function Linha({ evento }: { evento: Evento }) {
  return (
    <span className="flex items-start gap-3">
      <span className="w-[52px] shrink-0 rounded-full bg-butter-soft px-2 py-0.5 text-center text-[11px] font-extrabold tabular-nums text-[#7a5510] dark:text-butter">
        {evento.hora}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold">{evento.titulo}</span>
        {evento.apoio && (
          <span className="block truncate text-xs text-muted-foreground">{evento.apoio}</span>
        )}
      </span>
    </span>
  )
}

export default function DesdeOntem({
  eventos,
  proximoPasso = null,
}: {
  eventos: Evento[]
  proximoPasso?: ProximoPasso
}) {
  return (
    <StitchedCard className="h-full px-6 py-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-1.5 font-display text-base font-semibold">
          <Sparkle className="size-4" /> Desde ontem
        </h2>
        {eventos.length > 0 && (
          <span className="rounded-full bg-sky-soft px-2.5 py-1 text-[11px] font-extrabold text-[#245a86] dark:text-sky">
            {eventos.length === 1 ? '1 coisa' : `${eventos.length} coisas`}
          </span>
        )}
      </div>

      {eventos.length === 0 ? (
        <p className="flex flex-1 items-center text-sm font-semibold text-muted-foreground">
          {proximoPasso === 'arte'
            ? 'Assim que a primeira arte subir, tudo que acontecer com ela aparece aqui.'
            : proximoPasso === 'link'
              ? 'Com o link na mão do cliente, cada abertura e cada comentário entram nesta lista.'
              : 'Nada se moveu desde ontem. Nenhuma arte enviada, nenhum comentário, nenhuma decisão.'}
        </p>
      ) : (
        <ul className="flex flex-col">
          {eventos.map((evento) => (
            <li key={evento.id} className="border-b last:border-b-0">
              {evento.href ? (
                <Link
                  href={evento.href}
                  className="-mx-2 block rounded-2xl px-2 py-2.5 transition-colors hover:bg-sky-soft/70"
                >
                  <Linha evento={evento} />
                </Link>
              ) : (
                /* Nem todo evento tem para onde ir — assinatura vencida, por
                   exemplo. Melhor uma linha que não é link do que um link que
                   não leva a lugar nenhum. */
                <div className="px-0 py-2.5">
                  <Linha evento={evento} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </StitchedCard>
  )
}
