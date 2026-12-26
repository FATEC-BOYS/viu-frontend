'use client'
import AdminOnly from '@/components/layout/AdminOnly';
import { useAuth } from '@/contexts/AuthContext';
import { podeVerFinanceiro } from '@/lib/financeiro';

import { useEffect, useState } from 'react'
import { diasAte } from '@/lib/diaDeCalendario'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { getAll } from '@/lib/api'
import { pagamentosApi, type Fatura, formatReais } from '@/lib/pagamentos'
import ChamarDesigner from '@/components/dashboard/ChamarDesigner'
import AguardandoVoce from '@/components/dashboard/AguardandoVoce'
import { ChevronRight } from 'lucide-react'
import { Pilula } from '@/components/dashboard/pecasDoCartao'
import Mascot from '@/components/atoms/Mascot'
import Sparkle from '@/components/atoms/Sparkle'
import StickerButton from '@/components/atoms/StickerButton'
import { rotuloProjeto } from '@/lib/rotulos'

/**
 * O painel de quem CONTRATA.
 *
 * Antes não existia: o cliente recebia a tela do designer inteira — "3
 * feedbacks esperando você / o cliente comentou e ainda não teve resposta",
 * "Parado no cliente", "a receber esta semana" e a trilha de onboarding
 * mandando subir a primeira arte. Tudo verdadeiro, nada dele.
 *
 * A ordem da tela é a ordem da urgência dele:
 *
 *   1. o que espera decisão   — a fila, com a peça grande e um botão
 *   2. o que está andando     — os projetos, para saber onde as coisas estão
 *   3. o que ele deve         — abaixo da dobra, porque cobrança não é a
 *                               primeira coisa que alguém quer ver ao entrar
 *
 * Sem gráfico e sem métrica de operação: medir a produção é assunto de quem
 * entrega. Repetir esses números aqui seria dar ao cliente um painel de gestão
 * de um negócio que não é o dele.
 */

type ProjetoDoCliente = {
  id: string
  nome: string
  status: string
  prazo: string | null
  designer: string | null
}

/*
 * O rótulo vem de `lib/rotulos`. O mapa que morava aqui não tinha RASCUNHO —
 * e é o status em que todo projeto com convite nasce —, então o cliente que
 * ainda não aceitou via "RASCUNHO" em caixa alta na pílula, pelo `?? p.status`
 * do fallback.
 */

const TOM_STATUS: Record<string, 'atencao' | 'neutro' | 'feito'> = {
  EM_ANDAMENTO: 'neutro',
  CONCLUIDO: 'feito',
  PAUSADO: 'neutro',
  CANCELADO: 'neutro',
}

function prazoEmPalavras(prazo: string | null): string | null {
  if (!prazo) return null
  /*
   * Em dias de calendário, não na diferença bruta contra `Date.now()`.
   *
   * Prazo é dia guardado como meia-noite UTC. Subtrair o instante de agora
   * fazia um prazo de HOJE virar "prazo passou há 1 dia" para quem está no
   * Brasil, porque a meia-noite UTC já passou às 21h do dia anterior local.
   */
  const dias = diasAte(prazo)
  if (!Number.isFinite(dias)) return null
  if (dias < 0) return `prazo passou há ${Math.abs(dias)} ${Math.abs(dias) === 1 ? 'dia' : 'dias'}`
  if (dias === 0) return 'prazo é hoje'
  if (dias === 1) return 'prazo é amanhã'
  return `faltam ${dias} dias`
}

/** Nada pendente não é erro nem vazio — é a boa notícia do dia. */
function FilaVazia({ temProjeto }: { temProjeto: boolean }) {
  return (
    <section className="paper-grid stitched rounded-[var(--radius)] border border-border bg-mint-soft/50 px-4 py-8 text-center sm:px-5">
      <Mascot pose="dormindo" size={110} decorative className="mx-auto" />
      <p className="mt-1 font-display text-lg font-semibold">Nada esperando por você agora ♡</p>
      <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
        {temProjeto
          ? 'Quando o designer mandar uma peça para sua revisão, ela aparece aqui em cima.'
          : 'Recebeu uma arte? Abra pelo link que te mandaram. Os projetos em que o designer cadastrar este e-mail aparecem aqui.'}
      </p>
    </section>
  )
}

/**
 * Os projetos como LISTA, não como grade de cartões com capa.
 *
 * A versão anterior dava a cada projeto um cartão com a arte mais recente
 * como capa. A capa não informava nada: aqui a pessoa está navegando, não
 * decidindo — quem precisa ver a peça é a fila de cima, e lá a miniatura tem
 * função. Como decoração, a capa custava três vezes a altura e empurrava o
 * resto da tela para baixo da dobra.
 *
 * Um cartão, linhas separadas por fio, pílula dizendo o estado. Assim
 * "concluído" e "em andamento" convivem sem que um título minta sobre o
 * outro, que era o problema da separação em duas seções.
 */
function ListaDeProjetos({ projetos }: { projetos: ProjetoDoCliente[] }) {
  return (
    <section className="stitched overflow-hidden rounded-[var(--radius)] border border-border bg-card shadow-card">
      <header className="flex items-center justify-between gap-3 border-b-2 border-dashed border-stitch px-4 py-3 sm:px-5">
        <h2 className="flex items-center gap-1.5 font-display text-base font-semibold"><Sparkle className="size-4" /> Seus projetos</h2>
        <p className="shrink-0 text-xs text-muted-foreground">
          {projetos.length === 1 ? '1 projeto' : `${projetos.length} projetos`}
        </p>
      </header>

      <ul className="divide-y">
        {projetos.map((p) => {
          const prazo = prazoEmPalavras(p.prazo)
          return (
            <li key={p.id}>
              <Link
                href={`/projetos/${p.id}`}
                className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-lilac-soft/60 sm:px-5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{p.nome}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {p.designer ? `com ${p.designer}` : 'sem designer definido'}
                    {/* Só mostra prazo quando ele existe: "sem prazo" repetido
                        em toda linha é ruído, não informação. */}
                    {prazo ? ` · ${prazo}` : ''}
                  </p>
                </div>

                <Pilula tom={TOM_STATUS[p.status] ?? 'neutro'}>
                  {rotuloProjeto(p.status)}
                </Pilula>
                <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default function PainelDoCliente({
  nome,
  usuarioId,
}: {
  nome: string
  usuarioId: string | null
}) {
  const { user } = useAuth()
  const financeiro = podeVerFinanceiro(user)
  const [projetos, setProjetos] = useState<ProjetoDoCliente[]>([])
  const [faturas, setFaturas] = useState<Fatura[]>([])
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    let vivo = true
    ;(async () => {
      /*
       * Duas chamadas, não três. A terceira buscava `/artes?limit=50` só para
       * pegar uma capa por projeto — e a capa saiu da lista, porque ali a
       * pessoa navega em vez de decidir. Requisição que ninguém lê é peso e
       * mentira: diz que a tela mostra a peça quando ela não mostra.
       */
      const [resProjetos, resFaturas] = await Promise.allSettled([
        getAll<any>('/projetos'),
        // `tipo=cliente`: as faturas que ELE deve, não as que alguém tem a receber.
        financeiro ? pagamentosApi.getFaturas('cliente') : Promise.resolve({ data: [] }),
      ])
      if (!vivo) return

      if (resProjetos.status === 'fulfilled') {
        setProjetos(
          resProjetos.value.map((p: any) => ({
            id: p.id,
            nome: p.nome,
            status: p.status,
            prazo: p.prazo ?? null,
            designer: p.designer?.nome ?? null,
          })),
        )
      }
      if (resFaturas.status === 'fulfilled') {
        setFaturas((resFaturas.value.data ?? []).filter((f) => f.status === 'PENDENTE'))
      }
      setCarregando(false)
    })()
    return () => {
      vivo = false
    }
  }, [usuarioId, financeiro])

  const aPagar = faturas.reduce((soma, f) => soma + (f.valor ?? 0), 0)

  /*
   * Ordenados, não separados em duas seções.
   *
   * Projeto concluído embaixo do título "Em andamento" era rótulo mentindo
   * sobre metade da lista. A separação em dois blocos resolvia isso e custava
   * duas molduras; com uma pílula por linha dizendo o estado, o que anda vem
   * primeiro e a verdade fica em cada linha, onde ela pertence.
   */
  const ORDEM: Record<string, number> = { EM_ANDAMENTO: 0, PAUSADO: 1, CONCLUIDO: 2 }
  const listados = projetos
    .filter((p) => p.status !== 'CANCELADO')
    .sort((a, b) => (ORDEM[a.status] ?? 9) - (ORDEM[b.status] ?? 9))

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-center gap-4">
        <Mascot pose="oi" size={84} decorative className="hidden shrink-0 sm:block" />
        <div>
          <h1 className="font-display text-3xl font-semibold">Oi, {nome} ♡</h1>
          <p className="mt-0.5 text-sm font-semibold text-muted-foreground">
            {carregando ? 'Carregando seus trabalhos…' : 'O que precisa de você está logo abaixo.'}
          </p>
        </div>
      </header>

      <AguardandoVoce
        usuarioId={usuarioId}
        vazio={carregando ? null : <FilaVazia temProjeto={projetos.length > 0} />}
      />

      {listados.length > 0 && <ListaDeProjetos projetos={listados} />}

      {!carregando && <ChamarDesigner />}

      {/* Abaixo de tudo, e só quando existe. Um cartão "R$ 0,00 a pagar" é uma
          preocupação inventada, e cobrança no topo faz a tela receber alguém
          com uma conta em vez de com o trabalho.

          O valor é o herói, com legenda embaixo: quem abre quer saber QUANTO,
          e a frase em volta só atrapalhava a leitura do número. */}
<AdminOnly>      {faturas.length > 0 && (
        <section className="stitched rounded-[var(--radius)] border border-border bg-card px-4 py-4 shadow-card sm:px-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">A pagar</h2>
              <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">
                {formatReais(aPagar)}
              </p>
              <p className="text-xs text-muted-foreground">
                {faturas.length === 1 ? '1 fatura em aberto' : `${faturas.length} faturas em aberto`}
              </p>
            </div>
            <StickerButton asChild tone="ghost" size="sm">
              <Link href="/faturas">Ver faturas</Link>
            </StickerButton>
          </div>
        </section>
      )}</AdminOnly>
    </div>
  )
}
