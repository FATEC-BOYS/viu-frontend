import { api } from './api'

export type StatusChamado = 'ABERTO' | 'EM_ATENDIMENTO' | 'RESOLVIDO'

export type ChamadoResumo = {
  id: string
  assunto: string
  status: StatusChamado
  criadoEm: string
  atualizadoEm: string
}

type QuemPediu = { id: string; nome: string; email: string; tipo: 'DESIGNER' | 'CLIENTE' | 'ADMIN' }

export type ChamadoDoSuporte = ChamadoResumo & { tela: string | null; usuario: QuemPediu }

export type MensagemDoChamado = {
  id: string
  texto: string
  doSuporte: boolean
  autorNome: string
  criadoEm: string
}

export type Chamado = ChamadoResumo & {
  resolvidoEm: string | null
  mensagens: MensagemDoChamado[]
  /** Só o suporte recebe de onde o pedido saiu e quem pediu. */
  tela?: string | null
  usuario?: QuemPediu
}

type Pagina = { page: number; limit: number; total: number; pages: number }

/** Os mesmos limites da API. Ela é a autoridade; aqui evitam uma ida à toa. */
export const LIMITE_ASSUNTO = 120
export const LIMITE_MENSAGEM = 4000

export const TOM_DO_STATUS: Record<StatusChamado, 'pink' | 'lilac' | 'mint'> = {
  ABERTO: 'pink',
  EM_ATENDIMENTO: 'lilac',
  RESOLVIDO: 'mint',
}

export const ROTULO_DO_STATUS: Record<StatusChamado, string> = {
  ABERTO: 'Aberto',
  EM_ATENDIMENTO: 'Em atendimento',
  RESOLVIDO: 'Resolvido',
}

const FORMATO = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
})

export function quandoFoi(iso: string): string {
  return FORMATO.format(new Date(iso))
}

export const suporteApi = {
  abrir: (dados: { assunto: string; mensagem: string; tela?: string }) =>
    api.post<{ data: ChamadoResumo }>('/chamados', dados).then((r) => r.data),

  listarMeus: (page = 1) =>
    api.get<{ data: ChamadoResumo[]; pagination: Pagina }>(`/chamados?page=${page}`),

  obter: (id: string) =>
    api.get<{ data: Chamado }>(`/chamados/${encodeURIComponent(id)}`).then((r) => r.data),

  responder: (id: string, mensagem: string) =>
    api.post<{ data: Chamado }>(`/chamados/${encodeURIComponent(id)}/mensagens`, { mensagem }).then((r) => r.data),

  listarParaSuporte: ({ status, page = 1 }: { status?: StatusChamado; page?: number }) =>
    api.get<{ data: ChamadoDoSuporte[]; porStatus: Record<StatusChamado, number>; pagination: Pagina }>(
      `/admin/chamados?page=${page}${status ? `&status=${status}` : ''}`,
    ),

  mudarStatus: (id: string, status: StatusChamado) =>
    api.patch<{ data: Chamado }>(`/admin/chamados/${encodeURIComponent(id)}/status`, { status }).then((r) => r.data),
}
