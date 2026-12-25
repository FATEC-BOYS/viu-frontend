'use client'

import Link from 'next/link'
import Mascot from '@/components/atoms/Mascot'
import Sparkle from '@/components/atoms/Sparkle'
import StitchedCard from '@/components/atoms/StitchedCard'

/**
 * Uma fila só, em vez de três cartões.
 *
 * Feedbacks, tarefas e prazos ocupavam um cartão cada, lado a lado e do mesmo
 * tamanho — como se decidir a prioridade entre eles fosse trabalho de quem
 * está lendo. Aqui vêm juntos e em ordem: primeiro o que outra pessoa está
 * esperando, depois o seu próprio roteiro, por último o que ainda tem prazo.
 *
 * O pino de 3px é a única cor da linha. Basta para o olho separar os tipos, e
 * é pouca o bastante para não competir com a arte em nenhuma outra tela.
 */
/**
 * O que falta para esta faixa ter dado.
 *
 * `null` quer dizer "nada falta" — a faixa está vazia porque está calma, e aí
 * a copy não deve mandar ninguém fazer nada.
 */
export type ProximoPasso = 'arte' | 'link' | null

export type ItemDaFila = {
  id: string
  tipo: 'feedback' | 'tarefa' | 'prazo'
  titulo: string
  apoio: string
  href: string
}

const PINO: Record<ItemDaFila['tipo'], string> = {
  feedback: 'bg-pink text-[#7a2d52] dark:text-[#5c1f3d]',
  tarefa: 'bg-lilac text-[#46307a] dark:text-[#e6dbff]',
  prazo: 'bg-mint text-[#166b4d] dark:text-[#c9f5e3]',
}

/**
 * O que o pino quer dizer, em palavras.
 *
 * Ele era `aria-hidden` e nada mais dizia o tipo: a cor era o único indicador,
 * invisível para quem usa leitor de tela e mudo para quem abre o VIU pela
 * primeira vez e ainda não aprendeu o código. A fila mistura três naturezas de
 * propósito — é o ponto dela — mas misturar sem nomear transfere para quem lê
 * o trabalho de adivinhar por que aquelas linhas estão juntas.
 */
const NOME_DO_TIPO: Record<ItemDaFila['tipo'], string> = {
  feedback: 'Feedback',
  tarefa: 'Tarefa',
  prazo: 'Prazo',
}

export default function FilaDoDia({
  itens,
  proximoPasso = null,
}: {
  itens: ItemDaFila[]
  proximoPasso?: ProximoPasso
}) {
  return (
    <StitchedCard className="h-full px-6 py-5">
      <h2 className="flex items-center gap-1.5 font-display text-base font-semibold">
        <Sparkle className="size-4" /> Precisa de você
      </h2>

      {itens.length === 0 ? (
        <div className="flex flex-1 items-center gap-3 rounded-[var(--radius)] border-2 border-dashed border-stitch bg-mint-soft/60 p-5">
          <Mascot pose="festa" size={64} decorative className="shrink-0" />
          <div>
            <p className="font-display text-sm font-semibold">
              {proximoPasso ? 'A fila ainda não começou' : 'Nada na fila'}
            </p>
            <p className="text-xs text-muted-foreground">
              {proximoPasso === 'arte'
                ? 'Suba a primeira arte: é dela que nascem feedback, prazo e aprovação.'
                : proximoPasso === 'link'
                  ? 'Mande o link da arte ao cliente — a fila enche com o que ele responder.'
                  : 'Nenhum feedback, tarefa ou prazo pedindo atenção agora.'}
            </p>
          </div>
        </div>
      ) : (
        <ul className="flex flex-col">
          {itens.map((item) => (
            <li key={`${item.tipo}-${item.id}`} className="border-b last:border-b-0">
              <Link
                href={item.href}
                className="-mx-2 flex items-center gap-3 rounded-2xl px-2 py-2.5 transition-colors hover:bg-pink-soft/70"
              >
                <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-extrabold shadow-sticker-sm ${PINO[item.tipo]}`}>{item.tipo === 'feedback' ? '💬' : item.tipo === 'tarefa' ? '✦' : '☀'}</span>
                <span className="min-w-0 flex-1">
                  <span className="sr-only">{NOME_DO_TIPO[item.tipo]}: </span>
                  <span className="block truncate text-sm font-bold">{item.titulo}</span>
                  <span className="block truncate text-xs text-muted-foreground">{item.apoio}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </StitchedCard>
  )
}
