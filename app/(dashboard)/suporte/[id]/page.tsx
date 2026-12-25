'use client'

import { useParams } from 'next/navigation'
import ConversaDoChamado from '@/components/suporte/ConversaDoChamado'

export default function ChamadoPage() {
  const { id } = useParams<{ id: string }>()
  return <ConversaDoChamado key={id} id={id} lado="pessoa" />
}
