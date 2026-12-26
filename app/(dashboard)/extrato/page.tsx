'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, Loader2, Receipt } from 'lucide-react'
import { toast } from 'sonner'

import PageHeader from '@/components/layout/PageHeader'
import EmptyState from '@/components/layout/EmptyState'
import PageShell from '@/components/layout/PageShell'
import Mascot from '@/components/atoms/Mascot'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Selecionado } from '@/components/ui/Selecionado'
import ChipFilter from '@/components/commom/ChipFilter'
import { pagamentosApi, formatReais, type LedgerEntry, type SaldoInfo } from '@/lib/pagamentos'

type Filtro = 'todos' | 'CREDITO' | 'DEBITO'

/**
 * Extrato financeiro do designer.
 *
 * GET /ledger existia desde que o ledger virou a fonte única do saldo, mas não
 * tinha tela: o saldo aparecia na página de saques sem que desse para ver de
 * onde ele vinha. Cada linha aqui é um lançamento com sua origem — fatura paga
 * (crédito) ou saque concluído (débito).
 */
export default function ExtratoPage() {
  const [entries, setEntries] = useState<LedgerEntry[]>([])
  const [saldo, setSaldo] = useState<SaldoInfo | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [filtro, setFiltro] = useState<Filtro>('todos')

  useEffect(() => {
    let ativo = true

    async function carregar() {
      try {
        const [resLedger, resSaldo] = await Promise.allSettled([
          pagamentosApi.getLedger(),
          pagamentosApi.getSaldo(),
        ])
        if (!ativo) return
        if (resLedger.status === 'fulfilled') setEntries(resLedger.value.data ?? [])
        else toast.error('Não foi possível carregar o extrato')
        if (resSaldo.status === 'fulfilled') setSaldo(resSaldo.value.data ?? null)
      } finally {
        if (ativo) setCarregando(false)
      }
    }

    carregar()
    return () => {
      ativo = false
    }
  }, [])

  const filtradas = useMemo(
    () => (filtro === 'todos' ? entries : entries.filter((e) => e.tipo === filtro)),
    [entries, filtro],
  )

  return (
    <PageShell>
      <PageHeader
        title="Extrato"
        description="Consulte as entradas e saídas registradas na sua conta."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <ResumoCard titulo="Saldo disponível" valor={saldo?.saldoFormatado} destaque tom="bg-pink-soft/60 border-pink/60" />
        <ResumoCard titulo="Total recebido" valor={saldo?.totalRecebidoFormatado} tom="bg-mint-soft/60 border-mint/60" />
        <ResumoCard titulo="Total sacado" valor={saldo?.totalSacadoFormatado} tom="bg-lilac-soft/60 border-lilac/60" />
      </div>

      <div className="flex flex-wrap gap-2">
        <ChipFilter label="Todos" selected={filtro === 'todos'} onToggle={() => setFiltro('todos')} />
        <ChipFilter label="Entradas" selected={filtro === 'CREDITO'} onToggle={() => setFiltro('CREDITO')} />
        <ChipFilter label="Saídas" selected={filtro === 'DEBITO'} onToggle={() => setFiltro('DEBITO')} />
      </div>

      {carregando ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          Carregando extrato…
        </div>
      ) : filtradas.length === 0 ? (
        <EmptyState
          tom="lavanda"
          className="rounded-[18px]"
          icon={Receipt}
          title={entries.length === 0 ? 'Nenhum lançamento ainda' : 'Nenhum lançamento com este filtro'}
          description={
            entries.length === 0
              ? 'Faturas pagas entram como crédito e saques concluídos como débito. O primeiro pagamento abre seu extrato.'
              : undefined
          }
        />
      ) : (
        <ul className="space-y-2.5">
          {filtradas.map((entry) => {
            const credito = entry.tipo === 'CREDITO'
            return (
              <li key={entry.id} className="stitched group flex items-center gap-3 rounded-[18px] border border-lilac/40 bg-card px-4 py-4 max-sm:flex-wrap sm:px-5 transition-colors hover:bg-pink-soft/40">
                <div
                  className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${
                    credito
                      ? 'bg-mint-soft text-mint-deep'
                      : 'bg-butter-soft text-butter-deep'
                  }`}
                >
                  {credito ? (
                    <ArrowDownLeft className="h-4 w-4" aria-hidden />
                  ) : (
                    <ArrowUpRight className="h-4 w-4" aria-hidden />
                  )}
                </div>

                <div className="min-w-0 flex-1 max-sm:basis-[70%]">
                  <p className="truncate text-sm font-semibold">{entry.descricao}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(entry.criadoEm).toLocaleString('pt-BR', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                    {entry.referencia && ` • ${entry.referencia}`}
                  </p>
                </div>

                <Badge
                  variant="outline"
                  className={`rounded-full max-sm:ml-12 tabular-nums ${
                    credito ? 'border-mint/60 bg-mint-soft text-mint-deep' : 'border-butter/60 bg-butter-soft text-butter-deep'
                  }`}
                >
                  {credito ? '+' : '−'}
                  {formatReais(Math.abs(entry.valor))}
                </Badge>
              </li>
            )
          })}
        </ul>
      )}
    </PageShell>
  )
}

function ResumoCard({
  titulo,
  valor,
  destaque,
  tom,
}: {
  titulo: string
  valor?: string
  destaque?: boolean
  tom?: string
}) {
  return (
    <Card className={`stitched relative space-y-2 rounded-[18px] border px-6 py-5 ${tom ?? 'bg-card'}`}>
      <p className="font-display text-xs font-semibold uppercase tracking-wide text-ink-soft">{titulo}</p>
      <p className={`font-display tabular-nums ${destaque ? 'text-2xl font-semibold' : 'text-lg font-semibold'}`}>
        {/* Só o card em destaque ganha a caixa de seleção. Se todos ganhassem,
            nenhum estaria em destaque — e o saldo disponível é o número que a
            pessoa abre esta tela para ver. */}
        {destaque ? <Selecionado>{valor ?? '—'}</Selecionado> : (valor ?? '—')}
      </p>
      {destaque && <Mascot pose="arte" size={64} decorative className="absolute -bottom-1 right-3 hidden sm:block" />}
    </Card>
  )
}
