'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Loader2, RefreshCw, ShieldAlert } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import PageShell from '@/components/layout/PageShell'
import EmptyState from '@/components/molecules/EmptyState'
import StickerButton from '@/components/atoms/StickerButton'
import StitchedCard from '@/components/atoms/StitchedCard'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  protecaoApi,
  formatDisputaTipo,
  formatDisputaStatus,
  formatSaldoBloqueado,
  aindaBloqueiaSaldo,
  podeMoverParaAnalise,
  TRANSICOES_DISPUTA,
  EFEITO_DA_RESOLUCAO,
  frasedoDesfecho,
  type Disputa,
  type DisputaStatus,
  type DisputaResolucao,
} from '@/lib/protecao'

/**
 * A mesa onde o admin decide uma disputa.
 *
 * Esta tela não existia, e a falta dela não era cosmética. Abrir uma disputa
 * congela o valor líquido da fatura em `saldoBloqueado`, e o cálculo de saldo
 * do designer é `recebido - sacado - bloqueado`: enquanto a disputa estiver de
 * pé, aquele dinheiro não sai. As únicas rotas que derrubam o bloqueio são
 * `PUT /disputas/:id/analisar` e `/resolver`, ambas restritas a ADMIN — e
 * nenhum arquivo do frontend as chamava. `lib/protecao.ts` tinha três funções:
 * abrir, listar, buscar.
 *
 * O resultado para quem estava usando o produto: o cliente abre uma disputa, o
 * dinheiro do designer some do saldo, e não há tela nenhuma capaz de devolvê-lo.
 * Só mexendo no banco. O painel do admin ainda por cima contava "Precisa de
 * você — disputas abertas" e mandava para `/disputas`, que lista e não resolve.
 *
 * Fica separada de `/disputas` de propósito. Lá a pessoa abre disputa sobre um
 * projeto seu; aqui ela julga a dos outros. São papéis diferentes, e misturar
 * os dois na mesma tela é como nascem os botões que devolvem 403.
 */

const FILTROS: Array<{ valor: DisputaStatus | 'pendentes' | 'todas'; rotulo: string }> = [
  { valor: 'pendentes', rotulo: 'Aguardando decisão' },
  { valor: 'ABERTA', rotulo: 'Abertas' },
  { valor: 'EM_ANALISE', rotulo: 'Em análise' },
  { valor: 'ESCALADA', rotulo: 'Escaladas' },
  { valor: 'todas', rotulo: 'Todas' },
]

/* Tom pelo significado: aberta pede atenção (rosa), escalada espera
 * (manteiga), em análise está na mesa (lilás), resolvida acabou (menta). */
const VARIANTE: Record<DisputaStatus, 'pink' | 'butter' | 'lilac' | 'mint'> = {
  ABERTA: 'pink',
  EM_ANALISE: 'lilac',
  ESCALADA: 'butter',
  RESOLVIDA_DESIGNER: 'mint',
  RESOLVIDA_CLIENTE: 'mint',
}

/** O rótulo do botão diz o que acontece, não o nome do estado de destino. */
const ACAO: Record<DisputaResolucao, string> = {
  RESOLVIDA_DESIGNER: 'Decidir a favor do designer',
  RESOLVIDA_CLIENTE: 'Decidir a favor do cliente',
  ESCALADA: 'Escalar sem decidir',
}

const MINIMO_RESOLUCAO = 20

export default function AdminDisputasPage() {
  const [disputas, setDisputas] = useState<Disputa[]>([])
  const [carregando, setCarregando] = useState(true)
  const [filtro, setFiltro] = useState<DisputaStatus | 'pendentes' | 'todas'>('pendentes')
  const [salvando, setSalvando] = useState<string | null>(null)
  const [decisao, setDecisao] = useState<{ disputa: Disputa; destino: DisputaResolucao } | null>(
    null,
  )
  const [texto, setTexto] = useState('')

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      /*
       * Sem `status` na query: o filtro "aguardando decisão" cruza três estados
       * e o backend só aceita um por vez. Trazer tudo e filtrar aqui evita três
       * requisições para montar uma lista só.
       */
      const todas = await protecaoApi.listarDisputas()
      setDisputas(todas)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível carregar as disputas.')
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const visiveis = useMemo(() => {
    if (filtro === 'todas') return disputas
    if (filtro === 'pendentes') return disputas.filter((d) => aindaBloqueiaSaldo(d.status))
    return disputas.filter((d) => d.status === filtro)
  }, [disputas, filtro])

  /*
   * O número que importa nesta tela: quanto de dinheiro de designer está parado
   * agora. É o custo de a fila não andar, e é o que justifica a tela existir.
   */
  const travado = useMemo(
    () =>
      disputas
        .filter((d) => aindaBloqueiaSaldo(d.status))
        .reduce((acc, d) => acc + d.saldoBloqueado, 0),
    [disputas],
  )

  async function moverParaAnalise(disputa: Disputa) {
    setSalvando(disputa.id)
    try {
      await protecaoApi.moverParaAnalise(disputa.id)
      toast.success('Disputa marcada como em análise.')
      await carregar()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível atualizar a disputa.')
    } finally {
      setSalvando(null)
    }
  }

  async function confirmarDecisao() {
    if (!decisao) return
    const resolucao = texto.trim()
    if (resolucao.length < MINIMO_RESOLUCAO) return

    setSalvando(decisao.disputa.id)
    try {
      const resolvida = await protecaoApi.resolverDisputa(decisao.disputa.id, {
        status: decisao.destino,
        resolucao,
      })
      /*
       * O aviso sai do que o backend respondeu, não do botão que foi clicado.
       * "O valor foi destravado" era verdade para o designer e o contrário do
       * que acontece para o cliente — e o caso que mais importa, uma fatura que
       * nunca passou pelo gateway, não tinha como aparecer numa frase fixa.
       */
      toast.success(frasedoDesfecho(decisao.destino, resolvida.estorno))
      setDecisao(null)
      setTexto('')
      await carregar()
    } catch (err) {
      // Transição inválida volta do backend explicada; vale mostrar como veio.
      toast.error(err instanceof Error ? err.message : 'Não foi possível resolver a disputa.')
    } finally {
      setSalvando(null)
    }
  }

  const faltam = MINIMO_RESOLUCAO - texto.trim().length

  return (
    <PageShell>
      <PageHeader
        title="Disputas"
        description="Analise as disputas e registre a decisão. Enquanto estiverem abertas, os valores envolvidos ficam bloqueados para saque."
        actions={
          <StickerButton tone="ghost" size="sm" onClick={() => void carregar()} disabled={carregando}>
            <RefreshCw className={`h-4 w-4 ${carregando ? 'animate-spin' : ''}`} />
            Atualizar
          </StickerButton>
        }
      />

      {travado > 0 && (
        <div className="stitched relative rounded-[var(--radius)] border-2 border-pink bg-pink-soft/50 px-6 py-5">
          <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
            Travado agora em disputa
          </p>
          {/* Sem a caixa de seleção aqui de propósito: este card já é um
              alerta com fundo próprio, e moldura dentro de moldura vira ruído
              — além de a tinta do card engolir a da caixa. */}
          <p className="font-display text-3xl font-semibold tabular-nums">{formatSaldoBloqueado(travado)}</p>
          <p className="text-sm text-muted-foreground">
            Dinheiro de designer parado esperando uma decisão desta tela.
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {FILTROS.map((f) => (
          <StickerButton
            key={f.valor}
            size="sm"
            tone={filtro === f.valor ? 'lilac' : 'ghost'}
            className="rounded-full"
            aria-pressed={filtro === f.valor}
            onClick={() => setFiltro(f.valor)}
          >
            {f.rotulo}
          </StickerButton>
        ))}
      </div>

      {carregando ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : visiveis.length === 0 ? (
        <EmptyState
          title={filtro === 'pendentes' ? 'Nenhuma disputa esperando' : 'Nada com esse filtro'}
          description={
            filtro === 'pendentes'
              ? 'Nenhum valor está travado por disputa no momento.'
              : 'Tente outro filtro.'
          }
        />
      ) : (
        <div className="space-y-3">
          {visiveis.map((disputa) => {
            const destinos = TRANSICOES_DISPUTA[disputa.status]
            const trava = aindaBloqueiaSaldo(disputa.status)
            return (
              <StitchedCard key={disputa.id} className="px-6 py-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-lg font-semibold truncate">
                        {disputa.projeto?.nome ?? 'Projeto removido'}
                      </h3>
                      <Badge variant={VARIANTE[disputa.status]}>
                        {formatDisputaStatus(disputa.status)}
                      </Badge>
                      <Badge variant="neutral">{formatDisputaTipo(disputa.tipo)}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground truncate">
                      Aberta por {disputa.abertaPor?.nome ?? 'usuário removido'}
                      {disputa.abertaPor?.tipo ? ` (${disputa.abertaPor.tipo.toLowerCase()})` : ''}
                    </p>
                  </div>

                  {disputa.saldoBloqueado > 0 && (
                    <div className="shrink-0 text-right">
                      <p className="font-display text-2xl font-semibold tabular-nums">
                        {formatSaldoBloqueado(disputa.saldoBloqueado)}
                      </p>
                      <Badge variant={trava ? 'butter' : 'mint'}>
                        {trava ? 'travado' : 'liberado'}
                      </Badge>
                    </div>
                  )}
                </div>

                <p className="mt-3 whitespace-pre-wrap text-sm text-muted-foreground">
                  {disputa.descricao}
                </p>

                {disputa.resolucao && (
                  <p className="mt-3 rounded-2xl bg-lilac-soft/60 px-4 py-3 text-sm">
                    <span className="font-medium">Decisão: </span>
                    {disputa.resolucao}
                  </p>
                )}

                {(destinos.length > 0 || podeMoverParaAnalise(disputa.status)) && (
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-dashed border-lilac pt-4">
                    {podeMoverParaAnalise(disputa.status) && (
                      <StickerButton
                        size="sm"
                        tone="ghost"
                        disabled={salvando === disputa.id}
                        onClick={() => void moverParaAnalise(disputa)}
                      >
                        {salvando === disputa.id && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        )}
                        Assumir a análise
                      </StickerButton>
                    )}
                    {destinos.map((destino) => (
                      <StickerButton
                        key={destino}
                        size="sm"
                        tone={
                          destino === 'ESCALADA'
                            ? 'ghost'
                            : destino === 'RESOLVIDA_DESIGNER'
                              ? 'mint'
                              : 'pink'
                        }
                        disabled={salvando === disputa.id}
                        onClick={() => {
                          setDecisao({ disputa, destino })
                          setTexto('')
                        }}
                      >
                        {ACAO[destino]}
                      </StickerButton>
                    ))}
                  </div>
                )}
              </StitchedCard>
            )
          })}
        </div>
      )}

      <Dialog
        open={decisao !== null}
        onOpenChange={(aberto) => {
          if (!aberto) {
            setDecisao(null)
            setTexto('')
          }
        }}
      >
        <DialogContent className="stitched rounded-[var(--radius)] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">{decisao ? ACAO[decisao.destino] : ''}</DialogTitle>
            <DialogDescription>
              {decisao ? EFEITO_DA_RESOLUCAO[decisao.destino] : ''}
            </DialogDescription>
          </DialogHeader>

          {decisao && decisao.disputa.saldoBloqueado > 0 && (
            <div className="flex items-start gap-2 rounded-2xl border-2 border-butter bg-butter-soft/60 p-4 text-sm">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-butter-deep" />
              <p>
                {decisao.destino === 'ESCALADA' ? (
                  <>
                    <span className="font-medium">
                      {formatSaldoBloqueado(decisao.disputa.saldoBloqueado)}
                    </span>{' '}
                    continuam travados.
                  </>
                ) : decisao.destino === 'RESOLVIDA_CLIENTE' ? (
                  /*
                   * Três desfechos, três frases. Antes eram duas: escalar, e
                   * "volta para o saldo do designer" para os OUTROS DOIS —
                   * incluindo a decisão contra ele. O valor aqui é o cheio da
                   * fatura, não `saldoBloqueado`: o cliente recebe de volta o
                   * que pagou, taxa da plataforma inclusa.
                   */
                  <>
                    <span className="font-medium">
                      {formatSaldoBloqueado(
                        decisao.disputa.fatura?.valor ?? decisao.disputa.saldoBloqueado,
                      )}
                    </span>{' '}
                    voltam para o cliente, e{' '}
                    <span className="font-medium">
                      {formatSaldoBloqueado(decisao.disputa.saldoBloqueado)}
                    </span>{' '}
                    saem do saldo do designer. O estorno é definitivo.
                  </>
                ) : (
                  <>
                    <span className="font-medium">
                      {formatSaldoBloqueado(decisao.disputa.saldoBloqueado)}
                    </span>{' '}
                    voltam para o saldo sacável do designer assim que você confirmar.
                  </>
                )}
              </p>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="resolucao" className="text-sm font-medium">
              O motivo da decisão
            </label>
            <Textarea
              className="rounded-2xl border-lilac bg-paper focus-visible:border-lilac-deep"
              id="resolucao"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              rows={4}
              placeholder="As duas partes vão ler isto. Diga o que foi considerado e por quê."
            />
            <p className="text-xs text-muted-foreground">
              {faltam > 0
                ? `Faltam ${faltam} ${faltam === 1 ? 'caractere' : 'caracteres'}.`
                : 'Fica registrado na disputa.'}
            </p>
          </div>

          <DialogFooter>
            <StickerButton
              tone="ghost"
              onClick={() => {
                setDecisao(null)
                setTexto('')
              }}
            >
              Cancelar
            </StickerButton>
            <StickerButton
              tone="pink"
              onClick={() => void confirmarDecisao()}
              disabled={faltam > 0 || salvando !== null}
            >
              {salvando !== null && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirmar
            </StickerButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  )
}
