import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import TrilhaInicial from '../TrilhaInicial'

/**
 * A trilha até a primeira entrega — três passos.
 *
 * Cliente e projeto viraram um passo só ("Crie sua primeira entrega", um
 * formulário com nome do projeto + nome/e-mail do cliente, resolvido pelo
 * backend em POST /projetos/primeira-entrega). Passo travado não tem link
 * nenhum: âncora não tem `disabled`, e botão com cara de morto que abre a
 * página foi o defeito original desta trilha.
 */

vi.mock('next/link', () => ({
  default: ({ href, children }: any) => <a href={href}>{children}</a>,
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/lib/api', () => ({ api: { get: vi.fn(), post: vi.fn() } }))

import { api } from '@/lib/api'

function respondeLinks(total: number) {
  vi.mocked(api.get).mockImplementation((() =>
    Promise.resolve({ pagination: { total } })) as never)
}

beforeEach(() => {
  vi.clearAllMocks()
  respondeLinks(0)
})

const link = (nome: RegExp) => screen.queryByRole('link', { name: nome })

describe('passo 1: crie sua primeira entrega', () => {
  it('é um formulário só — projeto e para quem é', async () => {
    render(<TrilhaInicial temProjeto={false} temArte={false} />)

    expect(await screen.findByText(/passo 1 de 3/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/nome do projeto/i)).toBeInTheDocument()
    expect(screen.getByText(/para quem é\?/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/nome do cliente/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/e-mail do cliente/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /criar entrega/i })).toBeInTheDocument()
    // Os passos seguintes explicam o que falta, sem link clicável.
    expect(screen.getByText(/crie a entrega primeiro/i)).toBeInTheDocument()
    expect(screen.getByText(/envie uma arte primeiro/i)).toBeInTheDocument()
    expect(link(/enviar arte/i)).not.toBeInTheDocument()
    expect(link(/link de compartilhamento/i)).not.toBeInTheDocument()
  })

  it('a barra já nasce com 1/3 no passo 1', async () => {
    render(<TrilhaInicial temProjeto={false} temArte={false} />)
    const barra = await screen.findByRole('progressbar', { name: /passo 1 de 3/i })
    expect(barra).toHaveAttribute('aria-valuenow', '1')
    expect(barra).toHaveAttribute('aria-valuemax', '3')
    const preenchimento = barra.firstElementChild as HTMLElement
    expect(parseFloat(preenchimento.style.width)).toBeCloseTo(100 / 3, 1)
  })

  it('valida como o backend: nomes com 2+ caracteres e e-mail válido', async () => {
    const user = userEvent.setup()
    render(<TrilhaInicial temProjeto={false} temArte={false} />)
    await screen.findByLabelText(/nome do projeto/i)

    await user.type(screen.getByLabelText(/nome do projeto/i), 'A')
    await user.type(screen.getByLabelText(/e-mail do cliente/i), 'nao-e-email')
    await user.click(screen.getByRole('button', { name: /criar entrega/i }))

    expect((await screen.findAllByText(/pelo menos 2 caracteres/i)).length).toBe(2)
    expect(screen.getByText(/informe o nome do cliente/i)).toBeInTheDocument()
    expect(screen.getByText(/e-mail válido/i)).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('chama o endpoint novo com o contrato combinado', async () => {
    const user = userEvent.setup()
    const aoCriarEntrega = vi.fn()
    vi.mocked(api.post).mockResolvedValue({
      data: {
        projeto: { id: 'p1', nome: 'Identidade visual' },
        cliente: { id: 'c1', nome: 'Marina Costa', email: 'marina@email.com' },
        clienteReutilizado: false,
      },
    } as never)
    render(<TrilhaInicial temProjeto={false} temArte={false} aoCriarEntrega={aoCriarEntrega} />)
    await screen.findByLabelText(/nome do projeto/i)

    await user.type(screen.getByLabelText(/nome do projeto/i), 'Identidade visual')
    await user.type(screen.getByLabelText(/nome do cliente/i), 'Marina Costa')
    await user.type(screen.getByLabelText(/e-mail do cliente/i), 'Marina@Email.com')
    await user.click(screen.getByRole('button', { name: /criar entrega/i }))

    await waitFor(() => expect(aoCriarEntrega).toHaveBeenCalled())
    expect(api.post).toHaveBeenCalledWith('/projetos/primeira-entrega', {
      projeto: { nome: 'Identidade visual' },
      cliente: { nome: 'Marina Costa', email: 'marina@email.com' },
    })
  })

  it('409 EMAIL_EM_USO mostra a mensagem e orienta o que fazer', async () => {
    const user = userEvent.setup()
    const erro = Object.assign(new Error('Este e-mail já está em uso por outra conta.'), {
      status: 409,
      codigoServidor: 'EMAIL_EM_USO',
      body: { codigo: 'EMAIL_EM_USO' },
    })
    vi.mocked(api.post).mockRejectedValue(erro as never)
    render(<TrilhaInicial temProjeto={false} temArte={false} />)
    await screen.findByLabelText(/nome do projeto/i)

    await user.type(screen.getByLabelText(/nome do projeto/i), 'Identidade visual')
    await user.type(screen.getByLabelText(/nome do cliente/i), 'Marina Costa')
    await user.type(screen.getByLabelText(/e-mail do cliente/i), 'marina@email.com')
    await user.click(screen.getByRole('button', { name: /criar entrega/i }))

    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toContain('Este e-mail já está em uso por outra conta.')
    expect(alerta.textContent).toMatch(/confira se o e-mail do cliente está certo ou use outro/i)
  })
})

describe('progresso', () => {
  it('com entrega criada, o passo da vez é a arte — e só ele tem ação', async () => {
    render(<TrilhaInicial temProjeto temArte={false} projetoId="p1" />)

    expect(await screen.findByText(/passo 2 de 3/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /enviar arte/i })).toHaveAttribute(
      'href',
      '/projetos/p1?tab=artes',
    )
    expect(link(/link de compartilhamento/i)).not.toBeInTheDocument()
  })

  it('com arte enviada, o passo da vez é o link de compartilhamento', async () => {
    render(<TrilhaInicial temProjeto temArte />)

    expect(await screen.findByText(/passo 3 de 3/i)).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /criar link de compartilhamento/i }),
    ).toHaveAttribute('href', '/links')
  })
})

describe('tudo feito', () => {
  it('vira estado de espera, não mais um passo', async () => {
    respondeLinks(1)
    render(<TrilhaInicial temProjeto temArte clienteNome="João" />)

    expect(await screen.findByText(/aguardando joão revisar/i)).toBeInTheDocument()
    expect(screen.queryByText(/passo \d de \d/i)).not.toBeInTheDocument()
  })
})

describe('carregamento', () => {
  it('não pisca a trilha antes de saber o progresso', async () => {
    vi.mocked(api.get).mockImplementation((() => new Promise(() => {})) as never)
    const { container } = render(<TrilhaInicial temProjeto temArte />)

    expect(container.querySelector('[aria-busy="true"]')).toBeInTheDocument()
    await waitFor(() => expect(link(/enviar arte/i)).not.toBeInTheDocument())
  })
})
