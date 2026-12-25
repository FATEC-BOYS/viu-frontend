import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('@/components/layout/Motion', () => ({
  FadeIn: ({ children, className }: any) => <div className={className}>{children}</div>,
}))
vi.mock('framer-motion', async () =>
  (await import('@/test-utils/framerMotion')).mockDeFramerMotion(),
)

const toastError = vi.fn()
const toastSuccess = vi.fn()
vi.mock('sonner', () => ({ toast: { success: (...a: any[]) => toastSuccess(...a), error: (...a: any[]) => toastError(...a) } }))
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'designer1', tipo: 'DESIGNER' } }),
}))

const getPlanos = vi.fn()
const getMinhaAssinatura = vi.fn()
const assinar = vi.fn()
vi.mock('@/lib/pagamentos', async () => {
  const real = await vi.importActual<any>('@/lib/pagamentos')
  return {
    ...real,
    pagamentosApi: {
      getPlanos: (...a: any[]) => getPlanos(...a),
      getMinhaAssinatura: (...a: any[]) => getMinhaAssinatura(...a),
      assinar: (...a: any[]) => assinar(...a),
    },
  }
})

import PlanosPage from '../page'

const GRATUITO = {
  id: 'p0',
  nome: 'Gratuito',
  tipo: 'DESIGNER',
  precoMensal: 0,
  precoMensalFormatado: 'R$ 0,00',
  taxaPlataforma: 0.1,
  taxaPlataformaFormatada: '10%',
  limitesProjetos: 3,
  limitesArtes: 20,
  limitesStorageMb: 500,
  descricao: null,
  ativo: true,
}
const PRO = {
  ...GRATUITO,
  id: 'p1',
  nome: 'Profissional',
  precoMensal: 4900,
  precoMensalFormatado: 'R$ 49,00',
  taxaPlataforma: 0.05,
  taxaPlataformaFormatada: '5%',
  limitesProjetos: null,
  limitesArtes: null,
}

function vigenciaGratuito() {
  return {
    data: {
      assinatura: {
        id: 'a0',
        status: 'ATIVA',
        renovacaoAutomatica: true,
        periodoInicio: '2026-09-17T00:00:00.000Z',
        periodoFim: null,
        plano: GRATUITO,
      },
      plano: GRATUITO,
      vigenteAte: null,
      cancelada: false,
    },
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  getPlanos.mockResolvedValue({ data: [GRATUITO, PRO] })
  getMinhaAssinatura.mockResolvedValue(vigenciaGratuito())
  assinar.mockResolvedValue({ data: { checkoutUrl: 'https://checkout.exemplo/mp-1' } })
  vi.spyOn(window, 'open').mockImplementation(() => null)
})

/*
 * A tela não lia a assinatura de quem olhava: "Assinar agora" em todos os
 * cartões, inclusive no plano atual, e a recusa do servidor escondida
 * atrás de "Erro ao assinar plano. Tente novamente.".
 */
describe('A tela de planos', () => {
  it('mostra o plano atual e chama o pago de upgrade para quem está no Gratuito', async () => {
    render(<PlanosPage />)

    expect(await screen.findByText(/Seu plano atual é o Gratuito/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Plano atual' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Fazer upgrade' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Assinar agora' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Começar grátis' })).not.toBeInTheDocument()
  })

  it('upgrade abre o checkout do servidor', async () => {
    const user = userEvent.setup()
    render(<PlanosPage />)

    await user.click(await screen.findByRole('button', { name: 'Fazer upgrade' }))

    await waitFor(() => expect(assinar).toHaveBeenCalledWith('p1'))
    expect(window.open).toHaveBeenCalledWith('https://checkout.exemplo/mp-1', '_blank')
  })

  it('mostra a frase do servidor quando ele recusa, não um toast genérico', async () => {
    assinar.mockRejectedValue(
      new Error('Você já tem um checkout pendente do plano Profissional. Conclua ou cancele esse checkout antes de assinar outro plano.'),
    )
    const user = userEvent.setup()
    render(<PlanosPage />)

    await user.click(await screen.findByRole('button', { name: 'Fazer upgrade' }))

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(expect.stringMatching(/checkout pendente/i)),
    )
    expect(toastError).not.toHaveBeenCalledWith('Erro ao assinar plano. Tente novamente.')
  })

  it('falha ao ler a assinatura não derruba a lista de planos', async () => {
    // No piloto financeiro esta rota responde 403 para quem não é admin.
    getMinhaAssinatura.mockRejectedValue(new Error('Este recurso não está disponível no piloto.'))
    render(<PlanosPage />)

    expect(await screen.findByRole('button', { name: 'Assinar agora' })).toBeInTheDocument()
    expect(screen.getByText('Profissional')).toBeInTheDocument()
  })
})
