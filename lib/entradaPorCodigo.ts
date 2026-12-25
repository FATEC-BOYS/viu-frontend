import { api, type ApiError } from '@/lib/api'

/**
 * A entrada do cliente pelo link da arte: um código no e-mail que o designer
 * cadastrou, sem senha e sem cadastro.
 */

export type CodigoEnviado = {
  /** Mascarado pelo servidor — o link circula, o endereço inteiro não. */
  email: string
  reenviarEmSegundos: number
}

const base = (token: string) => `/links/${encodeURIComponent(token)}/acesso`

export async function pedirCodigo(token: string): Promise<CodigoEnviado> {
  const res = await api.post<{ data: CodigoEnviado }>(
    `${base(token)}/codigo`,
    {},
    { redirecionarNo401: false },
  )
  return res.data
}

/** O motivo da recusa, em código — a frase é copy e muda. */
export function motivoDaRecusa(erro: unknown): string | null {
  const corpo = (erro as ApiError | undefined)?.body as { codigo?: string } | null | undefined
  return corpo?.codigo ?? null
}
