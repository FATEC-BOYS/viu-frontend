/**
 * Patinhas andando enquanto a resposta não vem.
 *
 * Quem pediu menos movimento vê a trilha parada: ver `.patinha` no globals.css.
 */
export default function Patinhas() {
  return (
    <div role="status" aria-label="Procurando a resposta" className="relative h-[52px] w-[190px]">
      {Array.from({ length: 6 }, (_, i) => (
        <svg
          key={i}
          viewBox="0 0 40 40"
          aria-hidden
          className="patinha absolute size-[23px] fill-pink-deep dark:fill-lilac-deep"
          style={{ left: 4 + i * 29, top: i % 2 ? 25 : 3, animationDelay: `${i * 0.17}s` }}
        >
          <ellipse cx="20" cy="27" rx="10" ry="8.5" />
          <ellipse cx="7.5" cy="18" rx="4" ry="5.4" transform="rotate(-24 7.5 18)" />
          <ellipse cx="15.5" cy="9.5" rx="4.1" ry="5.8" transform="rotate(-7 15.5 9.5)" />
          <ellipse cx="24.5" cy="9.5" rx="4.1" ry="5.8" transform="rotate(7 24.5 9.5)" />
          <ellipse cx="32.5" cy="18" rx="4" ry="5.4" transform="rotate(24 32.5 18)" />
        </svg>
      ))}
    </div>
  )
}
