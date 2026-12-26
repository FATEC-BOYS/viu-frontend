import { expect, test, type Page } from '@playwright/test'

const API = 'http://127.0.0.1:3101'

async function entrar(page: Page, email: string) {
  await page.context().clearCookies()
  await page.context().addCookies([{ name: 'viu_cookie_consent', value: 'accepted', url: 'http://127.0.0.1:3100' }])
  await page.goto('/login')
  await page.locator('input[type="email"]').fill(email)
  await page.locator('input[type="password"]').fill('123456')
  await page.locator('button[type="submit"]').click()
  await page.waitForURL(/dashboard/)
}

test.beforeEach(async ({ request }) => { await request.post(`${API}/__reset`) })

test('designer novo vê o tour logo ao entrar, termina na primeira entrega e não o vê de novo', async ({ page, request }) => {
  await request.post(`${API}/__conta-nova`)
  await entrar(page, 'designer@teste.local')
  const tour = page.getByRole('dialog', { name: /Oi, Designer!/ })
  await expect(tour).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pular' })).toBeInViewport({ ratio: 1 })

  await page.getByRole('button', { name: 'Bora!' }).click()
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect(page.getByRole('heading', { name: 'Agora peça a aprovação' })).toBeVisible()
  await page.getByRole('button', { name: 'Criar minha primeira entrega' }).click()
  await expect(page.locator('#primeira-entrega-projeto')).toBeFocused()

  await page.reload()
  await expect(page.locator('#primeira-entrega-projeto')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('cliente tem o próprio tour, e quem pula pode rever pela Ajuda', async ({ page, request }) => {
  await request.post(`${API}/__conta-nova`)
  await entrar(page, 'cliente@teste.local')
  await expect(page.getByText('Toque em cima da arte')).toBeVisible()
  await page.getByRole('button', { name: 'Pular' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await page.goto('/suporte')
  await page.getByRole('button', { name: 'Ver o tour' }).click()
  await page.getByRole('button', { name: 'Bora!' }).click()
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByRole('button', { name: 'Entendi!' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
