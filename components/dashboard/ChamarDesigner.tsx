'use client'

import { useState } from 'react'
import { Check, Copy, Loader2, MessageCircle } from 'lucide-react'
import { toast } from 'sonner'
import Mascot from '@/components/atoms/Mascot'
import StickerButton from '@/components/atoms/StickerButton'
import StitchedInput from '@/components/atoms/StitchedInput'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { conviteDesignerApi, linkDoConvite, whatsappDoConvite } from '@/lib/conviteDesigner'

/**
 * O cliente leva o VIU a outro designer com quem trabalha.
 *
 * O link nasce no clique e vale para um designer só, porque quem aceita recebe
 * o contato do cliente. Isso está escrito antes de ele enviar.
 */
export default function ChamarDesigner() {
  const [link, setLink] = useState<string | null>(null)
  const [criando, setCriando] = useState(false)
  const [copiado, setCopiado] = useState(false)

  async function criar() {
    setCriando(true)
    try {
      setLink(linkDoConvite(await conviteDesignerApi.criar(), window.location.origin))
    } catch (err) {
      toast.error((err as Error)?.message ?? 'Não foi possível criar o convite agora.')
    } finally {
      setCriando(false)
    }
  }

  async function copiar() {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 1600)
    } catch {
      toast.error('Não foi possível copiar. Selecione o link e copie.')
    }
  }

  return (
    <section
      aria-labelledby="chamar-designer"
      className="stitched flex flex-wrap items-center gap-4 rounded-[var(--radius)] border border-border bg-lilac-soft/60 px-5 py-4 shadow-card"
    >
      <Mascot pose="coracao" size={64} decorative />
      <div className="min-w-[12rem] flex-1">
        <h2 id="chamar-designer" className="font-display text-lg font-semibold leading-tight">Trabalha com outro designer?</h2>
        <p className="mt-0.5 text-sm font-semibold text-muted-foreground">Chame para o VIU e aprove tudo no mesmo lugar.</p>
      </div>
      <StickerButton tone="lilac" onClick={() => void criar()} disabled={criando}>
        {criando && <Loader2 className="animate-spin" />}
        Chamar designer
      </StickerButton>

      <Dialog open={!!link} onOpenChange={(aberto) => { if (!aberto) setLink(null) }}>
        <DialogContent className="stitched rounded-[var(--radius)] p-6 sm:max-w-md">
          <DialogHeader className="text-left">
            <DialogTitle className="font-display text-xl">Mande para o seu designer</DialogTitle>
            <DialogDescription>
              O link serve para um designer e vale por 30 dias. Quem aceitar recebe seu nome e contato.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="link-do-convite">Link do convite</Label>
            <div className="flex items-center gap-2">
              <StitchedInput id="link-do-convite" readOnly value={link ?? ''} onFocus={(e) => e.currentTarget.select()} />
              <StickerButton tone="ghost" size="icon" onClick={() => void copiar()} aria-label={copiado ? 'Link copiado' : 'Copiar link'} className="shrink-0 rounded-full">
                {copiado ? <Check /> : <Copy />}
              </StickerButton>
            </div>
          </div>
          <StickerButton asChild tone="mint">
            <a href={link ? whatsappDoConvite(link) : undefined} target="_blank" rel="noopener noreferrer">
              <MessageCircle />
              Enviar pelo WhatsApp
            </a>
          </StickerButton>
        </DialogContent>
      </Dialog>
    </section>
  )
}
