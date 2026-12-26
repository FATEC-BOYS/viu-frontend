// API determinística para jornadas de navegador. Não substitui os testes do backend.
import http from 'node:http'
const id = n => 'c' + String(n).padStart(24, '0')
const designer = { id: id(1), nome: 'Designer Piloto', email: 'designer@teste.local', tipo: 'DESIGNER', emailVerificado: true }
const cliente = { id: id(2), nome: 'Cliente Piloto', email: 'cliente@teste.local', tipo: 'CLIENTE', emailVerificado: true }
const admin = { id: id(3), nome: 'Admin Piloto', email: 'admin@teste.local', tipo: 'ADMIN', emailVerificado: true }
const contas = [designer, cliente, admin]
const imagem = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='
let projetos, artes, aprovacoes, versoes, links, falhas, chamados, chat, contaNova, conviteUsado
function reset() {
  projetos = [{ id: id(10), nome: 'Projeto base', descricao: '', status: 'EM_ANDAMENTO', orcamento: 0, prazo: null, designerId: designer.id, clienteId: cliente.id, designer, cliente, criadoEm: '2026-10-15T12:00:00Z', _count: { artes: 0 } }]
  artes = []; aprovacoes = []; versoes = []; links = []; falhas = []; chamados = []; chat = false; contaNova = false; conviteUsado = false
}
reset()
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1:3101'), path = url.pathname, method = req.method
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin || 'http://127.0.0.1:3100')
  res.setHeader('Access-Control-Allow-Credentials', 'true')
  res.setHeader('Access-Control-Allow-Headers', 'content-type,authorization')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS')
  if (method === 'OPTIONS') { res.writeHead(204); return res.end() }
  const chunks = []; for await (const c of req) chunks.push(c)
  const raw = Buffer.concat(chunks).toString()
  let body = {}; try { body = JSON.parse(raw) } catch { /* multipart */ }
  const send = (data, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)) }
  const data = value => send({ data: value, success: true })
  const lista = rows => send({ data: rows, success: true, total: rows.length, pagination: { total: rows.length, page: 1, limit: 100, pages: 1 } })
  const field = name => new RegExp(`name="${name}"\\r\\n\\r\\n([^\\r]*)`).exec(raw)?.[1]
  const arteCompleta = a => ({ ...a, autor: designer, projeto: projetos.find(p => p.id === a.projetoId), feedbacks: [], previewUrl: imagem, arquivo_url: imagem })
  const quem = contas.find(c => req.headers.cookie?.includes(`e2e_tipo=${c.tipo}`)) ?? designer
  if (path === '/__reset') { reset(); return data(true) }
  if (path === '/__fail') { falhas = body.paths ?? []; return data(true) }
  if (path === '/auth/login') { const u = contas.find(c => body.email?.startsWith(c.tipo.toLowerCase())) ?? designer; res.setHeader('Set-Cookie', `e2e_tipo=${u.tipo}; Path=/; HttpOnly; SameSite=Lax`); return data({ usuario: u }) }
  // Conta antiga por padrão: o tour só estreia para quem acabou de chegar.
  if (path === '/__conta-nova') { contaNova = true; projetos = []; return data(true) }
  if (path === '/usuarios/eu/tour') { contaNova = false; return data(null) }
  if (path === '/auth/me') return data({ ...quem, tourDispensadoEm: contaNova ? null : '2026-12-01T12:00:00Z' })
  if (falhas.includes(path)) return send({ message: 'Falha temporária no teste' }, 503)
  if (path === '/convites-designer') return send({ data: { token: 'tok-1', expiraEm: '2027-01-25T12:00:00Z' }, success: true }, 201)
  if (path.startsWith('/convites-designer/')) {
    if (conviteUsado || !path.includes('/tok-1')) return send({ message: 'Este convite não vale mais.', codigo: 'CONVITE_INVALIDO', success: false }, 404)
    if (path.endsWith('/aceitar')) { conviteUsado = true; return data({ cliente: cliente.nome }) }
    return data({ cliente: 'Cliente' })
  }
  if (path === '/usuarios/buscar') return data([cliente])
  // Desligado por padrão, como no servidor; a jornada do chat é que o liga.
  if (path === '/__chat') { chat = true; return data(true) }
  if (path === '/assistente') return data({ ativo: chat })
  if (path === '/assistente/mensagens') {
    await new Promise(ok => setTimeout(ok, 1500))
    const p = body.mensagens.at(-1).texto
    return data(/figma/i.test(p)
      ? { resposta: 'Essa eu não sei. Quer abrir um chamado para alguém do VIU responder?', destino: null, oferecerChamado: true }
      : { resposta: 'O link dele está só para visualizar. No menu do link, marque "Revisar e comentar". O endereço continua o mesmo.', destino: 'LINKS', oferecerChamado: false })
  }
  // Contrato real dos chamados: quem falou por último define o status, e só o
  // ADMIN recebe `tela` e `usuario`.
  if (path === '/chamados' && method === 'POST') {
    const agora = new Date().toISOString()
    const c = { id: id(60 + chamados.length), assunto: body.assunto, status: 'ABERTO', tela: body.tela, dono: quem, criadoEm: agora, atualizadoEm: agora, resolvidoEm: null, mensagens: [{ id: 'm0', texto: body.mensagem, doSuporte: false, autorNome: quem.nome, criadoEm: agora }] }
    chamados.push(c); return send({ data: { id: c.id, assunto: c.assunto, status: c.status, criadoEm: agora }, success: true }, 201)
  }
  if (path === '/chamados') return lista(chamados.filter(c => c.dono.id === quem.id))
  if (path === '/admin/chamados') {
    if (quem.tipo !== 'ADMIN') return send({ message: 'Sem permissão', success: false }, 403)
    const status = url.searchParams.get('status'), rows = chamados.filter(c => !status || c.status === status).map(c => ({ ...c, usuario: c.dono }))
    const conta = s => chamados.filter(c => c.status === s).length
    return send({ data: rows, porStatus: { ABERTO: conta('ABERTO'), EM_ATENDIMENTO: conta('EM_ATENDIMENTO'), RESOLVIDO: conta('RESOLVIDO') }, pagination: { page: 1, limit: 20, total: rows.length, pages: rows.length ? 1 : 0 }, success: true })
  }
  const rotaChamado = /^\/(?:admin\/)?chamados\/([^/]+)(\/mensagens|\/status)?$/.exec(path)
  if (rotaChamado) {
    const c = chamados.find(x => x.id === rotaChamado[1]), suporte = quem.tipo === 'ADMIN'
    if (!c || (!suporte && c.dono.id !== quem.id)) return send({ message: 'Chamado não encontrado. Confira o link e tente de novo.', success: false }, 404)
    if (rotaChamado[2] === '/mensagens') { c.mensagens.push({ id: `m${c.mensagens.length}`, texto: body.mensagem, doSuporte: suporte, autorNome: suporte ? 'Suporte VIU' : quem.nome, criadoEm: new Date().toISOString() }); c.status = suporte ? 'EM_ATENDIMENTO' : 'ABERTO' }
    if (rotaChamado[2] === '/status') c.status = body.status
    const { dono, tela, ...publico } = c
    return data(suporte ? { ...publico, tela, usuario: dono } : publico)
  }
  if (path === '/upload/limites') return data({ maxBytes: 26214400, porCategoria: { image: 26214400, video: 26214400, audio: 26214400, document: 26214400 }, tiposPermitidos: {} })
  // Contrato real de POST /projetos/primeira-entrega: cria projeto e
  // resolve o cliente pelo e-mail (reaproveita cliente existente; e-mail
  // de outra conta — aqui, o do designer — é 409 EMAIL_EM_USO).
  if (path === '/projetos/primeira-entrega' && method === 'POST') {
    const nomeProjeto = body.projeto?.nome?.trim(), nomeCliente = body.cliente?.nome?.trim(), emailCliente = body.cliente?.email?.trim().toLowerCase()
    if (!nomeProjeto || nomeProjeto.length < 2 || !nomeCliente || nomeCliente.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailCliente || ''))
      return send({ message: 'Dados da requisição inválidos', success: false }, 400)
    if (emailCliente === designer.email)
      return send({ message: 'Este e-mail já está em uso por outra conta.', codigo: 'EMAIL_EM_USO', success: false }, 409)
    const reutilizado = emailCliente === cliente.email
    const cli = reutilizado ? cliente : { id: id(3), nome: nomeCliente, email: emailCliente, tipo: 'CLIENTE', emailVerificado: false }
    const projeto = { ...projetos[0], id: id(11), nome: nomeProjeto, descricao: body.projeto?.descricao ?? '', clienteId: cli.id, cliente: cli, _count: { artes: 0 } }
    projetos.push(projeto)
    return send({ data: { projeto, cliente: { id: cli.id, nome: cli.nome, email: cli.email }, clienteReutilizado: reutilizado }, success: true }, 201)
  }
  if (path === '/projetos' && method === 'POST') {
    const p = { ...projetos[0], ...body, id: id(11), designer, cliente, _count: { artes: 0 } }; projetos.push(p); return data(p)
  }
  if (path === '/projetos') return lista(projetos.map(p => ({ ...p, _count: { artes: artes.filter(a => a.projetoId === p.id).length } })))
  if (/^\/projetos\/[^/]+$/.test(path)) return data(projetos.find(p => p.id === path.split('/')[2]))
  if (path === '/artes/upload') {
    const a = { id: id(20), nome: field('nome') || 'Capa piloto', projetoId: field('projetoId') || id(10), versao: 1, status: 'EM_ANALISE', tipo: 'image/png', tamanho: 68, arquivo: imagem, criadoEm: new Date().toISOString(), autorId: designer.id }
    artes.push(a); return data(arteCompleta(a))
  }
  if (path === '/artes') return lista(artes.filter(a => !url.searchParams.get('projetoId') || a.projetoId === url.searchParams.get('projetoId')).map(arteCompleta))
  const arte = artes.find(a => a.id === path.split('/')[2])
  if (/^\/artes\/[^/]+\/versoes\/upload$/.test(path)) {
    if (!versoes.some(v => v.numero === arte.versao)) versoes.push({ id: id(30), ...arte, numero: arte.versao, arquivo: imagem })
    arte.versao++; arte.status = 'EM_ANALISE'; versoes.push({ ...arte, id: id(31), numero: arte.versao, arquivo: imagem, arquivoUrl: imagem, descricao: field('descricao') }); return data(versoes.at(-1))
  }
  if (/^\/artes\/[^/]+\/versoes$/.test(path) || /^\/preview\/[^/]+\/versoes$/.test(path)) return data(versoes.map(v => ({ ...v, arquivoUrl: imagem })))
  if (/^\/artes\/[^/]+\/solicitar-aprovacao$/.test(path)) {
    const ap = { id: id(40 + aprovacoes.length), arteId: arte.id, arte: arteCompleta(arte), aprovador: cliente, versaoNumero: body.versaoNumero ?? arte.versao, status: 'PENDENTE', criadoEm: new Date().toISOString() }; aprovacoes.push(ap); return data(ap)
  }
  if (/^\/artes\/[^/]+$/.test(path)) return data(arteCompleta(arte))
  if (path === '/aprovacoes') return lista(aprovacoes.filter(ap => !url.searchParams.get('arteId') || ap.arteId === url.searchParams.get('arteId')).map(ap => ({ ...ap, arte: arteCompleta(artes.find(a => a.id === ap.arteId)) })))
  if (path.startsWith('/aprovacoes/') && method === 'PUT') {
    const ap = aprovacoes.find(a => a.id === path.split('/')[2]); Object.assign(ap, body, { decididoEm: new Date().toISOString() }); const a = artes.find(a => a.id === ap.arteId); if (a.versao === ap.versaoNumero) a.status = ap.status; return data(ap)
  }
  if (path === '/links' && method === 'POST') { const link = { token: 'link-piloto', url: 'http://127.0.0.1:3100/l/link-piloto', ...body }; links.push(link); return data(link) }
  if (path === '/preview/link-piloto/destino') return data({ arteId: links.at(-1)?.arteId })
  // A entrada do cliente por código. 246810 é o único que abre a sessão.
  if (path === '/links/link-piloto/acesso/codigo') return data({ email: 'c•••@teste.local', reenviarEmSegundos: 60 })
  if (path === '/links/link-piloto/acesso/entrar') {
    if (body.codigo !== '246810') return send({ message: 'Código incorreto ou vencido. Confira os números ou peça outro.', codigo: 'CODIGO_INVALIDO', success: false }, 400)
    res.setHeader('Set-Cookie', 'e2e_tipo=CLIENTE; Path=/; HttpOnly; SameSite=Lax'); return data({ usuario: cliente })
  }
  if (path === '/links/link-piloto') return data({ arteId: links.at(-1)?.arteId })
  if (path === '/preview/link-piloto') return data({ arte: arteCompleta(artes.at(-1)), feedbacks: [], somenteLeitura: false })
  if (path === '/links') return data(links)
  if (path.includes('funil')) return data({ links: 0, acessos: 0, comentarios: 0, aprovacoes: 0 })
  return lista([])
})
server.listen(3101, '127.0.0.1', () => console.log('API simulada de jornadas em 3101'))
