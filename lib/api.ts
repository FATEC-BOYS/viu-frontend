import { API_URL } from './config'
import { respostaPaginadaSchema, respostaSessaoSchema } from './schemas'

/* Exportado porque o download de arquivo não passa por `api.get`: ele precisa
   do corpo cru (CSV), não de JSON. A resolução (e a falha explícita em
   produção sem a variável) mora em lib/config.ts. */
export const BASE_URL = API_URL

/**
 * Cliente HTTP do backend.
 *
 * A sessão vive em cookie HttpOnly: o navegador anexa o cookie sozinho quando
 * a requisição vai com `credentials: 'include'`, e o JavaScript da página
 * nunca vê o token — que é o ponto de ter saído do localStorage.
 *
 * Aqui não há mais nada de token para ler, guardar ou injetar em header.
 */
const USER_KEY = 'viu_user'

/**
 * Só o perfil (nome, e-mail, tipo) fica no localStorage, para a interface não
 * piscar deslogada a cada carga. Não é credencial: quem manda é o cookie, e
 * apagar isto não derruba a sessão nem mantê-lo a sustenta.
 */
export function temSessao(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return Boolean(localStorage.getItem(USER_KEY))
  } catch {
    return false
  }
}

/**
 * Perfil em cache, para a interface saber quem está olhando sem uma ida ao
 * servidor. Nunca é autoridade: quem decide continua sendo o backend — aqui
 * isso só evita oferecer um botão que ia voltar 403.
 */
export function perfilEmCache(): { id: string; nome?: string; email?: string } | null {
  if (typeof window === 'undefined') return null
  try {
    const bruto = localStorage.getItem(USER_KEY)
    if (!bruto) return null
    const perfil = JSON.parse(bruto)
    return typeof perfil?.id === 'string' ? perfil : null
  } catch {
    return null
  }
}

/**
 * O que o servidor respondeu quando pedimos para renovar a sessão.
 *
 * A distinção importa porque tratar os dois casos como um só é o que derruba
 * quem não devia cair: `sem-sessao` é o servidor dizendo "não há sessão
 * válida", e aí o login é o destino certo; `indisponivel` é não ter conseguido
 * perguntar — rede caiu, 5xx, cota estourada —, e nesse caso a sessão pode
 * estar perfeitamente boa.
 */
export type ResultadoRefresh = 'ok' | 'sem-sessao' | 'indisponivel'

let isRefreshing = false
let refreshQueue: Array<(resultado: ResultadoRefresh) => void> = []

/**
 * O que a última renovação disse, por alguns segundos.
 *
 * Renovar ROTACIONA a sessão no servidor: a anterior morre na hora. Numa onda
 * de 401 isso vira corrida. A primeira renovação troca o cookie; uma
 * requisição que ainda viajava com o token antigo volta 401, pede OUTRA
 * renovação, e essa segunda rotação mata a sessão que a primeira acabou de
 * criar. Quem estivesse com o token do meio toma 401 sem ter mais para onde
 * apelar e cai no login. Medido: duas rotações na mesma onda, as duas
 * respondendo 200, e a pessoa deslogada mesmo assim — intermitente, que é
 * exatamente a cara de "deslogada do nada".
 *
 * Por isso um sucesso recente responde "ok" sem ir à rede: o cookie novo já
 * está no navegador, e o certo é repetir a requisição, não rotacionar de novo.
 *
 * Os vereditos negativos valem pelo mesmo motivo, do outro lado. Quando a
 * sessão acabou de verdade, insistir não a traz de volta: medido numa onda,
 * sete idas ao `/auth/refresh` depois da primeira recusa, queimando a cota até
 * virar 429 — e atrás de um proxy essa cota é compartilhada com todo mundo.
 */
const MEMORIA_MS = 2000
let ultimaRenovacao: { em: number; resultado: ResultadoRefresh } | null = null

/**
 * Esquece o que a última renovação disse.
 *
 * Existe para os testes, e só. A memória é estado de módulo com janela de
 * alguns segundos, e uma suíte roda muito mais rápido que isso: sem zerar,
 * o veredito de um teste decide o seguinte — foi assim que sete testes
 * quebraram de uma vez quando a memória passou a guardar também o sucesso.
 * Em produção ninguém chama isto; a janela expira sozinha.
 */
export function esquecerRenovacao(): void {
  ultimaRenovacao = null
}

function memoriaDaRenovacao(): ResultadoRefresh | null {
  if (!ultimaRenovacao) return null
  return Date.now() - ultimaRenovacao.em < MEMORIA_MS ? ultimaRenovacao.resultado : null
}

/**
 * Qualquer resposta boa desmente um veredito negativo: a sessão responde,
 * afinal. É isso que impede a lembrança de "não há sessão" de atravessar um
 * login e derrubar a sessão seguinte — medido, quando ela atravessava: 40
 * requisições com 401 e nenhuma ida ao `/auth/refresh`, com a pessoa caindo no
 * login logo depois de entrar.
 *
 * Um sucesso ela não desmente. "Acabei de rotacionar" continua verdade, e é
 * justamente o que impede a segunda rotação da mesma onda.
 */
function sessaoRespondeu(): void {
  if (ultimaRenovacao && ultimaRenovacao.resultado !== 'ok') ultimaRenovacao = null
}

/*
 * Prazo máximo de cada ida à rede.
 *
 * Sem timeout, um servidor que aceita a conexão e nunca responde deixava a
 * tela em "Entrando..." para sempre — indistinguível de login quebrado, e
 * sem nenhuma saída além de fechar a aba. O prazo é generoso para não
 * punir rede lenta: 30s para JSON, mais para upload/download de arquivo.
 * Quem chama pode passar `signal` (cancelamento de verdade, ex.: sair da
 * tela) e/ou `timeoutMs` próprio nas opções da requisição.
 */
export const TIMEOUT_PADRAO_MS = 30_000
export const TIMEOUT_UPLOAD_MS = 5 * 60_000
const TIMEOUT_REFRESH_MS = 15_000

interface SinalComPrazo {
  signal: AbortSignal
  limpar: () => void
  expirou: () => boolean
  canceladoPeloChamador: () => boolean
}

function sinalComTimeout(
  signalExterno: AbortSignal | undefined,
  timeoutMs: number,
): SinalComPrazo {
  const controlador = new AbortController()
  let expirou = false
  let cancelado = false

  const aoAbortarExterno = () => {
    cancelado = true
    controlador.abort(signalExterno?.reason)
  }
  if (signalExterno) {
    if (signalExterno.aborted) aoAbortarExterno()
    else signalExterno.addEventListener('abort', aoAbortarExterno, { once: true })
  }

  const timer =
    timeoutMs > 0 && Number.isFinite(timeoutMs)
      ? setTimeout(() => {
          expirou = true
          controlador.abort(new Error('timeout'))
        }, timeoutMs)
      : undefined

  return {
    signal: controlador.signal,
    limpar: () => {
      if (timer !== undefined) clearTimeout(timer)
      signalExterno?.removeEventListener('abort', aoAbortarExterno)
    },
    expirou: () => expirou,
    canceladoPeloChamador: () => cancelado,
  }
}

/**
 * `fetch` cru com prazo, para os poucos chamadores que não passam pelo
 * cliente JSON (download de CSV, convite público, preview). Devolve a
 * `Response` como veio; erro de rede/timeout/cancelamento rejeita.
 */
export async function fetchComTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs: number = TIMEOUT_PADRAO_MS,
): Promise<Response> {
  const prazo = sinalComTimeout(init.signal ?? undefined, timeoutMs)
  try {
    return await fetch(url, { ...init, signal: prazo.signal })
  } finally {
    prazo.limpar()
  }
}

/**
 * Renova a sessão. O refresh token vem do cookie.
 *
 * Chamadas simultâneas que tomam 401 juntas compartilham a mesma renovação:
 * cada refresh rotaciona a sessão no servidor, então duas em paralelo
 * derrubariam uma à outra.
 */
async function tryRefresh(): Promise<ResultadoRefresh> {
  const lembrada = memoriaDaRenovacao()
  if (lembrada) return lembrada

  if (isRefreshing) {
    return new Promise((resolve) => { refreshQueue.push(resolve) })
  }

  isRefreshing = true
  try {
    const renovar = async (): Promise<Response> => {
      return fetchComTimeout(`${BASE_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      // O corpo vazio é obrigatório, e a falta dele era o bug: o Fastify
      // recusa `Content-Type: application/json` sem corpo com 400 ("Body
      // cannot be empty") antes de a rota rodar. A renovação nunca acontecia,
      // e o 400 era lido aqui como "sua sessão acabou" — era isso que
      // deslogava quem estava logado, sem aviso e sem motivo.
      body: '{}',
    }, TIMEOUT_REFRESH_MS)
    }
    // O mutex do módulo só protege uma aba. O navegador compartilha os cookies
    // entre abas: conferir /me dentro do lock evita rotacionar uma sessão que
    // outra aba acabou de renovar enquanto esta aguardava.
    // O prazo vale também para a espera pelo lock: uma aba travada segurando
    // o lock não pode pendurar as outras para sempre — estourado o prazo, o
    // desfecho é 'indisponivel' (não desloga ninguém), como rede caída.
    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
    const res = locks
      ? await locks.request(
          `viu-session:${BASE_URL}`,
          {
            signal:
              typeof AbortSignal !== 'undefined' &&
              typeof AbortSignal.timeout === 'function'
                ? AbortSignal.timeout(TIMEOUT_REFRESH_MS)
                : undefined,
          },
          async () => {
            const atual = await fetchComTimeout(
              `${BASE_URL}/auth/me`,
              { credentials: 'include', cache: 'no-store' },
              TIMEOUT_REFRESH_MS,
            )
            if (atual.status !== 401) return atual
            return renovar()
          },
        )
      : await renovar()

    let resultado: ResultadoRefresh
    if (res.ok) {
      const body: unknown = await res.json().catch(() => null)
      /*
       * 200 sem perfil válido não é sessão confirmada: pode ser outra coisa
       * respondendo no lugar da API (deploy errado, proxy). Tratar como
       * 'indisponivel' preserva o perfil em cache e não manda ninguém ao
       * login por um contrato quebrado — mas também não finge que renovou.
       * A exceção é a conferência /me dentro do lock, cujo corpo é o perfil
       * direto em `data`, sem `data.usuario`: ela não traz o que gravar e
       * o 200 dela já prova a sessão.
       */
      const sessao = respostaSessaoSchema.safeParse(body)
      if (sessao.success) {
        resultado = 'ok'
        try {
          localStorage.setItem(USER_KEY, JSON.stringify(sessao.data.data.usuario))
        } catch {
          // Modo privado ou storage cheio: perder o cache do perfil não impede
          // a sessão de funcionar.
        }
      } else if (
        body !== null &&
        typeof body === 'object' &&
        'data' in body &&
        (body as { data?: unknown }).data !== null &&
        typeof (body as { data?: unknown }).data === 'object' &&
        'id' in ((body as { data: object }).data)
      ) {
        // Resposta do /me (perfil em `data`): sessão viva, nada a gravar aqui
        // além do que o AuthContext já mantém.
        resultado = 'ok'
      } else {
        resultado = 'indisponivel'
      }
    } else if (res.status !== 401) {
      resultado = 'indisponivel'
    } else {
      resultado = 'sem-sessao'
      // Só aqui o perfil em cache deixou de valer. Apagá-lo quando o servidor
      // apenas não respondeu mostraria interface deslogada a quem tem sessão.
      try {
        localStorage.removeItem(USER_KEY)
      } catch {
        // Sem storage, só perdemos a hidratação otimista.
      }
    }

    ultimaRenovacao = { em: Date.now(), resultado }
    refreshQueue.forEach((cb) => cb(resultado))
    refreshQueue = []
    return resultado
  } catch {
    ultimaRenovacao = { em: Date.now(), resultado: 'indisponivel' }
    refreshQueue.forEach((cb) => cb('indisponivel'))
    refreshQueue = []
    return 'indisponivel'
  } finally {
    isRefreshing = false
  }
}

/**
 * Diante de um 401: tenta renovar e só manda para o login quando o servidor
 * disse que não há sessão. Devolve 'ok' quando vale repetir a requisição.
 *
 * Mora aqui, num lugar só, porque os quatro pontos que tratavam 401 —
 * requisição JSON, upload por fetch, upload por XHR e a sondagem de sessão —
 * decidiam cada um por si, e três deles mandavam para o login sem sequer
 * tentar renovar.
 */
async function renovarOuSair(redirecionar: boolean): Promise<ResultadoRefresh> {
  const resultado = await tryRefresh()
  if (resultado === 'sem-sessao' && redirecionar) irParaLogin()
  return resultado
}

/*
 * O status do erro conta POR QUE falhou, não só que falhou.
 *
 * Lançar 401 também quando o refresh apenas não respondeu faz todo mundo que
 * checa 401 ler "sessão expirada" — inclusive a sondagem do AuthContext, que
 * então apaga o perfil em cache no exato caso em que a sessão pode estar
 * perfeitamente boa: token de acesso vencido junto com um 5xx ou 429 na
 * renovação. 503 diz o que de fato aconteceu, e quem filtra por 401 passa a
 * acertar.
 */
function statusDe401(resultado: ResultadoRefresh): number {
  return resultado === "indisponivel" ? 503 : 401;
}

/** Mensagem honesta para cada motivo de 401. */
function mensagemDe401(resultado: ResultadoRefresh, doServidor?: string): string {
  if (resultado === 'indisponivel') {
    return 'Não foi possível confirmar sua sessão agora. Tente de novo em instantes.'
  }
  return doServidor ?? 'Sessão expirada. Faça login novamente.'
}

export interface ApiError extends Error {
  status: number
  body: unknown
  /** Motivo legível por máquina quando o status não basta (0 = sem resposta). */
  codigo?: 'REDE' | 'TIMEOUT' | 'CANCELADO' | 'RESPOSTA_INVALIDA'
  /**
   * Código de negócio que o backend mandou no corpo (`codigo`), quando mandou.
   *
   * Separado de `codigo` porque são vocabulários diferentes: aquele é nosso
   * (transporte), este é do servidor (regra) — `CONTA_SEM_SENHA`,
   * `CREDENCIAIS_INVALIDAS`, `EMAIL_EM_USO`. Sem expor isto, a tela que
   * precisa distinguir o caso teria que casar a FRASE da mensagem, e frase
   * é copy: muda a copy, quebra o comportamento.
   */
  codigoServidor?: string
  /** Segundos do header Retry-After, quando o servidor mandou (429/503). */
  retryAfterSegundos?: number
}

/**
 * Quando a validação recusa campo a campo, é isso que a pessoa precisa ler.
 *
 * O backend responde `{ message: 'Dados da requisição inválidos', errors: [{
 * field, message }] }`. A frase do topo é a mesma para qualquer recusa; a útil
 * — "CPF inválido", "Telefone inválido — use DDD + celular" — está em
 * `errors`. Como todo `toast.error(erro.message)` do app lia só o topo, a
 * pessoa recebia sempre "Dados da requisição inválidos" e tinha que adivinhar
 * qual campo corrigir.
 *
 * Aqui, e não em cada tela: o funil é um só, e corrigir em um lugar faz a
 * frase certa chegar em todas.
 */
function mensagemDeValidacao(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null
  const erros = (body as { errors?: unknown }).errors
  if (!Array.isArray(erros) || erros.length === 0) return null

  const frases = erros
    .map((e) => (e && typeof e === 'object' ? (e as { message?: unknown }).message : null))
    .filter((m): m is string => typeof m === 'string' && m.length > 0 && !CARA_DE_LOG.test(m))

  return frases.length > 0 ? frases.join(' · ') : null
}

/*
 * A mensagem que chega à tela é acionável, nunca técnica crua.
 *
 * O backend escreve mensagens de regra em pt-BR ("Valor mínimo de saque é
 * R$ 5,00") e essas devem atravessar. Mas um 500 pode trazer texto de
 * biblioteca ("PrismaClientKnownRequestError…", "Internal Server Error"),
 * e o fallback antigo era `Erro ${status}` — número de protocolo não diz
 * a ninguém o que fazer. Como toda tela exibe `erro.message` direto no
 * toast, o funil é aqui: 5xx vira frase honesta de servidor com problema,
 * mensagem com cara de log vira o fallback do status, e o corpo original
 * continua em `err.body` para quem depura.
 */
const CARA_DE_LOG =
  /prisma|sql|stack|internal server error|typeerror|referenceerror|failed to fetch|body cannot be empty|unexpected token|econnrefused|enotfound|\bundefined\b|\bnull\b/i

function mensagemAcionavel(mensagem: string, status: number, codigoServidor?: string): string {
  const limpa = mensagem?.trim()
  // Frase nossa, já acionável, com status 503 nosso (sessão não confirmada).
  if (limpa?.startsWith('Não foi possível confirmar sua sessão')) return limpa
  /*
   * Upload que não chegou ao armazenamento: o backend responde 503 com
   * código e frase própria ("o problema é nosso, não do seu arquivo").
   * Achatar isso no 5xx genérico escondia justamente a informação que
   * decide o próximo passo — tentar de novo em vez de trocar o arquivo.
   * Só atravessa com o código nosso e sem cara de log.
   */
  if (
    codigoServidor === 'ARMAZENAMENTO_INDISPONIVEL' &&
    limpa &&
    !CARA_DE_LOG.test(limpa)
  ) {
    return limpa
  }
  if (status >= 500) return 'O servidor está com problemas. Tente de novo em instantes.'
  if (!limpa || /^erro \d{3}$/i.test(limpa) || CARA_DE_LOG.test(limpa)) {
    if (status === 400) return 'Confira os dados e tente de novo.'
    if (status === 401) return 'Sessão expirada. Faça login novamente.'
    if (status === 403) return 'Você não tem permissão para esta ação.'
    if (status === 404) return 'Não encontramos o que você procura.'
    if (status === 413) return 'Arquivo grande demais. Envie um arquivo menor.'
    if (status === 409) return 'Isso mudou desde que a tela carregou. Recarregue e tente de novo.'
    if (status === 429) return 'Muitas tentativas em pouco tempo. Aguarde um instante e tente de novo.'
    return 'Não foi possível concluir agora. Tente de novo em instantes.'
  }
  return limpa
}

function erroDeApi(
  mensagem: string,
  status: number,
  body: unknown,
  extras?: Pick<ApiError, 'codigo' | 'retryAfterSegundos'>,
): ApiError {
  // Resposta em formato inesperado já nasce com frase própria e status 502
  // nosso, não do servidor — ela não passa pelo funil do 5xx.
  const bruta = mensagemDeValidacao(body) ?? mensagem
  const codigoServidor =
    body && typeof body === 'object'
      ? (body as { codigo?: unknown }).codigo
      : undefined
  const final =
    extras?.codigo === 'RESPOSTA_INVALIDA'
      ? bruta
      : mensagemAcionavel(
          bruta,
          status,
          typeof codigoServidor === 'string' ? codigoServidor : undefined,
        )
  const err = new Error(final) as ApiError
  err.status = status
  err.body = body
  if (typeof codigoServidor === 'string' && codigoServidor.length > 0) {
    err.codigoServidor = codigoServidor
  }
  if (extras?.codigo) err.codigo = extras.codigo
  if (extras?.retryAfterSegundos !== undefined) {
    err.retryAfterSegundos = extras.retryAfterSegundos
  }
  return err
}

/** Erro de contrato: o servidor respondeu, mas não o que a tela precisa. */
export function erroDeRespostaInvalida(mensagem: string, body: unknown): ApiError {
  return erroDeApi(mensagem, 502, body, { codigo: 'RESPOSTA_INVALIDA' })
}

/**
 * Redireciona para o login preservando a rota atual.
 *
 * Sessão expirada terminava em um erro solto na tela: a pessoa via
 * "Sessão expirada" e continuava numa página vazia, sem saber que era só
 * entrar de novo.
 */
function irParaLogin() {
  if (typeof window === 'undefined') return
  if (window.location.pathname.startsWith('/login')) return
  const destino = `${window.location.pathname}${window.location.search}`
  // `replace`, não `href`: a página que acabou de tomar 401 não pode continuar
  // no histórico. Com `href` ela ficava, o Voltar caía nela de novo, ela tomava
  // 401 de novo e mandava para /login outra vez — a pessoa ficava presa.
  window.location.replace(`/login?next=${encodeURIComponent(destino)}`)
}

/**
 * Resposta que não é JSON não veio do backend do VIU — veio de algo no caminho
 * (CDN, proxy, ou a própria Vercel quando a URL da API está errada e a
 * requisição volta para o próprio site). O corpo disso é um documento HTML
 * inteiro.
 *
 * Devolvê-lo como `message` fazia a tela exibir a página de erro completa em
 * cima do formulário: ilegível, assustador, e sem dizer o que fazer. O texto
 * bruto continua acessível em `err.body` e vai para o console, que é onde ele
 * serve para alguma coisa.
 */
function mensagemDeRespostaEstranha(status: number): string {
  if (status === 404) {
    return 'Não encontramos o servidor do VIU neste endereço. Se o problema continuar, avise a gente.'
  }
  if (status >= 500) return 'O servidor está com problemas. Tente de novo em instantes.'
  return 'Recebemos uma resposta inesperada do servidor. Tente de novo em instantes.'
}

/** 204 e afins não têm corpo; `res.json()` direto quebrava nesses casos. */
async function lerCorpo(res: Response): Promise<any> {
  const texto = await res.text()
  if (!texto) return {}
  try {
    return JSON.parse(texto)
  } catch {
    console.error('[api] resposta não-JSON', { status: res.status, corpo: texto.slice(0, 500) })
    return { message: mensagemDeRespostaEstranha(res.status), corpoBruto: texto }
  }
}

/**
 * O `fetch` só rejeita quando a requisição nem chega a ter resposta: rede
 * caída, DNS, ou CORS recusado. O navegador entrega isso como "Failed to
 * fetch" — três palavras em inglês que não dizem nada a quem está tentando
 * criar uma conta, e escondem a causa mais comum em produção, que é origem
 * fora da lista permitida no servidor.
 */
async function buscar(
  url: string,
  init: RequestInit,
  timeoutMs: number = TIMEOUT_PADRAO_MS,
): Promise<Response> {
  const prazo = sinalComTimeout(init.signal ?? undefined, timeoutMs)
  try {
    return await fetch(url, { ...init, signal: prazo.signal })
  } catch (erro) {
    if (prazo.canceladoPeloChamador()) {
      throw erroDeApi('Requisição cancelada.', 0, null, { codigo: 'CANCELADO' })
    }
    if (prazo.expirou()) {
      console.error('[api] timeout', { url, timeoutMs })
      throw erroDeApi(
        'O servidor demorou demais para responder. Verifique sua conexão e tente de novo.',
        0,
        null,
        { codigo: 'TIMEOUT' },
      )
    }
    console.error('[api] falha de rede', { url, erro })
    throw erroDeApi(
      'Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.',
      0,
      null,
      { codigo: 'REDE' },
    )
  } finally {
    prazo.limpar()
  }
}

const RETRY_MAX_429 = 2

function ehIdempotente(init: RequestInit): boolean {
  const metodo = (init.method ?? 'GET').toUpperCase()
  return metodo === 'GET' || metodo === 'HEAD'
}

/**
 * Espera indicada pelo servidor no header Retry-After, em milissegundos.
 * Sem header, backoff exponencial a partir de 1s.
 */
function esperaDoRetryAfter(res: Response, tentativa: number): number {
  const header = res.headers.get('retry-after')
  const segundos = header ? Number(header) : NaN
  if (Number.isFinite(segundos) && segundos >= 0) return Math.min(segundos * 1000, 10_000)
  return Math.min(1000 * 2 ** tentativa, 10_000)
}

/**
 * `redirecionarNo401: false` é para sondagem de sessão.
 *
 * Um 401 em `/auth/me` não quer dizer "sua sessão expirou": quer dizer "você
 * não está logado", que é a resposta correta para um visitante anônimo. Quem
 * pergunta isso precisa da resposta, não de um redirect — o AuthProvider mora
 * no root layout e consulta /auth/me em toda página, landing e /cadastro
 * inclusive.
 */
export type OpcoesRequest = {
  redirecionarNo401?: boolean
  /** Cancelamento de quem chama (ex.: componente desmontou). */
  signal?: AbortSignal
  /** Prazo próprio; o padrão é TIMEOUT_PADRAO_MS. */
  timeoutMs?: number
}

/*
 * Rotas públicas de autenticação: um 401 aqui NÃO é sessão expirada.
 *
 * Era o bug que mascarava o login: senha errada volta 401 do backend
 * ("Email ou senha inválidos"), e o cliente tratava como sessão vencida —
 * tentava renovar (sem cookie nenhum, outro 401), concluía "sem sessão" e
 * lançava "Sessão expirada. Faça login novamente." por cima da mensagem
 * verdadeira. Quem errava a senha lia que a sessão tinha expirado, na tela
 * de login, sem ter sessão nenhuma. E cada tentativa queimava cota do
 * /auth/refresh à toa.
 *
 * Nestas rotas o 401 sobe como veio, com a mensagem do servidor.
 */
const ROTAS_PUBLICAS_DE_AUTH = [
  '/auth/login',
  '/auth/2fa/login',
  // Conferência de código durante o login: ainda não há sessão, e um 401
  // aqui é desafio/código recusado — não sessão expirada. O front hoje não
  // chama esta rota (conclui direto em /auth/2fa/login), mas se chamar, o
  // contrato é o mesmo das outras rotas públicas de autenticação.
  '/2fa/verify',
  '/auth/register',
  '/auth/verify-email',
  '/auth/resend-verification',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/conta/recusar-cadastro',
]

function ehRotaPublicaDeAuth(path: string): boolean {
  const caminho = path.split('?')[0]
  return ROTAS_PUBLICAS_DE_AUTH.includes(caminho)
}

function retryAfterSegundos(res: Response): number | undefined {
  const header = res.headers.get('retry-after')
  if (!header) return undefined
  const segundos = Number(header)
  if (Number.isFinite(segundos) && segundos >= 0) return Math.ceil(segundos)
  const data = Date.parse(header)
  if (!Number.isNaN(data)) return Math.max(0, Math.ceil((data - Date.now()) / 1000))
  return undefined
}

/** Espera que respeita cancelamento: sair da tela não deixa timer órfão. */
function esperar(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(erroDeApi('Requisição cancelada.', 0, null, { codigo: 'CANCELADO' }))
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', aoAbortar)
      resolve()
    }, ms)
    const aoAbortar = () => {
      clearTimeout(timer)
      reject(erroDeApi('Requisição cancelada.', 0, null, { codigo: 'CANCELADO' }))
    }
    signal?.addEventListener('abort', aoAbortar, { once: true })
  })
}

/**
 * Quantas renovações uma mesma requisição pode provocar.
 *
 * Duas, e não uma, por causa de outra aba. Cada aba é um módulo com a própria
 * memória: a aba B pode rotacionar a sessão entre a renovação da aba A e a
 * repetição dela. Aí a repetição volta 401 — e, com orçamento de uma só, a
 * aba A ia direto para o login sem nem tentar, com a sessão viva e a aba B
 * navegando normalmente ao lado. Medido: duas abas recarregando juntas, as
 * duas renovações com 200, e uma delas no login em 2 de 3 tentativas.
 */
const ORCAMENTO_RENOVACAO = 2

async function request<T>(
  path: string,
  init: RequestInit = {},
  renovacoesRestantes = ORCAMENTO_RENOVACAO,
  tentativa429 = 0,
  opcoes: OpcoesRequest = {},
): Promise<T> {
  /*
   * Content-Type de JSON só quando há corpo.
   *
   * GET e DELETE iam com `Content-Type: application/json` e corpo nenhum —
   * a combinação que o Fastify recusa com 400 ("Body cannot be empty")
   * antes de a rota rodar, nas rotas fora do escopo que tem parser
   * tolerante. Era o mesmo defeito do logout, espalhado por todo
   * `api.delete`. Sem corpo, sem header: nada para o servidor interpretar.
   */
  const temCorpo = init.body !== undefined && init.body !== null
  const headers: Record<string, string> = {
    ...(temCorpo ? { 'Content-Type': 'application/json' } : {}),
    ...(init.headers as Record<string, string> | undefined),
  }

  // `credentials: 'include'` é o que faz o cookie de sessão viajar: a API está
  // em outra origem, e sem isso o navegador simplesmente não o envia.
  // (Viajar, ele só viaja se o SameSite deixar: front e API em domínios
  // registráveis diferentes exigem SameSite=None;Secure no backend, ou API
  // em subdomínio do mesmo domínio — ver TECH_DEBT.)
  const res = await buscar(
    `${BASE_URL}${path}`,
    { ...init, headers, credentials: 'include', signal: opcoes.signal },
    opcoes.timeoutMs ?? TIMEOUT_PADRAO_MS,
  )

  if (res.status === 401 && renovacoesRestantes > 0 && !ehRotaPublicaDeAuth(path)) {
    /*
     * 401 DEPOIS de já termos renovado significa que a nossa renovação não é
     * mais a corrente: outra aba rotacionou no meio. A lembrança virou
     * mentira, e insistir nela repetiria a requisição com um cookie velho.
     */
    if (renovacoesRestantes < ORCAMENTO_RENOVACAO) esquecerRenovacao()
    const renovacao = await renovarOuSair(opcoes.redirecionarNo401 !== false)
    if (renovacao === 'ok') {
      return request<T>(path, init, renovacoesRestantes - 1, 0, opcoes)
    }
    const corpo401 = await lerCorpo(res).catch(() => null)
    throw erroDeApi(
      mensagemDe401(renovacao, corpo401?.message),
      statusDe401(renovacao),
      corpo401,
    )
  }

  // 429: o backend limita rotas sensíveis (login, upload, transcrição). Só
  // repetimos o que é seguro repetir — refazer um POST às cegas duplicaria
  // feedback, convite ou saque.
  if (res.status === 429 && ehIdempotente(init) && tentativa429 < RETRY_MAX_429) {
    const espera = esperaDoRetryAfter(res, tentativa429)
    await esperar(espera, opcoes.signal)
    return request<T>(path, init, renovacoesRestantes, tentativa429 + 1, opcoes)
  }

  const body = await lerCorpo(res)
  if (res.ok) sessaoRespondeu()
  if (!res.ok) {
    if (res.status === 403) {
      throw erroDeApi(
        body.message ?? 'Você não tem permissão para esta ação.',
        403,
        body,
      )
    }
    if (res.status === 429) {
      const espera = retryAfterSegundos(res)
      throw erroDeApi(
        body.message ??
          (espera !== undefined && espera > 0
            ? `Muitas tentativas em pouco tempo. Aguarde ${espera} ${espera === 1 ? 'segundo' : 'segundos'} e tente de novo.`
            : 'Muitas tentativas em pouco tempo. Aguarde um instante e tente de novo.'),
        429,
        body,
        { retryAfterSegundos: espera },
      )
    }
    if (res.status === 401) {
      if (opcoes.redirecionarNo401 !== false && !ehRotaPublicaDeAuth(path)) irParaLogin()
      throw erroDeApi(body.message ?? 'Sessão expirada. Faça login novamente.', 401, body)
    }
    throw erroDeApi(body.message ?? `Erro ${res.status}`, res.status, body)
  }
  return body
}

export const api = {
  get: <T>(path: string, opcoes?: OpcoesRequest) =>
    request<T>(path, { method: 'GET' }, ORCAMENTO_RENOVACAO, 0, opcoes),
  // `data` ausente vira `{}`: JSON.stringify(undefined) é undefined, e a
  // requisição sairia com Content-Type de JSON e corpo nenhum — o 400 do
  // Fastify que o logout tomava. Escrita sem campos manda objeto vazio.
  post: <T>(path: string, data: unknown = {}, opcoes?: OpcoesRequest) =>
    request<T>(
      path,
      { method: 'POST', body: JSON.stringify(data ?? {}) },
      ORCAMENTO_RENOVACAO,
      0,
      opcoes,
    ),
  put: <T>(path: string, data: unknown = {}, opcoes?: OpcoesRequest) =>
    request<T>(
      path,
      { method: 'PUT', body: JSON.stringify(data ?? {}) },
      ORCAMENTO_RENOVACAO,
      0,
      opcoes,
    ),
  patch: <T>(path: string, data: unknown = {}, opcoes?: OpcoesRequest) =>
    request<T>(
      path,
      { method: 'PATCH', body: JSON.stringify(data ?? {}) },
      ORCAMENTO_RENOVACAO,
      0,
      opcoes,
    ),
  delete: <T>(path: string, opcoes?: OpcoesRequest) =>
    request<T>(path, { method: 'DELETE' }, ORCAMENTO_RENOVACAO, 0, opcoes),
}

/**
 * Envio de arquivo (multipart) para o backend.
 *
 * Não passa pelo `request` porque o corpo não é JSON: definir
 * `Content-Type: application/json` aqui quebraria o parse do multipart, e
 * deixar o navegador montar o boundary é o único jeito que funciona.
 *
 * Assim como o resto, a credencial é o cookie — nada de header manual.
 */
export async function apiUpload<T>(
  path: string,
  form: FormData,
  init: {
    method?: string
    onProgress?: (porcentagem: number) => void
    signal?: AbortSignal
    timeoutMs?: number
  } = {},
): Promise<T> {
  const opcoes: OpcoesRequest = { signal: init.signal, timeoutMs: init.timeoutMs }
  if (init.onProgress) {
    return uploadComProgresso<T>(path, form, init.method ?? 'POST', init.onProgress, true, opcoes)
  }
  return enviarMultipart<T>(path, form, init.method ?? 'POST', true, opcoes)
}

async function enviarMultipart<T>(
  path: string,
  form: FormData,
  metodo: string,
  podeRenovar: boolean,
  opcoes: OpcoesRequest = {},
): Promise<T> {
  const res = await buscar(
    `${BASE_URL}${path}`,
    {
      method: metodo,
      body: form,
      credentials: 'include',
      signal: opcoes.signal,
    },
    // Upload de arte grande em rede lenta não pode morrer no prazo do JSON.
    opcoes.timeoutMs ?? TIMEOUT_UPLOAD_MS,
  )

  const body = await lerCorpo(res)
  if (!res.ok) {
    if (res.status === 401) {
      // Vencer a sessão no meio de um envio não pode custar o arquivo:
      // renovamos e mandamos de novo antes de cogitar o login.
      if (!podeRenovar) {
        irParaLogin()
        throw erroDeApi(body.message ?? 'Sessão expirada. Faça login novamente.', 401, body)
      }
      const renovacao = await renovarOuSair(true)
      if (renovacao === 'ok') return enviarMultipart<T>(path, form, metodo, false, opcoes)
      throw erroDeApi(mensagemDe401(renovacao, body.message), statusDe401(renovacao), body)
    }
    throw erroDeApi(body.message ?? `Erro ${res.status}`, res.status, body)
  }
  return body as T
}

/**
 * Uma resposta BINÁRIA do backend, com o mesmo contrato de sessão do resto.
 *
 * `request` não serve para isto: ele lê o corpo com `res.text()` e tenta
 * `JSON.parse` — um MP3 chega como texto corrompido. E `fetch` cru, que era o
 * que a leitura em voz alta usava para falar com `/api/tts`, nunca teve
 * cookie, renovação de sessão nem erro com status: era uma porta própria, sem
 * autenticação nenhuma do outro lado.
 *
 * Renova uma vez e repete, como `enviarMultipart`: a sessão vencer no meio não
 * pode custar a ação, e um GET é seguro repetir.
 */
export async function apiBlob(
  path: string,
  renovacoesRestantes = ORCAMENTO_RENOVACAO,
  opcoes: OpcoesRequest = {},
): Promise<Blob> {
  const res = await buscar(
    `${BASE_URL}${path}`,
    { method: 'GET', credentials: 'include', signal: opcoes.signal },
    opcoes.timeoutMs ?? TIMEOUT_UPLOAD_MS,
  )

  if (!res.ok) {
    // Só aqui o corpo é lido como texto: no caminho de erro ele é JSON.
    const body = await lerCorpo(res)
    if (res.status === 401) {
      /*
       * O MESMO orçamento do cliente JSON, e pela mesma razão: outra aba.
       *
       * A primeira versão tinha um `podeRenovar` booleano — uma renovação só.
       * Com duas abas, a aba B pode rotacionar a sessão entre a renovação da
       * aba A e a repetição dela; aí a repetição volta 401 e, com orçamento
       * de uma, a aba A ia direto para o login com a sessão viva. É
       * exatamente o acidente que `ORCAMENTO_RENOVACAO` existe para evitar, e
       * que `request` documenta logo acima.
       */
      if (renovacoesRestantes > 0) {
        if (renovacoesRestantes < ORCAMENTO_RENOVACAO) esquecerRenovacao()
        const renovacao = await renovarOuSair(true)
        if (renovacao === 'ok') return apiBlob(path, renovacoesRestantes - 1, opcoes)
        throw erroDeApi(mensagemDe401(renovacao, body.message), statusDe401(renovacao), body)
      }
      irParaLogin()
      throw erroDeApi(body.message ?? 'Sessão expirada. Faça login novamente.', 401, body)
    }
    throw erroDeApi(body.message ?? `Erro ${res.status}`, res.status, body)
  }

  sessaoRespondeu()
  return res.blob()
}

/** Mesma leitura tolerante de `lerCorpo`, para a resposta que vem do XHR. */
function lerTexto(texto: string): any {
  if (!texto) return {}
  try {
    return JSON.parse(texto)
  } catch {
    return { message: texto }
  }
}

/**
 * Upload com progresso real.
 *
 * `fetch()` não informa quanto do corpo já subiu — a barra que existia era um
 * número fixo esperando o fim da requisição, o que em arquivo grande parece
 * travamento. `XMLHttpRequest` continua sendo a única API do navegador com
 * `upload.onprogress`, então este caminho existe só por isso, e o de `fetch`
 * segue sendo o padrão para quem não pede progresso.
 *
 * O contrato precisa ser idêntico ao do outro caminho: cookie junto
 * (`withCredentials`), sem `Content-Type` manual — o boundary do multipart é o
 * navegador que monta —, erro com status e 401 levando ao login.
 */
function uploadComProgresso<T>(
  path: string,
  form: FormData,
  metodo: string,
  onProgress: (porcentagem: number) => void,
  podeRenovar = true,
  opcoes: OpcoesRequest = {},
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open(metodo, `${BASE_URL}${path}`)
    xhr.withCredentials = true
    // Prazo do XHR é nativo e dispara ontimeout; sem ele, servidor que
    // aceita e nunca responde pendurava a barra de progresso para sempre.
    xhr.timeout = opcoes.timeoutMs ?? TIMEOUT_UPLOAD_MS

    const aoAbortar = () => xhr.abort()
    if (opcoes.signal) {
      if (opcoes.signal.aborted) {
        reject(erroDeApi('Upload cancelado', 0, null, { codigo: 'CANCELADO' }))
        return
      }
      opcoes.signal.addEventListener('abort', aoAbortar, { once: true })
    }
    const limpar = () => opcoes.signal?.removeEventListener('abort', aoAbortar)

    xhr.upload.onprogress = (e) => {
      // Sem lengthComputable não há total: emitir aqui daria NaN na barra.
      if (!e.lengthComputable || !e.total) return
      onProgress(Math.round((e.loaded / e.total) * 100))
    }

    xhr.onload = () => {
      limpar()
      const body = lerTexto(xhr.responseText)
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(body as T)
        return
      }
      if (xhr.status === 401) {
        // Mesma regra do caminho por fetch: renovar e repetir antes de
        // considerar a sessão perdida. Um upload longo cruza o vencimento do
        // token com facilidade, e perder o arquivo por causa disso não passa.
        if (!podeRenovar) {
          irParaLogin()
          reject(erroDeApi(body.message ?? 'Sessão expirada. Faça login novamente.', 401, body))
          return
        }
        renovarOuSair(true).then((renovacao) => {
          if (renovacao === 'ok') {
            // A barra volta a zero: é o preço de reenviar, e melhor que ver o
            // envio morrer com o arquivo já escolhido.
            uploadComProgresso<T>(path, form, metodo, onProgress, false, opcoes).then(resolve, reject)
            return
          }
          reject(erroDeApi(mensagemDe401(renovacao, body.message), statusDe401(renovacao), body))
        })
        return
      }
      reject(erroDeApi(body.message ?? `Erro ${xhr.status}`, xhr.status, body))
    }

    // Sem estes três a promessa ficaria pendurada quando a rede cai, o usuário
    // cancela ou o servidor não responde — e a UI travaria em "enviando".
    xhr.onerror = () => {
      limpar()
      reject(erroDeApi('Falha de rede durante o upload', 0, null, { codigo: 'REDE' }))
    }
    xhr.onabort = () => {
      limpar()
      reject(erroDeApi('Upload cancelado', 0, null, { codigo: 'CANCELADO' }))
    }
    xhr.ontimeout = () => {
      limpar()
      reject(
        erroDeApi('Tempo esgotado durante o upload', 0, null, { codigo: 'TIMEOUT' }),
      )
    }

    xhr.send(form)
  })
}

/**
 * Limite máximo de itens por página aceito pelo backend.
 * Rotas com validatePagination (/projetos, /usuarios) rejeitam limit > 100 com 400.
 */
export const MAX_PAGE_SIZE = 100

type Paginated<T> = {
  data: T[]
  pagination?: { page: number; limit: number; total: number }
}

/**
 * Busca todas as páginas de um endpoint paginado, respeitando MAX_PAGE_SIZE.
 *
 * Usar no lugar de `limit=200` & cia: além de estourar o limite do backend,
 * um limite fixo trunca silenciosamente quem tem mais itens que o chute.
 *
 * `path` pode já conter query string — o page/limit é anexado corretamente.
 */
export async function getAll<T>(path: string, maxPages = 20): Promise<T[]> {
  const sep = path.includes('?') ? '&' : '?'
  const out: T[] = []

  for (let page = 1; page <= maxPages; page++) {
    const bruto = await api.get<unknown>(
      `${path}${sep}page=${page}&limit=${MAX_PAGE_SIZE}`,
    )
    const validado = respostaPaginadaSchema.safeParse(bruto)
    if (!validado.success) {
      throw erroDeRespostaInvalida(
        'Recebemos uma lista em formato inesperado do servidor. Tente de novo em instantes.',
        bruto,
      )
    }
    const res = validado.data as Paginated<T>
    const rows = res.data ?? []
    out.push(...rows)

    const total = res.pagination?.total
    if (total !== undefined ? out.length >= total : rows.length < MAX_PAGE_SIZE) return out
  }

  throw new Error('A lista excedeu o limite de páginas. Não foi possível carregar todos os registros.')
}
