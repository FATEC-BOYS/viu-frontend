import { api } from './api'

export type MensagemDaAjuda = { de: 'pessoa' | 'assistente'; texto: string }

type Destino =
  | 'DASHBOARD' | 'PROJETOS' | 'ARTES' | 'LINKS' | 'FEEDBACKS' | 'PERFIL' | 'CONFIGURACOES' | 'AJUDA'

export type RespostaDaAjuda = {
  resposta: string
  destino: Destino | null
  oferecerChamado: boolean
}

/** Os mesmos limites da API, que é a autoridade. */
export const LIMITE_PERGUNTA = 800
const MAX_MENSAGENS = 12

/** O servidor diz a tela; o caminho é conhecimento desta aplicação. */
export const TELA_DO_DESTINO: Record<Destino, { rotulo: string; href: string }> = {
  DASHBOARD: { rotulo: 'Ir para o Dashboard', href: '/dashboard' },
  PROJETOS: { rotulo: 'Abrir Projetos', href: '/projetos' },
  ARTES: { rotulo: 'Abrir Artes', href: '/artes' },
  LINKS: { rotulo: 'Abrir Links', href: '/links' },
  FEEDBACKS: { rotulo: 'Abrir Feedbacks', href: '/feedbacks' },
  PERFIL: { rotulo: 'Abrir Perfil', href: '/perfil' },
  CONFIGURACOES: { rotulo: 'Abrir Configurações', href: '/configuracoes' },
  AJUDA: { rotulo: 'Ver meus chamados', href: '/suporte' },
}

export const assistenteApi = {
  ativo: () => api.get<{ data: { ativo: boolean } }>('/assistente').then((r) => r.data.ativo),
  perguntar: (conversa: MensagemDaAjuda[]) =>
    api
      .post<{ data: RespostaDaAjuda }>('/assistente/mensagens', {
        mensagens: conversa.slice(-MAX_MENSAGENS).map(({ de, texto }) => ({ de, texto })),
      })
      .then((r) => r.data),
}

/** O rascunho do chamado: a última pergunta como assunto e o que ela perguntou. */
export function chamadoDaConversa(conversa: MensagemDaAjuda[]): { assunto: string; mensagem: string } {
  const perguntas = conversa.filter((m) => m.de === 'pessoa').map((m) => m.texto)
  return { assunto: (perguntas.at(-1) ?? '').slice(0, 120), mensagem: perguntas.join('\n').slice(0, 4000) }
}
