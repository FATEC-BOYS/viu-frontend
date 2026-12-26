import Pata from '@/components/atoms/Pata'

/**
 * Patinhas andando enquanto a resposta não vem.
 *
 * Quem pediu menos movimento vê a trilha parada: ver `.patinha` no globals.css.
 */
export default function Patinhas() {
  return (
    <div role="status" aria-label="Procurando a resposta" className="relative h-[52px] w-[190px]">
      {Array.from({ length: 6 }, (_, i) => (
        <Pata
          key={i}
          className="patinha absolute size-[23px] fill-pink-deep dark:fill-lilac-deep"
          style={{ left: 4 + i * 29, top: i % 2 ? 25 : 3, animationDelay: `${i * 0.17}s` }}
        />
      ))}
    </div>
  )
}
