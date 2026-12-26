import type { ReactNode } from 'react'
import { Check, Link2, Mail } from 'lucide-react'
import Mascot, { type MascotPose } from '@/components/atoms/Mascot'
import Sparkle from '@/components/atoms/Sparkle'
import { cn } from '@/lib/utils'
import { aperto, CAI, CHEGA, MOLA, toque, VAI, type Pose, type Passo } from './linhaDoTempo'
import e from './tour.module.css'

export interface Peca {
  classe: string
  conteudo?: ReactNode
  estilo?: React.CSSProperties
  inicio: Partial<Pose>
  passos: Passo[]
  /** Movimento de um pedaço da peça, como o nome que cresce dentro da arte. */
  dentro?: { seletor: string; quadros: Keyframe[]; inicio: number; duracao: number; curva: string }
}

export interface Cena {
  fundo: 'rosa' | 'lilas' | 'manteiga' | 'menta'
  titulo: ReactNode
  texto: ReactNode
  /** Duração do movimento. Depois dele, a cena fica parada até a pessoa avançar. */
  total: number
  pecas: Peca[]
}

/* ---------- desenhos ---------- */

const pata = (
  <svg viewBox="0 0 40 40" className="block w-full">
    <ellipse cx="20" cy="27" rx="10" ry="8.5" />
    <ellipse cx="7.5" cy="18" rx="4" ry="5.4" transform="rotate(-24 7.5 18)" />
    <ellipse cx="15.5" cy="9.5" rx="4.1" ry="5.8" transform="rotate(-7 15.5 9.5)" />
    <ellipse cx="24.5" cy="9.5" rx="4.1" ry="5.8" transform="rotate(7 24.5 9.5)" />
    <ellipse cx="32.5" cy="18" rx="4" ry="5.4" transform="rotate(24 32.5 18)" />
  </svg>
)

/** A arte que viaja pelo tour. É um exemplo inventado, igual para todo mundo. */
function Arte({ recorte = '0 0 150 188', nomeMaior = false }: { recorte?: string; nomeMaior?: boolean }) {
  return (
    <svg viewBox={recorte} preserveAspectRatio="xMidYMid slice" className="block size-full">
      <rect width="150" height="188" fill="#ff9d7a" />
      <circle cx="75" cy="86" r="50" fill="#ffd98a" />
      <path d="M0 128q38-22 75-4t75-6v70H0z" fill="#e8617c" />
      <path d="M0 150q40-16 80-2t70-6v46H0z" fill="#8c3b6b" />
      <g fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".9">
        <path d="M62 62q-7-8 0-15t0-15" />
        <path d="M78 62q-7-8 0-15t0-15" />
      </g>
      <path d="M42 72h56v22a27 27 0 01-27 27h-2a27 27 0 01-27-27z" fill="#fffaf4" />
      <path d="M98 78h6a10 10 0 010 21h-7" fill="none" stroke="#fffaf4" strokeWidth="6" />
      <ellipse cx="70" cy="73" rx="24" ry="5" fill="#7b4030" />
      <rect x="36" y="122" width="68" height="6" rx="3" fill="#fffaf4" />
      <g data-nome className={cn(e.nome, nomeMaior && e.nomeMaior)}>
        <text x="75" y="166" textAnchor="middle" className="font-display" fontWeight="600" fontSize="16" fill="#fff">
          Café Aurora
        </text>
      </g>
    </svg>
  )
}

const NomeDaMascote = () => (
  <>
    <span className="dark:hidden">Winkie</span>
    <span className="hidden dark:inline">Abigail</span>
  </>
)

/* ---------- peças que se repetem ---------- */

const mascote = (pose: MascotPose, inicio: Partial<Pose>, passos: Passo[]): Peca => ({
  classe: '',
  conteudo: <div className={e.respira}><Mascot pose={pose} size={170} decorative /></div>,
  inicio,
  passos,
})

const onda = (x: number, y: number, t: number): Peca => ({
  classe: e.onda,
  inicio: { x, y, s: 0.3 },
  passos: [[t, 40, { o: 0.9 }], [t + 40, 460, { s: 1.5, o: 0 }, 'ease-out']],
})

/** Surge no lugar com um pulinho. */
const surge = (classe: string, conteudo: ReactNode, x: number, y: number, t: number, r = 0, s = 1): Peca => ({
  classe,
  conteudo,
  inicio: { x, y, s: 0.3, r: r * 4 },
  passos: [[t, 60, { o: 1 }], [t, 400, { s, r }, MOLA]],
})

const pino = (n: number, x: number, y: number, t: number): Peca[] => [
  onda(x, y + 8, t + 230),
  {
    classe: cn(e.pino, 'font-display'),
    conteudo: n,
    inicio: { x, y: y - 90 },
    passos: [[t, 60, { o: 1 }], [t, 240, { y, sx: 1.1, sy: 0.85 }, CAI], [t + 240, 320, { sx: 1, sy: 1 }, MOLA]],
  },
]

const audio = (
  <div className={e.som}>
    {[10, 18, 13, 22, 9, 16, 20, 12, 17, 8, 14].map((altura, i) => (
      <i key={i} style={{ height: altura, animationDelay: `-${i * 0.13}s` }} />
    ))}
  </div>
)

const certo = <Check className="size-7" strokeWidth={4} />

const CORES = ['#ff7eb6', '#9b7ed9', '#4fc79b', '#f5b93f', '#7cc0f5']
const confete = (t: number): Peca[] =>
  Array.from({ length: 34 }, (_, i) => {
    const angulo = (i / 34) * 2 * Math.PI + (i % 3) * 0.2
    const forca = 95 + ((i * 37) % 80)
    const x = 180 + Math.cos(angulo) * forca * 1.15
    const y = 89 + Math.sin(angulo) * forca * 0.8
    const giro = (i * 83) % 360
    return {
      classe: e.confete,
      estilo: { background: CORES[i % CORES.length] },
      inicio: { x: 180, y: 140, s: 0.4 },
      passos: [
        [t, 30, { o: 1 }],
        [t, 520, { x, y, s: 1, r: giro }, CHEGA],
        [t + 520, 1250, { y: y + 165 + (i % 5) * 18, x: x + (i % 2 ? 14 : -14), r: giro + 320, o: 0 }, 'ease-in'],
      ],
    }
  })

/** Carimbo, confete e a mascote comemorando, nos dois tours. */
const aprovado = (t: number): Peca[] => [
  {
    classe: cn(e.carimbo, 'font-display'),
    conteudo: 'Aprovado',
    inicio: { y: 140, s: 3, r: -24 },
    passos: [[t, 60, { o: 1 }], [t, 230, { s: 1, r: -11 }, CAI], [t + 840, 480, { x: 110, y: 172, s: 1.05, r: -14 }, CHEGA]],
  },
  ...confete(t + 220),
  mascote('festa', { x: 274, y: 480, s: 0.98 }, [
    [t + 700, 60, { o: 1 }],
    [t + 740, 420, { y: 196, sx: 0.94, sy: 1.08 }, CHEGA],
    [t + 1160, 200, { y: 236, sx: 1.08, sy: 0.92 }, CAI],
    [t + 1360, 380, { y: 226, sx: 1, sy: 1 }, MOLA],
  ]),
]

const arteAprovada = (t: number): Passo[] => [
  [t + 220, 90, { s: 0.99, r: -1 }],
  [t + 310, 360, { s: 1.05, r: 0 }, MOLA],
  [t + 840, 480, { x: 112, y: 172, s: 1.12, r: -4 }, CHEGA],
]

const PEGADAS: Peca[] = [[22, 352], [52, 318], [88, 338], [116, 300], [150, 318], [176, 282]].map(([x, y], i) => ({
  classe: e.pata,
  conteudo: pata,
  inicio: { x, y, r: 52, s: 0.3 },
  passos: [[i * 130, 200, { o: 1, s: 1 }, MOLA], [1500 + i * 90, 350, { o: 0, s: 0.7 }]],
}))

const FAISCAS: Peca[] = [[70, 90, 1], [300, 150, 0.7], [60, 220, 0.6], [312, 268, 1], [104, 48, 0.6]].map(([x, y, s], i) => ({
  classe: e.faisca,
  conteudo: <Sparkle className="size-full fill-inherit" />,
  inicio: { x, y, s: 0, r: -60 },
  passos: [[1400 + i * 110, 60, { o: 1 }], [1400 + i * 110, 460, { s, r: 0 }, MOLA]],
}))

/* ---------- as cenas ---------- */

export const cenasDoDesigner = (nome: string): Cena[] => [
  {
    fundo: 'rosa',
    titulo: <>Oi, {nome}! Eu sou a <NomeDaMascote /> ♡</>,
    texto: 'Vem ver o caminho de uma arte no VIU, do envio até o “aprovado”.',
    total: 3000,
    pecas: [
      ...PEGADAS,
      mascote('oi', { y: 470 }, [
        [760, 20, { o: 1 }],
        [780, 420, { y: 168, sx: 0.92, sy: 1.1 }, CHEGA],
        [1200, 240, { y: 206, sx: 1.12, sy: 0.88 }, CAI],
        [1440, 420, { sx: 1, sy: 1, y: 198 }, MOLA],
        [1900, 170, { r: -7 }], [2070, 200, { r: 6 }], [2270, 200, { r: -4 }], [2470, 240, { r: 0 }],
      ]),
      surge(cn(e.fala, 'font-display'), 'Au au! Bora?', 270, 62, 1750, 3),
      ...FAISCAS,
    ],
  },
  {
    fundo: 'lilas',
    titulo: 'Mande a arte e ela vira um link',
    texto: 'Seu cliente abre pelo WhatsApp e vê na hora, sem precisar criar conta.',
    total: 6400,
    pecas: [
      { classe: e.zona, conteudo: 'Solte sua arte aqui', inicio: { y: 180, s: 0.9 }, passos: [[0, 350, { o: 1, s: 1 }, CHEGA], [620, 120, { s: 1.05 }, 'ease-out'], [740, 300, { s: 1 }, MOLA], [2500, 350, { o: 0, s: 0.85 }]] },
      { classe: e.arte, conteudo: <Arte />, inicio: { x: 210, y: -130, r: 18 }, passos: [[240, 40, { o: 1 }], [280, 380, { x: 180, y: 168, r: -3, sx: 1.06, sy: 0.92 }, CAI], [660, 380, { sx: 1, sy: 1, r: 0, y: 160 }, MOLA], [2450, 420, { s: 0.16, y: 180 }, VAI], [2790, 80, { o: 0 }]] },
      {
        classe: e.progresso, conteudo: <i />, inicio: { y: 278, s: 0.6 },
        passos: [[1050, 280, { o: 1, s: 1 }, MOLA], [2150, 200, { o: 0, s: 0.8 }]],
        dentro: { seletor: 'i', quadros: [{ transform: 'scaleX(0)' }, { transform: 'scaleX(.62)', offset: 0.5 }, { transform: 'none' }], inicio: 1250, duracao: 850, curva: 'ease-in-out' },
      },
      { classe: e.certo, conteudo: certo, inicio: { x: 246, y: 80, s: 0 }, passos: [[2050, 40, { o: 1 }], [2050, 360, { s: 1 }, MOLA], [2480, 250, { o: 0, s: 0.4 }]] },
      { classe: cn(e.chip, 'font-display'), conteudo: <><Link2 className="size-[18px]" strokeWidth={2.6} />Link da Café Aurora</>, inicio: { y: 180, s: 0.3 }, passos: [[2760, 60, { o: 1 }], [2760, 420, { s: 1 }, MOLA], [3250, 450, { y: 118 }, VAI], [4640, 170, { x: 160, s: 0.9 }, 'ease-out'], [4810, 620, { x: 262, y: 176, s: 0.22, r: 14 }, VAI], [5380, 60, { o: 0 }]] },
      { classe: cn(e.botao, e.botaoLilas, 'font-display'), conteudo: 'Enviar ao cliente', inicio: { y: 216, s: 0.6 }, passos: [[3350, 60, { o: 1 }], [3350, 380, { s: 1 }, MOLA], ...aperto(4250), [4640, 300, { o: 0, y: 236 }]] },
      { classe: e.cursor, conteudo: pata, inicio: { x: 330, y: 370 }, passos: [[3400, 150, { o: 1 }], [3500, 650, { x: 214, y: 238 }, CHEGA], ...toque(4200), [4640, 260, { o: 0, y: 268 }]] },
      onda(206, 216, 4300),
      { classe: cn(e.fone, 'font-display'), conteudo: 'Seu cliente', inicio: { x: 470, y: 196, r: 12 }, passos: [[4460, 60, { o: 1 }], [4520, 650, { x: 262, r: 4 }, CHEGA], [5420, 110, { r: 7, s: 1.04 }, 'ease-out'], [5530, 350, { r: 4, s: 1 }, MOLA]] },
      { classe: e.recado, conteudo: <><Arte recorte="0 30 150 110" />Sua arte! ♡</>, inicio: { x: 260, y: 210, s: 0.3, r: 4 }, passos: [[5480, 60, { o: 1 }], [5480, 420, { s: 1 }, MOLA]] },
      mascote('arte', { x: -90, y: 250, s: 0.88 }, [[4740, 60, { o: 1 }], [4800, 620, { x: 108 }, CHEGA], [5560, 180, { y: 228 }, 'ease-out'], [5740, 260, { y: 250 }, MOLA]]),
    ],
  },
  {
    fundo: 'manteiga',
    titulo: 'Cada comentário no lugar certo',
    texto: 'Por texto ou áudio, bem em cima da arte. Você ajusta e sobe uma nova versão.',
    total: 6200,
    pecas: [
      {
        classe: e.arte, conteudo: <Arte />, inicio: { s: 0.5 },
        passos: [[0, 120, { o: 1 }], [0, 520, { s: 1.62 }, MOLA], [4300, 160, { s: 1.52 }, 'ease-in'], [4460, 480, { s: 1.62 }, MOLA]],
        dentro: { seletor: '[data-nome]', quadros: [{ transform: 'scale(1)' }, { transform: 'scale(1.55)' }], inicio: 4460, duracao: 520, curva: MOLA },
      },
      ...pino(1, 150, 166, 700),
      surge(cn(e.balao, 'bg-pink-soft'), 'Amei essa xícara!', 86, 102, 1080, -3),
      ...pino(2, 284, 270, 1900),
      surge(cn(e.balao, 'bg-lilac-soft'), 'Aumenta o nome?', 270, 222, 2280, 3),
      ...pino(3, 136, 232, 3000),
      surge(cn(e.balao, 'bg-mint-soft'), audio, 82, 258, 3380, -2),
      { classe: cn(e.selo, 'font-display'), conteudo: 'Versão 1', inicio: { x: 274, y: 44, r: 5 }, passos: [[450, 200, { o: 1 }], [4380, 120, { o: 0, s: 0.6 }]] },
      surge(cn(e.selo, 'font-display'), 'Versão 2', 274, 44, 4520, 5, 1.18),
      surge(e.certo, certo, 284, 270, 5000, 0, 0.72),
    ],
  },
  {
    fundo: 'menta',
    titulo: 'Agora peça a aprovação',
    texto: <>O link sozinho não pede nada. Clique em <strong className="text-foreground">Solicitar aprovação</strong> no projeto e o cliente decide.</>,
    total: 6000,
    pecas: [
      { classe: e.arte, conteudo: <Arte nomeMaior />, inicio: { s: 1.62 }, passos: [[0, 60, { o: 1 }], [60, 560, { y: 130, s: 1.05 }, VAI], ...arteAprovada(3860)] },
      { classe: cn(e.botao, e.botaoLilas, 'font-display'), conteudo: 'Solicitar aprovação', inicio: { y: 292, s: 0.5 }, passos: [[600, 60, { o: 1 }], [600, 400, { s: 1 }, MOLA], ...aperto(1650), [2050, 260, { o: 0, s: 0.7 }]] },
      onda(216, 292, 1700),
      { classe: cn(e.selo, 'font-display'), conteudo: 'Seu cliente foi avisado', inicio: { y: 246, s: 0.3 }, passos: [[2080, 60, { o: 1 }], [2080, 400, { s: 1 }, MOLA], [2700, 300, { y: 226, o: 0 }]] },
      { classe: cn(e.botao, e.botaoMenta, 'font-display'), conteudo: 'Amei, aprovado!', inicio: { y: 294, s: 0.4 }, passos: [[2700, 60, { o: 1 }], [2700, 420, { s: 1.08 }, MOLA], [3580, 120, { s: 0.95 }], [3700, 260, { s: 1.1 }, MOLA], [4060, 240, { o: 0, s: 1.3 }, 'ease-out']] },
      { classe: e.cursor, conteudo: pata, inicio: { x: 340, y: 390 }, passos: [[800, 50, { o: 1 }], [850, 720, { x: 226, y: 314 }, CHEGA], ...toque(1600), [2050, 420, { x: 310, y: 372, o: 0 }], [2850, 60, { x: 20, y: 390 }], [2910, 50, { o: 1 }], [2960, 560, { x: 214, y: 316 }, CHEGA], ...toque(3560), [3980, 300, { o: 0, y: 360 }]] },
      onda(206, 294, 3650),
      ...aprovado(3860),
    ],
  },
]

export const cenasDoCliente = (nome: string): Cena[] => [
  {
    fundo: 'rosa',
    titulo: <>Oi, {nome}! Eu sou a <NomeDaMascote /> ♡</>,
    texto: 'Toque em cima da arte e conte o que achou, por texto ou áudio.',
    total: 4600,
    pecas: [
      { classe: e.arte, conteudo: <Arte />, inicio: { x: 214, y: 178, s: 0.5 }, passos: [[0, 120, { o: 1 }], [0, 520, { s: 1.5 }, MOLA]] },
      mascote('oi', { x: -90, y: 284, s: 0.82 }, [[500, 60, { o: 1 }], [560, 620, { x: 78 }, CHEGA], [1240, 170, { r: -7 }], [1410, 200, { r: 6 }], [1610, 240, { r: 0 }]]),
      { classe: e.cursor, conteudo: pata, inicio: { x: 350, y: 390 }, passos: [[1500, 80, { o: 1 }], [1580, 650, { x: 262, y: 276 }, CHEGA], ...toque(2260), [2700, 400, { x: 176, y: 170 }, VAI], ...toque(3240), [3700, 300, { o: 0, y: 210 }]] },
      ...pino(1, 254, 252, 2300),
      surge(cn(e.balao, 'bg-lilac-soft'), 'Aumenta o nome?', 266, 204, 2680, 3),
      ...pino(2, 170, 146, 3280),
      surge(cn(e.balao, 'bg-mint-soft'), audio, 118, 100, 3660, -3),
    ],
  },
  {
    fundo: 'menta',
    titulo: 'Amou? É só aprovar',
    texto: <>Quer mudar algo? Escolha <strong className="text-foreground">Pedir um ajuste</strong> e você recebe uma nova versão.</>,
    total: 4400,
    pecas: [
      { classe: e.arte, conteudo: <Arte nomeMaior />, inicio: { y: 130, s: 0.6 }, passos: [[0, 120, { o: 1 }], [0, 480, { s: 1.05 }, MOLA], ...arteAprovada(2200)] },
      { classe: cn(e.botao, e.botaoClaro, 'font-display'), conteudo: 'Pedir um ajuste', inicio: { y: 344, s: 0.4 }, passos: [[650, 60, { o: 1 }], [650, 380, { s: 0.92 }, MOLA], [2300, 240, { o: 0 }]] },
      { classe: cn(e.botao, e.botaoMenta, 'font-display'), conteudo: 'Amei, aprovado!', inicio: { y: 274, s: 0.4 }, passos: [[450, 60, { o: 1 }], [450, 400, { s: 1.08 }, MOLA], [1900, 120, { s: 0.95 }], [2020, 260, { s: 1.1 }, MOLA], [2300, 240, { o: 0, s: 1.3 }, 'ease-out']] },
      { classe: e.cursor, conteudo: pata, inicio: { x: 340, y: 390 }, passos: [[1100, 80, { o: 1 }], [1180, 640, { x: 220, y: 298 }, CHEGA], ...toque(1880), [2300, 300, { o: 0, y: 350 }]] },
      onda(208, 274, 1980),
      ...aprovado(2200),
    ],
  },
  {
    fundo: 'lilas',
    titulo: 'Trabalha com outro designer?',
    texto: <>Clique em <strong className="text-foreground">Chamar designer</strong> no seu painel e mande o convite pelo WhatsApp.</>,
    total: 4400,
    pecas: [
      mascote('oi', { x: -90, y: 250, s: 0.86 }, [[100, 60, { o: 1 }], [160, 560, { x: 88 }, CHEGA], [1500, 160, { r: 7, y: 238 }, 'ease-out'], [1660, 320, { r: 0, y: 250 }, MOLA]]),
      { classe: cn(e.fone, 'font-display'), conteudo: 'Outro designer', inicio: { x: 470, y: 192, r: 12 }, passos: [[500, 60, { o: 1 }], [560, 620, { x: 266, r: 4 }, CHEGA], [2360, 110, { r: 7, s: 1.04 }, 'ease-out'], [2470, 350, { r: 4, s: 1 }, MOLA]] },
      { classe: cn(e.chip, 'font-display'), conteudo: <><Mail className="size-[18px]" strokeWidth={2.4} />Vem pro VIU!</>, inicio: { x: 104, y: 128, s: 0.3, r: -8 }, passos: [[900, 60, { o: 1 }], [900, 400, { s: 1, r: -4 }, MOLA], [1660, 340, { x: 180, y: 70, r: 4 }, 'ease-out'], [2000, 380, { x: 266, y: 170, s: 0.3, r: 12 }, CAI], [2380, 60, { o: 0 }]] },
      surge(cn(e.recado, 'text-center'), 'Bora! ♡', 262, 196, 2460, 4),
      surge(e.certo, certo, 262, 256, 3000),
      ...[[204, 84], [330, 108], [196, 292]].map(([x, y], i): Peca => ({
        classe: e.faisca, conteudo: <Sparkle className="size-full fill-inherit" />, inicio: { x, y, s: 0, r: -60 },
        passos: [[3100 + i * 120, 60, { o: 1 }], [3100 + i * 120, 460, { s: 1, r: 0 }, MOLA]],
      })),
    ],
  },
]
