'use client'

import { useEffect, useId, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Loader2, Send } from 'lucide-react'
import Mascot from '@/components/atoms/Mascot'
import StickerButton from '@/components/atoms/StickerButton'
import StitchedInput from '@/components/atoms/StitchedInput'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { LIMITE_ASSUNTO, LIMITE_MENSAGEM, suporteApi, type ChamadoResumo } from '@/lib/suporte'

/**
 * O pedido de ajuda.
 *
 * O texto só é limpo depois que o servidor confirma: quem escreveu um relato
 * longo e tomou um erro de rede não pode ter que escrever de novo. Pelo mesmo
 * motivo, fechar a janela não apaga o rascunho.
 */
export default function PedirAjudaDialog({
  aberto, rascunho, onAbertoChange, onEnviado,
}: {
  aberto: boolean
  /** O que a pessoa já contou no chat. Ela lê e edita antes de enviar. */
  rascunho?: { assunto: string; mensagem: string }
  onAbertoChange: (aberto: boolean) => void
  onEnviado: (chamado: ChamadoResumo) => void
}) {
  const id = useId()
  const pathname = usePathname()
  const [assunto, setAssunto] = useState('')
  const [mensagem, setMensagem] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    if (!rascunho) return
    setAssunto(rascunho.assunto)
    setMensagem(rascunho.mensagem)
  }, [rascunho])

  const pronto = assunto.trim().length >= 3 && mensagem.trim().length >= 2

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    if (!pronto || enviando) return
    setEnviando(true)
    setErro(null)
    try {
      const chamado = await suporteApi.abrir({
        assunto: assunto.trim(), mensagem: mensagem.trim(), tela: pathname ?? undefined,
      })
      setAssunto('')
      setMensagem('')
      onEnviado(chamado)
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível enviar. Tente de novo.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={onAbertoChange}>
      <DialogContent className="stitched max-h-[92dvh] overflow-y-auto rounded-[var(--radius)] sm:max-w-lg">
        <DialogHeader className="flex-row items-center gap-3 space-y-0 text-left">
          <Mascot pose="oi" size={72} decorative className="shrink-0" />
          <div className="space-y-1">
            <DialogTitle className="font-display text-xl">Precisa de uma mãozinha?</DialogTitle>
            <DialogDescription>
              Conte o que aconteceu. A resposta chega aqui no VIU, em Ajuda.
            </DialogDescription>
          </div>
        </DialogHeader>

        <form onSubmit={enviar} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-assunto`}>Assunto</Label>
            <StitchedInput
              id={`${id}-assunto`}
              value={assunto}
              maxLength={LIMITE_ASSUNTO}
              onChange={(e) => setAssunto(e.target.value)}
              placeholder="Ex.: meu cliente não consegue abrir o link"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-mensagem`}>O que aconteceu?</Label>
            <Textarea
              id={`${id}-mensagem`}
              value={mensagem}
              maxLength={LIMITE_MENSAGEM}
              rows={5}
              onChange={(e) => setMensagem(e.target.value)}
              className="rounded-2xl border-lilac bg-paper focus-visible:border-lilac-deep"
              placeholder="O que você tentou fazer e o que apareceu na tela"
            />
            <p className="text-xs text-muted-foreground">Nunca envie senha, código ou dados de cartão.</p>
          </div>

          {erro && <p role="alert" className="text-sm font-semibold text-destructive">{erro}</p>}

          <DialogFooter>
            <StickerButton type="button" tone="ghost" onClick={() => onAbertoChange(false)}>Cancelar</StickerButton>
            <StickerButton type="submit" tone="pink" disabled={!pronto || enviando}>
              {enviando ? <Loader2 className="animate-spin" /> : <Send />}
              Enviar pedido
            </StickerButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
