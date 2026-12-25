import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/*
 * As abas Feedbacks/Tarefas/Aprovações existiam só como botão: clicar nelas
 * mostrava branco, porque não havia TabsContent correspondente. Estes testes
 * travam o conteúdo de cada aba, o vazio honesto e o erro com nova tentativa
 * (antes o erro era engolido no lib e virava o mesmo texto do vazio).
 */

const buscarArteDetail = vi.fn()
const listVersoes = vi.fn()

vi.mock('@/lib/artes', () => ({
  buscarArteDetail: (...a: unknown[]) => buscarArteDetail(...a),
  deleteArteById: vi.fn(),
  listVersoes: (...a: unknown[]) => listVersoes(...a),
  fraseDeRodadas: () => '1 de 3 rodadas usadas',
  passouDoCombinado: () => false,
}))

vi.mock('@/lib/storage', () => ({
  getArtePreviewUrls: vi.fn(async () => ({ previewUrl: null })),
  getArteDownloadUrl: vi.fn(async () => null),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}))

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

vi.mock('@/components/layout/AdminOnly', () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

vi.mock('../NovaVersaoDialog', () => ({ default: () => null }))

import { ArteQuickLookSheet } from '../ArteQuickLookSheet'

const DETALHE = {
  id: 'arte-1',
  nome: 'Cartão de visita',
  descricao: 'Frente e verso',
  arquivo: 'artes/cartao.png',
  tipo: 'image/png',
  tamanho: 1024,
  versao: 2,
  status: 'EM_ANALISE',
  projeto_id: 'p1',
  autor_id: 'u1',
  criado_em: '2026-12-20T12:00:00.000Z',
  atualizado_em: '2026-12-20T12:00:00.000Z',
  projeto: { id: 'p1', nome: 'Identidade da loja', cliente: { id: 'c1', nome: 'Maria Cliente' } },
  autor: { id: 'u1', nome: 'Alessandra' },
  licenca: null,
  rodadas: null,
  feedbacks: [
    {
      id: 'fb1',
      conteudo: 'Aumenta o logo, por favor',
      tipo: 'TEXTO',
      versaoNumero: 1,
      publico: true,
      resolvidoEm: '2026-12-21T12:00:00.000Z',
      autor: { nome: 'Maria Cliente' },
      criadoEm: '2026-12-20T12:00:00.000Z',
      parentId: null,
    },
    {
      id: 'fb2',
      conteudo: 'E o fundo mais claro?',
      tipo: 'TEXTO',
      versaoNumero: 2,
      publico: true,
      resolvidoEm: null,
      autor: { nome: 'Maria Cliente' },
      criadoEm: '2026-12-22T12:00:00.000Z',
      parentId: null,
    },
  ],
  tarefas: [
    {
      id: 't1',
      titulo: 'Ajustar o logo do cartão',
      descricao: 'Pedido da Maria na v1',
      status: 'EM_ANDAMENTO',
      prioridade: 'ALTA',
      prazo: '2026-12-28',
      responsavel: { nome: 'Alessandra' },
    },
  ],
  aprovacoes: [
    {
      id: 'ap1',
      status: 'PENDENTE',
      comentario: null,
      versaoNumero: 2,
      decididoEm: null,
      aprovador: { nome: 'Maria Cliente' },
      criadoEm: '2026-12-22T12:00:00.000Z',
    },
    {
      id: 'ap2',
      status: 'APROVADO',
      comentario: 'Ficou lindo!',
      versaoNumero: 1,
      decididoEm: '2026-12-21T12:00:00.000Z',
      aprovador: { nome: 'Maria Cliente' },
      criadoEm: '2026-12-20T12:00:00.000Z',
    },
  ],
}

function abrir(defaultTab?: 'resumo' | 'feedbacks' | 'tarefas' | 'aprovacoes' | 'versoes') {
  return render(
    <ArteQuickLookSheet open onOpenChange={vi.fn()} arteId="arte-1" defaultTab={defaultTab} />,
  )
}

beforeEach(() => {
  buscarArteDetail.mockReset()
  listVersoes.mockReset()
  listVersoes.mockResolvedValue([])
})

describe('ArteQuickLookSheet — abas do drawer', () => {
  it('feedbacks: mostra autor, versão, resolvido e em aberto, com contador na aba', async () => {
    buscarArteDetail.mockResolvedValue(DETALHE)
    const user = userEvent.setup()
    abrir()
    expect(await screen.findByText('Cartão de visita')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: /feedbacks/i }))
    expect(await screen.findByText('Aumenta o logo, por favor')).toBeInTheDocument()
    expect(screen.getByText('E o fundo mais claro?')).toBeInTheDocument()
    expect(screen.getByText('Resolvido')).toBeInTheDocument()
    expect(screen.getByText('Em aberto')).toBeInTheDocument()
    expect(screen.getByText('v1')).toBeInTheDocument()
    expect(screen.getAllByText('Maria Cliente').length).toBeGreaterThan(0)
  })

  it('tarefas: mostra título, status, prioridade, prazo e responsável', async () => {
    buscarArteDetail.mockResolvedValue(DETALHE)
    abrir('tarefas')
    expect(await screen.findByText('Ajustar o logo do cartão')).toBeInTheDocument()
    expect(screen.getByText('Em andamento')).toBeInTheDocument()
    expect(screen.getByText('Alta')).toBeInTheDocument()
    expect(screen.getByText(/Prazo: 28\/12\/2026/)).toBeInTheDocument()
    expect(screen.getByText('Alessandra')).toBeInTheDocument()
  })

  it('aprovações: pendente, aprovado e comentário de quem decidiu', async () => {
    buscarArteDetail.mockResolvedValue(DETALHE)
    abrir('aprovacoes')
    expect(await screen.findByText('Pendente')).toBeInTheDocument()
    expect(screen.getByText(/Aprovado/)).toBeInTheDocument()
    expect(screen.getByText('Ficou lindo!')).toBeInTheDocument()
    expect(screen.getByText(/Aguardando Maria Cliente/)).toBeInTheDocument()
  })

  it('vazio honesto em cada aba, sem fingir erro', async () => {
    buscarArteDetail.mockResolvedValue({
      ...DETALHE, feedbacks: [], tarefas: [], aprovacoes: [],
    })
    const user = userEvent.setup()
    abrir('feedbacks')
    expect(await screen.findByText('Nenhum feedback ainda')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: /tarefas/i }))
    expect(await screen.findByText('Nenhuma tarefa neste projeto')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: /aprovações/i }))
    expect(await screen.findByText('Nenhuma aprovação pedida ainda')).toBeInTheDocument()
  })

  it('erro de consulta mostra tentar novamente e a nova tentativa carrega', async () => {
    buscarArteDetail
      .mockRejectedValueOnce(new Error('rede'))
      .mockResolvedValueOnce(DETALHE)
    const user = userEvent.setup()
    abrir()
    expect(
      await screen.findByText('Não foi possível carregar os detalhes desta arte.'),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /tentar novamente/i }))
    expect(await screen.findByText('Cartão de visita')).toBeInTheDocument()
    expect(buscarArteDetail).toHaveBeenCalledTimes(2)
  })

  it('versões: cita os feedbacks que a versão atendeu', async () => {
    buscarArteDetail.mockResolvedValue(DETALHE)
    listVersoes.mockResolvedValue([
      {
        versao: 2,
        descricao: 'Logo maior',
        criado_em: '2026-12-21T12:00:00.000Z',
        feedbacksAtendidos: [
          { id: 'fb1', conteudo: 'Aumenta o logo, por favor', autorNome: 'Maria Cliente', versaoNumero: 1 },
        ],
        arquivos: [
          { id: 'v2', kind: 'FONTE', arquivo: 'cartao-v2.png', mime: 'image/png', tamanho: 2048 },
        ],
      },
    ])
    abrir('versoes')
    expect(await screen.findByText('Atendeu:')).toBeInTheDocument()
    expect(screen.getByText(/Aumenta o logo, por favor/)).toBeInTheDocument()
    expect(screen.getByText(/Maria Cliente, na v1/)).toBeInTheDocument()
  })
})
