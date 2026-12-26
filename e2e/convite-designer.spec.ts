import { expect, test, type Page } from '@playwright/test'

const API = 'http://127.0.0.1:3101'

async function limpar(page: Page) {
  await page.context().clearCookies()
  await page.context().addCookies([{ name: 'viu_cookie_consent', value: 'accepted', url: 'http://127.0.0.1:3100' }])
}
async function preencherLogin(page: Page, email: string) {
  await page.locator('input[type="email"]').fill(email)
  await page.locator('input[type="password"]').fill('123456')
  await page.locator('button[type="submit"]').click()
}

test('cliente chama, designer entra pelo link e aceita uma vez só', async ({ page, request }) => {
  await request.post(`${API}/__reset`)
  await limpar(page)
  await page.goto('/login')
  await preencherLogin(page, 'cliente@teste.local')
  await page.getByRole('button', { name: 'Chamar designer' }).click()
  const link = await page.getByLabel('Link do convite').inputValue()
  expect(link).toMatch(/\/vem\/tok-1$/)
  await expect(page.getByText('Quem aceitar recebe seu nome e contato.')).toBeVisible()
  const zap = new URL((await page.getByRole('link', { name: 'Enviar pelo WhatsApp' }).getAttribute('href'))!)
  expect(zap.host).toBe('wa.me')
  expect(zap.searchParams.get('text')).toContain(link)
  await page.waitForTimeout(400)
  await page.screenshot({ path: '/tmp/convite-1.png' })

  await limpar(page)
  await page.evaluate(() => localStorage.clear())
  // A API simulada assume o designer quando não há cookie; aqui ainda é visitante.
  await page.route(`${API}/auth/me`, (rota) => rota.fulfill({ status: 401, json: { success: false } }))
  await page.goto('/vem/tok-1')
  await expect(page.getByRole('heading', { name: 'Cliente te chamou pro VIU' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Criar minha conta de designer' })).toHaveAttribute('href', '/cadastro?next=%2Fvem%2Ftok-1')
  await page.screenshot({ path: '/tmp/convite-2.png' })
  await page.getByRole('link', { name: 'Já tenho conta' }).click()
  await page.unroute(`${API}/auth/me`)
  await preencherLogin(page, 'designer@teste.local')
  await page.getByRole('button', { name: 'Aceitar convite' }).click()
  await page.waitForURL(/dashboard/)

  await page.goto('/vem/tok-1')
  await expect(page.getByRole('heading', { name: 'Este convite não vale mais' })).toBeVisible()
})
