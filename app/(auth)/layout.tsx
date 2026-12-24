import Link from 'next/link';
import Logo from '@/components/atoms/Logo';
import Sparkle from '@/components/atoms/Sparkle';
import TemaMascoteToggle from '@/components/viewer/TemaMascoteToggle';
import { CookieConsent } from '@/components/layout/CookieConsent';

export const dynamic = 'force-dynamic'; // força render dinâmico
export const revalidate = 0;            // não revalida (sem SSG)
export const fetchCache = 'default-no-store';

/**
 * A casca tcholinha das telas de entrada: marca com faísca como caminho de
 * volta pra home, toggle das meninas (Winkie claro / Abigail escuro) e
 * papel quadriculado pastel ao fundo. Sem "Entrar"/"Criar conta" no topo —
 * um deles apontaria pra página atual e o outro competiria com o botão do
 * formulário, que continua sendo o único cheio da tela.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="relative z-10 border-b-2 border-dashed border-stitch/60 bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Link
            href="/"
            className="flex items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            aria-label="VIU — página inicial"
          >
            <Logo width={68} />
          </Link>
          <TemaMascoteToggle />
        </div>
      </header>

      <main className="paper-grid relative flex flex-1 items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_12%_12%,color-mix(in_srgb,var(--lilac)_45%,transparent),transparent_34%),radial-gradient(circle_at_88%_82%,color-mix(in_srgb,var(--pink)_42%,transparent),transparent_36%)] px-4 py-10">
        <Sparkle className="absolute left-[8%] top-14 size-5 rotate-12 opacity-70" />
        <Sparkle className="absolute bottom-16 right-[10%] size-4 -rotate-12 opacity-60" />
        <div className="relative z-10 mx-auto flex w-full max-w-6xl justify-center">{children}</div>
      </main>

      <CookieConsent />

      <footer className="border-t-2 border-dashed border-stitch/50">
        <div className="mx-auto flex h-14 max-w-6xl flex-wrap items-center justify-between gap-x-4 px-6 text-xs font-semibold text-muted-foreground">
          <span>© {new Date().getFullYear()} VIU</span>
          <Link href="/termos" className="underline-offset-4 hover:underline">
            Termos de uso
          </Link>
        </div>
      </footer>
    </div>
  );
}
