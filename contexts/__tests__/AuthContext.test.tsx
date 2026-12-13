import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { AuthProvider, useAuth } from '../AuthContext'

const replace = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace }) }))

const get = vi.fn()
const post = vi.fn()
vi.mock('@/lib/api', () => ({
  api: {
    get: (...a: unknown[]) => get(...a),
    post: (...a: unknown[]) => post(...a),
  },
  esquecerRenovacao: vi.fn(),
  erroDeRespostaInvalida: (mensagem: string, body: unknown) =>
    Object.assign(new Error(mensagem), { status: 502, body, codigo: 'RESPOSTA_INVALIDA' }),
}))

const toastError = vi.fn()
vi.mock('sonner', () => ({ toast: { error: (...a: unknown[]) => toastError(...a) } }))

let resultadoLogout: boolean | undefined
let erroLogin: string | undefined
function Sonda() {
  const { user, loading, recarregar, signIn, signOut } = useAuth()
  if (loading) return <span>carregando</span>
  return (
    <>
      <span>{user ? `logada: ${user.nome}` : 'anônima'}</span>
      <button onClick={() => recarregar().catch(() => {})}>Atualizar</button>
      <button
        onClick={() =>
          signIn(' ana@viu.com ', 'senha').catch((e: Error) => {
            erroLogin = e.message
          })
        }
      >
        Entrar
      </button>
      <button
        onClick={() => {
          void signOut().then((ok) => {
            resultadoLogout = ok
          })
        }}
      >
        Sair
      </button>
    </>
  )
}

function erroDe(status: number) {
  return Object.assign(new Error('falhou'), { status, body: null })
}

const PERFIL = { id: 'u1', nome: 'Ana Silva', email: 'ana@viu.com', tipo: 'DESIGNER' }

/*
 * Ser deslogada do nada foi o relato que abriu este trabalho, e a sondagem de
 * sessão é um dos caminhos: `/auth/me` falha, o `.catch` derruba o perfil, e a
 * interface passa a se comportar como se a pessoa fosse visitante.
 *
 * O que separa os casos é o status. 401 é o servidor dizendo "você não está
 * logada" — resposta legítima, e aí limpar é certo. Qualquer outra falha
 * significa "não deu para perguntar", e a sessão pode estar perfeitamente boa.
 */
describe('AuthProvider: falha ao sondar a sessão', () => {
  beforeEach(() => {
    get.mockReset()
    localStorage.clear()
    localStorage.setItem('viu_user', JSON.stringify(PERFIL))
  })

  it('401 em /auth/me significa visitante: limpa o perfil', async () => {
    get.mockRejectedValue(erroDe(401))
    render(<AuthProvider><Sonda /></AuthProvider>)

    await waitFor(() => expect(screen.getByText('anônima')).toBeInTheDocument())
    expect(localStorage.getItem('viu_user')).toBeNull()
  })

  it('rede caída não é visitante: o perfil em cache fica', async () => {
    // `buscar` traduz falha de rede em erro com status 0.
    get.mockRejectedValue(erroDe(0))
    render(<AuthProvider><Sonda /></AuthProvider>)

    await waitFor(() => expect(screen.getByText('logada: Ana Silva')).toBeInTheDocument())
    expect(localStorage.getItem('viu_user')).not.toBeNull()
  })

  it('renovação indisponível não é visitante: o perfil em cache fica', async () => {
    /*
     * O caso composto, e o que escapava: o token de acesso venceu (401 na
     * chamada) E a renovação não respondeu (5xx/429). O cliente HTTP lançava
     * 401 nos dois desfechos, então o filtro aqui lia "visitante" e apagava o
     * perfil de quem tinha sessão boa. Agora esse desfecho vem como 503.
     */
    get.mockRejectedValue(erroDe(503))
    render(<AuthProvider><Sonda /></AuthProvider>)

    await waitFor(() => expect(screen.getByText('logada: Ana Silva')).toBeInTheDocument())
    expect(localStorage.getItem('viu_user')).not.toBeNull()
  })
})

it.each([0, 429, 503])('recarregar preserva o perfil quando a API falha (%s)', async status => {
  get.mockReset()
  localStorage.setItem('viu_user', JSON.stringify(PERFIL))
  get.mockResolvedValueOnce({ data: PERFIL }).mockRejectedValueOnce(erroDe(status))
  render(<AuthProvider><Sonda /></AuthProvider>)
  await screen.findByText('logada: Ana Silva')
  fireEvent.click(screen.getByText('Atualizar'))
  await waitFor(() => expect(get).toHaveBeenCalledTimes(2))
  expect(screen.getByText('logada: Ana Silva')).toBeInTheDocument()
  expect(localStorage.getItem('viu_user')).not.toBeNull()
})

describe('login', () => {
  beforeEach(() => {
    get.mockReset()
    post.mockReset()
    replace.mockReset()
    erroLogin = undefined
    localStorage.clear()
    // Sondagem inicial: visitante anônimo.
    get.mockRejectedValueOnce(erroDe(401))
  })

  it('confirma a sessão depois do login e só então marca como logada', async () => {
    post.mockResolvedValueOnce({ data: { usuario: PERFIL }, success: true })
    get.mockResolvedValueOnce({ data: PERFIL })
    render(<AuthProvider><Sonda /></AuthProvider>)
    await screen.findByText('anônima')

    fireEvent.click(screen.getByText('Entrar'))
    await screen.findByText('logada: Ana Silva')
    // E-mail aparado antes de ir ao servidor.
    expect(post).toHaveBeenCalledWith('/auth/login', {
      email: 'ana@viu.com',
      senha: 'senha',
    })
    expect(localStorage.getItem('viu_user')).toContain('ana@viu.com')
  })

  it('login aceito mas cookie que não volta vira mensagem, não loop', async () => {
    // O sintoma cross-site (SameSite=Lax com API em outro domínio): login
    // 200, /auth/me 401 logo em seguida.
    post.mockResolvedValueOnce({ data: { usuario: PERFIL }, success: true })
    get.mockRejectedValueOnce(erroDe(401))
    render(<AuthProvider><Sonda /></AuthProvider>)
    await screen.findByText('anônima')

    fireEvent.click(screen.getByText('Entrar'))
    await waitFor(() => expect(erroLogin).toMatch(/não manteve a sessão/i))
    expect(screen.getByText('anônima')).toBeInTheDocument()
    expect(localStorage.getItem('viu_user')).toBeNull()
  })

  it('resposta de login fora do formato não grava perfil nem navega', async () => {
    post.mockResolvedValueOnce({ data: { outraCoisa: true }, success: true })
    render(<AuthProvider><Sonda /></AuthProvider>)
    await screen.findByText('anônima')

    fireEvent.click(screen.getByText('Entrar'))
    await waitFor(() => expect(erroLogin).toMatch(/resposta inesperada/i))
    expect(screen.getByText('anônima')).toBeInTheDocument()
  })
})

let erro2fa: (Error & { desafio2FA?: string; desafioExpirado?: boolean }) | undefined
function Sonda2FA() {
  const { user, loading, signIn, completeTwoFactorLogin } = useAuth()
  if (loading) return <span>carregando</span>
  return (
    <>
      <span>{user ? `logada: ${user.nome}` : 'anônima'}</span>
      <button
        onClick={() =>
          signIn('ana@viu.com', 'senha').catch((e: Error) => {
            erro2fa = e
          })
        }
      >
        Entrar
      </button>
      <button
        onClick={() =>
          completeTwoFactorLogin('desafio-assinado', '123456').catch((e: Error) => {
            erro2fa = e
          })
        }
      >
        Concluir 2FA
      </button>
      <button
        onClick={() =>
          completeTwoFactorLogin('', '123456').catch((e: Error) => {
            erro2fa = e
          })
        }
      >
        Concluir sem desafio
      </button>
    </>
  )
}

describe('login com 2FA — desafio assinado', () => {
  beforeEach(() => {
    get.mockReset()
    post.mockReset()
    erro2fa = undefined
    localStorage.clear()
    get.mockRejectedValueOnce(erroDe(401))
  })

  it('o desafio do login chega à tela e nada dele vai para o localStorage', async () => {
    post.mockResolvedValueOnce({
      data: { requires2FA: true, userId: 'u1', desafio2FA: 'desafio-assinado' },
      success: true,
    })
    render(<AuthProvider><Sonda2FA /></AuthProvider>)
    await screen.findByText('anônima')

    fireEvent.click(screen.getByText('Entrar'))
    await waitFor(() => expect(erro2fa?.message).toBe('2FA_REQUIRED'))
    expect(erro2fa?.desafio2FA).toBe('desafio-assinado')
    // Credencial de curta duração não mora em storage legível por script.
    expect(localStorage.getItem('viu_user')).toBeNull()
    expect(localStorage.length).toBe(0)
  })

  it('login com 2FA sem desafio é resposta inválida, não tela de código', async () => {
    post.mockResolvedValueOnce({
      data: { requires2FA: true, userId: 'u1' },
      success: true,
    })
    render(<AuthProvider><Sonda2FA /></AuthProvider>)
    await screen.findByText('anônima')

    fireEvent.click(screen.getByText('Entrar'))
    await waitFor(() => expect(erro2fa?.message).toMatch(/resposta inesperada/i))
  })

  it('a conclusão manda desafio + código, sem userId solto', async () => {
    post.mockResolvedValueOnce({ data: { usuario: PERFIL }, success: true })
    get.mockResolvedValueOnce({ data: PERFIL })
    render(<AuthProvider><Sonda2FA /></AuthProvider>)
    await screen.findByText('anônima')

    fireEvent.click(screen.getByText('Concluir 2FA'))
    await screen.findByText('logada: Ana Silva')
    expect(post).toHaveBeenCalledWith('/auth/2fa/login', {
      desafio2FA: 'desafio-assinado',
      code: '123456',
    })
  })

  it('sem desafio, nem tenta: manda refazer o login', async () => {
    render(<AuthProvider><Sonda2FA /></AuthProvider>)
    await screen.findByText('anônima')

    fireEvent.click(screen.getByText('Concluir sem desafio'))
    await waitFor(() => expect(erro2fa?.desafioExpirado).toBe(true))
    expect(erro2fa?.message).toMatch(/faça login novamente/i)
    expect(post).not.toHaveBeenCalled()
  })

  it('desafio expirado no servidor vira o mesmo recado de refazer o login', async () => {
    post.mockRejectedValueOnce(
      Object.assign(
        new Error('Desafio de 2FA inválido ou expirado. Faça login novamente.'),
        { status: 400, body: null },
      ),
    )
    render(<AuthProvider><Sonda2FA /></AuthProvider>)
    await screen.findByText('anônima')

    fireEvent.click(screen.getByText('Concluir 2FA'))
    await waitFor(() => expect(erro2fa?.desafioExpirado).toBe(true))
    expect(erro2fa?.message).toMatch(/expirou.*faça login novamente/i)
    expect(screen.getByText('anônima')).toBeInTheDocument()
  })

  it('código errado continua sendo código errado, sem derrubar o desafio', async () => {
    post.mockRejectedValueOnce(
      Object.assign(new Error('Código 2FA inválido'), { status: 400, body: null }),
    )
    render(<AuthProvider><Sonda2FA /></AuthProvider>)
    await screen.findByText('anônima')

    fireEvent.click(screen.getByText('Concluir 2FA'))
    await waitFor(() => expect(erro2fa?.message).toBe('Código 2FA inválido'))
    expect(erro2fa?.desafioExpirado).toBeUndefined()
  })
})

describe('logout', () => {
  beforeEach(() => {
    get.mockReset()
    post.mockReset()
    replace.mockReset()
    toastError.mockReset()
    resultadoLogout = undefined
    localStorage.clear()
    localStorage.setItem('viu_user', JSON.stringify(PERFIL))
    get.mockResolvedValue({ data: PERFIL })
  })

  it('aguarda o servidor, limpa o perfil e só então vai ao login', async () => {
    let liberar: (v: unknown) => void = () => {}
    post.mockImplementationOnce(
      () => new Promise((resolve) => { liberar = resolve }),
    )
    render(<AuthProvider><Sonda /></AuthProvider>)
    await screen.findByText('logada: Ana Silva')

    fireEvent.click(screen.getByText('Sair'))
    // Enquanto o servidor não confirma, nada de fingir que já saiu.
    expect(replace).not.toHaveBeenCalled()
    expect(post).toHaveBeenCalledWith(
      '/auth/logout',
      {},
      expect.objectContaining({ redirecionarNo401: false }),
    )

    liberar({ success: true })
    await waitFor(() => expect(resultadoLogout).toBe(true))
    expect(replace).toHaveBeenCalledWith('/login')
    expect(localStorage.getItem('viu_user')).toBeNull()
    expect(toastError).not.toHaveBeenCalled()
  })

  it('falha do servidor não prende a pessoa, mas também não finge sucesso', async () => {
    post.mockRejectedValueOnce(erroDe(0))
    render(<AuthProvider><Sonda /></AuthProvider>)
    await screen.findByText('logada: Ana Silva')

    fireEvent.click(screen.getByText('Sair'))
    await waitFor(() => expect(resultadoLogout).toBe(false))
    expect(replace).toHaveBeenCalledWith('/login')
    expect(localStorage.getItem('viu_user')).toBeNull()
    expect(toastError).toHaveBeenCalledWith(
      expect.stringMatching(/não conseguimos confirmar o encerramento/i),
    )
  })

  it('401 no logout é sessão já encerrada, não erro', async () => {
    post.mockRejectedValueOnce(erroDe(401))
    render(<AuthProvider><Sonda /></AuthProvider>)
    await screen.findByText('logada: Ana Silva')

    fireEvent.click(screen.getByText('Sair'))
    await waitFor(() => expect(resultadoLogout).toBe(true))
    expect(toastError).not.toHaveBeenCalled()
  })
})
