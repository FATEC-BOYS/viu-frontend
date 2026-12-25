'use client'

import { useCallback, useEffect, useId, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, CheckCircle2, Loader2, RefreshCw, RotateCcw, Send } from 'lucide-react'
import { toast } from 'sonner'
import StickerButton from '@/components/atoms/StickerButton'
import StitchedCard from '@/components/atoms/StitchedCard'
import ErroDeConsulta from '@/components/layout/ErroDeConsulta'
import PageHeader from '@/components/layout/PageHeader'
import PageShell from '@/components/layout/PageShell'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { LIMITE_MENSAGEM, quandoFoi, suporteApi, type Chamado } from '@/lib/suporte'
import { cn } from '@/lib/utils'
import StatusDoChamado from './StatusDoChamado'

const PAPEL = { DESIGNER: 'Designer', CLIENTE: 'Cliente', ADMIN: 'Admin' } as const

/**
 * A conversa de um chamado, dos dois lados do balcão.
 *
 * É uma tela só porque é a mesma conversa: `lado` muda quem fica à direita, a
 * volta e as ações de quem atende.
 */
export default function ConversaDoChamado({ id, lado }: { id: string; lado: 'pessoa' | 'suporte' }) {
  const campo = useId()
  const [chamado, setChamado] = useState<Chamado | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState<'enviar' | 'status' | null>(null)

  const suporte = lado === 'suporte'

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      setChamado(await suporteApi.obter(id))
      setErro(null)
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível carregar o chamado.')
    } finally {
      setCarregando(false)
    }
  }, [id])

  useEffect(() => { void carregar() }, [carregar])

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    const mensagem = texto.trim()
    if (mensagem.length < 2 || ocupado) return
    setOcupado('enviar')
    try {
      setChamado(await suporteApi.responder(id, mensagem))
      setTexto('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível enviar. Tente de novo.')
    } finally {
      setOcupado(null)
    }
  }

  async function mudarStatus(status: 'RESOLVIDO' | 'EM_ATENDIMENTO') {
    if (ocupado) return
    setOcupado('status')
    try {
      setChamado(await suporteApi.mudarStatus(id, status))
      toast.success(status === 'RESOLVIDO' ? 'Chamado resolvido.' : 'Chamado reaberto.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível atualizar o chamado.')
      // A recusa mais comum é ter chegado mensagem no meio: mostre-a.
      await carregar()
    } finally {
      setOcupado(null)
    }
  }

  const volta = (
    <StickerButton asChild tone="ghost" size="sm">
      <Link href={suporte ? '/admin/suporte' : '/suporte'}>
        <ArrowLeft />
        {suporte ? 'Todos os chamados' : 'Meus chamados'}
      </Link>
    </StickerButton>
  )

  if (!chamado) {
    return (
      <PageShell className="max-w-3xl">
        {volta}
        {erro
          ? <ErroDeConsulta mensagem={erro} tentar={() => void carregar()} />
          : (
            <div role="status" aria-label="Carregando chamado" className="space-y-4">
              <Skeleton className="h-10 w-2/3 rounded-full" />
              <Skeleton className="h-64 rounded-[var(--radius)]" />
            </div>
          )}
      </PageShell>
    )
  }

  const resolvido = chamado.status === 'RESOLVIDO'

  return (
    <PageShell className="max-w-3xl">
      {volta}
      <PageHeader
        title={<span className="min-w-0 break-words">{chamado.assunto}</span>}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusDoChamado status={chamado.status} />
            <span>Aberto em {quandoFoi(chamado.criadoEm)}</span>
          </span>
        }
        actions={
          <>
            <StickerButton tone="ghost" size="sm" disabled={carregando} onClick={() => void carregar()}>
              <RefreshCw className={cn(carregando && 'animate-spin')} />
              Atualizar
            </StickerButton>
            {suporte && (
              <StickerButton
                tone={resolvido ? 'ghost' : 'mint'}
                size="sm"
                disabled={ocupado !== null}
                onClick={() => void mudarStatus(resolvido ? 'EM_ATENDIMENTO' : 'RESOLVIDO')}
              >
                {ocupado === 'status' ? <Loader2 className="animate-spin" /> : resolvido ? <RotateCcw /> : <CheckCircle2 />}
                {resolvido ? 'Reabrir' : 'Marcar como resolvido'}
              </StickerButton>
            )}
          </>
        }
      />

      {erro && <ErroDeConsulta mensagem={erro} tentar={() => void carregar()} />}

      {suporte && chamado.usuario && (
        <StitchedCard className="gap-2 bg-butter-soft/50 px-6 py-5">
          <p className="flex flex-wrap items-center gap-2 font-display font-semibold">
            {chamado.usuario.nome}
            <Badge variant="neutral">{PAPEL[chamado.usuario.tipo]}</Badge>
          </p>
          <p className="break-all text-sm text-muted-foreground">{chamado.usuario.email}</p>
          {chamado.tela && (
            <p className="break-all text-sm text-muted-foreground">Pediu ajuda na tela <code>{chamado.tela}</code></p>
          )}
        </StitchedCard>
      )}

      <StitchedCard className="gap-5 px-6 py-5">
        <ol aria-label="Conversa" className="space-y-4">
          {chamado.mensagens.map((m) => {
            const minha = m.doSuporte === suporte
            return (
              <li key={m.id} className={cn('flex', minha ? 'justify-end' : 'justify-start')}>
                <div
                  className={cn(
                    'max-w-[88%] rounded-3xl border border-border px-4 py-3 shadow-sticker-sm sm:max-w-[75%]',
                    minha ? 'rounded-br-md bg-lilac-soft' : 'rounded-bl-md bg-pink-soft',
                  )}
                >
                  <p className="text-xs font-bold text-ink-soft">
                    {minha ? 'Você' : m.autorNome} · {quandoFoi(m.criadoEm)}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink">{m.texto}</p>
                </div>
              </li>
            )
          })}
        </ol>

        <form onSubmit={enviar} className="space-y-2 border-t-2 border-dashed border-stitch pt-5">
          <Label htmlFor={campo}>{suporte ? 'Sua resposta' : 'Sua mensagem'}</Label>
          <Textarea
            id={campo}
            rows={3}
            value={texto}
            maxLength={LIMITE_MENSAGEM}
            onChange={(e) => setTexto(e.target.value)}
            className="rounded-2xl border-lilac bg-paper focus-visible:border-lilac-deep"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              {resolvido
                ? 'Enviar uma mensagem reabre este chamado.'
                : suporte ? 'A pessoa recebe uma notificação no VIU.' : 'Nunca envie senha, código ou dados de cartão.'}
            </p>
            <StickerButton type="submit" tone="pink" disabled={texto.trim().length < 2 || ocupado !== null}>
              {ocupado === 'enviar' ? <Loader2 className="animate-spin" /> : <Send />}
              Enviar
            </StickerButton>
          </div>
        </form>
      </StitchedCard>
    </PageShell>
  )
}
