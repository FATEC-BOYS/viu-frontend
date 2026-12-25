import { test, expect } from '@playwright/test'

const API = 'http://127.0.0.1:3101'
const ORIGEM = 'http://127.0.0.1:3100'

test('cliente abre o link no celular, entra com o código e aprova sem sair da arte', async ({ page, context, request }) => {
  await request.post(`${API}/__reset`)
  const arte = (await (await request.post(`${API}/artes/upload`, { data: {} })).json()).data
  await request.post(`${API}/artes/${arte.id}/solicitar-aprovacao`, { data: {} })
  await request.post(`${API}/links`, { data: { arteId: arte.id } })

  // A API simulada responde "designer" a quem não tem cookie; aqui o visitante é anônimo.
  await page.route('**/auth/me', async (rota) => {
    const temSessao = (await context.cookies(API)).some((c) => c.name === 'e2e_tipo')
    if (temSessao) return rota.continue()
    return rota.fulfill({
      status: 401,
      headers: { 'Access-Control-Allow-Origin': ORIGEM, 'Access-Control-Allow-Credentials': 'true' },
      json: { message: 'Faça login para continuar.', success: false },
    })
  })
  await page.route('**/auth/refresh', (rota) => rota.fulfill({
    status: 401,
    headers: { 'Access-Control-Allow-Origin': ORIGEM, 'Access-Control-Allow-Credentials': 'true' },
    json: { success: false },
  }))

  await page.goto('/l/link-piloto')
  const endereco = page.url()
  await page.getByRole('button', { name: 'Entrar para comentar' }).click()

  const janela = page.getByRole('dialog')
  await janela.getByRole('button', { name: 'Receber meu código' }).click()
  await expect(janela.getByText('c•••@teste.local')).toBeVisible()

  await janela.getByLabel('Código de 6 números').fill('111 111')
  await janela.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(janela.getByRole('alert')).toContainText('Código incorreto')

  await janela.getByLabel('Código de 6 números').fill('246 810')
  await janela.getByRole('button', { name: 'Entrar', exact: true }).click()

  await expect(janela).toBeHidden()
  await expect(page.getByRole('button', { name: /aprov|amei/i }).first()).toBeVisible()
  expect(page.url()).toBe(endereco)
})
