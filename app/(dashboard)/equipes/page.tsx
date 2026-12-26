'use client'

import PageShell from "@/components/layout/PageShell";
import PageHeader from "@/components/layout/PageHeader";
import EmptyState from "@/components/molecules/EmptyState";
import StickerButton from '@/components/atoms/StickerButton'
import StitchedCard from '@/components/atoms/StitchedCard'
import StitchedInput from '@/components/atoms/StitchedInput'
import Sparkle from '@/components/atoms/Sparkle'
import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Users2, Plus, Loader2, UserCheck, FolderOpen, ChevronRight, Trash2, AlertCircle, Heart } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { equipesApi, oQueSePerdeAoExcluir, type Equipe } from '@/lib/equipes'
import { useAuth } from '@/contexts/AuthContext'

// Gera slug a partir do nome
function toSlug(s: string) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/*
 * As duas juntas, sempre — exceção pedida para esta tela.
 *
 * Normalmente a mascote troca com o tema (Winkie no claro, Abigail no
 * escuro, via átomo Mascot). Equipes é sobre trabalhar junto, então aqui
 * as duas aparecem lado a lado nos dois temas: adesivos sobrepostos, com
 * contorno branco (drop-shadow em cruz) para lerem como sticker colado
 * tanto no papel claro quanto no ameixa do escuro.
 */
const CONTORNO_ADESIVO =
  'drop-shadow(2px 0 0 #fff) drop-shadow(-2px 0 0 #fff) drop-shadow(0 2px 0 #fff) drop-shadow(0 -2px 0 #fff) drop-shadow(0 8px 14px rgb(155 126 217 / 35%))'

function WinkieEAbigail() {
  return (
    <div aria-hidden className="relative shrink-0 select-none pb-3">
      <div className="flex items-end">
        <Image
          src="/winkie-oi.webp"
          alt=""
          width={104}
          height={104}
          className="relative z-0 h-auto w-20 -rotate-3 sm:w-[104px]"
          style={{ filter: CONTORNO_ADESIVO }}
        />
        <Image
          src="/abigail-oi.webp"
          alt=""
          width={104}
          height={104}
          className="relative z-10 -ml-7 h-auto w-20 rotate-3 sm:-ml-9 sm:w-[104px]"
          style={{ filter: CONTORNO_ADESIVO }}
        />
      </div>
      <Heart className="absolute -top-1 left-1/2 z-20 size-5 -translate-x-1/2 fill-pink-deep text-pink-deep drop-shadow-[0_2px_4px_rgb(255_126_182/50%)]" />
      <Sparkle className="absolute -left-2 top-3 z-20 size-4" />
      <Sparkle className="absolute -right-2 top-6 z-20 size-3" />
      <Badge
        variant="pink"
        className="absolute -bottom-0.5 left-1/2 z-20 -translate-x-1/2 -rotate-2 whitespace-nowrap"
      >
        Winkie ♡ Abigail
      </Badge>
    </div>
  )
}

function CriarEquipeModal({
  open,
  onOpenChange,
  onSuccess,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  onSuccess: (e: Equipe) => void
}) {
  const [nome, setNome] = useState('')
  const [slug, setSlug] = useState('')
  const [slugEditado, setSlugEditado] = useState(false)
  const [enviando, setEnviando] = useState(false)

  const handleNome = (v: string) => {
    setNome(v)
    if (!slugEditado) setSlug(toSlug(v))
  }

  const handleSlug = (v: string) => {
    setSlug(v.toLowerCase().replace(/[^a-z0-9-]/g, ''))
    setSlugEditado(true)
  }

  const handleClose = (v: boolean) => {
    if (!v) { setNome(''); setSlug(''); setSlugEditado(false) }
    onOpenChange(v)
  }

  const handleSubmit = async () => {
    if (!nome.trim() || !slug.trim()) return
    setEnviando(true)
    try {
      const equipe = await equipesApi.criar(nome.trim(), slug.trim())
      toast.success('Equipe criada!')
      onSuccess(equipe)
      handleClose(false)
    } catch (e: any) {
      toast.error(e?.message ?? 'Erro ao criar equipe')
    } finally {
      setEnviando(false)
    }
  }

  const valido = nome.trim().length >= 2 && nome.trim().length <= 100 && slug.length >= 2 && slug.length <= 50 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="stitched rounded-[var(--radius)] sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2.5 font-display">
            <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-2xl bg-pink-soft text-pink-deep shadow-sticker-sm">
              <Users2 className="h-5 w-5" />
            </span>
            Nova equipe
          </DialogTitle>
          <DialogDescription>Dê um nome à equipe. Depois você convida as pessoas e vincula projetos.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="equipe-nome">Nome</Label>
            <StitchedInput
              id="equipe-nome"
              placeholder="Minha Equipe"
              value={nome}
              onChange={(e) => handleNome(e.target.value)}
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="equipe-slug">Slug <span className="text-muted-foreground font-normal">(URL amigável)</span></Label>
            <div className="flex h-11 items-center rounded-2xl border-2 border-lilac bg-paper px-4 text-sm font-semibold focus-within:border-lilac-deep focus-within:ring-[3px] focus-within:ring-ring/50">
              <span className="text-muted-foreground select-none pr-1">equipes/</span>
              <input
                id="equipe-slug"
                className="min-w-0 flex-1 bg-transparent py-2 outline-none placeholder:text-muted-foreground"
                value={slug}
                onChange={(e) => handleSlug(e.target.value)}
                placeholder="minha-equipe"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              De 2 a 50 caracteres: letras minúsculas, números e hífens.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-3 pt-2">
          <StickerButton tone="ghost" onClick={() => handleClose(false)}>Cancelar</StickerButton>
          <StickerButton tone="mint" onClick={handleSubmit} disabled={!valido || enviando}>
            {enviando && <Loader2 className="h-4 w-4 animate-spin" />}
            Criar equipe
          </StickerButton>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function EquipeCard({
  equipe,
  index,
  onDelete,
  isOwner,
}: {
  equipe: Equipe
  index: number
  onDelete: (id: string) => void
  isOwner: boolean
}) {
  const [deletando, setDeletando] = useState(false)
  const [confirmar, setConfirmar] = useState(false)

  const handleDelete = async () => {
    setDeletando(true)
    try {
      await equipesApi.deletar(equipe.id)
      toast.success('Equipe excluída')
      onDelete(equipe.id)
    } catch (err: any) {
      toast.error(err?.message ?? 'Erro ao excluir equipe')
    } finally {
      setDeletando(false)
      setConfirmar(false)
    }
  }

  const membros = equipe._count?.membros ?? 0
  const projetos = equipe._count?.projetos ?? 0

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05, type: 'spring', stiffness: 280, damping: 24 }}
      /*
       * O cartão inteiro era um `<Link>` com o botão de excluir dentro dele.
       * Botão dentro de âncora é HTML inválido, e só não quebrava porque o
       * clique chamava `preventDefault`. Agora o link envolve o que leva à
       * equipe, e o botão fica ao lado — cada um respondendo por si.
       */
      className="group relative"
    >
      {/* Washi só no primeiro cartão: um destaque por tela (DESIGN.md). */}
      <StitchedCard
        washi={index === 0}
        className="card-interativo flex-row flex-wrap items-center gap-3 px-5 py-5 sm:flex-nowrap sm:px-6"
      >
      <Link href={`/equipes/${equipe.id}`} className="flex min-w-0 flex-1 items-center gap-3.5 max-sm:basis-full">
        <div aria-hidden className="grid size-12 shrink-0 -rotate-3 place-items-center rounded-2xl bg-pink-soft text-pink-deep shadow-sticker-sm transition-transform group-hover:rotate-3">
          <Users2 className="h-6 w-6" />
        </div>
        <div className="min-w-0">
          <p className="truncate font-display text-lg font-semibold leading-tight">{equipe.nome}</p>
          <p className="truncate text-xs font-semibold text-muted-foreground">/{equipe.slug}</p>
        </div>
      </Link>

      <div className="flex flex-wrap items-center gap-2 pl-[60px] sm:shrink-0 sm:pl-0">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="mint" title={`${membros} ${membros === 1 ? 'membro' : 'membros'}`}>
            <UserCheck aria-hidden />
            {membros}
            <span className="sr-only sm:not-sr-only">{membros === 1 ? 'membro' : 'membros'}</span>
          </Badge>
          <Badge variant="lilac" title={`${projetos} ${projetos === 1 ? 'projeto' : 'projetos'}`}>
            <FolderOpen aria-hidden />
            {projetos}
            <span className="sr-only sm:not-sr-only">{projetos === 1 ? 'projeto' : 'projetos'}</span>
          </Badge>
        </div>
        {isOwner && (
          <button
            onClick={() => setConfirmar(true)}
            disabled={deletando}
            className="acoes-hover grid size-9 shrink-0 place-items-center rounded-full bg-pink-soft/70 text-muted-foreground transition-colors hover:bg-pink-soft hover:text-destructive focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            aria-label={`Excluir equipe ${equipe.nome}`}
          >
            {deletando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
          </button>
        )}
        <span aria-hidden className="acoes-hover grid size-9 shrink-0 place-items-center rounded-full bg-lilac-soft text-lilac-deep shadow-sticker-sm">
          <ChevronRight className="h-4 w-4" />
        </span>
      </div>
      </StitchedCard>

      {/*
       * Era um `confirm()` do navegador dizendo só "Esta ação é irreversível".
       * Os dois números que ele omitia estão desenhados a três centímetros do
       * botão: conferido no app, excluir uma equipe com 1 membro e 1 projeto
       * apaga o membro e devolve o projeto para fora de qualquer equipe, sem
       * dizer nada.
       */}
      <AlertDialog open={confirmar} onOpenChange={setConfirmar}>
        <AlertDialogContent className="stitched rounded-[var(--radius)]">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Excluir &ldquo;{equipe.nome}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              {oQueSePerdeAoExcluir(membros, projetos)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-3">
            <AlertDialogCancel className="border-transparent bg-card font-display font-semibold shadow-[0_0_0_3px_var(--lilac-soft),0_6px_16px_rgb(155_126_217/16%)] hover:bg-card">
              Manter equipe
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-pink-soft font-display font-semibold text-destructive shadow-sticker-sm hover:bg-pink hover:text-destructive"
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </motion.div>
  )
}

export default function EquipesPage() {
  const { user } = useAuth()
  const [equipes, setEquipes] = useState<Equipe[]>([])
  const [erro, setErro] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)

  /*
   * Falha de carga precisa aparecer COMO falha.
   *
   * O `catch` só levantava um toast e deixava a lista vazia — e lista vazia
   * desenha "Nenhuma equipe ainda. Crie uma equipe para começar a colaborar",
   * com botão de criar. Uma oscilação de rede dizia a quem tem cinco equipes
   * que ele não tem nenhuma, e o convidava a criar a sexta.
   */
  const carregar = () => {
    setLoading(true)
    setErro(null)
    equipesApi
      .listar()
      .then(setEquipes)
      .catch((e: any) => setErro(e?.message ?? 'Não foi possível carregar suas equipes.'))
      .finally(() => setLoading(false))
  }

  useEffect(carregar, [])

  return (
    <PageShell>
      {/*
        Cabeçalho em card costurado para as duas caberem juntas à direita:
        título e apoio à esquerda, Winkie + Abigail (sempre as duas, nos
        dois temas) e o botão de criar à direita. No telefone as ações
        descem inteiras para baixo do título, sem espremer a frase.
      */}
      <StitchedCard className="paper-grid gap-0 bg-lilac-soft/40 px-5 py-5 sm:px-7">
        <PageHeader
          title="Equipes"
          description="Reúna as pessoas que trabalham com você e organize os projetos da equipe."
          actions={
            <div className="flex w-full flex-wrap items-center justify-between gap-x-5 gap-y-3 sm:w-auto sm:justify-end">
              <WinkieEAbigail />
              <StickerButton
                tone="lilac"
                onClick={() => setModalOpen(true)}
                className="shrink-0"
              >
                <Plus className="h-4 w-4" />
                Nova equipe
              </StickerButton>
            </div>
          }
        />
      </StitchedCard>

      {/*
        * Duas estatísticas viraram uma.
        *
        * "Equipes: 3" ficava logo acima de uma lista com três linhas — contar
        * para a pessoa o que ela consegue contar sozinha é ruído com moldura.
        * "Projetos vinculados" é o único número que a lista não entrega de
        * imediato, porque está espalhado por todos os cartões.
        */}
      {!loading && !erro && equipes.length > 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.08 }}
        >
          <StitchedCard className="flex-row items-center gap-3 bg-mint-soft/60 px-5 py-3.5">
            <span aria-hidden className="grid size-9 shrink-0 -rotate-3 place-items-center rounded-xl bg-mint text-[#166b4d] shadow-sticker-sm dark:text-[#c9f5e3]">
              <FolderOpen className="h-4 w-4" />
            </span>
            <p className="text-sm font-semibold text-muted-foreground">
              <strong className="font-display text-base font-semibold text-foreground">
                {equipes.reduce((acc, e) => acc + (e._count?.projetos ?? 0), 0)}
              </strong>{' '}
              {equipes.reduce((acc, e) => acc + (e._count?.projetos ?? 0), 0) === 1
                ? 'projeto compartilhado'
                : 'projetos compartilhados'}{' '}
              {equipes.length === 1 ? 'nesta equipe' : `entre suas ${equipes.length} equipes`}.
            </p>
          </StitchedCard>
        </motion.div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-[var(--radius)] border border-border bg-lilac-soft/50" />
          ))}
        </div>
      ) : erro ? (
        /* Falha é falha, e não "você não tem equipes" — por isso aqui não
           entra a mascote dormindo do estado vazio, e sim o alerta. */
        <StitchedCard className="items-center gap-3 bg-butter-soft/50 px-6 py-10 text-center">
          <span aria-hidden className="grid size-14 place-items-center rounded-2xl bg-butter text-[#7a5510] shadow-sticker-sm dark:text-[#ffe9b0]">
            <AlertCircle className="size-6" />
          </span>
          <h3 className="font-display text-xl font-semibold">Não foi possível carregar suas equipes</h3>
          <p className="max-w-md text-sm font-semibold text-muted-foreground">{erro}</p>
          <StickerButton tone="ghost" className="mt-2" onClick={carregar}>
            Tentar de novo
          </StickerButton>
        </StitchedCard>
      ) : equipes.length === 0 ? (
        <EmptyState
          title="Nenhuma equipe ainda"
          description="Crie uma equipe, convide participantes e vincule os projetos em que vão trabalhar."
          actionLabel="Criar primeira equipe"
          onAction={() => setModalOpen(true)}
        />
      ) : (
        <AnimatePresence mode="popLayout">
          <div className="space-y-3">
            {equipes.map((e, i) => (
              <EquipeCard
                key={e.id}
                equipe={e}
                index={i}
                isOwner={e.donoPrincipalId === user?.id}
                onDelete={(id) => setEquipes((prev) => prev.filter((x) => x.id !== id))}
              />
            ))}
          </div>
        </AnimatePresence>
      )}

      <CriarEquipeModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        onSuccess={(e) => setEquipes((prev) => [e, ...prev])}
      />
    </PageShell>
  )
}
