import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import FinancialRouteGate from '../FinancialRouteGate'
import AdminOnly from '../AdminOnly'
import ProjetoTabs from '@/components/projetos/ProjetoTabs'

const state = vi.hoisted(() => ({ tipo: 'DESIGNER', financeiroApenasAdmin: undefined as boolean | undefined, loading: false, path: '/faturas/123', replace: vi.fn(), mounted: vi.fn() }))
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { tipo: state.tipo, financeiroApenasAdmin: state.financeiroApenasAdmin }, loading: state.loading }) }))
vi.mock('next/navigation', () => ({ usePathname: () => state.path, useRouter: () => ({ replace: state.replace }) }))
function Conteudo() {
  useEffect(() => { state.mounted() }, [])
  return <p>Conteúdo comercial</p>
}
beforeEach(() => { vi.clearAllMocks(); state.tipo = 'DESIGNER'; state.financeiroApenasAdmin = undefined; state.loading = false; state.path = '/faturas/123' })

describe('módulos comerciais do piloto', () => {
  it.each(['DESIGNER', 'CLIENTE'])('não monta a página financeira para %s no piloto e diz por quê', tipo => {
    state.tipo = tipo
    state.financeiroApenasAdmin = true
    render(<FinancialRouteGate><Conteudo /></FinancialRouteGate>)
    expect(state.mounted).not.toHaveBeenCalled()
    // Sem redirect silencioso: a tela explica e oferece o caminho de volta.
    expect(state.replace).not.toHaveBeenCalled()
    expect(screen.getByText('Financeiro ainda não está disponível')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /voltar ao dashboard/i })).toHaveAttribute('href', '/dashboard')
  })
  it.each(['DESIGNER', 'CLIENTE'])('flag ausente (desconhecida) mantém o piloto para %s', tipo => {
    state.tipo = tipo
    render(<FinancialRouteGate><Conteudo /></FinancialRouteGate>)
    expect(state.mounted).not.toHaveBeenCalled()
    expect(screen.getByText('Financeiro ainda não está disponível')).toBeInTheDocument()
  })
  it.each(['DESIGNER', 'CLIENTE'])('piloto desligado no servidor libera a página para %s', tipo => {
    state.tipo = tipo
    state.financeiroApenasAdmin = false
    render(<FinancialRouteGate><Conteudo /></FinancialRouteGate>)
    expect(screen.getByText('Conteúdo comercial')).toBeInTheDocument()
    expect(state.replace).not.toHaveBeenCalled()
  })
  it('espera a sessão sem exibir a página', () => {
    state.loading = true
    render(<FinancialRouteGate><Conteudo /></FinancialRouteGate>)
    expect(state.mounted).not.toHaveBeenCalled()
    expect(state.replace).not.toHaveBeenCalled()
    // Nem o aviso pisca enquanto a sessão não respondeu.
    expect(screen.queryByText('Financeiro ainda não está disponível')).not.toBeInTheDocument()
  })
  it('mantém o acesso do ADM', () => {
    state.tipo = 'ADMIN'
    render(<FinancialRouteGate><Conteudo /></FinancialRouteGate>)
    expect(screen.getByText('Conteúdo comercial')).toBeInTheDocument()
    expect(state.replace).not.toHaveBeenCalled()
  })
  it('preserva o caminho de projetos e revisão', () => {
    state.path = '/projetos/p1'
    render(<FinancialRouteGate><Conteudo /></FinancialRouteGate>)
    expect(state.mounted).toHaveBeenCalledTimes(1)
    expect(state.replace).not.toHaveBeenCalled()
  })
  it('não monta componentes financeiros escondidos', () => {
    render(<AdminOnly><Conteudo /></AdminOnly>)
    expect(state.mounted).not.toHaveBeenCalled()
  })
  it.each(['DESIGNER', 'CLIENTE'])('oculta Fatura das abas de %s', tipo => {
    state.tipo = tipo
    render(<ProjetoTabs current="overview" onChange={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Fatura' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Aprovação' })).toBeInTheDocument()
  })
  it.each(['DESIGNER', 'CLIENTE'])('piloto desligado mostra Fatura nas abas de %s e monta o conteúdo financeiro', tipo => {
    state.tipo = tipo
    state.financeiroApenasAdmin = false
    render(<><AdminOnly><Conteudo /></AdminOnly><ProjetoTabs current="overview" onChange={vi.fn()} /></>)
    expect(screen.getByText('Conteúdo comercial')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Fatura' })).toBeInTheDocument()
  })
  it('mantém Fatura no projeto do ADM', () => {
    state.tipo = 'ADMIN'
    render(<ProjetoTabs current="overview" onChange={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Fatura' })).toBeInTheDocument()
  })
})
