'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, ArrowDownLeft, ArrowUpRight, Download, Loader2 } from 'lucide-react'
import { toast } from 'sonner'

import PageHeader from '@/components/layout/PageHeader'
import PageShell from '@/components/layout/PageShell'
import StickerButton from '@/components/atoms/StickerButton'
import StitchedCard from '@/components/atoms/StitchedCard'
import StitchedInput from '@/components/atoms/StitchedInput'
import EmptyState from '@/components/molecules/EmptyState'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  adminFinanceiroApi,
  mesAnterior,
  mesCorrente,
  type Movimento,
  type Periodo,
  type ResumoFinanceiro,
} from '@/lib/adminFinanceiro'

/**
 * A conferência do dinheiro da plataforma.
 *
 * Existe porque a receita do VIU — a taxa retida de cada fatura — era
 * calculada, gravada e somada em lugar nenhum. O resumo do admin acompanha
 * funil, fila de saques e usuários novos; de dinheiro não falava. Não havia
 * como responder "quanto faturamos no mês passado" sem abrir o banco.
 *
 * A densidade aqui é deliberada, e é o contrário do que o resto do produto
 * faz. O extrato do designer responde "quanto posso sacar" e por isso é
 * enxuto; esta tela responde "o que passou, quanto é nosso, e eu consigo
 * provar" — pergunta que pede tabela, período e arquivo.
 */
export default function AdminFinanceiroPage() {
  const [periodo, setPeriodo] = useState<Periodo>(mesCorrente)
  const [resumo, setResumo] = useState<ResumoFinanceiro | null>(null)
  const [movimentos, setMovimentos] = useState<Movimento[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [baixando, setBaixando] = useState(false)

  const carregar = useCallback(async (p: Periodo) => {
    setCarregando(true)
    setErro(null)
    try {
      // As duas juntas: um resumo sem as linhas que o sustentam é um número
      // para acreditar, não para conferir.
      const [r, m] = await Promise.all([
        adminFinanceiroApi.resumo(p),
        adminFinanceiroApi.movimentos(p),
      ])
      setResumo(r)
      setMovimentos(m)
    } catch (e: unknown) {
      setErro((e as Error)?.message ?? 'Não foi possível carregar o financeiro.')
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    void carregar(periodo)
  }, [carregar, periodo])

  async function exportar() {
    setBaixando(true)
    try {
      await adminFinanceiroApi.baixarCsv(periodo)
    } catch (e: unknown) {
      toast.error((e as Error)?.message ?? 'Não foi possível gerar o arquivo.')
    } finally {
      setBaixando(false)
    }
  }

  return (
    <PageShell>
      <PageHeader
        title="Financeiro"
        description="Consulte os movimentos do período e a divisão dos valores entre o VIU e os designers."
        actions={
          <StickerButton
            tone="lilac"
            onClick={exportar}
            disabled={baixando || carregando}
            className="w-full sm:w-auto sm:shrink-0"
          >
            {baixando ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Download className="h-4 w-4" aria-hidden />
            )}
            Exportar CSV
          </StickerButton>
        }
      />

      {/* O período é o primeiro controle porque é a primeira decisão de quem
          confere: qual mês estou fechando. */}
      <StitchedCard className="flex-row flex-wrap items-end gap-4 px-6 py-5">
        <div className="space-y-1.5">
          <Label htmlFor="fin-inicio">De</Label>
          <StitchedInput
            id="fin-inicio"
            type="date"
            value={periodo.inicio}
            onChange={(e) => setPeriodo((p) => ({ ...p, inicio: e.target.value }))}
            className="w-auto tabular-nums"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="fin-fim">Até</Label>
          <StitchedInput
            id="fin-fim"
            type="date"
            value={periodo.fim}
            onChange={(e) => setPeriodo((p) => ({ ...p, fim: e.target.value }))}
            className="w-auto tabular-nums"
          />
        </div>
        {/* Chips de atalho, não ChipPopover: aqui o clique já aplica o
            período, sem abrir opções — popover mudaria a interação. */}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setPeriodo(mesCorrente())}
            className="rounded-full border-2 border-dashed border-stitch bg-lilac-soft font-display font-semibold tracking-wide text-ink shadow-sticker-sm transition-transform hover:-rotate-1 hover:bg-lilac-soft hover:text-ink"
          >
            Mês atual
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setPeriodo(mesAnterior())}
            className="rounded-full border-2 border-dashed border-stitch bg-pink-soft font-display font-semibold tracking-wide text-ink shadow-sticker-sm transition-transform hover:-rotate-1 hover:bg-pink-soft hover:text-ink"
          >
            Mês anterior
          </Button>
        </div>
      </StitchedCard>

      {erro ? (
        <StitchedCard className="flex-row flex-wrap items-center gap-3 bg-pink-soft/60 px-6 py-5">
          <AlertCircle className="h-4 w-4 shrink-0 text-destructive" aria-hidden />
          <p className="flex-1 text-sm">{erro}</p>
          <StickerButton tone="lilac" size="sm" onClick={() => carregar(periodo)}>
            Tentar de novo
          </StickerButton>
        </StitchedCard>
      ) : carregando ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-lilac-deep" aria-hidden />
          Apurando o período…
        </div>
      ) : (
        <>
          {resumo && <Resumo resumo={resumo} />}
          <Movimentos movimentos={movimentos} />
        </>
      )}
    </PageShell>
  )
}

function Resumo({ resumo }: { resumo: ResumoFinanceiro }) {
  return (
    <div className="space-y-3">
      {/* A receita em destaque: é o único número desta tela que é do VIU. */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Numero
          titulo="Receita da plataforma"
          valor={resumo.receita.valorFormatado}
          apoio={`taxa retida de ${contar(resumo.receita.quantidade, 'fatura', 'faturas')} paga${resumo.receita.quantidade === 1 ? '' : 's'}`}
          tom="rosa"
          destaque
        />
        <Numero
          titulo="Volume transacionado"
          valor={resumo.volume.valorFormatado}
          apoio="tudo o que passou, incluindo o do designer"
          tom="lilas"
        />
        <Numero
          titulo="Repassado aos designers"
          valor={resumo.repassado.valorFormatado}
          apoio="volume menos a taxa"
          tom="menta"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Numero
          titulo="Saques pagos"
          valor={resumo.saquesPagos.valorFormatado}
          apoio={contar(resumo.saquesPagos.quantidade, 'saque', 'saques')}
          tom="menta"
        />
        {/* Sem recorte de período de propósito: é o que se deve hoje. */}
        <Numero
          titulo="A pagar agora"
          valor={resumo.aPagar.valorFormatado}
          apoio={`${contar(resumo.aPagar.quantidade, 'saque pedido', 'saques pedidos')} · fora do período`}
          tom="manteiga"
        />
        <Numero
          titulo="Retido em disputa"
          valor={resumo.retidoEmDisputa.valorFormatado}
          apoio={`${contar(resumo.retidoEmDisputa.quantidade, 'disputa aberta', 'disputas abertas')} · fora do período`}
          tom="lilas"
        />
        <Numero
          titulo="Estornado"
          valor={resumo.estornado.valorFormatado}
          apoio={contar(resumo.estornado.quantidade, 'fatura', 'faturas')}
          tom="rosa"
        />
      </div>

      {/*
        * A pendência dita, em vez de omitida.
        *
        * Quem audita precisa saber que não há nota emitida por trás desses
        * números — e descobrir isso pela ausência de uma coluna seria pior do
        * que ler a frase.
        */}
      <p className="rounded-[var(--radius)] border-2 border-dashed border-stitch bg-butter-soft/60 px-4 py-3 text-xs text-muted-foreground">
        <strong className="font-medium text-foreground">Nota fiscal:</strong> o VIU ainda não emite.
        Nenhum dos valores acima tem nota por trás, e a coluna abaixo fica vazia até a emissão
        existir. O plano está em <code className="font-mono">NFSE_POC.md</code>.
      </p>
    </div>
  )
}

function contar(n: number, singular: string, plural: string) {
  return `${n} ${n === 1 ? singular : plural}`
}

/** Adesivo pastel por significado; os tokens *-soft já viram Abigail no escuro. */
const TOM_NUMERO = {
  rosa: 'bg-pink-soft',
  menta: 'bg-mint-soft',
  manteiga: 'bg-butter-soft',
  lilas: 'bg-lilac-soft',
} as const

function Numero({
  titulo,
  valor,
  apoio,
  tom,
  destaque,
}: {
  titulo: string
  valor: string
  apoio?: string
  tom: keyof typeof TOM_NUMERO
  destaque?: boolean
}) {
  return (
    <StitchedCard
      washi={destaque}
      className={`h-full gap-1 px-6 py-5 shadow-sticker-sm transition-transform duration-300 hover:-translate-y-0.5 ${TOM_NUMERO[tom]}`}
    >
      <p className="text-xs font-semibold text-ink-soft">{titulo}</p>
      <p
        className={`font-display tabular-nums text-ink ${destaque ? 'text-2xl font-semibold' : 'text-lg font-semibold'}`}
      >
        {valor}
      </p>
      {apoio && <p className="text-[11px] text-ink-soft">{apoio}</p>}
    </StitchedCard>
  )
}

function Movimentos({ movimentos }: { movimentos: Movimento[] }) {
  if (movimentos.length === 0) {
    return (
      <EmptyState
        title="Nenhum movimento neste período."
        description="Quando houver movimento no período escolhido, ele aparece aqui para conferência."
      />
    )
  }

  return (
    <StitchedCard className="gap-0 px-6 py-5">
      {/* Tabela de verdade, e não cartões: quem confere lê coluna, compara
          linha e soma com o olho. Rola na horizontal no telefone em vez de
          empilhar, porque a comparação entre colunas é o ponto. */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-lilac-soft text-left text-xs uppercase tracking-wide text-ink-soft [&_th:first-child]:rounded-l-full [&_th:last-child]:rounded-r-full [&_th]:py-2.5">
            <tr>
              <th className="px-2.5 py-2 font-medium">Data</th>
              <th className="px-2.5 py-2 font-medium">Movimento</th>
              <th className="px-2.5 py-2 font-medium">Contraparte</th>
              <th className="px-2.5 py-2 text-right font-medium">Valor</th>
              <th className="px-2.5 py-2 text-right font-medium">Taxa</th>
              <th className="px-2.5 py-2 text-right font-medium">Líquido</th>
              <th className="px-2.5 py-2 font-medium">Referência</th>
              <th className="px-2.5 py-2 font-medium">NF</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stitch/60">
            {movimentos.map((m) => {
              const entrada = m.tipo === 'ENTRADA'
              return (
                <tr key={m.referencia} className="transition-colors hover:bg-pink-soft/60">
                  <td className="whitespace-nowrap px-2.5 py-2 tabular-nums text-muted-foreground">
                    {m.dataFormatada}
                  </td>
                  <td className="px-2.5 py-2">
                    <span className="flex items-center gap-1.5">
                      {entrada ? (
                        <ArrowDownLeft className="h-3.5 w-3.5 shrink-0 text-mint-deep" aria-hidden />
                      ) : (
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-butter-deep" aria-hidden />
                      )}
                      <span className="max-w-[26ch] truncate" title={m.descricao}>{m.descricao}</span>
                    </span>
                  </td>
                  <td className="max-w-[16ch] truncate px-2.5 py-2" title={m.contraparte}>
                    {m.contraparte}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-2 text-right font-semibold tabular-nums">
                    {m.valorFormatado}
                  </td>
                  {/* Só entrada tem taxa; num saque a coluna fica vazia em vez
                      de mostrar R$ 0,00, que pareceria uma taxa isenta. */}
                  <td className="whitespace-nowrap px-2.5 py-2 text-right tabular-nums text-muted-foreground">
                    {entrada ? m.taxaPlataformaFormatada : '—'}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-2 text-right tabular-nums text-muted-foreground">
                    {m.valorLiquidoDesignerFormatado}
                  </td>
                  {/* O id inteiro tem 25 caracteres e empurra as colunas para
                      fora da tela. O prefixo diz o tipo, o sufixo identifica a
                      linha, e o título traz a referência completa para copiar. */}
                  <td className="whitespace-nowrap px-2.5 py-2 font-mono text-xs text-muted-foreground">
                    <span title={m.referencia}>
                      {m.referencia.split(':')[0]}:…{m.referencia.slice(-5)}
                    </span>
                  </td>
                  {/* "pendente", e não um travessão: o travessão repetido em
                      toda linha é o mesmo bloco morto que saiu do cartão de
                      cliente. Aqui a coluna informa um estado — não há nota, e
                      isso é o que quem confere precisa ler. */}
                  <td className="whitespace-nowrap px-2.5 py-2">
                    <Badge variant="butter">pendente</Badge>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </StitchedCard>
  )
}
