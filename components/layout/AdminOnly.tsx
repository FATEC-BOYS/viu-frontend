'use client'
import { useAuth } from '@/contexts/AuthContext'
import { podeVerFinanceiro } from '@/lib/financeiro'

/**
 * Não monta os filhos enquanto o financeiro está reservado ao ADM no
 * piloto (flag do servidor, ver lib/financeiro.ts), incluindo sessão em
 * carregamento. O nome ficou do piloto; com a flag desligada, designer e
 * cliente voltam a ver orçamento, licença, dados fiscais etc.
 */
export default function AdminOnly({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  return podeVerFinanceiro(user) ? <>{children}</> : null
}
