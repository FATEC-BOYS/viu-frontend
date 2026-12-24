'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Textarea } from '@/components/ui/textarea'
import Mascot from '@/components/atoms/Mascot'
import StickerButton from '@/components/atoms/StickerButton'

/**
 * "É a sua vez" no lugar onde o cliente está: embaixo, no celular.
 *
 * O caminho antigo para decidir pelo telefone tinha três toques e nenhum
 * aviso: a única alça na base dizia "Comentários" e contava comentários; a aba
 * "Aprovações" só existia dentro da gaveta; e os botões eram `size="sm"` num
 * cartão. No desktop a coluna de 380px deixava tudo à vista — some justamente
 * no aparelho em que o link é aberto.
 *
 * Some sozinha quando não é a vez de quem está olhando, então não disputa
 * espaço com a arte no resto do tempo.
 */

export default function BarraDecisao({
  versaoNumero,
  decidindo,
  aoDecidir,
}: {
  versaoNumero: number | null
  decidindo: boolean
  aoDecidir: (
    status: 'APROVADO' | 'REJEITADO',
    comentario?: string,
  ) => Promise<{ ok: boolean; erro?: string }>
}) {
  const [pedindoAjuste, setPedindoAjuste] = useState(false)
  const [motivo, setMotivo] = useState('')

  async function decidir(status: 'APROVADO' | 'REJEITADO', comentario?: string) {
    const r = await aoDecidir(status, comentario)
    if (!r.ok) {
      toast.error(r.erro ?? 'Não foi possível registrar a decisão.')
      return
    }
    toast.success(status === 'APROVADO' ? '♡ Aprovado! Registramos aqui com data e hora.' : 'Pedido de ajuste enviado ♡')
    setPedindoAjuste(false)
    setMotivo('')
  }

  return (
    <div className="shrink-0 border-t-2 border-dashed border-stitch bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-card lg:hidden">
      <div className="flex items-center gap-3">
        <Mascot pose="coracao" size={54} decorative />
        <div className="min-w-0">
          <p className="font-display text-base font-semibold leading-tight">É a sua vez ♡</p>
          <p className="text-xs text-muted-foreground">
            Esta versão aguarda sua decisão
            {versaoNumero ? <> · <span className="font-mono">v{versaoNumero}</span></> : null}
            {' '}— sua escolha fica registrada aqui.
          </p>
        </div>
      </div>

      {pedindoAjuste ? (
        <div className="mt-2 flex flex-col gap-2">
          {/*
            O motivo não é gentileza: sem ele o designer recebe de volta o que
            já tinha. O backend recusa REJEITADO sem comentário (422
            RECUSA_SEM_MOTIVO) — o botão travado aqui só evita que a pessoa
            descubra a regra levando um erro.
          */}
          <Textarea
            autoFocus
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="O que precisa mudar? Conta pra gente ♡"
            className="min-h-20 rounded-[1.25rem] border-2 border-dashed border-stitch bg-background text-sm"
          />
          <div className="flex gap-2">
            <StickerButton
              tone="lilac"
              className="h-12 flex-1 text-base"
              disabled={decidindo || motivo.trim().length === 0}
              onClick={() => decidir('REJEITADO', motivo.trim())}
            >
              {decidindo ? 'Enviando…' : 'Enviar pedido'}
            </StickerButton>
            <StickerButton
              tone="ghost"
              className="h-12"
              disabled={decidindo}
              onClick={() => {
                setPedindoAjuste(false)
                setMotivo('')
              }}
            >
              Cancelar
            </StickerButton>
          </div>
        </div>
      ) : (
        /* `h-12` e largura dividida: é o alvo de toque, não um botão de
           formulário. O polegar precisa acertar sem zoom. */
        <div className="mt-2 flex gap-2">
          <StickerButton tone="mint" className="h-14 flex-[1.25] text-base" disabled={decidindo} onClick={() => decidir('APROVADO')}>
            {decidindo ? 'Enviando…' : '✓ Amei, aprovado!'}
          </StickerButton>
          <StickerButton
            tone="ghost"
            className="h-14 flex-1 text-base"
            disabled={decidindo}
            onClick={() => setPedindoAjuste(true)}
          >
            Pedir um ajuste
          </StickerButton>
        </div>
      )}
    </div>
  )
}
