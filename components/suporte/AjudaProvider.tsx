'use client'

import { createContext, useContext, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { useAuth } from '@/contexts/AuthContext'
import { assistenteApi } from '@/lib/assistente'
import ChatDeAjuda from './ChatDeAjuda'
import PedirAjudaDialog from './PedirAjudaDialog'

interface Ajuda {
  abrir: () => void
  consultando: boolean
}

/** `null` onde a ajuda não é oferecida: os botões leem isto para sumir. */
const AjudaContext = createContext<Ajuda | null>(null)

export const useAjuda = () => useContext(AjudaContext)

/**
 * A ajuda ao alcance em qualquer tela do painel. As janelas moram aqui, uma vez
 * só, e quem quiser abri-las (o "?" do topo, o botão do canto) usa `useAjuda`.
 *
 * Com o chat ligado no servidor, abre a conversa; desligado ou fora do ar, abre
 * o chamado direto — a pessoa nunca fica sem ter com quem falar. Perguntar ao
 * servidor só no clique poupa uma requisição em toda carga de página.
 *
 * Some para o ADMIN, que é quem responde, e dentro de /suporte, onde a tela já
 * traz a mesma ação.
 */
export default function AjudaProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const pathname = usePathname()
  const router = useRouter()
  const chatAtivo = useRef<boolean | null>(null)
  const [consultando, setConsultando] = useState(false)
  const [aberto, setAberto] = useState<'chat' | 'chamado' | null>(null)
  const [rascunho, setRascunho] = useState<{ assunto: string; mensagem: string } | undefined>()

  const oferecida = Boolean(user) && user?.tipo !== 'ADMIN' && !pathname?.startsWith('/suporte')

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
    <AjudaContext.Provider value={oferecida ? { abrir: () => void abrir(), consultando } : null}>
      {children}
      {oferecida && (
        <>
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
      )}
    </AjudaContext.Provider>
  )
}
