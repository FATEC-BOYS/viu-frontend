'use client';

import Thumb from "@/components/layout/Thumb";
import EmptyState from "@/components/layout/EmptyState";
import EmptyStateMascote from "@/components/molecules/EmptyState";
import StickerButton from "@/components/atoms/StickerButton";
import WashiTape from "@/components/atoms/WashiTape";
import { FadeIn } from "@/components/layout/Motion";
import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";

import {
  idDoFiltro,
  listArtesOverview,
  listFacetasDeArtes,
  type ArteOverview,
  type ArteStatus,
  type FacetasDeArtes,
  type OrdemDeArtes,
} from "@/lib/artes";
import { ChipOption, ChipPopover } from "@/components/filtros/ChipDeFiltro";
import { listProjetos } from "@/lib/projects";
import { ArteQuickLookSheet } from "@/components/artes/ArteQuickLookSheet";
import { getArtePreviewUrls, getArteDownloadUrl } from "@/lib/storage";
import ArteWizard from "@/components/artes/ArteWizard";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

import {
  Upload, Search, User, Loader2, Eye, Download,
  MessageSquare, CheckCircle2, Clock, XCircle, AlertCircle, Layers3, Filter,
  SlidersHorizontal, ChevronsUpDown, FolderOpen, Users
} from "lucide-react";

/* ===================== Fallback para o Suspense ===================== */
function ArtesPageFallback() {
  return (
    <div className="p-6">
      <div className="flex items-center justify-center h-[40vh] text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin mr-2" />
        Carregando artes...
      </div>
    </div>
  );
}

/* ===================== Helpers URL ===================== */
function useURLHelpers() {
  const router = useRouter();
  const params = useSearchParams();

  const getParam = (key: string, fallback = "") => params.get(key) ?? fallback;

  /*
   * Mexer num filtro volta para a primeira página — senão a pessoa filtra
   * estando na página 3 e recebe uma lista vazia que parece "nada encontrado".
   *
   * Mas a página não podia se apagar a si mesma: `p.delete("page")` rodava em
   * TODA chamada, inclusive na de "Próxima", que é `setParam("page", "2")`.
   * Ela escrevia o 2 e apagava logo em seguida, então os dois botões de
   * paginação não saíam do lugar — e ninguém notava porque a contagem também
   * estava errada e a lista quase nunca passava de uma página.
   */
  const setParam = (key: string, value?: string) => {
    const p = new URLSearchParams(params.toString());
    if (!value || value === "todos" || value === "") p.delete(key);
    else p.set(key, value);
    if (key !== "page") p.delete("page");
    router.push(`?${p.toString()}`);
  };

  const setParams = (next: Record<string, string | undefined>) => {
    const p = new URLSearchParams(params.toString());
    Object.entries(next).forEach(([k, v]) => {
      if (!v || v === "todos" || v === "") p.delete(k);
      else p.set(k, v);
    });
    if (!("page" in next)) p.delete("page");
    router.push(`?${p.toString()}`);
  };

  return { getParam, setParam, setParams, params };
}

/* ===================== Rótulos dos filtros ===================== */
/*
 * Os rótulos ficam aqui porque agora servem a dois lugares: o que se lê no
 * chip fechado ("Status: Aprovado") tem que ser o mesmo que se lê dentro dele.
 * Antes o chip aberto dizia "Aprovado" e o fechado dizia "APROVADO", porque um
 * era texto e o outro era o valor cru do banco.
 */
const STATUS_LABEL: Record<string, string> = {
  todos: "Todos",
  EM_ANALISE: "Em análise",
  APROVADO: "Aprovado",
  REJEITADO: "Ajustes pedidos",
};

const ORDEM_LABEL: Record<OrdemDeArtes, string> = {
  criado_em: "Mais recente",
  nome: "Nome",
  projeto: "Projeto",
  versao: "Versão",
  tamanho: "Tamanho",
};

/* ===================== UI Auxiliares ===================== */
function StatusBadge({ status }: { status: string }) {
  /*
   * Mesmo vocabulário de pill do drawer (#197): manteiga espera, rosa
   * aprovou, lilás pede ajuste. O vermelho "destructive" lia como erro da
   * designer, quando é só o cliente pedindo outra rodada.
   */
  const statusConfig = {
    EM_ANALISE: { label: "Em análise", variant: "butter" as const, icon: Clock },
    APROVADO:   { label: "Aprovado ♡", variant: "pink" as const, icon: CheckCircle2 },
    REJEITADO:  { label: "Ajustes pedidos", variant: "lilac" as const, icon: XCircle },
    REVISAO:    { label: "Em revisão", variant: "sky" as const, icon: Clock },
  };
  const config =
    statusConfig[status as keyof typeof statusConfig] ?? {
      label: status,
      variant: "neutral" as const,
      icon: AlertCircle,
    };
  const Icon = config.icon;
  return (
    <Badge variant={config.variant} className="gap-1">
      <Icon className="h-3 w-3" aria-hidden />
      {config.label}
    </Badge>
  );
}

/**
 * Um par rótulo/valor em que o valor é clicável e cabe no espaço que tem.
 *
 * Existe porque `truncate` num invólucro não corta o texto de um <button>
 * dentro dele: a caixa trata o botão como bloco atômico, some com ele inteiro e
 * deixa só o rótulo. Aqui o rótulo não encolhe (`shrink-0`) e quem trunca é o
 * botão, que é quem tem o texto.
 */
function ValorFiltravel({
  rotulo,
  valor,
  onClick,
}: {
  rotulo: string;
  valor: string | null | undefined;
  onClick: () => void;
}) {
  return (
    <div className="flex min-w-0 items-baseline gap-1">
      <span className="shrink-0 text-muted-foreground">{rotulo}:</span>
      {valor ? (
        <button
          className="min-w-0 truncate font-semibold underline decoration-lilac decoration-2 underline-offset-2 hover:opacity-80"
          title={valor}
          onClick={onClick}
        >
          {valor}
        </button>
      ) : (
        <span className="text-muted-foreground">—</span>
      )}
    </div>
  );
}

function TipoPill({ tipo, onClick }: { tipo: string; onClick?: () => void }) {
  return (
    <button
      className="inline-flex max-w-full items-center truncate rounded-full border border-border bg-lilac-soft/60 px-2.5 py-1 text-xs font-bold text-ink transition hover:bg-lilac-soft"
      onClick={onClick}
    >
      {tipo}
    </button>
  );
}

/* ===================== Card (com Overview) ===================== */
function ArteCard({
  arte,
  onFilter,
  onQuickLook,
}: {
  arte: ArteOverview;
  onFilter: (key: string, value: string) => void;
  onQuickLook: (id: string, tab?: "resumo" | "feedbacks" | "tarefas" | "aprovacoes") => void;
}) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const formatDate = (dateString: string) => new Date(dateString).toLocaleDateString("pt-BR");
  const formatFileSize = (bytes: number) => {
    if (!bytes) return "—";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  useEffect(() => {
    let alive = true;
    getArtePreviewUrls(arte.arquivo).then(({ previewUrl }) => {
      if (alive) setPreviewUrl(previewUrl);
    });
    return () => { alive = false; };
  }, [arte.arquivo]);

  async function handleDownload() {
    try {
      const url = await getArteDownloadUrl(arte.arquivo);
      if (url) window.open(url, "_blank");
    } catch {
      // noop
    }
  }

  return (
    <Card className="group stitched relative flex h-full flex-col overflow-hidden border shadow-card card-interativo">
      {/* Thumb com overlay de status */}
      {/* Canvas da arte é neutro (croma zero): a cor da peça manda. */}
      <div className="relative aspect-video shrink-0 bg-canvas">
        <WashiTape className="-top-2 left-10 h-5 w-16" />
        <Thumb src={previewUrl} alt={arte.nome} sizes="(max-width: 768px) 100vw, 33vw" iconClassName="h-10 w-10" className="bg-canvas" />
        <div className="absolute left-3 top-3">
          <StatusBadge status={arte.status} />
        </div>
        <div className="absolute right-2 bottom-2 acoes-hover">
          <div className="flex gap-1">
            <Button variant="secondary" size="sm" className="rounded-full shadow-sticker-sm" aria-label={`Abrir ${arte.nome}`} onClick={() => onQuickLook(arte.id, "resumo")}>
              <Eye className="h-4 w-4" />
            </Button>
            <Button variant="secondary" size="sm" className="rounded-full shadow-sticker-sm" aria-label={`Baixar ${arte.nome}`} onClick={handleDownload}>
              <Download className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/*
        `min-w-0` no filho direto do CardHeader.

        O CardHeader do shadcn é `grid`, e um item de grade nasce com
        `min-width: auto`: ele se recusa a encolher abaixo do conteúdo. O nome
        da arte então crescia para fora do cartão e o `overflow-hidden` do
        cartão cortava no meio da palavra — "Cartão de Visita TechStar" — sem
        nem reticências, porque o `truncate` nunca chegava a agir.
      */}
      <CardHeader className="min-w-0 pb-2">
        <div className="flex min-w-0 items-center justify-between gap-3">
          <div className="min-w-0">
            <CardTitle className="truncate font-display text-base font-semibold" title={arte.nome}>{arte.nome}</CardTitle>
            <p className="truncate text-xs font-semibold text-muted-foreground">
              v{arte.versao} • {formatFileSize(arte.tamanho)}
            </p>
          </div>
          {arte.tem_aprovacao_aprovada && (
            <Badge variant="pink" className="shrink-0 gap-1">
              <CheckCircle2 className="h-3 w-3" />
              Aprovada
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col pt-0">
        {/*
          O `truncate` estava no invólucro, e o valor dentro de um <button>.

          `text-overflow: ellipsis` só corta o texto do próprio elemento — não
          alcança dentro de um botão, que a caixa trata como bloco atômico. O
          resultado era o rótulo sobreviver e o VALOR sumir inteiro: a tela
          mostrava "Projeto: …" e "Cliente:", que são exatamente os dois campos
          que distinguem uma arte de outra numa lista global. "Autor" escapava
          só porque seu invólucro não tinha `flex-1` e nunca chegava a
          transbordar.

          Agora o `truncate` está no botão, que é quem tem o texto.
        */}
        <div className="flex items-center justify-between gap-2 text-xs">
          {/*
            Mostra o nome, filtra pelo id.

            Estes três atalhos mandavam o NOME como filtro — e o filtro é por
            id. Clicar em "Cliente: Maria Oliveira" num cartão mudava a URL e
            não mudava a lista, do mesmo jeito que o campo lá em cima.
          */}
          <ValorFiltravel
            rotulo="Projeto"
            valor={arte.projeto_nome}
            onClick={() => arte.projeto_id && onFilter("projeto", arte.projeto_id)}
          />
          <span className="shrink-0 text-muted-foreground">{formatDate(arte.criado_em)}</span>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2 text-xs">
          <ValorFiltravel
            rotulo="Cliente"
            valor={arte.cliente_nome}
            onClick={() => arte.cliente_id && onFilter("cliente", arte.cliente_id)}
          />
          <ValorFiltravel
            rotulo="Autor"
            valor={arte.autor_nome}
            onClick={() => arte.autor_id && onFilter("autor", arte.autor_id)}
          />
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 pt-3">
          <TipoPill tipo={arte.tipo} onClick={() => onFilter("tipo", arte.tipo)} />
          <div className="flex items-center gap-3 text-xs">
            {(arte.feedbacks_count ?? 0) > 0 && (
              <button
                className="flex items-center gap-1 rounded-full bg-butter-soft px-2 py-1 font-bold text-ink transition hover:bg-butter"
                aria-label={`${arte.feedbacks_count} feedbacks de ${arte.nome}`}
                onClick={() => onQuickLook(arte.id, "feedbacks")}
              >
                <MessageSquare className="h-3 w-3" />
                {arte.feedbacks_count}
              </button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/* ===================== Página (Inner) ===================== */
function ArtesPageInner() {
  const { getParam, setParam, setParams } = useURLHelpers();
  const { user } = useAuth();
  const router = useRouter();

  /**
   * Muda quando algo fora dos filtros altera a lista — criar uma arte, por
   * exemplo. `router.refresh()` sozinho não servia: a lista é buscada por um
   * efeito que só depende dos filtros, então quem acabava de criar uma arte
   * ficava olhando a lista antiga sem entender se tinha dado certo.
   */
  const [recarregar, setRecarregar] = useState(0);

  // Quick Look
  const [openQL, setOpenQL] = useState(false);
  const [arteQL, setArteQL] = useState<string | null>(null);
  const [defaultTab, setDefaultTab] =
    useState<"resumo" | "feedbacks" | "tarefas" | "aprovacoes">("resumo");
  const openQuickLook = (id: string, tab?: "resumo" | "feedbacks" | "tarefas" | "aprovacoes") => {
    setArteQL(id);
    if (tab) setDefaultTab(tab);
    setOpenQL(true);
  };

  const arteDoLink = getParam("arte", "");
  useEffect(() => {
    if (!arteDoLink) return;
    setArteQL(arteDoLink);
    setDefaultTab("resumo");
    setOpenQL(true);
  }, [arteDoLink]);

  // Filtros URL
  const searchTerm   = getParam("q", "");
  const statusFilter = getParam("status", "todos");
  const tipoFilter   = getParam("tipo", "todos");
  /*
   * Ids, e não nomes. Estes três guardavam o nome ("Maria Oliveira") e o
   * mandavam como filtro — e `listArtesOverview` os descartava, porque o
   * servidor filtra por id. Ficavam três controles que mudavam a URL e não
   * mudavam a lista.
   */
  const projetoFilter= getParam("projeto", "todos");
  const clienteFilter= getParam("cliente", "todos");
  const autorFilter  = getParam("autor", "todos");
  const sortBy       = getParam("orderBy", "criado_em") as OrdemDeArtes;
  const page         = Math.max(1, Number(getParam("page", "1")) || 1);
  const pageSize     = Math.min(96, Math.max(6, Number(getParam("pageSize", "24")) || 24));

  // Dados lista
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<ArteOverview[]>([]);
  const [count, setCount] = useState(0);
  const [porStatus, setPorStatus] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);

  // Debounce search
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current); }, []);

  useEffect(() => {
    setLoading(true);
    setError(null);
    listArtesOverview({
      q: searchTerm,
      status: statusFilter as ArteStatus | "todos",
      tipo: tipoFilter,
      projetoId: projetoFilter === "todos" ? undefined : projetoFilter,
      clienteId: clienteFilter === "todos" ? undefined : clienteFilter,
      autorId: autorFilter === "todos" ? undefined : autorFilter,
      orderBy: sortBy,
      page,
      pageSize,
    })
      .then(({ data, count, porStatus }) => {
        setRows(data);
        setCount(count);
        setPorStatus(porStatus);
      })
      .catch(() => setError("Não foi possível carregar as artes."))
      .finally(() => setLoading(false));
  }, [searchTerm, statusFilter, tipoFilter, projetoFilter, clienteFilter, autorFilter, sortBy, page, pageSize, recarregar]);

  /*
   * As opções de filtro vêm do servidor, e não do resultado que está na tela.
   *
   * Elas eram montadas a partir de `rows` — a página atual, já filtrada — e
   * isso se mordia: escolher um cliente reduzia o resultado, e a lista de
   * clientes passava a ter só ele, então trocar exigia limpar antes. Com
   * filtro sem resultado a lista nascia vazia e o `Select` perdia o valor
   * escolhido: o filtro continuava valendo, invisível.
   *
   * Não dependem dos filtros, só de quem está olhando — por isso uma vez só.
   */
  const [facetas, setFacetas] = useState<FacetasDeArtes>({
    projetos: [], clientes: [], autores: [], tipos: [],
  });
  const [facetasCarregadas, setFacetasCarregadas] = useState(false);
  useEffect(() => {
    listFacetasDeArtes().then((f) => { setFacetas(f); setFacetasCarregadas(true); });
  }, []);

  /*
   * Concilia o que veio na URL com o que existe.
   *
   * A URL é memória de longo prazo — link guardado, link mandado, botão
   * voltar — e estes filtros passaram a guardar id onde guardavam nome. Um
   * endereço de antes traz "Maria Oliveira" onde se espera um id, e mandá-lo
   * como `clienteId` devolveria lista vazia com o chip dizendo "Cliente: —".
   * Pior que o de antes, que ao menos mostrava tudo.
   *
   * Vale para todo valor que não dá para reconhecer, não só para o link
   * antigo: cliente removido, projeto de outra conta, endereço digitado à mão.
   * Reconhecível vira id; irreconhecível some, porque um filtro que não dá
   * para honrar não pode ficar de pé esvaziando a lista em silêncio.
   *
   * Só depois das facetas chegarem: antes disso as listas estão vazias, e
   * conciliar contra o vazio apagaria todo filtro legítimo.
   */
  useEffect(() => {
    if (!facetasCarregadas) return;

    const conserto: Record<string, string | undefined> = {};
    const conciliar = (
      chave: string,
      valor: string,
      opcoes: Array<{ id: string; nome: string }>,
    ) => {
      if (valor === "todos") return;
      const id = idDoFiltro(valor, opcoes);
      if (id !== valor) conserto[chave] = id ?? "todos";
    };

    conciliar("projeto", projetoFilter, facetas.projetos);
    conciliar("cliente", clienteFilter, facetas.clientes);
    conciliar("autor", autorFilter, facetas.autores);
    // Tipo sempre foi o próprio valor, então basta existir.
    if (tipoFilter !== "todos" && !facetas.tipos.includes(tipoFilter)) {
      conserto.tipo = "todos";
    }

    if (Object.keys(conserto).length > 0) setParams(conserto);
    // `setParams` nasce de novo a cada render; incluí-lo aqui seria um laço.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facetasCarregadas, facetas, projetoFilter, clienteFilter, autorFilter, tipoFilter]);

  const nomeDaFaceta = (lista: Array<{ id: string; nome: string }>, id: string) =>
    id === "todos" ? null : (lista.find((x) => x.id === id)?.nome ?? "—");

  /*
   * Os contadores do topo falam do mesmo conjunto que o "N itens" ao lado —
   * o filtrado, não a página.
   *
   * Eram contados a partir de `rows`, as artes desta página. Com uma página só
   * os dois números coincidiam e o erro não aparecia; assim que a paginação
   * passou a funcionar, o cabeçalho passaria a dizer "13 itens" e "4 em
   * análise" sobre as mesmas artes. Quem sabe as contagens é quem fez o filtro.
   */
  const estatisticas = {
    emAnalise: porStatus.EM_ANALISE ?? 0,
    aprovadas: porStatus.APROVADO ?? 0,
    rejeitadas: porStatus.REJEITADO ?? 0,
  };

  // ========= Wizard =========
  const [openWizard, setOpenWizard] = useState(false);
  const [wizardProjectId, setWizardProjectId] = useState<string | null>(null);
  const [projectsForChooser, setProjectsForChooser] = useState<{ id: string; nome: string }[]>([]);
  const [choosingProject, setChoosingProject] = useState(false);

  /**
   * `?novo=1` abre o fluxo de nova arte direto, para quem chega de um atalho
   * de fora — o mesmo que /clientes e /projetos já fazem. Lido depois da
   * montagem: decidir no primeiro render divergiria da hidratação, porque o
   * servidor não vê a URL do navegador.
   */
  useEffect(() => {
    if (getParam("novo") === "1") handleOpenNewArte();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleOpenNewArte() {
    let resolvedProjectId: string | null = null;

    // O filtro já É o id do projeto: antes ele guardava o nome, e isto fazia
    // uma busca por nome para reencontrar o id que a lista de facetas tinha.
    if (projetoFilter && projetoFilter !== "todos") resolvedProjectId = projetoFilter;

    if (!resolvedProjectId) {
      setChoosingProject(true);
      try {
        const { rows } = await listProjetos({ limit: 100 });
        setProjectsForChooser(rows.map((p) => ({ id: p.id, nome: p.nome })));
      } catch { /* noop */ }
    } else {
      setWizardProjectId(resolvedProjectId);
    }

    setOpenWizard(true);
  }

  function chooseProjectAndContinue(id: string) {
    setWizardProjectId(id);
    setChoosingProject(false);
  }

  /* ===================== Loading / Error ===================== */
  if (loading) {
    return (
      <div className="flex items-center justify-center h-[50vh]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        <p className="ml-2">Carregando artes...</p>
      </div>
    );
  }
  if (error) {
    return (
      <div className="flex items-center justify-center h-[50vh]">
        <div className="text-center text-destructive">{error}</div>
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(count / pageSize));

  const temFiltro =
    Boolean(searchTerm) ||
    statusFilter !== "todos" ||
    tipoFilter !== "todos" ||
    projetoFilter !== "todos" ||
    clienteFilter !== "todos" ||
    autorFilter !== "todos";

  /* Mesma limpeza do botão "Limpar" da barra de filtros, reaproveitada no vazio. */
  const limparFiltrosArte = () =>
    setParams({ status: "todos", tipo: "todos", projeto: "todos", cliente: "todos", autor: "todos", q: "" });

  /* ===================== UI — “tcholinha” ===================== */
  return (
    <FadeIn className="mx-auto w-full max-w-7xl p-6 space-y-6">
      {/* Header compacto */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="font-display text-2xl font-semibold tracking-tight">Artes ✦</h1>
          <Badge variant="lilac">
            {count} {count === 1 ? "arte" : "artes"}
          </Badge>
          <div className="hidden md:flex items-center gap-1 text-xs">
            {estatisticas.emAnalise > 0 && (
              <Badge variant="butter" className="gap-1" title="Em análise"><Clock className="h-3 w-3" /> {estatisticas.emAnalise}</Badge>
            )}
            {/* Contornados: são contagens, e três pílulas cheias no topo
                disputavam a atenção com o único botão que faz algo aqui. */}
            {estatisticas.aprovadas > 0 && (
              <Badge variant="pink" className="gap-1" title="Aprovadas"><CheckCircle2 className="h-3 w-3" /> {estatisticas.aprovadas}</Badge>
            )}
            {estatisticas.rejeitadas > 0 && (
              <Badge variant="lilac" className="gap-1" title="Com ajustes pedidos"><XCircle className="h-3 w-3" /> {estatisticas.rejeitadas}</Badge>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <StickerButton onClick={handleOpenNewArte}>
            <Upload aria-hidden />
            Nova arte
          </StickerButton>
        </div>
      </div>

      <p className="text-sm font-semibold text-muted-foreground">Abra uma arte para revisar os comentários, consultar versões ou acompanhar a aprovação.</p>

      {/*
        Uma linha de filtros, como em /projetos.

        Eram quatro: busca e ordenação, chips de status, chips de tipo, e três
        selects de 220px. Nove controles empilhados antes do primeiro cartão,
        e quatro deles não faziam nada — projeto, cliente, autor e ordenação
        mudavam a URL e não mudavam o pedido ao servidor.

        Agora cada dimensão é um chip que diz o que está valendo. Nada saiu:
        os mesmos filtros, a um clique. O itens/página desceu para a linha de
        paginação, que é de onde ele fala.
      */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[260px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar por arte, projeto, cliente ou autor…"
            defaultValue={searchTerm}
            onChange={(e) => {
              const value = e.target.value;
              if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
              searchTimeoutRef.current = setTimeout(() => setParam("q", value), 350);
            }}
            className="rounded-full border-lilac bg-card pl-10 shadow-sticker-sm focus-visible:border-lilac-deep"
          />
        </div>

        <ChipPopover
          className="rounded-full border-border bg-card shadow-sticker-sm"
          label="Status"
          valor={statusFilter === "todos" ? null : STATUS_LABEL[statusFilter] ?? statusFilter}
          icon={<Filter className="h-4 w-4" />}
        >
          <div className="grid grid-cols-1 gap-1">
            {Object.entries(STATUS_LABEL).map(([key, label]) => (
              <ChipOption
                key={key}
                selected={statusFilter === key}
                onClick={() => setParam("status", key)}
                label={label}
              />
            ))}
          </div>
        </ChipPopover>

        <ChipPopover
          className="rounded-full border-border bg-card shadow-sticker-sm"
          label="Tipo"
          valor={tipoFilter === "todos" ? null : tipoFilter}
          icon={<Layers3 className="h-4 w-4" />}
        >
          <div className="grid grid-cols-1 gap-1 max-h-64 overflow-auto pr-1">
            <ChipOption selected={tipoFilter === "todos"} onClick={() => setParam("tipo", "todos")} label="Todos" />
            {facetas.tipos.map((t) => (
              <ChipOption key={t} selected={tipoFilter === t} onClick={() => setParam("tipo", t)} label={t} />
            ))}
          </div>
        </ChipPopover>

        <ChipPopover
          className="rounded-full border-border bg-card shadow-sticker-sm"
          label="Projeto"
          valor={nomeDaFaceta(facetas.projetos, projetoFilter)}
          icon={<FolderOpen className="h-4 w-4" />}
        >
          <div className="grid grid-cols-1 gap-1 max-h-64 overflow-auto pr-1">
            <ChipOption selected={projetoFilter === "todos"} onClick={() => setParam("projeto", "todos")} label="Todos" />
            {facetas.projetos.map((p) => (
              <ChipOption key={p.id} selected={projetoFilter === p.id} onClick={() => setParam("projeto", p.id)} label={p.nome} />
            ))}
          </div>
        </ChipPopover>

        <ChipPopover
          className="rounded-full border-border bg-card shadow-sticker-sm"
          label="Cliente"
          valor={nomeDaFaceta(facetas.clientes, clienteFilter)}
          icon={<Users className="h-4 w-4" />}
        >
          <div className="grid grid-cols-1 gap-1 max-h-64 overflow-auto pr-1">
            <ChipOption selected={clienteFilter === "todos"} onClick={() => setParam("cliente", "todos")} label="Todos" />
            {facetas.clientes.map((c) => (
              <ChipOption key={c.id} selected={clienteFilter === c.id} onClick={() => setParam("cliente", c.id)} label={c.nome} />
            ))}
          </div>
        </ChipPopover>

        {/* Só faz sentido quando há mais de um autor — num time de uma pessoa
            é um filtro que sempre devolve a lista inteira. */}
        {facetas.autores.length > 1 && (
          <ChipPopover
            className="rounded-full border-border bg-card shadow-sticker-sm"
            label="Autor"
            valor={nomeDaFaceta(facetas.autores, autorFilter)}
            icon={<User className="h-4 w-4" />}
          >
            <div className="grid grid-cols-1 gap-1 max-h-64 overflow-auto pr-1">
              <ChipOption selected={autorFilter === "todos"} onClick={() => setParam("autor", "todos")} label="Todos" />
              {facetas.autores.map((a) => (
                <ChipOption key={a.id} selected={autorFilter === a.id} onClick={() => setParam("autor", a.id)} label={a.nome} />
              ))}
            </div>
          </ChipPopover>
        )}

        {/* `ativo={false}`: ordenar sempre tem valor e não esconde nada. */}
        <ChipPopover
          className="rounded-full border-border bg-card shadow-sticker-sm"
          label="Ordenar"
          valor={ORDEM_LABEL[sortBy]}
          ativo={false}
          icon={<ChevronsUpDown className="h-4 w-4" />}
        >
          <div className="grid grid-cols-1 gap-1">
            {Object.entries(ORDEM_LABEL).map(([key, label]) => (
              <ChipOption
                key={key}
                selected={sortBy === key}
                onClick={() => setParam("orderBy", key)}
                label={label}
              />
            ))}
          </div>
        </ChipPopover>

        {/* Só quando há o que limpar: um botão permanentemente sem efeito
            ocupa a linha para não fazer nada. */}
        {temFiltro && (
          <Button variant="ghost" size="sm" onClick={limparFiltrosArte}>
            Limpar
          </Button>
        )}
      </div>

      {/*
        Paginação — só quando há mais de uma página.

        Com uma página só, esta faixa repetia a contagem que o cabeçalho já dá
        ("3 itens") e desenhava dois botões permanentemente desabilitados.
      */}
      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <div>
            Página {page} de {totalPages} • {count} {count === 1 ? "arte" : "artes"}
          </div>
          <div className="flex items-center gap-2">
            {/* O itens/página desceu da barra de filtros para cá: ele não
                filtra nada, e só diz algo quando há mais de uma página. */}
            <Select value={String(pageSize)} onValueChange={(v) => setParams({ pageSize: v, page: "1" })}>
              {/*
                O número direto, e não `<SelectValue/>`: a URL aceita de 6 a 96
                e as opções são quatro, então um valor fora delas (um link
                guardado com `pageSize=6`) deixava o campo em branco — o
                placeholder do Radix só aparece com valor vazio, não com valor
                sem opção correspondente.
              */}
              <SelectTrigger className="h-8 w-[120px]">{pageSize}/página</SelectTrigger>
              <SelectContent>
                {[12, 24, 48, 96].map((n) => (
                  <SelectItem key={n} value={String(n)}>{n}/página</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setParam("page", String(page - 1))}>
              Anterior
            </Button>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setParam("page", String(page + 1))}>
              Próxima
            </Button>
          </div>
        </div>
      )}

      {/* Grid de Artes */}
      {rows.length > 0 ? (
        <div className="grid items-stretch gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {rows.map((arte) => (
            <ArteCard
              key={arte.id}
              arte={arte}
              onFilter={(k, v) => setParam(k, v)}
              onQuickLook={openQuickLook}
            />
          ))}
        </div>
      ) : (
        /*
         * Com filtro ativo o vazio é resultado da busca, não falta de conteúdo:
         * oferecer "Nova arte" ali empurra para o caminho errado — o que se
         * quer é limpar o filtro.
         */
        temFiltro ? (
          <EmptyState
            variante="filtro"
            title="Nenhuma arte com esses filtros"
            description="Tente outro termo ou limpe os filtros."
            actionLabel="Limpar filtros"
            onAction={limparFiltrosArte}
          />
        ) : (
          <EmptyStateMascote
            title="Nenhuma arte ainda"
            description="Envie sua primeira arte e compartilhe o link. O cliente pode visualizar sem entrar; para comentar e aprovar, precisa acessar a conta."
            actionLabel="Nova arte"
            onAction={handleOpenNewArte}
          />
        )
      )}

      {/* Quick Look */}
      <ArteQuickLookSheet
        open={openQL}
        onOpenChange={setOpenQL}
        arteId={arteQL}
        defaultTab={defaultTab}
      />

      {/* Modal — Nova arte */}
      <Dialog
        open={openWizard}
        onOpenChange={(o) => {
          setOpenWizard(o);
          if (!o) {
            setWizardProjectId(null);
            setChoosingProject(false);
          }
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            {/* Sem projeto não há arte a criar — o título não deve prometer o contrário. */}
            <DialogTitle>
              {choosingProject && !wizardProjectId && projectsForChooser.length === 0
                ? "Antes da arte, o projeto"
                : "Criar nova arte"}
            </DialogTitle>
            <DialogDescription>
              Envie o arquivo da arte para o cliente comentar e aprovar.
            </DialogDescription>
          </DialogHeader>

          {!user ? (
            <div className="text-sm text-muted-foreground">
              Você precisa estar logado para criar uma arte.
            </div>
          ) : choosingProject && !wizardProjectId ? (
            /*
             * A API exige projetoId para criar uma arte (CreateArteRequestSchema),
             * e projetos exigem clienteId. Numa conta nova esta lista vem vazia:
             * o modal abria com "Selecione um projeto" e um <Select> sem nenhuma
             * opção — clicar, não ver nada e fechar era o fim da linha, sem uma
             * palavra sobre o porquê. Aqui o pré-requisito é dito no momento em
             * que ele morde, com o caminho que destrava.
             */
            projectsForChooser.length === 0 ? (
              <div className="space-y-3 text-sm">
                <p className="font-medium">Você ainda não tem um projeto.</p>
                <p className="text-muted-foreground">
                  Toda arte vive dentro de um projeto — é o que guarda as versões e diz de
                  quem é o aceite. Crie o projeto primeiro e volte aqui.
                </p>
                <Button asChild>
                  <Link href="/projetos?novo=1">Criar projeto</Link>
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  Selecione um projeto para associar a arte:
                </p>
                <Select onValueChange={chooseProjectAndContinue}>
                  <SelectTrigger>
                    <SelectValue placeholder="Escolha um projeto" />
                  </SelectTrigger>
                  <SelectContent>
                    {projectsForChooser.map((p) => (
                      <SelectItem key={p.id} value={p.id}>{p.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )
          ) : wizardProjectId ? (
            <ArteWizard
              projetoId={wizardProjectId}
              onFinished={() => {
                setOpenWizard(false);
                setWizardProjectId(null);
                setRecarregar((n) => n + 1);
                toast.success("Arte criada.");
              }}
            />
          ) : (
            <div className="text-sm text-muted-foreground">Preparando wizard...</div>
          )}
        </DialogContent>
      </Dialog>
    </FadeIn>
  );
}

/* ===================== Export default ===================== */
export default function ArtesPage() {
  return (
    <Suspense fallback={<ArtesPageFallback />}>
      <ArtesPageInner />
    </Suspense>
  );
}
