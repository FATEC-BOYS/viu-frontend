import { describe, it, expect } from 'vitest'
import { destinoInternoSeguro, proximoSeguro } from '../redirectSeguro'

describe('destinoInternoSeguro', () => {
  it('aceita caminho interno com query e fragmento', () => {
    expect(destinoInternoSeguro('/dashboard')).toBe('/dashboard')
    expect(destinoInternoSeguro('/l/abc123?origem=email#comentarios')).toBe(
      '/l/abc123?origem=email#comentarios',
    )
    expect(destinoInternoSeguro('/convites/xyz')).toBe('/convites/xyz')
  })

  it('sem next, usa o padrão', () => {
    expect(destinoInternoSeguro(null)).toBe('/dashboard')
    expect(destinoInternoSeguro(undefined)).toBe('/dashboard')
    expect(destinoInternoSeguro('')).toBe('/dashboard')
  })

  it.each([
    'https://site-falso.example/login',
    'http://site-falso.example',
    '//site-falso.example/login',
    '///site-falso.example',
    '/\\site-falso.example',
    '\\\\site-falso.example',
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'dashboard',
    ' /dashboard',
    '/dashboard ',
    '/%2fsite-falso.example',
    '/%5csite-falso.example',
    '/%09/site-falso.example',
  ])('recusa destino externo ou ambíguo: %s', (proximo) => {
    expect(destinoInternoSeguro(proximo)).toBe('/dashboard')
  })

  it('não volta para a tela de autenticação depois de autenticar (loop)', () => {
    expect(destinoInternoSeguro('/login')).toBe('/dashboard')
    expect(destinoInternoSeguro('/login?next=/projetos')).toBe('/dashboard')
    expect(destinoInternoSeguro('/cadastro')).toBe('/dashboard')
  })

  it('recusa destino absurdamente longo', () => {
    expect(destinoInternoSeguro(`/${'a'.repeat(3000)}`)).toBe('/dashboard')
  })
})

describe('proximoSeguro', () => {
  it('carrega só destino interno válido entre telas', () => {
    expect(proximoSeguro('/l/abc')).toBe('/l/abc')
    expect(proximoSeguro('//site-falso.example')).toBeNull()
    expect(proximoSeguro(null)).toBeNull()
    expect(proximoSeguro('/login')).toBeNull()
  })
})
