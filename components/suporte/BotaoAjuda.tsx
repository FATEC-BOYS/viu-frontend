'use client'

import { useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { LifeBuoy, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import StickerButton from '@/components/atoms/StickerButton'
import { useAuth } from '@/contexts/AuthContext'
import { assistenteApi } from '@/lib/assistente'
import ChatDeAjuda from './ChatDeAjuda'
import PedirAjudaDialog from './PedirAjudaDialog'

/**
 * A ajuda ao alcance em qualquer tela do painel.
 *
 * Com o chat ligado no servidor, abre a conversa; desligado ou fora do ar, abre
 * o chamado direto — a pessoa nunca fica sem ter com quem falar. Perguntar ao
 * servidor só no clique poupa uma requisição em toda carga de página.
 *
 * Some para o ADMIN, que é quem responde, e dentro de /suporte, onde a tela já
 * traz a mesma ação.
 */
export default function BotaoAjuda() {
  const { user } = useAuth()
  const pathname = usePathname()
  const router = useRouter()
  const chatAtivo = useRef<boolean | null>(null)
  const [consultando, setConsultando] = useState(false)
  const [aberto, setAberto] = useState<'chat' | 'chamado' | null>(null)
  const [rascunho, setRascunho] = useState<{ assunto: string; mensagem: string } | undefined>()

  if (!user || user.tipo === 'ADMIN' || pathname?.startsWith('/suporte')) return null

  async function abrir() {
    if (chatAtivo.current === null) {
      setConsultando(true)
      // Falhou? Fica `null`, e o próximo clique pergunta de novo.
      chatAtivo.current = await assistenteApi.ativo().catch(() => null)
      setConsultando(false)
    }
    setAberto(chatAtivo.current ? 'chat' : 'chamado')
  }

  return (
    <>
      <StickerButton
        tone="lilac"
        disabled={consultando}
        onClick={() => void abrir()}
        className="fixed bottom-4 right-4 z-30 rounded-full print:hidden sm:bottom-6 sm:right-6"
      >
        {consultando ? <Loader2 className="animate-spin" /> : <LifeBuoy />}
        Ajuda
      </StickerButton>
      <ChatDeAjuda
        aberto={aberto === 'chat'}
        onAbertoChange={(a) => setAberto(a ? 'chat' : null)}
        onAbrirChamado={(novo) => { setRascunho(novo); setAberto('chamado') }}
      />
      <PedirAjudaDialog
        aberto={aberto === 'chamado'}
        rascunho={rascunho}
        onAbertoChange={(a) => setAberto(a ? 'chamado' : null)}
        onEnviado={(chamado) => {
          setAberto(null)
          toast.success('Pedido enviado! A resposta chega por aqui.', {
            action: { label: 'Ver chamado', onClick: () => router.push(`/suporte/${chamado.id}`) },
          })
        }}
      />
    </>
  )
}
