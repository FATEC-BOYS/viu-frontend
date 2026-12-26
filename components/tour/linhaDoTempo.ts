/**
 * O motor das cenas: cada peça tem uma linha do tempo só.
 *
 * Um passo é [início, duração, destino, curva], em milissegundos, e o que o
 * destino não cita é herdado do anterior. Dá para ler o movimento de cima a
 * baixo. O palco mede 360 × 380 e x/y são o centro da peça.
 */
export interface Pose {
  x: number
  y: number
  /** Escala geral; `sx`/`sy` achatam e esticam por cima dela. */
  s: number
  sx: number
  sy: number
  r: number
  o: number
}
export type Passo = [inicio: number, duracao: number, destino: Partial<Pose>, curva?: string]

export const MOLA = 'cubic-bezier(.3,1.7,.45,1)'
export const CHEGA = 'cubic-bezier(.2,.8,.25,1)'
export const CAI = 'cubic-bezier(.55,0,.9,.6)'
export const VAI = 'cubic-bezier(.6,0,.3,1)'

const PARADA: Pose = { x: 180, y: 190, s: 1, sx: 1, sy: 1, r: 0, o: 0 }

const transform = (p: Pose) =>
  `translate(${p.x}px,${p.y}px) translate(-50%,-50%) rotate(${p.r}deg) scale(${p.s * p.sx},${p.s * p.sy})`

/**
 * Movimento e opacidade saem em trilhas separadas, para a peça poder surgir
 * enquanto já se mexe. Dentro de uma trilha os passos não se sobrepõem.
 */
export function trilhas(inicio: Partial<Pose>, passos: Passo[], total: number): Keyframe[][] {
  const montar = (vale: (d: Partial<Pose>) => boolean, css: (p: Pose) => Keyframe) => {
    let pose: Pose = { ...PARADA, ...inicio }
    const quadros: Keyframe[] = [{ ...css(pose), offset: 0 }]
    for (const [t, d, destino, curva = 'ease'] of passos) {
      if (!vale(destino)) continue
      quadros.push({ ...css(pose), offset: t / total, easing: curva })
      pose = { ...pose, ...destino }
      quadros.push({ ...css(pose), offset: (t + d) / total })
    }
    quadros.push({ ...css(pose), offset: 1 })
    return quadros
  }
  return [
    montar((d) => Object.keys(d).some((k) => k !== 'o'), (p) => ({ transform: transform(p) })),
    montar((d) => d.o !== undefined, (p) => ({ opacity: p.o })),
  ]
}

export const toque = (t: number): Passo[] => [
  [t, 130, { s: 0.78 }, 'ease-out'],
  [t + 130, 220, { s: 1 }, MOLA],
]
export const aperto = (t: number): Passo[] => [
  [t, 120, { s: 0.9 }, 'ease-out'],
  [t + 120, 260, { s: 1 }, MOLA],
]
