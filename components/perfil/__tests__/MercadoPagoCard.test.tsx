import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import MercadoPagoCard from '../MercadoPagoCard'
import { obterStatusMarketplace, iniciarConexaoMarketplace, desvincularMarketplace } from '@/lib/mercadoPagoMarketplace'

vi.mock('@/lib/mercadoPagoMarketplace', () => ({
  obterStatusMarketplace: vi.fn(),
  iniciarConexaoMarketplace: vi.fn(),
  desvincularMarketplace: vi.fn(),
}))

beforeEach(() => {
  vi.clearAllMocks()
  window.history.replaceState({}, '', '/perfil')
})

describe('MercadoPagoCard', () => {
  it('não aparece se o backend desabilitou o piloto', async () => {
    vi.mocked(obterStatusMarketplace).mockResolvedValue({ disponivel: false, conectado: false })
    render(<MercadoPagoCard />)
    await waitFor(() => expect(obterStatusMarketplace).toHaveBeenCalled())
    expect(screen.queryByText('Conectar Mercado Pago')).toBeNull()
  })

  it('vínculo confirmado exibe exclusivamente conta de teste conectada', async () => {
    vi.mocked(obterStatusMarketplace).mockResolvedValue({ disponivel: true, conectado: true, modoTeste: true })
    render(<MercadoPagoCard />)
    expect(await screen.findByText('Conta de teste conectada')).toBeInTheDocument()
    expect(screen.queryByText('Conectar Mercado Pago')).toBeNull()
  })

  it('não finge sucesso pelo parâmetro do retorno', async () => {
    window.history.replaceState({}, '', '/perfil?mercadoPago=conectado')
    vi.mocked(obterStatusMarketplace).mockResolvedValue({ disponivel: true, conectado: false, modoTeste: true })
    render(<MercadoPagoCard />)
    expect(await screen.findByText('Não foi possível confirmar o vínculo. Tente novamente.')).toBeInTheDocument()
    expect(window.location.search).toBe('')
  })

  it('erro ao iniciar permite tentar de novo', async () => {
    vi.mocked(obterStatusMarketplace).mockResolvedValue({ disponivel: true, conectado: false, modoTeste: true })
    vi.mocked(iniciarConexaoMarketplace).mockRejectedValue(new Error('falha'))
    render(<MercadoPagoCard />)
    fireEvent.click(await screen.findByRole('button', { name: 'Conectar Mercado Pago' }))
    expect(await screen.findByText('Não foi possível iniciar a conexão. Tente novamente.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Conectar Mercado Pago' })).toBeEnabled()
  })
})

describe('Desvincular Mercado Pago', () => {
  it('requer confirmação e usa o status devolvido pelo backend', async () => {
    vi.mocked(obterStatusMarketplace).mockResolvedValue({ disponivel: true, conectado: true, modoTeste: true })
    vi.mocked(desvincularMarketplace).mockResolvedValue({ disponivel: true, conectado: false, modoTeste: true, expiraEm: null })
    render(<MercadoPagoCard />)
    fireEvent.click(await screen.findByRole('button', { name: 'Desvincular Mercado Pago' }))
    expect(desvincularMarketplace).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(desvincularMarketplace).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Desvincular Mercado Pago' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar desvinculação' }))
    expect(await screen.findByRole('button', { name: 'Conectar Mercado Pago' })).toBeEnabled()
    expect(screen.queryByText('Conta de teste conectada')).toBeNull()
    expect(desvincularMarketplace).toHaveBeenCalledTimes(1)
  })
  it('erro de desvinculação não finge desconexão', async () => {
    vi.mocked(obterStatusMarketplace).mockResolvedValue({ disponivel: true, conectado: true, modoTeste: true })
    vi.mocked(desvincularMarketplace).mockRejectedValue(new Error('falha'))
    render(<MercadoPagoCard />)
    fireEvent.click(await screen.findByRole('button', { name: 'Desvincular Mercado Pago' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar desvinculação' }))
    expect(await screen.findByText('Não foi possível confirmar a desvinculação. Tente novamente.')).toBeInTheDocument()
    expect(screen.getByText('Conta de teste conectada')).toBeInTheDocument()
  })
})


describe('Vínculo de produção autorizado pelo backend', () => {
  it('informa a disponibilidade do recebimento conforme o backend', async () => {
    vi.mocked(obterStatusMarketplace).mockResolvedValue({ disponivel: true, conectado: true, modoTeste: false, pixDisponivel: true })
    const { unmount } = render(<MercadoPagoCard />)
    expect(await screen.findByText(/recebimento direto está habilitado/i)).toBeInTheDocument()
    unmount()
    vi.mocked(obterStatusMarketplace).mockResolvedValue({ disponivel: true, conectado: true, modoTeste: false, pixDisponivel: false })
    render(<MercadoPagoCard />)
    expect(await screen.findByText(/cobranças ainda não estão habilitadas/i)).toBeInTheDocument()
  })

  it('exibe conta real conectada e confirma desvinculação no mesmo modo', async () => {
    vi.mocked(obterStatusMarketplace).mockResolvedValue({ disponivel: true, conectado: true, modoTeste: false })
    vi.mocked(desvincularMarketplace).mockResolvedValue({ disponivel: true, conectado: false, modoTeste: false, expiraEm: null })
    render(<MercadoPagoCard />)
    expect(await screen.findByText('Conta conectada')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Desvincular Mercado Pago' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar desvinculação' }))
    expect(await screen.findByRole('button', { name: 'Conectar Mercado Pago' })).toBeEnabled()
  })

  it('recusa resposta de desvinculação de outro ambiente', async () => {
    vi.mocked(obterStatusMarketplace).mockResolvedValue({ disponivel: true, conectado: true, modoTeste: false })
    vi.mocked(desvincularMarketplace).mockResolvedValue({ disponivel: true, conectado: false, modoTeste: true })
    render(<MercadoPagoCard />)
    expect(await screen.findByText('Conta conectada')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Desvincular Mercado Pago' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar desvinculação' }))
    expect(await screen.findByText('Não foi possível confirmar a desvinculação. Tente novamente.')).toBeInTheDocument()
    expect(screen.getByText('Conta conectada')).toBeInTheDocument()
  })

  it('mantém o cartão oculto se a API não informar o modo', async () => {
    vi.mocked(obterStatusMarketplace).mockResolvedValue({ disponivel: true, conectado: false })
    render(<MercadoPagoCard />)
    await waitFor(() => expect(obterStatusMarketplace).toHaveBeenCalled())
    expect(screen.queryByRole('button', { name: 'Conectar Mercado Pago' })).toBeNull()
  })
})
