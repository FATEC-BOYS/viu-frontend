import { expect, test, type Page } from '@playwright/test'

const API = 'http://127.0.0.1:3101'
async function entrar(page: Page, email: string) {
  await page.context().clearCookies(); await page.context().addCookies([{ name: 'viu_cookie_consent', value: 'accepted', url: 'http://127.0.0.1:3100' }]);
  await page.goto('/login')
  await page.evaluate(() => localStorage.clear())
  await page.goto('/login')
  await page.locator('input[type="email"]').fill(email)
  await page.locator('input[type="password"]').fill('123456')
  await page.locator('button[type="submit"]').click()
  await page.waitForURL(/dashboard|projetos|admin/)
}

test.beforeEach(async ({ request }) => { await request.post(`${API}/__reset`) })

test('pedido de ajuda vai e volta: cliente pede, admin responde e resolve', async ({ page }) => {
  await entrar(page, 'cliente@teste.local')
  await page.getByRole('button', { name: 'Ajuda', exact: true }).click()
  // A janela inteira cabe na tela: a costura já tirou diálogo do centro.
  await expect(page.getByRole('button', { name: 'Enviar pedido' })).toBeInViewport({ ratio: 1 })
  await page.getByLabel('Assunto').fill('Não encontro a arte para aprovar')
  await page.getByLabel('O que aconteceu?').fill('Abri o painel e não achei onde aprovar.')
  await page.getByRole('button', { name: 'Enviar pedido' }).click()
  await page.getByRole('button', { name: 'Ver chamado' }).click()
  await expect(page.getByText('Abri o painel e não achei onde aprovar.')).toBeVisible()
  await expect(page.getByRole('button', { name: /resolvido/ })).toHaveCount(0)
  const url = page.url()

  await entrar(page, 'admin@teste.local')
  await page.goto('/admin/suporte')
  await page.getByRole('link', { name: /Não encontro a arte/ }).click()
  await expect(page.getByText('cliente@teste.local')).toBeVisible()
  await page.getByLabel('Sua resposta').fill('Abra o link que o designer enviou.')
  await page.getByRole('button', { name: 'Enviar', exact: true }).click()
  await expect(page.getByText('Em atendimento')).toBeVisible()
  await page.getByRole('button', { name: 'Marcar como resolvido' }).click()
  await expect(page.getByRole('button', { name: 'Reabrir' })).toBeVisible()

  await entrar(page, 'cliente@teste.local')
  await page.goto(url)
  await expect(page.getByText('Abra o link que o designer enviou.')).toBeVisible()
  await expect(page.getByText('Enviar uma mensagem reabre este chamado.')).toBeVisible()
})

test('chat ligado: responde, leva à tela e o que não sabe vira chamado', async ({ page, request }) => {
  await request.post(`${API}/__chat`)
  await entrar(page, 'designer@teste.local')
  await page.getByRole('button', { name: 'Ajuda', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Enviar pergunta' })).toBeInViewport({ ratio: 1 })
  await page.getByLabel('Sua pergunta').fill('meu cliente não consegue comentar')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status', { name: 'Procurando a resposta' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Abrir Links' })).toBeVisible()

  await page.getByLabel('Sua pergunta').fill('dá pra integrar com o figma?')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Abrir chamado' }).click()
  await expect(page.getByLabel('Assunto')).toHaveValue('dá pra integrar com o figma?')
  await page.getByRole('button', { name: 'Enviar pedido' }).click()
  await page.getByRole('button', { name: 'Ver chamado' }).click()
  await expect(page.getByRole('list', { name: 'Conversa' })).toContainText('meu cliente não consegue comentar')
})
