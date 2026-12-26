import { api } from './api'

export const conviteDesignerApi = {
  criar: () =>
    api.post<{ data: { token: string; expiraEm: string } }>('/convites-designer', {}).then((r) => r.data.token),
  ler: (token: string) =>
    api
      .get<{ data: { cliente: string } }>(`/convites-designer/${encodeURIComponent(token)}`, { redirecionarNo401: false })
      .then((r) => r.data.cliente),
  aceitar: (token: string) =>
    api
      .post<{ data: { cliente: string } }>(`/convites-designer/${encodeURIComponent(token)}/aceitar`, {})
      .then((r) => r.data.cliente),
}

export const linkDoConvite = (token: string, origem: string) => `${origem}/vem/${encodeURIComponent(token)}`

/** Sem número: quem escolhe a conversa é a pessoa, no WhatsApp dela. */
export function whatsappDoConvite(link: string): string {
  const texto = `Oi! Vamos usar o VIU para eu comentar e aprovar suas artes? É só entrar por aqui: ${link}`
  return `https://wa.me/?text=${encodeURIComponent(texto)}`
}
