/**
 * Destino interno seguro para o parâmetro `next` do login/cadastro.
 *
 * O `next` vinha da query string e ia direto para `router.push(next)`.
 * Isso é open redirect clássico: `/login?next=https://site-falso` (ou
 * `//site-falso`, que o navegador lê como protocol-relative) faz a pessoa
 * entrar no VIU de verdade e cair, já autenticada e confiante, numa página
 * de outra pessoa — o passo seguinte natural é digitar a senha de novo.
 *
 * A regra é allowlist de caminho interno, não blocklist de esquemas:
 * só passa o que é, inequivocamente, um caminho deste app.
 */

const TAMANHO_MAXIMO = 2048

// Voltar para a tela de autenticação depois de autenticar é loop, não destino.
const ROTAS_DE_AUTENTICACAO = ['/login', '/cadastro']

export function destinoInternoSeguro(
  proximo: string | null | undefined,
  padrao = '/dashboard',
): string {
  if (!proximo) return padrao
  if (proximo.length > TAMANHO_MAXIMO) return padrao

  // Espaço/controle em volta ou no meio: navegadores e roteadores apararam
  // isso de jeitos diferentes ao longo dos anos (" /\evil.com" já foi
  // interpretado como host). Caminho legítimo do app não tem nenhum dos dois
  // sem estar percent-encoded.
  if (/[\s\u0000-\u001f\u007f]/.test(proximo)) return padrao

  // Barra invertida é separador para o parser de URL em contexto especial:
  // "/\evil.com" vira "//evil.com". Nenhum caminho interno precisa dela.
  if (proximo.includes('\\')) return padrao

  // Precisa começar com "/" e não com "//" (protocol-relative). Isso também
  // recusa esquema ("https:", "javascript:", "data:") e caminho relativo.
  if (!proximo.startsWith('/') || proximo.startsWith('//')) return padrao

  /*
   * A forma decodificada também precisa ser caminho interno: "/%2fevil.com"
   * e "/%5cevil.com" são caminho para este parser, mas qualquer camada que
   * decodifique antes de navegar (proxy, roteador, um futuro redirect no
   * servidor) os leria como host. Recusar custa nada — link legítimo do app
   * não começa assim.
   */
  let decodificado: string
  try {
    decodificado = decodeURIComponent(proximo)
  } catch {
    return padrao
  }
  if (
    decodificado.startsWith('//') ||
    decodificado.startsWith('/\\') ||
    /[\u0000-\u001f\u007f]/.test(decodificado)
  ) {
    return padrao
  }

  // Conferência final com o parser de verdade, contra uma origem sentinela:
  // se o resultado sair dessa origem, não é caminho interno, digam os
  // testes de string o que disserem.
  let url: URL
  try {
    url = new URL(proximo, 'https://viu.invalid')
  } catch {
    return padrao
  }
  if (url.origin !== 'https://viu.invalid') return padrao

  const caminho = url.pathname
  if (ROTAS_DE_AUTENTICACAO.some((rota) => caminho === rota || caminho.startsWith(`${rota}/`))) {
    return padrao
  }

  return `${url.pathname}${url.search}${url.hash}`
}

/**
 * O `next` pronto para atravessar telas (login → cadastro → verificação),
 * ou `null` quando não há destino válido para carregar. Diferente de
 * `destinoInternoSeguro`, aqui não há padrão: inventar "/dashboard" numa
 * tela intermediária só poluiria a URL.
 */
export function proximoSeguro(proximo: string | null | undefined): string | null {
  if (!proximo) return null
  const destino = destinoInternoSeguro(proximo, '')
  return destino === '' ? null : destino
}
