'use client'

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { api, erroDeRespostaInvalida, esquecerRenovacao, type ApiError } from '@/lib/api'
import {
  perfilUsuarioSchema,
  respostaLoginSchema,
  respostaMeSchema,
  respostaSessaoSchema,
} from '@/lib/schemas'
import { limparCacheSidebar } from '@/lib/sidebarRequestCache'

export type UserProfile = {
  id: string
  nome: string
  email: string
  avatar?: string | null
  // ADMIN existe no backend (o seed cria admin@viu.com) e faltava aqui, então
  // qualquer checagem por admin no front era erro de tipo.
  tipo: 'DESIGNER' | 'CLIENTE' | 'ADMIN'
  emailVerificado?: boolean
  /**
   * Piloto financeiro do servidor (`FINANCEIRO_APENAS_ADMIN`), vindo das
   * respostas de sessão. Ausente = desconhecido: o front assume só-ADM
   * até o servidor confirmar (ver lib/financeiro.ts).
   */
  financeiroApenasAdmin?: boolean
  /** Quando o tour de boas-vindas foi visto ou pulado. `null` = ainda não. */
  tourDispensadoEm?: string | null
  /**
   * Preenchido quando um admin está DENTRO desta conta, em modo leitura.
   *
   * Vem de `/auth/me` porque é a única rota que toda tela consulta — a faixa de
   * aviso nasce daqui sem cada página lembrar de perguntar. O nome do admin vem
   * junto: um id na faixa não avisa ninguém de nada.
   */
  impersonacao?: { adminId: string; adminNome: string; adminEmail: string } | null
}

type AuthContextType = {
  user: UserProfile | null
  signIn: (email: string, senha: string, captchaToken?: string) => Promise<void>
  /**
   * Conclui o login com 2FA. Recebe o `desafio2FA` que o login devolveu —
   * token assinado de 5 minutos que prova que a senha já foi conferida — e
   * não o userId: o backend deriva o usuário do desafio e recusa
   * userId + código sozinhos.
   */
  completeTwoFactorLogin: (desafio2FA: string, code: string) => Promise<void>
  /** Entrada do cliente pelo link da arte, com o código que chegou no e-mail. */
  entrarComCodigo: (tokenDoLink: string, codigo: string) => Promise<void>
  /**
   * Encerra a sessão no servidor e só então sai da tela.
   * Devolve `true` quando o servidor confirmou (ou já não havia sessão) e
   * `false` quando não deu para confirmar — nesse caso a pessoa sai da
   * interface mesmo assim, mas é avisada, em vez de o sucesso ser fingido.
   */
  signOut: () => Promise<boolean>
  updateUser: (patch: Partial<UserProfile>) => void
  /** Refaz /auth/me. Devolve o perfil atualizado, ou null se a sessão caiu. */
  recarregar: () => Promise<UserProfile | null>
  loading: boolean
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

/**
 * Sessão do usuário.
 *
 * A credencial vive em cookie HttpOnly gravado pelo backend — este arquivo não
 * tem acesso a ela, e é esse o ponto: um XSS na página não encontra token
 * nenhum para roubar.
 *
 * O que fica no localStorage é só o perfil (nome, e-mail, tipo), para a
 * interface não piscar deslogada enquanto `/auth/me` responde. Não é
 * credencial: apagá-lo não derruba a sessão, e mantê-lo não sustenta nenhuma.
 */
const USER_KEY = 'viu_user'

function lerPerfilEmCache(): UserProfile | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(USER_KEY)
    if (!raw) return null
    // Cache adulterado/velho não vira interface logada: sem o mínimo do
    // perfil, ele é descartado e quem decide é o /auth/me.
    const perfil = perfilUsuarioSchema.safeParse(JSON.parse(raw))
    if (!perfil.success) return null
    // A flag do piloto NÃO vem do cache: ela pode ter virado no servidor
    // desde a última visita, e o financeiro não pode piscar para quem não
    // é ADM com base numa foto velha. Sem ela, vale só-ADM até o /auth/me.
    const resto = { ...(perfil.data as UserProfile) }
    delete resto.financeiroApenasAdmin
    return resto
  } catch {
    return null
  }
}

function guardarPerfil(usuario: UserProfile | null) {
  try {
    if (usuario) localStorage.setItem(USER_KEY, JSON.stringify(usuario))
    else localStorage.removeItem(USER_KEY)
  } catch {
    // Modo privado ou storage indisponível: só perdemos a hidratação otimista.
  }
}

const MENSAGEM_RESPOSTA_INVALIDA =
  'Recebemos uma resposta inesperada do servidor ao entrar. Tente de novo em instantes.'

/**
 * O desafio de 2FA acabou (expirou, ou nem chegou a existir nesta tela).
 *
 * É um erro à parte porque o próximo passo é outro: código errado pede
 * digitar de novo; desafio vencido pede refazer o login inteiro, senha
 * inclusive. A tela distingue por `desafioExpirado`, não pela frase.
 */
export type ErroDesafio2FA = Error & { desafioExpirado: true }

export const MENSAGEM_DESAFIO_EXPIRADO =
  'A verificação em dois fatores expirou (ela vale 5 minutos). Faça login novamente para receber um novo código.'

function erroDesafioExpirado(mensagem: string): ErroDesafio2FA {
  const err = new Error(mensagem) as ErroDesafio2FA
  err.desafioExpirado = true
  return err
}

/**
 * Confirma que o cookie de sessão realmente voltou com o navegador.
 *
 * Login 200 não prova sessão utilizável: se front e API estão em domínios
 * registráveis diferentes e o cookie sai com SameSite=Lax (o padrão do
 * backend), o navegador aceita o Set-Cookie mas NÃO envia o cookie nas
 * chamadas fetch cross-site seguintes. O sintoma é o loop clássico: entra,
 * cai no dashboard, /auth/me responde 401, volta ao login — sem nenhuma
 * mensagem, parecendo que a senha ou a conta estão erradas. Foi o relato
 * de novembro (viu.sansadigital.com.br × API em *.up.railway.app).
 *
 * Perguntar /auth/me logo depois do login transforma esse loop silencioso
 * numa mensagem acionável na tela certa. A correção de verdade é de
 * deploy (SameSite=None;Secure ou API em subdomínio do mesmo domínio);
 * daqui, o que dá é não fingir que entrou.
 *
 * Devolve o perfil que confirmou a sessão: ele é completo, e o da resposta de
 * login é só um resumo.
 *
 * Só 401 definitivo bloqueia: rede caída/5xx/429 depois de um login aceito
 * não prova cookie quebrado, e travar a entrada por isso seria pior.
 */
async function confirmarSessaoAposLogin(): Promise<UserProfile | null> {
  try {
    const res = await api.get<unknown>('/auth/me', { redirecionarNo401: false })
    const validado = respostaMeSchema.safeParse(res)
    if (!validado.success) throw erroDeRespostaInvalida(MENSAGEM_RESPOSTA_INVALIDA, res)
    return validado.data.data as UserProfile
  } catch (erro) {
    if ((erro as ApiError | undefined)?.status === 401) {
      const falha = new Error(
        'Seu login foi aceito, mas o navegador não manteve a sessão. ' +
          'Isso costuma ser cookie bloqueado para este site: permita cookies ' +
          'para o VIU (ou desative o bloqueio de cookies de terceiros) e tente de novo. ' +
          'Se continuar, avise a gente — pode ser configuração do servidor.',
      ) as ApiError
      falha.status = 401
      falha.body = (erro as ApiError).body ?? null
      throw falha
    }
    if ((erro as ApiError | undefined)?.codigo === 'RESPOSTA_INVALIDA') throw erro
    // Indisponibilidade passageira: o login foi aceito, segue o fluxo.
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const router = useRouter()

  useEffect(() => {
    let ativo = true

    // Mostra o perfil em cache de imediato e confirma com o servidor: só ele
    // sabe se o cookie ainda vale. Cache sem sessão vira interface logada que
    // toma 401 na primeira ação.
    setUser(lerPerfilEmCache())

    // `redirecionarNo401: false`: esta chamada é uma pergunta, não uma ação.
    // Um 401 aqui significa "visitante anônimo" e precisa virar `setUser(null)`
    // — sem isso o cliente HTTP mandava a pessoa para /login em toda página
    // pública, e como o redirect empilha histórico, o botão Voltar não saía.
    api
      .get<unknown>('/auth/me', { redirecionarNo401: false })
      .then((res) => {
        if (!ativo) return
        const validado = respostaMeSchema.safeParse(res)
        // 200 em formato inesperado não é perfil: mantém o cache e deixa a
        // próxima ação decidir, em vez de gravar lixo como usuário.
        if (!validado.success) return
        setUser(validado.data.data as UserProfile)
        guardarPerfil(validado.data.data as UserProfile)
      })
      .catch((erro: unknown) => {
        if (!ativo) return
        // Só 401 significa "visitante anônimo". Rede que caiu, 5xx ou cota
        // estourada significam "não deu para perguntar" — e aí derrubar o
        // perfil mostra interface deslogada a quem tem sessão boa. Medido: um
        // único /auth/me abortado apagava o cache com a sessão respondendo 200.
        if ((erro as ApiError | undefined)?.status !== 401) return
        setUser(null)
        guardarPerfil(null)
      })
      .finally(() => {
        if (ativo) setLoading(false)
      })

    return () => {
      ativo = false
    }
  }, [])

  const signIn = useCallback(async (email: string, senha: string, captchaToken?: string) => {
    const bruto = await api.post<unknown>('/auth/login', {
      // Espaço de copiar/colar e maiúscula de teclado móvel não são a senha
      // errada: o e-mail vai aparado. A caixa é preservada de propósito —
      // contas antigas podem ter sido gravadas com maiúsculas e o backend
      // compara o e-mail como texto exato.
      email: email.trim(),
      senha,
      ...(captchaToken ? { captchaToken } : {}),
    })

    const validado = respostaLoginSchema.safeParse(bruto)
    if (!validado.success) {
      throw erroDeRespostaInvalida(MENSAGEM_RESPOSTA_INVALIDA, bruto)
    }

    const data = validado.data.data
    const desafio2fa = data as {
      requires2FA?: boolean
      userId?: string
      desafio2FA?: string
    }
    if (desafio2fa.requires2FA && desafio2fa.userId) {
      /*
       * O desafio viaja no erro até a tela, que o guarda em estado (memória)
       * e o devolve na conclusão. Nunca em localStorage: é uma credencial
       * de curta duração — quem o lê junto de um código válido entra sem a
       * senha, que é exatamente o buraco que ele veio fechar. O schema já
       * exige o campo; sem ele nem chegamos aqui.
       */
      const err = new Error('2FA_REQUIRED') as Error & {
        userId: string
        desafio2FA: string
      }
      err.userId = desafio2fa.userId
      err.desafio2FA = desafio2fa.desafio2FA ?? ''
      throw err
    }
    if (!('usuario' in data) || !data.usuario) {
      throw erroDeRespostaInvalida(MENSAGEM_RESPOSTA_INVALIDA, bruto)
    }

    // A resposta traz só o usuário: o token vem nos cookies do Set-Cookie.
    // Antes de navegar, confirma que o cookie volta (ver acima).
    const perfil = (await confirmarSessaoAposLogin()) ?? (data.usuario as UserProfile)
    setUser(perfil)
    guardarPerfil(perfil)
  }, [])

  const completeTwoFactorLogin = useCallback(async (desafio2FA: string, code: string) => {
    /*
     * Sem desafio não há o que tentar: recarregar a página no meio do 2FA,
     * por exemplo, perde o estado onde ele morava. Mandar só o código
     * voltaria recusado do servidor com cara de código errado; dizer o que
     * aconteceu manda a pessoa para o passo certo, que é entrar de novo.
     */
    if (!desafio2FA) {
      throw erroDesafioExpirado(MENSAGEM_DESAFIO_EXPIRADO)
    }
    let bruto: unknown
    try {
      bruto = await api.post<unknown>('/auth/2fa/login', { desafio2FA, code })
    } catch (erro) {
      // Desafio vencido/inválido volta do servidor como 400 com esta frase;
      // marcamos o erro para a tela voltar ao login em vez de pedir outro
      // código contra um desafio que já morreu.
      const mensagem = erro instanceof Error ? erro.message : ''
      if (/desafio de 2fa/i.test(mensagem)) {
        throw erroDesafioExpirado(MENSAGEM_DESAFIO_EXPIRADO)
      }
      throw erro
    }
    const validado = respostaSessaoSchema.safeParse(bruto)
    if (!validado.success) {
      throw erroDeRespostaInvalida(MENSAGEM_RESPOSTA_INVALIDA, bruto)
    }
    const perfil = (await confirmarSessaoAposLogin()) ?? (validado.data.data.usuario as UserProfile)
    setUser(perfil)
    guardarPerfil(perfil)
  }, [])

  const entrarComCodigo = useCallback(async (tokenDoLink: string, codigo: string) => {
    const bruto = await api.post<unknown>(
      `/links/${encodeURIComponent(tokenDoLink)}/acesso/entrar`,
      { codigo },
      { redirecionarNo401: false },
    )
    const validado = respostaSessaoSchema.safeParse(bruto)
    if (!validado.success) {
      throw erroDeRespostaInvalida(MENSAGEM_RESPOSTA_INVALIDA, bruto)
    }
    const perfil = (await confirmarSessaoAposLogin()) ?? (validado.data.data.usuario as UserProfile)
    setUser(perfil)
    guardarPerfil(perfil)
  }, [])

  /**
   * Busca o perfil no servidor de novo.
   *
   * `updateUser` só mexe no estado local, o que serve para refletir algo que
   * esta aba acabou de mudar. Não serve para "Já verifiquei": a confirmação do
   * e-mail acontece em outra aba (a do link), e só o servidor sabe que ela
   * ocorreu.
   */
  const recarregar = useCallback(async (): Promise<UserProfile | null> => {
    try {
      const bruto = await api.get<unknown>('/auth/me', { redirecionarNo401: false })
      const validado = respostaMeSchema.safeParse(bruto)
      if (!validado.success) {
        throw erroDeRespostaInvalida(
          'Recebemos uma resposta inesperada do servidor. Tente de novo em instantes.',
          bruto,
        )
      }
      setUser(validado.data.data as UserProfile)
      guardarPerfil(validado.data.data as UserProfile)
      return validado.data.data as UserProfile
    } catch (erro) {
      if ((erro as ApiError | undefined)?.status === 401) {
        setUser(null)
        guardarPerfil(null)
        return null
      }
      // Falha de rede/cota não prova que a sessão acabou.
      throw erro
    }
  }, [])

  const updateUser = useCallback((patch: Partial<UserProfile>) => {
    setUser((prev) => {
      if (!prev) return prev
      const updated = { ...prev, ...patch }
      guardarPerfil(updated)
      return updated
    })
  }, [])

  const signOut = useCallback(async (): Promise<boolean> => {
    /*
     * Quem apaga os cookies e revoga a sessão é o servidor; daqui não há
     * como remover um HttpOnly.
     *
     * Antes isto era um fetch solto, sem await, com Content-Type de JSON e
     * corpo nenhum — a combinação que o Fastify recusa com 400 — e o erro
     * era engolido por um `.catch(() => {})`. A tela ia para /login na hora
     * e a sessão continuava válida no backend: "sair" era só visual.
     *
     * Agora passa pelo cliente central (corpo `{}`, timeout, e 401 tenta
     * renovar antes — sessão com acesso vencido mas refresh vivo é
     * revogada de verdade, não abandonada), aguarda a resposta e só então
     * limpa e navega. Se o servidor não confirmar, a pessoa sai da
     * interface mesmo assim — ninguém fica preso logado por falha de rede —
     * mas é avisada de que o encerramento não foi confirmado.
     */
    let confirmado = false
    try {
      await api.post(
        '/auth/logout',
        {},
        { redirecionarNo401: false, timeoutMs: 10_000 },
      )
      confirmado = true
    } catch (erro) {
      // 401 aqui é "já não havia sessão" — o objetivo foi atingido.
      confirmado = (erro as ApiError | undefined)?.status === 401
      if (!confirmado) {
        toast.error(
          'Você saiu desta tela, mas não conseguimos confirmar o encerramento ' +
            'da sessão no servidor. Se estiver num aparelho compartilhado, ' +
            'feche o navegador e tente sair de novo quando a conexão voltar.',
        )
      }
    } finally {
      guardarPerfil(null)
      setUser(null)
      esquecerRenovacao()
      limparCacheSidebar()
      router.replace('/login')
    }
    return confirmado
  }, [router])

  return (
    <AuthContext.Provider value={{ user, signIn, completeTwoFactorLogin, entrarComCodigo, signOut, updateUser, recarregar, loading }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextType {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth deve ser usado dentro de um AuthProvider')
  return ctx
}
