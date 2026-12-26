import { z } from 'zod'
import { api } from '@/lib/api'

const statusSchema = z.object({
  success: z.literal(true),
  data: z.object({
    disponivel: z.boolean(),
    conectado: z.boolean(),
    modoTeste: z.boolean().optional(),
    pixDisponivel: z.boolean().optional(),
    expiraEm: z.string().datetime().nullable().optional(),
  }),
})
const inicioSchema = z.object({ success: z.literal(true), data: z.object({ url: z.string().url() }) })
const base = '/marketplace/mercado-pago'

export type StatusMarketplace = z.infer<typeof statusSchema>['data']

// Não navegue para domínios inesperados, mesmo diante de resposta adulterada.
export function urlAutorizacaoSegura(valor: string): string {
  const url = new URL(valor)
  if (url.origin !== 'https://auth.mercadopago.com.br' ||
    url.pathname !== '/authorization' || url.username || url.password ||
    url.hash || url.searchParams.get('code_challenge_method') !== 'S256' ||
    !url.searchParams.get('state') || !url.searchParams.get('code_challenge')) {
    throw new Error('URL de autorização inválida')
  }
  return url.toString()
}

export async function obterStatusMarketplace(): Promise<StatusMarketplace> {
  const resposta = await api.get<unknown>(base + '/status')
  return statusSchema.parse(resposta).data
}

export async function iniciarConexaoMarketplace(): Promise<string> {
  const resposta = await api.post<unknown>(base + '/conectar')
  return urlAutorizacaoSegura(inicioSchema.parse(resposta).data.url)
}

export async function desvincularMarketplace(): Promise<StatusMarketplace> {
  const resposta = await api.post<unknown>(base + '/desvincular')
  return statusSchema.parse(resposta).data
}
