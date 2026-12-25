import { describe, expect, it } from 'vitest'
import { podeVerFinanceiro, rotaFinanceira } from '../financeiro'

/**
 * A flag do piloto mora no servidor (FINANCEIRO_APENAS_ADMIN) e chega na
 * sessão como `financeiroApenasAdmin`. Estes testes fixam a matriz inteira:
 * flag ligada, desligada e ausente (carregando/cache/back antigo) para
 * cada papel. Ausente vale só-ADM — o lado seguro.
 */
describe('podeVerFinanceiro', () => {
  it.each(['DESIGNER', 'CLIENTE'])('flag ligada esconde o financeiro de %s', (tipo) => {
    expect(podeVerFinanceiro({ tipo, financeiroApenasAdmin: true })).toBe(false)
  })

  it.each(['DESIGNER', 'CLIENTE'])('flag desligada libera o financeiro para %s', (tipo) => {
    expect(podeVerFinanceiro({ tipo, financeiroApenasAdmin: false })).toBe(true)
  })

  it.each(['DESIGNER', 'CLIENTE'])('flag ausente (desconhecida) assume só-ADM para %s', (tipo) => {
    expect(podeVerFinanceiro({ tipo })).toBe(false)
  })

  it.each([true, false, undefined])('ADM vê o financeiro com a flag %s', (financeiroApenasAdmin) => {
    expect(podeVerFinanceiro({ tipo: 'ADMIN', financeiroApenasAdmin })).toBe(true)
  })

  it.each([null, undefined, {}, { tipo: null }])('sem sessão não vê financeiro (%s)', (usuario) => {
    expect(podeVerFinanceiro(usuario as never)).toBe(false)
  })
})

describe('rotaFinanceira', () => {
  it.each(['/planos', '/assinaturas', '/faturas', '/faturas/123', '/saques', '/extrato', '/disputas', '/pagamento', '/contratos'])(
    '%s é rota financeira',
    (path) => expect(rotaFinanceira(path)).toBe(true),
  )
  it.each(['/dashboard', '/projetos', '/projetos/p1', '/perfil', '/faturasx'])(
    '%s não é rota financeira',
    (path) => expect(rotaFinanceira(path)).toBe(false),
  )
})
