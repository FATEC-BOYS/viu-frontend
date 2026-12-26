"use client";

import { FadeIn } from "@/components/layout/Motion";
import { diasAte } from '@/lib/diaDeCalendario';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { podeMexerNoProjeto, podeCriarProjeto } from "@/lib/permissoesDoProjeto";
import { motivoDaRecusa } from "@/lib/transicoesDoProjeto";
import { rotuloColunaDoProjeto } from "@/lib/rotulos";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import Sparkle from "@/components/atoms/Sparkle";
import StickerButton from "@/components/atoms/StickerButton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Plus, Loader2, FolderOpen } from "lucide-react";
import EmptyState from "@/components/layout/EmptyState";
import ProjetosDoCliente from "@/components/projetos/ProjetosDoCliente";
import ProjetoModal from "@/components/projetos/ProjetoModal";
import { toast } from "sonner";
import {
  type Projeto,
  type ProjetoInput,
  type ProjetoStatus,
  listAllProjetos,
  createProjeto,
  updateProjeto,
  deleteProjeto,
  formatBRLFromCents,
} from "@/lib/projects";

import SkeletonCard from "@/components/projetos/SkeletonCard";
import ProjectCard from "@/components/projetos/ProjectCard";
import BoardView from "@/components/projetos/BoardView";
import CalendarView from "@/components/projetos/CalendarView";
import FilterChips from "@/components/projetos/FilterChips";
import {
  parseMode, parseStatusFiltro, parsePrazoPreset, parseOrdem, parseAscendente,
  queryDosFiltros,
  type Mode, type StatusFiltro, type PrazoPreset, type OrdemProjeto,
} from "@/components/projetos/types";

const LOADER_LINES = ["Carregando projetos…", "Buscando seus projetos…", "Aguarde enquanto os projetos carregam…", "Ainda carregando projetos…"];

type ProjetoInitial = {
  id: string; nome: string; descricao?: string | null;
  status: ProjetoStatus;
  orcamento: number; prazo?: string | null; cliente_id?: string | null;
  equipe_id?: string | null;
};

function ProjetosPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();

  /*
   * As duas regras vêm de `lib/permissoesDoProjeto`, e não daqui.
   *
   * Elas nasceram espalhadas — uma na tela do projeto, outra aqui — e já
   * divergiam: esta abria exceção para ADMIN e aquela não, então o admin via
   * "Editar" num lugar e não no outro. Duas cópias da mesma verdade divergem.
   */
  const podeMexer = (p: Projeto) => podeMexerNoProjeto(user, p);
  const podeCriar = podeCriarProjeto(user);

  // data
  const [rows, setRows] = useState<Projeto[]>([]);
  const [filtered, setFiltered] = useState<Projeto[]>([]);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loaderLine, setLoaderLine] = useState(LOADER_LINES[0]);
  const [error, setError] = useState<string | null>(null);

  // ui
  const [mode, setMode] = useState<Mode>(parseMode(searchParams.get("view")));
  const [openModal, setOpenModal] = useState(false);
  const [editing, setEditing] = useState<Projeto | null>(null);

  /*
   * Uma porta só para o modal de criação.
   *
   * O modal tem quatro entradas — o botão do cabeçalho, `?novo=1` na URL, a
   * ação do estado vazio e o "+" do calendário — e a regra de quem pode abrir
   * mora aqui, uma vez. Trancar uma entrada deixaria três abertas, e a pessoa
   * só descobriria no "Salvar", com a recusa do servidor.
   */
  const abrirCriacao = useCallback(() => {
    if (!podeCriar) return;
    setEditing(null);
    setOpenModal(true);
  }, [podeCriar]);

  /**
   * `?novo=1` abre o modal de criação direto. Mesma história de /clientes:
   * `/projetos/novo` caía na rota `[id]` e virava erro de projeto inexistente.
   */
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('novo') === '1') {
      abrirCriacao();
    }
  }, [abrirCriacao]);

  /*
   * Filtros — TODOS vêm da URL, e todos voltam para ela.
   *
   * O comentário aqui dizia que o estado inicial vem da URL "para que voltar
   * do detalhe de um projeto não jogue a pessoa de volta na lista crua". A
   * intenção estava certa; a execução guardava metade: busca, status e
   * visualização iam para a URL, e prazo, cliente e ordenação ficavam só na
   * memória do componente.
   *
   * Então filtrar por um cliente, abrir um projeto e voltar devolvia a lista
   * inteira — exatamente o que a linha acima prometia evitar. E como o efeito
   * de sincronia monta a query do zero, um endereço com `?cliente=…` era
   * APAGADO na montagem: a URL não só esquecia o filtro, ela o removia de um
   * link que alguém tinha mandado.
   */
  const [searchTerm, setSearchTerm] = useState(searchParams.get("q") ?? "");
  const [statusFilter, setStatusFilter] = useState<StatusFiltro>(
    parseStatusFiltro(searchParams.get("status")),
  );
  const [prazoPreset, setPrazoPreset] = useState<PrazoPreset>(
    parsePrazoPreset(searchParams.get("prazo")),
  );
  const [clienteFilter, setClienteFilter] = useState<string | "todos">(
    searchParams.get("cliente") ?? "todos",
  );
  const [orderBy, setOrderBy] = useState<OrdemProjeto>(parseOrdem(searchParams.get("ordem")));
  const [ascending, setAscending] = useState(parseAscendente(searchParams.get("asc")));

  // Espelha filtros e visualização na URL. `replace` em vez de `push`: o
  // histórico do navegador é para navegação, não para cada tecla digitada.
  const primeiraSincronizacao = useRef(true);
  useEffect(() => {
    const query = queryDosFiltros({
      busca: searchTerm,
      status: statusFilter,
      prazo: prazoPreset,
      cliente: clienteFilter,
      ordem: orderBy,
      ascendente: ascending,
      modo: mode,
    });

    const destino = query ? `/projetos?${query}` : "/projetos";
    const atual = `${window.location.pathname}${window.location.search}`;

    if (primeiraSincronizacao.current) {
      primeiraSincronizacao.current = false;
      if (destino === atual) return;
    }
    if (destino !== atual) router.replace(destino, { scroll: false });
  }, [searchTerm, statusFilter, prazoPreset, clienteFilter, orderBy, ascending, mode, router]);

  // loader frases
  useEffect(() => {
    if (!loading) return;
    const id = setInterval(() => {
      setLoaderLine((prev) => LOADER_LINES[(LOADER_LINES.indexOf(prev) + 1) % LOADER_LINES.length]);
    }, 1600);
    return () => clearInterval(id);
  }, [loading]);

  /*
   * `reload` roda uma vez só, na montagem — e mandava `searchTerm` e
   * `statusFilter` junto. Abrindo /projetos?q=algo, o termo já estava no estado
   * inicial (lido da URL), então a busca ia para o servidor e `rows` nascia
   * cortado. Como não há refetch quando o filtro muda, limpar a busca filtrava
   * uma lista que já vinha vazia: a tela ficava permanentemente sem projetos
   * até um F5. O mesmo valia para /projetos?status=…
   *
   * O filtro que funciona é o client-side logo abaixo, que reage a todos os
   * critérios. Este aqui só precisa trazer a lista inteira — `listAllProjetos`
   * já pagina tudo — e deixar a filtragem em um lugar só.
   */
  const reload = async () => {
    setLoading(true);
    try {
      const rows = await listAllProjetos();
      setRows(rows);
      setError(null);
    } catch (e: any) {
      setError(e?.message ?? "Erro ao carregar projetos");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { reload(); /* eslint-disable-next-line */ }, []);

  // filtros client-side
  useEffect(() => {
    let f = rows;

    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      f = f.filter(p =>
        p.nome.toLowerCase().includes(q) ||
        (p.descricao ?? "").toLowerCase().includes(q) ||
        p.designer?.nome.toLowerCase().includes(q) ||
        p.cliente?.nome.toLowerCase().includes(q));
    }
    if (statusFilter !== "todos") f = f.filter(p => p.status === statusFilter);
    if (prazoPreset !== "todos") {
      // Em dias de calendário: `new Date(prazo).getTime()` resolvia a data no
      // fuso de quem olha, e um projeto que vence no limite entrava ou saía do
      // filtro por causa das três horas de diferença.
      const days = Number(prazoPreset);
      f = f.filter(p => (p.prazo ? diasAte(p.prazo) <= days : false));
    }
    if (clienteFilter !== "todos") f = f.filter(p => p.cliente?.id === clienteFilter);

    const sorted = [...f].sort((a, b) => {
      if (orderBy === "nome") return a.nome.localeCompare(b.nome) * (ascending ? 1 : -1);
      if (orderBy === "prazo") {
        const at = a.prazo ? new Date(a.prazo).getTime() : Number.POSITIVE_INFINITY;
        const bt = b.prazo ? new Date(b.prazo).getTime() : Number.POSITIVE_INFINITY;
        return (at - bt) * (ascending ? 1 : -1);
      }
      const at = new Date(a.criado_em).getTime();
      const bt = new Date(b.criado_em).getTime();
      return (bt - at) * (ascending ? -1 : 1);
    });
    setFiltered(sorted);
  }, [rows, searchTerm, statusFilter, prazoPreset, clienteFilter, orderBy, ascending]);

  /*
   * A contagem do topo precisa falar do que está na tela.
   *
   * Ela era `rows.length` — o total carregado — enquanto a grade desenha
   * `filtered`. Filtrando por "Concluído" num seed de três projetos, o
   * cabeçalho dizia "3 projetos" sobre UM cartão. Não é arredondamento: são
   * dois conjuntos diferentes com o mesmo rótulo, e o número maior é o que
   * fica em destaque ao lado do título.
   *
   * Com filtro, "1 de 3": o que você está vendo, e de quanto. Sem filtro, o
   * total sozinho — "3 de 3" seria ruído.
   *
   * Os outros três campos saíram: `emAndamento`, `concluidos` e `pausados`
   * não eram lidos em lugar nenhum desta tela.
   */
  const total = rows.length;
  const visiveis = filtered.length;

  // CRUD
  const onCreate = async (values: ProjetoInput & { skipBriefingEval?: boolean }) => {
    setBusy(true);
    try {
      const novo = await createProjeto(values);
      setRows((prev) => [novo, ...prev]);
      toast.success("Projeto criado. Bora brilhar ✨");
      setOpenModal(false);
    } catch (e: any) {
      // 422 briefing eval errors are handled by the modal — propagate without toast
      if ((e as any)?.status === 422) throw e;
      toast.error(e?.message ?? "Erro ao criar projeto"); throw e;
    } finally { setBusy(false); }
  };
  const onUpdate = async (values: ProjetoInput) => {
    if (!editing) return;
    setBusy(true);
    try {
      const atualizado = await updateProjeto(editing.id, values);
      setRows((prev) => prev.map((p) => (p.id === atualizado.id ? atualizado : p)));
      setEditing(null);
      toast.success("Projeto atualizado!");
      setOpenModal(false);
    } catch (e: any) {
      toast.error(e?.message ?? "Erro ao atualizar projeto"); throw e;
    } finally { setBusy(false); }
  };
  const onDelete = async (id: string) => {
    if (!confirm("Jogar fora? Tem certeza? Ainda dá tempo de desfazer…")) return;
    setBusy(true);
    try {
      const [artesRes, tarefasRes] = await Promise.all([
        api.get<{ pagination: { total: number } }>(`/artes?projetoId=${id}&limit=1`),
        api.get<{ pagination: { total: number } }>(`/tarefas?projetoId=${id}&limit=1`),
      ]);
      const artesCount = artesRes.pagination?.total ?? 0;
      const tarefasCount = tarefasRes.pagination?.total ?? 0;
      if (artesCount > 0 || tarefasCount > 0) {
        toast.error("Não é possível excluir: existem artes e/ou tarefas vinculadas."); return;
      }
      setRows((prev) => prev.filter((p) => p.id !== id));
      await deleteProjeto(id);
      toast.success("Projeto excluído!");
    } catch (e: any) {
      // Rollback optimistic remove on failure
      await reload();
      toast.error(e?.message ?? "Erro ao excluir");
    } finally { setBusy(false); }
  };

  function mapProjetoToInitial(p: Projeto | null): ProjetoInitial | null {
    if (!p) return null;
    return {
      id: p.id, nome: p.nome, descricao: p.descricao ?? null,
      status: p.status, orcamento: p.orcamento ?? 0,
      prazo: p.prazo ?? null, cliente_id: p.cliente?.id ?? null,
      equipe_id: p.equipe?.id ?? null,
    };
  }

  // clientes únicos (chip)
  const clientes = useMemo(() => {
    const map = new Map<string, { id: string; nome: string }>();
    rows.forEach((p) => { if (p.cliente) map.set(p.cliente.id, p.cliente); });
    return Array.from(map.values());
  }, [rows]);

  if (loading) {
    return (
      <div className="flex flex-col gap-3 items-center justify-center h-[60vh]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        <p className="ml-2 text-sm text-muted-foreground">{loaderLine}</p>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 w-full max-w-6xl mt-6">
          {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
      </div>
    );
  }
  if (error) {
    return (
      <div className="flex items-center justify-center h-[50vh] text-center">
        <div>
          <p className="text-lg font-medium mb-2">Não foi possível carregar seus projetos.</p>
          <p className="text-muted-foreground mb-6">Tente carregar os projetos novamente.</p>
          <Button onClick={reload}>Recarregar</Button>
        </div>
      </div>
    );
  }

  const empty = filtered.length === 0;
  /*
   * A mesma conjunção de quatro filtros aparecia três vezes no JSX do vazio —
   * uma para escolher o título, outra para o texto, outra para decidir se
   * mostrava o botão. Derivar uma vez deixa claro que são dois vazios
   * diferentes: "não existe projeto" e "o filtro não achou projeto".
   */
  const temFiltroProjeto =
    !!searchTerm || statusFilter !== "todos" || prazoPreset !== "todos" || clienteFilter !== "todos";
  const limparFiltrosProjeto = () => {
    setSearchTerm("");
    setStatusFilter("todos");
    setPrazoPreset("todos");
    setClienteFilter("todos");
  };

  return (
    <FadeIn className="mx-auto w-full max-w-[1440px] space-y-7 p-4 pb-16 sm:p-6 sm:pb-20 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="flex items-center gap-2 font-display text-3xl font-semibold tracking-wide">
            Projetos <Sparkle className="size-5" />
          </h1>
          <Badge variant="lilac">
            {temFiltroProjeto && visiveis !== total
              ? `${visiveis} de ${total}`
              : `${total} ${total === 1 ? "projeto" : "projetos"}`}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-3">
          <Tabs value={mode} onValueChange={(v) => setMode(v as Mode)}>
            <TabsList className="h-auto gap-1 rounded-full border-2 border-dashed border-stitch bg-paper p-1 shadow-sticker-sm">
              {(
                [
                  ["cards", "Cartões"],
                  ["board", "Quadro"],
                  ["calendar", "Calendário"],
                ] as const
              ).map(([valor, rotulo]) => (
                <TabsTrigger
                  key={valor}
                  value={valor}
                  className="rounded-full px-3.5 py-1.5 font-display font-semibold tracking-wide transition-transform data-[state=active]:-rotate-1 data-[state=active]:bg-pink! data-[state=active]:text-[#7a2d52]! data-[state=active]:shadow-sticker-sm dark:data-[state=active]:text-[#5c1f3d]!"
                >
                  {rotulo}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          {/*
            "Novo" é do designer: quem abre trabalho é quem foi contratado, e
            o backend recusa cliente como designer do projeto. Era o botão
            mais chamativo da tela — em laranja, no topo — para quem não
            começa projeto nenhum.
          */}
          {podeCriar && (
            <StickerButton tone="pink" onClick={abrirCriacao} title="Criar projeto">
              <Plus className="h-4 w-4" /> Novo
            </StickerButton>
          )}
        </div>
      </div>

      <p className="text-sm text-muted-foreground">Acompanhe o andamento, as entregas e os prazos de cada projeto.</p>

      {/* Filtros */}
      <FilterChips
        searchTerm={searchTerm} setSearchTerm={setSearchTerm}
        statusFilter={statusFilter} setStatusFilter={setStatusFilter}
        prazoPreset={prazoPreset} setPrazoPreset={setPrazoPreset}
        clienteFilter={clienteFilter} setClienteFilter={setClienteFilter}
        clientes={clientes}
        orderBy={orderBy} setOrderBy={setOrderBy}
        ascending={ascending} setAscending={setAscending}
      />

      {/* Conteúdo por modo */}
      <Tabs value={mode}>
        <TabsContent value="cards" className="mt-0">
          {empty ? (
            temFiltroProjeto ? (
              <EmptyState
                variante="filtro"
                title="Nenhum projeto com esses filtros"
                description="Tente outro termo ou limpe os filtros."
                actionLabel="Limpar filtros"
                onAction={limparFiltrosProjeto}
              />
            ) : (
              <EmptyState
                icon={FolderOpen}
                tom="lavanda"
                title="Nenhum projeto ainda"
                description="Crie um projeto para reunir as artes, os comentários e as aprovações de um cliente."
                actionLabel={podeCriar ? "Criar projeto" : undefined}
                onAction={podeCriar ? abrirCriacao : undefined}
              />
            )
          ) : (
            <div className="grid grid-cols-1 gap-5 pt-2 md:auto-rows-fr md:grid-cols-2 xl:grid-cols-3">
              {filtered.map((p) => (
                <ProjectCard
                  key={p.id}
                  p={p}
                  onEdit={podeMexer(p) ? () => { setEditing(p); setOpenModal(true); } : undefined}
                  onDelete={podeMexer(p) ? () => onDelete(p.id) : undefined}
                  formatBRLFromCents={formatBRLFromCents}
                />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="board" className="mt-0">
          <BoardView
            projects={filtered}
            onMove={async (projectId, from, to) => {
              if (from === to) return;
              /*
               * Arrastar no Board é ESCRITA — `PUT /projetos/:id` com o status
               * novo —, e estava fora da regra que o resto da tela já aplica.
               * Quem não é o designer do projeto via o cartão mudar de coluna,
               * levava 403 e o cartão voltava sozinho: a tela oferecendo o que
               * o servidor recusa, com um passo a mais de confusão.
               */
              const alvo = rows.find((p) => p.id === projectId);
              if (!alvo || !podeMexer(alvo)) {
                toast.error("Mover este projeto é do designer dele.");
                return;
              }

              /*
               * Segunda linha de defesa. O quadro já não deixa soltar o cartão
               * numa coluna impossível, então isto só é alcançado por outro
               * caminho — e aí a recusa precisa dizer o motivo, não "não
               * consegui".
               */
              const recusa = motivoDaRecusa(from, to, rotuloColunaDoProjeto);
              if (recusa) {
                toast.error(recusa);
                return;
              }

              // otimista no estado local
              setRows(prev => prev.map(p => p.id === projectId ? { ...p, status: to } : p));

              try {
                await updateProjeto(projectId, { status: to });
              } catch (e) {
                /*
                 * A mensagem do servidor chega em `e.message` (`erroDeApi`), e
                 * este `catch` a jogava no lixo — o `e` estava ali, sem uso, e
                 * o lint apontava. "Não consegui mover, desfazendo…" é o que
                 * sobra quando ninguém lê o motivo.
                 */
                const motivo = e instanceof Error ? e.message : null;
                toast.error(motivo || "Não consegui mover o projeto.");
                // rollback
                setRows(prev => prev.map(p => p.id === projectId ? { ...p, status: from } : p));
              }
            }}
          />
        </TabsContent>

        <TabsContent value="calendar" className="mt-0">
          <CalendarView projects={filtered} onCreateAtDate={abrirCriacao} />
        </TabsContent>
      </Tabs>

      {/* Modal */}
      <ProjetoModal
        open={openModal}
        onOpenChange={setOpenModal}
        initial={mapProjetoToInitial(editing)}
        onSubmit={editing ? onUpdate : onCreate}
      />
    </FadeIn>
  );
}

/**
 * useSearchParams exige um limite de Suspense para não forçar a rota inteira
 * a renderizar sob demanda.
 */
export default function ProjetosPage() {
  const { user, loading } = useAuth();
  if (loading || !user) return <p className="p-6 text-sm text-muted-foreground">Carregando seus projetos…</p>;
  if (user.tipo === 'CLIENTE') return <ProjetosDoCliente usuarioId={user.id} />;
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Carregando projetos…</div>}>
      <ProjetosPageContent />
    </Suspense>
  );
}
