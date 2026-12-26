'use client'

import { useEffect, useMemo, useState } from 'react'
import { usePathname } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { aoPedirTour, tourApi } from '@/lib/tour'
import { cenasDoCliente, cenasDoDesigner } from './cenas'
import Tour from './Tour'

/**
 * Quando o tour aparece.
 *
 * Sozinho, uma vez, no painel de quem acabou de criar a conta. Depois, só a
 * pedido, pela Ajuda. Quem sabe se já passou é a conta, no servidor: no
 * navegador ele voltaria a cada aparelho novo.
 *
 * `undefined` não é `null`: perfil em cache ou servidor antigo não dizem nada
 * sobre o tour, e na dúvida ele não interrompe.
 */
export default function TourDoViu() {
  const { user, loading, updateUser } = useAuth()
  const pathname = usePathname()
  const [pedido, setPedido] = useState(false)
  useEffect(() => aoPedirTour(() => setPedido(true)), [])

  const nome = user?.nome.trim().split(/\s+/)[0] ?? ''
  const designer = user?.tipo === 'DESIGNER'
  const cenas = useMemo(() => (designer ? cenasDoDesigner(nome) : cenasDoCliente(nome)), [designer, nome])

  const estreia = !loading && !user?.impersonacao && user?.tourDispensadoEm === null && pathname === '/dashboard'
  if (!user || user.tipo === 'ADMIN' || !(pedido || estreia)) return null

  function fechar() {
    setPedido(false)
    if (user?.tourDispensadoEm !== null) return
    updateUser({ tourDispensadoEm: new Date().toISOString() })
    // Se falhar, ele só aparece de novo na próxima visita.
    tourApi.dispensar().catch(() => {})
  }

  return (
    <Tour
      cenas={cenas}
      rotuloFinal={estreia && designer ? 'Criar minha primeira entrega' : 'Entendi!'}
      focoAoSair={estreia && designer ? 'primeira-entrega-projeto' : undefined}
      onFechar={fechar}
    />
  )
}
