# VIU — design system tcholinha

Base criada em 2026-12-24 a partir do protótipo aprovado pela Alessandra.
Estratégia: **tokens primeiro, substituição tela a tela depois.** Os tokens
semânticos re-vestem as telas atuais sozinhos; os átomos/moléculas novos são
para montar cada tela de novo, uma por vez, sem pressa.

Veja tudo ao vivo em **`/design-system`** (rota interna, fora da navegação),
com botão claro/escuro no topo.

## Temas e mascotes

- **Claro = Winkie** (bulldog branca). **Escuro = Abigail** (pretinha,
  manchinha branca no peito, sem o olho esquerdo — a piscadinha eterna).
- Tema é a classe `.dark` do `next-themes` (convenção que já existia).
- A mascote troca só por CSS (`dark:hidden` / `hidden dark:block` no átomo
  `Mascot`), sem JS e sem piscar na hidratação.
- Poses em `public/{winkie,abigail}-{oi,coracao,festa,dormindo,arte}.webp`.

## Tokens (`app/globals.css`)

Duas camadas:

1. **Marca** — os nomes do protótipo: `--ink`, `--ink-soft`, `--paper`,
   `--lilac`/`-soft`/`-deep`, `--pink`/`-soft`/`-deep`, `--mint`/`-soft`/`-deep`,
   `--butter`/`-soft`/`-deep`, `--sky`/`-soft`, `--spark`, `--stitch`,
   `--washi`, `--sticker-outline`, `--shadow-sticker(-sm)`, `--shadow-card`.
   Viram utilitários Tailwind (`bg-lilac`, `text-ink`, `shadow-sticker`…).
2. **Semânticos shadcn** — `--background`, `--card`, `--primary`, `--muted`,
   `--border`, `--ring`, `--sidebar-*` etc. apontam para a paleta nova.
   É isso que re-veste as telas existentes sem tocar nelas.

Aliases antigos (`--pastel-lavanda/menta/pessego/algodao/azul`) continuam
existindo, apontando para a paleta nova, para nada quebrar.

- **Raio:** `--radius: 1.625rem` (26px, o card do protótipo). Botões e badges
  são pill (`rounded-full`).
- **Fontes:** Fredoka (`--font-display`, títulos) + Nunito (`--font-sans`,
  corpo), via Fontsource local, como Inter/Bricolage — build sem depender do Google. Inter e Bricolage Grotesque seguem
  carregadas como fallback.
- **Primário:** `--primary` é um rosa aprofundado para passar em contraste AA
  com texto; o rosa vivo do protótipo fica em `--pink-deep`/`--spark`, para
  preenchimento e adesivo.

### A regra que não muda: canvas neutro

`--canvas` é cinza neutro (croma zero) nos dois temas. É o fundo onde a arte
do cliente é julgada; cor saturada ao redor contamina a percepção da peça.
**Chrome fofo, canvas calmo.** Nunca coloque pastel encostando na arte.

## Atomic design

```
components/
  ui/         primitivos shadcn re-vestidos (button, badge, input, card, progress)
  atoms/      Sparkle, WashiTape, Mascot, Logo, StickerButton, StatusPill,
              StitchedInput, StitchedCard
  molecules/  StatusPillGroup, MascotMessage, EmptyState, ProjectCard
  (organisms: a sidebar mora em components/layout/Sidebar, re-vestida)
```

- Átomo não sabe de regra de negócio; recebe props e desenha.
- Molécula combina átomos, ainda apresentacional (dados por props).
- `components/molecules/ProjectCard` é a versão do design system; a tela de
  projetos ainda usa `components/projetos/ProjectCard` (com dados reais).
  Na substituição, a tela passa a montar a molécula.

## Como substituir uma tela depois

1. Abra a tela e liste o que ela usa de `components/ui` — já está re-vestido.
2. Troque botões de ação por `StickerButton` (tom: `pink` aprovação,
   `mint` confirmar, `lilac` ação principal, `ghost` cancelar).
3. Status de projeto vira `StatusPill` (`planejando` manteiga, `fazendo`
   menta, `aguardando` lilás, `aprovado` rosa).
4. Cards ganham `StitchedCard` (costura tracejada; `washi` só em destaque,
   um por tela no máximo).
5. Estado vazio vira `molecules/EmptyState` (mascote dormindo).
6. Mascote aparece em comemoração, vazio e boas-vindas — não em tela densa
   de trabalho nem encostando na arte.
7. Confira claro **e** escuro, e rode `npm run typecheck && npm test`.

Ordem sugerida: tela do cliente (link de aprovação) → dashboard → projeto →
landing/login. Financeiro/admin: identidade tcholinha completa também
(decisão da Alessandra em 2026-12-25, substituindo o "só tokens, sem
mascote") — mascote em boas-vindas/vazio, mantendo a densidade de leitura
que tela admin precisa.

Progresso: tela do cliente ✅ (2026-12-24) · dashboard ✅ (2026-12-24,
sidebar com ícones-adesivo/card da mascote/toggle, saudação, stats pastel,
grade de projetos com a molécula `ProjectCard`) · projeto ✅ (2026-12-24,
header com mascote/cliente, abas pill, visão geral costurada, artes com
status/versão em adesivo, gaveta de revisão com canvas neutro e feedbacks
em balão, painel de aprovação) · landing/login ✅ (2026-12-24,
"Mandou a arte. Viu? Aprovou.", caderno com argolas e canvas neutro,
passos costurados, login dividido com mascote acenando, casca de auth com
logo/toggle; cadastro/recuperar/reset/verificar-email/recusar re-vestidos
com card costurado e botão-adesivo). Ordem completa. Restante: financeiro/
admin só tokens (como previsto) e a decisão de merge/PR, que é da Alessandra.

## Faz / não faz

- ✅ Pastel, costura tracejada, washi, adesivo glossy com contorno branco.
- ✅ Fredoka em título, Nunito no resto. Copy calorosa, pt-BR direto.
- ✅ Winkie no claro, Abigail no escuro, sempre.
- ❌ Cor saturada encostando na arte sendo avaliada.
- ❌ Mascote competindo com a arte sendo avaliada.
- ❌ Hex solto em componente novo: se a cor não é token, crie o token.
- ❌ Voltar ao laranja queimado antigo ou ao cinza SaaS.
