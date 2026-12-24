'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Wallet } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { podeVerFinanceiro, rotaFinanceira } from '@/lib/financeiro'

/**
 * Portão das rotas financeiras.
 *
 * Antes, quem não era ADM e abria uma dessas rotas (link salvo, histórico,
 * URL digitada) era redirecionado em silêncio para /dashboard — sem saber
 * se a tela sumiu, se o link quebrou ou se a conta tinha problema. Agora a
 * tela diz o que está acontecendo e oferece o caminho de volta.
 *
 * Enquanto a sessão carrega, nada monta: nem a página financeira (que
 * dispararia chamadas fadadas a 403 no piloto) nem o aviso de indisponível
 * (que piscaria para o ADM e para todo mundo quando o piloto desligar).
 */
export default function FinancialRouteGate({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  const pathname = usePathname()
  if (!rotaFinanceira(pathname) || podeVerFinanceiro(user)) return <>{children}</>
  if (loading) return null
  return (
    <div className="mx-auto w-full max-w-3xl p-6">
      <div className="grid place-items-center rounded-xl border border-dashed bg-muted/20 px-6 py-10 text-center">
        <div className="max-w-sm space-y-3">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-muted">
            <Wallet className="h-5 w-5 text-muted-foreground" />
          </div>
          <div className="space-y-1">
            <h1 className="font-medium">Financeiro ainda não está disponível</h1>
            <p className="text-sm text-muted-foreground">
              Estamos revisando essa parte do VIU com calma antes de abrir para todo mundo.
              Seus projetos e artes seguem funcionando normalmente.
            </p>
          </div>
          <Button asChild size="sm" variant="outline" className="mt-1">
            <Link href="/dashboard">Voltar ao dashboard</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
