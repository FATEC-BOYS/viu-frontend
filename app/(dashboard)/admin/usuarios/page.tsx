'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Eye, Loader2, RefreshCw, Search } from 'lucide-react'
import StickerButton from '@/components/atoms/StickerButton'
import StitchedCard from '@/components/atoms/StitchedCard'
import StitchedInput from '@/components/atoms/StitchedInput'
import PageHeader from '@/components/layout/PageHeader'
import PageShell from '@/components/layout/PageShell'
import EmptyState from '@/components/molecules/EmptyState'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { iniciais } from '@/lib/iniciais'
import { formatDate } from '@/lib/helpers'
import { cn } from '@/lib/utils'
import {
  adminApi,
  contaExcluida,
  resumoDaContaExcluida,
  type StatsUsuarios,
  type UsuarioAdmin,
} from '@/lib/admin'
import { impersonacaoApi } from '@/lib/impersonacao'
import { useAuth } from '@/contexts/AuthContext'
import { useRouter } from 'next/navigation'

const TIPOS: Array<{ valor: string; rotulo: string }> = [
  { valor: 'todos', rotulo: 'Todos' },
  { valor: 'DESIGNER', rotulo: 'Designers' },
  { valor: 'CLIENTE', rotulo: 'Clientes' },
  { valor: 'ADMIN', rotulo: 'Admins' },
]

const ROTULO_TIPO: Record<UsuarioAdmin['tipo'], string> = {
  DESIGNER: 'Designer',
  CLIENTE: 'Cliente',
  ADMIN: 'Admin',
}

/** Tom da pill/avatar por papel: designer rosa, cliente menta, admin lilás. */
const TOM_TIPO: Record<UsuarioAdmin['tipo'], { badge: 'pink' | 'mint' | 'lilac'; avatar: string }> = {
  DESIGNER: { badge: 'pink', avatar: 'bg-pink-soft ring-pink/60' },
  CLIENTE: { badge: 'mint', avatar: 'bg-mint-soft ring-mint/60' },
  ADMIN: { badge: 'lilac', avatar: 'bg-lilac-soft ring-lilac/60' },
}

export default function AdminUsuariosPage() {
  const [usuarios, setUsuarios] = useState<UsuarioAdmin[]>([])
  const [stats, setStats] = useState<StatsUsuarios | null>(null)
  const [total, setTotal] = useState(0)
  const [carregando, setCarregando] = useState(true)
  const [tipo, setTipo] = useState('todos')
  const [entrando, setEntrando] = useState<string | null>(null)
  const { recarregar } = useAuth()
  const router = useRouter()
  const [busca, setBusca] = useState('')

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      // O endpoint de stats é independente; se ele falhar a lista ainda serve.
      const [listaRes, statsRes] = await Promise.allSettled([
        adminApi.listarUsuarios({ tipo }),
        adminApi.statsUsuarios(),
      ])
      if (listaRes.status === 'fulfilled') {
        setUsuarios(listaRes.value.data)
        setTotal(listaRes.value.pagination.total)
      } else {
        toast.error('Não foi possível carregar os usuários.')
      }
      if (statsRes.status === 'fulfilled') setStats(statsRes.value.data)
    } finally {
      setCarregando(false)
    }
  }, [tipo])

  /**
   * Abre a sessão de leitura e vai para o dashboard — que é o que o usuário vê
   * ao entrar, e portanto o ponto de partida certo para investigar um relato.
   *
   * `recarregar()` antes de navegar: o backend já trocou o cookie, e sem
   * refazer `/auth/me` a faixa de aviso só apareceria no próximo carregamento
   * completo — meia dúzia de telas navegadas sem nada dizendo em que conta a
   * pessoa está.
   */
  async function entrarNaConta(u: UsuarioAdmin) {
    setEntrando(u.id)
    try {
      await impersonacaoApi.entrar(u.id)
      await recarregar()
      toast.success(`Vendo o VIU como ${u.nome}. Somente leitura.`)
      router.push('/dashboard')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível abrir a visualização.')
    } finally {
      setEntrando(null)
    }
  }

  useEffect(() => {
    void carregar()
  }, [carregar])

  // Busca local: o endpoint não aceita termo, e a lista cabe numa página.
  const termo = busca.trim().toLowerCase()
  const filtrados = termo
    ? usuarios.filter(
        (u) => u.nome.toLowerCase().includes(termo) || u.email.toLowerCase().includes(termo),
      )
    : usuarios

  return (
    <PageShell>
      <PageHeader
        title="Usuários"
        description="Consulte as contas cadastradas, seus perfis e a situação de acesso."
        actions={
          <StickerButton tone="ghost" size="sm" onClick={() => void carregar()} disabled={carregando}>
            <RefreshCw className={carregando ? 'animate-spin' : ''} />
            Atualizar
          </StickerButton>
        }
      />

      {stats && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            { rotulo: 'Total', valor: stats.total, nota: `${stats.percentualAtivos}% ativos`, tom: 'bg-pink-soft' },
            { rotulo: 'Designers', valor: stats.porTipo.designers, nota: 'contas de designer', tom: 'bg-mint-soft' },
            { rotulo: 'Clientes', valor: stats.porTipo.clientes, nota: 'contas de cliente', tom: 'bg-butter-soft' },
            { rotulo: 'Inativos', valor: stats.inativos, nota: 'contas desativadas', tom: 'bg-lilac-soft' },
          ].map((card) => (
            <div
              key={card.rotulo}
              className={cn(
                'stitched h-full rounded-[var(--radius)] border border-border px-6 py-5 shadow-sticker-sm',
                card.tom,
              )}
            >
              <p className="font-display text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {card.rotulo}
              </p>
              <p className="font-display text-3xl font-semibold tabular-nums text-ink">{card.valor}</p>
              <p className="text-[11px] font-semibold text-muted-foreground">{card.nota}</p>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 sm:max-w-xs">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-lilac-deep" />
          <StitchedInput
            className="rounded-full pl-10"
            placeholder="Buscar por nome ou e-mail…"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>
        {/*
          Chips na mesma linguagem do ChipDeFiltro (tracejado quando livre,
          lilás cheio quando aplicado), mas em linha: são quatro opções de
          uma dimensão só, e esconder atrás de popover custaria um clique
          sem ganhar espaço no admin.
        */}
        {TIPOS.map((t) => (
          <button
            key={t.valor}
            type="button"
            aria-pressed={tipo === t.valor}
            className={cn(
              'inline-flex h-8 items-center rounded-full border-2 px-3.5 font-display text-sm font-semibold tracking-wide transition-transform hover:-rotate-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              tipo === t.valor
                ? 'border-transparent bg-lilac text-[#46307a] shadow-sticker-sm dark:text-[#e6dbff]'
                : 'border-dashed border-stitch bg-paper text-ink hover:bg-lilac-soft',
            )}
            onClick={() => setTipo(t.valor)}
          >
            {t.rotulo}
          </button>
        ))}
      </div>

      {carregando ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-lilac-deep" />
        </div>
      ) : filtrados.length === 0 ? (
        <EmptyState
          title="Nenhum usuário encontrado"
          description={termo ? 'Tente outro termo de busca.' : 'Nenhuma conta com esse filtro.'}
        />
      ) : (
        <>
          <StitchedCard className="gap-0 overflow-hidden px-0 py-0">
            <div className="flex items-center justify-between gap-3 border-b-2 border-dashed border-stitch bg-lilac-soft/70 px-6 py-3">
              <p className="font-display text-xs font-semibold uppercase tracking-wide text-ink">Contas</p>
              <Badge variant="neutral">{filtrados.length}</Badge>
            </div>
            <div className="divide-y divide-dashed divide-stitch">
              {filtrados.map((u) => (
                <div
                  key={u.id}
                  className="flex items-center gap-3 px-6 py-3 transition-colors hover:bg-pink-soft/50"
                >
                  <Avatar className={cn('size-9 shrink-0 ring-2', TOM_TIPO[u.tipo].avatar)}>
                    <AvatarFallback
                      className={cn('font-display text-xs font-semibold text-ink', TOM_TIPO[u.tipo].avatar)}
                    >
                      {iniciais(u.nome)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {/*
                        Conta excluída não mostra o nome anonimizado como se fosse
                        nome: "Usuário Removido" e `deleted+cxxx@removed.viu.app`
                        são marcadores, não dados. Exibi-los na coluna do nome é o
                        mesmo defeito de mostrar um CUID onde deveria estar uma
                        pessoa.
                      */}
                      <p className="truncate font-display font-semibold">
                        {contaExcluida(u) ? 'Conta excluída' : u.nome}
                      </p>
                      <Badge variant={TOM_TIPO[u.tipo].badge}>{ROTULO_TIPO[u.tipo]}</Badge>
                      {contaExcluida(u) ? (
                        <Badge variant="neutral">
                          Excluída em {formatDate(u.excluidoEm!)}
                        </Badge>
                      ) : (
                        !u.ativo && <Badge variant="butter">Inativo</Badge>
                      )}
                    </div>
                    {contaExcluida(u) ? (
                      /* O que sobreviveu, e por quê — é a informação que o painel
                         precisa ter depois que a PII sai. */
                      <p className="truncate text-xs text-muted-foreground">
                        {resumoDaContaExcluida(u)}
                        {u.criadoEm ? ` Entrou em ${formatDate(u.criadoEm)}.` : ''}
                      </p>
                    ) : (
                      <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                    )}
                  </div>

                  {/*
                    Entrar na conta, somente leitura.

                    Só aparece para quem é possível: outro ADMIN não é
                    impersonável (seria escalada de privilégio) e conta inativa
                    não tem o que mostrar. Desenhar o botão e deixar o servidor
                    recusar seria mais um botão que só sabe dar erro — defeito que
                    este produto já teve em fatura, disputa e arte.
                  */}
                  {u.tipo !== 'ADMIN' && u.ativo && !contaExcluida(u) && (
                    <StickerButton
                      tone="lilac"
                      size="sm"
                      className="shrink-0"
                      onClick={() => void entrarNaConta(u)}
                      disabled={entrando !== null}
                      aria-label={`Ver o VIU como ${u.nome} (somente leitura)`}
                    >
                      {entrando === u.id ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        <Eye />
                      )}
                      <span className="hidden sm:inline">Ver como</span>
                    </StickerButton>
                  )}
                </div>
              ))}
            </div>
          </StitchedCard>
          {filtrados.length < total && (
            <p className="text-center text-xs font-semibold text-muted-foreground">
              Mostrando {filtrados.length} de {total}. Refine o filtro para ver o resto.
            </p>
          )}
        </>
      )}
    </PageShell>
  )
}
