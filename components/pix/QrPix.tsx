import { useMemo } from 'react'
import { encode } from 'uqr'
import Pata from '@/components/atoms/Pata'
import { cn } from '@/lib/utils'

/** Margem branca que a norma pede em volta; sem ela o leitor não acha o código. */
const MARGEM = 4
/** Lado do olho, os três quadrados dos cantos. */
const OLHO = 7
/** Quanto a quina de um ponto arredonda; 0.5 vira bolinha. */
const CANTO = 0.5
/**
 * Raio do espaço da patinha, em fração do lado. Tira perto de 3% dos pontos, e a
 * correção M refaz até 15%. Q refaz mais, só que com pontos menores: nos testes
 * de leitura fora de foco, M foi melhor.
 */
const RAIO_DA_PATA = 0.1

/**
 * O QR do Pix desenhado pelo VIU, com a patinha no meio.
 *
 * Sai do mesmo texto do "copia e cola", então os dois não têm como divergir. As
 * cores são fixas nos dois temas: leitor de banco espera escuro sobre branco, e
 * QR invertido falha em boa parte deles.
 */
export default function QrPix({ texto, className }: { texto: string; className?: string }) {
  const { lado, centro, raio, pontos } = useMemo(() => {
    const { data, size } = encode(texto, { ecc: 'M', border: 0 })
    const meio = size / 2
    const vao = size * RAIO_DA_PATA
    const noOlho = (x: number, y: number) =>
      (y < OLHO && (x < OLHO || x >= size - OLHO)) || (y >= size - OLHO && x < OLHO)
    const cheio = (x: number, y: number) =>
      !!data[y]?.[x] && !noOlho(x, y) && Math.hypot(x + 0.5 - meio, y + 0.5 - meio) > vao

    // Vizinhos se fundem, e só a quina livre dos dois lados é redonda. Pontos
    // soltos deixam o código claro, e câmera fora de foco perde o contraste.
    let d = ''
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (!cheio(x, y)) continue
        const [cima, baixo, esq, dir] = [cheio(x, y - 1), cheio(x, y + 1), cheio(x - 1, y), cheio(x + 1, y)]
        const canto = (a: boolean, b: boolean) => (a || b ? 0 : CANTO)
        const [ce, cd, bd, be] = [canto(cima, esq), canto(cima, dir), canto(baixo, dir), canto(baixo, esq)]
        d +=
          `M${x + ce} ${y}H${x + 1 - cd}` + (cd ? `a${cd} ${cd} 0 0 1 ${cd} ${cd}` : '') +
          `V${y + 1 - bd}` + (bd ? `a${bd} ${bd} 0 0 1 -${bd} ${bd}` : '') +
          `H${x + be}` + (be ? `a${be} ${be} 0 0 1 -${be} -${be}` : '') +
          `V${y + ce}` + (ce ? `a${ce} ${ce} 0 0 1 ${ce} -${ce}` : '') + 'Z'
      }
    }
    return { lado: size, centro: meio, raio: vao, pontos: d }
  }, [texto])

  return (
    <svg
      role="img"
      aria-label="QR Code do Pix"
      viewBox={`${-MARGEM} ${-MARGEM} ${lado + 2 * MARGEM} ${lado + 2 * MARGEM}`}
      className={cn('block rounded-3xl bg-white', className)}
    >
      <rect x={-MARGEM} y={-MARGEM} width="100%" height="100%" fill="#fff" />
      <path d={pontos} fill="#3b2458" />
      {[[0, 0], [lado - OLHO, 0], [0, lado - OLHO]].map(([x, y]) => (
        <g key={`${x}-${y}`} fill="#3b2458">
          {/* Moldura reta de propósito: com canto redondo, o OpenCV não lia nenhum. */}
          <path fillRule="evenodd" d={`M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5z`} />
          <rect x={x + 2} y={y + 2} width="3" height="3" rx="0.9" />
        </g>
      ))}
      <Pata x={centro - raio * 0.88} y={centro - raio * 0.88} width={raio * 1.76} height={raio * 1.76} fill="#c22f70" />
    </svg>
  )
}
