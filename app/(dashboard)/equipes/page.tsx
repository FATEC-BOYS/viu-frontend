'use client'

import EmptyState from "@/components/layout/EmptyState";
import { FadeIn } from "@/components/layout/Motion";
import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Users2, Plus, Loader2, UserCheck, FolderOpen, ChevronRight, Trash2, AlertCircle } from 'lucide-react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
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
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users2 className="h-5 w-5 text-primary" />
            Nova equipe
          </DialogTitle>
          <DialogDescription>Dê um nome à equipe. Depois você convida as pessoas e vincula projetos.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="equipe-nome">Nome</Label>
            <Input
              id="equipe-nome"
              placeholder="Minha Equipe"
              value={nome}
              onChange={(e) => handleNome(e.target.value)}
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="equipe-slug">Slug <span className="text-muted-foreground font-normal">(URL amigável)</span></Label>
            <div className="flex items-center rounded-md border bg-muted/40 px-3 text-sm">
              <span className="text-muted-foreground select-none pr-1">equipes/</span>
              <input
                id="equipe-slug"
                className="flex-1 bg-transparent py-2 outline-none"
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

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => handleClose(false)}>Cancelar</Button>
          <Button onClick={handleSubmit} disabled={!valido || enviando}>
            {enviando && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Criar equipe
          </Button>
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
      className="group relative flex items-center gap-2 rounded-xl border bg-card p-5 shadow-sm card-interativo"
    >
      <Link href={`/equipes/${equipe.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
          <Users2 className="h-5 w-5 text-primary" />
        </div>
        <div className="min-w-0">
          <p className="truncate font-semibold">{equipe.nome}</p>
          <p className="truncate text-xs text-muted-foreground">/{equipe.slug}</p>
        </div>
      </Link>

      <div className="flex shrink-0 items-center gap-2">
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1" title={`${membros} ${membros === 1 ? 'membro' : 'membros'}`}>
            <UserCheck className="h-3.5 w-3.5" />
            {membros}
          </span>
          <span className="flex items-center gap-1" title={`${projetos} ${projetos === 1 ? 'projeto' : 'projetos'}`}>
            <FolderOpen className="h-3.5 w-3.5" />
            {projetos}
          </span>
        </div>
        {isOwner && (
          <button
            onClick={() => setConfirmar(true)}
            disabled={deletando}
            className="acoes-hover rounded p-1 text-muted-foreground hover:text-destructive"
            aria-label={`Excluir equipe ${equipe.nome}`}
          >
            {deletando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
          </button>
        )}
        <ChevronRight aria-hidden className="acoes-hover h-4 w-4 text-muted-foreground" />
      </div>

      {/*
       * Era um `confirm()` do navegador dizendo só "Esta ação é irreversível".
       * Os dois números que ele omitia estão desenhados a três centímetros do
       * botão: conferido no app, excluir uma equipe com 1 membro e 1 projeto
       * apaga o membro e devolve o projeto para fora de qualquer equipe, sem
       * dizer nada.
       */}
      <AlertDialog open={confirmar} onOpenChange={setConfirmar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir &ldquo;{equipe.nome}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              {oQueSePerdeAoExcluir(membros, projetos)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Manter equipe</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Excluir</AlertDialogAction>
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
    <FadeIn className="mx-auto w-full max-w-7xl p-6 space-y-6">
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 28 }}
        /* Empilha no telefone: lado a lado, o botão come a largura e a frase
           de apoio desce em coluna de três palavras. Cabe, então o detector de
           transbordo não acusa — mas ninguém lê. */
        className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"
      >
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
              <Users2 className="h-5 w-5 text-primary" />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight">Equipes</h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Reúna as pessoas que trabalham com você e organize os projetos da equipe.
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)} className="w-full sm:w-auto sm:shrink-0">
          <Plus className="mr-2 h-4 w-4" />
          Nova equipe
        </Button>
      </motion.div>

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
          className="rounded-xl border bg-card px-4 py-3"
        >
          <p className="text-sm text-muted-foreground">
            <strong className="font-semibold text-foreground">
              {equipes.reduce((acc, e) => acc + (e._count?.projetos ?? 0), 0)}
            </strong>{' '}
            {equipes.reduce((acc, e) => acc + (e._count?.projetos ?? 0), 0) === 1
              ? 'projeto compartilhado'
              : 'projetos compartilhados'}{' '}
            {equipes.length === 1 ? 'nesta equipe' : `entre suas ${equipes.length} equipes`}.
          </p>
        </motion.div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 rounded-xl border bg-muted/30 animate-pulse" />
          ))}
        </div>
      ) : erro ? (
        /* Falha é falha, e não "você não tem equipes". */
        <EmptyState
          icon={AlertCircle}
          title="Não foi possível carregar suas equipes"
          description={erro}
          actionLabel="Tentar de novo"
          onAction={carregar}
        />
      ) : equipes.length === 0 ? (
        <EmptyState
          icon={Users2}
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
    </FadeIn>
  )
}
