import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import EntradaPorCodigo from '../EntradaPorCodigo'

/** O cliente entra provando que é dono do e-mail — sem senha e sem cadastro. */

const entrarComCodigo = vi.fn()
const post = vi.fn()
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ entrarComCodigo }) }))
vi.mock('@/lib/api', () => ({ api: { post: (...a: unknown[]) => post(...a) } }))

const recusa = (codigo: string, mensagem: string) => Object.assign(new Error(mensagem), { body: { codigo } })

function montar(props: Partial<React.ComponentProps<typeof EntradaPorCodigo>> = {}) {
  const aoEntrar = vi.fn()
  render(
    <EntradaPorCodigo token="tok 1" podeComentar urlDeLogin="/login?next=%2Fa" urlDeCadastro="/cadastro?next=%2Fa" aoEntrar={aoEntrar} {...props} />,
  )
  return { aoEntrar }
}

beforeEach(() => {
  entrarComCodigo.mockReset().mockResolvedValue(undefined)
  post.mockReset().mockResolvedValue({ data: { email: 'm•••@loja.com', reenviarEmSegundos: 60 } })
})

describe('EntradaPorCodigo', () => {
  it('pede, recebe, cola com espaço e entra', async () => {
    const { aoEntrar } = montar()
    await userEvent.click(screen.getByRole('button', { name: /receber meu código/i }))
    expect(post.mock.calls[0][0]).toBe('/links/tok%201/acesso/codigo')
    expect(await screen.findByText('m•••@loja.com')).toBeInTheDocument()

    await userEvent.click(screen.getByLabelText(/código de 6 números/i))
    await userEvent.paste('123 456')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(entrarComCodigo).toHaveBeenCalledWith('tok 1', '123456')
    expect(aoEntrar).toHaveBeenCalled()
  })

  it('não deixa enviar código incompleto', async () => {
    montar()
    await userEvent.click(screen.getByRole('button', { name: /receber meu código/i }))
    await userEvent.type(await screen.findByLabelText(/código de 6 números/i), '123')
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeDisabled()
  })

  it('código errado: diz o que houve e deixa tentar de novo', async () => {
    entrarComCodigo.mockRejectedValue(recusa('CODIGO_INVALIDO', 'Código incorreto ou vencido.'))
    const { aoEntrar } = montar()
    await userEvent.click(screen.getByRole('button', { name: /receber meu código/i }))
    await userEvent.type(await screen.findByLabelText(/código de 6 números/i), '111111')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Código incorreto ou vencido.')
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled()
    expect(aoEntrar).not.toHaveBeenCalled()
  })

  it('segura o reenvio até o prazo que o servidor deu', async () => {
    montar()
    await userEvent.click(screen.getByRole('button', { name: /receber meu código/i }))
    expect(await screen.findByRole('button', { name: /pedir outro código em \d+s/i })).toBeDisabled()
  })

  it('conta que exige senha vai para o login, com a volta para a arte', async () => {
    post.mockRejectedValue(recusa('EXIGE_LOGIN', 'x'))
    montar()
    await userEvent.click(screen.getByRole('button', { name: /receber meu código/i }))
    expect(await screen.findByRole('link', { name: /entrar com senha/i })).toHaveAttribute('href', '/login?next=%2Fa')
    expect(screen.queryByRole('button', { name: /receber meu código/i })).not.toBeInTheDocument()
  })

  it('em link só-leitura não promete comentário', () => {
    montar({ podeComentar: false })
    expect(screen.queryByText(/comentar/i)).not.toBeInTheDocument()
  })
})
