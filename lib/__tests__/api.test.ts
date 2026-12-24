import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { api, apiUpload, getAll, temSessao, esquecerRenovacao } from '../api'

/** Perfil como o backend realmente devolve (login/refresh/me). */
const USUARIO = {
  id: 'u1',
  nome: 'Ana Silva',
  email: 'ana@viu.com',
  avatar: null,
  tipo: 'DESIGNER',
  emailVerificado: true,
}

/**
 * Comportamento do cliente HTTP diante das respostas que o backend realmente
 * devolve: 403 do RBAC, 429 do rate limit por rota e corpos vazios (204).
 */
/** Resposta cujo corpo não é JSON — página de erro de CDN, proxy ou da Vercel. */
function respostaCrua(status: number, texto: string) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    text: async () => texto,
    json: async () => { throw new Error('não é JSON') },
  } as unknown as Response
}

function resposta(status: number, body?: unknown, headers: Record<string, string> = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (nome: string) => headers[nome.toLowerCase()] ?? null },
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
    // tryRefresh lê o corpo com json(); o resto do cliente usa text().
    json: async () => (body === undefined ? null : body),
  } as unknown as Response
}

const fetchMock = vi.fn()

beforeEach(async () => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  localStorage.clear()

  // A memória da última renovação é estado de módulo e atravessa testes: sem
  // zerar, o veredito de um teste decide o seguinte. Uma resposta boa não
  // serve para isso, porque ela de propósito não desmente um SUCESSO — é o
  // sucesso lembrado que impede a segunda rotação da mesma onda.
  esquecerRenovacao()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('api — respostas de erro', () => {
  it('403 vira erro com a mensagem do backend e status preservado', async () => {
    fetchMock.mockResolvedValueOnce(resposta(403, { message: 'Acesso negado' }))

    await expect(api.get('/projetos/abc')).rejects.toMatchObject({
      status: 403,
      message: 'Acesso negado',
    })
  })

  it('403 sem mensagem explica o que aconteceu', async () => {
    fetchMock.mockResolvedValueOnce(resposta(403, {}))

    await expect(api.get('/projetos/abc')).rejects.toMatchObject({
      message: 'Você não tem permissão para esta ação.',
    })
  })

  it('500 com mensagem técnica crua não vaza para a tela', async () => {
    fetchMock.mockResolvedValueOnce(
      resposta(500, { message: 'PrismaClientKnownRequestError: Unique constraint failed' }),
    )

    await expect(api.get('/projetos')).rejects.toMatchObject({
      status: 500,
      message: 'O servidor está com problemas. Tente de novo em instantes.',
    })
  })

  it('503 de armazenamento mantém a frase do backend, não a genérica', async () => {
    fetchMock.mockResolvedValueOnce(
      resposta(503, {
        message:
          'O arquivo não chegou ao armazenamento. Tente de novo em instantes — se continuar, o problema é nosso, não do seu arquivo.',
        codigo: 'ARMAZENAMENTO_INDISPONIVEL',
      }),
    )

    await expect(api.post('/artes/upload', {})).rejects.toMatchObject({
      status: 503,
      message: expect.stringContaining('não chegou ao armazenamento'),
      codigoServidor: 'ARMAZENAMENTO_INDISPONIVEL',
    })
  })

  it('erro sem mensagem vira frase acionável, nunca "Erro 404"', async () => {
    fetchMock.mockResolvedValueOnce(resposta(404, {}))

    await expect(api.get('/projetos/abc')).rejects.toMatchObject({
      message: 'Não encontramos o que você procura.',
    })
  })

  it('409 de regra mantém a mensagem do backend e o código', async () => {
    fetchMock.mockResolvedValueOnce(
      resposta(409, { message: 'Este e-mail já está em uso por outra conta.', codigo: 'EMAIL_EM_USO' }),
    )

    await expect(api.post('/projetos/primeira-entrega', {})).rejects.toMatchObject({
      status: 409,
      message: 'Este e-mail já está em uso por outra conta.',
      codigoServidor: 'EMAIL_EM_USO',
    })
  })

  it('corpo vazio (204) não quebra o parse', async () => {
    fetchMock.mockResolvedValueOnce(resposta(204))

    await expect(api.delete('/tarefas/abc')).resolves.toEqual({})
  })
})

describe('api — 429', () => {
  it('repete GET respeitando Retry-After e devolve o resultado', async () => {
    vi.useFakeTimers()
    fetchMock
      .mockResolvedValueOnce(resposta(429, { message: 'Rate limit' }, { 'retry-after': '0' }))
      .mockResolvedValueOnce(resposta(200, { data: [] }))

    const promessa = api.get('/projetos')
    await vi.runAllTimersAsync()

    await expect(promessa).resolves.toEqual({ data: [] })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('não repete POST — refazer escrita duplicaria o efeito', async () => {
    fetchMock.mockResolvedValueOnce(resposta(429, {}, { 'retry-after': '0' }))

    await expect(api.post('/feedbacks', { conteudo: 'oi' })).rejects.toMatchObject({
      status: 429,
      message: 'Muitas tentativas em pouco tempo. Aguarde um instante e tente de novo.',
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('desiste depois do limite de tentativas', async () => {
    vi.useFakeTimers()
    fetchMock.mockResolvedValue(resposta(429, {}, { 'retry-after': '0' }))

    const promessa = api.get('/projetos')
    const esperado = expect(promessa).rejects.toMatchObject({ status: 429 })
    await vi.runAllTimersAsync()
    await esperado

    // 1 tentativa original + RETRY_MAX_429 repetições
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })
})

describe('api — sessão por cookie', () => {
  it('toda requisição vai com credentials include: é o que leva o cookie', async () => {
    fetchMock.mockResolvedValueOnce(resposta(200, { data: [] }))

    await api.get('/projetos')

    const [, init] = fetchMock.mock.calls[0]
    expect(init.credentials).toBe('include')
    // Nada de Authorization: o token é HttpOnly e o JavaScript não o alcança.
    expect(init.headers.Authorization).toBeUndefined()
  })

  it('401 renova pelo /auth/refresh com corpo vazio em JSON e repete a chamada', async () => {
    fetchMock
      .mockResolvedValueOnce(resposta(401, { message: 'expirado' }))
      .mockResolvedValueOnce(resposta(200, { data: { usuario: USUARIO } }))
      .mockResolvedValueOnce(resposta(200, { data: ['ok'] }))

    await expect(api.get('/projetos')).resolves.toEqual({ data: ['ok'] })

    const [urlRefresh, initRefresh] = fetchMock.mock.calls[1]
    expect(String(urlRefresh)).toContain('/auth/refresh')
    expect(initRefresh.method).toBe('POST')
    expect(initRefresh.credentials).toBe('include')
    /*
     * O corpo tem que existir, mesmo vazio, e este teste já afirmou o
     * contrário: `expect(initRefresh.body).toBeUndefined()`.
     *
     * O refresh token vem do cookie, então era natural concluir que não havia
     * o que mandar — mas o Fastify recusa `Content-Type: application/json` sem
     * corpo com 400 ("Body cannot be empty") antes de a rota rodar. A
     * renovação nunca acontecia; o 400 era lido como "sua sessão acabou"; e a
     * pessoa caía no login sem ter feito nada. A suíte passava porque este
     * teste conferia o formato da requisição e não o destino dela.
     */
    expect(initRefresh.body).toBe('{}')
  })

  it('renovação bem-sucedida atualiza o perfil em cache', async () => {
    fetchMock
      .mockResolvedValueOnce(resposta(401, {}))
      .mockResolvedValueOnce(
        resposta(200, { data: { usuario: { ...USUARIO, id: 'u9', nome: 'Renovado' } } }),
      )
      .mockResolvedValueOnce(resposta(200, { data: [] }))

    await api.get('/projetos')

    expect(JSON.parse(localStorage.getItem('viu_user') ?? '{}')).toMatchObject({ id: 'u9' })
    expect(temSessao()).toBe(true)
  })

  it('temSessao reflete o perfil em cache, não uma credencial', () => {
    expect(temSessao()).toBe(false)
    localStorage.setItem('viu_user', JSON.stringify({ id: 'u1' }))
    expect(temSessao()).toBe(true)
  })
})

describe('apiUpload', () => {
  it('envia multipart com o cookie e sem Content-Type manual', async () => {
    fetchMock.mockResolvedValueOnce(resposta(201, { data: { id: 'arte1' } }))
    const form = new FormData()
    form.set('nome', 'capa')

    await expect(apiUpload('/artes/upload', form)).resolves.toEqual({ data: { id: 'arte1' } })

    const [, init] = fetchMock.mock.calls[0]
    expect(init.credentials).toBe('include')
    expect(init.body).toBe(form)
    // O boundary do multipart quem monta é o navegador; fixar Content-Type aqui
    // quebraria o parse do lado do servidor.
    expect(init.headers).toBeUndefined()
  })

  it('propaga erro do backend com status', async () => {
    fetchMock.mockResolvedValueOnce(resposta(413, { message: 'Arquivo grande demais' }))

    await expect(apiUpload('/artes/upload', new FormData())).rejects.toMatchObject({
      status: 413,
      message: 'Arquivo grande demais',
    })
  })
})

/**
 * Com onProgress o upload troca fetch() por XMLHttpRequest — é a única API do
 * navegador que informa quanto do corpo já subiu. O resto do contrato tem que
 * ser idêntico ao caminho com fetch: cookie junto, sem Content-Type manual,
 * erro com status, e 401 mandando para o login.
 */
describe('apiUpload com onProgress (XHR)', () => {
  class XHRFake {
    static ultima: XHRFake
    upload = { onprogress: null as null | ((e: any) => void) }
    onload: null | (() => void) = null
    onerror: null | (() => void) = null
    onabort: null | (() => void) = null
    ontimeout: null | (() => void) = null
    withCredentials = false
    status = 200
    responseText = '{}'
    metodo = ''
    url = ''
    enviado: unknown = null
    cabecalhos: Record<string, string> = {}

    constructor() {
      XHRFake.ultima = this
    }
    open(metodo: string, url: string) {
      this.metodo = metodo
      this.url = url
    }
    setRequestHeader(k: string, v: string) {
      this.cabecalhos[k] = v
    }
    send(body: unknown) {
      this.enviado = body
    }
    /** Simula o navegador emitindo progresso e concluindo. */
    concluir(status: number, corpo: unknown) {
      this.status = status
      this.responseText = JSON.stringify(corpo)
      this.onload?.()
    }
    progredir(loaded: number, total: number) {
      this.upload.onprogress?.({ lengthComputable: true, loaded, total })
    }
  }

  beforeEach(() => {
    vi.stubGlobal('XMLHttpRequest', XHRFake as unknown as typeof XMLHttpRequest)
  })

  it('reporta progresso em porcentagem e resolve com o corpo', async () => {
    const vistos: number[] = []
    const form = new FormData()
    const p = apiUpload('/artes/upload', form, { onProgress: (pct) => vistos.push(pct) })

    const xhr = XHRFake.ultima
    xhr.progredir(25, 100)
    xhr.progredir(100, 100)
    xhr.concluir(201, { data: { id: 'arte1' } })

    await expect(p).resolves.toEqual({ data: { id: 'arte1' } })
    expect(vistos).toEqual([25, 100])
    expect(xhr.withCredentials).toBe(true)
    expect(xhr.enviado).toBe(form)
    // Mesmo motivo do caminho com fetch: o boundary é do navegador.
    expect(xhr.cabecalhos['Content-Type']).toBeUndefined()
  })

  it('ignora eventos sem lengthComputable em vez de emitir NaN', async () => {
    const vistos: number[] = []
    const p = apiUpload('/artes/upload', new FormData(), { onProgress: (pct) => vistos.push(pct) })

    const xhr = XHRFake.ultima
    xhr.upload.onprogress?.({ lengthComputable: false, loaded: 10, total: 0 })
    xhr.concluir(200, {})

    await p
    expect(vistos).toEqual([])
  })

  it('propaga erro do backend com status', async () => {
    const p = apiUpload('/artes/upload', new FormData(), { onProgress: () => {} })
    XHRFake.ultima.concluir(413, { message: 'Arquivo grande demais' })

    await expect(p).rejects.toMatchObject({ status: 413, message: 'Arquivo grande demais' })
  })

  it('falha de rede vira erro tratável, não promessa pendurada', async () => {
    const p = apiUpload('/artes/upload', new FormData(), { onProgress: () => {} })
    XHRFake.ultima.onerror?.()

    await expect(p).rejects.toMatchObject({ status: 0 })
  })

  it('corpo não-JSON não quebra o parse', async () => {
    const p = apiUpload('/artes/upload', new FormData(), { onProgress: () => {} })
    const xhr = XHRFake.ultima
    xhr.status = 502
    xhr.responseText = '<html>Bad Gateway</html>'
    xhr.onload?.()

    await expect(p).rejects.toMatchObject({ status: 502, message: 'O servidor está com problemas. Tente de novo em instantes.' })
  })
})

/**
 * Um 401 numa sondagem de sessão não é sessão expirada — é a resposta "não
 * está logado", e é a resposta certa.
 *
 * O AuthProvider mora no root layout, então consulta /auth/me em toda página,
 * inclusive na landing e no /cadastro. Como request() mandava todo 401 para o
 * irParaLogin(), e irParaLogin() usa location.href (que empilha histórico em
 * vez de substituir), o visitante anônimo era expulso de /cadastro para /login
 * e, ao apertar Voltar, caía em /cadastro e era expulso outra vez. Ficava
 * preso — e a landing pública era inalcançável.
 */
describe('401 em sondagem de sessão', () => {
  function espionarNavegacao() {
    const replace = vi.fn()
    const location = { pathname: '/cadastro', search: '', href: '', replace }
    vi.stubGlobal('window', { location } as unknown as Window & typeof globalThis)
    return { location, replace }
  }

  it('não redireciona para /login quando o chamador desliga o redirect', async () => {
    const { replace } = espionarNavegacao()
    // 401 na chamada e 401 no refresh: é o que o backend devolve para anônimo.
    fetchMock.mockResolvedValue(resposta(401, { message: 'Não autorizado' }))

    await expect(
      api.get('/auth/me', { redirecionarNo401: false }),
    ).rejects.toMatchObject({ status: 401 })

    expect(replace).not.toHaveBeenCalled()
  })

  it('segue redirecionando quando o 401 é de uma ação de usuário logado', async () => {
    const { replace } = espionarNavegacao()
    fetchMock.mockResolvedValue(resposta(401, { message: 'Não autorizado' }))

    await expect(api.get('/projetos')).rejects.toMatchObject({ status: 401 })

    // O `next` é a página onde a pessoa estava, não o path da API.
    expect(replace).toHaveBeenCalledWith('/login?next=%2Fcadastro')
  })

  it('substitui a entrada no histórico em vez de empilhar', () => {
    // Com location.href a página que tomou 401 continuava no histórico: o
    // Voltar caía nela, ela tomava 401 de novo e devolvia para /login.
    const { location } = espionarNavegacao()
    expect(location.href).toBe('')
  })
})

/**
 * Deslogar é destruir trabalho: a pessoa perde onde estava e o que digitou.
 *
 * Por isso 401 não é uma coisa só. "O servidor disse que não há sessão" é
 * motivo para mandar ao login; "não deu para perguntar" — rede caiu, 5xx, cota
 * estourada — não é, e tratar os dois como iguais foi o que vinha derrubando
 * quem estava com a sessão perfeitamente válida.
 */
describe('renovação de sessão diante de falha', () => {
  function espionar() {
    const replace = vi.fn()
    vi.stubGlobal('window', {
      location: { pathname: '/projetos', search: '', href: '', replace },
    } as unknown as Window & typeof globalThis)
    return replace
  }

  it('servidor fora do ar na renovação não desloga nem apaga o perfil', async () => {
    const replace = espionar()
    localStorage.setItem('viu_user', JSON.stringify({ id: 'u1', nome: 'Ana' }))
    fetchMock
      .mockResolvedValueOnce(resposta(401, { message: 'expirado' }))
      .mockResolvedValueOnce(resposta(503, { message: 'indisponível' }))

    /*
     * 503, e não 401: o status precisa dizer por que falhou.
     *
     * Com 401 aqui, quem filtra por 401 — a sondagem do AuthContext, entre
     * outros — lê "sessão expirada" e apaga o perfil em cache justamente no
     * caso em que a sessão pode estar boa.
     */
    await expect(api.get('/projetos')).rejects.toMatchObject({
      status: 503,
      message: 'Não foi possível confirmar sua sessão agora. Tente de novo em instantes.',
    })

    expect(replace).not.toHaveBeenCalled()
    expect(temSessao()).toBe(true)
  })

  it('cota estourada na renovação também não desloga', async () => {
    const replace = espionar()
    localStorage.setItem('viu_user', JSON.stringify({ id: 'u1' }))
    fetchMock
      .mockResolvedValueOnce(resposta(401, {}))
      .mockResolvedValueOnce(resposta(429, { message: 'Muitas tentativas' }))

    await expect(api.get('/projetos')).rejects.toMatchObject({ status: 503 })

    expect(replace).not.toHaveBeenCalled()
    expect(temSessao()).toBe(true)
  })

  it('401 na renovação desloga e aí sim apaga o perfil em cache', async () => {
    const replace = espionar()
    localStorage.setItem('viu_user', JSON.stringify({ id: 'u1' }))
    fetchMock
      .mockResolvedValueOnce(resposta(401, {}))
      .mockResolvedValueOnce(resposta(401, { message: 'Refresh token inválido' }))

    await expect(api.get('/projetos')).rejects.toMatchObject({ status: 401 })

    expect(replace).toHaveBeenCalledWith('/login?next=%2Fprojetos')
    expect(temSessao()).toBe(false)
  })

  it('servidor indisponível não é reconsultado a cada 401 da mesma onda', async () => {
    espionar()
    fetchMock
      .mockResolvedValueOnce(resposta(401, {}))
      .mockResolvedValueOnce(resposta(500, {}))
    await expect(api.get('/projetos')).rejects.toMatchObject({ status: 503 })
    const ate_aqui = fetchMock.mock.calls.length

    fetchMock.mockResolvedValueOnce(resposta(401, {}))
    await expect(api.get('/tarefas')).rejects.toMatchObject({ status: 503 })

    // Uma carga de página dispara dezenas de requisições. Insistir no refresh
    // em cada uma bate numa porta que acabou de dizer "espere" — e queima a
    // cota que existe para conter força bruta.
    expect(fetchMock.mock.calls.length).toBe(ate_aqui + 1)
  })

  it('a sessão seguinte não herda o veredito da anterior', async () => {
    const replace = espionar()
    // Visitante anônimo na tela de login: 401 na sondagem e 401 no refresh.
    fetchMock
      .mockResolvedValueOnce(resposta(401, {}))
      .mockResolvedValueOnce(resposta(401, {}))
    await expect(
      api.get('/auth/me', { redirecionarNo401: false }),
    ).rejects.toMatchObject({ status: 401 })

    /*
     * O login entra por navegação do router: mesmo documento, mesmo módulo.
     *
     * É o 200 do próprio login que desmente o veredito anterior. Sem isso a
     * lembrança de "não há sessão" atravessaria a troca de sessão e o primeiro
     * 401 da sessão NOVA seria atendido pela memória em vez de uma tentativa
     * real — medido no navegador, quando era assim: 40 requisições com 401 e
     * nenhuma ida ao `/auth/refresh`, com a pessoa caindo no login logo depois
     * de entrar.
     */
    fetchMock.mockResolvedValueOnce(resposta(200, { data: { usuario: USUARIO } }))
    await api.post('/auth/login', { email: 'a@b.c', senha: 'x' })

    fetchMock
      .mockResolvedValueOnce(resposta(401, {}))
      .mockResolvedValueOnce(resposta(200, { data: { usuario: USUARIO } }))
      .mockResolvedValueOnce(resposta(200, { data: ['ok'] }))

    await expect(api.get('/projetos')).resolves.toEqual({ data: ['ok'] })
    expect(replace).not.toHaveBeenCalled()
  })
  /*
   * Renovar ROTACIONA: a sessão anterior morre na hora. Numa onda de 401 isso
   * vira corrida — a primeira renovação troca o cookie, e uma requisição que
   * ainda viajava com o token antigo pede OUTRA, cuja rotação mata a sessão
   * recém-criada. Medido no navegador: `refresh=[200, 401]` e a pessoa no
   * login, com o servidor tendo acabado de criar uma sessão boa.
   */
  it('sucesso recente não rotaciona de novo: a onda só repete a requisição', async () => {
    const replace = espionar()
    fetchMock
      .mockResolvedValueOnce(resposta(401, {}))
      .mockResolvedValueOnce(resposta(200, { data: { usuario: USUARIO } }))
      .mockResolvedValueOnce(resposta(200, { data: ['a'] }))
    await expect(api.get('/a')).resolves.toEqual({ data: ['a'] })
    const ate_aqui = fetchMock.mock.calls.length

    // A retardatária da mesma onda: 401, mas o cookie novo já está no
    // navegador. Repetir resolve; rotacionar de novo destruiria a sessão.
    fetchMock
      .mockResolvedValueOnce(resposta(401, {}))
      .mockResolvedValueOnce(resposta(200, { data: ['b'] }))
    await expect(api.get('/b')).resolves.toEqual({ data: ['b'] })

    expect(fetchMock.mock.calls.length).toBe(ate_aqui + 2)
    const renovacoes = fetchMock.mock.calls.filter(([u]) => String(u).includes('/auth/refresh'))
    expect(renovacoes).toHaveLength(1)
    expect(replace).not.toHaveBeenCalled()
  })

  it('"não há sessão" não é reperguntado a cada 401 da mesma onda', async () => {
    espionar()
    fetchMock
      .mockResolvedValueOnce(resposta(401, {}))
      .mockResolvedValueOnce(resposta(401, { message: 'Refresh inválido' }))
    await expect(api.get('/a')).rejects.toMatchObject({ status: 401 })
    const ate_aqui = fetchMock.mock.calls.length

    fetchMock.mockResolvedValueOnce(resposta(401, {}))
    await expect(api.get('/b')).rejects.toMatchObject({ status: 401 })

    // Só a requisição, sem segunda ida ao /auth/refresh. Medido antes disto,
    // numa onda real: sete idas depois da primeira recusa, queimando a cota
    // até virar 429 — e atrás de um proxy essa cota é de todo mundo.
    expect(fetchMock.mock.calls.length).toBe(ate_aqui + 1)
  })

  /*
   * Cada aba é um módulo com a própria memória. A aba B pode rotacionar entre
   * a renovação da aba A e a repetição dela — e aí a repetição volta 401 com
   * a sessão perfeitamente viva. Com orçamento de uma só renovação, a aba A
   * ia direto para o login enquanto a B navegava ao lado. Medido: 2 de 3.
   */
  it('401 depois de renovar ainda tenta de novo: outra aba pode ter rotacionado', async () => {
    const replace = espionar()
    fetchMock
      .mockResolvedValueOnce(resposta(401, {}))
      .mockResolvedValueOnce(resposta(200, { data: { usuario: USUARIO } }))
      .mockResolvedValueOnce(resposta(401, {}))
      .mockResolvedValueOnce(resposta(200, { data: { usuario: USUARIO } }))
      .mockResolvedValueOnce(resposta(200, { data: ['ok'] }))

    await expect(api.get('/projetos')).resolves.toEqual({ data: ['ok'] })
    expect(replace).not.toHaveBeenCalled()
  })

  it('o orçamento é finito: 401 que não cede termina no login', async () => {
    const replace = espionar()
    // Tudo 401, renovação inclusive: aqui a sessão acabou mesmo.
    fetchMock.mockResolvedValue(resposta(401, {}))

    await expect(api.get('/projetos')).rejects.toMatchObject({ status: 401 })
    expect(replace).toHaveBeenCalled()
  })

  it('401 no upload renova e reenvia em vez de perder o arquivo', async () => {
    const replace = espionar()
    const form = new FormData()
    form.set('nome', 'capa')
    fetchMock
      .mockResolvedValueOnce(resposta(401, {}))
      .mockResolvedValueOnce(resposta(200, { data: { usuario: USUARIO } }))
      .mockResolvedValueOnce(resposta(201, { data: { id: 'arte1' } }))

    await expect(apiUpload('/artes/upload', form)).resolves.toEqual({ data: { id: 'arte1' } })

    // O mesmo FormData volta: vencer a sessão no meio do envio não pode
    // custar o arquivo que a pessoa já escolheu.
    expect(fetchMock.mock.calls[2][1].body).toBe(form)
    expect(replace).not.toHaveBeenCalled()
  })
})

/**
 * O que apareceu em produção: a variável da API estava errada, a requisição
 * voltou para a própria Vercel, e o 404 em HTML foi parar na tela por cima do
 * formulário de cadastro — documento inteiro, tags e tudo.
 */
describe('respostas que não são JSON', () => {
  const PAGINA_404 = '<!DOCTYPE html><html><head><title>404: This page could not be found.</title></head><body>…</body></html>'

  it('não despeja o HTML na mensagem que o usuário lê', async () => {
    fetchMock.mockResolvedValueOnce(respostaCrua(404, PAGINA_404))

    const erro: any = await api.post('/auth/register', {}).catch((e) => e)

    expect(erro.message).not.toContain('<')
    expect(erro.message).toMatch(/não encontramos o servidor/i)
  })

  /** O texto bruto continua disponível para quem está depurando. */
  it('preserva o corpo original no erro', async () => {
    fetchMock.mockResolvedValueOnce(respostaCrua(404, PAGINA_404))

    const erro: any = await api.post('/auth/register', {}).catch((e) => e)

    expect(erro.status).toBe(404)
    expect(erro.body.corpoBruto).toBe(PAGINA_404)
  })

  it('fala de instabilidade quando o servidor devolve 5xx sem JSON', async () => {
    fetchMock.mockResolvedValueOnce(respostaCrua(502, '<html>Bad Gateway</html>'))

    const erro: any = await api.post('/projetos', {}).catch((e) => e)

    expect(erro.message).toMatch(/tente de novo/i)
  })
})

/**
 * CORS recusado e rede caída chegam iguais no navegador: o fetch rejeita com
 * "Failed to fetch". São três palavras em inglês para quem só queria criar uma
 * conta — e a causa mais comum em produção é a origem fora da lista do
 * servidor, coisa que a tela não tem como adivinhar.
 */
describe('falha de rede', () => {
  it('traduz "Failed to fetch" para algo acionável', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))

    const erro: any = await api.post('/auth/login', {}).catch((e) => e)

    expect(erro.message).toMatch(/não foi possível falar com o servidor/i)
    expect(erro.status).toBe(0)
  })

  it('vale também para upload', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))

    const erro: any = await apiUpload('/artes/upload', new FormData()).catch((e) => e)

    expect(erro.message).toMatch(/não foi possível falar com o servidor/i)
  })
})

describe('renovação entre abas e respostas inesperadas', () => {
  function comLock() {
    const request = vi.fn(
      async (
        _nome: string,
        _opcoes: unknown,
        executar: () => Promise<unknown>,
      ) => executar(),
    )
    vi.stubGlobal('navigator', { locks: { request } })
    return request
  }

  it('reutiliza o cookie renovado em outra aba antes de rotacionar novamente', async () => {
    const lock = comLock()
    fetchMock
      .mockResolvedValueOnce(resposta(401))
      .mockResolvedValueOnce(resposta(200, { data: USUARIO }))
      .mockResolvedValueOnce(resposta(200, { data: [] }))
    await expect(api.get('/projetos')).resolves.toEqual({ data: [] })
    expect(lock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls.filter(([url]) => String(url).includes('/auth/refresh'))).toHaveLength(0)
  })

  it('renova sob o lock quando o cookie continua expirado', async () => {
    comLock()
    fetchMock
      .mockResolvedValueOnce(resposta(401))
      .mockResolvedValueOnce(resposta(401))
      .mockResolvedValueOnce(resposta(200, { data: { usuario: USUARIO } }))
      .mockResolvedValueOnce(resposta(200, { data: [] }))
    await expect(api.get('/projetos')).resolves.toEqual({ data: [] })
    expect(fetchMock.mock.calls.filter(([url]) => String(url).includes('/auth/refresh'))).toHaveLength(1)
  })

  it('duas abas com estado independente compartilham somente uma rotação', async () => {
    let fila: Promise<unknown> = Promise.resolve()
    vi.stubGlobal('navigator', { locks: {
      request: (_nome: string, _opcoes: unknown, executar: () => Promise<unknown>) => {
        const resultado = fila.then(executar)
        fila = resultado.catch(() => undefined)
        return resultado
      },
    } })
    vi.resetModules()
    const outraAba = await import('../api')
    outraAba.esquecerRenovacao()
    let cookieValido = false
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('/auth/refresh')) {
        cookieValido = true
        return resposta(200, { data: { usuario: USUARIO } })
      }
      if (url.endsWith('/auth/me')) {
        return cookieValido ? resposta(200, { data: USUARIO }) : resposta(401)
      }
      return cookieValido ? resposta(200, { data: [] }) : resposta(401)
    })
    await Promise.all([api.get('/projetos'), outraAba.api.get('/projetos')])
    expect(fetchMock.mock.calls.filter(([url]) => String(url).includes('/auth/refresh'))).toHaveLength(1)
  })

  it.each([400, 403, 404, 429, 502, 503])('refresh %s não apaga perfil nem informa sessão expirada', async (status) => {
    localStorage.setItem('viu_user', JSON.stringify({ id: 'usuario' }))
    fetchMock.mockResolvedValueOnce(resposta(401)).mockResolvedValueOnce(resposta(status))
    await expect(api.get('/projetos', { redirecionarNo401: false })).rejects.toMatchObject({ status: 503 })
    expect(localStorage.getItem('viu_user')).toContain('usuario')
  })

  it('refresh 200 em formato inesperado não finge sessão renovada nem apaga o perfil', async () => {
    localStorage.setItem('viu_user', JSON.stringify(USUARIO))
    fetchMock
      .mockResolvedValueOnce(resposta(401, {}))
      .mockResolvedValueOnce(resposta(200, { data: { outraCoisa: true } }))
    await expect(
      api.get('/projetos', { redirecionarNo401: false }),
    ).rejects.toMatchObject({ status: 503 })
    expect(localStorage.getItem('viu_user')).toContain('ana@viu.com')
  })
})

describe('401 em rota pública de autenticação', () => {
  it('senha errada volta com a mensagem do servidor, sem tentar renovar sessão', async () => {
    fetchMock.mockResolvedValueOnce(
      resposta(401, { message: 'Email ou senha inválidos', success: false }),
    )

    await expect(
      api.post('/auth/login', { email: 'ana@viu.com', senha: 'errada' }),
    ).rejects.toMatchObject({ status: 401, message: 'Email ou senha inválidos' })

    // Uma ida só: nada de /auth/refresh queimando cota nem de mensagem
    // "sessão expirada" por cima do erro verdadeiro.
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('conta sem senha sobe com a mensagem e o código do servidor, sem virar sessão expirada', async () => {
    fetchMock.mockResolvedValueOnce(
      resposta(401, {
        message: 'Esta conta ainda não tem senha. Use "esqueci minha senha" para definir a sua.',
        codigo: 'CONTA_SEM_SENHA',
        success: false,
      }),
    )

    await expect(
      api.post('/auth/login', { email: 'cliente@viu.com', senha: 'qualquer' }),
    ).rejects.toMatchObject({
      status: 401,
      message: 'Esta conta ainda não tem senha. Use "esqueci minha senha" para definir a sua.',
      codigoServidor: 'CONTA_SEM_SENHA',
    })
    // Nem renovação nem redirect: não há sessão para expirar.
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('429 no login não repete o POST e preserva Retry-After', async () => {
    fetchMock.mockResolvedValueOnce(
      resposta(429, {}, { 'retry-after': '42' }),
    )

    await expect(
      api.post('/auth/login', { email: 'ana@viu.com', senha: 'x' }),
    ).rejects.toMatchObject({ status: 429, retryAfterSegundos: 42 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('corpo e Content-Type', () => {
  it('GET e DELETE não mandam Content-Type de JSON sem corpo', async () => {
    fetchMock.mockResolvedValue(resposta(200, { data: [] }))
    await api.get('/projetos')
    await api.delete('/projetos/abc')

    for (const [, init] of fetchMock.mock.calls) {
      expect(init.body).toBeUndefined()
      expect(init.headers['Content-Type']).toBeUndefined()
    }
  })

  it('POST sem dados manda {} com Content-Type (logout e afins)', async () => {
    fetchMock.mockResolvedValueOnce(resposta(200, { success: true }))
    await api.post('/auth/logout')

    const [, init] = fetchMock.mock.calls[0]
    expect(init.body).toBe('{}')
    expect(init.headers['Content-Type']).toBe('application/json')
    expect(init.credentials).toBe('include')
  })
})

describe('timeout e cancelamento', () => {
  it('servidor que nunca responde vira erro de timeout, não tela travada', async () => {
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          )
        }),
    )

    await expect(api.get('/projetos', { timeoutMs: 10 })).rejects.toMatchObject({
      status: 0,
      codigo: 'TIMEOUT',
    })
  })

  it('cancelamento de quem chama é distinguível de falha de rede', async () => {
    const controlador = new AbortController()
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          )
        }),
    )

    const promessa = api.get('/projetos', { signal: controlador.signal })
    controlador.abort()
    await expect(promessa).rejects.toMatchObject({ status: 0, codigo: 'CANCELADO' })
  })
})

describe('getAll', () => {
  it('pagina no teto de 100 e junta todas as páginas', async () => {
    fetchMock
      .mockResolvedValueOnce(
        resposta(200, {
          data: Array.from({ length: 100 }, (_, i) => ({ id: i })),
          pagination: { page: 1, limit: 100, total: 101 },
        }),
      )
      .mockResolvedValueOnce(
        resposta(200, {
          data: [{ id: 100 }],
          pagination: { page: 2, limit: 100, total: 101 },
        }),
      )

    const itens = await getAll<{ id: number }>('/artes?projetoId=p1')
    expect(itens).toHaveLength(101)
    expect(String(fetchMock.mock.calls[0][0])).toContain('limit=100')
    expect(String(fetchMock.mock.calls[0][0])).not.toContain('limit=200')
  })

  it('resposta fora do formato paginado é erro explícito, não lista truncada', async () => {
    fetchMock.mockResolvedValueOnce(resposta(200, { data: 'não é lista' }))
    await expect(getAll('/artes')).rejects.toMatchObject({
      codigo: 'RESPOSTA_INVALIDA',
    })
  })
})
