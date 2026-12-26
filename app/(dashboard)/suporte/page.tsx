'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronRight, LifeBuoy } from 'lucide-react'
import StickerButton from '@/components/atoms/StickerButton'
import StitchedCard from '@/components/atoms/StitchedCard'
import ErroDeConsulta from '@/components/layout/ErroDeConsulta'
import PageHeader from '@/components/layout/PageHeader'
import PageShell from '@/components/layout/PageShell'
import EmptyState from '@/components/molecules/EmptyState'
import PaginacaoDeChamados from '@/components/suporte/PaginacaoDeChamados'
import PedirAjudaDialog from '@/components/suporte/PedirAjudaDialog'
import StatusDoChamado from '@/components/suporte/StatusDoChamado'
import { Skeleton } from '@/components/ui/skeleton'
import { pedirTour } from '@/lib/tour'
import { quandoFoi, suporteApi, type ChamadoResumo } from '@/lib/suporte'

export default function SuportePage() {
  const router = useRouter()
  const [chamados, setChamados] = useState<ChamadoResumo[] | null>(null)
  const [pagina, setPagina] = useState(1)
  const [paginas, setPaginas] = useState(1)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [pedindo, setPedindo] = useState(false)

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const res = await suporteApi.listarMeus(pagina)
      setChamados(res.data)
      setPaginas(res.pagination.pages)
      setErro(null)
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível carregar seus chamados.')
    } finally {
      setCarregando(false)
    }
  }, [pagina])

  useEffect(() => { void carregar() }, [carregar])

  return (
    <PageShell>
      <PageHeader
        title="Ajuda"
        description="Seus pedidos de ajuda e as respostas do suporte ficam guardados aqui."
        actions={
          <>
            <StickerButton tone="ghost" onClick={pedirTour}>Ver o tour</StickerButton>
            <StickerButton tone="pink" onClick={() => setPedindo(true)}>
              <LifeBuoy />
              Pedir ajuda
            </StickerButton>
          </>
        }
      />

      {erro ? (
        <ErroDeConsulta mensagem={erro} tentar={() => void carregar()} />
      ) : !chamados ? (
        <div role="status" aria-label="Carregando chamados"><Skeleton className="h-56 rounded-[var(--radius)]" /></div>
      ) : chamados.length === 0 ? (
        <EmptyState
          title="Nenhum chamado por aqui"
          description="Travou em alguma coisa? Conte o que aconteceu que a gente responde."
          actionLabel="Pedir ajuda"
          onAction={() => setPedindo(true)}
        />
      ) : (
        <StitchedCard className="gap-0 px-6 py-5">
          <ul aria-label="Meus chamados" className="divide-y divide-dashed divide-stitch">
            {chamados.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/suporte/${c.id}`}
                  className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-pink-soft/60"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{c.assunto}</p>
                    <p className="text-xs text-muted-foreground">Última atividade em {quandoFoi(c.atualizadoEm)}</p>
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

      <PedirAjudaDialog
        aberto={pedindo}
        onAbertoChange={setPedindo}
        onEnviado={(chamado) => router.push(`/suporte/${chamado.id}`)}
      />
    </PageShell>
  )
}
