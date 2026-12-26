'use client'

import { CircleHelp, LifeBuoy, Loader2 } from 'lucide-react'
import StickerButton from '@/components/atoms/StickerButton'
import { Button } from '@/components/ui/button'
import { useAjuda } from './AjudaProvider'

/** O botão do canto, com nome por extenso. */
export default function BotaoAjuda() {
  const ajuda = useAjuda()
  if (!ajuda) return null

  return (
    <StickerButton
      tone="lilac"
      disabled={ajuda.consultando}
      onClick={ajuda.abrir}
      className="fixed bottom-4 right-4 z-30 rounded-full print:hidden sm:bottom-6 sm:right-6"
    >
      {ajuda.consultando ? <Loader2 className="animate-spin" /> : <LifeBuoy />}
      Ajuda
    </StickerButton>
  )
}

/** O "?" da barra do topo: é onde se procura ajuda primeiro. */
export function BotaoAjudaTopo() {
  const ajuda = useAjuda()
  if (!ajuda) return null

  return (
    <Button
      variant="outline"
      size="icon"
      aria-label="Abrir a ajuda"
      title="Ajuda"
      disabled={ajuda.consultando}
      onClick={ajuda.abrir}
      className="border-pink bg-pink text-[#7a2d52] hover:bg-pink/85 hover:text-[#7a2d52] dark:border-pink dark:bg-pink dark:text-[#5c1f3d] dark:hover:bg-pink/85"
    >
      {ajuda.consultando ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <CircleHelp className="h-5 w-5" aria-hidden />}
    </Button>
  )
}
