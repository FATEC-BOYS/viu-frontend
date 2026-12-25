// app/(dashboard)/projetos/[id]/page.tsx
"use client";

import ExecucaoDoProjeto from "@/components/projetos/tarefas/ExecucaoDoProjeto";
import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";

import {
  getProjeto,
  getProjetoResumo,
  getProximosPassos,
  getTarefasKanban,
  getAprovacaoPainel,
  lembrarAprovadores as lembrarAprovadoresApi,
  listArtes,
  listAtividade,
  updateProjeto,
  createProjeto,
  type Projeto,
  type ProximoPasso as LibProximoPasso,
  type TarefasKanban,
  type AprovacaoPainel as LibAprovacaoPainel,
} from "@/lib/projects";

import { useAuth } from "@/contexts/AuthContext";
import ProjetoHeader from "@/components/projetos/ProjetoHeader";
import ProjetoTabs, { type ProjetoTabKey } from "@/components/projetos/ProjetoTabs";
import GerenciarAcessosDrawer from "@/components/projetos/pessoas/GerenciarAcessosDrawer";

import EstadoDoProjeto from "@/components/projetos/overview/EstadoDoProjeto";
import NumerosDoProjeto from "@/components/projetos/overview/NumerosDoProjeto";
import ProximosPassos from "@/components/projetos/overview/ProximosPassos";
import OverviewSkeleton from "@/components/projetos/overview/OverviewSkeleton";

import ArtesToolbar from "@/components/projetos/artes/ArtesToolbar";
import ArtesDenseList from "@/components/projetos/artes/ArtesDenseList";
import ArteQuickPeekDrawer from "@/components/projetos/artes/ArteQuickPeekDrawer";
import ArtesSkeleton from "@/components/projetos/artes/ArtesSkeleton";
import type { ArteFilters as UIArteFilters } from "@/components/projetos/artes/ArtesToolbar";
import type { ArteListItem as UIArteListItem } from "@/components/projetos/artes/ArtesDenseList";

import AprovacaoPanel from "@/components/projetos/aprovacao/AprovacaoPanel";
import SolicitarAprovacaoDialog from "@/components/projetos/aprovacao/SolicitarAprovacaoDialog";
import AprovacaoSkeleton from "@/components/projetos/aprovacao/AprovacaoSkeleton";
import type {
  AprovacaoPainel as UIPainel,
  AprovacaoArteRow,
} from "@/components/projetos/aprovacao/AprovacaoPanel";

import AtividadeFeed from "@/components/projetos/activity/AtividadeFeed";
import type { AtividadeItem as UIAtividadeItem } from "@/components/projetos/activity/AtividadeItemRow";
import AtividadeSkeleton from "@/components/projetos/activity/AtividadeSkeleton";

import { podeVerFinanceiro } from '@/lib/financeiro';
import AdminOnly from '@/components/layout/AdminOnly';
import { statusDaVersao } from '@/lib/revisao';
import ErroDeConsulta from '@/components/layout/ErroDeConsulta';
import FaturaTab from "@/components/projetos/billing/FaturaTab";
import ProjetoDoCliente from "@/components/projetos/ProjetoDoCliente";
import CheckoutMercadoPagoTeste from "@/components/projetos/CheckoutMercadoPagoTeste";
import { rotuloProjeto } from "@/lib/rotulos";
import { podeMexerNoProjeto } from "@/lib/permissoesDoProjeto";
import NovaVersaoDialog from "@/components/artes/NovaVersaoDialog";
import ArteWizard from "@/components/artes/ArteWizard";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import StickerButton from "@/components/atoms/StickerButton";
import Mascot from "@/components/atoms/Mascot";
import EmptyState from "@/components/molecules/EmptyState";
import { Upload } from "lucide-react";
import { getArteDetail, type ArteDetail } from "@/lib/artes";
import ProjetoModal, { type ProjetoInitial } from "@/components/projetos/ProjetoModal";
import { toast } from "sonner";

type EstadoCTA = "CRIAR_ARTE" | "PEDIR_APROVACAO" | "CONCLUIR";

type ProjetoResumoUI = {
  artesAprovadas: number;
  artesPendentes: number;
  artesRejeitadas: number;
  artesTotal: number;
  prazoProjeto?: string | null;
  proximaRevisao?: string | null;
  orcamentoCentavos?: number | null;
  sparkline?: Array<{ date: string; value: number }>;
  pessoas?: {
    owner?: string;
    designers: number;
    clientes: number;
    aprovadores: number;
    observadores?: number;
  };
  estado?: EstadoCTA;
};

type ArteFilters = UIArteFilters;
type ArteListItem = UIArteListItem;
type AprovacaoPainel = UIPainel;

/** Só estas abas existem; qualquer outro valor de ?tab= cai na Visão Geral. */
const ABAS_VALIDAS: ProjetoTabKey[] = [
  "overview",
  "artes",
  "tasks",
  "approval",
  "activity",
  "billing",
];

export default function ProjetoPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, loading: carregandoSessao } = useAuth();

  const [loading, setLoading] = useState(true);
  const [projeto, setProjeto] = useState<Projeto | null>(null);
  // `?tab=` decide a aba inicial: os CTAs "Solicitar aprovação" do dashboard
  // apontam para ?tab=approval, e sem ler isto eles caíam na Visão Geral —
  // mandavam para a página certa, na aba errada.
  const searchParams = useSearchParams();
  const [tabEscolhida, setTab] = useState<ProjetoTabKey>(() => {
    const pedida = searchParams.get("tab") as ProjetoTabKey | null;
    return pedida && ABAS_VALIDAS.includes(pedida) ? pedida : "overview";
  });
  const tab = tabEscolhida === "billing" && !podeVerFinanceiro(user) ? "overview" : tabEscolhida;
  const [acessosAberto, setAcessosAberto] = useState(false);
  /**
   * "Editar" no cabeçalho empurrava `?edit=1` e ninguém lia o parâmetro — o
   * botão trocava a URL e não abria nada. O mesmo modal atende "Definir
   * prazo" nos próximos passos, que também era um `console.log`.
   */
  const [editando, setEditando] = useState(false);

  /**
   * `?edit=1` continua funcionando para quem chega de fora com esse link.
   * Lido depois da montagem: decidir no primeiro render divergiria da
   * hidratação, porque o servidor não vê a URL do navegador.
   */
  useEffect(() => {
    if (searchParams.get("edit") === "1") setEditando(true);
  }, [searchParams]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const p = await getProjeto(id);
        if (!mounted) return;
        setProjeto(p);
      } catch (e) {
        console.error(e);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [id]);

  // O texto vem de `rotuloProjeto`, que a tela do cliente também lê; aqui fica
  // só a COR, que é escolha desta tela.
  const statusPill = useMemo(() => {
    if (!projeto) return null;
    const tone =
      projeto.status === "PAUSADO" || projeto.status === "RASCUNHO" || projeto.status === "CANCELADO"
        ? ("warning" as const)
        : projeto.status === "CONCLUIDO"
          ? ("success" as const)
          : ("default" as const);
    return { label: rotuloProjeto(projeto.status), tone };
  }, [projeto]);

  const [ovLoading, setOvLoading] = useState(false);
  const [resumo, setResumo] = useState<ProjetoResumoUI | null>(null);
  const [passos, setPassos] = useState<LibProximoPasso[]>([]);
  const [kanban, setKanban] = useState<TarefasKanban | null>(null);

  function adaptResumo(raw: any): ProjetoResumoUI {
    return {
      artesAprovadas: Number(raw?.artesAprovadas ?? raw?.aprovadas ?? raw?.aprovadas_count ?? 0),
      artesPendentes: Number(raw?.artesPendentes ?? raw?.pendentes ?? 0),
      artesRejeitadas: Number(raw?.artesRejeitadas ?? raw?.rejeitadas ?? 0),
      artesTotal: Number(raw?.artesTotal ?? raw?.total ?? 0),
      prazoProjeto: raw?.prazoProjeto ?? raw?.prazo ?? null,
      proximaRevisao: raw?.proximaRevisao ?? null,
      orcamentoCentavos: raw?.orcamentoCentavos ?? raw?.orcamento ?? null,
      sparkline: Array.isArray(raw?.sparkline) ? raw.sparkline : [],
      pessoas: raw?.pessoas ?? { owner: "", designers: 0, clientes: 0, aprovadores: 0, observadores: 0 },
      estado: (raw?.estado ?? "CRIAR_ARTE") as EstadoCTA,
    };
  }


  const [ovErro, setOvErro] = useState(false);
  const [artErro, setArtErro] = useState(false);
  const [apErro, setApErro] = useState(false);

  async function loadOverview() {
    setOvLoading(true);
    setOvErro(false);
    try {
      const [r, p, k] = await Promise.all([
        getProjetoResumo(id),
        getProximosPassos(id),
        getTarefasKanban(id),
      ]);

      /**
       * O `kind` chega pronto de `getProximosPassos` e é o que diz o que
       * fazer. Antes ele passava por um `coerceKind` que só aceitava cinco
       * valores — `DEFINIR_PRAZO_PROJETO` e `ENVIAR_APROVACAO` viravam
       * `GENERIC` — e um `tipo: it.tipo ?? "TAREFA"` carimbava tudo como
       * tarefa. O botão "Resolver" então decidia o destino a partir de um
       * campo que já tinha perdido a informação, e mandava todo mundo para a
       * aba Tarefas.
       */
      const passosLib: LibProximoPasso[] = (p ?? []).map((it: any, idx: number) => ({
        id: String(it.id ?? idx),
        kind: it.kind,
        label: String(it.label ?? "Próximo passo"),
        detalhe: it.detalhe,
        arteId: it.arteId,
        done: !!it.done,
      }));

      setResumo(adaptResumo(r));
      setPassos(passosLib);
      // getTarefasKanban já devolve as colunas no formato { top, total }
      setKanban(k);
    } catch { setOvErro(true); } finally { setOvLoading(false); }
  }

  const [artLoading, setArtLoading] = useState(false);
  const [artRows, setArtRows] = useState<ArteListItem[]>([]);
  const [artTotal, setArtTotal] = useState(0);
  const [artFrom, setArtFrom] = useState(0);
  const [filters, setFilters] = useState<ArteFilters>({} as ArteFilters);
  const [peekId, setPeekId] = useState<string | null>(null);
  /*
   * Subir arte não tinha porta nesta tela.
   *
   * "Subir nova arte", na Visão Geral, só chamava `setTab("artes")` — e a aba
   * Artes é busca, filtros e lista, sem nenhum botão de subir. O designer era
   * levado para um beco: a ação mais comum do produto exigia sair do projeto,
   * ir em /artes e escolher de novo, num seletor, o projeto em que ele já
   * estava. O `ArteWizard` sempre recebeu `projetoId`; só não estava montado
   * aqui.
   */
  const [subindoArte, setSubindoArte] = useState(false);
  /** Arte cujo diálogo de nova versão está aberto. */
  const [arteVersao, setArteVersao] = useState<ArteDetail | null>(null);
  /** Arte para a qual se está pedindo aprovação a partir da lista. */
  const [arteAprovacao, setArteAprovacao] = useState<string | null>(null);

  /*
   * Pedir a decisão é do designer DESTE projeto — `solicitarAprovacao` recusa
   * qualquer outro com "apenas o designer do projeto pode solicitar
   * aprovação". As três portas para a ação (o botão da aba, o ícone na lista
   * de artes e o diálogo em si) vinham sem condição nenhuma: cliente e admin
   * abriam o modal, escolhiam arte e versão, e só descobriam no "Solicitar"
   * que a ação nunca foi deles.
   *
   * A regra é ser o designer DO PROJETO, não ter o papel DESIGNER: um designer
   * convidado para outro projeto também não pede. Ela mora aqui uma vez só
   * porque três cópias divergem — e divergir aqui é oferecer de novo o que o
   * servidor recusa.
   *
   * O painel de acompanhamento continua visível para todos: ver em que pé
   * está a aprovação é de quem é do projeto; pedir é do designer.
   */
  // A mesma regra da lista, do mesmo lugar — ver `lib/permissoesDoProjeto`.
  const ehDesignerDoProjeto = podeMexerNoProjeto(user, projeto);

  /** Quem contratou — para quem a tela é outra, e não a mesma com menos. */
  const ehClienteDoProjeto =
    !!user && !!projeto?.cliente?.id && projeto.cliente.id === user.id;

  /*
   * O mesmo predicado para TODA ação de designer, e não só para esta.
   *
   * O comentário acima nasceu sobre `podeSolicitarAprovacao`, e a regra
   * estava certa — mas valia para um botão só. "Editar", "Pessoas",
   * "Duplicar", "Pausar", "Cancelar", "Subir nova arte" e "Resolver"
   * continuaram sem condição nenhuma, e o cliente via todos.
   *
   * E não era só a tela oferecendo: medido no servidor, logado como cliente,
   * `PUT /projetos/:id` renomeava (200), cancelava (200) e `DELETE` apagava
   * (200). O backend passou a recusar; aqui a tela passa a fazer a MESMA
   * pergunta que ele, para a pessoa não esbarrar num 403 depois de clicar.
   */
  const podeSolicitarAprovacao = ehDesignerDoProjeto;
  const ART_PAGE = 12;

  function buildArtesQuery(from: number) {
    const q = new URLSearchParams({ from: String(from), limit: String(ART_PAGE) });
    const anyF = filters as any;
    if (typeof anyF.q === "string" && anyF.q) q.set("q", anyF.q);
    const statusArr: string[] = Array.isArray(anyF.status) ? anyF.status : Array.isArray(anyF.statuses) ? anyF.statuses : [];
    statusArr.forEach(s => q.append("status", s));
    const tipoArr: string[] = Array.isArray(anyF.tipo) ? anyF.tipo : Array.isArray(anyF.tipos) ? anyF.tipos : [];
    tipoArr.forEach(t => q.append("tipo", t));
    const autorArr: string[] = Array.isArray(anyF.autor) ? anyF.autor : Array.isArray(anyF.autores) ? anyF.autores : Array.isArray(anyF.autorId) ? anyF.autorId : [];
    autorArr.forEach(a => q.append("autor", a));
    const tagArr: string[] = Array.isArray(anyF.tag) ? anyF.tag : Array.isArray(anyF.tags) ? anyF.tags : [];
    tagArr.forEach(t => q.append("tag", t));
    return q;
  }

  function adaptArteRows(raw: any[]): ArteListItem[] {
    return (raw ?? []).map(r => {
      const autor =
        r.autor && (r.autor.id || r.autor.nome)
          ? { id: String(r.autor.id ?? r.autor_id ?? ""), nome: String(r.autor.nome ?? r.autor_nome ?? "—") }
          : r.autor_nome
            ? { id: "", nome: String(r.autor_nome) }
            : null;
      return {
        id: String(r.id),
        nome: String(r.nome ?? "Sem nome"),
        preview_url: r.preview_url ?? null,
        versao: Number(r.versao ?? 1),
        status: String(r.status ?? "EM_ANALISE"),
        tipo: String(r.tipo ?? "DESCONHECIDO"),
        criado_em: String(r.criado_em ?? new Date().toISOString()),
        autor,
      };
    }) as ArteListItem[];
  }

  async function loadArtes(append = false) {
    setArtLoading(true);
    setArtErro(false);
    try {
      const from = append ? artFrom : 0;
      const q = buildArtesQuery(from);
      const { rows, count } = await listArtes(id, {
        limit: ART_PAGE,
        offset: from,
        status: q.get("status") ?? undefined,
        tipo: q.get("tipo") ?? undefined,
      });
      const items = adaptArteRows(rows);
      setArtRows(prev => (append ? [...prev, ...items] : items));
      setArtTotal(count);
      setArtFrom(from + ART_PAGE);
    } catch { setArtErro(true); } finally { setArtLoading(false); }
  }

  const [apLoading, setApLoading] = useState(false);
  const [painel, setPainel] = useState<AprovacaoPainel | null>(null);

  /**
   * getAprovacaoPainel devolve uma linha por aprovação; a UI espera uma linha
   * por arte, com os aprovadores agrupados dentro dela.
   */
  function adaptPainel(raw: LibAprovacaoPainel): AprovacaoPainel {
    const porArte = new Map<string, AprovacaoArteRow>();

    for (const e of raw.estados ?? []) {
      if (e.versao !== e.versao_atual) continue;
      if (!porArte.has(e.arte_id)) {
        porArte.set(e.arte_id, {
          aprovacaoId: e.aprovacao_id,
          arteId: e.arte_id,
          arteNome: e.arte_nome ?? "Arte",
          versaoAtual: Number(e.versao ?? 1),
          status: "EM_ANALISE",
          criadoEm: e.criado_em,
          previewUrl: e.arte_preview_url ?? null,
          aprovadores: [],
        });
      }
      porArte.get(e.arte_id)!.aprovadores.push({
        id: e.aprovacao_id,
        nome: e.aprovador_nome ?? "—",
        status: e.status,
      });
    }

    const items = [...porArte.values()].map((it) => {
      const status = statusDaVersao(it.aprovadores.map(a => ({
        versaoNumero: it.versaoAtual, status: a.status,
      })), it.versaoAtual);
      return { ...it, status: status === 'SEM_DECISAO' ? 'EM_ANALISE' : status } as AprovacaoArteRow;
    });

    return { items };
  }

  async function loadApproval() {
    setApLoading(true);
    setApErro(false);
    try {
      setPainel(adaptPainel(await getAprovacaoPainel(id)));
    } catch { setApErro(true); } finally { setApLoading(false); }
  }

  /**
   * Era `console.log("Concluir projeto")`. O CTA aparece justamente quando
   * tudo já foi aprovado — o momento em que a pessoa quer fechar — e não
   * fazia nada.
   */
  /** O modal edita a partir do formato do formulário, não do da API. */
  function paraEdicao(p: Projeto): ProjetoInitial {
    return {
      id: p.id,
      nome: p.nome,
      descricao: p.descricao ?? null,
      status: p.status,
      orcamento: p.orcamento ?? 0,
      prazo: p.prazo ?? null,
      cliente_id: p.cliente?.id ?? null,
      equipe_id: p.equipe?.id ?? null,
    };
  }

  /**
   * Os três itens do menu "⋮" eram `console.log`. Duplicar e as transições de
   * status existem na API; "Exportar" não tem formato nem endpoint definidos
   * e saiu do menu.
   */
  async function mudarStatus(status: Projeto["status"], recado: string) {
    if (!projeto) return;
    try {
      const atualizado = await updateProjeto(projeto.id, { status });
      setProjeto(atualizado);
      toast.success(recado);
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível mudar o status do projeto.");
    }
  }

  async function duplicarProjeto() {
    if (!projeto) return;
    if (!projeto.cliente?.id) {
      toast.error("Este projeto não tem cliente, e um projeto novo precisa de um.");
      return;
    }
    try {
      /**
       * Nasce em andamento, como qualquer projeto criado pelo formulário.
       * RASCUNHO existe no banco, mas é o estado de quem está esperando o
       * cliente aceitar o convite — não é um rascunho que a designer escolhe,
       * e `validateProjetoInput` recusa esse valor de propósito.
       *
       * A cópia não leva o prazo: data de entrega é do trabalho anterior, e
       * herdá-la calada faria a tela nascer com um compromisso que ninguém
       * assumiu.
       */
      const copia = await createProjeto({
        nome: `${projeto.nome} (cópia)`,
        descricao: projeto.descricao ?? null,
        status: "EM_ANDAMENTO",
        orcamento: projeto.orcamento ?? 0,
        prazo: null,
        cliente_id: projeto.cliente.id,
        equipe_id: projeto.equipe?.id ?? null,
        skipBriefingEval: true,
      });
      toast.success("Projeto duplicado.");
      router.push(`/projetos/${copia.id}`);
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível duplicar o projeto.");
    }
  }

  async function concluirProjeto() {
    if (!projeto) return;
    if (!confirm(`Concluir "${projeto.nome}"? Ele sai da lista de projetos em andamento.`)) return;
    try {
      const atualizado = await updateProjeto(projeto.id, { status: "CONCLUIDO" });
      setProjeto(atualizado);
      toast.success("Projeto concluído.");
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível concluir o projeto.");
    }
  }

  async function lembrarAprovadores(aprovacaoId: string) {
    try {
      await lembrarAprovadoresApi(aprovacaoId);
      toast.success("Lembrete enviado ♡ A pessoa recebe uma notificação no VIU.");
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível enviar o lembrete.");
      throw e;
    }
  }

  const [actErro, setActErro] = useState(false);
  const [actLoading, setActLoading] = useState(false);
  const [actRows, setActRows] = useState<UIAtividadeItem[]>([]);
  const [actTotal, setActTotal] = useState(0);
  const [actFrom, setActFrom] = useState(0);
  const ACT_PAGE = 15;

  async function loadActivity(append = false) {
    setActLoading(true);
    setActErro(false);
    try {
      const from = append ? actFrom : 0;
      const { rows, count } = await listAtividade(id, { limit: ACT_PAGE, offset: from });
      const items: UIAtividadeItem[] = rows.map((r) => ({
        id: r.ref_id,
        tipo: r.tipo as UIAtividadeItem["tipo"],
        criado_em: r.criado_em,
        autor: {
          id: r.autor_id ?? "",
          nome: r.autor_nome ?? "—",
          avatar: r.autor_avatar,
        },
        ref: { kind: "arte", id: r.ref_id },
        meta: { arteNome: r.titulo, versao: r.versao ?? undefined },
      }));
      setActRows(prev => (append ? [...prev, ...items] : items));
      setActTotal(count);
      setActFrom(from + ACT_PAGE);
    } catch { setActErro(true); } finally { setActLoading(false); }
  }

  useEffect(() => {
    // Reconsulta ao entrar: uma decisão pode ter sido registrada no viewer
    // enquanto os dados destas abas ainda estavam em memória.
    if (tab === "overview" || tab === "tasks") loadOverview();
    // A aba de aprovação também depende das artes: é delas que sai a lista do
    // dialog de solicitar. Sem isso o botão nasce desabilitado para quem entra
    // direto nela.
    if (tab === "artes" || tab === "approval") loadArtes(false);
    if (tab === "approval") loadApproval();
    if (tab === "activity" && actRows.length === 0) loadActivity(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, id]);

  /*
   * Esperar a SESSÃO também, e não só o projeto.
   *
   * `user` nasce nulo e só o perfil em cache o preenche de imediato. Sem cache
   * — janela anônima, armazenamento limpo ou bloqueado — ele fica nulo até
   * `/auth/me` responder; e se o projeto chegar primeiro, `ehClienteDoProjeto`
   * é falso e o cliente vê a TELA DE TRABALHO piscar antes de ser trocada:
   * tarefas, quadro interno e painel de cobrança, por um instante.
   *
   * Escolher a tela pelo papel exige saber o papel. Enquanto não se sabe, a
   * resposta honesta é "carregando" — e não a tela de uma das duas pessoas.
   */
  if (loading || carregandoSessao) {
    return (
      <div className="flex h-[50vh] flex-col items-center justify-center gap-3 p-6">
        <Mascot pose="oi" size={120} decorative />
        <p className="flex items-center gap-2 font-display font-semibold text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" /> Carregando projeto…
        </p>
      </div>
    );
  }

  if (!projeto) {
    return (
      <div className="p-6">
        <EmptyState
          title="Projeto não encontrado."
          description="Ele pode ter sido cancelado ou o link está velhinho."
          actionLabel="Voltar para Projetos"
          actionHref="/projetos"
        />
      </div>
    );
  }

  /*
   * O cliente tem TELA PRÓPRIA, e não esta com menos botões.
   *
   * Trancar as ações do designer (logo acima) era necessário e não era
   * suficiente: a tela toda é escrita da cadeira do designer. Medido, logado
   * como cliente, num projeto com uma arte aguardando a decisão dele:
   * "Próximos passos: Enviar para aprovação", o quadro de tarefas interno com
   * nome e prazo da designer, "esperando João Santos desde 14/10" — ele, em
   * terceira pessoa — e um botão "Enviar lembrete" para lembrar a si mesmo.
   * Nenhum "Aprovar" em lugar nenhum: o cliente logado só conseguia decidir
   * pelo link compartilhado.
   *
   * O desvio é por SER O CLIENTE deste projeto, e não por "não ser o
   * designer": admin e designer convidado continuam vendo a tela de trabalho,
   * que é a que serve a eles.
   */
  if (ehClienteDoProjeto) {
    return (
      <div className="p-6">
        <ProjetoDoCliente projeto={projeto} usuarioId={user!.id} />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-4">
      <GerenciarAcessosDrawer
        open={acessosAberto}
        onOpenChange={setAcessosAberto}
        projetoId={projeto.id}
      />

      <ProjetoHeader
        projeto={projeto}
        podeEditar={ehDesignerDoProjeto}
        statusPill={statusPill ?? undefined}
        onEditar={() => setEditando(true)}
        onPessoas={() => setAcessosAberto(true)}
        onDuplicar={duplicarProjeto}
        onPausar={() => mudarStatus("PAUSADO", "Projeto pausado.")}
        onRetomar={() => mudarStatus("EM_ANDAMENTO", "Projeto retomado.")}
        onCancelar={() => {
          if (!confirm(`Cancelar "${projeto.nome}"? Cancelado é definitivo — não dá para retomar depois.`)) return;
          mudarStatus("CANCELADO", "Projeto cancelado.");
        }}
      />


      {ehDesignerDoProjeto && <CheckoutMercadoPagoTeste projetoId={projeto.id} />}
      <ProjetoTabs current={tab} onChange={setTab} />

      <div className="pt-2 space-y-6">
        {tab === "overview" && (
          ovErro ? <ErroDeConsulta mensagem="Não foi possível carregar o resumo do projeto." tentar={loadOverview} /> : ovLoading || !resumo || !kanban ? (
            <OverviewSkeleton />
          ) : (
            <>
              {/*
                * A ordem responde três perguntas, nesta sequência: em que pé
                * está, o que eu faço agora, e o que os números dizem. Antes a
                * tela abria pelos números e escondia a ação no rodapé.
                */}
              <EstadoDoProjeto
                resumo={resumo}
                estado={resumo.estado ?? "CRIAR_ARTE"}
                // Sem ação para quem não é o designer: o cartão continua
                // dizendo em que pé está o projeto, que é de quem é dele.
                onAction={!ehDesignerDoProjeto ? undefined : () => {
                  if (resumo.estado === "CONCLUIR") concluirProjeto();
                  else if (resumo.estado === "PEDIR_APROVACAO") setTab("approval");
                  // "Subir nova arte" abre o wizard, em vez de só trocar de aba
                  // para uma que não tinha como subir nada.
                  else setSubindoArte(true);
                }}
              />

              {/*
                Uma borda para as duas colunas, com fio entre elas.

                Eram dois cartões lado a lado, e o da direita era um quadro de
                três cartões — cartão dentro de cartão dentro da aba. O quadro
                continua existindo na aba Tarefas, que é onde comparar colunas
                faz sentido; aqui a pergunta é "o que está na minha mão", e
                isso é lista.
              */}
              <div className="stitched relative rounded-[var(--radius)] border bg-card shadow-card">
                <div className="p-4">
                  <ProximosPassos
                    passos={passos}
                    onAction={!ehDesignerDoProjeto ? undefined : passo => {
                      switch (passo.kind) {
                        // O prazo se define no mesmo modal do "Editar".
                        case "DEFINIR_PRAZO_PROJETO":
                        case "PRAZO":
                          setEditando(true);
                          break;
                        case "ENVIAR_APROVACAO":
                        case "LEMBRAR_APROVADORES":
                        case "CONVIDAR_APROVADOR":
                        case "APROVADOR":
                        case "APROVACAO":
                          setTab("approval");
                          break;
                        case "ATRIBUIR_TAREFA":
                        case "TAREFA":
                          setTab("tasks");
                          break;
                        default:
                          setTab("artes");
                      }
                    }}
                  />
                </div>

              </div>

              <NumerosDoProjeto
                resumo={resumo}
                onDefinirPrazo={() => setEditando(true)}
                onEditarOrcamento={() => setEditando(true)}
              />
            </>
          )
        )}

        {tab === "artes" && (
          <>
            <div className="flex items-start justify-between gap-3">
              <ArtesToolbar
                className="flex-1"
                filters={filters}
                onChange={f => {
                  setFilters(f);
                  setArtFrom(0);
                  loadArtes(false);
                }}
              />
              {/* O único botão cheio desta aba, e a ação que ela existe para
                  servir — para o designer. O cliente abre a mesma aba para
                  VER as peças, que é o que ele veio fazer aqui; subir é do
                  designer, e o servidor recusa com 403. */}
              {ehDesignerDoProjeto && (
                <StickerButton tone="mint" size="lg" className="shrink-0 gap-1.5" onClick={() => setSubindoArte(true)}>
                  <Upload className="h-4 w-4" />
                  Subir nova arte
                </StickerButton>
              )}
            </div>
            {artErro ? <ErroDeConsulta mensagem="Não foi possível carregar as artes." tentar={() => loadArtes(false)} /> : artLoading && artRows.length === 0 ? (
              <ArtesSkeleton />
            ) : (
              <>
                <ArtesDenseList
                  rows={artRows}
                  total={artTotal}
                  loading={artLoading}
                  onLoadMore={() => loadArtes(true)}
                  onPeek={arteId => setPeekId(arteId)}
                  /*
                   * Os dois ícones existiam na lista e não eram ligados a
                   * nada — a página simplesmente não passava as funções, e o
                   * componente escondia o botão. Agora "nova versão" busca o
                   * detalhe (o diálogo precisa dele) e "solicitar aprovação"
                   * abre já com a arte escolhida.
                   */
                  onNovaVersao={async arteId => {
                    const detalhe = await getArteDetail(arteId);
                    if (!detalhe) { toast.error("Não foi possível abrir esta arte."); return; }
                    setArteVersao(detalhe);
                  }}
                  onPedirAprovacao={
                    podeSolicitarAprovacao
                      ? arteId => setArteAprovacao(arteId)
                      : undefined
                  }
                />
                <ArteQuickPeekDrawer
                  open={!!peekId}
                  onOpenChange={v => !v && setPeekId(null)}
                  arteId={peekId ?? ""}
                  onNovaVersao={ehDesignerDoProjeto ? async arteId => {
                    const detalhe = await getArteDetail(arteId);
                    if (!detalhe) { toast.error("Não foi possível abrir esta arte."); return; }
                    setPeekId(null);
                    setArteVersao(detalhe);
                  } : undefined}
                  onSolicitarAprovacao={podeSolicitarAprovacao ? arteId => { setPeekId(null); setArteAprovacao(arteId); } : undefined}
                />
              </>
            )}
          </>
        )}

        {tab === "tasks" && (
          <ExecucaoDoProjeto projetoId={id} podeEditar={ehDesignerDoProjeto} />
        )}

        {tab === "approval" && (
          apErro ? <ErroDeConsulta mensagem="Não foi possível carregar as aprovações." tentar={loadApproval} /> : apLoading || !painel ? (
            <AprovacaoSkeleton />
          ) : (
            <AprovacaoPanel
              painel={painel}
              onLembrar={lembrarAprovadores}
              acoes={
                podeSolicitarAprovacao ? (
                  <SolicitarAprovacaoDialog
                    artes={artRows.map((a) => ({
                      id: a.id,
                      nome: a.nome,
                      versaoAtual: a.versao,
                    }))}
                    onSolicitado={() => { loadApproval(); loadOverview(); }}
                  />
                ) : null
              }
            />
          )
        )}

        {tab === "activity" && (
          actErro ? <ErroDeConsulta mensagem="Não foi possível carregar a linha do tempo." tentar={() => loadActivity(false)} /> : actLoading && actRows.length === 0 ? (
            <AtividadeSkeleton />
          ) : (
            <AtividadeFeed
              rows={actRows}
              total={actTotal}
              loading={actLoading}
              onLoadMore={() => loadActivity(true)}
              /**
               * Antes isto era um `console.log`: o botão existia em toda linha
               * do feed e não levava a lugar nenhum. Cada tipo tem um destino
               * dentro do próprio projeto — a arte abre a gaveta de preview,
               * tarefa e aprovação trocam de aba.
               */
              onOpen={ref => {
                if (ref.kind === "arte") { setTab("artes"); setPeekId(ref.id); return; }
                if (ref.kind === "tarefa") { setTab("tasks"); return; }
                if (ref.kind === "aprovacao") { setTab("approval"); return; }
                if (ref.kind === "convite") router.push("/convites");
              }}
            />
          )
        )}

        {tab === "billing" && <AdminOnly><FaturaTab projetoId={id} designerId={projeto?.designer?.id ?? null} /></AdminOnly>}
      </div>

      {/*
        Sem seletor de projeto: já estamos dentro de um. Em /artes o wizard
        precisa perguntar; aqui perguntar seria pedir de novo o que a URL já diz.
      */}
      <Dialog open={subindoArte} onOpenChange={setSubindoArte}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-display">Subir nova arte ♡</DialogTitle>
            <DialogDescription>Em {projeto.nome}.</DialogDescription>
          </DialogHeader>
          {subindoArte && (
            <ArteWizard
              projetoId={projeto.id}
              onFinished={() => {
                setSubindoArte(false);
                toast.success("Arte criada.");
                setTab("artes");
                loadArtes(false);
                // O resumo conta artes: sem recarregar, a Visão Geral seguiria
                // dizendo "1 de 2 já aprovadas" depois da terceira entrar.
                loadOverview();
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      {arteVersao && (
        <NovaVersaoDialog
          open
          onOpenChange={v => !v && setArteVersao(null)}
          arte={arteVersao}
          onCreated={() => { setArteVersao(null); loadArtes(); }}
        />
      )}

      {podeSolicitarAprovacao && (
        <SolicitarAprovacaoDialog
          artes={artRows.map(a => ({ id: a.id, nome: a.nome, versaoAtual: a.versao }))}
          arteInicial={arteAprovacao ?? undefined}
          aberto={!!arteAprovacao}
          onAbertoChange={v => !v && setArteAprovacao(null)}
          onSolicitado={() => { setArteAprovacao(null); loadApproval(); loadArtes(); loadOverview(); }}
        />
      )}

      <ProjetoModal
        open={editando}
        onOpenChange={setEditando}
        initial={paraEdicao(projeto)}
        onSubmit={async (valores) => {
          const atualizado = await updateProjeto(projeto.id, valores);
          setProjeto(atualizado);
          setEditando(false);
          toast.success("Projeto atualizado.");
          // O resumo carrega prazo e orçamento: sem recarregar, a faixa de
          // números continuaria mostrando o valor antigo.
          loadOverview();
        }}
      />
    </div>
  );
}
