// Share successful/in-flight sidebar reads between desktop and mobile mounts.
// A short TTL avoids another nine requests every time the drawer opens.
const cache = new Map<string, { expires: number; promise: Promise<unknown> }>()
export function limparCacheSidebar() { cache.clear() }

/*
 * Quem muda um contador avisa; a lateral escuta e busca de novo.
 *
 * Sem isto, "marcar todas como lidas" limpava a lista e o servidor, mas o
 * selo da lateral continuava com o número velho até o tique de 5 minutos —
 * para quem clicou, as notificações simplesmente não tinham sido limpas.
 * O cache de 30s agravava: mesmo remontando a lateral, ela relia a resposta
 * guardada. Limpar o cache sem avisar também não basta, porque nada chamava
 * a busca de novo.
 */
export const EVENTO_CONTADORES = 'viu:contadores-desatualizados'
export function avisarContadoresDesatualizados() {
  limparCacheSidebar()
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_CONTADORES))
}

export function consultarSidebar<T>(usuario: string, recurso: string, buscar: () => Promise<T>): Promise<T> {
  const key = `${usuario}:${recurso}`
  const existing = cache.get(key)
  if (existing && existing.expires > Date.now()) return existing.promise as Promise<T>
  if (cache.size > 100) cache.clear()
  const entry = { expires: Date.now() + 30000, promise: Promise.resolve().then(buscar) as Promise<unknown> }
  cache.set(key, entry)
  entry.promise.catch(() => { if (cache.get(key) === entry) cache.delete(key) })
  return entry.promise as Promise<T>
}
