'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ChevronRight, RefreshCw } from 'lucide-react'
import StickerButton from '@/components/atoms/StickerButton'
import StitchedCard from '@/components/atoms/StitchedCard'
import ErroDeConsulta from '@/components/layout/ErroDeConsulta'
import PageHeader from '@/components/layout/PageHeader'
import PageShell from '@/components/layout/PageShell'
import EmptyState from '@/components/molecules/EmptyState'
import PaginacaoDeChamados from '@/components/suporte/PaginacaoDeChamados'
import StatusDoChamado from '@/components/suporte/StatusDoChamado'
import { Skeleton } from '@/components/ui/skeleton'
import { quandoFoi, suporteApi, type ChamadoDoSuporte, type StatusChamado } from '@/lib/suporte'
import { cn } from '@/lib/utils'

const FILTROS: Array<{ valor: StatusChamado | null; rotulo: string }> = [
  { valor: 'ABERTO', rotulo: 'Abertos' },
  { valor: 'EM_ATENDIMENTO', rotulo: 'Em atendimento' },
  { valor: 'RESOLVIDO', rotulo: 'Resolvidos' },
  { valor: null, rotulo: 'Todos' },
]

export default function AdminSuportePage() {
  const [filtro, setFiltro] = useState<StatusChamado | null>('ABERTO')
  const [pagina, setPagina] = useState(1)
  const [paginas, setPaginas] = useState(1)
  const [chamados, setChamados] = useState<ChamadoDoSuporte[] | null>(null)
  const [porStatus, setPorStatus] = useState<Record<StatusChamado, number> | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const pedido = useRef(0)

  const carregar = useCallback(async () => {
    // Trocar de filtro rápido deixa duas respostas em voo: só a última vale,
    // senão a lista de um filtro aparece embaixo do botão do outro.
    const meu = ++pedido.current
    setCarregando(true)
    try {
      const res = await suporteApi.listarParaSuporte({ status: filtro ?? undefined, page: pagina })
      if (meu !== pedido.current) return
      setChamados(res.data)
      setPorStatus(res.porStatus)
      setPaginas(res.pagination.pages)
      setErro(null)
    } catch (err) {
      if (meu !== pedido.current) return
      setErro(err instanceof Error ? err.message : 'Não foi possível carregar os chamados.')
    } finally {
      if (meu === pedido.current) setCarregando(false)
    }
  }, [filtro, pagina])

  useEffect(() => { void carregar() }, [carregar])

  return (
    <PageShell>
      <PageHeader
        title="Suporte"
        description="Pedidos de ajuda de designers e clientes. Quem espera há mais tempo aparece primeiro."
        actions={
          <StickerButton tone="ghost" size="sm" disabled={carregando} onClick={() => void carregar()}>
            <RefreshCw className={cn(carregando && 'animate-spin')} />
            Atualizar
          </StickerButton>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        {FILTROS.map((f) => (
          <StickerButton
            key={f.rotulo}
            size="sm"
            tone={filtro === f.valor ? 'lilac' : 'ghost'}
            className="rounded-full"
            aria-pressed={filtro === f.valor}
            onClick={() => { setFiltro(f.valor); setPagina(1); setChamados(null) }}
          >
            {f.rotulo}
            {f.valor && porStatus && <span className="tabular-nums">({porStatus[f.valor]})</span>}
          </StickerButton>
        ))}
      </div>

      {erro ? (
        <ErroDeConsulta mensagem={erro} tentar={() => void carregar()} />
      ) : !chamados ? (
        <div role="status" aria-label="Carregando chamados"><Skeleton className="h-56 rounded-[var(--radius)]" /></div>
      ) : chamados.length === 0 ? (
        <EmptyState
          title={filtro === 'ABERTO' ? 'Ninguém esperando resposta' : 'Nada com esse filtro'}
          description={
            filtro === 'ABERTO'
              ? 'Quando alguém pedir ajuda, o chamado aparece aqui.'
              : 'Escolha outro filtro para ver os demais chamados.'
          }
        />
      ) : (
        <StitchedCard className="gap-0 px-6 py-5">
          <ul aria-label="Chamados" className="divide-y divide-dashed divide-stitch">
            {chamados.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/admin/suporte/${c.id}`}
                  className="-mx-2 flex items-center gap-3 rounded-[18px] px-4 py-3 transition-colors hover:bg-pink-soft/60"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{c.assunto}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {c.usuario.nome} · {c.usuario.tipo === 'CLIENTE' ? 'cliente' : 'designer'} · {quandoFoi(c.atualizadoEm)}
                    </p>
                  </div>
                  <StatusDoChamado status={c.status} />
                  <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </StitchedCard>
      )}

      <PaginacaoDeChamados pagina={pagina} paginas={paginas} ocupado={carregando} onMudar={setPagina} />
    </PageShell>
  )
}
