import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import MercadoPagoCard from '../MercadoPagoCard'
import { obterStatusMarketplace, iniciarConexaoMarketplace } from '@/lib/mercadoPagoMarketplace'

vi.mock('@/lib/mercadoPagoMarketplace', () => ({
  obterStatusMarketplace: vi.fn(),
  iniciarConexaoMarketplace: vi.fn(),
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
