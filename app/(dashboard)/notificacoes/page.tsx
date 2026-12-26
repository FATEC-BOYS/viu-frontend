'use client';

/*
 * A caixa de entrada do VIU.
 *
 * Esta tela dizia coisas que o servidor nunca confirmou. Os filtros de tipo
 * vinham de uma lista escrita à mão, copiada de um enum que o sistema havia
 * parado de falar: dos seis tipos oferecidos, quatro nenhum serviço emitia —
 * clicar neles só sabia devolver "sem notificações" — e dez tipos que existiam
 * de fato não tinham rótulo, então a notificação mais importante do produto
 * aparecia escrita `APROVACAO_SOLICITADA`. O seed sustentava a ilusão porque
 * semeava justamente o vocabulário da lista.
 *
 * Agora tipo, rótulo e contagem vêm do servidor, e o filtro acontece lá: em
 * memória, sobre um `?limit=100` fixo, filtrar escondia o que houvesse além da
 * centésima linha sem avisar que estava escondendo.
 */

import PageShell from "@/components/layout/PageShell";
import PageHeader from "@/components/layout/PageHeader";
import StickerButton from "@/components/atoms/StickerButton";
import StitchedCard from "@/components/atoms/StitchedCard";
import EmptyState from "@/components/molecules/EmptyState";
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { ChipPopover, ChipOption } from '@/components/filtros/ChipDeFiltro';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';

import {
  Bell, CheckCheck, Clock, FileText, ImageIcon, Loader2, MessageSquare,
  Receipt, Trash2, CheckCircle2, XCircle, CreditCard, UserMinus, ChevronRight, LifeBuoy,
} from 'lucide-react';

import {
  destinoDaNotificacao, excluirNotificacao, listFacetasDeNotificacoes,
  listNotificacoes, marcarComoLida, marcarTodasComoLidas,
  type FacetasDeNotificacoes, type Notificacao,
} from '@/lib/notificacoes';

/*
 * Só o ícone mora aqui — é decisão de apresentação. O nome do tipo vem do
 * servidor junto com o tipo, que é o que impede a lista de envelhecer sozinha.
 * Tipo sem entrada cai no sino, sem nada quebrar.
 */
const ICONE_POR_TIPO: Record<string, typeof Bell> = {
  APROVACAO_SOLICITADA: Clock,
  LEMBRETE_APROVACAO: Clock,
  ARTE_APROVADA: CheckCircle2,
  ARTE_REJEITADA: XCircle,
  NOVO_FEEDBACK: MessageSquare,
  FATURA_GERADA: Receipt,
  PAGAMENTO_CONFIRMADO: CreditCard,
  ESTORNO: Receipt,
  CLIENTE_RECUSOU_CADASTRO: UserMinus,
  ASSINATURA_RENOVADA: FileText,
  ASSINATURA_CANCELADA: FileText,
  ASSINATURA_PAUSADA: FileText,
  CHAMADO_ABERTO: LifeBuoy,
  CHAMADO_MENSAGEM: MessageSquare,
  CHAMADO_RESPONDIDO: MessageSquare,
  CHAMADO_RESOLVIDO: CheckCircle2,
  SISTEMA: Bell,
  NOVA_ARTE: ImageIcon,
};

/*
 * O tom pastel do chip do ícone, pelo clima do aviso: espera é manteiga,
 * boa notícia é menta, recusa/estorno é rosa, conversa é lilás/azul.
 * Tipo sem entrada cai no lilás, igual ao sino.
 */
const TOM_POR_TIPO: Record<string, string> = {
  APROVACAO_SOLICITADA: 'bg-butter-soft text-butter-deep',
  LEMBRETE_APROVACAO: 'bg-butter-soft text-butter-deep',
  ARTE_APROVADA: 'bg-mint-soft text-mint-deep',
  ARTE_REJEITADA: 'bg-pink-soft text-pink-deep',
  NOVO_FEEDBACK: 'bg-lilac-soft text-lilac-deep',
  FATURA_GERADA: 'bg-butter-soft text-butter-deep',
  PAGAMENTO_CONFIRMADO: 'bg-mint-soft text-mint-deep',
  ESTORNO: 'bg-pink-soft text-pink-deep',
  CLIENTE_RECUSOU_CADASTRO: 'bg-pink-soft text-pink-deep',
  ASSINATURA_RENOVADA: 'bg-mint-soft text-mint-deep',
  ASSINATURA_CANCELADA: 'bg-pink-soft text-pink-deep',
  ASSINATURA_PAUSADA: 'bg-butter-soft text-butter-deep',
  CHAMADO_ABERTO: 'bg-pink-soft text-pink-deep',
  CHAMADO_MENSAGEM: 'bg-lilac-soft text-lilac-deep',
  CHAMADO_RESPONDIDO: 'bg-lilac-soft text-lilac-deep',
  CHAMADO_RESOLVIDO: 'bg-mint-soft text-mint-deep',
  SISTEMA: 'bg-lilac-soft text-lilac-deep',
  NOVA_ARTE: 'bg-sky-soft text-ink',
};

/*
 * O ChipPopover não aceita className (é compartilhado com Artes/Projetos),
 * então o adesivo pastel mora no invólucro: ele veste o botão do chip sem
 * tocar no componente. O filtro aplicado continua se anunciando no texto
 * ("Tipo: Arte aprovada"), como já era.
 */
const chipAdesivo = (pastel: string) =>
  `[&>button]:rounded-full [&>button]:border-2 [&>button]:border-sticker-outline [&>button]:font-display [&>button]:font-semibold [&>button]:text-ink [&>button]:shadow-sticker-sm [&>button]:transition hover:[&>button]:-translate-y-0.5 ${pastel}`;

function quando(iso: string) {
  if (!iso) return '';
  const d = new Date(iso);
  const horas = Math.floor((Date.now() - d.getTime()) / 3_600_000);
  if (horas < 1) return 'agora há pouco';
  if (horas < 24) return `${horas}h atrás`;
  const dias = Math.floor(horas / 24);
  if (dias < 7) return `${dias}d atrás`;
  return d.toLocaleDateString('pt-BR');
}

const POR_PAGINA = [20, 50, 100];

function Notificacoes() {
  const router = useRouter();
  const params = useSearchParams();

  const tipo = params.get('tipo') ?? '';
  const canal = params.get('canal') ?? '';
  const statusParam = params.get('lida');
  const lida = statusParam === null ? undefined : statusParam === 'true';
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1);
  const limit = Number(params.get('limit') ?? '20') || 20;

  const [itens, setItens] = useState<Notificacao[]>([]);
  const [total, setTotal] = useState(0);
  const [naoLidas, setNaoLidas] = useState(0);
  const [paginas, setPaginas] = useState(1);
  const [facetas, setFacetas] = useState<FacetasDeNotificacoes>({ tipos: [], canais: [] });
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [aExcluir, setAExcluir] = useState<Notificacao | null>(null);

  const setParam = useCallback((chave: string, valor: string | null) => {
    const p = new URLSearchParams(params.toString());
    if (valor === null || valor === '') p.delete(chave);
    else p.set(chave, valor);
    // Mudar de filtro volta para a primeira página; mudar de página, não.
    if (chave !== 'page') p.delete('page');
    router.replace(`/notificacoes${p.toString() ? `?${p}` : ''}`);
  }, [params, router]);

  const carregar = useCallback(async () => {
    setCarregando(true);
    /*
     * `allSettled`, e não `all`: as facetas são o cromo do filtro, a lista é o
     * conteúdo. Amarrar as duas faz uma faceta que falhou apagar a caixa de
     * entrada inteira — inclusive durante um deploy em que a tela sobe antes
     * de o servidor conhecer `/notificacoes/facetas`. Sem chip dá para ler as
     * notificações; sem notificação não há tela.
     */
    const [resLista, resFacetas] = await Promise.allSettled([
      listNotificacoes({ tipo: tipo || undefined, canal: canal || undefined, lida, page, limit }),
      listFacetasDeNotificacoes(),
    ]);

    if (resLista.status === 'fulfilled') {
      setItens(resLista.value.itens);
      setTotal(resLista.value.total);
      setNaoLidas(resLista.value.naoLidas);
      setPaginas(Math.max(1, resLista.value.paginas));
      setErro(null);
    } else {
      setErro('Não foi possível carregar as notificações.');
    }

    // Sem facetas os chips somem, mas um filtro que já está na URL continua
    // valendo: quem filtra é o servidor, não a lista de opções.
    setFacetas(resFacetas.status === 'fulfilled' ? resFacetas.value : { tipos: [], canais: [] });

    setCarregando(false);
  }, [tipo, canal, lida, page, limit]);

  useEffect(() => { void carregar(); }, [carregar]);

  const rotuloDoTipo = useMemo(() => {
    const m = new Map(facetas.tipos.map((t) => [t.tipo, t.rotulo]));
    // Sem rótulo conhecido, o próprio valor: sumir seria pior que ficar feio.
    return (t: string) => m.get(t) ?? t;
  }, [facetas.tipos]);

  const temFiltro = Boolean(tipo || canal || lida !== undefined);

  async function alternarLida(n: Notificacao) {
    const proxima = !n.lida;
    setItens((prev) => prev.map((x) => (x.id === n.id ? { ...x, lida: proxima } : x)));
    setNaoLidas((v) => Math.max(0, v + (proxima ? -1 : 1)));
    try {
      await marcarComoLida(n.id, proxima);
    } catch {
      // Desfaz: deixar a linha marcada sem o servidor concordar é a mesma
      // mentira que esta tela tinha, só que mais difícil de perceber.
      setItens((prev) => prev.map((x) => (x.id === n.id ? { ...x, lida: n.lida } : x)));
      setNaoLidas((v) => Math.max(0, v + (proxima ? 1 : -1)));
    }
  }

  async function marcarTodas() {
    // Limpa na tela junto com o clique: esperar a recarga para apagar o
    // destaque fazia parecer que o botão não tinha feito nada. Se o servidor
    // recusar, a recarga devolve a verdade antes do aviso de erro.
    setItens((prev) => (lida === false ? [] : prev.map((x) => ({ ...x, lida: true }))));
    setNaoLidas(0);
    try {
      await marcarTodasComoLidas();
      await carregar();
    } catch {
      await carregar();
      setErro('Não foi possível marcar todas como lidas.');
    }
  }

  async function confirmarExclusao() {
    const alvo = aExcluir;
    if (!alvo) return;
    setAExcluir(null);
    try {
      await excluirNotificacao(alvo.id);
      await carregar();
    } catch {
      setErro('Não foi possível excluir a notificação.');
    }
  }

  if (carregando && itens.length === 0) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-muted-foreground" />
        <span className="text-sm text-muted-foreground">Carregando notificações…</span>
      </div>
    );
  }

  return (
    <PageShell>
      <PageHeader
        title="Notificações"
        description="Acompanhe os avisos sobre aprovações, comentários, convites e pagamentos."
        actions={
          <>
            <span className="inline-flex items-center rounded-full bg-lilac-soft px-3 py-1 text-xs font-bold text-ink-soft">
              {/* O número do servidor, não o da página: contar as linhas
                  carregadas fazia a tela discordar do sino da lateral. */}
              {temFiltro
                ? `${total} ${total === 1 ? 'resultado' : 'resultados'}`
                : `${total} ${total === 1 ? 'notificação' : 'notificações'}`}
              {naoLidas > 0 && ` · ${naoLidas} não ${naoLidas === 1 ? 'lida' : 'lidas'}`}
            </span>
            {naoLidas > 0 && (
              <StickerButton tone="lilac" onClick={marcarTodas}>
                <CheckCheck className="mr-2 h-4 w-4" />
                Marcar todas como lidas
              </StickerButton>
            )}
          </>
        }
      />

      {erro && (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm font-semibold text-destructive">
          {erro}
        </div>
      )}

      {/* Uma linha de chips. As opções vêm do servidor: existe porque há linha. */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className={chipAdesivo('[&>button]:bg-lilac-soft')}>
        <ChipPopover label="Tipo" valor={tipo ? rotuloDoTipo(tipo) : null}>
          <div className="grid">
            <ChipOption label="Todos os tipos" selected={!tipo} onClick={() => setParam('tipo', null)} />
            {facetas.tipos.map((t) => (
              <ChipOption
                key={t.tipo}
                label={`${t.rotulo} (${t.total})`}
                selected={tipo === t.tipo}
                onClick={() => setParam('tipo', t.tipo)}
              />
            ))}
          </div>
        </ChipPopover>
        </div>

        <div className={chipAdesivo('[&>button]:bg-pink-soft')}>
        <ChipPopover
          label="Status"
          valor={lida === undefined ? null : lida ? 'Lidas' : 'Não lidas'}
        >
          <div className="grid">
            <ChipOption label="Todas" selected={lida === undefined} onClick={() => setParam('lida', null)} />
            <ChipOption label="Não lidas" selected={lida === false} onClick={() => setParam('lida', 'false')} />
            <ChipOption label="Lidas" selected={lida === true} onClick={() => setParam('lida', 'true')} />
          </div>
        </ChipPopover>
        </div>

        {/*
         * Canal só aparece quando há mais de um. Hoje o sistema só entrega
         * dentro do app, então o filtro antigo tinha duas opções que não
         * casavam com nada e um selo "Sistema" repetido em toda linha.
         */}
        {facetas.canais.length > 1 && (
          <div className={chipAdesivo('[&>button]:bg-mint-soft')}>
          <ChipPopover label="Canal" valor={canal || null}>
            <div className="grid">
              <ChipOption label="Todos" selected={!canal} onClick={() => setParam('canal', null)} />
              {facetas.canais.map((c) => (
                <ChipOption
                  key={c.canal}
                  label={`${c.canal} (${c.total})`}
                  selected={canal === c.canal}
                  onClick={() => setParam('canal', c.canal)}
                />
              ))}
            </div>
          </ChipPopover>
          </div>
        )}

        {temFiltro && (
          <StickerButton tone="ghost" size="sm" onClick={() => router.replace('/notificacoes')}>
            Limpar filtros
          </StickerButton>
        )}
      </div>

      {itens.length > 0 ? (
        <>
          <StitchedCard className="gap-0 px-6 py-5">
            <ul className="divide-y divide-border/60">
              {itens.map((n) => (
                <LinhaDeNotificacao
                  key={n.id}
                  n={n}
                  onAlternarLida={() => void alternarLida(n)}
                  onExcluir={() => setAExcluir(n)}
                />
              ))}
            </ul>
          </StitchedCard>

          {paginas > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm text-muted-foreground">
                Página {page} de {paginas}
              </span>
              <div className="flex items-center gap-2">
                <Select value={String(limit)} onValueChange={(v) => setParam('limit', v)}>
                  <SelectTrigger className="h-8 w-[120px] rounded-full font-semibold">{limit}/página</SelectTrigger>
                  <SelectContent>
                    {POR_PAGINA.map((n) => (
                      <SelectItem key={n} value={String(n)}>{n}/página</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button variant="outline" size="sm" className="rounded-full font-semibold" disabled={page <= 1}
                        onClick={() => setParam('page', String(page - 1))}>
                  Anterior
                </Button>
                <Button variant="outline" size="sm" className="rounded-full font-semibold" disabled={page >= paginas}
                        onClick={() => setParam('page', String(page + 1))}>
                  Próxima
                </Button>
              </div>
            </div>
          )}
        </>
      ) : (
        <EmptyState
          title={temFiltro ? 'Nenhuma notificação com esses filtros' : 'Nada por aqui ainda'}
          description={
            temFiltro
              ? 'Tente limpar os filtros para ver tudo.'
              : 'Quando um cliente responder uma arte ou comentar, o aviso aparece aqui.'
          }
          actionLabel={temFiltro ? 'Limpar filtros' : undefined}
          onAction={temFiltro ? () => router.replace('/notificacoes') : undefined}
        />
      )}

      {/*
       * Excluir some com o aviso para sempre e não tem desfazer. Era um clique
       * só, do lado de "marcar como lida" — errar de botão custava a linha.
       */}
      <AlertDialog open={Boolean(aExcluir)} onOpenChange={(aberto) => !aberto && setAExcluir(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir esta notificação?</AlertDialogTitle>
            <AlertDialogDescription>
              {aExcluir?.titulo} — some da sua lista e não dá para recuperar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirmarExclusao()}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  );
}

/**
 * Duas linhas: o que aconteceu e o detalhe. O resto é meta.
 *
 * A linha inteira leva ao que o aviso está falando, quando há destino — antes
 * a notificação avisava e abandonava, sem caminho até a arte.
 */
function LinhaDeNotificacao({
  n, onAlternarLida, onExcluir,
}: {
  n: Notificacao;
  onAlternarLida: () => void;
  onExcluir: () => void;
}) {
  const Icone = ICONE_POR_TIPO[n.tipo] ?? Bell;
  const destino = destinoDaNotificacao(n);

  const corpo = (
    <>
      <span
        className={`grid size-10 shrink-0 place-items-center rounded-full border-2 border-sticker-outline shadow-sticker-sm ${
          n.lida ? 'bg-muted text-muted-foreground' : (TOM_POR_TIPO[n.tipo] ?? 'bg-lilac-soft text-lilac-deep')
        }`}
      >
        <Icone className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className={`truncate text-sm ${n.lida ? 'font-normal text-muted-foreground' : 'font-bold text-ink'}`}>{n.titulo}</span>
          {!n.lida && (
            <span className="size-2 shrink-0 rounded-full bg-pink-deep ring-2 ring-sticker-outline" aria-label="não lida" />
          )}
        </div>
        <p className={`line-clamp-1 text-sm ${n.lida ? 'text-muted-foreground/80' : 'text-muted-foreground'}`}>{n.conteudo}</p>
        {/*
         * Sem selo de tipo: o título já diz qual é ("Arte aprovada ✅", "Novo
         * feedback em X"), e repeti-lo logo abaixo é uma terceira linha que não
         * acrescenta nada. Quem distingue os tipos de relance é o ícone; o
         * rótulo continua servindo onde faz falta, no filtro.
         */}
        <span className="mt-1.5 inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
          {quando(n.criadoEm)}
        </span>
      </div>
      {destino && <ChevronRight className="mt-3 h-4 w-4 shrink-0 text-muted-foreground" />}
    </>
  );

  return (
    <li
      className={`group -mx-3 flex items-start gap-2 rounded-2xl px-3 py-3.5 transition ${
        n.lida ? 'hover:bg-lilac-soft/50' : 'bg-pink-soft/60 hover:bg-pink-soft'
      }`}
    >
      {destino ? (
        <Link href={destino} className="flex min-w-0 flex-1 items-start gap-3" onClick={() => !n.lida && onAlternarLida()}>
          {corpo}
        </Link>
      ) : (
        <div className="flex min-w-0 flex-1 items-start gap-3">{corpo}</div>
      )}

      <div className="flex shrink-0 items-center gap-1">
        <Button
          size="icon" variant="ghost" className="h-8 w-8 rounded-full hover:bg-mint-soft"
          title={n.lida ? 'Marcar como não lida' : 'Marcar como lida'}
          onClick={onAlternarLida}
        >
          <CheckCheck className={`h-4 w-4 ${n.lida ? 'text-muted-foreground' : 'text-mint-deep'}`} />
        </Button>
        <Button
          size="icon" variant="ghost"
          className="h-8 w-8 rounded-full text-muted-foreground hover:bg-pink-soft hover:text-pink-deep"
          title="Excluir" onClick={onExcluir}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    </li>
  );
}

/*
 * `useSearchParams` exige um limite de Suspense, senão a rota inteira vira
 * render dinâmico — mesmo padrão de /artes e /projetos.
 */
export default function NotificacoesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Carregando notificações…</div>}>
      <Notificacoes />
    </Suspense>
  );
}
