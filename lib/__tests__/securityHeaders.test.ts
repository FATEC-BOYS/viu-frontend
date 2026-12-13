import { describe, it, expect } from 'vitest'
import { montarCabecalhosDeSeguranca } from '../securityHeaders'

function mapa(producao: boolean, apiUrl = 'https://viu-backend-production.up.railway.app') {
  return Object.fromEntries(
    montarCabecalhosDeSeguranca({ apiUrl, producao }).map((h) => [h.key, h.value]),
  )
}

describe('montarCabecalhosDeSeguranca', () => {
  it('CSP de produção acomoda API, analytics, Turnstile e mídia assinada', () => {
    const csp = mapa(true)['Content-Security-Policy']
    // A API mora em outro domínio: sem a origem dela, connect-src barraria
    // o próprio login.
    expect(csp).toContain('connect-src')
    expect(csp).toContain('https://viu-backend-production.up.railway.app')
    expect(csp).toContain('https://static.cloudflareinsights.com')
    expect(csp).toContain('https://cloudflareinsights.com')
    expect(csp).toContain('https://challenges.cloudflare.com')
    expect(csp).toContain("img-src 'self' data: blob: https:")
    expect(csp).toContain("font-src 'self' data:")
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain("base-uri 'self'")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).toContain("form-action 'self'")
    expect(csp).toContain('upgrade-insecure-requests')
    // Sem eval em produção; o unsafe-inline é o preço dos scripts inline
    // do Next sem nonce, documentado no módulo.
    expect(csp).not.toContain("'unsafe-eval'")
  })

  it('dev libera eval e websocket do HMR, e não força HTTPS', () => {
    const cabecalhos = mapa(false, 'http://localhost:3001')
    expect(cabecalhos['Content-Security-Policy']).toContain("'unsafe-eval'")
    expect(cabecalhos['Content-Security-Policy']).toContain('ws:')
    expect(cabecalhos['Content-Security-Policy']).not.toContain('upgrade-insecure-requests')
    expect(cabecalhos['Strict-Transport-Security']).toBeUndefined()
  })

  it('headers complementares: nosniff, frame, referrer e permissões', () => {
    const cabecalhos = mapa(true)
    expect(cabecalhos['X-Content-Type-Options']).toBe('nosniff')
    expect(cabecalhos['X-Frame-Options']).toBe('DENY')
    expect(cabecalhos['Referrer-Policy']).toBe('strict-origin-when-cross-origin')
    // Microfone é do comentário de voz; câmera/localização, não.
    expect(cabecalhos['Permissions-Policy']).toContain('microphone=(self)')
    expect(cabecalhos['Permissions-Policy']).toContain('camera=()')
    expect(cabecalhos['Strict-Transport-Security']).toContain('max-age=63072000')
    expect(cabecalhos['Strict-Transport-Security']).not.toContain('preload')
  })
})
