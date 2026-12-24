import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  pagamentosApi,
  chaveDaTentativa,
  novaChaveIdempotencia,
  STATUS_LABELS,
} from '../pagamentos'

const post = vi.fn()
vi.mock('../api', () => ({
  api: { post: (...a: unknown[]) => post(...a) },
}))

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

describe('solicitarSaque — chave de idempotência', () => {
  beforeEach(() => post.mockReset())

  it('envia a chave no corpo, junto de chave PIX e valor', async () => {
    post.mockResolvedValueOnce({ data: { id: 's1' } })

    await pagamentosApi.solicitarSaque('pix1', 10000, 'chave-da-tentativa')

    expect(post).toHaveBeenCalledWith('/saques', {
      chavePixId: 'pix1',
      valor: 10000,
      chaveIdempotencia: 'chave-da-tentativa',
    })
  })

  it('sem chave, o corpo não ganha o campo (contrato opcional do backend)', async () => {
    post.mockResolvedValueOnce({ data: { id: 's1' } })

    await pagamentosApi.solicitarSaque('pix1', 10000)

    expect(post).toHaveBeenCalledWith('/saques', { chavePixId: 'pix1', valor: 10000 })
  })
})

describe('chaveDaTentativa', () => {
  it('retry do mesmo pedido reutiliza a chave — é o que impede o saque duplicado', () => {
    const gerar = vi.fn(() => 'uuid-1')
    const primeira = chaveDaTentativa(null, 'pix1', 10000, gerar)
    const retry = chaveDaTentativa(primeira, 'pix1', 10000, gerar)

    expect(retry).toBe(primeira)
    expect(gerar).toHaveBeenCalledTimes(1)
  })

  it('pedido diferente gera chave nova, senão o servidor devolveria o saque antigo', () => {
    let n = 0
    const gerar = () => `uuid-${++n}`
    const primeira = chaveDaTentativa(null, 'pix1', 10000, gerar)

    expect(chaveDaTentativa(primeira, 'pix1', 20000, gerar).chaveIdempotencia).toBe('uuid-2')
    expect(chaveDaTentativa(primeira, 'pix2', 10000, gerar).chaveIdempotencia).toBe('uuid-3')
  })

  it('depois do sucesso a tentativa é descartada e a próxima nasce com chave nova', () => {
    let n = 0
    const gerar = () => `uuid-${++n}`
    const primeira = chaveDaTentativa(null, 'pix1', 10000, gerar)
    // Sucesso: a tela volta a `null` (ver handleSolicitarSaque).
    const seguinte = chaveDaTentativa(null, 'pix1', 10000, gerar)

    expect(seguinte.chaveIdempotencia).not.toBe(primeira.chaveIdempotencia)
  })
})

describe('novaChaveIdempotencia', () => {
  it('gera uuid, e um diferente a cada chamada', () => {
    const a = novaChaveIdempotencia()
    const b = novaChaveIdempotencia()
    expect(a).toMatch(UUID)
    expect(b).toMatch(UUID)
    expect(a).not.toBe(b)
  })
})

describe('STATUS_LABELS', () => {
  it('saque cancelado tem rótulo (o backend não usa REJEITADO para saque)', () => {
    expect(STATUS_LABELS.CANCELADO).toBe('Cancelado')
  })
})
