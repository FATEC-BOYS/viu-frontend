import { describe, expect, it } from 'vitest'
import { urlAutorizacaoSegura } from '../mercadoPagoMarketplace'

describe('URL OAuth Mercado Pago', () => {
  const url = 'https://auth.mercadopago.com.br/authorization?state=x&code_challenge=y&code_challenge_method=S256'
  it('aceita somente o endpoint oficial com PKCE', () => {
    expect(urlAutorizacaoSegura(url)).toBe(url)
  })
  it.each([
    url.replace('auth.mercadopago.com.br', 'auth.mercadopago.com.br.exemplo.test'),
    url.replace('https:', 'http:'),
    url.replace('/authorization', '/outro'),
    url.replace('S256', 'plain'),
    url.replace('state=x&', ''),
    url + '#fragmento',
  ])('rejeita destino inválido %s', (destino) => {
    expect(() => urlAutorizacaoSegura(destino)).toThrow()
  })
})
