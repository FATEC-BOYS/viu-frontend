import { describe, it, expect } from 'vitest'
import { resolverUrlApi, resolverUrlApp } from '../config'

describe('resolverUrlApi', () => {
  it('em produção sem a variável, falha nomeando a variável (sem localhost silencioso)', () => {
    expect(() => resolverUrlApi(undefined, 'production')).toThrow(/NEXT_PUBLIC_API_URL/)
    expect(() => resolverUrlApi('  ', 'production')).toThrow(/NEXT_PUBLIC_API_URL/)
  })

  it('em desenvolvimento, a ausência cai para o padrão local', () => {
    expect(resolverUrlApi(undefined, 'development')).toBe('http://localhost:3001')
    expect(resolverUrlApi(undefined, 'test')).toBe('http://localhost:3001')
  })

  it('aceita a URL configurada e apara barra final (sem gerar //auth)', () => {
    expect(resolverUrlApi('https://api.exemplo.com.br/', 'production')).toBe(
      'https://api.exemplo.com.br',
    )
    expect(resolverUrlApi(' https://api.exemplo.com.br ', 'production')).toBe(
      'https://api.exemplo.com.br',
    )
  })

  it('recusa URL inválida, esquema estranho e credencial embutida', () => {
    expect(() => resolverUrlApi('api.exemplo.com.br', 'production')).toThrow(/não é uma URL válida/)
    expect(() => resolverUrlApi('javascript:alert(1)', 'production')).toThrow(/http/)
    expect(() => resolverUrlApi('https://user:pass@api.exemplo.com.br', 'production')).toThrow(
      /credenciais/,
    )
  })
})

describe('resolverUrlApp', () => {
  it('NEXT_PUBLIC_APP_URL é a canônica e tem precedência sobre a antiga', () => {
    expect(
      resolverUrlApp({
        appUrl: 'https://viu.exemplo.com.br/',
        siteUrl: 'https://antigo.exemplo.com.br',
        nodeEnv: 'production',
      }),
    ).toBe('https://viu.exemplo.com.br')
  })

  it('NEXT_PUBLIC_SITE_URL continua aceita como compatibilidade', () => {
    expect(
      resolverUrlApp({ siteUrl: 'https://viu.exemplo.com.br', nodeEnv: 'production' }),
    ).toBe('https://viu.exemplo.com.br')
  })

  it('VERCEL_URL supre a ausência; produção sem nada devolve null, não localhost', () => {
    expect(resolverUrlApp({ vercelUrl: 'viu-abc.vercel.app', nodeEnv: 'production' })).toBe(
      'https://viu-abc.vercel.app',
    )
    expect(resolverUrlApp({ nodeEnv: 'production' })).toBeNull()
    expect(resolverUrlApp({ nodeEnv: 'development' })).toBe('http://localhost:3000')
  })
})
