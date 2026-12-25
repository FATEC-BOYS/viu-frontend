/**
 * Quem pode ver o financeiro na interface.
 *
 * A fonte da verdade é o backend: `FINANCEIRO_APENAS_ADMIN` (default true,
 * piloto de revisão) viaja nas respostas de sessão como
 * `financeiroApenasAdmin`. Antes o front decidia só pelo papel
 * (`tipo === 'ADMIN'`), então desligar o piloto no servidor liberava a API
 * mas a interface continuava escondendo tudo de designer e cliente.
 *
 * Flag ausente = desconhecida (sessão ainda carregando, cache antigo, back
 * antigo): vale o comportamento do piloto, só ADM. É o lado seguro — o
 * financeiro nunca pisca para quem não é ADM antes de o servidor confirmar.
 * Quem barra de verdade continua sendo o backend (403); isto é navegação.
 */
export type UsuarioFinanceiro = {
  tipo?: string | null
  financeiroApenasAdmin?: boolean
} | null | undefined

export function podeVerFinanceiro(usuario: UsuarioFinanceiro): boolean {
  if (!usuario?.tipo) return false
  if (usuario.tipo === 'ADMIN') return true
  return usuario.financeiroApenasAdmin === false
}

export function rotaFinanceira(pathname: string): boolean {
  return ['/planos', '/assinaturas', '/faturas', '/saques', '/extrato', '/disputas', '/pagamento', '/contratos'].some(
    (base) => pathname === base || pathname.startsWith(`${base}/`),
  )
}
