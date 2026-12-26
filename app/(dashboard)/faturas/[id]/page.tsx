'use client'

import { useEffect, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import Link from 'next/link'
import {
  ArrowLeft, Check, CheckCircle2, Clock, Copy, Loader2,
  Smartphone, Zap, AlertCircle, XCircle, AlertTriangle, RefreshCw
} from 'lucide-react'
import StickerButton from '@/components/atoms/StickerButton'
import Mascot from '@/components/atoms/Mascot'
import StitchedCard from '@/components/atoms/StitchedCard'
import StitchedInput from '@/components/atoms/StitchedInput'
import PageShell from '@/components/layout/PageShell'
import QrPix from '@/components/pix/QrPix'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'
import { pagamentosApi, Fatura, PixPaymentResult } from '@/lib/pagamentos'
import { useAuth } from '@/contexts/AuthContext'
import { cn } from '@/lib/utils'

type Step = 'detail' | 'cpf' | 'qr' | 'success'

function StepIndicator({ current }: { current: Step }) {
  const steps: { id: Step; label: string }[] = [
    { id: 'detail', label: 'Fatura' },
    { id: 'cpf', label: 'Dados' },
    { id: 'qr', label: 'Pix' },
    { id: 'success', label: 'Pago' },
  ]
  const idx = steps.findIndex(s => s.id === current)
  return (
    <ol className="flex items-center gap-1.5" aria-label={`Passo ${idx + 1} de ${steps.length}: ${steps[idx].label}`}>
      {steps.map((step, i) => (
        <li
          key={step.id}
          aria-hidden
          className={cn(
            'grid h-7 place-items-center rounded-full font-display text-xs font-semibold transition-all duration-300 motion-reduce:transition-none',
            i === idx ? 'bg-pink px-3 text-[#5c1f3d] shadow-sticker-sm' : 'w-7',
            i < idx && 'bg-mint text-[#123f30]',
            i > idx && 'border-2 border-dashed border-stitch text-muted-foreground',
          )}
        >
          {i < idx ? <Check className="size-3.5" strokeWidth={3} /> : i === idx ? step.label : i + 1}
        </li>
      ))}
    </ol>
  )
}

/** O QR e o "copia e cola" saem do mesmo texto, então pagam sempre a mesma coisa. */
function QrCodeDisplay({ qrCodeText }: { qrCodeText: string }) {
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(qrCodeText)
      setCopied(true)
      toast.success('Código copiado!')
      setTimeout(() => setCopied(false), 2500)
    } catch {
      toast.error('Não foi possível copiar. Selecione o código e copie.')
    }
  }

  return (
    <div className="flex flex-col items-center gap-5">
      <QrPix texto={qrCodeText} className="w-full max-w-72 shadow-sticker" />

      <p className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
        <Smartphone aria-hidden className="h-4 w-4" />
        Abra o app do seu banco e escaneie
      </p>

      <Separator className="w-full" />

      <div className="w-full space-y-2">
        <Label htmlFor="pix-copia-e-cola" className="justify-center text-xs text-muted-foreground">
          Ou use o código copia e cola
        </Label>
        <div className="flex items-center gap-2">
          <Input
            id="pix-copia-e-cola"
            readOnly
            value={qrCodeText}
            onFocus={(e) => e.currentTarget.select()}
            className="flex-1 truncate rounded-xl font-mono text-xs"
          />
          <StickerButton tone="ghost" size="icon" className="shrink-0 rounded-full" onClick={handleCopy} aria-label={copied ? 'Código copiado' : 'Copiar código Pix'}>
            {copied ? <CheckCircle2 className="text-emerald-600 dark:text-emerald-400" /> : <Copy />}
          </StickerButton>
        </div>
      </div>
    </div>
  )
}

function SuccessAnimation() {
  return (
    <StitchedCard washi className="items-center gap-2 bg-mint-soft/60 px-6 py-9 text-center">
      <Mascot pose="festa" size={150} decorative />
      <h2 className="font-display text-2xl font-semibold">Pagamento confirmado! ♡</h2>
      <p className="text-sm font-semibold text-muted-foreground">Sua fatura foi marcada como paga.</p>
    </StitchedCard>
  )
}

/** Um aviso da tela, com o ícone dizendo o tom. */
function Aviso({ tom, icone: Icone, children }: {
  tom: 'espera' | 'erro' | 'feito'
  icone: React.ElementType
  children: React.ReactNode
}) {
  return (
    <div
      role={tom === 'erro' ? 'alert' : undefined}
      className={cn(
        'flex items-start gap-2.5 rounded-2xl px-4 py-3 text-sm font-semibold',
        tom === 'espera' && 'bg-butter-soft',
        tom === 'erro' && 'border-2 border-dashed border-pink bg-pink-soft',
        tom === 'feito' && 'bg-mint-soft',
      )}
    >
      <Icone aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
      <div>{children}</div>
    </div>
  )
}

export default function FaturaDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { user } = useAuth()
  const [fatura, setFatura] = useState<Fatura | null>(null)
  const [loading, setLoading] = useState(true)
  const [step, setStep] = useState<Step>('detail')
  const [cpf, setCpf] = useState('')
  const [paying, setPaying] = useState(false)
  const [pix, setPix] = useState<PixPaymentResult | null>(null)
  const [erroPagamento, setErroPagamento] = useState<string | null>(null)
  const [qrExpirado, setQrExpirado] = useState(false)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    pagamentosApi.getFatura(id)
      .then(res => setFatura(res.data))
      .catch(() => toast.error('Fatura não encontrada'))
      .finally(() => setLoading(false))
  }, [id])

  /*
   * Pergunta ao servidor se o pagamento caiu — e para quando não faz mais
   * sentido perguntar.
   *
   * Antes não parava nunca: passado o prazo do QR, a tela seguia dizendo
   * "Verificando pagamento automaticamente…" de quatro em quatro segundos, para
   * um código que o banco do cliente já recusa. Ficava esperando por algo que
   * não ia acontecer, sem oferecer o que resolve — gerar outro.
   */
  const faturaId = fatura?.id
  const expiraEm = pix?.expiraEm
  useEffect(() => {
    if (step !== 'qr' || !faturaId) return

    function expirou() {
      return Boolean(expiraEm) && new Date(expiraEm!).getTime() <= Date.now()
    }
    if (expirou()) { setQrExpirado(true); return }

    pollRef.current = setInterval(async () => {
      if (expirou()) {
        if (pollRef.current) clearInterval(pollRef.current)
        setQrExpirado(true)
        return
      }
      try {
        const res = await pagamentosApi.getFatura(faturaId)
        if (res.data.status === 'PAGA') {
          if (pollRef.current) clearInterval(pollRef.current)
          setFatura(res.data)
          setStep('success')
        }
      } catch {}
    }, 4000)

    return () => { if (pollRef.current) clearInterval(pollRef.current) }
  }, [step, faturaId, expiraEm])

  function formatCpf(v: string) {
    return v.replace(/\D/g, '').slice(0, 11)
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
  }

  async function handlePagar() {
    const rawCpf = cpf.replace(/\D/g, '')
    if (rawCpf.length !== 11) {
      toast.error('CPF inválido')
      return
    }
    setPaying(true)
    setErroPagamento(null)
    try {
      const res = await pagamentosApi.pagarPix(id, rawCpf)
      setPix(res.data)
      setQrExpirado(false)
      setStep('qr')
    } catch (erro) {
      /*
       * A frase do servidor, não um "tente novamente" genérico.
       *
       * O backend distingue "já existe um pagamento em andamento" de "esta
       * fatura já foi paga" — situações com saídas diferentes —, e o `catch`
       * jogava as duas fora para mandar repetir. Quando havia tentativa morta,
       * repetir nunca funcionava: era um convite a tentar para sempre.
       */
      const mensagem = erro instanceof Error ? erro.message : ''
      setErroPagamento(mensagem || 'Não foi possível gerar o Pix.')
      toast.error(mensagem || 'Não foi possível gerar o Pix.')
    } finally {
      setPaying(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!fatura) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3 text-muted-foreground">
        <AlertCircle className="h-8 w-8" />
        <p className="text-sm">Fatura não encontrada.</p>
        <Button variant="ghost" onClick={() => router.back()}>Voltar</Button>
      </div>
    )
  }

  /*
   * Comparando ids, não o tipo da conta: a regra do backend é
   * `fatura.clienteId !== usuarioId → Acesso negado`, e é ela que decide se
   * existe o que pagar aqui. Um ADMIN abrindo a fatura também não é o pagador.
   */
  const usuarioId = (user as { id?: string } | null)?.id
  const ehCliente = !!usuarioId && fatura.cliente.id === usuarioId
  const ehDesigner = !!usuarioId && fatura.designer.id === usuarioId

  return (
    <PageShell>
      <div className="mx-auto w-full max-w-lg space-y-6">
      {/* Back + steps */}
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-wrap items-center justify-between gap-3"
      >
        {/*
          Um botão rotulado com um destino tem que ir ao destino. Era
          `router.back()`: quem chega por link direto — de uma notificação de
          fatura, por exemplo — voltava para fora do app.
        */}
        <Button variant="ghost" size="sm" className="gap-1.5" asChild>
          <Link href="/faturas">
            <ArrowLeft className="h-4 w-4" />
            Faturas
          </Link>
        </Button>
        {/* O indicador 1-2-3-4 é do fluxo de pagamento. Para quem não paga
            esta fatura não há fluxo nenhum — a tela é um recibo. */}
        {ehCliente && <StepIndicator current={step} />}
      </motion.div>

      <AnimatePresence mode="wait">
        {/* STEP: detail */}
        {step === 'detail' && (
          <motion.div
            key="detail"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ type: 'spring', stiffness: 300, damping: 26 }}
            className="space-y-5"
          >
            <StitchedCard washi className="gap-0 p-0">
              <div className="rounded-t-[var(--radius)] bg-lilac-soft/60 px-6 pb-5 pt-6">
                <h1 className="font-display text-lg font-semibold leading-tight">{fatura.projeto.nome}</h1>
                {fatura.descricao && <p className="mt-1 text-sm font-semibold text-muted-foreground">{fatura.descricao}</p>}
                <p className="mt-3 font-display text-4xl font-semibold leading-none tabular-nums">{fatura.valorFormatado}</p>
              </div>
              <div className="space-y-4 px-6 py-5">

                {/*
                  A quebra entre taxa e líquido só chega no payload de quem ela
                  diz respeito — designer e admin. O cliente paga o total; ver a
                  margem do designer é informação do outro lado do balcão.
                */}
                {fatura.taxaPlataformaFormatada && (
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Taxa plataforma</span>
                    <span className="text-sm tabular-nums">{fatura.taxaPlataformaFormatada}</span>
                  </div>
                )}
                {fatura.valorLiquidoDesignerFormatado && (
                  <>
                    <Separator />
                    <div className="flex justify-between">
                      <span className="text-sm text-muted-foreground">
                        {fatura.recebimentoDireto ? 'Designer antes das tarifas do Mercado Pago' : 'Designer recebe'}
                      </span>
                      <span className="text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {fatura.valorLiquidoDesignerFormatado}
                      </span>
                    </div>
                  </>
                )}

                {/*
                  O vencimento não aparecia aqui — só na lista. Esta é a tela
                  onde se decide pagar, e era a que não dizia até quando.
                */}
                {fatura.dataVencimentoFormatada && (
                  <>
                    {fatura.taxaPlataformaFormatada && <Separator />}
                    <div className="flex justify-between">
                      <span className="text-sm text-muted-foreground">
                        {fatura.vencida ? 'Venceu em' : 'Vence em'}
                      </span>
                      <span className={`text-sm tabular-nums ${fatura.vencida ? 'font-semibold text-destructive' : ''}`}>
                        {fatura.dataVencimentoFormatada}
                      </span>
                    </div>
                  </>
                )}
                {(fatura.dataVencimentoFormatada || fatura.taxaPlataformaFormatada) && <Separator />}
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-xs text-muted-foreground">Cliente</p>
                    <p className="font-medium">{fatura.cliente.nome}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Designer</p>
                    <p className="font-medium">{fatura.designer.nome}</p>
                  </div>
                </div>
              </div>
            </StitchedCard>

            {fatura.recebimentoDireto && fatura.status === 'PENDENTE' && (
              <p className="text-sm text-muted-foreground">
                O Pix será recebido pela conta Mercado Pago vinculada ao designer.
                O Mercado Pago pode descontar tarifas antes da divisão.
              </p>
            )}

            {/*
              "Pagar com PIX" aparecia para qualquer um que abrisse a fatura —
              esta tela nunca perguntou quem estava olhando. Para o designer,
              que é quem RECEBE, era um botão com 403 garantido:
              `faturaService.pagarFaturaComPix` recusa quem não é o cliente da
              fatura. A condição aqui é a mesma do backend, comparando ids e
              não o tipo da conta: quem paga é o cliente daquela fatura.
            */}
            {fatura.status === 'PENDENTE' && ehCliente && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 }}
              >
                <StickerButton size="lg" className="w-full" onClick={() => setStep('cpf')}>
                  <Zap />
                  Pagar com Pix
                </StickerButton>
              </motion.div>
            )}

            {fatura.status === 'PENDENTE' && !ehCliente && (
              <Aviso tom="espera" icone={Clock}>
                <p>
                  {ehDesigner
                    ? `Aguardando o pagamento de ${fatura.cliente.nome}. Você recebe ${fatura.valorLiquidoDesignerFormatado} assim que a fatura for paga.`
                    : `Aguardando o pagamento de ${fatura.cliente.nome}.`}
                </p>
              </Aviso>
            )}
            {fatura.status !== 'PENDENTE' && (
              <Aviso tom={fatura.status === 'PAGA' ? 'feito' : 'espera'} icone={fatura.status === 'PAGA' ? CheckCircle2 : XCircle}>
                {fatura.status === 'PAGA' ? 'Esta fatura já foi paga.' : `Fatura ${fatura.status.toLowerCase()}.`}
              </Aviso>
            )}
          </motion.div>
        )}

        {/* STEP: CPF */}
        {step === 'cpf' && (
          <motion.div
            key="cpf"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ type: 'spring', stiffness: 300, damping: 26 }}
            className="space-y-5"
          >
            <div>
              <h1 className="font-display text-2xl font-semibold">Dados do pagador</h1>
              <p className="mt-1 text-sm font-semibold text-muted-foreground">O CPF é necessário para gerar o Pix.</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="cpf">CPF</Label>
              <StitchedInput
                id="cpf"
                placeholder="000.000.000-00"
                value={cpf}
                onChange={e => setCpf(formatCpf(e.target.value))}
                inputMode="numeric"
              />
            </div>

            {erroPagamento && (
              <Aviso tom="erro" icone={AlertCircle}>{erroPagamento}</Aviso>
            )}

            <div className="flex gap-3">
              <StickerButton tone="ghost" className="flex-1" onClick={() => setStep('detail')}>
                Voltar
              </StickerButton>
              <StickerButton
                className="flex-1"
                onClick={handlePagar}
                disabled={paying || cpf.replace(/\D/g, '').length !== 11}
              >
                {paying ? <><Loader2 className="animate-spin" /> Gerando…</> : 'Gerar QR Code'}
              </StickerButton>
            </div>
          </motion.div>
        )}

        {/* STEP: QR */}
        {step === 'qr' && pix && (
          <motion.div
            key="qr"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ type: 'spring', stiffness: 300, damping: 26 }}
            className="space-y-5"
          >
            {qrExpirado ? (
              /*
               * Antes a tela nunca chegava aqui: seguia "verificando" para
               * sempre um código que o banco do cliente já recusa. Agora diz o
               * que houve e oferece o que resolve — antes, gerar outro nem era
               * possível: a fatura ficava impedida de ser paga para sempre.
               */
              <div className="space-y-4">
                <Aviso tom="espera" icone={AlertTriangle}>
                  O prazo deste QR acabou. Gere outro para pagar: a fatura continua aberta.
                </Aviso>
                <StickerButton
                  className="w-full"
                  onClick={() => { setPix(null); setQrExpirado(false); setStep('cpf') }}
                >
                  <RefreshCw />
                  Gerar novo QR
                </StickerButton>
              </div>
            ) : (
              <>
                <div>
                  <h1 className="font-display text-2xl font-semibold">Pague com Pix</h1>
                  <p className="mt-1 text-sm font-semibold text-muted-foreground">
                    {/*
                      O prazo que o QR realmente tem. Vinha recalculado como
                      `agora + 24h` a cada resposta, então quem gerava às 10h e
                      voltava às 23h lia "válido até 23h" — treze horas a mais
                      que a verdade.
                    */}
                    {pix.expiraEm
                      ? `QR válido até ${new Date(pix.expiraEm).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}. `
                      : ''}
                    Aguardando confirmação...
                  </p>
                </div>
                <QrCodeDisplay qrCodeText={pix.qrCodeText} />
                <p className="flex items-center justify-center gap-2 text-xs font-semibold text-muted-foreground">
                  <Clock aria-hidden className="h-3.5 w-3.5 animate-pulse motion-reduce:animate-none" />
                  Verificando o pagamento automaticamente…
                </p>
              </>
            )}
          </motion.div>
        )}

        {/* STEP: success */}
        {step === 'success' && (
          <motion.div
            key="success"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 22 }}
          >
            <SuccessAnimation />
            <StickerButton tone="lilac" className="mt-6 w-full" onClick={() => router.push('/faturas')}>
              Ver todas as faturas
            </StickerButton>
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </PageShell>
  )
}
