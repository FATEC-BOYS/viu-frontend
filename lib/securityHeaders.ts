/**
 * Headers de segurança do Next (aplicados em `next.config.ts`).
 *
 * A CSP aqui é a mais fechada que não quebra o que o app realmente usa —
 * inventário feito no código, não copiado de template:
 *
 * - scripts: o próprio Next injeta scripts inline de hidratação/RSC, então
 *   sem nonce (que exigiria middleware e renderização dinâmica em tudo)
 *   `'unsafe-inline'` é o preço; `'unsafe-eval'` só em dev (HMR do Next).
 *   Externos: Cloudflare Web Analytics (app/layout.tsx, produção) e
 *   Turnstile do cadastro (components/auth/CaptchaTurnstile.tsx).
 * - fontes: locais via next/font (@fontsource no lockfile) — `'self'`.
 * - imagens/mídia: artes e avatares vêm por URL assinada (R2 e afins),
 *   previews locais são blob:/data: — por isso `https:` nessas duas.
 * - connect: a API (origem derivada de NEXT_PUBLIC_API_URL), o beacon do
 *   analytics e o Turnstile. Em dev, o websocket do HMR.
 * - frame: Turnstile e o preview de arte/PDF em iframe
 *   (components/artes/ArteQuickLookSheet.tsx, URL assinada https/blob).
 * - frame-ancestors 'none': nada no produto embute o app em iframe de
 *   terceiro; link compartilhado é página, não embed.
 * - form-action 'self': nenhum formulário posta para fora; checkout do
 *   Mercado Pago abre por window.open com a URL que a API devolve.
 *
 * O que ela NÃO faz: com `'unsafe-inline'` em script-src, ela não é a
 * defesa principal contra XSS — é contenção (exfiltração para origem
 * arbitrária, embed, object, base hijack). A defesa de sessão continua
 * sendo o cookie HttpOnly.
 */

export interface CabecalhoDeSeguranca {
  key: string
  value: string
}

function origemDe(url: string): string {
  try {
    return new URL(url).origin
  } catch {
    return ''
  }
}

export function montarCabecalhosDeSeguranca(opcoes: {
  apiUrl: string
  producao: boolean
}): CabecalhoDeSeguranca[] {
  const { apiUrl, producao } = opcoes
  const origemApi = origemDe(apiUrl)

  const scriptSrc = [
    "'self'",
    "'unsafe-inline'",
    ...(producao ? [] : ["'unsafe-eval'"]),
    'https://static.cloudflareinsights.com',
    'https://challenges.cloudflare.com',
  ]
  const connectSrc = [
    "'self'",
    ...(origemApi ? [origemApi] : []),
    'https://cloudflareinsights.com',
    'https://challenges.cloudflare.com',
    ...(producao ? [] : ['ws:', 'wss:']),
  ]

  const csp = [
    "default-src 'self'",
    `script-src ${scriptSrc.join(' ')}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "media-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src ${connectSrc.join(' ')}`,
    "frame-src 'self' blob: data: https://challenges.cloudflare.com https:",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(producao ? ['upgrade-insecure-requests'] : []),
  ].join('; ')

  const cabecalhos: CabecalhoDeSeguranca[] = [
    { key: 'Content-Security-Policy', value: csp },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'X-Frame-Options', value: 'DENY' },
    // Links de verificação/reset carregam token na query: a origem pode
    // viajar para fora, o caminho+query não.
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    {
      key: 'Permissions-Policy',
      // Microfone é do comentário de voz (useAudioRecorder); o resto o app
      // não usa e não precisa oferecer a script nenhum.
      value: 'camera=(), geolocation=(), microphone=(self), payment=(), usb=()',
    },
    { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  ]

  if (producao) {
    // Sem preload: entrar na lista de preload é decisão de domínio, não de
    // código, e sair dela é lento. includeSubDomains vale para o host que
    // serve o app (viu.sansadigital.com.br), não para o domínio inteiro.
    cabecalhos.push({
      key: 'Strict-Transport-Security',
      value: 'max-age=63072000; includeSubDomains',
    })
  }

  return cabecalhos
}
