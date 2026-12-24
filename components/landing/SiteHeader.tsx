'use client'

import Link from 'next/link'
import Logo from '@/components/atoms/Logo'
import StickerButton from '@/components/atoms/StickerButton'
import TemaMascoteToggle from '@/components/viewer/TemaMascoteToggle'
import { useAuth } from '@/contexts/AuthContext'

/**
 * Barra fina tcholinha: logo com faísca, toggle das meninas e CTA adesivo.
 * Enquanto o `/auth/me` responde, o lado direito vira espaço reservado da
 * mesma altura — a landing não pisca deslogada nem pula de layout.
 */
export default function SiteHeader() {
  const { user, signOut, loading } = useAuth()
  const autenticado = !!user

  return (
    <header className="sticky top-0 z-40 border-b-2 border-dashed border-stitch/60 bg-background/85 backdrop-blur-xl">
      <div className="mx-auto flex h-[4.5rem] max-w-6xl items-center justify-between gap-2 px-5 sm:px-6">
        <Link href="/" className="flex items-center" aria-label="VIU — página inicial">
          <Logo width={72} />
        </Link>

        <nav className="flex items-center gap-2" aria-label="Acesso à conta">
          <TemaMascoteToggle className="hidden sm:inline-flex" />
          <TemaMascoteToggle compacto className="sm:hidden" />
          {loading ? (
            <div className="h-9 w-32" aria-hidden />
          ) : autenticado ? (
            <>
              <StickerButton tone="ghost" size="sm" onClick={signOut}>
                Sair
              </StickerButton>
              <StickerButton tone="pink" size="sm" asChild>
                <Link href="/dashboard">Ir para o dashboard</Link>
              </StickerButton>
            </>
          ) : (
            <>
              <StickerButton tone="ghost" size="sm" asChild>
                <Link href="/login">Entrar</Link>
              </StickerButton>
              <StickerButton tone="pink" size="sm" asChild>
                <Link href="/cadastro">Criar conta</Link>
              </StickerButton>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}
