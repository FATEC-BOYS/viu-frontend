import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AprovacaoPanel, { type AprovacaoPainel } from '../AprovacaoPanel'

/**
 * O clique em "Enviar lembrete" não dizia nada: o backend notificava, mas a
 * tela ficava muda e a designer não sabia se tinha funcionado. Estes testes
 * travam o retorno visual — enviando, enviado (e travado) e erro clicável.
 */

const PAINEL: AprovacaoPainel = {
  items: [
    {
      aprovacaoId: 'ap1',
      arteId: 'a1',
      arteNome: 'Arte de divulgação',
      versaoAtual: 1,
      status: 'PENDENTE',
      criadoEm: '2026-10-16T12:00:00.000Z',
      previewUrl: null,
      aprovadores: [{ id: 'u1', nome: 'Teste', status: 'PENDENTE' }],
    },
  ],
}

describe('AprovacaoPanel — lembrete', () => {
  it('mostra enviando, depois enviado e trava o botão', async () => {
    const user = userEvent.setup()
    let resolver!: () => void
    const onLembrar = vi.fn(
      () => new Promise<void>((r) => { resolver = r }),
    )
    render(<AprovacaoPanel painel={PAINEL} onLembrar={onLembrar} />)

    await user.click(screen.getByRole('button', { name: /enviar lembrete/i }))
    expect(onLembrar).toHaveBeenCalledWith('ap1')
    expect(screen.getByRole('button', { name: /enviando/i })).toBeDisabled()

    resolver()
    const enviado = await screen.findByRole('button', { name: /lembrete enviado/i })
    expect(enviado).toBeDisabled()
  })

  it('erro devolve o botão clicável', async () => {
    const user = userEvent.setup()
    const onLembrar = vi.fn().mockRejectedValue(new Error('Aprovação já respondida'))
    render(<AprovacaoPanel painel={PAINEL} onLembrar={onLembrar} />)

    await user.click(screen.getByRole('button', { name: /enviar lembrete/i }))
    expect(
      await screen.findByRole('button', { name: /enviar lembrete/i }),
    ).not.toBeDisabled()
  })
})
