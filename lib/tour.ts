import { api } from './api'

const PEDIR = 'viu:tour'

/** Abre o tour de novo, de qualquer lugar do painel. */
export const pedirTour = () => window.dispatchEvent(new Event(PEDIR))

export function aoPedirTour(abrir: () => void): () => void {
  window.addEventListener(PEDIR, abrir)
  return () => window.removeEventListener(PEDIR, abrir)
}

export const tourApi = {
  /** Terminou ou pulou: não aparece mais sozinho, em aparelho nenhum. */
  dispensar: () => api.post('/usuarios/eu/tour', {}),
}
