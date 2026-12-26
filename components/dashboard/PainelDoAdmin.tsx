'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle, ArrowDownToLine, ArrowRight, LifeBuoy, Loader2, RefreshCw, ScaleIcon, Users,
} from 'lucide-react'
import Mascot from '@/components/atoms/Mascot'
import StickerButton from '@/components/atoms/StickerButton'
import StitchedCard from '@/components/atoms/StitchedCard'
import PageHeader from '@/components/layout/PageHeader'
import PageShell from '@/components/layout/PageShell'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { iniciais } from '@/lib/iniciais'
import { adminApi, type ResumoAdmin } from '@/lib/admin'
import { cn } from '@/lib/utils'

/**
 * Home do admin: dá para responder em dez segundos "tem gente nova? tem fila?
 * o funil anda?".
 *
 * Virou componente porque é servido em dois lugares: `/admin`, onde sempre
 * esteve, e o `/dashboard` de quem é ADMIN. Lá o painel do designer era
 * entregue a ele por falta de ramificação — e, como o escopo de admin não
 * restringe nada no backend, a tela mostrava a plataforma inteira com as
 * palavras erradas: "3 feedbacks esperando você" sobre comentários que
 * esperavam outra pessoa, "seus projetos" sobre projetos alheios, e uma
 * trilha de primeiros passos já concluída pelo trabalho dos outros.
 *
 * O admin coordena a plataforma; a visão dele é macro. É esta.
 *
 * A barreira de papel de `/admin` continua no `admin/layout.tsx`, e quem
 * protege de verdade segue sendo o `requireRole('ADMIN')` do backend.
 */

const FORMATO_DATA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
})

function quando(iso: string) {
  return FORMATO_DATA.format(new Date(iso))
}

/**
 * `null` vira "—", e não 0.
 *
 * A diferença importa: 0 é uma medição ("nada aconteceu"), "—" é a ausência
 * de medição. Mostrar zero para o que não sabemos medir seria mentir com
 * aparência de dado.
 */
function numero(valor: number | null) {
  return valor === null ? '—' : valor.toLocaleString('pt-BR')
}

/**
 * Tons pastel dos adesivos de métrica. Fundo `-soft` com texto `ink` é o par
 * que continua legível no escuro da Abigail (os tokens trocam sozinhos).
 */
const TONS = ['bg-pink-soft', 'bg-mint-soft', 'bg-butter-soft', 'bg-lilac-soft'] as const

function Metrica({ rotulo, valor, nota, tom = 0 }: {
  rotulo: string; valor: number | null; nota?: string; tom?: number
}) {
  return (
    <div className={cn('h-full space-y-0.5 rounded-[18px] px-5 py-4 shadow-sticker-sm', TONS[tom % TONS.length])}>
      <p className="font-display text-2xl font-semibold tabular-nums text-ink">{numero(valor)}</p>
      <p className="text-xs font-semibold text-ink">{rotulo}</p>
      {nota && <p className="text-[11px] leading-snug text-muted-foreground">{nota}</p>}
    </div>
  )
}

/** Número clicável: o admin vê "2 saques" e vai direto para a fila deles. */
function Atalho({ rotulo, valor, href, icone: Icone, tom = 0 }: {
  rotulo: string; valor: number; href: string; icone: typeof Users; tom?: number
}) {
  return (
    <Link
      href={href}
      className={cn(
        'flex items-center justify-between gap-3 rounded-[18px] px-5 py-4 shadow-sticker-sm transition-transform hover:-translate-y-0.5 hover:-rotate-1',
        TONS[tom % TONS.length],
      )}
    >
      <div className="flex items-center gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-paper text-ink shadow-sticker-sm">
          <Icone className="h-4 w-4" />
        </span>
        <span className="text-sm font-semibold text-ink">{rotulo}</span>
      </div>
      <span className="font-display text-lg font-semibold tabular-nums text-ink">
        {valor.toLocaleString('pt-BR')}
      </span>
    </Link>
  )
}

/** Título de card costurado: Fredoka, sem competir com o PageHeader. */
function TituloCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <CardTitle className={cn('flex items-center gap-2 font-display text-base font-semibold', className)}>
      {children}
    </CardTitle>
  )
}

export default function PainelDoAdmin() {
  const [resumo, setResumo] = useState<ResumoAdmin | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro(null)
    try {
      const res = await adminApi.resumo()
      setResumo(res.data)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível carregar o resumo.')
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  if (carregando && !resumo) {
    return (
      <PageShell>
        <Skeleton className="h-10 w-64 rounded-full" />
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-44 rounded-[var(--radius)]" />
          <Skeleton className="h-44 rounded-[var(--radius)]" />
          <Skeleton className="h-44 rounded-[var(--radius)]" />
        </div>
        <Skeleton className="h-64 rounded-[var(--radius)]" />
      </PageShell>
    )
  }

  if (erro) {
    return (
      <PageShell>
        <StitchedCard washi className="gap-0 px-6 py-10 text-center">
          <span className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-butter-soft text-ink shadow-sticker-sm">
            <AlertTriangle className="h-6 w-6" />
          </span>
          <p className="text-sm font-semibold">{erro}</p>
          <div>
            <StickerButton tone="mint" size="sm" className="mt-4" onClick={() => void carregar()}>
              Tentar de novo
            </StickerButton>
          </div>
        </StitchedCard>
      </PageShell>
    )
  }

  if (!resumo) return null

  const { hoje, funil, precisaDeVoce, fila, usuariosRecentes, periodo } = resumo
  const naFila = precisaDeVoce.saquesPendentes + precisaDeVoce.disputasAbertas

  return (
    <PageShell>
      <PageHeader
        title="Gestão da plataforma"
        description={`Contas, adoção e operação do VIU · atualizado em ${quando(periodo.geradoEm)} · ${periodo.fuso.replace('_', ' ')}`}
        actions={
          <>
            {/* Boas-vindas discreta: a mascote do tema (Winkie no claro,
                Abigail no escuro) acena ao lado da ação, sem virar banner. */}
            <Mascot pose="oi" size={52} decorative className="hidden shrink-0 md:block" />
            <StickerButton tone="ghost" size="sm" onClick={() => void carregar()} disabled={carregando}>
              {carregando ? <Loader2 className="animate-spin" /> : <RefreshCw />}
              Atualizar
            </StickerButton>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { titulo: 'Usuários e acesso', texto: 'Contas, permissões e suporte', href: '/admin/usuarios' },
          { titulo: 'Financeiro da plataforma', texto: 'Receitas e movimentações', href: '/admin/financeiro' },
          { titulo: 'Planos e preços', texto: 'Gerenciar a oferta do VIU', href: '/admin/planos' },
          { titulo: 'Status do sistema', texto: 'Consultar os serviços', href: '/status' },
        ].map((item, i) => (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              'stitched group h-full rounded-[var(--radius)] border border-border px-6 py-5 shadow-sticker-sm transition-transform hover:-translate-y-0.5',
              TONS[i % TONS.length],
            )}
          >
            <p className="flex items-center justify-between gap-2 font-display text-sm font-semibold text-ink">
              {item.titulo}
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-paper text-ink shadow-sticker-sm transition-transform group-hover:rotate-6">
                <ArrowRight className="h-4 w-4" />
              </span>
            </p>
            <p className="mt-1 text-xs font-semibold text-muted-foreground">{item.texto}</p>
          </Link>
        ))}
      </div>

      {resumo.plataforma && <>
        <StitchedCard className="gap-3 px-0 py-5">
          <CardHeader className="pb-1"><TituloCard>Base da plataforma</TituloCard></CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            <Metrica tom={0} rotulo="contas ativas" valor={resumo.plataforma.contasAtivas} nota="contas habilitadas" />
            <Metrica tom={1} rotulo="designers" valor={resumo.plataforma.designers} />
            <Metrica tom={2} rotulo="clientes" valor={resumo.plataforma.clientes} />
            <Metrica tom={3} rotulo="projetos na plataforma" valor={resumo.plataforma.projetos} />
            <Metrica tom={0} rotulo="artes na plataforma" valor={resumo.plataforma.artes} />
            <Metrica tom={1} rotulo="designers sem projeto" valor={resumo.plataforma.designersSemProjeto} />
          </CardContent>
        </StitchedCard>
        <StitchedCard washi className="gap-3 px-0 py-5">
          <CardHeader className="pb-1"><TituloCard>Pontos de atenção</TituloCard></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            <Link href="/admin/usuarios" className="block h-full transition-transform hover:-translate-y-0.5">
              <Metrica tom={2} rotulo="contas com e-mail pendente" valor={resumo.plataforma.emailsPendentes} nota="Consultar cadastros e acesso" />
            </Link>
            <Metrica tom={0} rotulo="aprovações pendentes há +48h" valor={resumo.plataforma.aprovacoesAtrasadas} nota="Decisões dos clientes; acompanhar sem decidir por eles" />
            <Metrica tom={3} rotulo="links abertos sem resposta há +48h" valor={precisaDeVoce.linksTravados} nota="Indicador de acompanhamento da plataforma" />
          </CardContent>
        </StitchedCard>
      </>}

      <div className="grid gap-4 md:grid-cols-3">
        <StitchedCard className="h-full gap-3 px-0 py-5">
          <CardHeader className="pb-1">
            <TituloCard>Hoje</TituloCard>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3">
            <Metrica tom={0} rotulo="contas novas" valor={hoje.contasNovas} />
            <Metrica tom={1} rotulo="projetos criados" valor={hoje.projetosCriados} />
            <Metrica tom={2} rotulo="artes enviadas" valor={hoje.artesEnviadas} />
            <Metrica tom={3} rotulo="links gerados" valor={hoje.linksGerados} />
            <Metrica tom={1} rotulo="feedbacks" valor={hoje.feedbacksCriados} />
            <Metrica tom={0} rotulo="aprovações pedidas" valor={hoje.aprovacoesSolicitadas} />
            <div className="col-span-2">
              <Metrica
                tom={3}
                rotulo="aprovações decididas"
                valor={hoje.aprovacoesDecididas}
                nota="decisões antes do carimbo existir não entram na conta"
              />
            </div>
          </CardContent>
        </StitchedCard>

        <StitchedCard className="h-full gap-3 px-0 py-5">
          <CardHeader className="pb-1">
            <TituloCard>
              Funil “viu?” · {funil.janelaDias} dias
            </TituloCard>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3">
            <Metrica tom={3} rotulo="links criados" valor={funil.criados} />
            <Metrica tom={2} rotulo="abertos" valor={funil.abertos} />
            <Metrica tom={1} rotulo="com feedback" valor={funil.comFeedback} />
            <Metrica tom={0} rotulo="com decisão" valor={funil.comDecisao} />
            <p className="col-span-2 px-1 text-[11px] leading-relaxed text-muted-foreground">
              Contado por link aberto. “Com feedback” e “com decisão” se sobrepõem: dá para
              aprovar sem comentar.
            </p>
          </CardContent>
        </StitchedCard>

        <StitchedCard className="h-full gap-3 px-0 py-5">
          <CardHeader className="pb-1">
            <TituloCard>Moderação administrativa</TituloCard>
          </CardHeader>
          <CardContent className="space-y-3">
            <Atalho
              tom={1}
              rotulo="Saques a moderar"
              valor={precisaDeVoce.saquesPendentes}
              href="/admin/saques"
              icone={ArrowDownToLine}
            />
            {/* Apontava para /disputas, que lista e não resolve: o atalho
                dizia "precisa de você" e levava a uma tela sem ação nenhuma. */}
            <Atalho
              tom={3}
              rotulo="Disputas abertas"
              valor={precisaDeVoce.disputasAbertas}
              href="/admin/disputas"
              icone={ScaleIcon}
            />
            {/* Ausente enquanto o backend não conhece chamados: sem medição, sem
                atalho — um 0 aqui diria que ninguém está esperando. */}
            {precisaDeVoce.chamadosAbertos !== undefined && (
              <Atalho
                tom={0}
                rotulo="Pedidos de ajuda"
                valor={precisaDeVoce.chamadosAbertos}
                href="/admin/suporte"
                icone={LifeBuoy}
              />
            )}
          </CardContent>
        </StitchedCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <StitchedCard className="h-full gap-3 px-0 py-5">
          <CardHeader className="pb-1">
            <TituloCard>
              Fila de moderação
              {naFila > 0 && <Badge variant="pink">{naFila}</Badge>}
            </TituloCard>
          </CardHeader>
          <CardContent>
            {fila.length === 0 ? (
              <div className="grid place-items-center py-4 text-center">
                <Mascot pose="dormindo" size={84} decorative />
                <p className="mt-1 text-sm font-semibold text-muted-foreground">Nada na fila.</p>
              </div>
            ) : (
              <ul className="divide-y divide-dashed divide-stitch">
                {fila.map((item) => (
                  <li key={`${item.tipo}-${item.id}`}>
                    <Link
                      href={item.href}
                      className="-mx-2 flex items-center justify-between gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-pink-soft/60"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{item.titulo}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.tipo === 'SAQUE' ? 'Saque' : 'Disputa'} · {quando(item.criadoEm)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Badge variant={item.tipo === 'SAQUE' ? 'mint' : 'lilac'}>{item.status}</Badge>
                        <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </StitchedCard>

        <StitchedCard className="h-full gap-3 px-0 py-5">
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-1">
            <TituloCard>Cadastros recentes</TituloCard>
            <StickerButton asChild tone="ghost" size="sm">
              <Link href="/admin/usuarios">
                <Users />
                Ver todos
              </Link>
            </StickerButton>
          </CardHeader>
          <CardContent>
            {usuariosRecentes.length === 0 ? (
              <div className="grid place-items-center py-4 text-center">
                <Mascot pose="dormindo" size={84} decorative />
                <p className="mt-1 text-sm font-semibold text-muted-foreground">Nenhum cadastro ainda.</p>
              </div>
            ) : (
              <ul className="divide-y divide-dashed divide-stitch">
                {usuariosRecentes.map((u) => (
                  <li
                    key={u.id}
                    className="-mx-2 flex items-center justify-between gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-pink-soft/60"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar className="size-9 shrink-0 ring-2 ring-pink/50">
                        <AvatarFallback
                          className={cn(
                            'font-display text-xs font-semibold text-ink',
                            u.tipo === 'ADMIN' ? 'bg-lilac-soft' : u.tipo === 'CLIENTE' ? 'bg-mint-soft' : 'bg-pink-soft',
                          )}
                        >
                          {iniciais(u.nome)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{u.nome}</p>
                        <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {/* Quem não confirmou é o candidato natural a não voltar:
                          mostrar isso aqui é metade do trabalho de retenção. */}
                      {!u.emailVerificado && (
                        <Badge variant="butter">e-mail pendente</Badge>
                      )}
                      <Badge variant={u.tipo === 'ADMIN' ? 'lilac' : u.tipo === 'CLIENTE' ? 'mint' : 'pink'}>
                        {u.tipo}
                      </Badge>
                      <span className="text-xs text-muted-foreground">{quando(u.criadoEm)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </StitchedCard>
      </div>
    </PageShell>
  )
}
