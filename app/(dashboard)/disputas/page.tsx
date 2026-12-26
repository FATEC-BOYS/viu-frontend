'use client'

import { useEffect, useState } from 'react'
import { Scale, Plus, AlertTriangle, ShieldCheck, Clock, TrendingUp, Loader2 } from 'lucide-react'
import StickerButton from '@/components/atoms/StickerButton'
import StitchedCard from '@/components/atoms/StitchedCard'
import PageHeader from '@/components/layout/PageHeader'
import PageShell from '@/components/layout/PageShell'
import EmptyState from '@/components/molecules/EmptyState'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { toast } from 'sonner'
import {
  type Disputa,
  type DisputaTipo,
  type DisputaStatus,
  type AbrirDisputaInput,
  protecaoApi,
  formatDisputaTipo,
  formatDisputaStatus,
  formatSaldoBloqueado,
  frasedaRetencao,
  rotuloDoStatusDaFatura,
  SEM_FATURA,
} from '@/lib/protecao'
import { api } from '@/lib/api'
import { pagamentosApi, type Fatura } from '@/lib/pagamentos'
import { useAuth } from '@/contexts/AuthContext'

// ---------- status helpers ----------

const STATUS_CONFIG: Record<DisputaStatus, { label: string; tom: 'pink' | 'butter' | 'mint' | 'sky' | 'lilac'; icone: React.ElementType }> = {
  ABERTA: { label: 'Aberta', tom: 'pink', icone: AlertTriangle },
  EM_ANALISE: { label: 'Em análise', tom: 'butter', icone: Clock },
  RESOLVIDA_DESIGNER: { label: 'Resolvida (designer)', tom: 'mint', icone: ShieldCheck },
  RESOLVIDA_CLIENTE: { label: 'Resolvida (cliente)', tom: 'sky', icone: ShieldCheck },
  ESCALADA: { label: 'Escalada', tom: 'lilac', icone: TrendingUp },
}

function StatusChip({ status }: { status: DisputaStatus }) {
  const { label, tom, icone: Icone } = STATUS_CONFIG[status]
  return <Badge variant={tom}><Icone /> {label}</Badge>
}

// ---------- abrir disputa modal ----------

interface Projeto {
  id: string
  nome: string
}

function AbrirDisputaModal({
  open,
  onOpenChange,
  onSuccess,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  onSuccess: (d: Disputa) => void
}) {
  const { user } = useAuth()
  const souOCliente = user?.tipo === 'CLIENTE'
  const [projetos, setProjetos] = useState<Projeto[]>([])
  const [loading, setLoading] = useState(false)
  const [faturas, setFaturas] = useState<Fatura[]>([])
  const [carregandoFaturas, setCarregandoFaturas] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [form, setForm] = useState<AbrirDisputaInput>({
    tipo: 'CALOTE',
    descricao: '',
    projetoId: '',
  })

  useEffect(() => {
    if (!open) return
    setLoading(true)
    api
      .get<{ data: Projeto[] }>('/projetos?limit=100')
      .then((r) => setProjetos(r.data ?? []))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [open])

  /*
   * As faturas daquele projeto, filtradas no servidor.
   *
   * `lado` é de que lado da fatura a pessoa está, não o cargo dela: cliente vê
   * o que paga, designer o que recebe. É o mesmo recorte que já protege
   * `/faturas`, então não há como escolher fatura de um projeto alheio.
   */
  const projetoId = form.projetoId
  useEffect(() => {
    if (!open || !projetoId) {
      setFaturas([])
      return
    }
    let vivo = true
    setCarregandoFaturas(true)
    pagamentosApi
      .getFaturas(souOCliente ? 'cliente' : 'designer', projetoId)
      .then((r) => {
        if (vivo) setFaturas(r.data ?? [])
      })
      .catch(() => {
        if (vivo) setFaturas([])
      })
      .finally(() => {
        if (vivo) setCarregandoFaturas(false)
      })
    return () => {
      vivo = false
    }
  }, [open, projetoId, souOCliente])

  const faturaEscolhida = faturas.find((f) => f.id === form.faturaId) ?? null

  const podeEnviar = form.descricao.trim().length > 0 && form.projetoId

  const limpar = () => setForm({ tipo: 'CALOTE', descricao: '', projetoId: '' })

  const handleSubmit = async () => {
    setEnviando(true)
    try {
      const disputa = await protecaoApi.abrirDisputa(form)
      toast.success('Disputa registrada. Avisamos a outra parte e a equipe do VIU.')
      onSuccess(disputa)
      onOpenChange(false)
      limpar()
    } catch (e: any) {
      toast.error(e?.message ?? 'Erro ao abrir disputa')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="stitched max-h-[92dvh] overflow-y-auto rounded-[var(--radius)] p-6 sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-xl">
            <Scale className="h-5 w-5 text-pink-deep" />
            Registrar disputa
          </DialogTitle>
          <DialogDescription>
            Conte o que aconteceu. Se houver uma fatura paga em disputa, o valor
            líquido dela fica retido até a resolução.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            {/* `htmlFor` + `id` no gatilho: sem isso o leitor de tela anuncia
                "combobox" sem nome, e clicar no rótulo não foca o campo. */}
            <Label htmlFor="disputa-projeto">Projeto</Label>
            {loading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Carregando projetos…
              </div>
            ) : (
              <Select
                value={form.projetoId}
                onValueChange={(v) =>
                  // A fatura escolhida some junto: ela é de outro projeto, e
                  // deixá-la no formulário mandaria reter um valor que a pessoa
                  // não está mais olhando (o servidor recusa, mas o formulário
                  // não deveria nem oferecer).
                  setForm((p) => ({ ...p, projetoId: v, faturaId: undefined }))
                }
              >
                <SelectTrigger id="disputa-projeto" className="w-full">
                  <SelectValue placeholder="Selecione o projeto" />
                </SelectTrigger>
                <SelectContent>
                  {projetos.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {/* A fatura em disputa. Só aparece depois de haver projeto: fora
              dele a pergunta não tem resposta possível. */}
          {form.projetoId && (
            <div className="space-y-1.5">
              <Label htmlFor="disputa-fatura">Fatura em disputa</Label>
              {carregandoFaturas ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Carregando faturas…
                </div>
              ) : faturas.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Este projeto ainda não tem faturas. A disputa segue sem valor retido.
                </p>
              ) : (
                <Select
                  value={form.faturaId ?? SEM_FATURA}
                  onValueChange={(v) =>
                    setForm((p) => ({ ...p, faturaId: v === SEM_FATURA ? undefined : v }))
                  }
                >
                  <SelectTrigger id="disputa-fatura" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={SEM_FATURA}>Nenhuma — não é sobre uma cobrança</SelectItem>
                    {faturas.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.valorFormatado} · {rotuloDoStatusDaFatura(f.status)}
                        {f.descricao ? ` · ${f.descricao}` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {/* O efeito escrito antes do clique: dinheiro não fica retido sem
                  a pessoa saber que apontou para ele. */}
              <p className="text-xs text-muted-foreground">
                {frasedaRetencao(faturaEscolhida, souOCliente)}
              </p>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="disputa-tipo">Tipo de disputa</Label>
            <Select
              value={form.tipo}
              onValueChange={(v) => setForm((p) => ({ ...p, tipo: v as DisputaTipo }))}
            >
              <SelectTrigger id="disputa-tipo" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="CALOTE">Calote – pagamento não realizado</SelectItem>
                <SelectItem value="ENTREGA_INCOMPLETA">Entrega incompleta</SelectItem>
                <SelectItem value="FRAUDE">Fraude ou comportamento desonesto</SelectItem>
                <SelectItem value="OUTRO">Outro</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="disputa-descricao">Descrição detalhada</Label>
            <Textarea
              id="disputa-descricao"
              placeholder="Descreva o problema com detalhes: o que foi combinado, o que aconteceu e o que você espera."
              rows={5}
              value={form.descricao}
              onChange={(e) => setForm((p) => ({ ...p, descricao: e.target.value }))}
            />
            <p className="text-xs text-muted-foreground">
              Quanto mais detalhes, mais fácil decidir.
            </p>
          </div>

          <div className="rounded-2xl bg-butter-soft px-4 py-3">
            <p className="text-xs font-semibold">
              <strong>Aviso:</strong> a outra parte e a equipe do VIU são avisadas da abertura.
              A decisão e o destino de qualquer valor retido ficam registrados nesta tela.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-3 pt-2">
          <StickerButton tone="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </StickerButton>
          <StickerButton onClick={handleSubmit} disabled={!podeEnviar || enviando}>
            {enviando && <Loader2 className="animate-spin" />}
            Registrar disputa
          </StickerButton>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ---------- disputa card ----------

/*
 * O cartão não leva a lugar nenhum — e até agora fingia que levava.
 *
 * Tinha um `ChevronRight` e o realce de cartão clicável (`card-interativo`
 * levanta e ilumina na passagem do mouse), mas não existe rota `/disputas/:id`
 * e nada ali tinha clique. Fora a seta e o realce: o cartão é a leitura, e a
 * lista já mostra tudo o que uma disputa tem.
 */
function DisputaCard({
  disputa,
  usuarioId,
}: {
  disputa: Disputa
  usuarioId: string | null
}) {
  const criadoEm = new Date(disputa.criadoEm).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })

  /*
   * Quem abriu, dito em toda linha.
   *
   * A lista traz também as disputas abertas CONTRA você — é o que o backend
   * devolve, e agora é o que retém o seu dinheiro. Sem este dado, as duas
   * situações ficavam com exatamente a mesma cara.
   */
  const autor =
    disputa.abertaPorId === usuarioId ? 'Você' : (disputa.abertaPor?.nome ?? 'Outra parte')

  return (
    <StitchedCard className="gap-0 px-5 py-5 sm:px-6">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <StatusChip status={disputa.status} />
        <Badge variant="neutral">
          {formatDisputaTipo(disputa.tipo)}
        </Badge>
      </div>

      <p className="mt-2 line-clamp-2 break-words font-semibold">{disputa.descricao}</p>

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>Projeto: <strong className="text-foreground">{disputa.projeto?.nome ?? '—'}</strong></span>
        <span>Aberta por: <strong className="text-foreground">{autor}</strong></span>
        <span>Aberta em: <strong className="text-foreground">{criadoEm}</strong></span>
        {/* Até agora nunca aparecia: nenhuma tela mandava `faturaId`, então
            `saldoBloqueado` era sempre 0. Com a fatura escolhida no modal,
            esta linha passa a ser o lugar onde a retenção fica visível. */}
        {disputa.saldoBloqueado > 0 && (
          <span className="rounded-full bg-butter-soft px-2.5 font-bold text-foreground">
            Retido: {formatSaldoBloqueado(disputa.saldoBloqueado)}
          </span>
        )}
      </div>

      {disputa.resolucao && (
        <div className="mt-4 rounded-2xl bg-mint-soft px-4 py-3">
          <p className="mb-0.5 text-xs font-medium text-muted-foreground">Resolução:</p>
          <p className="text-sm font-semibold">{disputa.resolucao}</p>
        </div>
      )}
    </StitchedCard>
  )
}

// ---------- page ----------

export default function DisputasPage() {
  const { user } = useAuth()
  const [disputas, setDisputas] = useState<Disputa[]>([])
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [statusFilter, setStatusFilter] = useState<DisputaStatus | 'todas'>('todas')

  const carregar = async () => {
    setLoading(true)
    setErro(false)
    try {
      const lista = await protecaoApi.listarDisputas()
      setDisputas(lista)
    } catch {
      setErro(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { carregar() }, [])

  const handleNovaDisputa = (d: Disputa) => {
    setDisputas((prev) => [d, ...prev])
  }

  const filtradas = statusFilter === 'todas'
    ? disputas
    : disputas.filter((d) => d.status === statusFilter)

  const abertas = disputas.filter((d) => d.status === 'ABERTA').length
  const emAnalise = disputas.filter((d) => d.status === 'EM_ANALISE').length

  return (
    <PageShell>
      <PageHeader
        title="Disputas"
        description="Registre uma divergência sobre um projeto e acompanhe a resposta e a análise."
        actions={
          <StickerButton onClick={() => setModalOpen(true)}>
            <Plus />
            Abrir disputa
          </StickerButton>
        }
      />

      {!loading && !erro && disputas.length > 0 && (
        <>
          <dl className="grid max-w-2xl grid-cols-3 gap-3 text-center">
            {[
              { rotulo: 'Total', valor: disputas.length, tom: 'bg-lilac-soft' },
              { rotulo: 'Abertas', valor: abertas, tom: 'bg-pink-soft' },
              { rotulo: 'Em análise', valor: emAnalise, tom: 'bg-butter-soft' },
            ].map((n) => (
              <div key={n.rotulo} className={`flex flex-col-reverse rounded-2xl px-2 py-3 shadow-sticker-sm ${n.tom}`}>
                <dt className="text-xs font-bold text-ink/75">{n.rotulo}</dt>
                <dd className="font-display text-2xl font-semibold leading-none">{n.valor}</dd>
              </div>
            ))}
          </dl>

          <div role="group" aria-label="Filtrar por status" className="flex flex-wrap gap-2">
            {(['todas', 'ABERTA', 'EM_ANALISE', 'RESOLVIDA_DESIGNER', 'RESOLVIDA_CLIENTE', 'ESCALADA'] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={statusFilter === s}
                onClick={() => setStatusFilter(s)}
                className={`min-h-9 rounded-full border-2 px-3.5 font-display text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  statusFilter === s
                    ? 'border-transparent bg-lilac text-[#46307a] shadow-sticker-sm dark:text-[#e6dbff]'
                    : 'border-dashed border-stitch bg-paper hover:bg-lilac-soft'
                }`}
              >
                {s === 'todas' ? 'Todas' : formatDisputaStatus(s)}
              </button>
            ))}
          </div>
        </>
      )}

      {loading ? (
        <div role="status" aria-label="Carregando disputas" className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-[var(--radius)] border-2 border-dashed border-stitch bg-lilac-soft/50" />
          ))}
        </div>
      ) : erro ? (
        /* Falha de leitura não é "nenhuma disputa": quem tem dinheiro retido
           leria que está tudo em ordem. */
        <StitchedCard className="items-center gap-3 px-6 py-10 text-center">
          <p className="font-display text-lg font-semibold">Não foi possível carregar suas disputas</p>
          <StickerButton tone="ghost" onClick={() => void carregar()}>Tentar de novo</StickerButton>
        </StitchedCard>
      ) : filtradas.length === 0 ? (
        <EmptyState
          title={statusFilter === 'todas' ? 'Nenhuma disputa registrada' : 'Nenhuma disputa com esse status'}
          description={
            statusFilter === 'todas'
              ? 'Tudo em ordem por aqui. Caso haja algum problema, use o botão acima.'
              : 'Tente outro filtro.'
          }
        />
      ) : (
        <div className="space-y-4">
          {filtradas.map((d) => (
            <DisputaCard key={d.id} disputa={d} usuarioId={user?.id ?? null} />
          ))}
        </div>
      )}

      <AbrirDisputaModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        onSuccess={handleNovaDisputa}
      />
    </PageShell>
  )
}
