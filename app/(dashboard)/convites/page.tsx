'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, FolderOpen, Loader2, Users2, X } from 'lucide-react'
import { toast } from 'sonner'

import PageHeader from '@/components/layout/PageHeader'
import PageShell from '@/components/layout/PageShell'
import EmptyState from '@/components/molecules/EmptyState'
import StitchedCard from '@/components/atoms/StitchedCard'
import StickerButton from '@/components/atoms/StickerButton'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { useAuth } from '@/contexts/AuthContext'
import {
  convitesApi,
  convitesEquipeApi,
  formatExpiracao,
  type ConviteEquipe,
  type ConviteProjeto,
} from '@/lib/convites'
import { formatPapel } from '@/lib/equipes'

type Respondendo = { id: string; acao: 'aceitar' | 'recusar' } | null

export default function ConvitesPage() {
  const router = useRouter()
  const { user, loading: authLoading } = useAuth()

  const [projetos, setProjetos] = useState<ConviteProjeto[]>([])
  const [equipes, setEquipes] = useState<ConviteEquipe[]>([])
  const [carregando, setCarregando] = useState(true)
  const [respondendo, setRespondendo] = useState<Respondendo>(null)
  /** Quais listagens não vieram — vazio quando as duas chegaram. */
  const [naoCarregou, setNaoCarregou] = useState<string[]>([])
  const [recusando, setRecusando] = useState<
    { tipo: 'projeto'; convite: ConviteProjeto } | { tipo: 'equipe'; convite: ConviteEquipe } | null
  >(null)

  useEffect(() => {
    if (!authLoading && !user) router.replace('/login?next=/convites')
  }, [authLoading, user, router])

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      // Uma listagem não pode derrubar a outra: convite de equipe e de projeto
      // são independentes, e o usuário pode ter só um dos dois.
      const [resProjetos, resEquipes] = await Promise.allSettled([
        convitesApi.listarPendentes(),
        convitesEquipeApi.listarPendentes(),
      ])
      if (resProjetos.status === 'fulfilled') setProjetos(resProjetos.value)
      if (resEquipes.status === 'fulfilled') setEquipes(resEquipes.value)

      /*
       * Falha parcial precisa aparecer.
       *
       * O aviso só saía quando as DUAS listagens falhavam. Se só a de equipes
       * caísse, a tela mostrava os convites de projeto e ficava calada sobre o
       * resto — e quem estava esperando um convite de equipe concluía que ele
       * não chegou. Uma lista que faltou não se distingue de uma lista vazia
       * se ninguém disser qual é o caso.
       */
      const falharam = [
        resProjetos.status === 'rejected' ? 'de projeto' : null,
        resEquipes.status === 'rejected' ? 'de equipe' : null,
      ].filter(Boolean) as string[]
      setNaoCarregou(falharam)
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    if (user) carregar()
  }, [user, carregar])

  async function responderProjeto(convite: ConviteProjeto, acao: 'aceitar' | 'recusar') {
    setRespondendo({ id: convite.id, acao })
    try {
      if (acao === 'aceitar') {
        await convitesApi.aceitarPorId(convite.id)
        toast.success(`Você entrou no projeto "${convite.projeto.nome}"`)
      } else {
        await convitesApi.recusarPorId(convite.id)
        // Diz o efeito, porque ele não é óbvio pelo nome do botão.
        toast.success(`Convite recusado. O projeto "${convite.projeto.nome}" foi cancelado.`)
      }
      setProjetos((atual) => atual.filter((c) => c.id !== convite.id))
    } catch (e: unknown) {
      toast.error((e as Error)?.message ?? 'Não foi possível responder ao convite')
    } finally {
      setRespondendo(null)
    }
  }

  async function responderEquipe(convite: ConviteEquipe, acao: 'aceitar' | 'recusar') {
    setRespondendo({ id: convite.id, acao })
    try {
      if (acao === 'aceitar') {
        await convitesEquipeApi.aceitarPorId(convite.id)
        toast.success(`Você entrou na equipe "${convite.equipe.nome}"`)
      } else {
        await convitesEquipeApi.recusarPorId(convite.id)
        toast.success('Convite recusado')
      }
      setEquipes((atual) => atual.filter((c) => c.id !== convite.id))
    } catch (e: unknown) {
      toast.error((e as Error)?.message ?? 'Não foi possível responder ao convite')
    } finally {
      setRespondendo(null)
    }
  }

  const vazio = projetos.length === 0 && equipes.length === 0

  return (
    <PageShell>
      <PageHeader
        title="Convites"
        description="Confira quem convidou você para um projeto ou equipe e escolha se quer participar."
      />

      {/*
        * Dito acima das listas, e não num toast que some: a ausência de uma
        * listagem é uma informação que continua valendo enquanto a pessoa
        * olha a tela.
        */}
      {naoCarregou.length > 0 && !carregando && (
        <StitchedCard className="flex-row flex-wrap items-center gap-3 bg-butter-soft/70 px-5 py-4">
          <p className="min-w-0 flex-1 text-sm font-semibold">
            Não foi possível carregar seus convites {naoCarregou.join(' e ')}. O que está abaixo
            pode estar incompleto.
          </p>
          <StickerButton tone="ghost" size="sm" onClick={carregar}>
            Tentar de novo
          </StickerButton>
        </StitchedCard>
      )}

      {carregando || authLoading ? (
        <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-lilac-deep" aria-hidden />
          Carregando convites…
        </div>
      ) : vazio ? (
        <EmptyState
          title="Nenhum convite pendente"
          description="Quando alguém convidar você para um projeto ou equipe, o convite aparece aqui — e também chega por e-mail."
        />
      ) : (
        <div className="space-y-8">
          {projetos.length > 0 && (
            <section className="space-y-4">
              <h2 className="flex items-center gap-2.5">
                <span
                  aria-hidden
                  className="grid size-9 shrink-0 place-items-center rounded-full bg-lilac-soft text-lilac-deep shadow-sticker-sm"
                >
                  <FolderOpen className="h-4 w-4" />
                </span>
                <span className="font-display text-xl font-semibold leading-tight">Projetos</span>
                <Badge variant="lilac" className="tabular-nums">
                  {projetos.length}
                </Badge>
              </h2>
              <ul className="grid gap-4 pt-1">
                {projetos.map((convite, indice) => (
                  <li key={convite.id}>
                    <StitchedCard
                      washi={indice === 0}
                      className="flex-row flex-wrap items-center gap-4 px-6 py-5"
                    >
                      <span
                        aria-hidden
                        className="grid size-12 shrink-0 place-items-center rounded-full bg-lilac-soft text-lilac-deep shadow-sticker-sm"
                      >
                        <FolderOpen className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1 basis-56 space-y-1.5">
                        <p className="flex flex-wrap items-center gap-2">
                          <span className="min-w-0 truncate font-display text-lg font-semibold leading-tight">
                            {convite.projeto.nome}
                          </span>
                          <Badge variant="lilac">Projeto</Badge>
                        </p>
                        <p className="text-sm font-semibold text-muted-foreground">
                          {convite.convidadoPor?.nome
                            ? `Convite de ${convite.convidadoPor.nome}`
                            : 'Convite de projeto'}
                        </p>
                        {formatExpiracao(convite.expiraEm) && (
                          <p>
                            <Badge variant="butter">{formatExpiracao(convite.expiraEm)}</Badge>
                          </p>
                        )}
                        {convite.projeto.descricao && (
                          <p className="line-clamp-2 text-sm text-muted-foreground">
                            {convite.projeto.descricao}
                          </p>
                        )}
                      </div>
                      <AcoesConvite
                        ocupado={respondendo?.id === convite.id ? respondendo.acao : null}
                        onAceitar={() => responderProjeto(convite, 'aceitar')}
                        onRecusar={() => setRecusando({ tipo: 'projeto', convite })}
                      />
                    </StitchedCard>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {equipes.length > 0 && (
            <section className="space-y-4">
              <h2 className="flex items-center gap-2.5">
                <span
                  aria-hidden
                  className="grid size-9 shrink-0 place-items-center rounded-full bg-pink-soft text-pink-deep shadow-sticker-sm"
                >
                  <Users2 className="h-4 w-4" />
                </span>
                <span className="font-display text-xl font-semibold leading-tight">Equipes</span>
                <Badge variant="pink" className="tabular-nums">
                  {equipes.length}
                </Badge>
              </h2>
              <ul className="grid gap-4 pt-1">
                {equipes.map((convite, indice) => (
                  <li key={convite.id}>
                    <StitchedCard
                      washi={projetos.length === 0 && indice === 0}
                      className="flex-row flex-wrap items-center gap-4 px-6 py-5"
                    >
                      <span
                        aria-hidden
                        className="grid size-12 shrink-0 place-items-center rounded-full bg-pink-soft text-pink-deep shadow-sticker-sm"
                      >
                        <Users2 className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1 basis-56 space-y-1.5">
                        <p className="flex flex-wrap items-center gap-2">
                          <span className="min-w-0 truncate font-display text-lg font-semibold leading-tight">
                            {convite.equipe.nome}
                          </span>
                          <Badge variant="pink">Equipe</Badge>
                          <Badge variant="sky">{formatPapel(convite.papel)}</Badge>
                        </p>
                        <p className="text-sm font-semibold text-muted-foreground">
                          {convite.convidadoPor?.nome
                            ? `Convite de ${convite.convidadoPor.nome}`
                            : 'Convite de equipe'}
                        </p>
                        {formatExpiracao(convite.expiraEm) && (
                          <p>
                            <Badge variant="butter">{formatExpiracao(convite.expiraEm)}</Badge>
                          </p>
                        )}
                      </div>
                      <AcoesConvite
                        ocupado={respondendo?.id === convite.id ? respondendo.acao : null}
                        onAceitar={() => responderEquipe(convite, 'aceitar')}
                        onRecusar={() => setRecusando({ tipo: 'equipe', convite })}
                      />
                    </StitchedCard>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
      {/*
        * Recusar um convite de PROJETO cancela o projeto de quem convidou, e
        * não dá para desfazer: conferido no app, convidar de novo responde
        * "Convite só pode ser criado para projetos em rascunho". Um botão de
        * uma palavra colado no "Aceitar" não pode carregar esse efeito calado.
        *
        * Convite de equipe não tem esse peso — a equipe continua lá, e quem
        * convidou pode convidar de novo. A frase muda com o caso.
        */}
      <AlertDialog open={recusando !== null} onOpenChange={(v) => !v && setRecusando(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {recusando?.tipo === 'projeto'
                ? `Recusar o convite de "${recusando.convite.projeto.nome}"?`
                : `Recusar o convite de "${recusando?.tipo === 'equipe' ? recusando.convite.equipe.nome : ''}"?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {recusando?.tipo === 'projeto'
                ? 'O projeto é cancelado junto, e quem convidou vai precisar criar outro para tentar de novo. Não dá para desfazer.'
                : 'Você não entra na equipe. Quem convidou pode te convidar de novo depois.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!recusando) return
                if (recusando.tipo === 'projeto') responderProjeto(recusando.convite, 'recusar')
                else responderEquipe(recusando.convite, 'recusar')
                setRecusando(null)
              }}
            >
              Recusar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  )
}

function AcoesConvite({
  ocupado,
  onAceitar,
  onRecusar,
}: {
  ocupado: 'aceitar' | 'recusar' | null
  onAceitar: () => void
  onRecusar: () => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <StickerButton tone="ghost" onClick={onRecusar} disabled={ocupado !== null}>
        {ocupado === 'recusar' ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        ) : (
          <X className="h-4 w-4" aria-hidden />
        )}
        Recusar
      </StickerButton>
      <StickerButton tone="mint" onClick={onAceitar} disabled={ocupado !== null}>
        {ocupado === 'aceitar' ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        ) : (
          <Check className="h-4 w-4" aria-hidden />
        )}
        Aceitar
      </StickerButton>
    </div>
  )
}
