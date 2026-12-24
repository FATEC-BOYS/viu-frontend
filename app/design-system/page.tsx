"use client";

/**
 * Styleguide vivo do design system tcholinha.
 * Rota interna, fora da navegação: /design-system
 * Claro = Winkie, escuro = Abigail (botão no topo).
 */
import { useTheme } from "next-themes";
import { Logo, Mascot, Sparkle, StatusPill, StickerButton, StitchedCard, StitchedInput } from "@/components/atoms";
import { EmptyState, MascotMessage, ProjectCard, StatusPillGroup } from "@/components/molecules";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

const CORES: { nome: string; classe: string; token: string }[] = [
  { nome: "Lilás", classe: "bg-lilac", token: "--lilac" },
  { nome: "Lilás suave", classe: "bg-lilac-soft", token: "--lilac-soft" },
  { nome: "Lilás fundo", classe: "bg-lilac-deep", token: "--lilac-deep" },
  { nome: "Rosa", classe: "bg-pink", token: "--pink" },
  { nome: "Rosa suave", classe: "bg-pink-soft", token: "--pink-soft" },
  { nome: "Rosa fundo", classe: "bg-pink-deep", token: "--pink-deep" },
  { nome: "Menta", classe: "bg-mint", token: "--mint" },
  { nome: "Menta suave", classe: "bg-mint-soft", token: "--mint-soft" },
  { nome: "Menta fundo", classe: "bg-mint-deep", token: "--mint-deep" },
  { nome: "Manteiga", classe: "bg-butter", token: "--butter" },
  { nome: "Manteiga suave", classe: "bg-butter-soft", token: "--butter-soft" },
  { nome: "Céu", classe: "bg-sky", token: "--sky" },
  { nome: "Tinta ameixa", classe: "bg-ink", token: "--ink" },
  { nome: "Papel", classe: "bg-paper border border-border", token: "--paper" },
  { nome: "Canvas da arte (neutro!)", classe: "bg-canvas", token: "--canvas" },
];

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="flex items-center gap-2 font-display text-2xl font-semibold">
        <Sparkle /> {titulo}
      </h2>
      {children}
    </section>
  );
}

export default function DesignSystemPage() {
  const { resolvedTheme, setTheme } = useTheme();
  const escuro = resolvedTheme === "dark";
  return (
    <main className="mx-auto w-full max-w-5xl space-y-12 px-5 py-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <Logo width={120} />
          <h1 className="font-display text-4xl font-semibold">Design system tcholinha ♡</h1>
          <p className="max-w-xl font-semibold text-muted-foreground">
            Tokens, átomos e moléculas. Claro é a Winkie, escuro é a Abigail.
            O canvas da arte continua neutro nos dois.
          </p>
        </div>
        <StickerButton tone={escuro ? "lilac" : "pink"} size="lg" onClick={() => setTheme(escuro ? "light" : "dark")}>
          {escuro ? "☀️ modo Winkie" : "🌙 modo Abigail"}
        </StickerButton>
      </header>

      <Secao titulo="Mascotes">
        <div className="flex flex-wrap items-end gap-6">
          {(["oi", "coracao", "festa", "dormindo", "arte"] as const).map((pose) => (
            <figure key={pose} className="text-center">
              <Mascot pose={pose} size={120} />
              <figcaption className="mt-1 text-xs font-extrabold text-muted-foreground">{pose}</figcaption>
            </figure>
          ))}
        </div>
        <MascotMessage pose="oi" title="Oi de novo! ♡">
          Suas artes tavam com saudade.
        </MascotMessage>
      </Secao>

      <Secao titulo="Cores (tokens)">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
          {CORES.map((c) => (
            <div key={c.token} className="space-y-1.5">
              <div className={`h-16 rounded-3xl shadow-sticker-sm ${c.classe}`} />
              <p className="text-sm font-extrabold leading-tight">{c.nome}</p>
              <p className="text-xs font-semibold text-muted-foreground">{c.token}</p>
            </div>
          ))}
        </div>
      </Secao>

      <Secao titulo="Tipografia">
        <div className="space-y-1">
          <p className="font-display text-5xl font-semibold">Mandou a arte. Viu? Aprovou.</p>
          <p className="font-display text-2xl font-medium">Fredoka nos títulos</p>
          <p className="max-w-2xl font-semibold text-muted-foreground">
            Nunito no corpo: texto corrido, botões e formulários. Inter e
            Bricolage Grotesque seguem como fallback.
          </p>
        </div>
      </Secao>

      <Secao titulo="Átomos">
        <div className="flex flex-wrap items-center gap-4">
          <StickerButton tone="pink" size="lg">✓ Amei, aprovado!</StickerButton>
          <StickerButton tone="mint" size="lg">Pedir um ajuste</StickerButton>
          <StickerButton tone="lilac">Novo projeto</StickerButton>
          <StickerButton tone="ghost">Cancelar</StickerButton>
          <Button>Botão padrão (re-vestido)</Button>
          <Button variant="outline">Outline</Button>
        </div>
        <StatusPillGroup />
        <div className="flex flex-wrap gap-2">
          <Badge>Badge</Badge>
          <Badge variant="secondary">Secundário</Badge>
          <StatusPill status="aprovado" />
        </div>
        <div className="grid max-w-md gap-3">
          <StitchedInput placeholder="Nome do projeto…" aria-label="Nome do projeto" />
          <StitchedInput type="email" placeholder="seu@email.com" aria-label="E-mail" />
        </div>
        <div className="max-w-md space-y-1.5">
          <p className="text-xs font-extrabold text-muted-foreground">2 de 3 aprovadas</p>
          <Progress value={67} aria-label="2 de 3 aprovadas" />
        </div>
      </Secao>

      <Secao titulo="Moléculas">
        <div className="grid gap-5 md:grid-cols-3">
          <ProjectCard title="Cartão de agradecimento" client="Granulee" status="aguardando" progress={50} progressLabel="1 de 2 aprovadas" deadline="prazo sex" washi />
          <ProjectCard title="Cartão frente e verso" client="Ale Maia Ateliê" status="fazendo" progress={33} progressLabel="1 de 3 aprovadas" />
          <ProjectCard title="Tag com fio" client="Ateliê Fio de Luxo" status="planejando" />
        </div>
        <EmptyState actionLabel="Criar primeiro projeto" onAction={() => {}} />
      </Secao>

      <Secao titulo="Canvas da arte">
        <StitchedCard className="px-6 py-5">
          <CardHeader className="px-0 pt-0">
            <CardTitle>Chrome fofo, canvas calmo</CardTitle>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            <div className="grid h-44 place-items-center rounded-2xl bg-canvas">
              <span className="rounded-full bg-paper px-4 py-1.5 text-sm font-extrabold text-ink shadow-sticker-sm">
                arte do cliente aqui, sem cor ao redor ♡
              </span>
            </div>
          </CardContent>
        </StitchedCard>
        <Card>
          <CardContent className="pt-6 font-semibold text-muted-foreground">
            Card comum das telas atuais, já re-vestido pelos tokens.
          </CardContent>
        </Card>
      </Secao>
    </main>
  );
}
