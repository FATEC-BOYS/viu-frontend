'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Check, Copy, Loader2, RefreshCw, X } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import PageShell from '@/components/layout/PageShell'
import StickerButton from '@/components/atoms/StickerButton'
import StitchedCard from '@/components/atoms/StitchedCard'
import EmptyState from '@/components/molecules/EmptyState'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  adminApi,
  ROTULO_SAQUE,
  TRANSICOES_SAQUE,
  type SaqueAdmin,
  type SaqueStatus,
} from '@/lib/admin'

const FILTROS: Array<{ valor: SaqueStatus | 'todos'; rotulo: string }> = [
  { valor: 'todos', rotulo: 'Todos' },
  { valor: 'SOLICITADO', rotulo: 'Solicitados' },
  { valor: 'PROCESSANDO', rotulo: 'Processando' },
  { valor: 'CONCLUIDO', rotulo: 'Concluídos' },
  { valor: 'CANCELADO', rotulo: 'Cancelados' },
]

/** Pill adesivo (h-6 no Badge) com tom pelo significado do estado. */
const VARIANTE: Record<SaqueStatus, 'butter' | 'lilac' | 'mint' | 'pink'> = {
  SOLICITADO: 'butter',
  PROCESSANDO: 'lilac',
  CONCLUIDO: 'mint',
  CANCELADO: 'pink',
}

/** O texto do botão precisa dizer o que acontece, não o nome do estado destino. */
const ACAO: Record<SaqueStatus, string> = {
  PROCESSANDO: 'Marcar como processando',
  CONCLUIDO: 'Confirmar pagamento',
  CANCELADO: 'Cancelar saque',
  SOLICITADO: 'Reabrir',
}

export default function AdminSaquesPage() {
  const [saques, setSaques] = useState<SaqueAdmin[]>([])
  const [carregando, setCarregando] = useState(true)
  const [filtro, setFiltro] = useState<SaqueStatus | 'todos'>('todos')
  const [salvando, setSalvando] = useState<string | null>(null)
  const [confirmacao, setConfirmacao] = useState<{ saque: SaqueAdmin; destino: SaqueStatus } | null>(
    null,
  )

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const res = await adminApi.listarSaques(filtro === 'todos' ? undefined : { status: filtro })
      setSaques(res.data)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível carregar os saques.')
    } finally {
      setCarregando(false)
    }
  }, [filtro])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const pendentes = useMemo(
    () => saques.filter((s) => s.status === 'SOLICITADO' || s.status === 'PROCESSANDO'),
    [saques],
  )
  const totalPendente = useMemo(() => pendentes.reduce((acc, s) => acc + s.valor, 0), [pendentes])

  async function aplicarTransicao(saque: SaqueAdmin, destino: SaqueStatus) {
    setSalvando(saque.id)
    try {
      await adminApi.atualizarStatusSaque(saque.id, destino)
      toast.success(`Saque de ${saque.designer.nome} agora está "${ROTULO_SAQUE[destino]}".`)
      await carregar()
    } catch (err) {
      // O backend recusa transição inválida com 409 e explica o motivo.
      toast.error(err instanceof Error ? err.message : 'Não foi possível atualizar o saque.')
    } finally {
      setSalvando(null)
      setConfirmacao(null)
    }
  }

  async function copiarChave(chave: string) {
    try {
      await navigator.clipboard.writeText(chave)
      toast.success('Chave PIX copiada.')
    } catch {
      toast.error('Não foi possível copiar a chave.')
    }
  }

  return (
    <PageShell>
      <PageHeader
        title="Saques"
        description="Confira as solicitações de saque e registre o andamento. A transferência PIX é realizada fora do VIU."
        actions={
          <StickerButton tone="ghost" size="sm" onClick={() => void carregar()} disabled={carregando}>
            <RefreshCw className={`h-4 w-4 ${carregando ? 'animate-spin' : ''}`} aria-hidden />
            Atualizar
          </StickerButton>
        }
      />

      {pendentes.length > 0 && (
        <StitchedCard washi className="gap-1 bg-butter-soft px-6 py-5 shadow-sticker-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">A pagar</p>
          <p className="font-display text-2xl font-semibold tabular-nums text-ink">
            {(totalPendente / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
          </p>
          <p className="text-sm text-ink-soft">
            {pendentes.length} {pendentes.length === 1 ? 'saque aguardando' : 'saques aguardando'}
          </p>
        </StitchedCard>
      )}

      {/* Chips pastel tracejados; o ativo vira adesivo lilás. Não é o
          ChipPopover de filtros/: aqui cada chip já é a escolha, sem popover. */}
      <div className="flex flex-wrap items-center gap-2">
        {FILTROS.map((f) => (
          <Button
            key={f.valor}
            size="sm"
            variant="ghost"
            aria-pressed={filtro === f.valor}
            className={
              filtro === f.valor
                ? 'rounded-full border-2 border-transparent bg-lilac font-display font-semibold tracking-wide text-ink shadow-sticker-sm transition-transform hover:-rotate-1 hover:bg-lilac hover:text-ink'
                : 'rounded-full border-2 border-dashed border-stitch bg-paper font-display font-semibold tracking-wide text-ink transition-transform hover:-rotate-1 hover:bg-lilac-soft hover:text-ink'
            }
            onClick={() => setFiltro(f.valor)}
          >
            {f.rotulo}
          </Button>
        ))}
      </div>

      {carregando ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-lilac-deep" aria-hidden />
        </div>
      ) : saques.length === 0 ? (
        <EmptyState
          title={filtro === 'todos' ? 'Nenhum saque solicitado' : 'Nenhum saque com esse status'}
          description={
            filtro === 'todos'
              ? 'Quando um designer solicitar um saque, ele aparece aqui.'
              : 'Tente outro filtro.'
          }
        />
      ) : (
        <div className="space-y-3">
          {saques.map((saque) => {
            const destinos = TRANSICOES_SAQUE[saque.status] ?? []
            return (
              <StitchedCard
                key={saque.id}
                className="gap-3 px-6 py-5 transition-colors hover:bg-pink-soft/40"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate font-display font-semibold">{saque.designer.nome}</h3>
                      <Badge variant={VARIANTE[saque.status]}>{ROTULO_SAQUE[saque.status]}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground truncate">{saque.designer.email}</p>
                  </div>
                  <p className="shrink-0 font-display text-xl font-semibold tabular-nums">
                    {saque.valorFormatado}
                  </p>
                </div>

                <div className="grid gap-2 text-sm sm:grid-cols-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0 text-muted-foreground">Chave PIX:</span>
                    {saque.chavePix ? (
                      <>
                        <span className="truncate font-medium">{saque.chavePix.chave}</span>
                        <StickerButton
                          size="icon"
                          tone="ghost"
                          className="size-7 shrink-0"
                          onClick={() => void copiarChave(saque.chavePix!.chave)}
                          aria-label="Copiar chave PIX"
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden />
                        </StickerButton>
                      </>
                    ) : (
                      <span className="text-muted-foreground">chave removida</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 sm:justify-end">
                    <span className="text-muted-foreground">Solicitado em</span>
                    <span className="font-medium tabular-nums">{saque.criadoEmFormatado}</span>
                  </div>
                </div>

                {destinos.length > 0 && (
                  <div className="flex flex-wrap justify-end gap-2 border-t-2 border-dashed border-stitch pt-3">
                    {destinos.map((destino) => (
                      <StickerButton
                        key={destino}
                        size="sm"
                        tone={
                          destino === 'CANCELADO'
                            ? 'ghost'
                            : destino === 'CONCLUIDO'
                              ? 'mint'
                              : 'lilac'
                        }
                        disabled={salvando === saque.id}
                        onClick={() => setConfirmacao({ saque, destino })}
                      >
                        {salvando === saque.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                        ) : destino === 'CANCELADO' ? (
                          <X className="h-4 w-4" aria-hidden />
                        ) : (
                          <Check className="h-4 w-4" aria-hidden />
                        )}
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

      {/* Confirmar antes de mexer: as transições são finais e movem dinheiro real. */}
      <AlertDialog
        open={confirmacao !== null}
        onOpenChange={(aberto) => !aberto && setConfirmacao(null)}
      >
        <AlertDialogContent className="stitched rounded-[var(--radius)] border-border bg-paper px-6 py-5">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display font-semibold">
              {confirmacao ? ACAO[confirmacao.destino] : ''}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmacao?.destino === 'CONCLUIDO' ? (
                <>
                  Confirme apenas depois que o PIX de{' '}
                  <strong>{confirmacao.saque.valorFormatado}</strong> para{' '}
                  <strong>{confirmacao.saque.designer.nome}</strong> já tiver sido feito. Concluir
                  lança o débito no extrato e não tem volta.
                </>
              ) : confirmacao?.destino === 'CANCELADO' ? (
                <>
                  O saque de <strong>{confirmacao.saque.valorFormatado}</strong> de{' '}
                  <strong>{confirmacao.saque.designer.nome}</strong> será cancelado e o valor volta
                  a ficar disponível para ele. Cancelamento é definitivo.
                </>
              ) : (
                <>
                  Marca o saque de <strong>{confirmacao?.saque.designer.nome}</strong> como em
                  processamento, sinalizando que o pagamento está sendo feito.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              className={buttonVariants({
                variant: 'sticker-ghost',
                className: 'font-display font-semibold tracking-wide',
              })}
            >
              Voltar
            </AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({
                variant: confirmacao?.destino === 'CANCELADO' ? 'sticker' : 'sticker-mint',
                className: 'font-display font-semibold tracking-wide',
              })}
              onClick={() =>
                confirmacao && void aplicarTransicao(confirmacao.saque, confirmacao.destino)
              }
            >
              Confirmar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  )
}
