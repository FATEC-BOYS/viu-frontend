import StickerButton from '@/components/atoms/StickerButton'

export default function PaginacaoDeChamados({
  pagina, paginas, ocupado, onMudar,
}: {
  pagina: number
  paginas: number
  ocupado: boolean
  onMudar: (pagina: number) => void
}) {
  if (paginas <= 1) return null
  return (
    <nav aria-label="Páginas de chamados" className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-sm text-muted-foreground">Página {pagina} de {paginas}</span>
      <div className="flex gap-2">
        <StickerButton tone="ghost" size="sm" disabled={ocupado || pagina <= 1} onClick={() => onMudar(pagina - 1)}>
          Anterior
        </StickerButton>
        <StickerButton tone="ghost" size="sm" disabled={ocupado || pagina >= paginas} onClick={() => onMudar(pagina + 1)}>
          Próxima
        </StickerButton>
      </div>
    </nav>
  )
}
