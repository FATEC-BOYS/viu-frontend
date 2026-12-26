'use client'

import PageShell from "@/components/layout/PageShell";
import PageHeader from "@/components/layout/PageHeader";
import StickerButton from "@/components/atoms/StickerButton";
import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ArrowDownToLine, Plus, Trash2, CheckCircle2, Clock,
  XCircle, Loader2, AlertCircle, Key
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from '@/components/ui/select'
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter
} from '@/components/ui/dialog'
import { toast } from 'sonner'
import {
  pagamentosApi, SaldoInfo, Saque, ChavePix, SaqueStatus,
  CHAVE_PIX_LABELS, chaveDaTentativa, type TentativaDeSaque
} from '@/lib/pagamentos'
import SaldoCard from '@/components/saques/SaldoCard'

const STATUS_SAQUE_CFG: Record<SaqueStatus, { label: string; icon: React.ElementType; cls: string }> = {
  SOLICITADO: { label: 'Solicitado', icon: Clock, cls: 'text-butter-deep bg-butter-soft' },
  PROCESSANDO: { label: 'Processando', icon: Loader2, cls: 'text-lilac-deep bg-lilac-soft' },
  CONCLUIDO: { label: 'Concluído', icon: CheckCircle2, cls: 'text-mint-deep bg-mint-soft' },
  CANCELADO: { label: 'Cancelado', icon: XCircle, cls: 'text-pink-deep bg-pink-soft' },
}

function StatusChip({ status }: { status: SaqueStatus }) {
  // Status novo vindo do backend não pode derrubar a tela: mostra o valor cru.
  const { label, icon: Icon, cls } = STATUS_SAQUE_CFG[status] ?? {
    label: status,
    icon: AlertCircle,
    cls: 'text-muted-foreground bg-muted',
  }
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium ${cls}`}>
      <Icon className="h-3 w-3" />
      {label}
    </span>
  )
}

// --- sub-components ---

function ChavePixCard({
  chave, index, onRemove
}: {
  chave: ChavePix
  index: number
  onRemove: (id: string) => void
}) {
  const [removing, setRemoving] = useState(false)

  async function handleRemove() {
    setRemoving(true)
    try {
      await pagamentosApi.removerChavePix(chave.id)
      onRemove(chave.id)
      toast.success('Chave PIX removida.')
    } catch {
      toast.error('Erro ao remover chave.')
    } finally {
      setRemoving(false)
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 8, height: 0 }}
      transition={{ delay: index * 0.07, type: 'spring', stiffness: 300, damping: 26 }}
      layout
      className="stitched flex items-center gap-3 rounded-[18px] border border-lilac/50 bg-background/60 px-4 py-3"
    >
      <div className="grid size-9 shrink-0 place-items-center rounded-full bg-lilac-soft">
        <Key className="h-4 w-4 text-lilac-deep" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs text-muted-foreground">{CHAVE_PIX_LABELS[chave.tipo]}</p>
        <p className="text-sm font-medium truncate">{chave.chave}</p>
        <p className="text-xs text-muted-foreground">{chave.titular}</p>
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="h-7 w-7 text-muted-foreground hover:text-destructive flex-shrink-0"
        onClick={handleRemove}
        disabled={removing}
      >
        {removing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
      </Button>
    </motion.div>
  )
}

// --- main page ---

export default function SaquesPage() {
  const [saldo, setSaldo] = useState<SaldoInfo | null>(null)
  const [saques, setSaques] = useState<Saque[]>([])
  const [chaves, setChaves] = useState<ChavePix[]>([])
  const [loading, setLoading] = useState(true)

  // Modals
  const [saqueOpen, setSaqueOpen] = useState(false)
  const [chaveOpen, setChaveOpen] = useState(false)

  // Saque form
  const [saqueChaveId, setSaqueChaveId] = useState('')
  const [saqueValor, setSaqueValor] = useState('')
  const [savingSaque, setSavingSaque] = useState(false)
  /*
   * A tentativa em curso, com a chave de idempotência dela.
   *
   * Retry do mesmo pedido (resposta perdida, erro de rede) reutiliza a
   * chave e o servidor devolve o saque que já existe; sucesso descarta a
   * tentativa, então o próximo saque gera chave nova. A trava síncrona é o
   * par dela contra duplo clique: estado não basta, dois cliques no mesmo
   * tick enxergam o mesmo `savingSaque` falso.
   */
  const tentativaSaqueRef = useRef<TentativaDeSaque | null>(null)
  const solicitandoSaqueRef = useRef(false)

  // Chave form
  const [chaveForm, setChaveForm] = useState({ tipo: '', chave: '', titular: '' })
  const [savingChave, setSavingChave] = useState(false)

  useEffect(() => {
    Promise.all([
      pagamentosApi.getSaldo(),
      pagamentosApi.getSaques(),
      pagamentosApi.getChavesPix(),
    ]).then(([s, sq, ch]) => {
      setSaldo(s.data)
      setSaques(sq.data ?? [])
      setChaves(ch.data ?? [])
    }).catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  async function handleSolicitarSaque() {
    if (solicitandoSaqueRef.current) return
    const valor = Math.round(parseFloat(saqueValor.replace(',', '.')) * 100)
    // O mínimo é o que o servidor disse junto do saldo, não um 500 escrito aqui.
    if (!saqueChaveId || isNaN(valor) || (saldo && valor < saldo.valorMinimo)) {
      toast.error(
        `Valor mínimo de ${saldo?.valorMinimoFormatado ?? ''} e chave PIX obrigatória.`.replace('  ', ' '),
      )
      return
    }
    const tentativa = chaveDaTentativa(tentativaSaqueRef.current, saqueChaveId, valor)
    tentativaSaqueRef.current = tentativa
    solicitandoSaqueRef.current = true
    setSavingSaque(true)
    try {
      const res = await pagamentosApi.solicitarSaque(
        saqueChaveId,
        valor,
        tentativa.chaveIdempotencia,
      )
      // Sucesso encerra a tentativa: o próximo saque é outro pedido e nasce
      // com chave nova, senão o servidor devolveria este saque de novo.
      tentativaSaqueRef.current = null
      // Retry que devolve o saque já existente não pode duplicar a linha.
      setSaques(prev => [res.data, ...prev.filter(s => s.id !== res.data.id)])

      /*
       * O saldo volta a ser lido do servidor, não recalculado aqui.
       *
       * Era `{ ...prev, saldo: prev.saldo - valor }`: mexia no NÚMERO e deixava
       * as strings do servidor para trás. O card mostra o saldo a partir do
       * número, mas "Total recebido" e "Total sacado" a partir das strings —
       * então depois de sacar R$ 1.000 a tela dizia saldo R$ 6.200, recebido
       * R$ 7.200 e sacado R$ 0,00. A conta não fechava, e some dinheiro sem
       * contrapartida à vista. Conferido no app antes do conserto.
       *
       * Quem sabe o saldo é o servidor: ele soma faturas pagas, subtrai saques
       * ativos e o que está travado em disputa. Reproduzir essa conta na tela é
       * abrir uma segunda fonte para o número que mais importa aqui.
       */
      const atualizado = await pagamentosApi.getSaldo()
      setSaldo(atualizado.data)

      toast.success('Saque solicitado!')
      setSaqueOpen(false)
      setSaqueValor('')
      setSaqueChaveId('')
    } catch (erro) {
      // A frase do servidor diz qual das regras barrou — saldo, mínimo, chave
      // inativa. "Verifique seu saldo" mandava olhar o lugar errado.
      const mensagem = erro instanceof Error ? erro.message : ''
      toast.error(mensagem || 'Não foi possível solicitar o saque.')
      // A tentativa fica guardada: tentar de novo o mesmo pedido reutiliza
      // a chave, e é isso que impede o retry de virar um segundo saque.
    } finally {
      solicitandoSaqueRef.current = false
      setSavingSaque(false)
    }
  }

  async function handleCadastrarChave() {
    if (!chaveForm.tipo || !chaveForm.chave || !chaveForm.titular) {
      toast.error('Preencha todos os campos.')
      return
    }
    setSavingChave(true)
    try {
      const res = await pagamentosApi.cadastrarChavePix(chaveForm)
      setChaves(prev => [...prev, res.data])
      toast.success('Chave PIX cadastrada!')
      setChaveOpen(false)
      setChaveForm({ tipo: '', chave: '', titular: '' })
    } catch (erro) {
      /*
       * O servidor agora confere o formato da chave contra o tipo declarado, e
       * a recusa vem com o motivo: "CPF inválido", "Telefone inválido — use
       * DDD + celular". Um "Erro ao cadastrar chave PIX" genérico deixava a
       * pessoa relendo o formulário sem saber qual campo corrigir.
       */
      const mensagem = erro instanceof Error ? erro.message : ''
      toast.error(mensagem || 'Não foi possível cadastrar a chave PIX.')
    } finally {
      setSavingChave(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <PageShell>
      <motion.div
        initial={{ opacity: 0, y: -14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 280, damping: 24 }}
        className="flex flex-wrap items-end justify-between gap-4"
      >
        <PageHeader
          title="Saques"
          description="Consulte seu saldo e solicite a transferência para uma chave PIX."
        />
        {saldo && saldo.saldo > 0 && (
          <div className="flex flex-col items-end gap-1">
            <StickerButton
              tone="mint"
              className="gap-2"
              onClick={() => setSaqueOpen(true)}
              disabled={chaves.length === 0}
            >
              <ArrowDownToLine className="h-4 w-4" />
              Sacar
            </StickerButton>
            {/*
              Um botão desabilitado sem motivo ao lado só diz "não". A razão
              existia — não há chave cadastrada — mas ficava numa seção abaixo,
              que quem olha o botão não está lendo.
            */}
            {chaves.length === 0 && (
              <p className="text-xs text-muted-foreground">
                Cadastre uma chave PIX para sacar.
              </p>
            )}
          </div>
        )}
      </motion.div>

      {/* Saldo */}
      {saldo && <SaldoCard info={saldo} />}

      {/* Chaves e histórico lado a lado: vazio compacto, sem blocão nem scroll */}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className="stitched space-y-3 rounded-[18px] border border-lilac/50 bg-card p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold">Chaves PIX</h2>
            {chaves.length > 0 && (
              <Button variant="ghost" size="sm" className="gap-1.5 rounded-full font-display text-xs font-semibold hover:bg-lilac-soft" onClick={() => setChaveOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Adicionar
              </Button>
            )}
          </div>
          <AnimatePresence>
            {chaves.length === 0 ? (
              <div className="flex flex-wrap items-center gap-3 rounded-[18px] bg-lilac-soft/40 px-4 py-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-lilac-soft">
                  <Key className="h-4 w-4 text-lilac-deep" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">Nenhuma chave PIX cadastrada</p>
                  <p className="text-xs text-muted-foreground">Cadastre uma chave para poder receber seus saques.</p>
                </div>
                <StickerButton tone="lilac" className="gap-1.5" onClick={() => setChaveOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Adicionar chave
                </StickerButton>
              </div>
            ) : (
              chaves.map((c, i) => (
                <ChavePixCard
                  key={c.id}
                  chave={c}
                  index={i}
                  onRemove={id => setChaves(prev => prev.filter(ch => ch.id !== id))}
                />
              ))
            )}
          </AnimatePresence>
        </section>

        <section className="stitched space-y-3 rounded-[18px] border border-mint/50 bg-card p-4">
          <h2 className="font-display text-base font-semibold">Histórico</h2>
          <AnimatePresence>
            {saques.length === 0 ? (
              <div className="flex items-center gap-3 rounded-[18px] bg-mint-soft/40 px-4 py-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-mint-soft">
                  <ArrowDownToLine className="h-4 w-4 text-mint-deep" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium">Nenhum saque solicitado</p>
                  <p className="text-xs text-muted-foreground">Quando você solicitar um saque, acompanha a situação por aqui.</p>
                </div>
              </div>
            ) : (
              saques.map((s, i) => (
                <motion.div
                  key={s.id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.06, type: 'spring', stiffness: 300, damping: 26 }}
                  className="stitched flex items-center gap-3 rounded-[18px] border border-mint/50 bg-background/60 px-4 py-3"
                >
                  <div className="grid size-9 shrink-0 place-items-center rounded-full bg-mint-soft">
                    <ArrowDownToLine className="h-4 w-4 text-mint-deep" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium tabular-nums">{s.valorFormatado}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {CHAVE_PIX_LABELS[s.chavePix.tipo]} · {s.chavePix.chave}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(s.criadoEm).toLocaleDateString('pt-BR')}
                    </p>
                  </div>
                  <StatusChip status={s.status} />
                </motion.div>
              ))
            )}
          </AnimatePresence>
        </section>
      </div>

      {/* Modal: solicitar saque */}
      <Dialog open={saqueOpen} onOpenChange={setSaqueOpen}>
        <DialogContent className="stitched rounded-[18px]">
          <DialogHeader>
            <DialogTitle>Solicitar saque</DialogTitle>
            <DialogDescription>Escolha a chave PIX e o valor. O saque entra para processamento.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Chave PIX</Label>
              <Select value={saqueChaveId} onValueChange={setSaqueChaveId}>
                <SelectTrigger className="rounded-[18px]">
                  <SelectValue placeholder="Selecione uma chave" />
                </SelectTrigger>
                <SelectContent>
                  {chaves.map(c => (
                    <SelectItem key={c.id} value={c.id}>
                      {CHAVE_PIX_LABELS[c.tipo]}: {c.chave}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Valor (R$)</Label>
              <Input
                placeholder="0,00"
                value={saqueValor}
                onChange={e => setSaqueValor(e.target.value)}
                className="rounded-[18px]"
                inputMode="decimal"
              />
              {saldo && (
                <p className="text-xs text-muted-foreground">
                  Disponível: {saldo.saldoFormatado} · Mínimo {saldo.valorMinimoFormatado}
                </p>
              )}
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setSaqueOpen(false)}>Cancelar</Button>
            <Button onClick={handleSolicitarSaque} disabled={savingSaque}>
              {savingSaque ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Solicitar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: cadastrar chave PIX */}
      <Dialog open={chaveOpen} onOpenChange={setChaveOpen}>
        <DialogContent className="stitched rounded-[18px]">
          <DialogHeader>
            <DialogTitle>Cadastrar chave PIX</DialogTitle>
            <DialogDescription>A chave precisa ser do titular informado — é para ela que o saque vai.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Tipo de chave</Label>
              <Select
                value={chaveForm.tipo}
                onValueChange={v => setChaveForm(p => ({ ...p, tipo: v }))}
              >
                <SelectTrigger className="rounded-[18px]">
                  <SelectValue placeholder="Selecione o tipo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CPF">CPF</SelectItem>
                  <SelectItem value="EMAIL">E-mail</SelectItem>
                  <SelectItem value="TELEFONE">Telefone</SelectItem>
                  <SelectItem value="ALEATORIA">Chave aleatória</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Chave</Label>
              <Input
                placeholder="Insira sua chave"
                value={chaveForm.chave}
                onChange={e => setChaveForm(p => ({ ...p, chave: e.target.value }))}
                className="rounded-[18px]"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Titular</Label>
              <Input
                placeholder="Nome do titular"
                value={chaveForm.titular}
                onChange={e => setChaveForm(p => ({ ...p, titular: e.target.value }))}
                className="rounded-[18px]"
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setChaveOpen(false)}>Cancelar</Button>
            <Button onClick={handleCadastrarChave} disabled={savingChave}>
              {savingChave ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Cadastrar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  )
}
