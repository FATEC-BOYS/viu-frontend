/**
 * URLs públicas do app, resolvidas num lugar só.
 *
 * Antes cada módulo lia `process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'`
 * por conta própria. Em produção, esquecer a variável não quebrava nada de
 * forma visível: o bundle publicado passava a chamar `localhost:3001` no
 * navegador de quem visitava — login "não funciona", sem nenhum erro de
 * configuração em lugar nenhum. Fallback silencioso para localhost em
 * produção é exatamente o tipo de falha que parece bug do usuário.
 *
 * Agora: em desenvolvimento o padrão local continua (é como se trabalha);
 * em produção a ausência é erro explícito de configuração, na hora de
 * carregar o módulo/build, com a variável nomeada. O CI já injeta uma URL
 * dummy no build, então nada muda para ele.
 */

function normalizarUrlPublica(valor: string, variavel: string): string {
  const bruto = valor.trim()
  let url: URL
  try {
    url = new URL(bruto)
  } catch {
    throw new Error(
      `[config] ${variavel} não é uma URL válida: ${JSON.stringify(bruto)}. ` +
        'Use algo como https://api.exemplo.com.br (sem caminho de rota).',
    )
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`[config] ${variavel} precisa ser http(s), recebido: ${url.protocol}`)
  }
  if (url.username || url.password) {
    throw new Error(`[config] ${variavel} não pode conter credenciais na URL.`)
  }
  if (url.search || url.hash) {
    throw new Error(`[config] ${variavel} não pode conter query string nem fragmento.`)
  }
  // Sem barra final: quem concatena `${BASE_URL}/auth/login` geraria `//auth`.
  return bruto.replace(/\/+$/, '')
}

/**
 * URL da API. `nodeEnv` é parâmetro (e não leitura direta) para o resolver
 * ser testável sem mexer no ambiente do processo.
 */
export function resolverUrlApi(
  valor: string | undefined,
  nodeEnv: string | undefined,
): string {
  if (valor && valor.trim() !== '') return normalizarUrlPublica(valor, 'NEXT_PUBLIC_API_URL')
  if (nodeEnv === 'production') {
    throw new Error(
      '[config] NEXT_PUBLIC_API_URL não definida em produção. ' +
        'Sem ela o app chamaria localhost no navegador do visitante. ' +
        'Defina a URL pública da API no ambiente de deploy e refaça o build.',
    )
  }
  return 'http://localhost:3001'
}

/**
 * URL pública deste app (links absolutos, Origin das chamadas server-side).
 *
 * Nome canônico: `NEXT_PUBLIC_APP_URL`. `NEXT_PUBLIC_SITE_URL` era o nome que
 * só `lib/baseUrl.ts` conhecia — quem configurasse um deles achava que tinha
 * configurado o app inteiro. O antigo continua aceito como compatibilidade,
 * mas o canônico tem precedência quando os dois existem.
 *
 * Devolve `null` em produção sem nenhuma das variáveis (e sem VERCEL_URL):
 * no navegador quem chama usa `window.location.origin`, que é sempre certo;
 * no servidor, quem precisa da origem falha explicitamente ao usar, em vez
 * de mandar `Origin: http://localhost:3000` para a API publicada — origem
 * que o CORS do backend recusaria sem dizer por quê na tela.
 */
export function resolverUrlApp(opcoes: {
  appUrl?: string
  siteUrl?: string
  vercelUrl?: string
  nodeEnv?: string
}): string | null {
  const { appUrl, siteUrl, vercelUrl, nodeEnv } = opcoes
  if (appUrl && appUrl.trim() !== '') return normalizarUrlPublica(appUrl, 'NEXT_PUBLIC_APP_URL')
  if (siteUrl && siteUrl.trim() !== '') return normalizarUrlPublica(siteUrl, 'NEXT_PUBLIC_SITE_URL')
  if (vercelUrl && vercelUrl.trim() !== '') {
    return normalizarUrlPublica(`https://${vercelUrl.trim()}`, 'VERCEL_URL')
  }
  if (nodeEnv === 'production') return null
  return 'http://localhost:3000'
}

/*
 * As leituras abaixo precisam ser literais `process.env.NEXT_PUBLIC_*`:
 * é essa forma que o Next substitui no bundle do navegador. Passar o objeto
 * `process.env` inteiro para uma função não embute nada no cliente.
 */
export const API_URL = resolverUrlApi(
  process.env.NEXT_PUBLIC_API_URL,
  process.env.NODE_ENV,
)

export const APP_URL_CONFIGURADA = resolverUrlApp({
  appUrl: process.env.NEXT_PUBLIC_APP_URL,
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
  vercelUrl: process.env.VERCEL_URL,
  nodeEnv: process.env.NODE_ENV,
})

/** Origem pública do app: configurada, ou a do navegador quando houver. */
export function urlPublicaDoApp(): string {
  if (APP_URL_CONFIGURADA) return APP_URL_CONFIGURADA
  if (typeof window !== 'undefined') return window.location.origin
  throw new Error(
    '[config] NEXT_PUBLIC_APP_URL não definida em produção e não há navegador ' +
      'para inferir a origem. Defina a URL pública do app no ambiente de deploy.',
  )
}
