'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Check, Lock, Clock, FolderPlus, ImagePlus, Share2, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * A trilha até a primeira entrega — três passos.
 *
 * Antes eram quatro: "cadastre seu cliente" e depois "crie um projeto", duas
 * telas e dois formulários para um fato só (um projeto para alguém). Quem
 * chegava tinha que entender a diferença entre cliente e projeto antes de
 * entregar qualquer coisa. Agora o passo 1 é um formulário só — "Crie sua
 * primeira entrega": nome do projeto e para quem é (nome e e-mail do
 * cliente) — e o backend resolve os dois de uma vez em
 * `POST /projetos/primeira-entrega`, reaproveitando o cliente quando o
 * e-mail já é de um cliente dela.
 *
 * Os três passos são os que o designer controla. Receber feedback e ser
 * aprovado dependem do cliente agir — virar isso em "passo" faria a trilha
 * travar esperando outra pessoa, com cara de tarefa não feita.
 *
 * Passo travado não renderiza link nenhum: `<Button asChild disabled>` vira
 * âncora, e âncora não tem `disabled` — o link continuava clicável. Aqui
 * passo travado só diz o que falta.
 */

type Estado = 'feito' | 'agora' | 'depois'

export interface TrilhaInicialProps {
  /** Ter projeto prova ter cliente: criar projeto exige cliente. */
  temProjeto: boolean
  temArte: boolean
  /** Avisa quando os três passos fecharam (o link só esta trilha busca). */
  aoConcluir?: () => void
  /** Recarrega o painel depois da primeira entrega, para o passo avançar. */
  aoCriarEntrega?: () => void | Promise<void>
  projetoId?: string
  clienteNome?: string | null
}

interface Passo {
  id: string
  titulo: string
  convite: string
  feitoTexto: string
  precisa: string
  icone: typeof FolderPlus
  href?: string
  rotulo?: string
}

function montarPassos(projetoId?: string): Passo[] {
  return [
    {
      id: 'entrega',
      titulo: 'Crie sua primeira entrega',
      convite: 'Dê um nome ao projeto e diga para quem ele é. O resto dá para ajustar depois.',
      feitoTexto: 'Entrega criada.',
      precisa: '',
      icone: FolderPlus,
    },
    {
      id: 'arte',
      titulo: 'Envie a primeira arte',
      convite: 'É o que o cliente vai comentar e aprovar.',
      feitoTexto: 'Arte enviada.',
      precisa: 'Crie a entrega primeiro.',
      icone: ImagePlus,
      href: projetoId ? `/projetos/${projetoId}?tab=artes` : '/artes',
      rotulo: 'Enviar arte',
    },
    {
      id: 'link',
      titulo: 'Compartilhe o link de compartilhamento',
      /*
       * O cliente abre o link sem conta, vê a arte e lê os comentários.
       * Comentar exige entrar com a conta dele, e aprovar exige ser o
       * cliente do projeto — e se o link nascer somente leitura, nem quem
       * entra comenta. Prometer "sem conta" aqui é a expectativa que a
       * designer repassa ao cliente dela; o login na cara dele desmente
       * quem vendeu. Por isso a frase cita as duas condições.
       */
      convite:
        'O cliente abre no navegador e já vê a arte. Para ele comentar no ponto exato e aprovar, libere comentários no link. Ele entra com um código que chega no e-mail dele, sem senha.',
      feitoTexto: 'Link de compartilhamento criado.',
      precisa: 'Envie uma arte primeiro.',
      icone: Share2,
      href: '/links',
      rotulo: 'Criar link de compartilhamento',
    },
  ]
}

interface RespostaPrimeiraEntrega {
  data: {
    projeto: { id: string; nome: string }
    cliente: { id: string; nome: string; email: string }
    clienteReutilizado: boolean
  }
}

export default function TrilhaInicial({
  temProjeto,
  temArte,
  projetoId,
  clienteNome,
  aoConcluir,
  aoCriarEntrega,
}: TrilhaInicialProps) {
  const [temLink, setTemLink] = useState(false)
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    let vivo = true
    api
      .get<{ pagination?: { total: number }; data?: unknown[] }>('/links?limit=1')
      .then((res) => {
        if (!vivo) return
        setTemLink((res.pagination?.total ?? res.data?.length ?? 0) > 0)
      })
      .catch(() => {})
      .finally(() => {
        if (vivo) setCarregando(false)
      })
    return () => {
      vivo = false
    }
  }, [])

  const tudoFeito = !carregando && temProjeto && temArte && temLink
  useEffect(() => {
    if (tudoFeito) aoConcluir?.()
  }, [tudoFeito, aoConcluir])

  if (carregando) {
    return (
      <div className="space-y-3" aria-busy="true">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-24" />
        <Skeleton className="h-16" />
      </div>
    )
  }

  const concluidos = [temProjeto, temArte, temLink]
  const passos = montarPassos(projetoId)
  const indiceAtual = concluidos.findIndex((feito) => !feito)

  if (indiceAtual === -1) return <Espera clienteNome={clienteNome} />

  // A barra mostra onde a pessoa ESTÁ, não só o que já fechou: no passo 1
  // de 3 ela já andou 1/3 do caminho. Barra vazia no primeiro passo lê
  // como "nada feito, nem comecei" — justamente para quem acabou de chegar.
  const progresso = (indiceAtual + 1) / passos.length

  return (
    <section aria-label="Primeiros passos" className="max-w-4xl space-y-4">
      <div className="flex items-center gap-3">
        <p className="text-sm font-medium">
          Passo {indiceAtual + 1} de {passos.length}
        </p>
        <div
          className="h-1.5 flex-1 max-w-40 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label={`Passo ${indiceAtual + 1} de ${passos.length}`}
          aria-valuemin={0}
          aria-valuemax={passos.length}
          aria-valuenow={indiceAtual + 1}
        >
          <div
            className="h-full rounded-full bg-primary transition-all duration-500"
            style={{ width: `${progresso * 100}%` }}
          />
        </div>
      </div>

      <ol className="relative flex flex-col gap-1 md:flex-row md:gap-4">
        {passos.map((passo, i) => {
          const estado: Estado = concluidos[i] ? 'feito' : i === indiceAtual ? 'agora' : 'depois'
          return (
            <ItemDaTrilha
              key={passo.id}
              passo={passo}
              estado={estado}
              numero={i + 1}
              ultimo={i === passos.length - 1}
              aoCriarEntrega={aoCriarEntrega}
            />
          )
        })}
      </ol>
    </section>
  )
}

function ItemDaTrilha({
  passo,
  estado,
  numero,
  ultimo,
  aoCriarEntrega,
}: {
  passo: Passo
  estado: Estado
  numero: number
  ultimo: boolean
  aoCriarEntrega?: () => void | Promise<void>
}) {
  const Icone = passo.icone
  const agora = estado === 'agora'

  return (
    <li className="relative flex gap-3 sm:gap-4 md:flex-1 md:flex-col md:gap-2">
      {!ultimo && (
        <span
          aria-hidden
          className={cn(
            'absolute left-4 top-9 -bottom-1 w-px sm:left-5',
            'md:inset-x-auto md:bottom-auto md:left-12 md:right-0 md:top-5 md:h-px md:w-auto',
            estado === 'feito' ? 'bg-primary/40' : 'bg-border',
          )}
        />
      )}

      <div
        className={cn(
          'relative z-10 mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full border sm:h-10 sm:w-10 md:mt-0',
          estado === 'feito' && 'border-primary/30 bg-primary/10 text-primary',
          agora && 'border-primary bg-primary text-primary-foreground',
          // Travado continua legível: é contexto ("o que vem depois"), não
          // texto apagado. `text-muted-foreground` sobre `bg-muted` no
          // celular ficava abaixo do contraste legível.
          estado === 'depois' && 'border-foreground/25 bg-muted text-foreground/70',
        )}
      >
        {estado === 'feito' ? (
          <Check className="h-4 w-4" />
        ) : estado === 'depois' ? (
          <Lock className="h-3.5 w-3.5" />
        ) : (
          <Icone className="h-4 w-4" />
        )}
      </div>

      <div
        className={cn(
          'min-w-0 flex-1 rounded-xl pb-4 sm:pb-5 md:pb-0',
          agora &&
            'mb-1 border bg-card p-4 shadow-sm sm:p-5 md:mb-0 md:border-0 md:bg-transparent md:p-0 md:shadow-none',
        )}
      >
        <h3
          className={cn(
            'font-medium leading-tight',
            agora ? 'text-base md:text-sm' : 'text-sm',
            estado === 'depois' && 'text-foreground/80',
          )}
        >
          <span className="sr-only">Passo {numero}: </span>
          {passo.titulo}
        </h3>

        {estado === 'feito' ? (
          <p className="mt-0.5 text-sm text-muted-foreground md:text-xs">{passo.feitoTexto}</p>
        ) : agora ? (
          <>
            <p className="mt-1 text-sm text-muted-foreground md:text-xs">{passo.convite}</p>
            {passo.id === 'entrega' ? (
              <FormularioPrimeiraEntrega aoCriarEntrega={aoCriarEntrega} />
            ) : (
              <Button asChild className="mt-3 w-full sm:w-auto md:mt-2">
                <Link href={passo.href!}>{passo.rotulo}</Link>
              </Button>
            )}
          </>
        ) : (
          <p className="mt-0.5 text-sm text-foreground/70 md:text-xs">{passo.precisa}</p>
        )}
      </div>
    </li>
  )
}

/**
 * O passo 1: projeto e cliente num formulário só.
 *
 * Validação espelhando o backend (nome do projeto e do cliente com pelo
 * menos 2 caracteres, e-mail válido) — nem mais frouxa, para a recusa não
 * chegar só depois do envio, nem mais rígida, para não barrar o que o
 * servidor aceita.
 */
function FormularioPrimeiraEntrega({
  aoCriarEntrega,
}: {
  aoCriarEntrega?: () => void | Promise<void>
}) {
  const router = useRouter()
  const [nomeProjeto, setNomeProjeto] = useState('')
  const [nomeCliente, setNomeCliente] = useState('')
  const [emailCliente, setEmailCliente] = useState('')
  const [erros, setErros] = useState<Record<string, string>>({})
  const [erroGeral, setErroGeral] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const enviandoRef = useRef(false)

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    if (enviandoRef.current) return

    const novosErros: Record<string, string> = {}
    if (nomeProjeto.trim().length < 2)
      novosErros.projeto = 'Dê um nome ao projeto, com pelo menos 2 caracteres.'
    if (nomeCliente.trim().length < 2)
      novosErros.clienteNome = 'Informe o nome do cliente, com pelo menos 2 caracteres.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailCliente.trim()))
      novosErros.clienteEmail = 'Informe um e-mail válido do cliente.'
    setErros(novosErros)
    if (Object.keys(novosErros).length > 0) return

    enviandoRef.current = true
    setEnviando(true)
    setErroGeral(null)
    try {
      const res = await api.post<RespostaPrimeiraEntrega>('/projetos/primeira-entrega', {
        projeto: { nome: nomeProjeto.trim() },
        cliente: { nome: nomeCliente.trim(), email: emailCliente.trim().toLowerCase() },
      })
      const { projeto, cliente, clienteReutilizado } = res.data
      toast.success(
        clienteReutilizado
          ? `Entrega criada para ${cliente.nome}, que já era seu cliente. Agora envie a primeira arte.`
          : `Entrega criada para ${cliente.nome}. Agora envie a primeira arte.`,
      )
      if (aoCriarEntrega) {
        await aoCriarEntrega()
      } else {
        router.push(`/projetos/${projeto.id}?tab=artes`)
      }
    } catch (err) {
      const codigo =
        (err as { codigoServidor?: string; body?: { codigo?: string } })?.codigoServidor ??
        (err as { body?: { codigo?: string } })?.body?.codigo
      const mensagem = err instanceof Error ? err.message : null
      if (codigo === 'EMAIL_EM_USO') {
        setErroGeral(
          `${mensagem ?? 'Este e-mail já está em uso.'} Confira se o e-mail do cliente está certo ou use outro e-mail dele.`,
        )
      } else {
        setErroGeral(mensagem ?? 'Não foi possível criar a entrega. Tente de novo.')
      }
    } finally {
      enviandoRef.current = false
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={enviar} className="mt-3 space-y-3" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor="primeira-entrega-projeto">Nome do projeto</Label>
        <Input
          id="primeira-entrega-projeto"
          value={nomeProjeto}
          onChange={(e) => setNomeProjeto(e.target.value)}
          placeholder="Ex.: Identidade visual da cafeteria"
          autoComplete="off"
          disabled={enviando}
          aria-invalid={erros.projeto ? true : undefined}
          aria-describedby={erros.projeto ? 'primeira-entrega-projeto-erro' : undefined}
        />
        {erros.projeto && (
          <p id="primeira-entrega-projeto-erro" className="text-xs text-destructive">
            {erros.projeto}
          </p>
        )}
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">Para quem é?</legend>
        <div className="space-y-1.5">
          <Label htmlFor="primeira-entrega-cliente-nome">Nome do cliente</Label>
          <Input
            id="primeira-entrega-cliente-nome"
            value={nomeCliente}
            onChange={(e) => setNomeCliente(e.target.value)}
            placeholder="Ex.: Marina Costa"
            autoComplete="off"
            disabled={enviando}
            aria-invalid={erros.clienteNome ? true : undefined}
            aria-describedby={erros.clienteNome ? 'primeira-entrega-cliente-nome-erro' : undefined}
          />
          {erros.clienteNome && (
            <p id="primeira-entrega-cliente-nome-erro" className="text-xs text-destructive">
              {erros.clienteNome}
            </p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="primeira-entrega-cliente-email">E-mail do cliente</Label>
          <Input
            id="primeira-entrega-cliente-email"
            type="email"
            value={emailCliente}
            onChange={(e) => setEmailCliente(e.target.value)}
            placeholder="cliente@email.com"
            autoComplete="off"
            disabled={enviando}
            aria-invalid={erros.clienteEmail ? true : undefined}
            aria-describedby={
              erros.clienteEmail
                ? 'primeira-entrega-cliente-email-erro'
                : 'primeira-entrega-cliente-email-ajuda'
            }
          />
          {erros.clienteEmail ? (
            <p id="primeira-entrega-cliente-email-erro" className="text-xs text-destructive">
              {erros.clienteEmail}
            </p>
          ) : (
            <p id="primeira-entrega-cliente-email-ajuda" className="text-xs text-muted-foreground">
              É com ele que o cliente entra para comentar e aprovar.
            </p>
          )}
        </div>
      </fieldset>

      {erroGeral && (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
          {erroGeral}
        </p>
      )}

      <Button type="submit" className="w-full sm:w-auto" disabled={enviando}>
        {enviando && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
        {enviando ? 'Criando…' : 'Criar entrega'}
      </Button>
    </form>
  )
}

function Espera({ clienteNome }: { clienteNome?: string | null }) {
  return (
    <section className="rounded-xl border bg-card p-5">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
          <Clock className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h3 className="font-medium">
            {clienteNome ? `Aguardando ${clienteNome} revisar` : 'Aguardando a revisão do cliente'}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            O link de compartilhamento foi criado. Compartilhe com {clienteNome ?? 'seu cliente'}{' '}
            para receber comentários e a aprovação.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/links">Ver links de compartilhamento</Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link href="/feedbacks">Comentários</Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}
