'use client'

import { useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { LifeBuoy } from 'lucide-react'
import { toast } from 'sonner'
import StickerButton from '@/components/atoms/StickerButton'
import { useAuth } from '@/contexts/AuthContext'
import PedirAjudaDialog from './PedirAjudaDialog'

/**
 * A ajuda ao alcance em qualquer tela do painel.
 *
 * Some para o ADMIN, que é quem responde, e dentro de /suporte, onde a tela já
 * traz a mesma ação.
 */
export default function BotaoAjuda() {
  const { user } = useAuth()
  const pathname = usePathname()
  const router = useRouter()
  const [aberto, setAberto] = useState(false)

  if (!user || user.tipo === 'ADMIN' || pathname?.startsWith('/suporte')) return null

  return (
    <>
      <StickerButton
        tone="lilac"
        onClick={() => setAberto(true)}
        className="fixed bottom-4 right-4 z-30 rounded-full print:hidden sm:bottom-6 sm:right-6"
      >
        <LifeBuoy />
        Ajuda
      </StickerButton>
      <PedirAjudaDialog
        aberto={aberto}
        onAbertoChange={setAberto}
        onEnviado={(chamado) => {
          setAberto(false)
          toast.success('Pedido enviado! A resposta chega por aqui.', {
            action: { label: 'Ver chamado', onClick: () => router.push(`/suporte/${chamado.id}`) },
          })
        }}
      />
    </>
  )
}
