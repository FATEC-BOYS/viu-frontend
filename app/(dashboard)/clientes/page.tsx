"use client";
import AdminOnly from '@/components/layout/AdminOnly';

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { iniciais } from "@/lib/iniciais";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { clientesApi, prazoEmAberto, type Cliente } from "@/lib/clientes";
import { telefoneLegivel } from "@/lib/whatsapp";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Plus, Loader2, Settings2, Phone, Mail, Calendar, ChevronRight, Undo2,
  Search, LayoutGrid, SquareKanban, ArrowUp, ArrowDown, X, HeartCrack,
} from "lucide-react";
import PageShell from "@/components/layout/PageShell";
import PageHeader from "@/components/layout/PageHeader";
import StickerButton from "@/components/atoms/StickerButton";
import StitchedCard from "@/components/atoms/StitchedCard";
import StitchedInput from "@/components/atoms/StitchedInput";
import EmptyState from "@/components/molecules/EmptyState";

import { buttonVariants } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import ClienteWizard from "@/components/clientes/ClienteWizard";

/* ============================== Tipos ============================== */

/*
 * O tipo vem de `lib/clientes`, que é onde a carteira passou a ser definida.
 *
 * A cópia local trazia `tipo`, `criadoEm` e `atualizado_em` — campos que esta
 * tela montava a partir dos projetos e nunca desenhava. Descrever de novo, aqui,
 * uma forma que o servidor já entrega é o começo de duas verdades sobre o que é
 * um cliente.
 *
 * `vinculado` é vínculo com o designer, não status da conta: romper tira o
 * cliente da carteira sem apagar nada do que já foi trocado.
 */

/* ============================== Helpers ============================== */
const LOADER_LINES = ["Carregando clientes…", "Buscando seus clientes…", "Aguarde enquanto os clientes carregam…", "Ainda carregando clientes…"] as const;
/*
 * A aba "Calendário" saiu.
 *
 * Ela não era um calendário: `calendarItems` achatava todo projeto com prazo
 * numa lista ordenada por data, sem mês, sem marcar hoje e sem dizer o que já
 * tinha vencido. `/prazos`, dois itens acima na barra lateral, faz isso e faz
 * mais — agrupa em Atrasado / Hoje / Esta semana e pinta o atraso. Manter uma
 * segunda superfície pior para a mesma pergunta só criava mais um lugar onde
 * o atraso podia ficar mudo.
 */
type Mode = "cards" | "board";
type StatusFiltro = "todos" | "vinculado" | "rompido";
const formatBRLFromCents = (v?: number | null) =>
  typeof v === "number"
    ? new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v / 100)
    : "—";

/*
 * Select na mesma linguagem da busca: pill costurada (tracejado lilás sobre
 * papel), altura alinhada aos botões-adesivo da fileira de filtros. A altura
 * vai no seletor `data-[size]` porque é ele que o primitivo usa — um `h-11`
 * solto perde na especificidade e o select fica mais baixo que o resto.
 */
const CLASSE_SELECT =
  "w-full rounded-full border-2 border-dashed border-lilac bg-paper px-4 font-semibold shadow-sticker-sm data-[size=default]:h-11 dark:bg-paper";

/* ============================== Bulk Bar ============================== */
function BulkBarClientes({
  count, onClose, onRestaurar, onRomper,
}: { count: number; onClose: () => void; onRestaurar: () => void; onRomper: () => void; }) {
  if (count === 0) return null;
  return (
    <div className="sticky top-4 z-20 mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[2rem] border-2 border-dashed border-stitch bg-lilac-soft px-4 py-2.5 shadow-sticker-sm sm:rounded-full">
      <span className="flex items-center gap-2 pl-1 text-sm font-semibold">
        Selecionados
        <Badge variant="pink">{count}</Badge>
      </span>
      <div className="flex flex-wrap items-center gap-2">
        <StickerButton tone="mint" size="sm" onClick={onRestaurar}>Restaurar vínculo</StickerButton>
        <StickerButton tone="ghost" size="sm" onClick={onRomper}><Undo2 className="h-4 w-4" /> Romper vínculo</StickerButton>
        <StickerButton tone="ghost" size="sm" onClick={onClose}><X className="h-4 w-4" /> Fechar</StickerButton>
      </div>
    </div>
  );
}

/* ============================== Card ============================== */
function ClienteCard({
  c, destaque = false, selectMode, selected, onToggle, onVinculo,
}: {
  c: Cliente;
  /* Washi é destaque de um card só por tela (DESIGN.md): o primeiro da grade. */
  destaque?: boolean;
  selectMode: boolean; selected: boolean;
  onToggle: () => void; onVinculo: () => void;
}) {
  const totalProjetos = c.projetos.length;
  const concluidos = c.projetos.filter((p) => p.status === "CONCLUIDO").length;
  const ativos = c.projetos.filter((p) => p.status === "EM_ANDAMENTO").length;
  const orcamentoTotal = c.projetos.reduce((acc, p) => acc + (p.orcamento || 0), 0);
  /* Quem decide qual prazo mostrar, e se ele passou, é `lib/clientes` — a
     mesma função que a tela de detalhe usa. Ver o comentário de lá. */
  const prazo = prazoEmAberto(c.projetos);

  /* Os três números como adesivos pastel colados no card, cada um com seu
     tom e um girinho — endireitam no hover do card. Fundo `-soft` com texto
     `ink` é o par que continua legível no escuro da Abigail. */
  const stats = [
    { valor: totalProjetos, rotulo: "Projetos", tom: "bg-pink-soft", giro: "-rotate-1" },
    { valor: concluidos, rotulo: "Concluídos", tom: "bg-mint-soft", giro: "rotate-1" },
    { valor: ativos, rotulo: "Ativos", tom: "bg-butter-soft", giro: "-rotate-1" },
  ];

  return (
    <StitchedCard
      washi={destaque}
      className={`group h-full gap-4 px-5 py-5 hover:-translate-y-1 ${selected ? "ring-2 ring-lilac-deep ring-offset-2 ring-offset-background" : ""}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {/* <img> cru mostrava o ícone de imagem quebrada quando a URL do
              avatar falhava; o Avatar do Radix cai nas iniciais sozinho */}
          <Avatar className="size-12 shrink-0 ring-4 ring-pink/50">
            <AvatarImage src={c.avatar || undefined} alt={c.nome} className="object-cover" />
            <AvatarFallback className="bg-pink-soft font-display text-base font-semibold text-ink">
              {iniciais(c.nome)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            {/*
              O nome fica com a linha inteira.

              Ele dividia espaço com um badge `shrink-0` de ~90px, dentro de
              um cartão de grade que já é estreito — e o nome, que é a única
              coisa que identifica o cliente numa tela chamada "Clientes",
              era quem absorvia toda a perda: sobrava "Mari…", "Joã…".

              E o badge só aparece quando diz algo. "Vínculo ativo" estava em
              todos os cartões; uma pílula que se repete em toda linha não
              informa, só cobra largura. O vínculo rompido é a exceção — essa
              sim precisa saltar.
            */}
            <div className="flex items-center gap-2">
              <h4 className="min-w-0 truncate font-display text-lg font-semibold leading-tight">{c.nome}</h4>
              {!c.vinculado && (
                <Badge variant="butter" className="shrink-0 dark:text-[#7a5510]">
                  <HeartCrack /> Vínculo rompido
                </Badge>
              )}
            </div>
            {/*
              * E-mail e telefone, um por linha.
              *
              * Lado a lado eles dividiam ~250px dentro de um cartão de 367px
              * e os DOIS eram cortados — medido: e-mail 104px de 125px,
              * telefone 60px de 73px. Nenhum dos dois ficava legível, e são
              * os dois caminhos para falar com a pessoa, que é para o que
              * esta tela serve. Empilhados cada um tem a largura inteira; o
              * cartão cresce uma linha, que é barato perto de um e-mail que
              * não dá para ler.
              *
              * A altura mínima reserva a segunda linha mesmo sem telefone,
              * para os adesivos de número alinharem entre cards vizinhos.
              */}
            <div className="flex min-h-9 min-w-0 flex-col justify-center gap-0.5 text-xs font-semibold text-muted-foreground">
              <span className="flex min-w-0 items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 shrink-0 text-lilac-deep" />
                <span className="truncate" title={c.email}>{c.email}</span>
              </span>
              {c.telefone && (
                <span className="flex min-w-0 items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 shrink-0 text-lilac-deep" />
                  {/* O `title` que o e-mail já tinha: os dois são cortados
                      nesta linha, e os dois são para onde se liga. */}
                  <span className="truncate" title={telefoneLegivel(c.telefone)}>
                    {telefoneLegivel(c.telefone)}
                  </span>
                </span>
              )}
            </div>
          </div>
        </div>
        {selectMode ? (
          <input
            type="checkbox"
            className="mt-1 size-5 shrink-0 cursor-pointer accent-[var(--pink-deep)]"
            checked={selected}
            onChange={onToggle}
            aria-label={`Selecionar ${c.nome}`}
          />
        ) : (
          /* Sem editar nem excluir: nome, e-mail e conta são do cliente. O que
             o designer decide é se ele fica na carteira. */
          <button
            type="button"
            onClick={onVinculo}
            aria-label={`${c.vinculado ? "Romper" : "Restaurar"} vínculo com ${c.nome}`}
            title={c.vinculado ? "Romper vínculo" : "Restaurar vínculo"}
            className={`grid size-9 shrink-0 place-items-center rounded-full bg-lilac-soft text-ink shadow-sticker-sm transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              c.vinculado ? "hover:bg-pink-soft hover:text-destructive" : "hover:bg-mint-soft"
            }`}
          >
            {c.vinculado ? <HeartCrack className="h-4 w-4" /> : <Undo2 className="h-4 w-4" />}
          </button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2.5 text-center">
        {stats.map((s) => (
          <div
            key={s.rotulo}
            className={`rounded-2xl px-2 py-2.5 shadow-sticker-sm transition-transform duration-300 group-hover:rotate-0 ${s.tom} ${s.giro}`}
          >
            <div className="font-display text-xl font-semibold leading-none">{s.valor}</div>
            <p className="mt-1 text-[11px] font-bold uppercase tracking-wide text-ink/75">{s.rotulo}</p>
          </div>
        ))}
      </div>

      {/*
        * Saiu daqui uma barra de "Artes aprovadas X/Y".
        *
        * Ela estava atrás de `totalArtes > 0`, e `totalArtes` somava `p.artes`
        * — que o `reload` sempre preenchia com `[]`. A condição nunca foi
        * verdadeira: ninguém jamais viu essa barra. Trazer a contagem do
        * servidor era possível, mas seria uma quarta métrica num cartão que já
        * tem projetos, orçamento e prazo — o caminho oposto ao que a tela de
        * detalhe tomou, onde cinco cartões de número viraram uma frase.
        */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {/*
          * "Atrasado" em rosa forte quando passou.
          *
          * A data sozinha não decide nada: "01/10/2025" tinha a mesma cara de
          * um prazo que vence mês que vem, e esta é a tela onde se varre a
          * carteira para escolher quem cobrar hoje. O rótulo carrega o estado
          * porque a frase por extenso ("atrasado há 375 dias") não cabe ao
          * lado do orçamento — e, ao abrir o cliente, é ela que aparece.
          */}
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-bold shadow-sticker-sm ${
            prazo?.atrasado
              ? "bg-pink text-[#7a2d52] dark:bg-pink-soft dark:text-pink"
              : "bg-sky-soft text-ink"
          }`}
        >
          <Calendar className="h-3.5 w-3.5 shrink-0" />
          {prazo?.atrasado ? "Atrasado" : "Prazo"}
          <span className="font-extrabold">{prazo?.dia ?? "—"}</span>
        </span>
        <AdminOnly>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-lilac-soft px-3 py-1 font-semibold text-ink shadow-sticker-sm">
            <span className="text-muted-foreground">Orçamento</span>
            <span className="font-extrabold">{formatBRLFromCents(orcamentoTotal)}</span>
          </span>
        </AdminOnly>
      </div>

      {/* `mt-auto` cola o Abrir no rodapé: na grade de alturas iguais, o
          botão fica na mesma linha em todos os cards da fileira. */}
      <div className="mt-auto flex justify-end pt-1">
        <StickerButton tone="lilac" size="sm" asChild>
          <Link href={`/clientes/${c.id}`}>Abrir <ChevronRight className="h-3.5 w-3.5" /></Link>
        </StickerButton>
      </div>
    </StitchedCard>
  );
}

/* ============================== Quadro ============================== */
/*
 * Mini card do quadro: mesma linguagem do cartão (costura, avatar com anel
 * pastel, Abrir lilás), só que em uma linha. As ações de vínculo continuam
 * sendo as mesmas chamadas inline de antes — mudou a roupa, não o gesto.
 */
function ClienteMiniCard({
  c, acaoRotulo, onAcao,
}: {
  c: Cliente; acaoRotulo: string; onAcao: () => void;
}) {
  return (
    <StitchedCard className="gap-0 px-4 py-3.5 hover:-translate-y-0.5">
      <div className="flex flex-wrap items-center gap-3">
        <Avatar className="size-9 shrink-0 ring-[3px] ring-pink/50">
          <AvatarImage src={c.avatar || undefined} alt={c.nome} className="object-cover" />
          <AvatarFallback className="bg-pink-soft font-display text-xs font-semibold text-ink">
            {iniciais(c.nome)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display font-semibold leading-tight">{c.nome}</p>
          <p className="truncate text-xs font-semibold text-muted-foreground" title={c.email}>{c.email}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <StickerButton tone="ghost" size="sm" onClick={onAcao}>{acaoRotulo}</StickerButton>
          <StickerButton tone="lilac" size="sm" asChild>
            <Link href={`/clientes/${c.id}`}>Abrir</Link>
          </StickerButton>
        </div>
      </div>
    </StitchedCard>
  );
}

function ColunaQuadro({
  titulo, tom, clientes, children,
}: {
  titulo: string;
  /* Véu pastel da coluna + ponto do cabeçalho, no mesmo tom. */
  tom: { veu: string; ponto: string };
  clientes: number;
  children: React.ReactNode;
}) {
  return (
    <section className={`rounded-[var(--radius)] border border-border p-4 ${tom.veu}`}>
      <header className="flex items-center gap-2 px-1 pb-3 pt-1">
        <span aria-hidden className={`size-2.5 rounded-full shadow-sticker-sm ${tom.ponto}`} />
        <h4 className="font-display text-base font-semibold">{titulo}</h4>
        <span className="ml-auto rounded-full bg-card px-2.5 py-0.5 text-xs font-extrabold shadow-sticker-sm">
          {clientes}
        </span>
      </header>
      <div className="space-y-3">
        {clientes === 0 ? (
          <p className="rounded-2xl border-2 border-dashed border-stitch px-4 py-6 text-center text-sm font-semibold text-muted-foreground">
            Nenhum cliente por aqui.
          </p>
        ) : children}
      </div>
    </section>
  );
}

/* ============================== Página ============================== */
export default function ClientesPage() {
  const { user } = useAuth();

  // data
  const [rows, setRows] = useState<Cliente[]>([]);
  const [filtered, setFiltered] = useState<Cliente[]>([]);
  const [loading, setLoading] = useState(true);
  const [loaderLine, setLoaderLine] = useState<(typeof LOADER_LINES)[number]>(LOADER_LINES[0]);
  /*
   * O erro guarda `status` junto da mensagem porque as causas pedem respostas
   * diferentes: `0` é "não cheguei no servidor" (conexão sua, ou a API fora do
   * ar) e não adianta recarregar na hora; 5xx é nosso e recarregar às vezes
   * resolve. A tela mostrava "Deu ruim por aqui" para tudo — tinha a mensagem
   * na mão e escondia, que é o que torna este erro caro de diagnosticar.
   */
  const [error, setError] = useState<{ mensagem: string; status: number } | null>(null);

  // ui
  const [mode, setMode] = useState<Mode>("cards");
  const [openClienteWizard, setOpenClienteWizard] = useState(false);

  /**
   * `?novo=1` abre o cadastro direto.
   *
   * Não existe rota `/clientes/novo` — quem tentava ir para lá caía na rota
   * dinâmica `[id]`, o app procurava um cliente chamado "novo" e devolvia
   * "Cliente não encontrado na sua carteira". Era para onde a trilha da tela
   * inicial mandava.
   *
   * Lido depois da montagem, e não no primeiro render: decidir isso durante o
   * SSR daria divergência de hidratação, porque o servidor não vê a URL do
   * navegador.
   */
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('novo') === '1') {
      setOpenClienteWizard(true);
      const url = new URL(window.location.href);
      url.searchParams.delete('novo');
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    }
  }, []);

  // filtros
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFiltro>("todos");
  const [prazoPreset, setPrazoPreset] = useState<"todos" | "7" | "30" | "90">("todos");
  const [orderBy, setOrderBy] = useState<"criadoEm" | "nome">("criadoEm");
  const [ascending, setAscending] = useState(false);

  // seleção em massa
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const selectedIds = useMemo(() => Object.entries(selected).filter(([, v]) => v).map(([k]) => k), [selected]);

  // loader frases
  useEffect(() => {
    if (!loading) return;
    const id = setInterval(() => {
      setLoaderLine((prev) => LOADER_LINES[(LOADER_LINES.indexOf(prev as any) + 1) % LOADER_LINES.length]);
    }, 1600);
    return () => clearInterval(id);
  }, [loading]);

  // fetch
  const reload = async () => {
    setLoading(true);
    try {
      /*
       * Uma requisição, respondida pelo banco.
       *
       * Eram duas: `getAll('/projetos')` — que pagina de cem em cem até vinte
       * páginas — mais `/vinculos/rompidos`, e o agrupamento por pessoa
       * acontecia aqui em memória. Para desenhar uma lista de cinco clientes,
       * o app baixava todos os projetos do designer; e `getAll` parava na
       * vigésima página em silêncio, então passando de dois mil projetos um
       * cliente sumia da carteira sem que nada dissesse que sumiu.
       */
      setRows(await clientesApi.listar());
      setError(null);
    } catch (e: any) {
      setError({ mensagem: e?.message ?? "Erro ao carregar clientes", status: e?.status ?? -1 });
    } finally {
      setLoading(false);
    }
  };
  // A supressão que havia aqui deixou de ser necessária quando `reload`
  // passou a ser uma chamada só, sem as dependências que o lint reclamava.
  useEffect(() => { void reload(); }, []);

  // filtros client-side
  useEffect(() => {
    let f = rows;

    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      f = f.filter((c) =>
        c.nome.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.telefone ?? "").toLowerCase().includes(q) ||
        c.projetos.some((p) => p.nome.toLowerCase().includes(q))
      );
    }

    if (statusFilter !== "todos") {
      f = f.filter((c) => (statusFilter === "vinculado" ? c.vinculado : !c.vinculado));
    }

    if (prazoPreset !== "todos") {
      const days = Number(prazoPreset);
      const until = new Date().getTime() + days * 24 * 60 * 60 * 1000;
      f = f.filter((c) =>
        c.projetos.some((p) => (p.prazo ? new Date(p.prazo).getTime() <= until : false))
      );
    }

    const sorted = [...f].sort((a, b) => {
      if (orderBy === "nome") return a.nome.localeCompare(b.nome) * (ascending ? 1 : -1);
      const at = new Date(a.criadoEm).getTime();
      const bt = new Date(b.criadoEm).getTime();
      return (bt - at) * (ascending ? -1 : 1);
    });

    setFiltered(sorted);
  }, [rows, searchTerm, statusFilter, prazoPreset, orderBy, ascending]);

  const estatisticas = useMemo(() => ({
    total: rows.length,
    ativos: rows.filter((c) => c.vinculado).length,
    inativos: rows.filter((c) => !c.vinculado).length,
  }), [rows]);

  // seleção em massa
  const toggleSelect = (id: string) => setSelected((prev) => ({ ...prev, [id]: !prev[id] }));

  /**
   * Rompe ou restaura o vínculo com os clientes selecionados. Não mexe na
   * conta de ninguém — o cliente só sai (ou volta) para a carteira, e os
   * projetos e conversas seguem onde estavam.
   */
  const bulkToggleVinculo = async (vinculado: boolean) => {
    if (!selectedIds.length) return;
    const acao = vinculado ? "restaurar" : "romper";
    try {
      setRows((prev) => prev.map((c) => selectedIds.includes(c.id) ? { ...c, vinculado } : c));
      await Promise.all(selectedIds.map((id) => (acao === 'romper' ? clientesApi.romperVinculo(id) : clientesApi.restaurarVinculo(id))));
      toast.success(vinculado ? "Vínculos restaurados." : "Vínculos rompidos.");
    } catch (e: any) {
      toast.error(e?.message ?? `Erro ao ${acao} vínculo`);
      await reload();
    } finally { setSelected({}); setSelectMode(false); }
  };

  const [paraRomper, setParaRomper] = useState<Cliente | null>(null);

  /** O mesmo gesto para um cliente só, no cartão e no quadro. */
  const alterarVinculo = async (cliente: Cliente, vinculado: boolean) => {
    const marcar = (valor: boolean) =>
      setRows((prev) => prev.map((c) => (c.id === cliente.id ? { ...c, vinculado: valor } : c)));
    marcar(vinculado);
    try {
      await (vinculado ? clientesApi.restaurarVinculo(cliente.id) : clientesApi.romperVinculo(cliente.id));
      toast.success(vinculado ? "Vínculo restaurado." : "Vínculo rompido.");
    } catch (e: any) {
      marcar(!vinculado);
      toast.error(e?.message ?? "Não foi possível alterar o vínculo.");
    }
  };

  // loading / error
  if (loading) {
    const veus = ["bg-pink-soft/60", "bg-mint-soft/60", "bg-butter-soft/60"];
    return (
      <PageShell>
        <div className="flex flex-col items-center gap-3 pt-8">
          <Loader2 className="h-8 w-8 animate-spin text-lilac-deep" />
          <p className="text-sm font-semibold text-muted-foreground">{loaderLine}</p>
        </div>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className={`h-44 animate-pulse rounded-[var(--radius)] border-2 border-dashed border-stitch ${veus[i % veus.length]}`}
            />
          ))}
        </div>
      </PageShell>
    );
  }
  if (error) {
    const semServidor = error.status === 0;
    return (
      <PageShell>
        <StitchedCard washi className="mx-auto mt-10 max-w-md items-center gap-2 px-6 py-8 text-center">
          <p className="font-display text-xl font-semibold">
            {semServidor ? "Não foi possível conectar ao VIU" : "Não foi possível carregar seus clientes"}
          </p>
          <p className="text-sm font-semibold text-muted-foreground">{error.mensagem}</p>
          {semServidor && (
            <p className="text-sm font-semibold text-muted-foreground">
              Verifique sua conexão e tente novamente. Se o problema continuar, tente mais tarde.
            </p>
          )}
          <StickerButton tone="pink" className="mt-3" onClick={reload}>Tentar de novo</StickerButton>
        </StitchedCard>
      </PageShell>
    );
  }

  const empty = filtered.length === 0;
  const temFiltroCliente = !!searchTerm || statusFilter !== "todos" || prazoPreset !== "todos";
  const limparFiltrosCliente = () => {
    setSearchTerm("");
    setStatusFilter("todos");
    setPrazoPreset("todos");
  };

  const vinculados = filtered.filter((c) => c.vinculado);
  const rompidos = filtered.filter((c) => !c.vinculado);

  return (
    <PageShell>
      {/* Header: o Sparkle vem do PageHeader — nada de ✦ no título. */}
      <PageHeader
        title={
          <>
            Clientes
            <Badge variant="pink">
              {estatisticas.total} {estatisticas.total === 1 ? "cliente" : "clientes"}
            </Badge>
          </>
        }
        description="Encontre os contatos e os projetos de cada cliente."
        actions={
          <>
            {rows.length > 0 && (
              <div
                role="group"
                aria-label="Modo de visualização"
                className="flex items-center gap-1 rounded-full border-2 border-dashed border-stitch bg-lilac-soft/70 p-1"
              >
                {(
                  [
                    { valor: "cards", rotulo: "Cartões", Icone: LayoutGrid },
                    { valor: "board", rotulo: "Quadro", Icone: SquareKanban },
                  ] as const
                ).map(({ valor, rotulo, Icone }) => (
                  <button
                    key={valor}
                    type="button"
                    aria-pressed={mode === valor}
                    onClick={() => setMode(valor)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 font-display text-sm font-semibold transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      mode === valor
                        ? "bg-card text-ink shadow-sticker-sm"
                        : "text-muted-foreground hover:text-ink"
                    }`}
                  >
                    <Icone className="h-4 w-4" />
                    {rotulo}
                  </button>
                ))}
              </div>
            )}
            <StickerButton tone="pink" onClick={() => setOpenClienteWizard(true)}>
              <Plus className="h-4 w-4" /> Novo cliente
            </StickerButton>
          </>
        }
      />

      {/* Filtros só ajudam quando há clientes para encontrar. */}
      {rows.length > 0 && (
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-lilac-deep" />
            <StitchedInput
              placeholder="Buscar por nome, e-mail, telefone ou projeto…"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="rounded-full border-2 border-dashed pl-11 shadow-sticker-sm"
            />
          </div>

          <Select value={statusFilter} onValueChange={(v: StatusFiltro) => setStatusFilter(v)}>
            <SelectTrigger className={`${CLASSE_SELECT} sm:w-[170px]`}><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos</SelectItem>
              <SelectItem value="vinculado">Vínculo ativo</SelectItem>
              <SelectItem value="rompido">Vínculo rompido</SelectItem>
            </SelectContent>
          </Select>

          <Select value={prazoPreset} onValueChange={(v: any) => setPrazoPreset(v)}>
            <SelectTrigger className={`${CLASSE_SELECT} sm:w-[170px]`}><SelectValue placeholder="Prazo" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os prazos</SelectItem>
              <SelectItem value="7">Até 7 dias</SelectItem>
              <SelectItem value="30">Até 30 dias</SelectItem>
              <SelectItem value="90">Até 90 dias</SelectItem>
            </SelectContent>
          </Select>

          <Select value={orderBy} onValueChange={(v: any) => setOrderBy(v)}>
            <SelectTrigger className={`${CLASSE_SELECT} sm:w-[180px]`}><SelectValue placeholder="Ordenar por" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="criadoEm">Mais recente</SelectItem>
              <SelectItem value="nome">Nome</SelectItem>
            </SelectContent>
          </Select>

          <StickerButton
            tone="ghost"
            size="sm"
            className="h-11 px-4"
            aria-pressed={ascending}
            onClick={() => setAscending((s) => !s)}
          >
            {ascending ? <>Asc <ArrowUp className="h-3.5 w-3.5" /></> : <>Desc <ArrowDown className="h-3.5 w-3.5" /></>}
          </StickerButton>

          <StickerButton
            tone={selectMode ? "lilac" : "ghost"}
            size="sm"
            className="h-11 px-4"
            aria-pressed={selectMode}
            onClick={() => { setSelectMode((s) => !s); setSelected({}); }}
          >
            <Settings2 className="h-4 w-4" />
            {selectMode ? "Cancelar seleção" : "Selecionar"}
          </StickerButton>
        </div>
      )}

      {/* Conteúdo por modo */}
      <Tabs value={mode}>
        <TabsContent value="cards" className="mt-0">
          {empty ? (
            temFiltroCliente ? (
              <EmptyState
                title="Nenhum cliente com esses filtros"
                description="Tente outro termo ou limpe os filtros para ver a carteira inteira de novo."
                actionLabel="Limpar filtros"
                onAction={limparFiltrosCliente}
              />
            ) : (
              <EmptyState
                title="Nenhum cliente ainda"
                description="Os clientes adicionados ao criar projetos aparecem aqui automaticamente. Você também pode salvar um contato antes de criar o projeto."
                actionLabel="Adicionar cliente"
                onAction={() => setOpenClienteWizard(true)}
              />
            )
          ) : (
            <>
              <BulkBarClientes
                count={selectedIds.length}
                onClose={() => { setSelectMode(false); setSelected({}); }}
                onRestaurar={() => bulkToggleVinculo(true)}
                onRomper={() => bulkToggleVinculo(false)}
              />
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {filtered.map((c, i) => (
                  <ClienteCard
                    key={c.id}
                    c={c}
                    destaque={i === 0}
                    selectMode={selectMode}
                    selected={!!selected[c.id]}
                    onToggle={() => setSelected((prev) => ({ ...prev, [c.id]: !prev[c.id] }))}
                    onVinculo={() => (c.vinculado ? setParaRomper(c) : void alterarVinculo(c, true))}
                  />
                ))}
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="board" className="mt-0">
          <div className="grid items-start gap-5 lg:grid-cols-2">
            <ColunaQuadro
              titulo="Vínculo ativo"
              tom={{ veu: "bg-mint-soft/50", ponto: "bg-mint-deep" }}
              clientes={vinculados.length}
            >
              {vinculados.map((c) => (
                <ClienteMiniCard
                  key={c.id}
                  c={c}
                  acaoRotulo="Romper vínculo"
                  onAcao={() => setParaRomper(c)}
                />
              ))}
            </ColunaQuadro>

            <ColunaQuadro
              titulo="Vínculo rompido"
              tom={{ veu: "bg-butter-soft/60", ponto: "bg-butter-deep" }}
              clientes={rompidos.length}
            >
              {rompidos.map((c) => (
                <ClienteMiniCard
                  key={c.id}
                  c={c}
                  acaoRotulo="Restaurar vínculo"
                  onAcao={() => void alterarVinculo(c, true)}
                />
              ))}
            </ColunaQuadro>
          </div>
        </TabsContent>
      </Tabs>

      <AlertDialog open={!!paraRomper} onOpenChange={(aberto) => { if (!aberto) setParaRomper(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Romper o vínculo com {paraRomper?.nome}?</AlertDialogTitle>
            <AlertDialogDescription>
              Projetos e conversas ficam onde estão, e a conta do cliente não muda. Você pode
              restaurar o vínculo quando quiser.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: "destructive" })}
              onClick={() => { if (paraRomper) void alterarVinculo(paraRomper, false); }}
            >
              Romper vínculo
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Wizard de cliente */}
      <ClienteWizard
        open={openClienteWizard}
        onOpenChange={setOpenClienteWizard}
        onCreated={() => {
          toast.success("Cliente salvo na sua carteira.");
          reload();
        }}
      />
    </PageShell>
  );
}
