'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Receipt, CheckCircle2, Clock, XCircle, RotateCcw, ChevronRight, AlertTriangle } from 'lucide-react'
import StickerButton from '@/components/atoms/StickerButton'
import StitchedCard from '@/components/atoms/StitchedCard'
import PageHeader from '@/components/layout/PageHeader'
import PageShell from '@/components/layout/PageShell'
import EmptyState from '@/components/molecules/EmptyState'
import { Badge } from '@/components/ui/badge'
import { pagamentosApi, formatReais, Fatura, FaturaStatus } from '@/lib/pagamentos'
import { useAuth } from '@/contexts/AuthContext'

const STATUS_CFG: Record<FaturaStatus, { label: string; icon: React.ElementType; tom: 'butter' | 'mint' | 'neutral' | 'lilac' }> = {
  PENDENTE: { label: 'Pendente', icon: Clock, tom: 'butter' },
  PAGA: { label: 'Paga', icon: CheckCircle2, tom: 'mint' },
  CANCELADA: { label: 'Cancelada', icon: XCircle, tom: 'neutral' },
  ESTORNADA: { label: 'Estornada', icon: RotateCcw, tom: 'lilac' },
}

function StatusChip({ status }: { status: FaturaStatus }) {
  const { label, icon: Icon, tom } = STATUS_CFG[status]
  return <Badge variant={tom} className="shrink-0"><Icon /> {label}</Badge>
}

function FaturaRow({ fatura, tipo }: { fatura: Fatura; tipo: 'cliente' | 'designer' }) {
  const vencida = Boolean(fatura.vencida)
  return (
    <Link href={`/faturas/${fatura.id}`} className="block rounded-[var(--radius)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <StitchedCard className="group gap-0 px-4 py-4 transition-transform hover:-translate-y-0.5 sm:px-5">
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="grid size-10 shrink-0 place-items-center rounded-full bg-lilac-soft">
            <Receipt className="h-4 w-4 text-lilac-deep" />
          </div>

          {/* No telefone o valor desce: lado a lado, sobrava uma palavra por linha. */}
          <div className="flex min-w-0 flex-1 flex-col gap-x-4 gap-y-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="mb-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <p className="max-w-full truncate font-display font-semibold">{fatura.projeto.nome}</p>
              {/*
                Vencida no lugar de "Pendente": são a mesma linha do banco, mas
                não a mesma situação para quem lê. Antes a tela dizia "Pendente"
                e, em cinza, "Vence 15 de set." — cinco dias depois do dia 15.
              */}
              {vencida ? (
                <Badge variant="pink" className="shrink-0"><AlertTriangle /> Vencida</Badge>
              ) : (
                <StatusChip status={fatura.status} />
              )}
            </div>
            <p className="text-xs font-semibold text-muted-foreground">
              {tipo === 'cliente' ? `Designer: ${fatura.designer.nome}` : `Cliente: ${fatura.cliente.nome}`}
              {fatura.dataVencimentoFormatada && (
                <>
                  {' · '}
                  <span className={vencida ? 'text-destructive' : undefined}>
                    {vencida ? 'Venceu' : 'Vence'} {fatura.dataVencimentoFormatada}
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="shrink-0 sm:text-right">
            <p className="font-display text-lg font-semibold leading-tight tabular-nums">{fatura.valorFormatado}</p>
            {/*
              O líquido só existe no payload de quem ele diz respeito — o
              servidor não o manda para o cliente. Testar a presença é mais
              honesto que testar o papel de quem olha.
            */}
            {fatura.status === 'PAGA' && fatura.valorLiquidoDesignerFormatado && (
              <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-0.5">
                Líquido: {fatura.valorLiquidoDesignerFormatado}
              </p>
            )}
          </div>

          </div>

          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
        </div>
      </StitchedCard>
    </Link>
  )
}

export default function FaturasPage() {
  /*
   * O `tipo` da API não é quem você é — é de que lado da fatura você está:
   * 'cliente' filtra por clienteId (o que eu pago) e 'designer' por designerId
   * (o que eu recebo). Isso virava duas abas "Como cliente / Como designer",
   * com useState('cliente') fixo, então todo designer abria esta tela na aba
   * de cliente.
   *
   * E essa aba não estava só errada por padrão: estava garantidamente vazia.
   * projetoService exige `tipo: 'CLIENTE'` no cliente do projeto, então uma
   * conta DESIGNER nunca é clienteId de fatura nenhuma — e vice-versa. O
   * seletor oferecia escolher entre os seus dados e uma aba que não pode
   * conter nada, e abria na que não pode.
   *
   * O Dashboard já derivava certo (`isDesigner ? 'designer' : 'cliente'`) e a
   * aba de faturas do projeto já busca os dois e junta. Esta era a única tela
   * que devolvia a pergunta para quem entrou.
   */
  const { user } = useAuth()
  const ehDesigner = (user as any)?.tipo === 'DESIGNER'
  const tipo: 'cliente' | 'designer' = ehDesigner ? 'designer' : 'cliente'

  const [faturas, setFaturas] = useState<Fatura[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Depende do id e não do objeto `user`: o contexto devolve uma referência
  // nova a cada render, e com ela na lista o efeito refazia a busca à toa.
  const usuarioId = (user as any)?.id as string | undefined

  const carregar = useCallback(() => {
    if (!usuarioId) return
    setLoading(true)
    setError(null)
    pagamentosApi.getFaturas(tipo)
      .then(res => setFaturas(res.data ?? []))
      .catch(() => setError('Erro ao carregar faturas'))
      .finally(() => setLoading(false))
  }, [usuarioId, tipo])
  useEffect(carregar, [carregar])

  const pendentes = faturas.filter(f => f.status === 'PENDENTE')
  const pagas = faturas.filter(f => f.status === 'PAGA')
  const outras = faturas.filter(f => f.status !== 'PENDENTE' && f.status !== 'PAGA')

  /*
   * Quanto, e não só quantas.
   *
   * "O que você tem a pagar" não dizia o quanto: com cinco faturas abertas,
   * somar era trabalho de quem lê. E as vencidas saem separadas porque são a
   * parte da conta que já passou da hora.
   */
  const totalPendente = pendentes.reduce((soma, f) => soma + f.valor, 0)
  const vencidas = pendentes.filter(f => f.vencida)
  const totalVencido = vencidas.reduce((soma, f) => soma + f.valor, 0)

  return (
    <PageShell>
      <div className="mx-auto w-full max-w-3xl space-y-6">
        {/* O rótulo passa a ser sobre dinheiro, não sobre identidade: era
            justamente "Como cliente / Como designer" que fazia quem entrava
            parar para lembrar que tipo de conta tinha. */}
        <PageHeader
          title="Faturas"
          description={ehDesigner ? 'O que você tem a receber.' : 'O que você tem a pagar.'}
        />

        {pendentes.length > 0 && (
          <StitchedCard washi className="flex-row flex-wrap items-end gap-x-10 gap-y-3 bg-lilac-soft/60 px-6 py-5">
            <div>
              <p className="text-sm font-semibold text-muted-foreground">{ehDesigner ? 'A receber' : 'A pagar'}</p>
              <p className="font-display text-3xl font-semibold leading-tight tabular-nums">{formatReais(totalPendente)}</p>
            </div>
            {vencidas.length > 0 && (
              <div>
                <p className="text-sm font-semibold text-muted-foreground">
                  {vencidas.length === 1 ? '1 vencida' : `${vencidas.length} vencidas`}
                </p>
                <p className="font-display text-2xl font-semibold leading-tight tabular-nums text-destructive">
                  {formatReais(totalVencido)}
                </p>
              </div>
            )}
          </StitchedCard>
        )}

        {loading ? (
          <div role="status" aria-label="Carregando faturas" className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-[var(--radius)] border-2 border-dashed border-stitch bg-lilac-soft/50" />
            ))}
          </div>
        ) : error ? (
          <StitchedCard className="items-center gap-3 px-6 py-10 text-center">
            <p className="font-display text-lg font-semibold">Não foi possível carregar suas faturas</p>
            <StickerButton tone="ghost" onClick={carregar}>Tentar de novo</StickerButton>
          </StitchedCard>
        ) : faturas.length === 0 ? (
          <EmptyState
            title={ehDesigner ? 'Nenhuma fatura emitida ainda' : 'Nenhuma fatura para pagar'}
            description={ehDesigner ? 'Elas nascem de um projeto entregue.' : 'Quando um designer te cobrar pelo VIU, ela aparece aqui.'}
          />
        ) : (
          <div className="space-y-7">
            {[
              { titulo: `Pendentes (${pendentes.length})`, lista: pendentes },
              { titulo: `Pagas (${pagas.length})`, lista: pagas },
              { titulo: 'Outras', lista: outras },
            ].filter((g) => g.lista.length > 0).map((g) => (
              <section key={g.titulo}>
                <h2 className="mb-3 font-display text-base font-semibold">{g.titulo}</h2>
                <div className="space-y-3">
                  {g.lista.map((f) => <FaturaRow key={f.id} fatura={f} tipo={tipo} />)}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </PageShell>
  )
}
