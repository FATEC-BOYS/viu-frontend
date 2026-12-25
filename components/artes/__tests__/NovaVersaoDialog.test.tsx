import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('@/lib/artes', () => ({
  createNovaVersao: vi.fn(),
}))

vi.mock('@/lib/uploadLimits', () => ({
  validarTamanho: vi.fn(async () => null),
}))

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}))

import { createNovaVersao, type ArteDetail } from '@/lib/artes'
import NovaVersaoDialog from '../NovaVersaoDialog'

const FEEDBACK_ABERTO = {
  id: 'fb-aberto',
  conteudo: 'Aumenta o logo e deixa o fundo mais claro, por favor',
  tipo: 'TEXTO',
  versaoNumero: 1,
  autor: { nome: 'Maria Cliente' },
  criadoEm: '2026-12-20T12:00:00.000Z',
  resolvidoEm: null,
  parentId: null,
  publico: true,
}

const FEEDBACK_RESOLVIDO = {
  id: 'fb-resolvido',
  conteudo: 'Troca a cor do botão para verde',
  tipo: 'TEXTO',
  versaoNumero: 2,
  autor: { nome: 'João Cliente' },
  criadoEm: '2026-12-22T12:00:00.000Z',
  resolvidoEm: '2026-12-23T12:00:00.000Z',
  parentId: null,
  publico: true,
}

function arteCom(feedbacks: unknown): ArteDetail {
  return {
    id: 'arte1',
    nome: 'Peça Final',
    arquivo: '',
    tipo: 'image/png',
    tamanho: 1024,
    // 3, e não 2: o "Arquivo atual: v3" não pode se confundir com a
    // pílula "v2" do feedback resolvido nas buscas por texto.
    versao: 3,
    status: 'EM_ANALISE',
    projeto_id: 'proj1',
    autor_id: 'autor1',
    criado_em: '2026-12-01T12:00:00.000Z',
    atualizado_em: '2026-12-01T12:00:00.000Z',
    feedbacks,
  } as ArteDetail
}

function renderizar(feedbacks: unknown) {
  const onOpenChange = vi.fn()
  const onCreated = vi.fn()
  render(
    <NovaVersaoDialog
      open
      onOpenChange={onOpenChange}
      arte={arteCom(feedbacks)}
      onCreated={onCreated}
    />,
  )
  return { onOpenChange, onCreated }
}

async function escolherArquivo(user: ReturnType<typeof userEvent.setup>) {
  const arquivo = new File(['conteudo'], 'peca-v3.png', { type: 'image/png' })
  await user.upload(screen.getByLabelText('Arquivo'), arquivo)
  return arquivo
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(createNovaVersao).mockResolvedValue({ versao: 3, path: 'k' })
})

describe('NovaVersaoDialog — feedbacks que a versão atende', () => {
  it('lista os feedbacks da arte com autor, versão, data e resolvido marcado', () => {
    renderizar([FEEDBACK_RESOLVIDO, FEEDBACK_ABERTO])

    expect(
      screen.getByText('Quais feedbacks essa versão atende? (opcional)'),
    ).toBeInTheDocument()
    // O resumo do que mudou continua no formulário, logo abaixo da seleção.
    expect(screen.getByLabelText('O que mudou nesta versão?')).toBeInTheDocument()

    expect(screen.getByText(FEEDBACK_ABERTO.conteudo)).toBeInTheDocument()
    expect(screen.getByText('Maria Cliente')).toBeInTheDocument()
    expect(screen.getByText('v1')).toBeInTheDocument()

    expect(screen.getByText(FEEDBACK_RESOLVIDO.conteudo)).toBeInTheDocument()
    expect(screen.getByText('João Cliente')).toBeInTheDocument()
    expect(screen.getByText('v2')).toBeInTheDocument()
    expect(screen.getByText('Resolvido')).toBeInTheDocument()

    const checkboxes = screen.getAllByRole('checkbox')
    expect(checkboxes).toHaveLength(2)
    for (const checkbox of checkboxes) {
      expect(checkbox).not.toBeChecked()
    }
    // Aberto antes do resolvido, mesmo o resolvido sendo mais recente:
    // é o aberto que a versão nova normalmente atende.
    expect(checkboxes[0]).toHaveAccessibleName(/Maria Cliente/)
    expect(checkboxes[1]).toHaveAccessibleName(/João Cliente/)
  })

  it('manda os feedbacks selecionados para createNovaVersao', async () => {
    const user = userEvent.setup()
    const { onOpenChange, onCreated } = renderizar([FEEDBACK_ABERTO, FEEDBACK_RESOLVIDO])

    const arquivo = await escolherArquivo(user)
    await user.type(
      screen.getByLabelText('O que mudou nesta versão?'),
      'Logo maior e botão verde.',
    )
    // Marca na ordem inversa da lista: quem manda é a ordem da lista.
    await user.click(screen.getByRole('checkbox', { name: /João Cliente/ }))
    await user.click(screen.getByRole('checkbox', { name: /Maria Cliente/ }))
    expect(screen.getByText(/2 feedbacks selecionados/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Criar nova versão/ }))

    await waitFor(() => expect(createNovaVersao).toHaveBeenCalledTimes(1))
    expect(createNovaVersao).toHaveBeenCalledWith(
      expect.objectContaining({
        arteId: 'arte1',
        file: arquivo,
        descricao: 'Logo maior e botão verde.',
        feedbackIds: ['fb-aberto', 'fb-resolvido'],
      }),
    )
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(onCreated).toHaveBeenCalledTimes(1)
    // Sucesso limpa a seleção: reabrir o diálogo não ressuscita marcação velha.
    for (const checkbox of screen.getAllByRole('checkbox')) {
      expect(checkbox).not.toBeChecked()
    }
  })

  it('envia sem nenhum feedback selecionado — a seleção é opcional', async () => {
    const user = userEvent.setup()
    renderizar([FEEDBACK_ABERTO])

    await escolherArquivo(user)
    await user.click(screen.getByRole('button', { name: /Criar nova versão/ }))

    await waitFor(() => expect(createNovaVersao).toHaveBeenCalledTimes(1))
    expect(createNovaVersao).toHaveBeenCalledWith(
      expect.objectContaining({ arteId: 'arte1', feedbackIds: undefined }),
    )
  })

  it('cancelar limpa a seleção', async () => {
    const user = userEvent.setup()
    const { onOpenChange } = renderizar([FEEDBACK_ABERTO])

    const checkbox = screen.getByRole('checkbox', { name: /Maria Cliente/ })
    await user.click(checkbox)
    expect(checkbox).toBeChecked()

    await user.click(screen.getByRole('button', { name: 'Cancelar' }))

    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(checkbox).not.toBeChecked()
    expect(createNovaVersao).not.toHaveBeenCalled()
  })

  it('sem feedbacks, avisa honestamente em vez de mostrar lista vazia', async () => {
    const user = userEvent.setup()
    renderizar([])

    expect(
      screen.getByText('Quais feedbacks essa versão atende? (opcional)'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Nenhum feedback registrado nesta arte ainda.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()

    // E o upload continua possível: feedback nenhum não trava a versão.
    await escolherArquivo(user)
    await user.click(screen.getByRole('button', { name: /Criar nova versão/ }))

    await waitFor(() => expect(createNovaVersao).toHaveBeenCalledTimes(1))
    expect(createNovaVersao).toHaveBeenCalledWith(
      expect.objectContaining({ feedbackIds: undefined }),
    )
  })

  it('arte sem o campo feedbacks cai no mesmo estado vazio', () => {
    renderizar(undefined)

    expect(
      screen.getByText('Nenhum feedback registrado nesta arte ainda.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })
})
