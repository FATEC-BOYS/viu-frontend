import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const auth = vi.hoisted(() => ({ user: null as Record<string, unknown> | null, loading: false, updateUser: vi.fn() }))
const rota = vi.hoisted(() => ({ atual: '/dashboard' }))
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('next/navigation', () => ({ usePathname: () => rota.atual }))
vi.mock('@/lib/tour', async () => ({
  ...(await vi.importActual<object>('@/lib/tour')),
  tourApi: { dispensar: vi.fn(() => Promise.resolve()) },
}))

import { pedirTour, tourApi } from '@/lib/tour'
import { cenasDoCliente, cenasDoDesigner } from '../cenas'
import { trilhas } from '../linhaDoTempo'
import TourDoViu from '../TourDoViu'

const NOVA = { id: 'u1', nome: 'Júlia Souza', tipo: 'DESIGNER', tourDispensadoEm: null }

beforeEach(() => {
  vi.clearAllMocks()
  auth.user = { ...NOVA }
  auth.loading = false
  rota.atual = '/dashboard'
})

describe('quando o tour aparece', () => {
  it('estreia para conta nova, com o primeiro nome', () => {
    render(<TourDoViu />)
    expect(screen.getByRole('heading', { name: /Oi, Júlia!/ })).toBeInTheDocument()
  })

  it.each([
    ['quem já viu', { tourDispensadoEm: '2026-12-26T00:00:00Z' }],
    ['perfil que não diz nada sobre o tour', { tourDispensadoEm: undefined }],
    ['ADMIN', { tipo: 'ADMIN' }],
    ['admin dentro da conta de alguém', { impersonacao: { adminId: 'a', adminNome: 'A', adminEmail: 'a@a.com' } }],
  ])('não interrompe %s', (_nome, muda) => {
    auth.user = { ...NOVA, ...muda }
    render(<TourDoViu />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('não interrompe quem está em outra tela', () => {
    rota.atual = '/projetos'
    render(<TourDoViu />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('pular vale como visto, na conta', async () => {
    render(<TourDoViu />)
    await userEvent.click(screen.getByRole('button', { name: 'Pular' }))
    expect(tourApi.dispensar).toHaveBeenCalledOnce()
    expect(auth.updateUser).toHaveBeenCalledWith({ tourDispensadoEm: expect.any(String) })
  })

  it('rever pela Ajuda não mexe na conta', async () => {
    auth.user = { ...NOVA, tourDispensadoEm: '2026-12-26T00:00:00Z' }
    rota.atual = '/suporte'
    render(<TourDoViu />)
    act(() => pedirTour())
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(tourApi.dispensar).not.toHaveBeenCalled()
  })
})

/*
 * `element.animate` lança erro com quadros fora de ordem, e o jsdom não tem
 * `animate`: sem isto, um tempo digitado errado só apareceria como tela quebrada
 * para quem acabou de criar a conta.
 */
describe('linha do tempo das cenas', () => {
  const cenas = [...cenasDoDesigner('Ana'), ...cenasDoCliente('Ana')]
  it.each(cenas.map((c, i) => [i + 1, c] as const))('cena %i tem quadros em ordem e dentro do tempo', (_n, cena) => {
    for (const peca of cena.pecas)
      for (const quadros of trilhas(peca.inicio, peca.passos, cena.total)) {
        const tempos = quadros.map((q) => q.offset as number)
        expect(tempos, peca.classe).toEqual([...tempos].sort((a, b) => a - b))
        expect(tempos.at(-1)).toBe(1)
      }
  })
})
