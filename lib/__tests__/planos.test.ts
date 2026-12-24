import { describe, it, expect } from 'vitest'
import { ctaDoPlano, resumoDoPlanoAtual } from '@/lib/planos'
import type { Plano, Vigencia } from '@/lib/pagamentos'

const GRATUITO = { id: 'p0', nome: 'Gratuito', precoMensal: 0, ativo: true } as Plano
const PRO = { id: 'p1', nome: 'Profissional', precoMensal: 4900, ativo: true } as Plano
const STUDIO = { id: 'p2', nome: 'Studio', precoMensal: 9900, ativo: true } as Plano

function vigencia(extra: Partial<Vigencia> = {}): Vigencia {
  return { assinatura: null, plano: GRATUITO, vigenteAte: null, cancelada: false, ...extra }
}

function linha(plano: Plano, status = 'ATIVA') {
  return {
    id: 'a1',
    status,
    renovacaoAutomatica: true,
    periodoInicio: null,
    periodoFim: null,
    plano,
  } as Vigencia['assinatura']
}

/*
 * A tela oferecia "Assinar agora" em todos os cartões, inclusive no plano
 * que a pessoa já tinha — e o clique voltava recusado atrás de um toast
 * genérico. O botão precisa saber onde a pessoa está.
 */
describe('O botão de cada plano', () => {
  it('quem está no Gratuito (linha do cadastro) faz upgrade, sem cancelar nada', () => {
    const v = vigencia({ assinatura: linha(GRATUITO) })

    expect(ctaDoPlano(PRO, v)).toEqual({ rotulo: 'Fazer upgrade', desabilitado: false, atual: false })
    expect(ctaDoPlano(GRATUITO, v)).toEqual({ rotulo: 'Plano atual', desabilitado: true, atual: true })
    expect(resumoDoPlanoAtual(v)).toMatch(/plano atual é o Gratuito/i)
    expect(resumoDoPlanoAtual(v)).toMatch(/não exige cancelar/i)
  })

  it('quem está no Gratuito sem linha também faz upgrade', () => {
    expect(ctaDoPlano(PRO, vigencia()).rotulo).toBe('Fazer upgrade')
    expect(ctaDoPlano(GRATUITO, vigencia()).atual).toBe(true)
  })

  it('quem já paga não troca direto: o atual é o atual, os outros esperam o cancelamento', () => {
    const v = vigencia({ assinatura: linha(PRO), plano: PRO })

    expect(ctaDoPlano(PRO, v)).toEqual({ rotulo: 'Plano atual', desabilitado: true, atual: true })
    expect(ctaDoPlano(STUDIO, v).desabilitado).toBe(true)
    expect(ctaDoPlano(GRATUITO, v).desabilitado).toBe(true)
    expect(resumoDoPlanoAtual(v)).toMatch(/cancele a assinatura atual/i)
  })

  it('checkout pendente trava os botões e se nomeia no cartão dele', () => {
    const v = vigencia({ assinatura: linha(PRO, 'PENDENTE'), plano: GRATUITO })

    expect(ctaDoPlano(PRO, v)).toEqual({
      rotulo: 'Checkout pendente',
      desabilitado: true,
      atual: false,
    })
    expect(ctaDoPlano(STUDIO, v).desabilitado).toBe(true)
    expect(resumoDoPlanoAtual(v)).toMatch(/checkout pendente do plano Profissional/i)
    expect(resumoDoPlanoAtual(v)).toMatch(/plano atual é o Gratuito/i)
  })

  it('sem leitura da vigência, volta ao padrão e quem decide é o servidor', () => {
    expect(ctaDoPlano(PRO, null)).toEqual({ rotulo: 'Assinar agora', desabilitado: false, atual: false })
    expect(ctaDoPlano(GRATUITO, null).rotulo).toBe('Começar grátis')
    expect(resumoDoPlanoAtual(null)).toBeNull()
  })

  it('plano inativo não é clicável nem como upgrade', () => {
    const inativo = { ...PRO, ativo: false }
    expect(ctaDoPlano(inativo, vigencia({ assinatura: linha(GRATUITO) })).desabilitado).toBe(true)
  })
})
