'use client'

import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Loader2, RefreshCw } from 'lucide-react'

import PageHeader from '@/components/layout/PageHeader'
import PageShell from '@/components/layout/PageShell'
import Mascot from '@/components/atoms/Mascot'
import StickerButton from '@/components/atoms/StickerButton'
import StitchedCard from '@/components/atoms/StitchedCard'
import { cn } from '@/lib/utils'
import { pagamentosApi, type Assinatura, type Vigencia } from '@/lib/pagamentos'

/**
 * Retorno do checkout do Mercado Pago (`back_url` de POST /assinaturas).
 *
 * O MP redireciona o usuário assim que ele paga, mas quem ativa a assinatura é
 * o webhook — que pode chegar depois. Por isso a tela consulta
 * GET /assinaturas/minha algumas vezes antes de desistir, em vez de afirmar
 * qualquer coisa a partir do parâmetro que veio na URL.
 */
const TENTATIVAS_MAX = 5
const INTERVALO_MS = 3000

function ConfirmacaoAssinatura() {
  const searchParams = useSearchParams()
  // O MP devolve status=approved|pending|failure (ou collection_status, no
  // formato antigo). Serve para a mensagem inicial, não como verdade.
  const statusMP = searchParams.get('status') ?? searchParams.get('collection_status')

  const [assinatura, setAssinatura] = useState<Assinatura | null>(null)
  const [plano, setPlano] = useState<Vigencia['plano']>(null)
  const [tentativas, setTentativas] = useState(0)
  const [verificando, setVerificando] = useState(true)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const verificar = useCallback(async () => {
    setVerificando(true)
    try {
      const res = await pagamentosApi.getMinhaAssinatura()
      // A linha assinada é o que esta tela espera nascer; o plano em vigor
      // vem junto e é o que dá nome ao que foi contratado.
      setAssinatura(res.data?.assinatura ?? null)
      setPlano(res.data?.plano ?? null)
      return res.data?.assinatura ?? null
    } catch {
      return null
    } finally {
      setVerificando(false)
      setTentativas((n) => n + 1)
    }
  }, [])

  useEffect(() => {
    let ativo = true

    async function ciclo(rodada: number) {
      const atual = await verificar()
      if (!ativo) return
      // Para de insistir assim que a assinatura sai de PENDENTE ou o teto é atingido.
      if (atual?.status && atual.status !== 'PENDENTE') return
      if (rodada + 1 >= TENTATIVAS_MAX) return
      timeoutRef.current = setTimeout(() => ciclo(rodada + 1), INTERVALO_MS)
    }

    ciclo(0)
    return () => {
      ativo = false
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
    }
  }, [verificar])

  const ativa = assinatura?.status === 'ATIVA'
  const falhou = statusMP === 'failure' || statusMP === 'rejected'
  const aguardando = !ativa && !falhou

  return (
    <PageShell>
      <div className="mx-auto w-full max-w-xl space-y-6">
      <PageHeader
        title={ativa ? 'Assinatura confirmada' : falhou ? 'Pagamento não concluído' : 'Confirmando pagamento'}
        description={
          ativa
            ? 'Tudo certo — seu plano já está valendo.'
            : falhou
              ? 'O pagamento não foi aprovado pelo Mercado Pago.'
              : 'O Mercado Pago avisa a plataforma em segundo plano; isso costuma levar alguns segundos.'
        }
      />

      <StitchedCard washi className={cn('items-center gap-4 px-6 py-8 text-center', ativa ? 'bg-mint-soft/60' : falhou ? 'bg-pink-soft/60' : 'bg-butter-soft/60')}>
        <Mascot pose={ativa ? 'festa' : falhou ? 'dormindo' : 'oi'} size={140} decorative />

        <div className="space-y-3">
          <p className="font-semibold">
            {ativa
              ? `Plano ${assinatura?.plano?.nome ?? plano?.nome ?? 'contratado'} ativo.`
              : falhou
                ? 'Nenhuma cobrança foi concluída. Você pode tentar de novo a partir da página de planos.'
                : 'Aguardando a confirmação do pagamento.'}
          </p>

          {aguardando && (
            <p className="text-sm font-semibold text-muted-foreground" role="status" aria-live="polite">
              {verificando
                ? 'Verificando…'
                : tentativas >= TENTATIVAS_MAX
                  ? 'Ainda não recebemos a confirmação. Isso não significa que o pagamento falhou — atualize em alguns minutos.'
                  : `Verificação ${tentativas} de ${TENTATIVAS_MAX}.`}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {ativa ? (
              <StickerButton asChild>
                <Link href="/assinaturas">Ver minha assinatura</Link>
              </StickerButton>
            ) : (
              <>
                <StickerButton tone="lilac" onClick={() => verificar()} disabled={verificando}>
                  {verificando ? (
                    <Loader2 className="animate-spin" aria-hidden />
                  ) : (
                    <RefreshCw aria-hidden />
                  )}
                  Verificar de novo
                </StickerButton>
                <StickerButton asChild tone="ghost">
                  <Link href="/planos">Voltar para os planos</Link>
                </StickerButton>
              </>
            )}
          </div>
        </div>
      </StitchedCard>
      </div>
    </PageShell>
  )
}

/**
 * useSearchParams precisa de um limite de Suspense para a rota não travar a
 * renderização estática do restante do app.
 */
export default function ConfirmacaoAssinaturaPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          Carregando…
        </div>
      }
    >
      <ConfirmacaoAssinatura />
    </Suspense>
  )
}
