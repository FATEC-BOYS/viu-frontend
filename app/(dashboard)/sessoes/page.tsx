'use client'

import PageHeader from "@/components/layout/PageHeader";
import PageShell from "@/components/layout/PageShell";
import EmptyState from "@/components/molecules/EmptyState";
import StickerButton from '@/components/atoms/StickerButton'
import StitchedCard from '@/components/atoms/StitchedCard'
import { useState, useEffect, useCallback } from 'react'
import { api } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import { Badge } from '@/components/ui/badge'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Monitor, Loader2, ShieldAlert, LogOut } from 'lucide-react'

interface Sessao {
  id: string
  ativo: boolean
  expiresAt: string
  criadoEm: string
  isCurrent: boolean
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  })
}

function isExpired(iso: string) {
  return new Date(iso) < new Date()
}

export default function SessoesPage() {
  const { signOut } = useAuth()
  const [sessoes, setSessoes] = useState<Sessao[]>([])
  const [loading, setLoading] = useState(true)
  const [revoking, setRevoking] = useState<string | null>(null)
  const [revokingAll, setRevokingAll] = useState(false)
  const [confirmRevokeAll, setConfirmRevokeAll] = useState(false)

  const fetchSessoes = useCallback(async () => {
    try {
      const res = await api.get<{ data: Sessao[]; success: boolean }>('/sessoes')
      setSessoes(res.data)
    } catch {
      setSessoes([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchSessoes() }, [fetchSessoes])

  const handleRevoke = async (id: string) => {
    setRevoking(id)
    try {
      await api.delete(`/sessoes/${id}`)
      setSessoes((prev) => prev.map((s) => s.id === id ? { ...s, ativo: false } : s))
    } catch {
      // ignore — UI stays consistent
    } finally {
      setRevoking(null)
    }
  }

  const handleRevokeAll = async () => {
    setRevokingAll(true)
    setConfirmRevokeAll(false)
    try {
      await api.post('/sessoes/revoke-others', {})
      setSessoes((prev) => prev.map((s) => s.isCurrent ? s : { ...s, ativo: false }))
    } catch {
      // ignore
    } finally {
      setRevokingAll(false)
    }
  }

  const ativas = sessoes.filter((s) => s.ativo && !isExpired(s.expiresAt))
  const inativas = sessoes.filter((s) => !s.ativo || isExpired(s.expiresAt))
  const outrasAtivas = ativas.filter((s) => !s.isCurrent)

  return (
    <PageShell>
      <PageHeader
        title="Sessões ativas"
        description="Confira onde sua conta está conectada e encerre os acessos que não reconhecer."
        actions={
          outrasAtivas.length > 0 && (
          <StickerButton
            tone="ghost"
            size="sm"
            onClick={() => setConfirmRevokeAll(true)}
            disabled={revokingAll}
            className="bg-pink-soft text-destructive shadow-sticker-sm hover:bg-pink hover:text-destructive"
          >
            {revokingAll
              ? <Loader2 className="h-4 w-4 animate-spin" />
              : <ShieldAlert className="h-4 w-4" />}
            Revogar outras sessões
          </StickerButton>
          )
        }
      />

      {loading ? (
        <div className="space-y-3" aria-busy="true">
          {[1, 2].map((i) => (
            <div key={i} className="flex items-center gap-4 rounded-[var(--radius)] border border-border bg-lilac-soft/40 px-6 py-5">
              <div className="size-12 shrink-0 animate-pulse rounded-2xl bg-lilac-soft" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="h-4 w-40 max-w-full animate-pulse rounded-full bg-lilac-soft" />
                <div className="h-3 w-64 max-w-full animate-pulse rounded-full bg-lilac-soft/70" />
              </div>
              <Loader2 className="h-5 w-5 shrink-0 animate-spin text-muted-foreground" />
            </div>
          ))}
        </div>
      ) : sessoes.length === 0 ? (
        <EmptyState
          title="Nenhuma sessão encontrada"
          description="Quando você entrar na conta em algum aparelho, a sessão aparece aqui para você conferir e encerrar."
        />
      ) : (
        <div className="space-y-8">
          {/* Sessões ativas */}
          {ativas.length > 0 && (
            <section className="space-y-3">
              <div className="space-y-0.5 px-1">
                <h2 className="font-display text-lg font-semibold">Ativas</h2>
                <p className="text-sm font-semibold text-muted-foreground">Sessões com acesso atual à sua conta.</p>
              </div>
              {ativas.map((s, i) => (
                <StitchedCard
                  key={s.id}
                  washi={i === 0}
                  className={`flex-row flex-wrap items-center justify-between gap-4 px-6 py-5 ${s.isCurrent ? 'bg-mint-soft/40' : ''}`}
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div
                      aria-hidden
                      className={`grid size-12 shrink-0 -rotate-3 place-items-center rounded-2xl shadow-sticker-sm ${
                        s.isCurrent
                          ? 'bg-mint text-[#166b4d] dark:text-[#c9f5e3]'
                          : 'bg-lilac-soft text-lilac-deep'
                      }`}
                    >
                      <Monitor className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-base font-semibold">
                          {s.isCurrent ? 'Este dispositivo' : 'Dispositivo'}
                        </span>
                        {s.isCurrent && (
                          <Badge variant="mint">esta sessão</Badge>
                        )}
                      </div>
                      <p className="text-xs font-semibold text-muted-foreground">
                        Login em {formatDate(s.criadoEm)} · Expira em {formatDate(s.expiresAt)}
                      </p>
                    </div>
                  </div>
                  {s.isCurrent ? (
                    <StickerButton
                      tone="ghost"
                      size="sm"
                      onClick={signOut}
                      className="shrink-0"
                    >
                      <LogOut className="h-4 w-4" />
                      Sair
                    </StickerButton>
                  ) : (
                    <StickerButton
                      tone="ghost"
                      size="sm"
                      className="shrink-0 bg-pink-soft text-destructive shadow-sticker-sm hover:bg-pink hover:text-destructive"
                      onClick={() => handleRevoke(s.id)}
                      disabled={revoking === s.id}
                    >
                      {revoking === s.id
                        ? <Loader2 className="h-4 w-4 animate-spin" />
                        : 'Revogar'}
                    </StickerButton>
                  )}
                </StitchedCard>
              ))}
            </section>
          )}

          {/* Sessões inativas */}
          {inativas.length > 0 && (
            <section className="space-y-3">
              <h2 className="px-1 font-display text-lg font-semibold text-muted-foreground">
                Encerradas ou expiradas
              </h2>
              {inativas.map((s) => (
                <StitchedCard
                  key={s.id}
                  className="flex-row flex-wrap items-center gap-4 px-6 py-5 opacity-80"
                >
                  <div aria-hidden className="grid size-12 shrink-0 -rotate-3 place-items-center rounded-2xl bg-butter-soft text-[#7a5510] shadow-sticker-sm dark:text-[#ffe9b0]">
                    <Monitor className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-display text-base font-semibold text-muted-foreground">Dispositivo</p>
                    <p className="text-xs font-semibold text-muted-foreground">
                      Login em {formatDate(s.criadoEm)} ·{' '}
                      {isExpired(s.expiresAt) ? 'Expirada' : 'Revogada'}
                    </p>
                  </div>
                  <Badge
                    variant={isExpired(s.expiresAt) ? 'butter' : 'pink'}
                    className="ml-auto"
                  >
                    {isExpired(s.expiresAt) ? 'Expirada' : 'Revogada'}
                  </Badge>
                </StitchedCard>
              ))}
            </section>
          )}
        </div>
      )}

      <AlertDialog open={confirmRevokeAll} onOpenChange={setConfirmRevokeAll}>
        <AlertDialogContent className="stitched rounded-[var(--radius)]">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Revogar outras sessões?</AlertDialogTitle>
            <AlertDialogDescription>
              Todos os outros dispositivos serão desconectados imediatamente.
              Sua sessão atual permanece ativa.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-3">
            <AlertDialogCancel className="border-transparent bg-card font-display font-semibold shadow-[0_0_0_3px_var(--lilac-soft),0_6px_16px_rgb(155_126_217/16%)] hover:bg-card">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRevokeAll}
              className="bg-pink-soft font-display font-semibold text-destructive shadow-sticker-sm hover:bg-pink hover:text-destructive"
            >
              Revogar todas
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  )
}
