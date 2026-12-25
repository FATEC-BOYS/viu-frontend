'use client'

import { useAuth } from '@/contexts/AuthContext'
import { Loader2, ShieldAlert } from 'lucide-react'
import Link from 'next/link'
import Mascot from '@/components/atoms/Mascot'
import StickerButton from '@/components/atoms/StickerButton'
import StitchedCard from '@/components/atoms/StitchedCard'
import PageShell from '@/components/layout/PageShell'
import { Badge } from '@/components/ui/badge'

/**
 * Barreira de papel para tudo sob /admin.
 *
 * Isto é conveniência de navegação, não segurança: o token vive no
 * localStorage e qualquer pessoa pode editá-lo. Quem protege de verdade é o
 * requireRole('ADMIN') do backend, que continua respondendo 403 mesmo se
 * alguém chegar nestas telas.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <PageShell className="max-w-3xl">
        <div className="grid place-items-center py-16 text-center">
          {/* Winkie no claro, Abigail no escuro — a troca é só CSS. */}
          <Mascot pose="oi" size={110} decorative />
          <p className="mt-3 flex items-center gap-2 font-display text-sm font-semibold text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-lilac-deep" />
            Carregando…
          </p>
        </div>
      </PageShell>
    )
  }

  if (user?.tipo !== 'ADMIN') {
    return (
      <PageShell className="max-w-3xl">
        <StitchedCard washi className="gap-0 px-6 py-10 text-center">
          <div className="mx-auto grid max-w-sm place-items-center">
            <Mascot pose="arte" size={130} decorative />
            <Badge variant="butter" className="mt-3">
              <ShieldAlert />
              Só para administradores
            </Badge>
            <h1 className="mt-3 font-display text-2xl font-semibold">Área restrita</h1>
            <p className="mt-1 text-sm font-semibold text-muted-foreground">
              Esta parte do VIU é só para administradores.
            </p>
            <StickerButton asChild tone="lilac" size="sm" className="mt-5">
              <Link href="/dashboard">Voltar ao dashboard</Link>
            </StickerButton>
          </div>
        </StitchedCard>
      </PageShell>
    )
  }

  return <>{children}</>
}
