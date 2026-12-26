/** A patinha do VIU. Herda a cor por `fill`; serve solta ou dentro de outro SVG. */
export default function Pata(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden {...props}>
      <ellipse cx="20" cy="27" rx="10" ry="8.5" />
      <ellipse cx="7.5" cy="18" rx="4" ry="5.4" transform="rotate(-24 7.5 18)" />
      <ellipse cx="15.5" cy="9.5" rx="4.1" ry="5.8" transform="rotate(-7 15.5 9.5)" />
      <ellipse cx="24.5" cy="9.5" rx="4.1" ry="5.8" transform="rotate(7 24.5 9.5)" />
      <ellipse cx="32.5" cy="18" rx="4" ry="5.4" transform="rotate(24 32.5 18)" />
    </svg>
  )
}
