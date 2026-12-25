import type { Plano, Vigencia } from '@/lib/pagamentos'

/**
 * O que o botão de cada plano diz — e se ele pode ser clicado.
 *
 * A tela de planos não lia a assinatura de quem estava olhando: oferecia
 * "Assinar agora" em todos os cartões, inclusive no plano que a pessoa já
 * tinha, e o clique voltava recusado do servidor atrás de um toast
 * genérico. Quem está no Gratuito (a linha que o cadastro cria) faz
 * upgrade; quem já paga um plano não troca direto para outro; quem abriu
 * um checkout tem aquele checkout para concluir ou cancelar antes.
 *
 * `vigencia` nula significa "não deu para ler" (rede, piloto financeiro):
 * nesse caso o botão volta ao rótulo padrão e quem decide é o servidor,
 * cuja frase de recusa a tela mostra.
 */
export type CtaDoPlano = {
  rotulo: string
  desabilitado: boolean
  /** Este é o plano em vigor agora. */
  atual: boolean
}

export function ctaDoPlano(plano: Plano, vigencia: Vigencia | null): CtaDoPlano {
  const padrao: CtaDoPlano = {
    rotulo: plano.precoMensal === 0 ? 'Começar grátis' : 'Assinar agora',
    desabilitado: !plano.ativo,
    atual: false,
  }
  if (!vigencia?.plano) return padrao

  const linha = vigencia.assinatura
  const pendente = linha?.status === 'PENDENTE' ? linha : null

  if (pendente) {
    return pendente.plano.id === plano.id
      ? { rotulo: 'Checkout pendente', desabilitado: true, atual: false }
      : { ...padrao, desabilitado: true }
  }

  if (vigencia.plano.id === plano.id) {
    return { rotulo: 'Plano atual', desabilitado: true, atual: true }
  }

  const noGratuito = vigencia.plano.precoMensal === 0
  if (noGratuito && plano.precoMensal > 0) {
    return { rotulo: 'Fazer upgrade', desabilitado: !plano.ativo, atual: false }
  }

  // Já assina plano pago (ou está voltando ao Gratuito): a troca direta não
  // existe; cancela a atual primeiro, e o banner da tela explica isso.
  return { ...padrao, desabilitado: true }
}

/** A frase do topo da tela de planos: onde a pessoa está agora. */
export function resumoDoPlanoAtual(vigencia: Vigencia | null): string | null {
  if (!vigencia?.plano) return null
  const linha = vigencia.assinatura

  if (linha?.status === 'PENDENTE') {
    return (
      `Seu plano atual é o ${vigencia.plano.nome}. ` +
      `Há um checkout pendente do plano ${linha.plano.nome}: conclua para ativar, ` +
      'ou cancele em Minha assinatura para escolher outro.'
    )
  }
  if (vigencia.cancelada) {
    return (
      `Seu plano atual é o ${vigencia.plano.nome}, já cancelado` +
      (vigencia.vigenteAte ? ' e valendo até o fim do período pago.' : '.') +
      ' Depois disso você volta ao Gratuito.'
    )
  }
  if (vigencia.plano.precoMensal === 0) {
    return `Seu plano atual é o ${vigencia.plano.nome}. O upgrade não exige cancelar nada: é só escolher o plano novo.`
  }
  return (
    `Seu plano atual é o ${vigencia.plano.nome}. ` +
    'Para trocar de plano, cancele a assinatura atual em Minha assinatura primeiro.'
  )
}
