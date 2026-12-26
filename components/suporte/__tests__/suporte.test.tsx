import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('@/components/layout/Motion', () => ({
  FadeIn: ({ children, className }: any) => <div className={className}>{children}</div>,
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const nav = vi.hoisted(() => ({ pathname: '/links', push: vi.fn() }))
vi.mock('next/navigation', () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ push: nav.push }),
}))
const auth = vi.hoisted(() => ({ user: null as { id: string; tipo: string } | null }))
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('@/lib/suporte', async () => ({
  ...(await vi.importActual<any>('@/lib/suporte')),
  suporteApi: {
    abrir: vi.fn(), listarMeus: vi.fn(), obter: vi.fn(),
    responder: vi.fn(), listarParaSuporte: vi.fn(), mudarStatus: vi.fn(),
  },
}))

vi.mock('@/lib/assistente', async () => ({
  ...(await vi.importActual<any>('@/lib/assistente')),
  assistenteApi: { ativo: vi.fn(), perguntar: vi.fn() },
}))

import { assistenteApi } from '@/lib/assistente'
import AdminSuportePage from '@/app/(dashboard)/admin/suporte/page'
import SuportePage from '@/app/(dashboard)/suporte/page'
import { suporteApi, type Chamado } from '@/lib/suporte'
import { toast } from 'sonner'
import AjudaProvider from '../AjudaProvider'
import BotaoAjuda, { BotaoAjudaTopo } from '../BotaoAjuda'
import ConversaDoChamado from '../ConversaDoChamado'

const api = vi.mocked(suporteApi)
const chat = vi.mocked(assistenteApi)
const EM = '2026-12-25T20:00:00.000Z'

function chamado(extra: Partial<Chamado> = {}): Chamado {
  return {
    id: 'ch1', assunto: 'Link não abre', status: 'ABERTO', criadoEm: EM, atualizadoEm: EM, resolvidoEm: null,
    mensagens: [
      { id: 'm1', texto: 'Não abre no celular', doSuporte: false, autorNome: 'Maria', criadoEm: EM },
      { id: 'm2', texto: 'Qual link?', doSuporte: true, autorNome: 'Suporte VIU', criadoEm: EM },
    ],
    ...extra,
  }
}
const pagina = { page: 1, limit: 20, total: 0, pages: 0 }

beforeEach(() => {
  vi.clearAllMocks()
  nav.pathname = '/links'
  auth.user = { id: 'u1', tipo: 'DESIGNER' }
  chat.ativo.mockResolvedValue(false)
})

describe('botão de ajuda', () => {
  it('não aparece para quem atende, nem dentro da própria Ajuda', () => {
    auth.user = { id: 'adm', tipo: 'ADMIN' }
    const { rerender } = render(<AjudaProvider><BotaoAjudaTopo /><BotaoAjuda /></AjudaProvider>)
    expect(screen.queryByRole('button', { name: /ajuda/i })).not.toBeInTheDocument()

    auth.user = { id: 'u1', tipo: 'CLIENTE' }
    nav.pathname = '/suporte/ch1'
    rerender(<AjudaProvider><BotaoAjudaTopo /><BotaoAjuda /></AjudaProvider>)
    expect(screen.queryByRole('button', { name: /ajuda/i })).not.toBeInTheDocument()
  })

  it('o "?" do topo abre a mesma ajuda', async () => {
    chat.ativo.mockResolvedValue(true)
    render(<AjudaProvider><BotaoAjudaTopo /><BotaoAjuda /></AjudaProvider>)
    await userEvent.click(screen.getByRole('button', { name: 'Abrir a ajuda' }))
    expect(await screen.findByLabelText('Sua pergunta')).toBeInTheDocument()
  })

  async function preencher() {
    render(<AjudaProvider><BotaoAjudaTopo /><BotaoAjuda /></AjudaProvider>)
    await userEvent.click(screen.getByRole('button', { name: 'Ajuda' }))
    await userEvent.type(await screen.findByLabelText('Assunto'), 'Link não abre')
    await userEvent.type(screen.getByLabelText('O que aconteceu?'), 'Dá erro no celular')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar pedido' }))
  }

  it('envia o pedido com a tela em que a pessoa estava', async () => {
    api.abrir.mockResolvedValue(chamado())
    await preencher()
    expect(api.abrir).toHaveBeenCalledWith({
      assunto: 'Link não abre', mensagem: 'Dá erro no celular', tela: '/links',
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('erro no envio não apaga o que a pessoa escreveu', async () => {
    api.abrir.mockRejectedValue(new Error('Sem conexão.'))
    await preencher()
    expect(await screen.findByRole('alert')).toHaveTextContent('Sem conexão.')
    expect(screen.getByLabelText('O que aconteceu?')).toHaveValue('Dá erro no celular')
  })
})

describe('Ajuda', () => {
  it('sem chamado, convida a pedir ajuda', async () => {
    api.listarMeus.mockResolvedValue({ data: [], pagination: pagina })
    render(<SuportePage />)
    expect(await screen.findByText('Nenhum chamado por aqui')).toBeInTheDocument()
  })

  it('falha na consulta não vira lista vazia', async () => {
    api.listarMeus.mockRejectedValueOnce(new Error('O servidor está com problemas.'))
    render(<SuportePage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('O servidor está com problemas.')
    expect(screen.queryByText('Nenhum chamado por aqui')).not.toBeInTheDocument()

    api.listarMeus.mockResolvedValue({ data: [chamado()], pagination: { ...pagina, total: 1, pages: 1 } })
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect((await screen.findByText('Link não abre')).closest('a')).toHaveAttribute('href', '/suporte/ch1')
  })
})

describe('conversa', () => {
  it('a pessoa não recebe os controles de quem atende', async () => {
    api.obter.mockResolvedValue(chamado())
    render(<ConversaDoChamado id="ch1" lado="pessoa" />)
    const conversa = await screen.findByRole('list', { name: 'Conversa' })
    expect(within(conversa).getByText(/^Você/)).toBeInTheDocument()
    expect(within(conversa).getByText(/^Suporte VIU/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /resolvido/ })).not.toBeInTheDocument()
  })

  it('avisa que escrever num chamado resolvido o reabre', async () => {
    api.obter.mockResolvedValue(chamado({ status: 'RESOLVIDO' }))
    api.responder.mockResolvedValue(chamado({ status: 'ABERTO' }))
    render(<ConversaDoChamado id="ch1" lado="pessoa" />)
    expect(await screen.findByText('Enviar uma mensagem reabre este chamado.')).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Sua mensagem'), 'Voltou a acontecer')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect(api.responder).toHaveBeenCalledWith('ch1', 'Voltou a acontecer')
    expect(await screen.findByText('Aberto')).toBeInTheDocument()
    expect(screen.getByLabelText('Sua mensagem')).toHaveValue('')
  })

  it('o suporte vê quem pediu e de onde, e resolve', async () => {
    const comDono = { tela: '/links', usuario: { id: 'u1', nome: 'Maria', email: 'maria@teste.com', tipo: 'CLIENTE' as const } }
    api.obter.mockResolvedValue(chamado(comDono))
    api.mudarStatus.mockResolvedValue(chamado({ ...comDono, status: 'RESOLVIDO' }))
    render(<ConversaDoChamado id="ch1" lado="suporte" />)
    expect(await screen.findByText('maria@teste.com')).toBeInTheDocument()
    expect(screen.getByText('/links')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Marcar como resolvido' }))
    expect(api.mudarStatus).toHaveBeenCalledWith('ch1', 'RESOLVIDO')
    expect(await screen.findByRole('button', { name: 'Reabrir' })).toBeInTheDocument()
  })

  it('se chegou mensagem no meio, recarrega para o suporte ler', async () => {
    api.obter.mockResolvedValue(chamado())
    api.mudarStatus.mockRejectedValue(new Error('Este chamado mudou enquanto você olhava.'))
    render(<ConversaDoChamado id="ch1" lado="suporte" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Marcar como resolvido' }))
    expect(toast.error).toHaveBeenCalledWith('Este chamado mudou enquanto você olhava.')
    await waitFor(() => expect(api.obter).toHaveBeenCalledTimes(2))
  })
})

it('a fila do admin abre pelos que esperam resposta e filtra no servidor', async () => {
  api.listarParaSuporte.mockResolvedValue({
    data: [], porStatus: { ABERTO: 0, EM_ATENDIMENTO: 2, RESOLVIDO: 5 }, pagination: pagina,
  })
  render(<AdminSuportePage />)
  expect(await screen.findByText('Ninguém esperando resposta')).toBeInTheDocument()
  expect(api.listarParaSuporte).toHaveBeenCalledWith({ status: 'ABERTO', page: 1 })

  await userEvent.click(screen.getByRole('button', { name: /Em atendimento/ }))
  expect(api.listarParaSuporte).toHaveBeenLastCalledWith({ status: 'EM_ATENDIMENTO', page: 1 })
})

describe('chat', () => {
  const RESPOSTA = { resposta: 'Marque “Revisar e comentar” no link.', destino: 'LINKS' as const, oferecerChamado: false }

  async function perguntar(texto = 'meu cliente não comenta') {
    chat.ativo.mockResolvedValue(true)
    render(<AjudaProvider><BotaoAjudaTopo /><BotaoAjuda /></AjudaProvider>)
    await userEvent.click(screen.getByRole('button', { name: 'Ajuda' }))
    await userEvent.type(await screen.findByLabelText('Sua pergunta'), `${texto}{Enter}`)
  }

  it('servidor fora do ar ainda deixa pedir ajuda, e o clique seguinte tenta o chat', async () => {
    chat.ativo.mockRejectedValueOnce(new Error('fora')).mockResolvedValueOnce(true)
    render(<AjudaProvider><BotaoAjudaTopo /><BotaoAjuda /></AjudaProvider>)
    await userEvent.click(screen.getByRole('button', { name: 'Ajuda' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar' }))
    await userEvent.click(screen.getByRole('button', { name: 'Ajuda' }))
    expect(await screen.findByLabelText('Sua pergunta')).toBeInTheDocument()
  })

  it('mostra as patinhas enquanto procura e depois leva à tela', async () => {
    let responder!: (r: typeof RESPOSTA) => void
    chat.perguntar.mockReturnValue(new Promise((ok) => { responder = ok }))
    await perguntar()
    expect(screen.getByRole('status', { name: 'Procurando a resposta' })).toBeInTheDocument()

    responder(RESPOSTA)
    expect(await screen.findByRole('link', { name: 'Abrir Links' })).toHaveAttribute('href', '/links')
    expect(screen.queryByRole('status', { name: 'Procurando a resposta' })).not.toBeInTheDocument()
  })

  it('o que ela não sabe vira chamado com o que a pessoa já contou', async () => {
    chat.perguntar.mockResolvedValue({ resposta: 'Essa eu não sei.', destino: null, oferecerChamado: true })
    await perguntar('integra com figma?')
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir chamado' }))
    expect(await screen.findByLabelText('Assunto')).toHaveValue('integra com figma?')
    expect(screen.getByLabelText('O que aconteceu?')).toHaveValue('integra com figma?')
    expect(api.abrir).not.toHaveBeenCalled()
  })

  it('falha oferece tentar de novo sem repetir a pergunta na conversa', async () => {
    chat.perguntar.mockRejectedValueOnce(new Error('503')).mockResolvedValueOnce(RESPOSTA)
    await perguntar()
    await userEvent.click(await screen.findByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByRole('link', { name: 'Abrir Links' })).toBeInTheDocument()
    expect(screen.getAllByText('meu cliente não comenta')).toHaveLength(1)
    expect(chat.perguntar.mock.calls[1]![0]).toEqual([{ de: 'pessoa', texto: 'meu cliente não comenta' }])
  })
})
