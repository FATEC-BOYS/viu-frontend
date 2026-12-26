'use client'

import { useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { MessageCircleHeart, Send } from 'lucide-react'
import Mascot from '@/components/atoms/Mascot'
import StickerButton from '@/components/atoms/StickerButton'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  assistenteApi, chamadoDaConversa, LIMITE_PERGUNTA, TELA_DO_DESTINO,
  type MensagemDaAjuda, type RespostaDaAjuda,
} from '@/lib/assistente'
import { pedirTour } from '@/lib/tour'
import { cn } from '@/lib/utils'
import Patinhas from './Patinhas'

type Fala = MensagemDaAjuda & Partial<Pick<RespostaDaAjuda, 'destino' | 'oferecerChamado'>>

/**
 * A conversa com a Winkie (claro) ou a Abigail (escuro).
 *
 * Fica só na memória da página: recarregar apaga, e nada é guardado no servidor.
 * O nome troca por CSS, como a mascote, para não piscar na hidratação.
 */
export default function ChatDeAjuda({
  aberto, onAbertoChange, onAbrirChamado,
}: {
  aberto: boolean
  onAbertoChange: (aberto: boolean) => void
  onAbrirChamado: (rascunho: { assunto: string; mensagem: string }) => void
}) {
  const campo = useId()
  const fim = useRef<HTMLDivElement>(null)
  const [falas, setFalas] = useState<Fala[]>([])
  const [texto, setTexto] = useState('')
  const [pensando, setPensando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    fim.current?.scrollIntoView?.({ block: 'end' })
  }, [falas, pensando, erro, aberto])

  async function consultar(conversa: Fala[]) {
    setPensando(true)
    setErro(null)
    try {
      const r = await assistenteApi.perguntar(conversa)
      setFalas([...conversa, { de: 'assistente', texto: r.resposta, destino: r.destino, oferecerChamado: r.oferecerChamado }])
    } catch (err) {
      const codigo = (err as { codigoServidor?: string }).codigoServidor
      setErro(
        codigo === 'ASSISTENTE_LIMITE'
          ? 'Preciso de uma pausa agora. Você pode abrir um chamado e a gente responde.'
          : 'Não consegui responder agora. Tente de novo ou abra um chamado.',
      )
    } finally {
      setPensando(false)
    }
  }

  function enviar() {
    const pergunta = texto.trim()
    if (!pergunta || pensando) return
    const conversa: Fala[] = [...falas, { de: 'pessoa', texto: pergunta }]
    setFalas(conversa)
    setTexto('')
    void consultar(conversa)
  }

  const abrirChamado = () => onAbrirChamado(chamadoDaConversa(falas))
  const respostas = falas.filter((f) => f.de === 'assistente').length

  return (
    <Dialog open={aberto} onOpenChange={onAbertoChange}>
      <DialogContent className="stitched flex h-[min(620px,92dvh)] flex-col gap-0 overflow-hidden rounded-[var(--radius)] p-5 sm:max-w-md">
        <DialogHeader className="flex-row items-center gap-3 space-y-0 border-b-2 border-dashed border-stitch pb-3 pr-6 text-left">
          <span key={respostas} className={cn('shrink-0', respostas > 0 && 'mascote-pulinho')}>
            <Mascot pose={respostas > 0 ? 'coracao' : 'oi'} size={60} decorative />
          </span>
          <div>
            <DialogTitle className="font-display text-xl">
              <span className="dark:hidden">Winkie</span>
              <span className="hidden dark:inline">Abigail</span>
            </DialogTitle>
            <DialogDescription>Ajuda do VIU · atendimento automático</DialogDescription>
          </div>
        </DialogHeader>

        <div role="log" aria-label="Conversa com a ajuda" className="min-h-0 flex-1 space-y-3 overflow-y-auto py-4">
          <Balao de="assistente">
            Oi! Eu sou a <span className="dark:hidden">Winkie</span><span className="hidden dark:inline">Abigail</span> ♡
            {' '}Travou em alguma coisa?
          </Balao>

          {falas.map((f, i) => (
            <Balao key={i} de={f.de}>
              {f.texto}
              {(f.destino || f.oferecerChamado) && (
                <span className="mt-2 flex flex-wrap gap-2">
                  {f.destino && (
                    <StickerButton asChild size="sm" tone="lilac">
                      <Link href={TELA_DO_DESTINO[f.destino].href} onClick={() => onAbertoChange(false)}>
                        {TELA_DO_DESTINO[f.destino].rotulo}
                      </Link>
                    </StickerButton>
                  )}
                  {f.oferecerChamado && (
                    <StickerButton size="sm" tone="pink" onClick={abrirChamado}>Abrir chamado</StickerButton>
                  )}
                </span>
              )}
            </Balao>
          ))}

          {pensando && <Patinhas />}

          {erro && (
            <div role="alert" className="rounded-2xl border-2 border-dashed border-pink px-4 py-3 text-sm font-semibold">
              <p>{erro}</p>
              <span className="mt-2 flex flex-wrap gap-2">
                <StickerButton size="sm" tone="ghost" onClick={() => void consultar(falas)}>Tentar de novo</StickerButton>
                <StickerButton size="sm" tone="pink" onClick={abrirChamado}>Abrir chamado</StickerButton>
              </span>
            </div>
          )}
          <div ref={fim} />
        </div>

        <form
          onSubmit={(e) => { e.preventDefault(); enviar() }}
          className="space-y-2 border-t-2 border-dashed border-stitch pt-3"
        >
          <Label htmlFor={campo} className="sr-only">Sua pergunta</Label>
          <div className="flex items-end gap-2">
            <Textarea
              id={campo}
              rows={1}
              value={texto}
              maxLength={LIMITE_PERGUNTA}
              placeholder="Escreva sua dúvida"
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); enviar() }
              }}
              className="max-h-28 min-h-11 resize-none rounded-3xl border-lilac bg-paper focus-visible:border-lilac-deep"
            />
            <StickerButton type="submit" size="icon" aria-label="Enviar pergunta" className="shrink-0 rounded-full" disabled={!texto.trim() || pensando}>
              <Send />
            </StickerButton>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">Responde com IA. Não envie senha nem código.</p>
            <span className="flex flex-wrap items-center gap-x-4">
              <button
                type="button"
                onClick={abrirChamado}
                className="inline-flex min-h-8 items-center gap-1 text-xs font-bold text-primary underline-offset-4 hover:underline"
              >
                <MessageCircleHeart aria-hidden className="size-3.5" />
                Falar com uma pessoa
              </button>
              <button
                type="button"
                onClick={() => { onAbertoChange(false); pedirTour() }}
                className="inline-flex min-h-8 items-center gap-1 text-xs font-bold text-primary underline-offset-4 hover:underline"
              >
                Ver o tour
              </button>
            </span>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function Balao({ de, children }: { de: MensagemDaAjuda['de']; children: React.ReactNode }) {
  const pessoa = de === 'pessoa'
  return (
    <div className={cn('flex', pessoa ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'balao-entra max-w-[86%] whitespace-pre-wrap break-words rounded-3xl px-4 py-2.5 text-sm font-semibold text-ink',
          pessoa ? 'rounded-br-md bg-lilac-soft' : 'rounded-bl-md bg-pink-soft',
        )}
      >
        {children}
      </div>
    </div>
  )
}
