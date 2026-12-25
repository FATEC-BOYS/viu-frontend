import { describe, it, expect, vi, beforeEach } from 'vitest'
import { StrictMode } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { limparCacheSidebar } from '@/lib/sidebarRequestCache'
import { Sidebar } from '../Sidebar'

/**
 * O menu segue o papel.
 *
 * Antes DESIGNER, CLIENTE e ADMIN viam quase a mesma lista — só a seção
 * Administração era filtrada. O cliente enxergava Equipes, Tarefas, Saques,
 * Extrato e Disputas: telas que o backend recusa com 403 ou que não dizem
 * nada para ele.
 *
 * Estes testes fixam o que cada papel vê, e principalmente o que NÃO vê.
 */

/*
 * O usuário do fixture precisa de `id`.
 *
 * Ele tinha só `tipo`, e isso descrevia um estado que não existe: tanto
 * `POST /auth/login` quanto `GET /auth/me` devolvem `id`. A falta passou
 * despercebida enquanto o efeito dos contadores dependia do OBJETO `user` —
 * qualquer objeto servia. Quando ele passou a depender de `user.id` (para não
 * refazer nove chamadas a cada troca de referência do contexto), o fixture
 * virou um usuário sem identidade e os contadores pararam de ser buscados.
 */
const mockUser = vi.hoisted(() => ({ atual: null as { id: string; tipo: string; financeiroApenasAdmin?: boolean } | null }))

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: mockUser.atual }),
}))
vi.mock('next/navigation', () => ({ usePathname: () => '/dashboard' }))
vi.mock('@/lib/api', () => ({
  api: { get: vi.fn().mockResolvedValue({ pagination: { total: 0 } }) },
}))
vi.mock('@/lib/convites', () => ({
  convitesApi: { listarPendentes: vi.fn().mockResolvedValue([]) },
  convitesEquipeApi: { listarPendentes: vi.fn().mockResolvedValue([]) },
}))

import { api } from '@/lib/api'

function renderComo(tipo: 'DESIGNER' | 'CLIENTE' | 'ADMIN', financeiroApenasAdmin?: boolean) {
  mockUser.atual = { id: 'cusuario00000001', tipo, financeiroApenasAdmin }
  return render(<Sidebar />)
}

const link = (nome: RegExp) => screen.queryByRole('link', { name: nome })

beforeEach(() => {
  localStorage.clear()
  limparCacheSidebar()
  vi.clearAllMocks()
  vi.mocked(api.get).mockResolvedValue({ pagination: { total: 0 } } as never)
})

describe('DESIGNER', () => {
  it('vê o menu de operação completo', () => {
    renderComo('DESIGNER')
    for (const item of [/projetos/i, /artes/i, /prazos/i, /clientes/i, /equipes/i]) {
      expect(link(item)).toBeInTheDocument()
    }
  })

  /** Mandar o link ao cliente é fluxo de revisão, não ajuste de conta. */
  it('tem Links compartilhados em Colaboração, não em Configurações', () => {
    renderComo('DESIGNER')
    expect(link(/links compartilhados/i)).toBeInTheDocument()
    expect(screen.getByText('Colaboração')).toBeInTheDocument()
  })

  it('não vê nada de administração', () => {
    renderComo('DESIGNER')
    expect(screen.queryByText('Administração')).not.toBeInTheDocument()
    expect(link(/usuários/i)).not.toBeInTheDocument()
    expect(link(/status do sistema/i)).not.toBeInTheDocument()
  })
})

describe('CLIENTE', () => {
  it('vê só o que é dele', () => {
    renderComo('CLIENTE')
    expect(link(/dashboard/i)).toBeInTheDocument()
    expect(link(/^convites$/i)).toHaveAttribute('href', '/convites')
    expect(link(/^equipes$/i)).toHaveAttribute('href', '/equipes')
    expect(link(/notificações/i)).toBeInTheDocument()
    // Escopada por clienteId no backend; a página abre em `tipo: 'cliente'`.
    expect(link(/faturas/i)).not.toBeInTheDocument()
    expect(link(/perfil/i)).toBeInTheDocument()
  })

  /*
   * "Projetos" sai do menu do cliente — e esta asserção existe porque a
   * ausência é DE PROPÓSITO, não esquecimento.
   *
   * Era a segunda porta do mesmo cômodo, e a pior: o dashboard dele já abre
   * com "Aguardando você" e lista os projetos dele logo abaixo, com o
   * contexto que lhe importa. `/projetos` entregava a lista do DESIGNER sem
   * adaptação — "+ Novo" como botão principal, "Editar" e "Excluir" em cada
   * cartão (os dois respondendo 403), abas Board e Calendário, e um filtro
   * "Cliente" na tela do próprio cliente.
   *
   * A rota continua existindo e escopada no backend: o que sai é a oferta.
   */
  it('não é mandado para a lista de projetos — a casa dele é o dashboard', () => {
    renderComo('CLIENTE')
    expect(link(/projetos/i)).not.toBeInTheDocument()
  })

  it('o designer continua com a lista de projetos', () => {
    renderComo('DESIGNER')
    expect(link(/projetos/i)).toBeInTheDocument()
  })

  it('não vê as telas que o backend recusa para ele', () => {
    renderComo('CLIENTE')
    for (const item of [
      /saques/i,
      /extrato/i,
      /disputas/i,
      /planos/i,
      /clientes/i,
      /status do sistema/i,
    ]) {
      expect(link(item)).not.toBeInTheDocument()
    }
    expect(screen.queryByText('Administração')).not.toBeInTheDocument()
  })

  /**
   * Eram 7 chamadas no mount para todo papel. Via `api.get` o cliente só
   * busca Notificações (convites vêm de `convitesApi`) — o resto era
   * desperdício, e algumas voltavam 403.
   */
  it('busca só o contador que exibe', async () => {
    renderComo('CLIENTE')
    await waitFor(() => expect(api.get).toHaveBeenCalled())
    const rotas = vi.mocked(api.get).mock.calls.map(([rota]) => rota)
    expect(rotas).toEqual(['/notificacoes?lida=false&limit=1'])
  })
})

/**
 * Tarefas saiu do menu enquanto não existe criador de tarefa no produto: os
 * dois botões de criar tinham um comentário no lugar do onClick, e o único
 * caminho real é "Criar tarefa" sobre um feedback. Sem este teste, repor o
 * item por engano não quebraria nada — e cinco asserções sobre Tarefas foram
 * removidas daqui junto com ele, então o arquivo ficaria sem dizer nada a
 * respeito.
 */
describe('Tarefas escondida', () => {
  it('não aparece no menu de ninguém', () => {
    for (const papel of ['DESIGNER', 'ADMIN', 'CLIENTE'] as const) {
      const { unmount } = renderComo(papel)
      expect(link(/^tarefas$/i)).not.toBeInTheDocument()
      unmount()
    }
  })
})

describe('ADMIN', () => {
  /** Mesmo shell do designer — sem área separada, sem redirect. */
  it('não oferece criação de trabalho do designer ao administrador', () => {
    renderComo('ADMIN')
    for (const item of [/projetos/i, /artes/i, /clientes/i]) {
      expect(link(item)).not.toBeInTheDocument()
    }
  })

  it('tem navegação própria de plataforma', () => {
    renderComo('ADMIN')
    expect(screen.getByText('Plataforma')).toBeInTheDocument()
    expect(link(/usuários/i)).toBeInTheDocument()
    expect(link(/status do sistema/i)).toBeInTheDocument()
  })

  /** A home da área existia sem link nenhum: só se chegava nela digitando a URL. */
  it('leva à visão geral do admin', () => {
    renderComo('ADMIN')
    expect(link(/visão geral/i)).toHaveAttribute('href', '/admin')
  })

  /** Moderação e saque próprio são telas diferentes, com rótulos diferentes. */
  it('distingue a moderação do financeiro da própria conta', () => {
    renderComo('ADMIN')
    expect(link(/saques a moderar/i)).toHaveAttribute('href', '/admin/saques')
    expect(link(/^saques$/i)).toHaveAttribute('href', '/saques')
  })

  it('tem o financeiro da própria conta no menu', () => {
    renderComo('ADMIN')
    expect(screen.getByText('Meu financeiro')).toBeInTheDocument()
    expect(link(/^faturas$/i)).toHaveAttribute('href', '/faturas')
    expect(link(/^extrato$/i)).toHaveAttribute('href', '/extrato')
    expect(link(/^assinaturas$/i)).toHaveAttribute('href', '/assinaturas')
    expect(link(/^planos$/i)).toHaveAttribute('href', '/planos')
  })
})

describe('cabeçalho', () => {
  it('descreve o produto, não "Gestão de Projetos"', () => {
    renderComo('DESIGNER')
    expect(screen.getByText('Revisão de design')).toBeInTheDocument()
    expect(screen.queryByText('Gestão de Projetos')).not.toBeInTheDocument()
  })
})

/**
 * Conta zerada: quem acabou de chegar clicava em Artes, Feedbacks, Links,
 * Extrato — e encontrava uma sequência de telas vazias, sem saber se o
 * produto estava quebrado ou se era ela que não sabia usar.
 *
 * O bloqueio precisa ser real. `<Link>` com `pointer-events-none` engana só o
 * mouse: teclado e leitor de tela continuam entrando.
 */
describe('itens que dependem de conteúdo', () => {
  /** Responde por rota: o menu pergunta o que a conta já tem. */
  function contaCom({ projetos, artes }: { projetos: number; artes: number }) {
    vi.mocked(api.get).mockImplementation(((rota: string) => {
      if (rota.startsWith('/projetos?limit')) return Promise.resolve({ pagination: { total: projetos } })
      if (rota.startsWith('/artes?limit')) return Promise.resolve({ pagination: { total: artes } })
      return Promise.resolve({ pagination: { total: 0 } })
    }) as never)
  }

  const bloqueado = (nome: RegExp) =>
    screen.queryByRole('link', { name: nome }) === null &&
    screen.getByText(nome).closest('[aria-disabled="true"]') !== null

  it('tranca o que não faz sentido sem projeto', async () => {
    contaCom({ projetos: 0, artes: 0 })
    renderComo('DESIGNER')

    await waitFor(() => expect(bloqueado(/^artes$/i)).toBe(true))
    expect(bloqueado(/^prazos$/i)).toBe(true)
  })

  /** É pelo convite que se entra no primeiro projeto — trancar é trancar a entrada. */
  it('deixa Convites e Equipes livres mesmo sem projeto', async () => {
    contaCom({ projetos: 0, artes: 0 })
    renderComo('DESIGNER')

    await waitFor(() => expect(bloqueado(/^artes$/i)).toBe(true))
    expect(link(/^convites$/i)).toBeInTheDocument()
    expect(link(/^equipes$/i)).toBeInTheDocument()
  })

  /** É por onde se começa — trancar seria trancar a saída. */
  it('deixa livres Dashboard, Projetos, Clientes e Notificações', async () => {
    contaCom({ projetos: 0, artes: 0 })
    renderComo('DESIGNER')

    await waitFor(() => expect(bloqueado(/^artes$/i)).toBe(true))
    for (const item of [/^dashboard$/i, /^projetos$/i, /^clientes$/i, /^notificações$/i]) {
      expect(link(item)).toBeInTheDocument()
    }
  })

  /** Assinatura é onde o designer paga o VIU: trancar é trancar a receita. */
  it('oculta Assinatura e Planos no piloto', async () => {
    contaCom({ projetos: 0, artes: 0 })
    renderComo('DESIGNER')

    await waitFor(() => expect(bloqueado(/^artes$/i)).toBe(true))
    expect(link(/^assinatura$/i)).not.toBeInTheDocument()
    expect(link(/^planos$/i)).not.toBeInTheDocument()
  })

  it('com projeto e sem arte, libera Artes e segura Feedbacks e Links', async () => {
    contaCom({ projetos: 1, artes: 0 })
    renderComo('DESIGNER')

    await waitFor(() => expect(link(/^artes$/i)).toBeInTheDocument())
    expect(bloqueado(/^feedbacks$/i)).toBe(true)
    expect(bloqueado(/links compartilhados/i)).toBe(true)
  })

  it('com projeto e arte, nada fica trancado', async () => {
    contaCom({ projetos: 2, artes: 3 })
    renderComo('DESIGNER')

    await waitFor(() => expect(link(/^artes$/i)).toBeInTheDocument())
    for (const item of [/^feedbacks$/i, /links compartilhados/i]) {
      expect(link(item)).toBeInTheDocument()
    }
  })

  /**
   * Não saber ainda não é motivo para trancar: o contrário faria todo usuário
   * existente ver a barra inteira travada por um instante a cada página.
   */
  it('não tranca nada enquanto a resposta não chega', () => {
    vi.mocked(api.get).mockImplementation((() => new Promise(() => {})) as never)
    renderComo('DESIGNER')

    expect(link(/^artes$/i)).toBeInTheDocument()
    expect(link(/^feedbacks$/i)).toBeInTheDocument()
  })

  /**
   * Este é o teste que faltava quando os cadeados passaram no vitest e não
   * apareceram no navegador.
   *
   * O StrictMode monta, desmonta e remonta o efeito antes que a primeira
   * resposta chegue. Com a trava de "busca em voo" num ref do componente, a
   * primeira execução era descartada pelo cleanup e a segunda desistia porque
   * o ref continuava marcado: nenhum contador, nenhum cadeado. As requisições
   * saíam — o que despistava — mas o resultado nunca virava estado.
   */
  it('tranca também quando o efeito é remontado em série (StrictMode)', async () => {
    contaCom({ projetos: 0, artes: 0 })
    mockUser.atual = { id: 'cusuario00000001', tipo: 'DESIGNER' }
    render(
      <StrictMode>
        <Sidebar />
      </StrictMode>,
    )

    await waitFor(() => expect(bloqueado(/^artes$/i)).toBe(true))
  })

  /*
   * A leva de contadores é NOVE chamadas. Ela não pode sair de novo só porque
   * o contexto de autenticação devolveu outro objeto para a mesma pessoa.
   *
   * O `AuthProvider` monta um `value` novo a cada render e troca o `user`
   * quando o `/auth/me` chega por cima do perfil em cache do localStorage.
   * Com o OBJETO na lista de dependências, cada troca repetia tudo: medido no
   * app, uma carga de /projetos disparava 20 requisições ao backend, contra 11
   * depois do conserto. Com limite de 100 por 15 minutos em produção, isso é a
   * diferença entre travar na terceira tela e na décima oitava — que foi
   * exatamente o "preciso esperar 15 minutos" relatado por quem usa.
   */
  it('não refaz os contadores quando o contexto troca a referência da mesma pessoa', async () => {
    contaCom({ projetos: 1, artes: 1 })
    mockUser.atual = { id: 'cusuario00000001', tipo: 'DESIGNER' }
    const { rerender } = render(<Sidebar />)

    await waitFor(() => expect(api.get).toHaveBeenCalled())
    const chamadasIniciais = vi.mocked(api.get).mock.calls.length

    // Mesma pessoa, objeto novo — é o que o contexto faz o tempo todo.
    mockUser.atual = { id: 'cusuario00000001', tipo: 'DESIGNER' }
    rerender(<Sidebar />)
    await waitFor(() => expect(api.get).toHaveBeenCalled())

    expect(vi.mocked(api.get).mock.calls.length).toBe(chamadasIniciais)
  })
})

describe('financeiro reservado ao ADM no piloto', () => {
  it.each(['DESIGNER', 'CLIENTE'] as const)('oculta todos os módulos comerciais para %s', tipo => {
    renderComo(tipo)
    for (const nome of [/^faturas$/i, /^saques$/i, /^extrato$/i, /^disputas$/i, /^assinatura$/i, /^planos$/i]) {
      expect(link(nome)).not.toBeInTheDocument()
      expect(screen.queryByText(nome)).not.toBeInTheDocument()
    }
  })

  it.each(['DESIGNER', 'CLIENTE'] as const)('flag ligada no servidor também oculta para %s', tipo => {
    renderComo(tipo, true)
    expect(screen.queryByText('Financeiro')).not.toBeInTheDocument()
    expect(link(/^faturas$/i)).not.toBeInTheDocument()
  })

  it('piloto desligado devolve a seção Financeiro ao designer', () => {
    renderComo('DESIGNER', false)
    expect(screen.getByText('Financeiro')).toBeInTheDocument()
    for (const nome of [/^faturas$/i, /^saques$/i, /^extrato$/i, /^disputas$/i, /^assinatura$/i, /^planos$/i]) {
      expect(link(nome)).toBeInTheDocument()
    }
  })

  it('piloto desligado dá ao cliente só o lado dele: faturas e disputas', () => {
    renderComo('CLIENTE', false)
    expect(screen.getByText('Financeiro')).toBeInTheDocument()
    expect(link(/^faturas$/i)).toBeInTheDocument()
    expect(link(/^disputas$/i)).toBeInTheDocument()
    for (const nome of [/^saques$/i, /^extrato$/i, /^assinatura$/i, /^planos$/i]) {
      expect(link(nome)).not.toBeInTheDocument()
    }
  })
})


it('admin não busca contadores de tarefas, feedbacks ou convites do designer', async () => {
  renderComo('ADMIN')
  await waitFor(() => expect(api.get).toHaveBeenCalled())
  expect(vi.mocked(api.get).mock.calls.map(([path]) => path)).toEqual(['/notificacoes?lida=false&limit=1', '/admin/chamados?status=ABERTO&limit=1'])
})

it.each([0, 429, 503])('não bloqueia o menu quando a consulta falha (%s)', async status => {
  vi.mocked(api.get).mockRejectedValue(Object.assign(new Error('falha'), { status }))
  renderComo('DESIGNER')
  await waitFor(() => expect(api.get).toHaveBeenCalled())
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(link(/^artes$/i)).toBeInTheDocument()
  expect(link(/^feedbacks$/i)).toBeInTheDocument()
})

describe('contadores que ninguém exibe', () => {
  it('designer não busca tarefas nem projetos em andamento', async () => {
    renderComo('DESIGNER')
    await waitFor(() => expect(api.get).toHaveBeenCalled())
    const rotas = vi.mocked(api.get).mock.calls.map(([rota]) => rota as string)
    expect(rotas.some((r) => r.startsWith('/tarefas'))).toBe(false)
    expect(rotas.some((r) => r.includes('status=EM_ANDAMENTO'))).toBe(false)
  })
})

describe('seção recolhida com a barra recolhida', () => {
  it('itens não somem quando não há botão de expandir a seção', () => {
    const { container } = renderComo('DESIGNER')
    // Recolhe a primeira seção colapsável (Pessoas): Equipes some.
    fireEvent.click(screen.getAllByLabelText('Recolher seção')[0])
    expect(container.querySelector('a[href="/equipes"]')).toBeNull()
    // Recolhe a barra inteira: sem botão de expandir seção, os itens voltam.
    // (Recolhida, o link é só ícone — por isso a busca é pelo href.)
    fireEvent.click(screen.getByLabelText(/recolher navegação/i))
    expect(container.querySelector('a[href="/equipes"]')).not.toBeNull()
  })
})

describe('ajuda', () => {
  it.each(['DESIGNER', 'CLIENTE'] as const)('%s chega aos próprios chamados e não à fila do suporte', (tipo) => {
    renderComo(tipo)
    expect(link(/^ajuda$/i)).toHaveAttribute('href', '/suporte')
    expect(link(/^suporte/i)).not.toBeInTheDocument()
    expect(vi.mocked(api.get).mock.calls.some(([rota]) => rota.startsWith('/admin/'))).toBe(false)
  })

  it('ADMIN vê a fila com quantos esperam resposta', async () => {
    vi.mocked(api.get).mockImplementation(async (rota: string) =>
      ({ pagination: { total: rota.startsWith('/admin/chamados?status=ABERTO') ? 3 : 0 } }) as never)
    renderComo('ADMIN')
    await waitFor(() => expect(link(/^suporte\s*3/i)).toHaveAttribute('href', '/admin/suporte'))
  })
})
