import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import CadastroPage from '../page'

/**
 * O tipo da conta vem de onde a pessoa chegou. "Sou cliente" criava uma conta
 * sem projeto nenhum — quem se cadastrava sozinho entrava num painel vazio.
 */

let next: string | null = null
const post = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(next ? { next } : {}),
}))
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ signIn: vi.fn() }) }))
vi.mock('@/lib/api', () => ({ api: { post: (...a: unknown[]) => post(...a) } }))
vi.mock('@/components/auth/CaptchaTurnstile', () => ({ CaptchaTurnstile: () => null, captchaAtivo: false }))

async function cadastrar() {
  render(<CadastroPage />)
  await userEvent.type(screen.getByLabelText('E-mail'), 'bia@loja.com')
  await userEvent.type(screen.getByLabelText('Nome'), 'Bia')
  await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
  await userEvent.type(screen.getByLabelText('Senha'), 'Girassol#Azul82')
  await userEvent.type(screen.getByLabelText('Confirmar senha'), 'Girassol#Azul82')
  await userEvent.click(screen.getByRole('checkbox'))
  await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }))
  return post.mock.calls[0]?.[1] as { tipo: string }
}

beforeEach(() => {
  next = null
  post.mockReset().mockResolvedValue({})
})

describe('CadastroPage', () => {
  it('sem vir de uma arte, a conta é de designer — e ninguém pergunta', async () => {
    expect((await cadastrar()).tipo).toBe('DESIGNER')
    expect(screen.queryByText(/sou cliente/i)).not.toBeInTheDocument()
  })

  it('vindo de uma arte compartilhada, é conta para comentar', async () => {
    next = '/viewer/arte/abc?token=tok'
    expect((await cadastrar()).tipo).toBe('CLIENTE')
  })

  it('avisa quem recebeu uma arte que não precisa de cadastro', () => {
    render(<CadastroPage />)
    expect(screen.getByText(/você não precisa de cadastro/i)).toBeInTheDocument()
  })
})
