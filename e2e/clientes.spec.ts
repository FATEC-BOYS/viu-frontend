import { test, expect } from '@playwright/test'
const api = 'http://127.0.0.1:3101'
test('cadastro de cliente cabe no celular e fecha sem reabrir pela URL', async ({ page, context }) => {
  await context.request.post(`${api}/auth/login`, { data: { email: 'designer@teste.local', senha: 'teste' } })
  let salvo = false
  await page.route(`${api}/clientes`, async route => {
    if (route.request().method() === 'POST') { salvo = true; return route.fulfill({ json: { data: { id: 'cliente-1' } } }) }
    return route.fulfill({ json: { data: salvo ? [{ id: 'cliente-1', nome: 'Café Aurora', email: 'contato@aurora.com', vinculado: true, projetos: [] }] : [] } })
  })
  await page.goto('/clientes?novo=1')
  const modal = page.getByRole('dialog')
  await expect(modal).toHaveCount(1)
  await expect(page).toHaveURL(/\/clientes$/)
  await modal.getByLabel('Nome do cliente', { exact: true }).fill('Café Aurora')
  await modal.getByLabel('E-mail', { exact: true }).fill('contato@aurora.com')
  const box = await modal.boundingBox()
  expect(box!.x).toBeGreaterThanOrEqual(0)
  expect(box!.x + box!.width).toBeLessThanOrEqual(390)
  expect(box!.y).toBeGreaterThanOrEqual(0)
  expect(box!.y + box!.height).toBeLessThanOrEqual(844)
  await expect(modal.getByRole('button', { name: 'Salvar cliente' })).toBeInViewport()
  await page.screenshot({ path: '/tmp/viu-cliente-mobile.png' })
  await modal.getByRole('button', { name: 'Salvar cliente' }).click()
  await expect(modal).toHaveCount(0)
  await expect(page.getByText('Café Aurora', { exact: true })).toBeVisible()
  await expect(page.getByText('Nenhum cliente ainda')).toHaveCount(0)
  await page.reload()
  await expect(modal).toHaveCount(0)
})

test('romper vínculo pede confirmação, e dá para restaurar', async ({ page, context }) => {
  await context.addCookies([{ name: 'viu_cookie_consent', value: 'accepted', url: 'http://127.0.0.1:3100' }])
  await context.request.post(`${api}/auth/login`, { data: { email: 'designer@teste.local', senha: 'teste' } })
  await page.route(`${api}/clientes`, route => route.fulfill({ json: { data: [
    { id: 'cliente-1', nome: 'Café Aurora', email: 'contato@aurora.com', vinculado: true, criadoEm: '2026-10-15T12:00:00Z', projetos: [] },
  ] } }))
  const chamadas: string[] = []
  await page.route(`${api}/vinculos/**`, route => {
    if (route.request().method() === 'PUT') chamadas.push(new URL(route.request().url()).pathname)
    return route.fulfill({ json: { data: {}, success: true } })
  })
  await page.goto('/clientes')
  await expect(page.getByRole('button', { name: /^(Editar|Remover) / })).toHaveCount(0)
  const romper = page.getByRole('button', { name: 'Romper vínculo com Café Aurora' })
  await romper.click()
  await page.getByRole('button', { name: 'Cancelar' }).click()
  expect(chamadas).toEqual([])

  await romper.click()
  await page.screenshot({ path: '/tmp/viu-romper.png' })
  await page.getByRole('alertdialog').getByRole('button', { name: 'Romper vínculo' }).click()
  await expect(page.getByText('Vínculo rompido', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Restaurar vínculo com Café Aurora' }).click()
  await expect(romper).toBeVisible()
  expect(chamadas).toEqual(['/vinculos/cliente-1/romper', '/vinculos/cliente-1/restaurar'])
})
