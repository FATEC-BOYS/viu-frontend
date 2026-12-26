'use client'
import { podeVerFinanceiro } from '@/lib/financeiro';
import AdminOnly from '@/components/layout/AdminOnly';

import { FadeIn } from "@/components/layout/Motion";
import { useState, useEffect, useRef } from 'react'
import { LucideIcon } from 'lucide-react'
import { api, apiUpload } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import { CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import StitchedCard from '@/components/atoms/StitchedCard'
import StickerButton from '@/components/atoms/StickerButton'
import StitchedInput from '@/components/atoms/StitchedInput'
import Mascot from '@/components/atoms/Mascot'
import Sparkle from '@/components/atoms/Sparkle'
import {
  User as UserIcon, Calendar, Edit, Save, X, Loader2,
  Lock, Download, Palette, UserRound,
  BarChart3, Award, Clock, CheckCircle2, Camera,
  CreditCard, Wallet, ArrowDownToLine, ArrowRight,
} from 'lucide-react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { pagamentosApi, type Vigencia, SaldoInfo } from '@/lib/pagamentos'
import { situacaoDaAssinatura } from '@/lib/assinatura'
import DadosFiscaisCard from '@/components/perfil/DadosFiscaisCard'
import MercadoPagoCard from '@/components/perfil/MercadoPagoCard'

interface UsuarioPerfil {
  id: string
  email: string
  nome: string
  telefone: string | null
  avatar: string | null
  tipo: 'DESIGNER' | 'CLIENTE' | 'ADMIN'
  financeiroApenasAdmin?: boolean
  ativo: boolean
  criadoEm: string
}

interface EstatisticasUsuario {
  totalProjetos: number
  projetosAtivos: number
  projetosConcluidos: number
  totalArtes: number
  artesAprovadas: number
  totalFeedbacks: number
  totalTarefas: number
  tarefasConcluidas: number
}

function StatCard({ title, value, subtitle, icon: Icon, tom }: {
  title: string
  value: number
  subtitle: string
  icon: LucideIcon
  tom: string
}) {
  return (
    <div className={`rounded-[var(--radius)] border-2 border-dashed border-stitch p-3.5 ${tom}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{title}</p>
        <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
      </div>
      <p className="mt-1 font-display text-3xl font-semibold leading-none">{value}</p>
      <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">{subtitle}</p>
    </div>
  )
}

function getInitials(name: string) {
  return name.split(' ').filter(Boolean).map(n => n[0]?.toUpperCase()).join('').slice(0, 2)
}

async function fetchTotal(path: string): Promise<number> {
  try {
    // o total vem dentro de pagination; lendo res.total todas as estatísticas
    // do perfil davam 0, mesmo com projetos e artes na conta
    const res = await api.get<{ pagination?: { total?: number } }>(path)
    return res.pagination?.total ?? 0
  } catch {
    return 0
  }
}

export default function PerfilPage() {
  const { updateUser, user } = useAuth()
  const [usuario, setUsuario] = useState<UsuarioPerfil | null>(null)
  const [estatisticas, setEstatisticas] = useState<EstatisticasUsuario | null>(null)
  const [loading, setLoading] = useState(true)
  const [editMode, setEditMode] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [avatarUploading, setAvatarUploading] = useState(false)
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [formData, setFormData] = useState({ nome: '', email: '', telefone: '' })
  // payment state
  const [assinatura, setAssinatura] = useState<Vigencia | null | undefined>(undefined)
  const [saldo, setSaldo] = useState<SaldoInfo | null>(null)

  useEffect(() => {
    const fetchAll = async () => {
      try {
        const res = await api.get<{ data: UsuarioPerfil; success: boolean }>('/auth/me')
        const u = res.data
        setUsuario(u)
        setFormData({ nome: u.nome, email: u.email, telefone: u.telefone || '' })

        const [
          totalProjetos, projetosAtivos, projetosConcluidos,
          totalArtes, artesAprovadas, totalFeedbacks, totalTarefas, tarefasConcluidas,
        ] = await Promise.all([
          fetchTotal('/projetos?limit=1'),
          fetchTotal('/projetos?limit=1&status=EM_ANDAMENTO'),
          fetchTotal('/projetos?limit=1&status=CONCLUIDO'),
          fetchTotal('/artes?limit=1'),
          fetchTotal('/artes?limit=1&status=APROVADO'),
          fetchTotal('/feedbacks?limit=1'),
          fetchTotal('/tarefas?limit=1'),
          fetchTotal('/tarefas?limit=1&status=CONCLUIDA'),
        ])

        setEstatisticas({
          totalProjetos, projetosAtivos, projetosConcluidos,
          totalArtes, artesAprovadas, totalFeedbacks, totalTarefas, tarefasConcluidas,
        })

        // payment data — sobrava aqui um `const tipo` que ninguém lia desde
        // que a chamada de faturas saiu desta tela.
        const [assinaturaRes, saldoRes] = await Promise.allSettled([
          // Só designer assina o VIU — mesma condição do saldo, logo abaixo,
          // que já estava certa.
          podeVerFinanceiro(u) && u.tipo !== 'CLIENTE' ? pagamentosApi.getMinhaAssinatura() : Promise.resolve(null),
          podeVerFinanceiro(u) && u.tipo !== 'CLIENTE' ? pagamentosApi.getSaldo() : Promise.resolve(null),
        ])
        if (assinaturaRes.status === 'fulfilled') setAssinatura(assinaturaRes.value?.data ?? null)
        else setAssinatura(null)
        if (saldoRes.status === 'fulfilled' && saldoRes.value) setSaldo(saldoRes.value.data)
      } catch (e: any) {
        setError(e?.message || 'Falha ao carregar o perfil')
      } finally {
        setLoading(false)
      }
    }
    fetchAll()
  }, [])

  const handleSave = async () => {
    if (!usuario) return
    if (formData.nome.trim().length < 2) {
      setError('Informe seu nome com pelo menos 2 caracteres.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const res = await api.put<{ data: UsuarioPerfil; success: boolean }>(
        `/usuarios/${usuario.id}`,
        { nome: formData.nome.trim(), telefone: formData.telefone.trim() }
      )
      setUsuario(res.data)
      setEditMode(false)
    } catch {
      setError('Não foi possível salvar as alterações.')
    } finally {
      setSaving(false)
    }
  }

  const handleCancel = () => {
    if (usuario) setFormData({ nome: usuario.nome, email: usuario.email, telefone: usuario.telefone || '' })
    setEditMode(false)
  }

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !usuario) return
    const preview = URL.createObjectURL(file)
    setAvatarPreview(preview)
    setAvatarUploading(true)
    setError(null)
    try {
      const formPayload = new FormData()
      formPayload.append('file', file)
      const body = await apiUpload<{ data?: { avatar?: string | null } }>(
        `/usuarios/${usuario.id}/avatar`,
        formPayload,
      )
      const newAvatar: string | null = body.data?.avatar ?? null
      setUsuario(prev => prev ? { ...prev, avatar: newAvatar } : prev)
      updateUser({ avatar: newAvatar })
    } catch (err: any) {
      setError(err?.message || 'Falha ao enviar avatar')
      setAvatarPreview(null)
    } finally {
      setAvatarUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const formatDate = (s: string) =>
    new Date(s).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[50vh]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        <p className="ml-2">Carregando perfil...</p>
      </div>
    )
  }

  if (error || !usuario) {
    return (
      <div className="flex items-center justify-center h-[50vh]">
        <div className="text-center text-destructive">{error || 'Erro ao carregar perfil'}</div>
      </div>
    )
  }

  // A situação sai de `situacaoDaAssinatura`, que é a mesma leitura de
  // /assinaturas — o rótulo e a cor estavam escritos duas vezes e já divergiam.
  const situacao = assinatura ? situacaoDaAssinatura(assinatura) : null
  const isDesigner = usuario.tipo === 'DESIGNER'

  return (
    <FadeIn className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
      {/* Cabeçalho com a mascote do tema: Winkie no claro, Abigail no escuro. */}
      <div className="flex flex-wrap items-center gap-4">
        <Mascot pose="oi" size={72} decorative className="hidden shrink-0 sm:block" />
        <div className="min-w-0 flex-1 basis-60">
          <h1 className="flex items-center gap-2 font-display text-3xl font-semibold tracking-tight">
            Meu perfil
            <Sparkle className="size-5" />
          </h1>
          <p className="text-sm text-muted-foreground">Atualize sua foto, seu nome e seus dados de contato.</p>
        </div>
        {/*
          Dizia `DESIGNER` — a palavra do banco, em caixa alta, atrás de um
          ícone de escudo que sugere permissão e não papel. Era o único lugar
          do produto que respondia "que tipo de conta eu tenho?", e respondia
          mal: dava para usar o VIU sem nunca descobrir o que se escolheu no
          cadastro. O tipo decide o que aparece no menu e de que lado das
          faturas a conta está, então vale dizer por extenso.
        */}
        <span className="inline-flex items-center gap-2 rounded-full border-2 border-dashed border-stitch bg-lilac-soft px-3.5 py-1.5 text-sm font-bold shadow-sticker-sm">
          {isDesigner ? <Palette className="h-4 w-4" /> : <UserRound className="h-4 w-4" />}
          {usuario.tipo === 'ADMIN' ? 'Conta de administração' : isDesigner ? 'Conta de designer' : 'Conta de cliente'}
        </span>
      </div>

      {/*
        Grade 7/5 alternada em vez de coluna estreita + pilha à direita:
        designer fecha em dados(7)+stats(5) / Mercado Pago(7)+segurança(5),
        sem o deserto embaixo do card pessoal. O `dense` deixa o card de
        segurança (5) subir ao lado do que estiver na linha, em qualquer
        combinação de perfil — cliente sem financeiro ganha segurança larga.
      */}
      <div className="grid items-start gap-5 [grid-auto-flow:dense] lg:grid-cols-12">
        <StitchedCard washi className="lg:col-span-7">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-3">
              <CardTitle className="flex items-center gap-2.5 font-display text-lg sm:text-xl">
                <span className="grid size-9 place-items-center rounded-full bg-pink-soft shadow-sticker-sm">
                  <UserIcon className="h-4.5 w-4.5" />
                </span>
                Informações Pessoais
              </CardTitle>
              {!editMode ? (
                <StickerButton tone="lilac" size="sm" onClick={() => setEditMode(true)}>
                  <Edit className="mr-1.5 h-4 w-4" />
                  Editar
                </StickerButton>
              ) : (
                <div className="flex gap-2">
                  <StickerButton tone="ghost" size="sm" onClick={handleCancel} aria-label="Cancelar edição">
                    <X className="h-4 w-4" />
                  </StickerButton>
                  <StickerButton tone="mint" size="sm" onClick={handleSave} disabled={saving} aria-label="Salvar alterações">
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  </StickerButton>
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex flex-wrap items-center gap-5">
              {/*
                O véu escuro com a câmera só aparecia no hover. Quem entra
                pelo celular tocava num alvo invisível — o botão cobre o
                avatar inteiro, então trocar a foto funcionava por acidente,
                sem nada na tela dizendo que dava. Cobrir o avatar de preto
                o tempo todo no toque também não serve: some a foto que a
                pessoa veio conferir.

                Então o véu continua sendo coisa de cursor, e no toque quem
                avisa é um selo de câmera no canto, sempre visível.
              */}
              <div className="relative group/avatar">
                <Avatar className="h-24 w-24 shadow-sticker-sm ring-4 ring-pink-soft">
                  <AvatarImage src={avatarPreview ?? usuario.avatar ?? undefined} alt={usuario.nome} />
                  <AvatarFallback className="bg-lilac-soft font-display text-2xl font-semibold">{getInitials(usuario.nome)}</AvatarFallback>
                </Avatar>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={avatarUploading}
                  className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 opacity-0 transition-opacity group-hover/avatar:opacity-100 focus-visible:opacity-100 disabled:cursor-not-allowed"
                  aria-label="Alterar foto de perfil"
                >
                  {avatarUploading
                    ? <Loader2 className="h-6 w-6 animate-spin text-white" />
                    : <Camera className="h-6 w-6 text-white" />}
                </button>
                <span
                  aria-hidden
                  className="so-no-toque pointer-events-none absolute bottom-0 right-0 size-7 place-items-center rounded-full border-2 border-background bg-secondary text-foreground/70"
                >
                  <Camera className="h-3.5 w-3.5" />
                </span>
                <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden" onChange={handleAvatarChange} />
              </div>
              <div className="min-w-0 max-w-full space-y-1.5">
                <h2 className="break-words font-display text-2xl font-semibold leading-tight">{usuario.nome}</h2>
                <p className="truncate text-muted-foreground">{usuario.email}</p>
                {usuario.criadoEm && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-butter-soft px-2.5 py-0.5 text-xs font-bold">
                    <Calendar className="h-3 w-3" />
                    Membro desde {formatDate(usuario.criadoEm)}
                  </span>
                )}
              </div>
            </div>

            <div aria-hidden className="border-t-2 border-dashed border-stitch" />
            {error && <p className="text-sm text-destructive">{error}</p>}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="nome">Nome Completo</Label>
                <StitchedInput id="nome" value={formData.nome}
                  onChange={e => setFormData(p => ({ ...p, nome: e.target.value }))}
                  disabled={!editMode} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">E-mail</Label>
                <StitchedInput id="email" type="email" value={formData.email} disabled aria-describedby="email-ajuda" />
                <p id="email-ajuda" className="text-xs text-muted-foreground">
                  O e-mail da conta não muda por aqui.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="telefone">Telefone</Label>
                <StitchedInput id="telefone" value={formData.telefone}
                  onChange={e => setFormData(p => ({ ...p, telefone: e.target.value }))}
                  disabled={!editMode} placeholder="(11) 99999-9999" />
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:self-end sm:pb-2">
                <Label>Status da Conta</Label>
                <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold shadow-sticker-sm ${usuario.ativo ? 'bg-mint-soft' : 'bg-butter-soft'}`}>
                  <span aria-hidden className={`size-2 rounded-full ${usuario.ativo ? 'bg-mint-deep' : 'bg-butter-deep'}`} />
                  {usuario.ativo ? 'Ativa' : 'Inativa'}
                </span>
              </div>
            </div>
          </CardContent>
        </StitchedCard>

        {estatisticas && (
          <StitchedCard className="lg:col-span-5">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2.5 font-display text-lg sm:text-xl">
                <span className="grid size-9 place-items-center rounded-full bg-lilac-soft shadow-sticker-sm">
                  <BarChart3 className="h-4.5 w-4.5" />
                </span>
                Minhas Estatísticas
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-3">
                <StatCard title="Projetos" value={estatisticas.totalProjetos}
                  subtitle={`${estatisticas.projetosAtivos} em andamento • ${estatisticas.projetosConcluidos} concluídos`}
                  icon={Award} tom="bg-pink-soft" />
                <StatCard title="Artes" value={estatisticas.totalArtes}
                  subtitle={`${estatisticas.artesAprovadas} aprovadas`} icon={CheckCircle2} tom="bg-mint-soft" />
                <StatCard title="Tarefas" value={estatisticas.totalTarefas}
                  subtitle={`${estatisticas.tarefasConcluidas} concluídas`} icon={Clock} tom="bg-butter-soft" />
              </div>
            </CardContent>
          </StitchedCard>
        )}

        {/*
          Assinatura é do designer, e só dele.

          Este cartão não tinha guarda nenhuma — ao lado de um cartão de
          Saldo que já usava `isDesigner`. O cliente via "Nenhuma assinatura
          ativa" no próprio perfil e um botão "Ver planos" que o levava à
          tela onde o designer paga o VIU. O menu do cliente exclui Planos e
          Assinatura de propósito; era por aqui que voltavam.
        */}
        {podeVerFinanceiro(usuario) && usuario.tipo !== 'CLIENTE' && (
          <motion.div className="lg:col-span-5" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
            <StitchedCard>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2.5 font-display text-lg">
                  <span className="grid size-9 place-items-center rounded-full bg-lilac-soft shadow-sticker-sm">
                    <CreditCard className="h-4.5 w-4.5" />
                  </span>
                  Assinatura
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {assinatura === undefined ? (
                  <div className="flex justify-center py-2">
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  </div>
                ) : !assinatura?.plano ? (
                  /* Só cai aqui se a leitura falhar ou não houver plano
                     Gratuito cadastrado — e aí o certo é dizer que não deu
                     para carregar, não afirmar que a pessoa não tem plano. */
                  <div className="space-y-2">
                    <p className="text-sm text-muted-foreground">Não foi possível carregar seu plano.</p>
                    <StickerButton asChild size="sm" className="w-full">
                      <Link href="/planos">Ver planos</Link>
                    </StickerButton>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-display text-base font-semibold">{assinatura.plano.nome}</p>
                      {situacao && (
                        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${situacao.classe}`}>
                          {situacao.rotulo}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {assinatura.plano.precoMensal === 0
                        ? 'Grátis'
                        : `${assinatura.plano.precoMensalFormatado}/mês`}
                    </p>
                    {situacao?.detalhe && (
                      <p className="text-xs text-muted-foreground">{situacao.detalhe}</p>
                    )}
                    <StickerButton asChild tone="ghost" size="sm" className="w-full gap-1">
                      <Link href="/assinaturas">Gerenciar <ArrowRight className="h-3 w-3" /></Link>
                    </StickerButton>
                  </div>
                )}
              </CardContent>
            </StitchedCard>
          </motion.div>
        )}

        {/* --- saldo designer card --- */}
        {podeVerFinanceiro(usuario) && usuario.tipo !== 'CLIENTE' && (
          <motion.div className="lg:col-span-7" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.22 }}>
            <StitchedCard className="bg-mint-soft/40">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2.5 font-display text-lg">
                  <span className="grid size-9 place-items-center rounded-full bg-mint-soft shadow-sticker-sm">
                    <Wallet className="h-4.5 w-4.5" />
                  </span>
                  Saldo
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {!saldo ? (
                  <div className="flex justify-center py-2">
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  </div>
                ) : (
                  <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
                    <div>
                      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Disponível</p>
                      <p className="font-display text-3xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {saldo.saldoFormatado}
                      </p>
                    </div>
                    <div className="flex gap-6 text-xs text-muted-foreground">
                      <div>
                        <p className="text-[10px] uppercase tracking-wide">Recebido</p>
                        <p className="text-sm font-bold text-foreground">{saldo.totalRecebidoFormatado}</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-wide">Sacado</p>
                        <p className="text-sm font-bold text-foreground">{saldo.totalSacadoFormatado}</p>
                      </div>
                    </div>
                    <StickerButton asChild tone="mint" size="sm" className="ml-auto gap-1">
                      <Link href="/saques">
                        <ArrowDownToLine className="h-3.5 w-3.5" />
                        Sacar
                      </Link>
                    </StickerButton>
                  </div>
                )}
              </CardContent>
            </StitchedCard>
          </motion.div>
        )}

        {usuario.tipo === 'DESIGNER' && user?.tipo === 'DESIGNER' && !user.impersonacao && (
          <MercadoPagoCard key={usuario.id} />
        )}

        <StitchedCard className={usuario.tipo === 'CLIENTE' ? 'lg:col-span-12' : 'lg:col-span-5'}>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2.5 font-display text-lg sm:text-xl">
              <span className="grid size-9 place-items-center rounded-full bg-butter-soft shadow-sticker-sm">
                <Lock className="h-4.5 w-4.5" />
              </span>
              Segurança
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`grid gap-3 ${usuario.tipo === 'CLIENTE' ? 'sm:grid-cols-2' : ''}`}>
              <StickerButton tone="ghost" className="w-full justify-start" asChild>
                <a href="/recuperar"><Lock className="mr-2 h-4 w-4" />Alterar senha</a>
              </StickerButton>
              <StickerButton tone="ghost" className="w-full justify-start" disabled>
                <Download className="mr-2 h-4 w-4" />
                Exportar dados
                <span className="ml-auto rounded-full bg-butter-soft px-2 py-0.5 text-xs font-bold">em breve</span>
              </StickerButton>
            </div>
          </CardContent>
        </StitchedCard>

        {/* Dado fiscal é identidade, só que a identidade que uma cobrança
            precisa — fecha a grade ao lado da segurança no perfil admin. */}
        <AdminOnly>
          <div className="lg:col-span-7">
            <DadosFiscaisCard />
          </div>
        </AdminOnly>
      </div>
    </FadeIn>
  )
}
