import { listarAprovacoes } from '@/lib/aprovacoesDaArte'
import { statusDaVersao } from '@/lib/revisao'
// lib/projects.ts — usa a API REST do backend
import { api, getAll, MAX_PAGE_SIZE } from '@/lib/api'
import { listVersoes } from '@/lib/artes'
import { TRANSICOES_DO_PROJETO } from '@/lib/transicoesDoProjeto'

// Os cinco status do backend (PROJETO_TRANSITIONS em src/utils/stateMachine.ts).
// RASCUNHO e CANCELADO faltavam aqui: um projeto criado com convite nasce em
// RASCUNHO e só sai de lá quando a outra parte aceita.
export type ProjetoStatus =
  | 'RASCUNHO'
  | 'EM_ANDAMENTO'
  | 'PAUSADO'
  | 'CONCLUIDO'
  | 'CANCELADO'

export interface Projeto {
  id: string
  nome: string
  descricao: string | null
  status: ProjetoStatus
  orcamento: number | null
  prazo: string | null
  designer: { id: string; nome: string }
  cliente: { id: string; nome: string }
  // GET /projetos já devolvia `equipe`; o front simplesmente ignorava.
  equipe: { id: string; nome: string; slug: string } | null
  /**
   * Quanto do projeto já foi aprovado.
   *
   * Estava faltando no tipo, e o cartão lia com `(p as any)?.metricas` — o
   * cast desligou a checagem que teria denunciado que o backend nunca mandava
   * este objeto. A barra de progresso nasceu vazia em todo projeto e ficou
   * assim, porque nada em lugar nenhum reclamava. Agora é opcional e tipado:
   * uma resposta antiga sem o campo continua compilando, e uma leitura de
   * caminho errado não.
   */
  metricas?: { totalArtes: number; aprovadas: number } | null
  criado_em: string
  atualizado_em: string
}

export interface ProjetoInput {
  nome: string
  descricao?: string | null
  status: ProjetoStatus
  orcamento: number
  prazo: string | null
  cliente_id: string
  /** Agrupamento visual do projeto. Opcional — projeto sem equipe é o padrão. */
  equipe_id?: string | null
}

// Os ids são CUIDs gerados no banco ('c' + 24 hex), não UUIDs. O regex de UUID
// que estava aqui reprovava todo id real, então createProjeto sempre falhava
// com "Selecione o cliente". Mesmo formato validado pelo backend em
// validateCuidParam.
const isCuid = (v?: string | null) => !!v && /^c[a-z0-9]{24}$/i.test(v)

const isValidISO = (v: string) => !Number.isNaN(Date.parse(v))

export function formatBRLFromCents(cents: number | null): string {
  if (cents == null) return ''
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
    cents / 100
  )
}

export function parseBRLToCents(input: string): number | null {
  const onlyDigits = input.replace(/[^\d]/g, '')
  if (!onlyDigits) return null
  const cents = parseInt(onlyDigits, 10)
  if (Number.isNaN(cents)) return null
  return cents
}

function getCurrentUserId(): string | null {
  if (typeof window === 'undefined') return null
  try {
    return JSON.parse(localStorage.getItem('viu_user') || '').id
  } catch {
    return null
  }
}

function mapProjeto(p: any): Projeto {
  return {
    id: p.id,
    nome: p.nome,
    descricao: p.descricao ?? null,
    status: p.status as ProjetoStatus,
    orcamento: p.orcamento ?? null,
    prazo: p.prazo ?? null,
    designer: { id: p.designer?.id ?? '', nome: p.designer?.nome ?? '' },
    cliente: { id: p.cliente?.id ?? '', nome: p.cliente?.nome ?? '' },
    equipe: p.equipe
      ? { id: p.equipe.id, nome: p.equipe.nome, slug: p.equipe.slug ?? '' }
      : null,
    /*
     * Este mapeador monta o objeto campo a campo, e por isso ele é uma porta:
     * o que não está listado aqui não entra, por mais que o servidor mande.
     *
     * `metricas` não estava — e essa é a raiz do `as any` que havia no cartão.
     * O tipo `Projeto` não tinha o campo, então quem foi desenhar a barra de
     * progresso não conseguiu lê-lo tipado e contornou com um cast. O cast
     * desligou a checagem, ninguém mais reclamou, e a barra ficou vazia em
     * todo projeto desde então. Três elos: o mapeador descarta, o tipo não
     * declara, o cast silencia.
     */
    metricas: p.metricas
      ? {
          totalArtes: Number(p.metricas.totalArtes ?? 0),
          aprovadas: Number(p.metricas.aprovadas ?? 0),
        }
      : null,
    criado_em: p.criadoEm ?? p.criado_em ?? '',
    atualizado_em: p.atualizadoEm ?? p.atualizado_em ?? '',
  }
}

function validateProjetoInput(payload: ProjetoInput): string[] {
  const errs: string[] = []
  const nome = (payload.nome ?? '').trim()
  if (!nome) errs.push('Informe o nome')
  if (nome.length > 140) errs.push('Máx. 140 caracteres no nome')
  if (payload.descricao != null && payload.descricao.trim().length > 2000)
    errs.push('Máx. 2000 caracteres na descrição')
  if (!['EM_ANDAMENTO', 'CONCLUIDO', 'PAUSADO'].includes(payload.status))
    errs.push('Status inválido')
  if (
    typeof payload.orcamento !== 'number' ||
    !Number.isFinite(payload.orcamento) ||
    payload.orcamento < 0
  )
    errs.push('Orçamento deve ser um número ≥ 0')
  if (payload.prazo != null && !isValidISO(payload.prazo))
    errs.push('Prazo inválido (use ISO-8601)')
  if (!isCuid(payload.cliente_id)) errs.push('Selecione o cliente')
  return errs
}

function validateProjetoPatch(patch: Partial<ProjetoInput>): string[] {
  const errs: string[] = []
  if (patch.nome !== undefined) {
    const n = patch.nome.trim()
    if (!n) errs.push('Informe o nome')
    if (n.length > 140) errs.push('Máx. 140 caracteres no nome')
  }
  if (
    patch.descricao !== undefined &&
    patch.descricao != null &&
    patch.descricao.trim().length > 2000
  )
    errs.push('Máx. 2000 caracteres na descrição')
  /*
   * Os status conhecidos saem das CHAVES da máquina de estados, não de uma
   * lista escrita aqui.
   *
   * A lista escrita aqui tinha três dos cinco: faltavam RASCUNHO e CANCELADO.
   * O efeito, medido no app: arrastar um cartão para a coluna "Aguardando
   * aceite" do Board morria nesta validação, antes de qualquer requisição, e
   * a pessoa lia "Não consegui mover, desfazendo…" — um erro de gravação para
   * um status que o backend aceita e grava todo dia (todo projeto de
   * não-admin nasce em RASCUNHO).
   *
   * Esta função responde "este status EXISTE?". Se a transição é permitida é
   * outra pergunta, do dono dela — `podeIrDe`, e `assertValidTransition` no
   * servidor.
   */
  if (
    patch.status !== undefined &&
    !Object.keys(TRANSICOES_DO_PROJETO).includes(patch.status)
  )
    errs.push('Status inválido')
  if (
    patch.orcamento !== undefined &&
    (typeof patch.orcamento !== 'number' ||
      !Number.isFinite(patch.orcamento) ||
      patch.orcamento < 0)
  )
    errs.push('Orçamento deve ser um número ≥ 0')
  if (
    patch.prazo !== undefined &&
    patch.prazo != null &&
    !isValidISO(patch.prazo)
  )
    errs.push('Prazo inválido (use ISO-8601)')
  if (patch.cliente_id !== undefined && !isCuid(patch.cliente_id))
    errs.push('Selecione o cliente')
  return errs
}

export async function listProjetos(params?: {
  search?: string
  status?: ProjetoStatus | 'todos'
  orderBy?: string
  ascending?: boolean
  limit?: number
  page?: number
}) {
  const { search, status, limit = 50, page = 1 } = params || {}
  const qs = new URLSearchParams()
  // O backend pagina por `page` (validatePagination), não por `offset`. Com
  // offset a query era simplesmente ignorada e toda página trazia a primeira.
  qs.set('limit', String(Math.min(limit, MAX_PAGE_SIZE)))
  qs.set('page', String(page))
  if (status && status !== 'todos') qs.set('status', status)
  if (search?.trim()) qs.set('search', search.trim())

  const res = await api.get<{
    data: any[]
    total?: number
    count?: number
    pagination?: { total: number }
  }>(`/projetos?${qs}`)
  const rows = (res.data ?? []).map(mapProjeto)
  return {
    rows,
    count: res.pagination?.total ?? res.total ?? res.count ?? rows.length,
  }
}

/**
 * Todos os projetos que casam com o filtro, seguindo a paginação até o fim.
 *
 * A listagem pedia `limit: 100` e parava aí: quem tivesse mais de cem
 * projetos perdia o resto sem nenhum aviso na tela.
 */
export async function listAllProjetos(params?: {
  search?: string
  status?: ProjetoStatus | 'todos'
}): Promise<Projeto[]> {
  const { search, status } = params || {}
  const qs = new URLSearchParams()
  if (status && status !== 'todos') qs.set('status', status)
  if (search?.trim()) qs.set('search', search.trim())

  const sufixo = qs.toString()
  const linhas = await getAll<any>(`/projetos${sufixo ? `?${sufixo}` : ''}`)
  return linhas.map(mapProjeto)
}

export async function getProjeto(id: string): Promise<Projeto> {
  const res = await api.get<{ data: any }>(`/projetos/${id}`)
  return mapProjeto(res.data)
}

export async function createProjeto(payload: ProjetoInput & { skipBriefingEval?: boolean }) {
  const errs = validateProjetoInput(payload)
  if (errs.length) throw new Error(errs.join(' | '))
  const designerId = getCurrentUserId()
  if (!designerId) throw new Error('Usuário não autenticado')
  const res = await api.post<{ data: any }>('/projetos', {
    nome: payload.nome.trim(),
    descricao: payload.descricao?.trim() || null,
    status: payload.status,
    orcamento: Math.round(payload.orcamento * 100),
    prazo: payload.prazo ?? null,
    clienteId: payload.cliente_id,
    designerId,
    ...(payload.equipe_id ? { equipeId: payload.equipe_id } : {}),
    ...(payload.skipBriefingEval ? { skipBriefingEval: true } : {}),
  })
  return mapProjeto(res.data)
}

export async function updateProjeto(id: string, patch: Partial<ProjetoInput>) {
  const errs = validateProjetoPatch(patch)
  if (errs.length) throw new Error(errs.join(' | '))
  const body: Record<string, unknown> = {}
  if (patch.nome !== undefined) body.nome = patch.nome.trim()
  if (patch.descricao !== undefined) body.descricao = patch.descricao?.trim() || null
  if (patch.status !== undefined) body.status = patch.status
  if (patch.prazo !== undefined) body.prazo = patch.prazo ?? null
  if (patch.cliente_id !== undefined) body.clienteId = patch.cliente_id
  // null é significativo aqui: desvincula o projeto da equipe.
  if (patch.equipe_id !== undefined) body.equipeId = patch.equipe_id
  if (patch.orcamento !== undefined) {
    body.orcamento =
      typeof patch.orcamento === 'number' && Number.isFinite(patch.orcamento)
        ? Math.round(patch.orcamento * 100)
        : null
  }
  const res = await api.put<{ data: any }>(`/projetos/${id}`, body)
  return mapProjeto(res.data)
}

export async function deleteProjeto(id: string) {
  await api.delete(`/projetos/${id}`)
  return true
}

export async function getProjetoCabecalho(id: string): Promise<Projeto> {
  return getProjeto(id)
}

/**
 * Designers e clientes já conhecidos, derivados dos projetos do usuário.
 *
 * GET /usuarios é restrito a ADMIN — chamá-lo aqui devolvia 403, que o
 * .catch() antigo transformava em lista vazia sem avisar ninguém. Para
 * descobrir alguém fora dessa lista, a UI usa o typeahead
 * /api/contacts/search, que roda sobre GET /usuarios/buscar.
 */
async function pessoasDosProjetos(campo: 'designer' | 'cliente') {
  const projetos = await getAll<any>('/projetos')
  const porId = new Map<string, { id: string; nome: string }>()
  for (const p of projetos) {
    const u = p[campo]
    if (u?.id && !porId.has(u.id)) porId.set(u.id, { id: u.id, nome: u.nome })
  }
  return [...porId.values()]
}

export async function listDesigners() {
  return pessoasDosProjetos('designer')
}

export async function listClientes() {
  return pessoasDosProjetos('cliente')
}

export interface ProjetoResumo {
  artesAprovadas: number
  artesPendentes: number
  artesRejeitadas: number
  artesTotal: number
  prazoProjeto: string | null
  proximaRevisao: string | null
  orcamentoCentavos: number | null
  pessoas: { designers: number; clientes: number; aprovadores: number; observadores: number }
  sparkline: Array<{ dia: string; qtd: number }>
}

export async function getProjetoResumo(id: string): Promise<ProjetoResumo> {
  const [proj, artes] = await Promise.all([
    getProjeto(id),
    // contagem precisa exige todas as artes, não as 200 primeiras
    getAll<any>(`/artes?projetoId=${id}`),
  ])
  const artesAprovadas = artes.filter((a: any) => a.status === 'APROVADO').length
  const artesRejeitadas = artes.filter((a: any) => a.status === 'REJEITADO').length
  const artesTotal = artes.length
  return {
    artesAprovadas,
    artesPendentes: artesTotal - artesAprovadas - artesRejeitadas,
    artesRejeitadas,
    artesTotal,
    prazoProjeto: proj.prazo,
    proximaRevisao: null,
    orcamentoCentavos: proj.orcamento,
    pessoas: { designers: 1, clientes: 1, aprovadores: 0, observadores: 0 },
    sparkline: [],
  }
}

export type ProximoPassoKind =
  | 'GENERIC'
  | 'APROVADOR'
  | 'PRAZO'
  | 'TAREFA'
  | 'APROVACAO'
  | 'ENVIAR_APROVACAO'
  | 'DEFINIR_PRAZO_PROJETO'
  | 'ATRIBUIR_TAREFA'
  | 'CONVIDAR_APROVADOR'
  | 'LEMBRAR_APROVADORES'

export interface ProximoPasso {
  tipo?: string
  kind: ProximoPassoKind
  label: string
  /**
   * A segunda linha do passo, escrita para uma pessoa.
   *
   * Isto era `meta?: Record<string, any>`, e a tela imprimia o saco inteiro
   * como `${chave}: ${valor}`. O produtor pendurava ali o id da arte — carga
   * para o clique, não texto — e o designer lia
   * "arteId: c3f1d14fcb5998a23e0344227" embaixo do título da tarefa. Um campo
   * sem tipo entre quem produz e quem desenha é o que deixa a chave primária
   * do banco chegar na tela.
   */
  detalhe?: string
  /** Carga do clique, nunca desenhada. */
  arteId?: string
  done?: boolean
}

export async function getProximosPassos(id: string): Promise<ProximoPasso[]> {
  const passos: ProximoPasso[] = []
  const proj = await getProjeto(id)
  if (!proj?.prazo)
    passos.push({ kind: 'DEFINIR_PRAZO_PROJETO', label: 'Definir prazo do projeto' })
  const [artes, aprovacoes] = await Promise.all([
    getAll<any>(`/artes?projetoId=${id}`),
    getAll<any>(`/aprovacoes?projetoId=${id}`),
  ])
  const pendentes = artes.filter((arte: any) =>
    ['EM_ANALISE', 'PENDENTE'].includes(arte.status) &&
    !aprovacoes.some((ap: any) =>
      (ap.arteId ?? ap.arte?.id) === arte.id &&
      (ap.versaoNumero ?? 1) === arte.versao
    )
  )
  if (pendentes.length > 0) {
    passos.push({
      kind: 'ENVIAR_APROVACAO',
      label: `Enviar para aprovação: "${pendentes[0].nome}"`,
      arteId: pendentes[0].id,
      detalhe:
        pendentes.length > 1
          ? `e mais ${pendentes.length - 1} ${pendentes.length - 1 === 1 ? 'arte esperando' : 'artes esperando'}`
          : undefined,
    })
  }
  return passos
}

export interface ArteListItem {
  id: string
  nome: string
  descricao: string | null
  tipo: string
  versao: number
  status: string
  criado_em: string
  autor_nome: string | null
  versoes_qtd: number
  tags?: string[]
  /**
   * URL assinada da miniatura. O backend chama de `previewUrl`, a lista densa
   * lê `preview_url` e o adaptador da página procurava por `thumb`: três nomes
   * para o mesmo dado, nenhum deles casando, e a aba mostrava "sem preview"
   * para sempre.
   */
  preview_url: string | null
}

export interface ArteFilters {
  tipo?: string | null
  status?: string | null
  autorId?: string | null
  tag?: string | null
  limit?: number
  offset?: number
}

export async function listArtes(
  projetoId: string,
  filters?: ArteFilters
): Promise<{ rows: ArteListItem[]; count: number }> {
  const { tipo, status, limit = 12, offset = 0 } = filters || {}
  const qs = new URLSearchParams()
  qs.set('projetoId', projetoId)
  qs.set('limit', String(limit))
  qs.set('page', String(Math.floor(offset / limit) + 1))
  if (tipo) qs.set('tipo', tipo)
  if (status) qs.set('status', status)
  const res = await api
    .get<{ data: any[]; total?: number; count?: number; pagination?: { total: number } }>(`/artes?${qs}`)

  const rows: ArteListItem[] = (res.data ?? []).map((a: any) => ({
    id: a.id,
    nome: a.nome,
    descricao: a.descricao ?? null,
    tipo: a.tipo,
    versao: a.versao,
    status: a.status,
    criado_em: a.criadoEm ?? a.criado_em ?? '',
    autor_nome: a.autor?.nome ?? null,
    preview_url: a.previewUrl ?? null,
    versoes_qtd: 1,
    tags: [],
  }))
  return { rows, count: res.pagination?.total ?? res.total ?? res.count ?? rows.length }
}

export interface ArteQuickPeek {
  arte: {
    id: string
    nome: string
    descricao: string | null
    tipo: string
    versao: number
    status: string
    criado_em: string
    autor: { id: string; nome: string } | null
  }
  versoes: Array<{
    id: string
    versao: number
    status: string
    criado_em: string
    preview_url: string | null
  }>
  feedbacks: Array<{
    id: string
    conteudo: string
    autor: { id: string; nome: string }
    criado_em: string
  }>
}

/**
 * O que o drawer de espiada rápida mostra sobre uma arte.
 *
 * Este mapeador montava a resposta campo a campo e esquecia quatro coisas que
 * o servidor já mandava — a URL assinada da imagem, os feedbacks, o autor — e
 * inventava a lista de versões com uma linha só, a própria arte. O resultado
 * na tela era "Sem preview disponível", "Sem feedbacks", um traço no lugar do
 * autor e um histórico que nunca crescia, tudo sobre uma arte que tinha as
 * quatro coisas.
 *
 * As versões vêm de `listVersoes` e as decisões são associadas pelo número
 * da entrega. Falhas são propagadas para a tela oferecer uma nova tentativa.
 */
export async function getArteQuickPeek(arteId: string): Promise<ArteQuickPeek> {
  const [res, grupos, decisoes] = await Promise.all([
    api.get<{ data: any }>(`/artes/${arteId}`),
    listVersoes(arteId),
    listarAprovacoes(arteId),
  ])
  const a = res.data
  const criadoEm = a.criadoEm ?? a.criado_em ?? ''
  // `previewUrl` e `arquivo_url` são o mesmo campo com dois nomes na resposta.
  const previewDaArte: string | null = a.previewUrl ?? a.arquivo_url ?? null

  const versoes = grupos.length
    ? grupos.map((g) => ({
        id: `${arteId}-v${g.versao}`,
        versao: g.versao,
        // O aceite pertence a esta entrega, nunca ao arquivo atual por aproximação.
        status: statusDaVersao(decisoes, g.versao),
        criado_em: g.criado_em ?? criadoEm,
        preview_url: g.arquivos[0]?.arquivo ?? null,
      }))
    : [
        {
          id: a.id,
          versao: a.versao,
          status: a.status,
          criado_em: criadoEm,
          preview_url: previewDaArte,
        },
      ]

  if (!versoes.some(v => v.versao === a.versao)) {
    versoes.unshift({ id: a.id, versao: a.versao, status: a.status, criado_em: criadoEm, preview_url: previewDaArte })
  }

  return {
    arte: {
      id: a.id,
      nome: a.nome,
      descricao: a.descricao ?? null,
      tipo: a.tipo,
      versao: a.versao,
      status: a.status,
      criado_em: criadoEm,
      autor: a.autor ? { id: a.autor.id, nome: a.autor.nome } : null,
    },
    versoes,
    feedbacks: (a.feedbacks ?? []).map((f: any) => ({
      id: f.id,
      conteudo: f.conteudo ?? '',
      autor: { id: f.autor?.id ?? '', nome: f.autor?.nome ?? 'Alguém' },
      criado_em: f.criadoEm ?? f.criado_em ?? '',
    })),
  }
}

export type TarefaStatus = 'PENDENTE' | 'EM_ANDAMENTO' | 'CONCLUIDA' | 'CANCELADA'

export interface TarefaCard {
  id: string
  titulo: string
  status: TarefaStatus
  prioridade: 'ALTA' | 'MEDIA' | 'BAIXA'
  prazo: string | null
  responsavel_nome: string | null
}

export interface TarefasKanban {
  pendente: { top: TarefaCard[]; total: number }
  em_andamento: { top: TarefaCard[]; total: number }
  concluida: { top: TarefaCard[]; total: number }
}

export async function getTarefasKanban(projetoId: string): Promise<TarefasKanban> {
  const res = await api
    .get<{ data: any[] }>(`/tarefas?projetoId=${projetoId}&limit=50`)

  const all = (res.data ?? []).map(
    (t: any): TarefaCard => ({
      id: t.id,
      titulo: t.titulo,
      status: t.status,
      prioridade: t.prioridade ?? 'MEDIA',
      prazo: t.prazo ?? null,
      responsavel_nome: t.responsavel?.nome ?? null,
    })
  )
  const byStatus = (s: TarefaStatus) => all.filter((t) => t.status === s)
  const pendentes = byStatus('PENDENTE')
  const emAndamento = byStatus('EM_ANDAMENTO')
  const concluidas = byStatus('CONCLUIDA')
  return {
    pendente: { top: pendentes.slice(0, 3), total: pendentes.length },
    em_andamento: { top: emAndamento.slice(0, 3), total: emAndamento.length },
    concluida: { top: concluidas.slice(0, 3), total: concluidas.length },
  }
}

export interface AprovadorEstado {
  aprovacao_id: string
  aprovador_nome: string | null
  status: 'PENDENTE' | 'APROVADO' | 'REJEITADO'
  criado_em: string
  arte_id: string
  arte_nome: string | null
  /** URL assinada da arte, para o painel decidir olhando em vez de no escuro. */
  arte_preview_url: string | null
  versao: number
  versao_atual: number
}

interface AprovacaoProjetoApi {
  id: string; status: 'PENDENTE' | 'APROVADO' | 'REJEITADO'; criadoEm?: string;
  criado_em?: string; versaoNumero: number | null; arteId: string;
  aprovador?: { nome: string | null } | null;
  arte?: { id: string; nome: string; versao: number; previewUrl?: string | null } | null;
}

export interface AprovacaoPainel {
  estados: AprovadorEstado[]
}

export async function getAprovacaoPainel(projetoId: string): Promise<AprovacaoPainel> {
  // GET /artes não traz as aprovações (só _count), então a fonte é /aprovacoes
  // filtrado pelo projeto.
  const aprovacoes = await getAll<AprovacaoProjetoApi>(`/aprovacoes?projetoId=${projetoId}`)

  const estados: AprovadorEstado[] = aprovacoes.map((ap) => ({
    aprovacao_id: ap.id,
    aprovador_nome: ap.aprovador?.nome ?? null,
    status: ap.status,
    criado_em: ap.criadoEm ?? ap.criado_em ?? '',
    arte_id: ap.arte?.id ?? ap.arteId,
    arte_nome: ap.arte?.nome ?? null,
    arte_preview_url: ap.arte?.previewUrl ?? null,
    versao: ap.versaoNumero ?? 1,
    versao_atual: ap.arte?.versao ?? 1,
  }))

  return { estados }
}

/**
 * O gatilho que faltava: sem isto nada no produto criava Aprovação, e o painel
 * do viewer não tinha como ter conteúdo.
 *
 * Rota própria em vez de POST /aprovacoes: aquela força aprovadorId = usuário
 * da sessão e exige APROVAR_ARTE, que o designer não tem. Ali quem registra é
 * o cliente decidindo; aqui é o designer pedindo.
 */
export async function solicitarAprovacao(
  arteId: string,
  versaoNumero?: number,
): Promise<{ id: string }> {
  const res = await api.post<{ data: { id: string } }>(
    `/artes/${arteId}/solicitar-aprovacao`,
    versaoNumero ? { versaoNumero } : {},
  )
  return res.data
}

export async function lembrarAprovadores(aprovacaoId: string): Promise<{ ok: true }> {
  await api.put(`/aprovacoes/${aprovacaoId}/lembrar`, {})
  return { ok: true }
}

export type AtividadeTipo =
  | 'ARTE_CRIADA'
  | 'ARTE_VERSAO'
  | 'FEEDBACK'
  | 'TAREFA_CRIADA'
  | 'APROVACAO'
  | 'CONVITE'

export interface AtividadeItem {
  tipo: AtividadeTipo
  ref_id: string
  titulo: string
  autor_id: string | null
  autor_nome: string | null
  autor_avatar: string | null
  versao: number | null
  criado_em: string
  texto: string | null
}

export async function listAtividade(
  projetoId: string,
  params?: { limit?: number; offset?: number }
): Promise<{ rows: AtividadeItem[]; count: number }> {
  const limit = params?.limit ?? 20
  const offset = params?.offset ?? 0
  const page = Math.floor(offset / limit) + 1
  const res = await api
    .get<{ data: any[]; pagination?: { total: number } }>(
      `/artes?projetoId=${projetoId}&page=${page}&limit=${limit}`
    )

  const rows: AtividadeItem[] = (res.data ?? []).map((a: any) => ({
    tipo: 'ARTE_CRIADA' as AtividadeTipo,
    ref_id: a.id,
    titulo: a.nome,
    autor_id: a.autor?.id ?? a.autorId ?? null,
    autor_nome: a.autor?.nome ?? null,
    autor_avatar: a.autor?.avatar ?? null,
    versao: a.versao ?? null,
    criado_em: a.criadoEm ?? a.criado_em ?? '',
    texto: null,
  }))
  return { rows, count: res.pagination?.total ?? rows.length }
}

export interface Participante {
  usuario_id: string
  papel: 'OWNER' | 'DESIGNER' | 'CLIENTE' | 'APROVADOR' | 'OBSERVADOR'
  nome: string
  email: string
}

export interface ConviteRow {
  email: string
  papel: 'DESIGNER' | 'CLIENTE' | 'APROVADOR' | 'OBSERVADOR'
  status: 'PENDENTE' | 'ACEITO' | 'EXPIRADO'
  criado_em: string
}

export async function listParticipantes(projetoId: string): Promise<Participante[]> {
  const proj = await getProjeto(projetoId)
  if (!proj) return []
  const parts: Participante[] = []
  if (proj.designer?.id)
    parts.push({ usuario_id: proj.designer.id, papel: 'DESIGNER', nome: proj.designer.nome, email: '' })
  if (proj.cliente?.id)
    parts.push({ usuario_id: proj.cliente.id, papel: 'CLIENTE', nome: proj.cliente.nome, email: '' })
  return parts
}

export async function listConvites(projetoId: string): Promise<ConviteRow[]> {
  const res = await api
    .get<{ data: any[] }>(`/projetos/${projetoId}/convites`)

  return (res.data ?? []).map((c: any) => ({
    email: c.convidado?.email ?? '',
    papel: c.papel ?? 'CLIENTE',
    status: c.status,
    criado_em: c.criadoEm ?? '',
  })) as ConviteRow[]
}

export async function getNarrativaContagens(projetoId: string) {
  // getAll pagina de 100 em 100 (o teto do backend): `limit=200` dependia
  // de a rota não validar paginação e truncava projeto com mais artes.
  const artes = await getAll<any>(`/artes?projetoId=${encodeURIComponent(projetoId)}`)
  return {
    artesTotal: artes.length,
    artesAprovadas: artes.filter((a: any) => a.status === 'APROVADO').length,
    artesPendentes: artes.filter(
      (a: any) => !['APROVADO', 'REJEITADO'].includes(a.status)
    ).length,
    tarefasUrgentes: 0,
    aprovacoesVencendoHoje: 0,
  }
}

