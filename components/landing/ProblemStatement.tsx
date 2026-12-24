'use client'

import Mascot from '@/components/atoms/Mascot'
import Sparkle from '@/components/atoms/Sparkle'
import StitchedCard from '@/components/atoms/StitchedCard'
import Reveal from './Reveal'

/**
 * O problema, mostrado em vez de descrito: a conversa que o VIU substitui,
 * agora em balõezinhos pastel dentro de um card costurado com washi.
 * As mensagens são inventadas — não é print de conversa de ninguém.
 */
const CONVERSA = [
  { de: 'cliente', texto: 'oi! deu uma olhada na arte?' },
  { de: 'voce', texto: 'mandei ontem 🙂 chegou aí?' },
  { de: 'cliente', texto: 'acho que perdi, manda de novo?' },
  { de: 'cliente', audio: '2:47' },
  { de: 'cliente', texto: 'muda aquele negócio ali do lado esquerdo' },
  { de: 'voce', texto: 'o ícone ou o texto?' },
  { de: 'cliente', texto: 'então… tá aprovado assim mesmo?' },
]

export default function ProblemStatement() {
  return (
    <section className="border-y-2 border-dashed border-stitch/50 bg-lilac-soft/40 px-6 py-20 md:py-28">
      <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-2 lg:gap-20">
        <Reveal>
          <h2 className="text-balance font-display text-3xl font-semibold sm:text-4xl md:text-[2.75rem] md:leading-[1.12]">
            Chega de caçar feedback no <span className="text-pink-deep">WhatsApp</span>.
          </h2>
          <p className="mt-6 text-pretty text-lg leading-relaxed text-muted-foreground">
            Áudios perdidos. Prints sem contexto. Arquivos chamados{' '}
            <span className="whitespace-nowrap rounded-full bg-card px-2.5 py-0.5 font-mono text-[0.85em] font-bold text-ink shadow-sticker-sm">
              final_v2_agora_vai.pdf
            </span>
            . E, no fim, ninguém sabe dizer quem aprovou o quê, nem quando.
          </p>
          <p className="mt-4 flex items-center gap-2 text-pretty text-lg leading-relaxed text-muted-foreground">
            A criatividade merece um processo tão limpo quanto o resultado final.
            <Sparkle className="size-4 shrink-0" />
          </p>
          <Mascot pose="dormindo" size={130} decorative className="mt-6 hidden lg:block" />
        </Reveal>

        <Reveal delay={0.08}>
          <StitchedCard
            washi
            role="img"
            aria-label="Uma conversa de aplicativo de mensagens em que o cliente perde o arquivo, manda um áudio de dois minutos e pede para mudar 'aquele negócio ali', sem ninguém saber se a arte foi aprovada."
            className="mx-auto flex w-full max-w-sm -rotate-1 flex-col gap-2.5 p-6"
          >
            {CONVERSA.map((msg, i) => (
              <div key={i} className={`flex ${msg.de === 'voce' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[82%] px-3.5 py-2 text-sm font-semibold leading-snug ${
                    msg.de === 'voce'
                      ? 'rounded-2xl rounded-br-sm bg-mint-soft text-ink'
                      : 'rounded-2xl rounded-bl-sm bg-lilac-soft text-ink'
                  }`}
                >
                  {msg.audio ? (
                    <span className="flex items-center gap-2">
                      <span aria-hidden className="grid size-6 place-items-center rounded-full bg-card text-[10px] shadow-sticker-sm">
                        ▶
                      </span>
                      <span aria-hidden className="flex items-end gap-[2px]">
                        {[6, 11, 8, 14, 9, 15, 7, 12, 10, 6, 13].map((h, j) => (
                          <span key={j} style={{ height: `${h}px` }} className="w-[2px] rounded-full bg-lilac-deep/50" />
                        ))}
                      </span>
                      <span className="tabular-nums text-xs text-muted-foreground">{msg.audio}</span>
                    </span>
                  ) : (
                    msg.texto
                  )}
                </div>
              </div>
            ))}
          </StitchedCard>
        </Reveal>
      </div>
    </section>
  )
}
