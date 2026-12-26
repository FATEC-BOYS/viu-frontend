'use client';

import Thumb from "@/components/layout/Thumb";
import EmptyState from "@/components/layout/EmptyState";
import { FadeIn } from "@/components/layout/Motion";
import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { api, getAll } from '@/lib/api';
import { listarRespostas, responder } from '@/lib/feedbacksDaArte';
import type { FeedbackItem } from '@/components/viewer/types';
import { toast } from 'sonner';

import { CardContent, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import StickerButton from '@/components/atoms/StickerButton';
import StitchedCard from '@/components/atoms/StitchedCard';
import StitchedInput from '@/components/atoms/StitchedInput';
import Sparkle from '@/components/atoms/Sparkle';
import Mascot from '@/components/atoms/Mascot';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  MessageSquare, Search, Mic, Check, RotateCcw, Eye, Download, PlusCircle,
  List, LayoutGrid, CalendarDays, Send,
} from 'lucide-react';

/* =========================
   Tipos
   ========================= */
/*
 * `tipo` é uma coluna String, não um enum do banco, e o backend grava três
 * valores nela: TEXTO, AUDIO e POSICIONAL. POSICIONAL mistura duas coisas que
 * não são a mesma — o meio (texto ou áudio) e o fato de o comentário ter um
 * ponto na arte, que já está em posicaoX/posicaoY. O union daqui dizia só
 * 'TEXTO' | 'AUDIO', então POSICIONAL vazava cru: o selo escrevia "POSICIONAL"
 * em caixa alta e, pior, `tipo === 'AUDIO'` dava falso — um áudio gravado em
 * cima da arte nunca ganhava player. O cliente falou e ninguém conseguia ouvir.
 */
type FeedbackTipo = 'TEXTO' | 'AUDIO' | 'POSICIONAL';
type AutorTipo = 'CLIENTE' | 'DESIGNER';
// O schema não tem coluna de status: uma thread está aberta ou resolvida,
// conforme resolvidoEm. Estados intermediários não existem no banco.
type FeedbackStatus = 'ABERTO' | 'RESOLVIDO';

type RowBase = {
  id: string;
  conteudo: string;
  status: FeedbackStatus;
  tipo: FeedbackTipo;
  arquivo: string | null;
  criado_em: string;
  arte_id: string;
  arte_nome: string;
  arte_status_atual?: string | null;
  arte_preview_path?: string | null;
  projeto_id: string;
  projeto_nome: string;
  cliente_id: string;
  cliente_nome: string;
  autor_id: string;
  autor_nome: string;
  autor_tipo: AutorTipo;
  posicao_x?: number | null;
  posicao_y?: number | null;
  /*
   * Quantas respostas a thread já tem.
   *
   * Sem isto a lista não sabia se alguém tinha respondido — e o selo
   * "Aguardando resposta" era, na verdade, `!isResolved`: uma frase sobre
   * RESPOSTA decidida por um campo sobre RESOLUÇÃO. O painel de detalhe, na
   * mesma tela, mostrava "1 RESPOSTA" ao lado do cartão que dizia estar
   * aguardando.
   */
  respostas: number;
};

type FeedbackRow = RowBase & {
  audio_signed_url?: string | null;
  preview_signed_url?: string | null;
};

type FilterTipo = 'todos' | FeedbackTipo;
type FilterAutor = 'todos' | AutorTipo;
type FilterStatus = 'todos' | FeedbackStatus;

/* =========================
   UI helpers
   ========================= */
const LOADER_LINES = ['Carregando feedbacks…', 'Buscando seus feedbacks…', 'Aguarde enquanto os feedbacks carregam…', 'Ainda carregando feedbacks…'] as const;

/**
 * Um feedback é de áudio quando tem áudio — e não quando o rótulo diz AUDIO.
 * `arquivo` só é preenchido pelo caminho de upload de voz, então ele responde
 * certo para as três variantes de `tipo`, inclusive as linhas antigas.
 */
function ehAudio(fb: Pick<FeedbackRow, 'arquivo' | 'audio_signed_url'>) {
  return !!(fb.audio_signed_url || fb.arquivo);
}

function formatDateTime(s: string) { return new Date(s).toLocaleString('pt-BR', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' }); }
function formatTime(s: string) { return new Date(s).toLocaleTimeString('pt-BR', { hour:'2-digit', minute:'2-digit' }); }

/* Selo de estado no sistema pill da casa: resolvido menta, aguardando
   resposta manteiga, aberto com conversa rosa. Um tom por significado,
   igual nas três vistas. */
function StatusFeedbackPill({ fb }: { fb: Pick<FeedbackRow, 'status' | 'respostas'> }) {
  if (fb.status === 'RESOLVIDO') {
    return (
      <Badge variant="mint" className="gap-1.5 dark:text-[#166b4d]">
        <span aria-hidden className="size-2 rounded-full bg-white shadow-[inset_0_0_0_2px_rgb(0_0_0/8%)]" />
        Resolvido
      </Badge>
    );
  }
  if (fb.respostas === 0) {
    return (
      <Badge variant="butter" className="gap-1.5 dark:text-[#7a5510]">
        <span aria-hidden className="size-2 rounded-full bg-white shadow-[inset_0_0_0_2px_rgb(0_0_0/8%)]" />
        Aguardando resposta
      </Badge>
    );
  }
  return (
    <Badge variant="pink" className="gap-1.5">
      <span aria-hidden className="size-2 rounded-full bg-white shadow-[inset_0_0_0_2px_rgb(0_0_0/8%)]" />
      Aberto
    </Badge>
  );
}

/* Chip do microfone: o áudio ganha um adesivinho próprio em vez de um
   ícone solto no meio da frase. */
function MicChip() {
  return (
    <span aria-hidden className="mr-2 inline-grid size-6 -translate-y-[2px] place-items-center rounded-full border-2 border-white bg-pink text-[#7a2d52] shadow-sticker-sm align-middle dark:border-paper dark:text-[#5c1f3d]">
      <Mic className="size-3.5" />
    </span>
  );
}

/* Botões-ícone das linhas: adesivos redondinhos, um tom pastel por ação. */
const ACAO_ICONE = {
  ver: 'bg-sky-soft text-ink hover:bg-sky/70',
  resolver: 'bg-mint-soft text-ink hover:bg-mint/70',
  tarefa: 'bg-lilac-soft text-ink hover:bg-lilac/70',
} as const;
const classeAcaoIcone = (tom: keyof typeof ACAO_ICONE) =>
  `size-8 rounded-full border-2 border-white shadow-sticker-sm transition-transform hover:-translate-y-0.5 dark:border-paper ${ACAO_ICONE[tom]}`;

/* =========================
   API mapper
   ========================= */
function mapFeedback(fb: any): FeedbackRow {
  return {
    id: fb.id,
    conteudo: fb.conteudo,
    status: (fb.resolvidoEm ?? fb.resolvido_em) ? 'RESOLVIDO' : 'ABERTO',
    tipo: fb.tipo,
    arquivo: fb.arquivo ?? null,
    criado_em: fb.criadoEm ?? fb.criado_em ?? '',
    posicao_x: fb.posicaoX ?? null,
    posicao_y: fb.posicaoY ?? null,
    arte_id: fb.arte?.id ?? '',
    arte_nome: fb.arte?.nome ?? '',
    arte_status_atual: fb.arte?.status ?? null,
    arte_preview_path: fb.arte?.arquivo ?? null,
    projeto_id: fb.arte?.projeto?.id ?? '',
    projeto_nome: fb.arte?.projeto?.nome ?? '',
    cliente_id: fb.arte?.projeto?.cliente?.id ?? '',
    cliente_nome: fb.arte?.projeto?.cliente?.nome ?? '',
    autor_id: fb.autor?.id ?? '',
    autor_nome: fb.autor?.nome ?? '',
    autor_tipo: (fb.autor?.tipo ?? 'CLIENTE') as AutorTipo,
    respostas: fb._count?.respostas ?? 0,
    audio_signed_url: fb.arquivo_url ?? null,
    preview_signed_url: fb.arte_preview_url ?? null,
  };
}

/* =========================
   List item
   ========================= */
function ListItem({
  fb, selected, onOpen, onVerNaArte, onAlternarResolvido, onCriarTarefa,
}: {
  fb: FeedbackRow; selected?: boolean;
  onOpen: (id: string) => void;
  onVerNaArte: (f: FeedbackRow) => void;
  onAlternarResolvido: (f: FeedbackRow) => void;
  onCriarTarefa: (f: FeedbackRow) => void;
}) {
  const hasPos = fb.posicao_x != null && fb.posicao_y != null;
  const isResolved = fb.status === 'RESOLVIDO';
  const audio = ehAudio(fb);

  return (
    /*
     * O comentário do cliente é o produto desta tela, e era o menor elemento
     * dela: vinha depois do breadcrumb, do selo de estado, do chip de tipo, e
     * antes da data, do autor e de "posicionado" — oito pedaços de metadado
     * ao redor de uma frase. Aqui a frase vem primeiro e grande; o resto é
     * uma linha de apoio.
     */
    <div
      className={`stitched group relative flex flex-wrap items-start gap-3 rounded-[var(--radius)] border-2 bg-card p-4 card-interativo ${selected ? 'border-pink-deep ring-4 ring-pink-soft' : 'border-border'}`}
      role="button"
      onClick={() => onOpen(fb.id)}
    >
      <div className={`relative h-16 w-20 shrink-0 overflow-hidden rounded-[16px] border-2 border-white bg-canvas shadow-sticker-sm dark:border-paper ${isResolved ? 'opacity-70' : ''}`}>
        <Thumb src={fb.preview_signed_url} alt={fb.arte_nome} sizes="80px" iconClassName="h-4 w-4" />
        {hasPos && (
          <div
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${fb.posicao_x}%`, top: `${fb.posicao_y}%` }}
          >
            {/* O pino já diz que o comentário tem lugar na arte — a palavra
                "posicionado" na linha de apoio dizia a mesma coisa de novo. */}
            <span className="inline-block size-3.5 rounded-full bg-pink-deep ring-2 ring-white shadow-sticker-sm" />
          </div>
        )}
      </div>

      {/*
        O selo e os três botões ficavam numa coluna `shrink-0` de ~130px que no
        celular não tinha para onde ir: sobravam 90px para o comentário, que
        quebrava em cinco linhas, e a linha de apoio virava "João Santos ·…".
        Com `flex-wrap` e uma largura mínima no texto, esse bloco desce inteiro
        para a linha de baixo quando não cabe — e continua à direita no desktop.
      */}
      <div className="min-w-[180px] flex-1">
        {/* Balão de fala: o comentário é conversa, não linha de tabela. O
            cantinho reto no topo-esquerda é a pontinha do balão. */}
        <div className={`rounded-3xl rounded-tl-md px-4 py-3 ${isResolved ? 'bg-mint-soft/60' : 'bg-pink-soft/60'}`}>
          <p className={`text-sm leading-snug ${isResolved ? 'text-muted-foreground line-through decoration-1' : 'font-semibold text-ink'}`}>
            {audio && <MicChip />}
            {fb.conteudo || <em className="font-normal text-muted-foreground">Áudio sem transcrição</em>}
          </p>
        </div>

        <p className="mt-2 truncate px-1 text-xs font-semibold text-muted-foreground">
          {fb.autor_nome} · {fb.arte_nome} · {new Date(fb.criado_em).toLocaleDateString('pt-BR')}
        </p>
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-2">
        {/* Some assim que existe qualquer resposta: a conversa começou, e o
            cartão não tem mais por que pedir atenção como se ninguém tivesse
            falado. Resolver continua sendo um ato à parte. */}
        <StatusFeedbackPill fb={fb} />
        {/*
          O botao do meio era um "Responder" que so chamava setSelectedId — o
          mesmo que clicar na linha. Resolver, a acao que de fato tira o item
          da fila, so existia dentro da aba Quadro, atras de um <select> que
          mostrava "ABERTO" em caixa alta. Trocamos um pelo outro.
        */}
        {/*
          `aria-label` além do `title`: um botão só de ícone precisa de nome
          acessível, e tooltip não é nome. São três por linha, em toda linha —
          quem usa leitor de tela ouvia três botões sem rótulo por feedback.

          O nome diz sobre QUAL feedback se está agindo: numa lista, "Resolver"
          repetido não distingue nada.
        */}
        <div className="flex gap-1.5">
          <Button
            variant="ghost"
            size="icon"
            className={classeAcaoIcone('ver')}
            onClick={(e) => { e.stopPropagation(); onVerNaArte(fb); }}
            title="Ver na arte"
            aria-label={`Ver na arte o comentário de ${fb.autor_nome ?? 'alguém'}`}
          >
            <Eye className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={classeAcaoIcone('resolver')}
            onClick={(e) => { e.stopPropagation(); onAlternarResolvido(fb); }}
            title={isResolved ? 'Reabrir' : 'Marcar como resolvido'}
            aria-label={`${isResolved ? 'Reabrir' : 'Marcar como resolvido'} o comentário de ${fb.autor_nome ?? 'alguém'}`}
          >
            {isResolved ? <RotateCcw className="h-4 w-4" /> : <Check className="h-4 w-4" />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={classeAcaoIcone('tarefa')}
            onClick={(e) => { e.stopPropagation(); onCriarTarefa(fb); }}
            title="Criar tarefa"
            aria-label={`Criar tarefa a partir do comentário de ${fb.autor_nome ?? 'alguém'}`}
          >
            <PlusCircle className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

/* =========================
   Detail (com thread)
   ========================= */
function AudioInline({ src }: { src: string }) {
  return (
    <div className="flex items-center gap-2 rounded-full border-2 border-pink-soft bg-pink-soft/60 py-1.5 pl-2 pr-1.5">
      <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full border-2 border-white bg-pink text-[#7a2d52] shadow-sticker-sm dark:border-paper dark:text-[#5c1f3d]">
        <Mic className="size-4" />
      </span>
      <audio controls className="h-10 w-full min-w-0 flex-1"><source src={src} />Seu navegador não suporta áudio embutido.</audio>
      <Button variant="ghost" size="icon-sm" className={classeAcaoIcone('ver')} aria-label="Baixar áudio" title="Baixar áudio" onClick={() => window.open(src, '_blank')}><Download className="h-4 w-4" /></Button>
    </div>
  );
}

function FeedbackDetail({
  fb, onVerNaArte, onAlternarResolvido, onCriarTarefa, onRespondeu,
}: {
  fb: FeedbackRow;
  onVerNaArte: (f: FeedbackRow) => void;
  onAlternarResolvido: (f: FeedbackRow) => void;
  onCriarTarefa: (f: FeedbackRow) => void;
  /* A resposta precisa chegar à LISTA, não só a esta coluna — ver `sendReply`. */
  onRespondeu: (id: string) => void;
}) {
  const isResolved = fb.status === 'RESOLVIDO';
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  // Resposta é feedback, e usa o tipo de feedback. Havia uma forma própria
  // declarada aqui para a mesma linha de banco que a trilha já lê como
  // `FeedbackItem` — duas formas para a mesma coisa divergem.
  const [thread, setThread] = useState<FeedbackItem[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);

  async function loadThread() {
    try {
      setLoadingThread(true);
      setThread(await listarRespostas(fb.id));
    } catch (e) {
      console.error('[FeedbackDetail] loadThread error', e);
      setThread([]);
    } finally {
      setLoadingThread(false);
    }
  }

  useEffect(() => {
    loadThread();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fb.id]);

  async function sendReply() {
    if (!reply.trim()) return;
    try {
      setSending(true);
      const resposta = await responder(fb.id, reply.trim());
      setThread((prev) => [...prev, resposta]);
      /*
       * E avisa a lista.
       *
       * Sem isto a resposta ficava só nesta coluna: o cartão à esquerda
       * continuava dizendo "Aguardando resposta" ao lado da resposta que a
       * própria tela acabara de mostrar — a mesma contradição que este
       * conserto existe para tirar, só que durando até o próximo refetch em
       * vez de para sempre. `moverPara` já avisa a lista assim ao resolver.
       */
      onRespondeu(fb.id);
      setReply('');
      toast.success('Resposta enviada!');
    } catch (e: any) {
      toast.error(e?.message || 'Erro ao enviar resposta.');
    } finally {
      setSending(false);
    }
  }

  /*
   * O painel repetia a lista inteira: chip de tipo, selo de estado, nome da
   * arte, projeto, cliente e data no cabeçalho — e só então o comentário, numa
   * caixa cinza igual à das respostas. Quem já tinha lido o item na esquerda
   * lia tudo de novo antes de chegar ao que importa.
   *
   * Aqui o cabeçalho diz só onde estamos (arte, e abaixo projeto · cliente), o
   * comentário original ganha a barra da cor do pino — a mesma que marca o
   * ponto na miniatura — e as respostas ficam em caixas neutras. A diferença
   * visual entre "o que o cliente disse" e "o que respondemos" passa a ser a
   * primeira coisa que se enxerga.
   */
  return (
    <StitchedCard washi className="gap-0 overflow-visible py-0">
      <CardHeader className="border-b border-dashed border-stitch px-6 pb-4 pt-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-display text-lg font-semibold text-ink">{fb.arte_nome}</p>
            {/* O projeto já é o caminho de volta — não precisa de um botão
                "Abrir projeto" repetindo-o lá embaixo, numa quarta linha de
                ações que quebrava sozinha. */}
            <p className="truncate text-xs text-muted-foreground">
              <Link href={`/projetos/${fb.projeto_id}`} className="hover:underline" onClick={(e) => e.stopPropagation()}>
                {fb.projeto_nome}
              </Link>
              {' · '}{fb.cliente_nome}
            </p>
          </div>
          <StatusFeedbackPill fb={fb} />
        </div>
      </CardHeader>
      <CardContent className="space-y-4 px-6 pb-6 pt-4">
        {fb.preview_signed_url && (
          /* Canvas neutro encostando na arte; o pastel fica na moldura. */
          <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[20px] border-4 border-white bg-canvas shadow-sticker-sm dark:border-paper">
            <Thumb src={fb.preview_signed_url} alt={fb.arte_nome} sizes="(max-width: 1024px) 100vw, 420px" iconClassName="h-8 w-8" />
            {fb.posicao_x != null && fb.posicao_y != null && (
              <span
                aria-hidden
                className="absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-pink-deep ring-[3px] ring-white shadow-sticker-sm"
                style={{ left: `${fb.posicao_x}%`, top: `${fb.posicao_y}%` }}
              />
            )}
          </div>
        )}

        <div className="rounded-3xl rounded-tl-md border-l-4 border-pink-deep bg-pink-soft/60 px-4 py-3">
          <p className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
            <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full border-2 border-white bg-lilac font-display text-[10px] font-bold text-[#46307a] shadow-sticker-sm dark:border-paper dark:text-[#e6dbff]">
              {(fb.autor_nome || '?').trim().charAt(0).toUpperCase()}
            </span>
            {fb.autor_nome} · {formatDateTime(fb.criado_em)}
          </p>
          {fb.conteudo && (
            <p className="mt-2 whitespace-pre-wrap text-sm font-semibold leading-relaxed text-ink">{fb.conteudo}</p>
          )}
          {ehAudio(fb) && (
            <div className="mt-2">
              <AudioInline src={fb.audio_signed_url || fb.arquivo!} />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StickerButton tone={isResolved ? 'ghost' : 'mint'} size="sm" onClick={() => onAlternarResolvido(fb)}>
            {isResolved
              ? (<><RotateCcw className="h-4 w-4" /> Reabrir</>)
              : (<><Check className="h-4 w-4" /> Resolver</>)}
          </StickerButton>
          <StickerButton tone="ghost" size="sm" onClick={() => onVerNaArte(fb)}><Eye className="h-4 w-4" /> Ver na arte</StickerButton>
          <StickerButton tone="lilac" size="sm" onClick={() => onCriarTarefa(fb)}><PlusCircle className="h-4 w-4" /> Criar tarefa</StickerButton>
        </div>

        {/* Respostas — o título só aparece quando há o que titular. */}
        {loadingThread ? (
          <p className="text-xs text-muted-foreground">Carregando respostas…</p>
        ) : thread.length > 0 ? (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 font-display text-xs font-semibold uppercase tracking-[0.09em] text-ink-soft">
              <Sparkle className="size-3" />
              {thread.length === 1 ? '1 resposta' : `${thread.length} respostas`}
            </p>
            {thread.map((r) => (
              <div key={r.id} className="rounded-3xl rounded-tl-md border border-lilac-soft bg-lilac-soft/60 px-4 py-3">
                <p className="text-[11px] font-semibold text-muted-foreground">
                  {r.autor_nome ?? 'Usuário'} · {formatDateTime(r.criado_em)}
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{r.conteudo}</p>
              </div>
            ))}
          </div>
        ) : null}

        {/* Composer: o placeholder já diz o que o campo faz — o rótulo
            "Responder" acima dele era a terceira vez que a palavra aparecia. */}
        <div className="space-y-2">
          <textarea
            className="min-h-[90px] w-full resize-y rounded-3xl border-2 border-lilac bg-paper p-4 text-sm font-semibold text-ink shadow-inner outline-none transition-colors placeholder:font-semibold focus-visible:border-lilac-deep focus-visible:ring-[3px] focus-visible:ring-ring/50"
            placeholder={`Responder para ${fb.autor_nome}…`}
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                sendReply();
              }
            }}
          />
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-muted-foreground">Ctrl/Cmd + Enter envia</p>
            <div className="flex shrink-0 items-center gap-1">
              {/* "Limpar" era um botão outline do mesmo tamanho do "Enviar":
                  dois pesos iguais, e o destrutivo vinha primeiro. Agora só
                  existe quando há algo escrito, e sem contorno. */}
              {reply.trim().length > 0 && (
                <Button variant="ghost" size="sm" onClick={() => setReply('')} disabled={sending}>Limpar</Button>
              )}
              <StickerButton tone="mint" size="sm" onClick={sendReply} disabled={sending || !reply.trim()}>
                <Send className="h-4 w-4" /> {sending ? 'Enviando…' : 'Enviar'}
              </StickerButton>
            </div>
          </div>
        </div>
      </CardContent>
    </StitchedCard>
  );
}

/* =========================
   Board & Timeline
   ========================= */
function FeedbackBoardView({ items, onOpen, onMove }: { items: FeedbackRow[]; onOpen: (id: string)=>void; onMove: (id: string, to: FeedbackStatus)=>void; }) {
  /* Coluna com a cor do significado, igual ao quadro de Projetos:
     aberto manteiga (esperando), resolvido menta (fechado). */
  const cols: { key: FeedbackStatus; title: string; coluna: string; ponto: string; selo: 'butter' | 'mint'; vazio: string }[] = [
    { key: 'ABERTO', title: 'Aberto', coluna: 'border-butter bg-butter-soft/70', ponto: 'bg-butter-deep', selo: 'butter', vazio: 'Nada aberto por aqui. Tudo em dia ♡' },
    { key: 'RESOLVIDO', title: 'Resolvido', coluna: 'border-mint bg-mint-soft/70', ponto: 'bg-mint-deep', selo: 'mint', vazio: 'Nenhum resolvido ainda — o primeiro vem aí.' },
  ];
  const grouped = useMemo(() => {
    const m: Record<FeedbackStatus, FeedbackRow[]> = { ABERTO:[], RESOLVIDO:[] };
    items.forEach(i => m[i.status].push(i)); return m;
  }, [items]);

  return (
    <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
      {cols.map(c => (
        <section key={c.key} className={`stitched min-w-0 rounded-[var(--radius)] border-2 p-4 ${c.coluna}`}>
          <div className="mb-3 flex items-center justify-between px-1">
            <h4 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
              <span aria-hidden className={`size-2.5 rounded-full ring-2 ring-white dark:ring-paper ${c.ponto}`} />
              {c.title}
            </h4>
            <Badge variant={c.selo} className={c.selo === 'butter' ? 'dark:text-[#7a5510]' : 'dark:text-[#166b4d]'}>{grouped[c.key].length}</Badge>
          </div>
          <div className="space-y-2.5">
            {grouped[c.key].map(fb => (
              /*
                Cada cartão trazia um <select> de estado que, fechado, escrevia
                "ABERTO" em caixa alta — repetindo o nome da coluna em que o
                próprio cartão estava. Com duas colunas só existe um destino
                possível, então o destino vira um botão que o diz.
              */
              <div key={fb.id} className="group min-w-0 rounded-3xl rounded-tl-md border-2 border-white bg-card p-3.5 text-sm shadow-sticker-sm card-interativo dark:border-paper" role="button" onClick={() => onOpen(fb.id)}>
                <p className={`line-clamp-2 font-semibold leading-snug text-ink ${c.key === 'RESOLVIDO' ? 'text-muted-foreground line-through decoration-1' : ''}`}>
                  {ehAudio(fb) && <MicChip />}
                  {fb.conteudo || fb.arte_nome}
                </p>
                <div className="mt-2.5 flex items-center justify-between gap-2">
                  {/* A arte, não o projeto: a Lista e o "Por dia" dizem a arte,
                      e era ela que distinguia um cartão do outro. No quadro,
                      três comentários sobre três peças liam todos
                      "Identidade Visual - TechStart". */}
                  <span className="min-w-0 flex-1 truncate text-[11px] font-semibold text-muted-foreground">{fb.autor_nome} · {fb.arte_nome}</span>
                  <StickerButton
                    tone={c.key === 'ABERTO' ? 'mint' : 'ghost'}
                    size="sm"
                    className="h-7 shrink-0 px-3 text-xs"
                    onClick={(e) => { e.stopPropagation(); onMove(fb.id, c.key === 'ABERTO' ? 'RESOLVIDO' : 'ABERTO'); }}
                  >
                    {c.key === 'ABERTO'
                      ? (<><Check className="h-3.5 w-3.5" /> Resolver</>)
                      : (<><RotateCcw className="h-3.5 w-3.5" /> Reabrir</>)}
                  </StickerButton>
                </div>
              </div>
            ))}
            {grouped[c.key].length === 0 && (
              <div className="grid place-items-center gap-1 rounded-3xl border-2 border-dashed border-white/80 bg-card/60 px-4 py-8 text-center dark:border-paper/60">
                <Sparkle className="size-5" />
                <p className="text-xs font-semibold text-muted-foreground">{c.vazio}</p>
              </div>
            )}
          </div>
        </section>
      ))}
    </div>
  );
}
function FeedbackTimelineView({ items, onOpen }: { items: FeedbackRow[]; onOpen: (id: string)=>void }) {
  const groups = useMemo(() => {
    const map = new Map<string, FeedbackRow[]>();
    items.forEach(i => { const key = new Date(i.criado_em).toLocaleDateString('pt-BR'); map.set(key, [...(map.get(key) || []), i]); });
    return Array.from(map.entries()).sort(([a],[b]) => a.split('/').reverse().join('-') < b.split('/').reverse().join('-') ? 1 : -1);
  }, [items]);

  if (groups.length === 0) {
    return (
      <div className="paper-grid stitched relative grid place-items-center rounded-[var(--radius)] border border-border bg-lilac-soft/40 px-6 py-12 text-center">
        <Mascot pose="dormindo" size={150} decorative />
        <h3 className="mt-2 font-display text-2xl font-semibold text-ink">Nenhum comentário para exibir</h3>
        <p className="mt-1 max-w-md text-sm font-semibold text-muted-foreground">
          <span className="dark:hidden">A Winkie tá tirando um cochilo enquanto isso.</span>
          <span className="hidden dark:inline">A Abigail tá tirando um cochilo de piscadinha eterna.</span>
        </p>
      </div>
    );
  }

  const hoje = new Date().toLocaleDateString('pt-BR');
  const ontem = new Date(Date.now() - 86_400_000).toLocaleDateString('pt-BR');
  const rotuloDoDia = (day: string) => {
    if (day === hoje) return `Hoje · ${day}`;
    if (day === ontem) return `Ontem · ${day}`;
    const [d, m, a] = day.split('/').map(Number);
    const semana = new Date(a, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'long' });
    return `${semana.charAt(0).toUpperCase()}${semana.slice(1)} · ${day}`;
  };

  return (
    /* Linha do tempo de caderno: fio tracejado ligando os dias, washi
       colando o selo da data, hoje em rosa. */
    <div className="relative space-y-8 before:absolute before:bottom-2 before:left-[19px] before:top-2 before:border-l-2 before:border-dashed before:border-stitch">
      {groups.map(([day, arr]) => {
        const ehHoje = day === hoje;
        return (
          <section key={day} className="relative">
            <div className="mb-3 flex flex-wrap items-center gap-2.5">
              <span aria-hidden className={`relative z-10 grid size-10 shrink-0 place-items-center rounded-full border-2 border-white shadow-sticker-sm dark:border-paper ${ehHoje ? 'bg-pink' : 'bg-lilac-soft'}`}>
                <CalendarDays className="size-[18px] text-ink" />
              </span>
              <span aria-hidden className="washi h-5 w-14 -rotate-3 rounded-[3px]" />
              <Badge variant={ehHoje ? 'pink' : 'lilac'} className="h-7 px-3 text-xs">{rotuloDoDia(day)}</Badge>
              <Badge variant="neutral">{arr.length === 1 ? '1 comentário' : `${arr.length} comentários`}</Badge>
            </div>
            <div className="ml-12 space-y-2.5 sm:ml-14">
              {arr.map(fb => (
                <div
                  key={fb.id}
                  className={`stitched relative cursor-pointer rounded-[var(--radius)] border-2 bg-card p-4 card-interativo ${ehHoje ? 'border-pink' : 'border-border'}`}
                  role="button"
                  onClick={() => onOpen(fb.id)}
                >
                  <span aria-hidden className={`absolute -left-[27px] top-6 size-3 rounded-full ring-2 ring-white dark:ring-paper sm:-left-[35px] ${fb.status === 'RESOLVIDO' ? 'bg-mint-deep' : 'bg-pink-deep'}`} />
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className={`min-w-[180px] flex-1 text-sm font-semibold leading-snug text-ink ${fb.status === 'RESOLVIDO' ? 'text-muted-foreground line-through decoration-1' : ''}`}>
                      {ehAudio(fb) && <MicChip />}
                      {fb.conteudo || <em className="font-normal text-muted-foreground">Áudio sem transcrição</em>}
                    </p>
                    <StatusFeedbackPill fb={fb} />
                  </div>
                  <p className="mt-1.5 truncate text-xs font-semibold text-muted-foreground">
                    {fb.autor_nome} · {fb.arte_nome} · {formatTime(fb.criado_em)}
                  </p>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/* =========================
   Página
   ========================= */
/*
 * `useSearchParams` obriga o Suspense na página inteira — mesmo arranjo de
 * `artes/page.tsx`.
 */
function TelaFeedbacks() {
  const PAGE_SIZE = 24;

  // data/ui
  const [rows, setRows] = useState<FeedbackRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string | null>(null);
  const [loaderLine, setLoaderLine] = useState<(typeof LOADER_LINES)[number]>(LOADER_LINES[0]);

  const [mode, setMode] = useState<'cards' | 'board' | 'timeline'>('cards');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // filtros
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('todos');
  const [tipoFilter, setTipoFilter] = useState<FilterTipo>('todos');
  const [autorFilter, setAutorFilter] = useState<FilterAutor>('todos');
  const [projetoFilter, setProjetoFilter] = useState<'todos' | string>('todos');
  /*
   * A tela de Cliente manda para cá com `?cliente=<id>` no "Ver feedbacks".
   * O parâmetro era lido por ninguém: o botão abria a lista inteira, e quem
   * clicou achava que aquele cliente tinha comentado em tudo. Os feedbacks já
   * carregam `cliente_id`, então filtrar é só usar o que veio.
   */
  const clienteFiltrado = useSearchParams().get('cliente');
  const router = useRouter();
  /*
   * O nome do cliente normalmente vem de graça: toda linha carrega
   * `cliente_nome`. Só que o recorte mais confuso é justamente o do cliente
   * que não comentou nada — aí não há linha, e a tarja ficaria dizendo "um
   * cliente" bem na hora em que o nome mais importa.
   *
   * `GET /usuarios/:id` não serve: `requireOwnership('usuario')` recusa o
   * designer pedindo o registro do cliente. A fonte que o app tem para isso é
   * a mesma que a tela de Clientes usa — os projetos do designer trazem o
   * cliente junto. A chamada só acontece nesse caso, e falhar nela não quebra
   * nada: a frase tem saída sem nome.
   */
  const [nomeBuscado, setNomeBuscado] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'criado_em' | 'arte' | 'projeto' | 'autor'>('criado_em');

  // Só busca quando o recorte existe e nenhuma linha carregada trouxe o nome.
  useEffect(() => {
    if (!clienteFiltrado) { setNomeBuscado(null); return; }
    if (rows.some((f) => f.cliente_id === clienteFiltrado)) return;
    let vivo = true;
    getAll<{ cliente?: { id?: string; nome?: string } }>('/projetos')
      .then((projetos) => {
        if (!vivo) return;
        const achado = projetos.find((pj) => pj.cliente?.id === clienteFiltrado);
        if (achado?.cliente?.nome) setNomeBuscado(achado.cliente.nome);
      })
      .catch(() => {});
    return () => { vivo = false; };
  }, [clienteFiltrado, rows]);

  // debounce
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => { const h = setTimeout(() => setDebouncedSearch(searchTerm), 300); return () => clearTimeout(h); }, [searchTerm]);

  // loader frases
  useEffect(() => {
    if (!loading) return;
    const id = setInterval(() => setLoaderLine((prev) => LOADER_LINES[(LOADER_LINES.indexOf(prev as any) + 1) % LOADER_LINES.length]), 1600);
    return () => clearInterval(id);
  }, [loading]);

  // projetos distintos (para filtro)
  const projetos = useMemo(() => Array.from(new Set(rows.map(r => r.projeto_nome))).sort(), [rows]);

  const { user } = useAuth();

  /* ----------- FETCH via REST API ----------- */
  async function fetchPage(offset: number): Promise<FeedbackRow[]> {
    const page = Math.floor(offset / PAGE_SIZE) + 1;
    const qs = new URLSearchParams();
    qs.set('page', String(page));
    qs.set('limit', String(PAGE_SIZE));
    if (statusFilter !== 'todos') qs.set('status', statusFilter);
    /*
     * O filtro de tipo era server-side e mandava `tipo=AUDIO` cru. Um áudio
     * gravado em cima da arte fica gravado como POSICIONAL, então não casava
     * nem com "Só áudio" nem com "Só texto": sumia dos dois. Aqui ele passa a
     * ser aplicado no cliente por `ehAudio`, que olha o arquivo e acerta nas
     * três variantes — do mesmo jeito que os filtros de autor e projeto, que
     * já eram client-side.
     */
    if (debouncedSearch.trim()) qs.set('search', debouncedSearch.trim());
    const res = await api.get<{ data: any[] }>(`/feedbacks?${qs}`);
    return (res.data ?? []).map(mapFeedback);
  }

  // primeira carga / quando filtros server-side mudam
  useEffect(() => {
    if (!user) {
      setError('Faça login para ver os feedbacks.');
      setRows([]);
      setHasMore(false);
      setLoading(false);
      return;
    }
    (async () => {
      try {
        setLoading(true);
        setError(null);
        setErrorDetails(null);
        const page = await fetchPage(0);
        setRows(page);
        setHasMore(page.length === PAGE_SIZE);
        setSelectedId(page[0]?.id ?? null);
      } catch (e: any) {
        const msg = e?.message || JSON.stringify(e) || 'Erro desconhecido';
        setError('Não foi possível carregar os feedbacks.');
        setErrorDetails(msg);
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, statusFilter, debouncedSearch]);

  // carregar mais
  const handleLoadMore = async () => {
    try {
      setLoadingMore(true);
      const page = await fetchPage(rows.length);
      setRows(prev => [...prev, ...page]);
      setHasMore(page.length === PAGE_SIZE);
    } catch (e: any) {
      toast.error('Falha ao carregar mais feedbacks. ' + (e?.message || ''));
    } finally {
      setLoadingMore(false);
    }
  };

  /* ----------- filtros client-side ----------- */
  const filteredOrdered = useMemo(() => {
    let arr = [...rows];
    if (searchTerm) {
      const st = searchTerm.toLowerCase();
      arr = arr.filter((f) =>
        (f.conteudo ?? '').toLowerCase().includes(st) ||
        f.arte_nome.toLowerCase().includes(st) ||
        f.projeto_nome.toLowerCase().includes(st) ||
        f.autor_nome.toLowerCase().includes(st),
      );
    }
    if (tipoFilter !== 'todos') arr = arr.filter((f) => (tipoFilter === 'AUDIO' ? ehAudio(f) : !ehAudio(f)));
    if (autorFilter !== 'todos') arr = arr.filter((f) => f.autor_tipo === autorFilter);
    if (projetoFilter !== 'todos') arr = arr.filter((f) => f.projeto_nome === projetoFilter);
    if (clienteFiltrado) arr = arr.filter((f) => f.cliente_id === clienteFiltrado);
    arr.sort((a, b) => {
      switch (sortBy) {
        case 'criado_em': return +new Date(b.criado_em) - +new Date(a.criado_em);
        case 'arte':      return a.arte_nome.localeCompare(b.arte_nome);
        case 'projeto':   return a.projeto_nome.localeCompare(b.projeto_nome);
        case 'autor':     return a.autor_nome.localeCompare(b.autor_nome);
        default:          return 0;
      }
    });
    return arr;
  }, [rows, searchTerm, tipoFilter, autorFilter, projetoFilter, clienteFiltrado, sortBy]);

  /* ----------- ações ----------- */
  const handleVerNaArte = (fb: FeedbackRow) => {
    const url = (fb.posicao_x != null && fb.posicao_y != null)
      ? `/viewer/arte/${fb.arte_id}?x=${Math.round(fb.posicao_x!)}&y=${Math.round(fb.posicao_y!)}`
      : `/viewer/arte/${fb.arte_id}`;
    window.open(url, '_blank');
  };
  /*
   * Resolver e reabrir são a mesma transição em sentidos opostos, e viviam
   * escritas só dentro do <select> da aba Quadro. Aqui viram uma função só,
   * compartilhada pela lista, pelo painel de detalhe e pelo quadro — com o
   * mesmo desfazer otimista nos três.
   */
  /* A contagem que o selo lê, mantida viva sem refetch — como `moverPara`
     faz com o estado. Aqui não há rollback porque a resposta já está gravada:
     `sendReply` só chama depois do 201. */
  const contarResposta = (fbId: string) => {
    setRows((prev) =>
      prev.map((x) => (x.id === fbId ? { ...x, respostas: x.respostas + 1 } : x)),
    );
  };

  const moverPara = async (fbId: string, to: FeedbackStatus) => {
    const anterior = rows.find((r) => r.id === fbId)?.status;
    if (!anterior || anterior === to) return;
    setRows((prev) => prev.map((x) => (x.id === fbId ? { ...x, status: to } : x)));
    try {
      await api.put(`/feedbacks/${fbId}/${to === 'RESOLVIDO' ? 'resolver' : 'reabrir'}`, {});
      toast.success(to === 'RESOLVIDO' ? 'Feedback resolvido.' : 'Feedback reaberto.');
    } catch (e: any) {
      setRows((prev) => prev.map((x) => (x.id === fbId ? { ...x, status: anterior } : x)));
      toast.error(
        (to === 'RESOLVIDO' ? 'Não consegui resolver. ' : 'Não consegui reabrir. ') + (e?.message ?? ''),
      );
    }
  };
  const handleAlternarResolvido = (fb: FeedbackRow) =>
    moverPara(fb.id, fb.status === 'RESOLVIDO' ? 'ABERTO' : 'RESOLVIDO');
  const handleCriarTarefa = async (fb: FeedbackRow) => {
    try {
      if (!user) { toast.error('Você precisa estar autenticado.'); return; }
      const titulo = `Ajuste: ${fb.conteudo?.slice(0, 60) || fb.arte_nome}`;
      const descricao = `Criada a partir do feedback ${fb.id} — Arte: ${fb.arte_nome} — Projeto: ${fb.projeto_nome}`;
      await api.post('/tarefas', {
        titulo,
        descricao,
        projetoId: fb.projeto_id,
        prioridade: 'MEDIA',
        responsavelId: user.id,
      });
      toast.success('Tarefa criada a partir do feedback!');
    } catch (e: any) {
      toast.error('Falha ao criar tarefa. ' + (e?.message || ''));
    }
  };

  /* ----------- render ----------- */
  if (loading) {
    return (
      <div className="flex h-[60vh] flex-col items-center justify-center gap-3">
        <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-pink-soft border-t-pink-deep" />
        <p className="font-display text-sm font-semibold text-ink-soft">{loaderLine}</p>
        <div className="mt-6 grid w-full max-w-6xl grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-40 animate-pulse rounded-[var(--radius)] border-2 border-dashed border-lilac bg-lilac-soft/40" />)}
        </div>
      </div>
    );
  }
  if (error) {
    return (
      <div className="flex h-[50vh] flex-col items-center justify-center text-center">
        <p className="mb-2 font-display text-xl font-semibold text-ink">Não foi possível carregar os feedbacks.</p>
        <p className="mb-2 text-muted-foreground">Tente carregar os comentários novamente.</p>
        {errorDetails && <p className="max-w-xl text-xs text-muted-foreground">Detalhes: {errorDetails}</p>}
        <div className="mt-4"><StickerButton tone="lilac" onClick={() => location.reload()}>Recarregar</StickerButton></div>
      </div>
    );
  }

  const empty = filteredOrdered.length === 0;
  const temFiltroFeedback =
    !!searchTerm || statusFilter !== 'todos' || tipoFilter !== 'todos' ||
    autorFilter !== 'todos' || projetoFilter !== 'todos' || !!clienteFiltrado;
  const limparFiltrosFeedback = () => {
    setSearchTerm('');
    setStatusFilter('todos');
    setTipoFilter('todos');
    setAutorFilter('todos');
    setProjetoFilter('todos');
    if (clienteFiltrado) router.replace('/feedbacks');
  };
  const nomeDoClienteFiltrado = clienteFiltrado
    ? rows.find((f) => f.cliente_id === clienteFiltrado)?.cliente_nome ?? nomeBuscado
    : null;
  const selected = selectedId ? filteredOrdered.find(f => f.id === selectedId) || rows.find(f => f.id === selectedId) : null;

  return (
    <FadeIn className="mx-auto w-full max-w-7xl space-y-5 p-4 sm:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 font-display text-3xl font-semibold tracking-tight text-ink">
            Feedbacks <Sparkle className="size-5" />
          </h1>
          <p className="mt-1 text-sm font-semibold text-muted-foreground">Encontre os comentários nas artes e acompanhe os pedidos de ajuste.</p>
        </div>
        {/*
          "Cards / Board / Timeline" num produto em português, e um botão
          "Preferências" sem onClick — clicar nele nunca fez nada. Os nomes
          agora dizem o formato ("Por dia" é literalmente o que a terceira aba
          faz: agrupa por data), e o botão morto saiu.
        */}
        <Tabs value={mode} onValueChange={(v) => setMode(v as any)}>
          <TabsList className="h-auto rounded-full border-2 border-lilac-soft bg-card p-1.5 shadow-sticker-sm">
            {([
              { value: 'cards', label: 'Lista', Icone: List },
              { value: 'board', label: 'Quadro', Icone: LayoutGrid },
              { value: 'timeline', label: 'Por dia', Icone: CalendarDays },
            ] as const).map(({ value, label, Icone }) => (
              <TabsTrigger
                key={value}
                value={value}
                className="rounded-full px-4 py-2 font-display text-sm font-semibold text-muted-foreground transition-all hover:bg-lilac-soft hover:text-ink data-[state=active]:bg-pink! data-[state=active]:text-[#7a2d52] data-[state=active]:shadow-sticker-sm dark:data-[state=active]:text-[#5c1f3d]"
              >
                <Icone className="size-4" /> {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      {/*
        Sem esta tarja a lista recortada se lê como "este cliente comentou
        pouco" — o mesmo engano que a tela cometia ao ignorar o parâmetro, só
        que ao contrário.
      */}
      {clienteFiltrado && (
        <div className="stitched flex flex-wrap items-center gap-2 rounded-[var(--radius)] border-2 border-lilac bg-lilac-soft/60 px-5 py-3 text-sm font-semibold text-ink">
          <span>
            Mostrando só os feedbacks de{' '}
            <b className="font-semibold">{nomeDoClienteFiltrado ?? 'um cliente'}</b>.
          </span>
          <StickerButton tone="ghost" size="sm" onClick={() => router.replace('/feedbacks')}>
            Ver todos
          </StickerButton>
        </div>
      )}

      {/*
        Cinco seletores lado a lado, e três deles fechados escreviam só "Todos",
        "Todos" e "Todos Projetos" — dava para ver que havia filtros, não o que
        cada um filtrava. O `placeholder` de cada <SelectValue> nunca aparecia,
        porque todos começam com valor definido: quem manda é o rótulo da opção.
        Então é o rótulo que precisa se explicar sozinho.

        (O `min-w=[260px]` do campo de busca também não era classe nenhuma —
        `=` no lugar de `-`. O campo nunca teve largura mínima.)
      */}
      <div className="space-y-2">
        <div className="relative">
          <span aria-hidden className="absolute left-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-pink-soft text-ink">
            <Search className="h-4 w-4" />
          </span>
          <StitchedInput placeholder="Buscar por conteúdo, arte, projeto ou autor…" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="h-12 rounded-full border-2 pl-12 pr-5 shadow-sticker-sm" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as FilterStatus)}>
          <SelectTrigger className="h-10 w-[calc(50%-0.25rem)] rounded-full max-sm:px-3 max-sm:text-[13px] border-2 border-butter bg-butter-soft/70 px-4 font-display font-semibold text-ink shadow-sticker-sm data-[size=default]:h-10 hover:bg-butter-soft sm:w-[200px]"><SelectValue /></SelectTrigger>
          <SelectContent className="rounded-3xl border-2 border-lilac-soft p-1.5 shadow-card">
            <SelectItem className="rounded-full font-semibold focus:bg-pink-soft" value="todos">Abertos e resolvidos</SelectItem>
            <SelectItem className="rounded-full font-semibold focus:bg-pink-soft" value="ABERTO">Só os abertos</SelectItem>
            <SelectItem className="rounded-full font-semibold focus:bg-pink-soft" value="RESOLVIDO">Só os resolvidos</SelectItem>
          </SelectContent>
        </Select>
        <Select value={tipoFilter} onValueChange={(v) => setTipoFilter(v as FilterTipo)}>
          <SelectTrigger className="h-10 w-[calc(50%-0.25rem)] rounded-full max-sm:px-3 max-sm:text-[13px] border-2 border-sky bg-sky-soft/70 px-4 font-display font-semibold text-ink shadow-sticker-sm data-[size=default]:h-10 hover:bg-sky-soft sm:w-[170px]"><SelectValue /></SelectTrigger>
          <SelectContent className="rounded-3xl border-2 border-lilac-soft p-1.5 shadow-card">
            <SelectItem className="rounded-full font-semibold focus:bg-pink-soft" value="todos">Texto e áudio</SelectItem>
            <SelectItem className="rounded-full font-semibold focus:bg-pink-soft" value="TEXTO">Só texto</SelectItem>
            <SelectItem className="rounded-full font-semibold focus:bg-pink-soft" value="AUDIO">Só áudio</SelectItem>
          </SelectContent>
        </Select>
        <Select value={autorFilter} onValueChange={(v) => setAutorFilter(v as FilterAutor)}>
          <SelectTrigger className="h-10 w-[calc(50%-0.25rem)] rounded-full max-sm:px-3 max-sm:text-[13px] border-2 border-pink bg-pink-soft/70 px-4 font-display font-semibold text-ink shadow-sticker-sm data-[size=default]:h-10 hover:bg-pink-soft sm:w-[180px]"><SelectValue /></SelectTrigger>
          <SelectContent className="rounded-3xl border-2 border-lilac-soft p-1.5 shadow-card">
            <SelectItem className="rounded-full font-semibold focus:bg-pink-soft" value="todos">Qualquer autor</SelectItem>
            <SelectItem className="rounded-full font-semibold focus:bg-pink-soft" value="CLIENTE">Só do cliente</SelectItem>
            <SelectItem className="rounded-full font-semibold focus:bg-pink-soft" value="DESIGNER">Só da equipe</SelectItem>
          </SelectContent>
        </Select>
        <Select value={projetoFilter} onValueChange={(v) => setProjetoFilter(v)}>
          <SelectTrigger className="h-10 w-[calc(50%-0.25rem)] rounded-full max-sm:px-3 max-sm:text-[13px] border-2 border-lilac bg-lilac-soft/70 px-4 font-display font-semibold text-ink shadow-sticker-sm data-[size=default]:h-10 hover:bg-lilac-soft sm:w-[210px]"><SelectValue /></SelectTrigger>
          <SelectContent className="rounded-3xl border-2 border-lilac-soft p-1.5 shadow-card">
            <SelectItem className="rounded-full font-semibold focus:bg-pink-soft" value="todos">Todos os projetos</SelectItem>
            {projetos.map((nome) => (<SelectItem key={nome} value={nome}>{nome}</SelectItem>))}
          </SelectContent>
        </Select>
        <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
          <SelectTrigger className="h-10 w-full rounded-full border-2 border-mint bg-mint-soft/70 px-4 font-display font-semibold text-ink shadow-sticker-sm data-[size=default]:h-10 hover:bg-mint-soft sm:w-[225px]"><SelectValue /></SelectTrigger>
          <SelectContent className="rounded-3xl border-2 border-lilac-soft p-1.5 shadow-card">
            <SelectItem className="rounded-full font-semibold focus:bg-pink-soft" value="criado_em">Mais recentes primeiro</SelectItem>
            <SelectItem className="rounded-full font-semibold focus:bg-pink-soft" value="arte">Agrupados por arte</SelectItem>
            <SelectItem className="rounded-full font-semibold focus:bg-pink-soft" value="projeto">Agrupados por projeto</SelectItem>
            <SelectItem className="rounded-full font-semibold focus:bg-pink-soft" value="autor">Agrupados por autor</SelectItem>
          </SelectContent>
        </Select>
        </div>
      </div>

      {/* Conteúdo */}
      <Tabs value={mode}>
        <TabsContent value="cards" className="mt-0">
          {empty ? (
            temFiltroFeedback ? (
              /*
               * A lista é paginada de 24 em 24, mas tipo, autor e projeto
               * filtram só o que já foi carregado. Com os casamentos numa
               * página posterior, esta ficava vazia — e "Carregar mais" morava
               * dentro do ramo não-vazio logo abaixo, então sumia junto: a tela
               * afirmava que não existe nada e tirava o único jeito de provar o
               * contrário. Valia para autor e projeto desde antes; o filtro de
               * tipo entrou nessa lista e tornou o caso comum.
               *
               * Quando ainda há páginas, o vazio diz que é desta página e
               * oferece buscar o resto; limpar continua ao lado.
               */
              <EmptyState
                variante="filtro"
                title={hasMore ? 'Nenhum feedback com esses filtros nesta página' : 'Nenhum feedback com esses filtros'}
                description={
                  hasMore
                    ? 'Tipo, autor e projeto filtram o que já foi carregado — e ainda há feedbacks para buscar.'
                    : 'Tente outro termo ou limpe os filtros.'
                }
                actionLabel={hasMore ? (loadingMore ? 'Carregando…' : 'Carregar mais') : 'Limpar filtros'}
                onAction={hasMore ? handleLoadMore : limparFiltrosFeedback}
                acaoSecundaria={hasMore ? { label: 'Limpar filtros', onClick: limparFiltrosFeedback } : undefined}
              />
            ) : (
              <EmptyState
                icon={MessageSquare}
                tom="pessego"
                title="Nenhum feedback ainda"
                description="Os comentários nas artes aparecem aqui. Compartilhe um link de compartilhamento para receber os primeiros comentários e pedidos de ajuste."
                acaoSecundaria={{ label: 'Ver artes', href: '/artes' }}
              />
            )
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(360px,420px)]">
              <div className="space-y-3">
                {filteredOrdered.map((fb) => (
                  <ListItem
                    key={fb.id}
                    fb={fb}
                    selected={selectedId === fb.id}
                    onOpen={(id) => setSelectedId(id)}
                    onVerNaArte={handleVerNaArte}
                    onAlternarResolvido={handleAlternarResolvido}
                    onCriarTarefa={handleCriarTarefa}
                  />
                ))}
                {hasMore && (
                  <div className="flex justify-center pt-2">
                    <StickerButton tone="ghost" onClick={handleLoadMore} disabled={loadingMore}>
                      {loadingMore ? 'Carregando…' : 'Carregar mais'}
                    </StickerButton>
                  </div>
                )}
              </div>
              <div className="sticky top-4 h-fit">
                {!selected ? (
                  <StitchedCard className="grid place-items-center gap-2 px-6 py-10 text-center">
                    <Mascot pose="arte" size={110} decorative />
                    <p className="text-sm font-semibold text-muted-foreground">Selecione um feedback à esquerda para ver detalhes.</p>
                  </StitchedCard>
                ) : (
                  <FeedbackDetail
                    fb={selected}
                    onVerNaArte={handleVerNaArte}
                    onAlternarResolvido={handleAlternarResolvido}
                    onCriarTarefa={handleCriarTarefa}
                    onRespondeu={contarResposta}
                  />
                )}
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="board" className="mt-0">
          <FeedbackBoardView
            items={filteredOrdered}
            onOpen={(id) => setSelectedId(id)}
            onMove={moverPara}
          />
        </TabsContent>

        <TabsContent value="timeline" className="mt-0">
          <FeedbackTimelineView items={filteredOrdered} onOpen={(id) => setSelectedId(id)} />
        </TabsContent>
      </Tabs>
    </FadeIn>
  );
}

/* ===================== Export default ===================== */
export default function FeedbacksPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[60vh] items-center justify-center">
          <div className="size-7 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-muted-foreground" />
          <span className="sr-only">Carregando feedbacks…</span>
        </div>
      }
    >
      <TelaFeedbacks />
    </Suspense>
  );
}
