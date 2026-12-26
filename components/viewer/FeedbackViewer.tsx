"use client";

import Link from "next/link";
import { rotuloFeedback } from "@/lib/rotulos";
import { api, apiBlob } from "@/lib/api";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { toast } from "sonner";
import {
  Loader2,
  X,
  Volume2,
  FileText,
  MessageCircle,
  Check,
  CheckCheck,
  Eye,
  EyeOff,
  ZoomIn,
  ZoomOut,
  Maximize2,
  RotateCcw,
  Send,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  enviarComentario,
  listarRespostas,
  responder,
} from "@/lib/feedbacksDaArte";
import { paraFeedbackItem, ehAudio, type FeedbackItem } from "./types";
// Reexportado porque o tipo nasceu aqui e há quem importe daqui; some
// em runtime, então não arrasta nada do módulo cliente junto.
export type { FeedbackItem };
import AudioCommentComposer, { useAudioCommentDraft } from "./AudioCommentComposer";
import Mascot from "@/components/atoms/Mascot";
import Sparkle from "@/components/atoms/Sparkle";
import StickerButton from "@/components/atoms/StickerButton";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

/*
 * Resposta é feedback, e usa `FeedbackItem`.
 *
 * Havia um `Reply` com forma própria — `autor` aninhado, `feedback_id` em vez
 * de `parent_id` — para a mesma linha de banco que a trilha já lia como
 * `FeedbackItem`. Com duas formas, a resposta precisava de tradutor para
 * entrar na trilha, e por isso nunca entrou: ela ficava num balde à parte,
 * carregado por uma requisição própria. Com uma forma só, a resposta que já
 * vem no preview do link pode ser aninhada sem traduzir nada.
 */
export type Reply = FeedbackItem;



type ArteMin = {
  id: string;
  nome: string;
  arquivo: string;
  largura_px?: number | null;
  altura_px?: number | null;
  versao?: number;
};

type Viewer = { email: string; nome?: string | null };

type PinPosition = { x: number; y: number } | null;

type Props = {
  arte: ArteMin;
  initialFeedbacks: FeedbackItem[];
  onFeedbacksChange?: (feedbacks: FeedbackItem[]) => void;
  token: string;
  viewer?: Viewer | null;
  readOnly?: boolean;
  commentMode?: boolean;
  onCommentModeChange?: (v: boolean) => void;
  /**
   * Há sessão? Não é o mesmo que `canComment`.
   *
   * Sem sessão, a área de escrita não fica desabilitada: ela NÃO EXISTE.
   * Campo desabilitado ainda é campo — está no DOM, aceita preenchimento por
   * script e sugere que existe um caminho de escrita sem conta. Aqui não
   * existe: `POST /links/:token/feedbacks` e `POST /feedbacks` passam os dois
   * por `authenticate`, e o autor sai da sessão. A tela passa a dizer a mesma
   * coisa que o servidor: sem conta, só leitura e uma porta para entrar.
   */
  temSessao?: boolean;
  /** Para onde mandar quem precisa entrar — já com a volta para esta arte. */
  urlDeLogin?: string | null;
  /** Para onde mandar quem ainda não tem conta — também com a volta. */
  urlDeCadastro?: string | null;
  /**
   * A entrada por código, quando a arte foi aberta por um link. Vem de fora
   * porque quem fala com a sessão é o ViewerShell. Sem ela (arte aberta pela
   * conta, sem token) valem as portas de login e cadastro.
   */
  entrada?: React.ReactNode;
  /** Painel de aprovações, quando o visitante tem conta. Entra como aba da trilha. */
  aprovacoes?: React.ReactNode;
  /**
   * Barra "é a sua vez", quando há decisão pendente de quem está olhando.
   *
   * Entra acima da alça da gaveta e só no celular: no desktop a coluna lateral
   * já mostra o painel inteiro. Vem de fora porque quem sabe se há pendência é
   * o ViewerShell — este componente não fala com a rota de aprovações.
   */
  decisao?: React.ReactNode;
};

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

/**
 * Onde o cartão do compositor cabe, em coordenadas da moldura.
 *
 * O cartão acompanha a marcação, mas quem manda no limite é o CANVAS, não a
 * moldura: uma arte em retrato pode render mais estreita que os próprios
 * botões, e encolher o cartão até a largura dela espremeria "Gravar áudio",
 * "Cancelar" e "Enviar" para fora — o `overflow-hidden` do canvas recortaria
 * justamente o que permite enviar ou desistir. O cartão pode transbordar a
 * moldura; o que ele não pode é passar da tela.
 *
 * Função pura, e separada, porque a aritmética da folga erra sem avisar: a
 * primeira versão clampava contra a largura errada e o "Enviar" saía pela
 * borda direita num telefone. Isso se testa com números; no navegador só se
 * descobre olhando.
 */
export function posicaoDoCartao({
  pinX,
  larguraMoldura,
  larguraArea,
  larguraCartao = 288,
  respiro = 8,
}: {
  /** Posição da marcação, em porcentagem da largura da moldura. */
  pinX: number;
  larguraMoldura: number;
  /** Largura útil do canvas — a caixa de conteúdo, sem o padding. */
  larguraArea: number;
  larguraCartao?: number;
  respiro?: number;
}): { largura: number; esquerda: number } {
  const largura = Math.min(larguraCartao, Math.max(0, larguraArea - respiro * 2));
  // A moldura é centralizada na área: isto é a sobra de cada lado que o
  // cartão pode ocupar sem sair da tela.
  const folga = Math.max(0, (larguraArea - larguraMoldura) / 2);
  const esquerda = Math.min(
    Math.max((pinX / 100) * larguraMoldura - largura / 2, -folga + respiro),
    larguraMoldura + folga - largura - respiro,
  );
  return { largura, esquerda };
}

/** Abaixo disto o cartão preso à marcação não cabe inteiro na área da arte. */
const ALTURA_MINIMA_PARA_CARTAO_NO_PIN = 560;

export function getInitials(name?: string | null, email?: string | null): string {
  if (name) {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.slice(0, 2).toUpperCase();
  }
  if (email) return email.slice(0, 2).toUpperCase();
  return "?";
}

export function avatarColor(str: string): string {
  const colors = [
    "bg-blue-500", "bg-emerald-500", "bg-amber-500", "bg-rose-500",
    "bg-violet-500", "bg-cyan-500", "bg-pink-500", "bg-teal-500",
  ];
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export default function FeedbackViewer({
  arte,
  initialFeedbacks,
  onFeedbacksChange,
  token,
  viewer,
  readOnly,
  commentMode: externalCommentMode,
  onCommentModeChange,
  temSessao = false,
  urlDeLogin = null,
  urlDeCadastro = null,
  entrada = null,
  aprovacoes = null,
  decisao = null,
}: Props) {
  /* — State — */
  const [feedbacks, setFeedbacks] = useState<FeedbackItem[]>(initialFeedbacks);
  useEffect(() => { onFeedbacksChange?.(feedbacks); }, [feedbacks, onFeedbacksChange]);
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState<"none" | "text" | "audio">("none");
  const [pin, setPin] = useState<PinPosition>(null);
  const [activeFeedback, setActiveFeedback] = useState<string | null>(null);
  const [ttsPlaying, setTtsPlaying] = useState<string | null>(null);
  const [showResolved, setShowResolved] = useState(true);
  const [internalCommentMode, setInternalCommentMode] = useState(false);
  /*
   * A imagem não carregou.
   *
   * A moldura só ganha tamanho pelo `onLoad` — a tabela de artes não guarda
   * dimensão —, então uma imagem que falha deixa uma caixa de 0x0. A barra
   * seguia dizendo "Clique na arte" e o clique não fazia nada: tela morta sem
   * uma palavra de explicação. Dizer o que houve é o mínimo; marcar um ponto
   * numa imagem que não apareceu não teria sentido de qualquer forma.
   */
  const [imagemFalhou, setImagemFalhou] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  // Zoom/pan
  const [scale, setScale] = useState(1);
  const [translate, setTranslate] = useState({ x: 0, y: 0 });
  const isPanning = useRef(false);
  const panStart = useRef({ x: 0, y: 0 });
  const translateStart = useRef({ x: 0, y: 0 });

  // Replies per feedback
  /*
   * As respostas vivem na MESMA lista dos comentários, não num balde à parte.
   *
   * Havia os dois: `feedbacks` (que já trazia as respostas, vindas do
   * preview) e um `replies` por pai, preenchido por requisição. Com duas
   * fontes, a vazia ganhava — expandir uma thread sem respostas gravava `[]`
   * no balde, e `[] ?? agrupado` devolve `[]`, então a resposta enviada
   * depois não aparecia. Uma lista só, e `respostasPorPai` deriva dela.
   *
   * O conjunto abaixo é só memória de "já perguntei por esta thread", para
   * não repetir a requisição a cada abre-e-fecha.
   */
  const threadsBuscadas = useRef<Set<string>>(new Set());
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const [replyLoading, setReplyLoading] = useState<Record<string, boolean>>({});
  const [expandedThreads, setExpandedThreads] = useState<Set<string>>(new Set());

  const imgContainerRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const feedbackListRef = useRef<HTMLUListElement>(null);

  /*
   * A imagem pode ter falhado ANTES de o React pendurar o `onError`.
   *
   * O HTML vem do servidor e o navegador começa a baixar na hora; se o erro
   * acontece antes da hidratação, o evento já passou e o handler nunca roda —
   * foi o que aconteceu ao testar com a URL assinada devolvendo 403. O que
   * sobra para saber é o estado do próprio elemento: `complete` com
   * `naturalWidth` zero significa que não veio imagem nenhuma.
   */
  useEffect(() => {
    const el = imgRef.current;
    if (!el?.complete) return;
    if (el.naturalWidth === 0) {
      setImagemFalhou(true);
      return;
    }
    /*
     * A proporção também se perdia aqui, e com ela o encaixe na tela.
     *
     * `razao` só era definido no `onLoad`, que não dispara quando a imagem
     * termina de carregar antes da hidratação — o caso comum, já que o HTML
     * vem do servidor. Sem `razao` não há `caixa`, a moldura fica sem largura
     * e sem altura, e a arte renderiza no tamanho natural: medido, uma arte de
     * 2400px de altura dentro de um canvas de 738px, transbordando. O botão
     * "encaixar na tela" prometia algo que nunca acontecia.
     */
    setRazao(el.naturalWidth / el.naturalHeight);
  }, [arte.arquivo]);



  /*
   * A proporção da arte, que dá à moldura o tamanho exato da imagem.
   *
   * Os pins são guardados em porcentagem, e quem define o sistema de
   * coordenadas é a caixa da imagem. Antes a imagem era `w-full h-auto`, então
   * caixa e container coincidiam por acaso. Num canvas centralizado deixam de
   * coincidir — sobram faixas vazias dos lados — e medir o clique no container
   * jogaria o pin para outro lugar. Com `aspect-ratio` a moldura encolhe junto
   * com a imagem e as duas continuam sendo a mesma caixa.
   */
  const [razao, setRazao] = useState<number | null>(
    arte.largura_px && arte.altura_px ? arte.largura_px / arte.altura_px : null,
  );
  /*
   * O tamanho da arte na tela, em pixels.
   *
   * Tentar resolver isto só com CSS não funciona: `aspect-ratio` precisa de uma
   * dimensão definida para derivar a outra, e uma moldura que encolhe junto com
   * a imagem não tem nenhuma das duas — o resultado é uma caixa de altura zero.
   * E `max-height: 100%` dentro de um pai de altura automática é ignorado pela
   * própria regra de porcentagem.
   *
   * Medir a área e calcular o encaixe resolve de vez, e de quebra é o que faz o
   * "encaixar na tela" ser verdade em vez de só voltar o zoom para 100%.
   */
  const areaRef = useRef<HTMLDivElement>(null);
  const [caixa, setCaixa] = useState<{ w: number; h: number } | null>(null);
  /* A área visível da arte. O cartão do compositor se mede contra ela, e não
     contra a moldura — ver o comentário onde ele é posicionado. */
  const [areaTam, setAreaTam] = useState<{ w: number; h: number } | null>(null);
  const [trilhaAberta, setTrilhaAberta] = useState(false);
  const [abaTrilha, setAbaTrilha] = useState<"comentarios" | "aprovacoes">("comentarios");

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("feedback");
    if (!id || !initialFeedbacks.some(f => f.id === id)) return;
    setActiveFeedback(id);
    setTrilhaAberta(true);
    setShowResolved(true);
    setAbaTrilha("comentarios");
  }, [initialFeedbacks]);

  useEffect(() => {
    if (!activeFeedback) return;
    const el = Array.from(feedbackListRef.current?.querySelectorAll("[data-feedback-id]") ?? [])
      .find(node => node.getAttribute("data-feedback-id") === activeFeedback);
    el?.scrollIntoView?.({ block: "nearest" });
  }, [activeFeedback, trilhaAberta]);


  const commentModeActive = externalCommentMode ?? internalCommentMode;
  const setCommentMode = onCommentModeChange ?? setInternalCommentMode;

  const canComment = useMemo(
    () => temSessao && !readOnly && !!viewer?.email,
    [temSessao, readOnly, viewer],
  );
  // O rascunho vive na tela, não na gaveta: fechar comentários no celular
  // não perde o áudio, nem cria um segundo gravador na coluna do desktop.
  const audioDraft = useAudioCommentDraft({ token, arteId: arte.id, versaoNumero: arte.versao ?? 1,
    posicaoX: pin?.x ?? null, posicaoY: pin?.y ?? null,
    disabled: !canComment || sending !== "none" || !!comment.trim(),
    onCreated: (corpo) => { setFeedbacks(f => [...f, paraFeedbackItem(corpo)]); setPin(null); toast.success("Comentário enviado!"); },
  });
  const audioAtivo = audioDraft.ativo;


  /* — Encaixe da arte na área disponível — */
  useEffect(() => {
    const area = areaRef.current;
    if (!area || !razao) return;

    function medir() {
      const el = areaRef.current;
      if (!el || !razao) return;
      /*
       * O espaço é o da CAIXA DE CONTEÚDO, sem o respiro das bordas.
       *
       * `clientWidth` inclui o padding, então a moldura nascia mais larga que
       * o espaço real e o flex a espremia de volta: num telefone, `style`
       * dizia 390px e a tela mostrava 358px. Enquanto só os pins liam isso
       * passou despercebido — eles medem o retângulo de verdade, não o
       * número. O cartão do compositor, que se posiciona pelo número, saía
       * pela borda direita e cortava o "Enviar".
       */
      const estilo = getComputedStyle(el);
      const dispW =
        el.clientWidth -
        parseFloat(estilo.paddingLeft) -
        parseFloat(estilo.paddingRight);
      const dispH =
        el.clientHeight -
        parseFloat(estilo.paddingTop) -
        parseFloat(estilo.paddingBottom);
      if (dispW <= 0 || dispH <= 0) return;
      // Cabe pela largura ou pela altura — o que apertar primeiro manda.
      const w = Math.min(dispW, dispH * razao);
      setCaixa({ w, h: w / razao });
      setAreaTam({ w: dispW, h: dispH });
    }

    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(area);
    return () => observador.disconnect();
  }, [razao]);

  /* — Keyboard shortcut: C to toggle comment mode — */
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      /*
       * Escape vem ANTES da guarda de campo de texto, de propósito.
       *
       * A guarda existe para a tecla `C` não ligar o modo comentário no meio
       * de uma palavra. Escape é o contrário: é escrevendo que se desiste, e
       * engoli-lo ali deixava a pessoa sem saída com o cursor no campo.
       */
      if (e.key === "Escape") {
        if (audioAtivo) return;
        if (pin) { setPin(null); setComment(""); return; }
        if (commentModeActive) setCommentMode(false);
        return;
      }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "c" || e.key === "C") {
        e.preventDefault();
        alternarModoComentario();
        return;
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [commentModeActive, setCommentMode, pin, audioAtivo]);

  /*
   * Sair do modo comentário leva a marcação junto.
   *
   * Antes o botão só alternava o modo: a marcação continuava pendurada,
   * invisível na barra, e grudava no próximo comentário que a pessoa
   * escrevesse sem querer marcar nada.
   */
  function alternarModoComentario() {
    if (audioAtivo) return;
    if (commentModeActive) { setPin(null); setComment(""); }
    setCommentMode(!commentModeActive);
  }

  /*
   * As respostas que já vieram na lista, agrupadas por pai.
   *
   * O preview do link devolve TODOS os feedbacks públicos da arte sem separar
   * resposta de comentário, então a resposta sempre chegou — e, sem este
   * agrupamento, entrava na trilha como comentário solto. Pior: a lista vem
   * ordenada por mais recente, então a resposta aparecia ACIMA do comentário
   * que respondia. Medido no link: "Boa, vou clarear na v2" em cima de "O
   * azul do fundo ficou pesado", sem nada ligando os dois.
   *
   * Agrupar aqui também significa que no fluxo do token a thread não precisa
   * de requisição nenhuma: ela já está na mão.
   */
  const respostasPorPai = useMemo(() => {
    const porPai: Record<string, FeedbackItem[]> = {};
    for (const f of feedbacks) {
      if (!f.parent_id) continue;
      (porPai[f.parent_id] ??= []).push(f);
    }
    // Dentro da thread a ordem é cronológica: conversa se lê de cima para
    // baixo, ao contrário da trilha, que mostra o mais recente primeiro.
    for (const lista of Object.values(porPai)) {
      lista.sort((a, b) => a.criado_em.localeCompare(b.criado_em));
    }
    return porPai;
  }, [feedbacks]);

  /* — Filtered feedbacks — */
  const visibleFeedbacks = useMemo(() => {
    // Só o nível de cima: resposta aparece dentro da thread do pai, não ao
    // lado dele.
    const raiz = feedbacks.filter((f) => !f.parent_id);
    if (showResolved) return raiz;
    return raiz.filter((f) => f.status !== "RESOLVIDO");
  }, [feedbacks, showResolved]);

  const positionedFeedbacks = visibleFeedbacks.filter(
    (f) => f.posicao_x != null && f.posicao_y != null
  );

  /* — Click on image to place pin — */
  function handleImageClick(e: React.MouseEvent<HTMLDivElement>) {
    if (!commentModeActive || !canComment || sending !== "none" || audioAtivo) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setPin({ x, y });
  }

  /* — Zoom — */
  function handleWheel(e: React.WheelEvent) {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    setScale((s) => Math.min(5, Math.max(0.5, s + (e.deltaY > 0 ? -0.15 : 0.15))));
  }

  function zoomIn() { setScale((s) => Math.min(5, s + 0.25)); }
  function zoomOut() { setScale((s) => Math.max(0.5, s - 0.25)); }
  function resetZoom() { setScale(1); setTranslate({ x: 0, y: 0 }); }

  /* — Pan — */
  function handleMouseDown(e: React.MouseEvent) {
    if (commentModeActive) return;
    if (scale <= 1) return;
    isPanning.current = true;
    panStart.current = { x: e.clientX, y: e.clientY };
    translateStart.current = { ...translate };
  }
  function handleMouseMove(e: React.MouseEvent) {
    if (!isPanning.current) return;
    setTranslate({
      x: translateStart.current.x + (e.clientX - panStart.current.x),
      y: translateStart.current.y + (e.clientY - panStart.current.y),
    });
  }
  function handleMouseUp() { isPanning.current = false; }

  /* — Navigate between pins — */
  function navigatePin(dir: "prev" | "next") {
    if (positionedFeedbacks.length === 0) return;
    const curIdx = activeFeedback
      ? positionedFeedbacks.findIndex((f) => f.id === activeFeedback)
      : -1;
    let nextIdx: number;
    if (dir === "next") {
      nextIdx = curIdx + 1 >= positionedFeedbacks.length ? 0 : curIdx + 1;
    } else {
      nextIdx = curIdx - 1 < 0 ? positionedFeedbacks.length - 1 : curIdx - 1;
    }
    const target = positionedFeedbacks[nextIdx];
    setActiveFeedback(target.id);
    scrollToFeedback(target.id);
  }

  function scrollToFeedback(id: string) {
    const el = feedbackListRef.current?.querySelector(`[data-feedback-id="${id}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  /* — Send text feedback — */
  async function handleAddComment() {
    /*
     * Comentar exige conta: Feedback.autorId é obrigatório e o autor sai da
     * sessão. Ler pelo link segue público.
     *
     * Era `podeComentar()`, que lia o `localStorage`. Cache não é credencial:
     * vem vazio em aba anônima, com armazenamento bloqueado, e na primeira
     * carga antes de o `AuthProvider` preencher — e aí esta guarda recusava
     * o envio de quem estava perfeitamente logada. `temSessao` vem do
     * provider, que pergunta ao servidor.
     */
    if (!temSessao) {
      toast.error("Entre na sua conta para comentar nesta arte.");
      return;
    }
    const payload = comment.trim();
    if (!payload) return;

    try {
      setSending("text");
      // Vai direto ao backend, e não mais pela rota do Next: só o navegador
      // tem o cookie da sessão quando a API mora em outro domínio.
      const corpo = await enviarComentario({
        token,
        arteId: arte.id,
        conteudo: payload,
        posicaoX: pin?.x ?? null,
        posicaoY: pin?.y ?? null,
      });

      const created = paraFeedbackItem(corpo);
      if (pin) { created.posicao_x = pin.x; created.posicao_y = pin.y; }
      setFeedbacks((f) => [...f, created]);
      setComment("");
      setPin(null);
      toast.success("Comentário enviado!");
    } catch (e) {
      console.error("[FeedbackViewer] Erro ao criar feedback:", e);
      toast.error("Não foi possível enviar seu comentário.");
    } finally {
      setSending("none");
    }
  }

  /* — TTS — */
  // Só o `id`: o texto sai do próprio comentário, no servidor.
  const handleTTS = useCallback(async (feedbackId: string) => {
    if (ttsPlaying === feedbackId) {
      audioRef.current?.pause();
      audioRef.current = null;
      setTtsPlaying(null);
      return;
    }
    try {
      setTtsPlaying(feedbackId);
      /*
       * Vai ao backend, pelas mesmas duas portas de comentar.
       *
       * Antes isto era `fetch("/api/tts")`, uma rota do Next sem autenticação
       * nenhuma: medido sem cookie, ela respondia 503 por falta de chave — e
       * não 401. Com a chave configurada, qualquer pessoa na internet
       * sintetizaria texto na conta da OpenAI da Alessandra.
       *
       * O backend, além de exigir sessão, GUARDA o mp3 no bucket: a segunda
       * vez que alguém ouve o mesmo comentário não custa nada. A rota do Next
       * sintetizava de novo a cada clique.
       *
       * O texto não vai mais no corpo — o backend o lê do próprio comentário,
       * pelo `id`. Mandar o texto daqui permitiria sintetizar QUALQUER coisa
       * por uma rota que existe para ler comentários.
       */
      const audioBlob = await apiBlob(
        token
          ? `/links/${encodeURIComponent(token)}/feedbacks/${encodeURIComponent(feedbackId)}/audio`
          : `/feedbacks/${encodeURIComponent(feedbackId)}/audio`,
      );
      const url = URL.createObjectURL(audioBlob);
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => { URL.revokeObjectURL(url); setTtsPlaying(null); audioRef.current = null; };
      audio.play();
    } catch (e) {
      console.error("[TTS] erro:", e);
      /*
       * 503 é "o recurso não está ligado", e não "deu errado".
       *
       * O backend responde 503 quando falta a chave da OpenAI — e a frase
       * genérica fazia a pessoa tentar de novo, e de novo, por algo que não
       * vai funcionar enquanto ninguém configurar. São conclusões opostas
       * para quem lê: uma pede insistir, a outra pede avisar alguém.
       */
      const status = (e as { status?: number })?.status;
      toast.error(
        status === 503
          ? "A leitura em voz alta ainda não está configurada."
          : "Não foi possível reproduzir o áudio.",
      );
      setTtsPlaying(null);
    }
  }, [ttsPlaying, token]);

  /* — Resolve / reopen feedback — */
  async function toggleResolve(fb: FeedbackItem) {
    // Resolver não é uma resposta na thread: o backend guarda o estado em
    // resolvidoEm e expõe /resolver e /reabrir.
    const resolvido = fb.status === "RESOLVIDO";
    const acao = resolvido ? "reabrir" : "resolver";
    const novo = resolvido ? "ABERTO" : "RESOLVIDO";
    setFeedbacks((prev) =>
      prev.map((x) => (x.id === fb.id ? { ...x, status: novo } : x)),
    );
    try {
      await api.put(`/feedbacks/${fb.id}/${acao}`, {});
    } catch {
      toast.error("Não foi possível alterar o status do comentário.");
      setFeedbacks((prev) =>
        prev.map((x) => (x.id === fb.id ? { ...x, status: fb.status } : x)),
      );
    }
  }

  /* — Thread / replies — */
  async function loadReplies(feedbackId: string) {
    threadsBuscadas.current.add(feedbackId);
    try {
      const vindas = await listarRespostas(feedbackId);
      if (!Array.isArray(vindas) || vindas.length === 0) return;
      // Entram na lista única, sem duplicar o que já estava nela.
      setFeedbacks((atuais) => {
        const conhecidos = new Set(atuais.map((f) => f.id));
        const novas = vindas
          .filter((r) => !conhecidos.has(r.id))
          .map((r) => ({ ...r, parent_id: r.parent_id ?? feedbackId }));
        return novas.length ? [...atuais, ...novas] : atuais;
      });
    } catch {}
  }

  function toggleThread(feedbackId: string) {
    setExpandedThreads((prev) => {
      const next = new Set(prev);
      if (next.has(feedbackId)) {
        next.delete(feedbackId);
      } else {
        next.add(feedbackId);
        /*
         * Pular a busca é decisão da ORIGEM, não de já ter alguma resposta na
         * mão.
         *
         * Pelo link a lista é completa: o preview devolve todos os feedbacks
         * públicos da arte, sem teto e sem separar resposta de comentário.
         * Buscar de novo ali seria pedir o que já está na mão, por uma rota
         * de sessão que o visitante do link nem pode usar — ela responde 403.
         *
         * Pela conta a lista é outra coisa: `GET /feedbacks?arteId=` devolve
         * só as raízes (o backend filtra `parentId: null`) e é paginada. Ter
         * uma resposta na mão ali não significa ter a thread inteira, então a
         * busca precisa acontecer.
         *
         * A condição foi `!respostasPorPai[feedbackId]`, o que dava no mesmo
         * HOJE — sem respostas na lista de sessão, ela nunca suprimia nada.
         * Mas amarrava a correção desta tela a um filtro do servidor que
         * nada aqui menciona: bastaria `listFeedbacks` passar a devolver
         * respostas para a thread começar a mostrar um subconjunto velho, sem
         * nunca mais buscar. Decidir pela origem não depende disso.
         */
        if (!token && !threadsBuscadas.current.has(feedbackId)) {
          loadReplies(feedbackId);
        }
      }
      return next;
    });
  }

  async function sendReply(feedbackId: string) {
    const text = (replyText[feedbackId] || "").trim();
    if (!text) return;
    try {
      setReplyLoading((p) => ({ ...p, [feedbackId]: true }));
      // `token` manda pela porta do link quando é por link: ali a resposta é
      // autorizada pelo token, como o comentário já era.
      const criada = await responder(feedbackId, text, token);
      setReplyText((p) => ({ ...p, [feedbackId]: "" }));
      /*
       * Entra na MESMA lista dos comentários, com `parent_id` — é o que faz
       * ela aparecer aninhada sem recarregar, e é o que o preview devolveria
       * no próximo carregamento. Recarregar a thread pela rota de sessão
       * falharia justamente para quem veio pelo link.
       */
      setFeedbacks((f) => [...f, { ...criada, parent_id: criada.parent_id ?? feedbackId }]);
    } catch {
      toast.error("Erro ao enviar resposta.");
    } finally {
      setReplyLoading((p) => ({ ...p, [feedbackId]: false }));
    }
  }

  /* ---------------------------------------------------------------- */
  /*  Render                                                           */
  /* ---------------------------------------------------------------- */

  /* ---------------------------------------------------------------- */
  /*  Render                                                           */
  /* ---------------------------------------------------------------- */

  const abertos = visibleFeedbacks.length;

  /*
   * No telefone a área da arte é baixa: preso à marcação, o cartão passava do
   * rodapé e a barra de zoom cobria justamente o "Enviar". Ali ele encosta numa
   * borda da área, do lado oposto ao ponto marcado, e a barra sai de cena
   * enquanto a pessoa escreve.
   */
  const cartaoEncostado = !!pin && temSessao && !!areaTam && areaTam.h < ALTURA_MINIMA_PARA_CARTAO_NO_PIN;

  /* A barra flutua sobre a arte em vez de ocupar uma faixa acima dela: numa
     mesa de trabalho o controle atrapalha o menos possível o que se olha. */
  const barra = (
    <div className="pointer-events-none absolute inset-x-0 bottom-3 z-30 flex justify-center px-3">
      <div className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-full border-2 border-dashed border-stitch bg-card/95 p-1 shadow-sticker-sm backdrop-blur">
        {/* Sem sessão o botão não fica cinza: ele sai. Marcar ponto na arte só
            serve para escrever, e escrever exige conta. */}
        {temSessao && (
          <>
            <Button
              size="sm"
              variant={commentModeActive ? "default" : "ghost"}
              className="h-8 shrink-0 gap-1.5 rounded-full px-3 text-xs"
              onClick={alternarModoComentario}
              /* Sem imagem não há onde marcar: a moldura tem tamanho zero e o
                 clique cai no vazio. Melhor o botão dizer isso. */
              disabled={!canComment || imagemFalhou}
              title={imagemFalhou ? "A arte não carregou — não há onde marcar" : undefined}
            >
              <MessageCircle className="h-4 w-4" />
              {commentModeActive ? "Clique na arte" : "Comentar"}
              <kbd className="ml-0.5 hidden rounded border px-1 text-[9px] opacity-60 lg:inline">C</kbd>
            </Button>

            <span aria-hidden className="mx-0.5 h-5 w-px shrink-0 bg-border" />
          </>
        )}

        <button onClick={zoomOut} className="shrink-0 rounded-full p-1.5 hover:bg-muted" title="Diminuir" aria-label="Diminuir zoom">
          <ZoomOut className="h-4 w-4" />
        </button>
        <span className="w-10 shrink-0 text-center text-[11px] tabular-nums">{Math.round(scale * 100)}%</span>
        <button onClick={zoomIn} className="shrink-0 rounded-full p-1.5 hover:bg-muted" title="Aumentar" aria-label="Aumentar zoom">
          <ZoomIn className="h-4 w-4" />
        </button>
        <button onClick={resetZoom} className="shrink-0 rounded-full p-1.5 hover:bg-muted" title="Encaixar na tela" aria-label="Encaixar na tela">
          <Maximize2 className="h-4 w-4" />
        </button>

        {imagemFalhou && (
          <span className="shrink-0 whitespace-nowrap px-2 text-[11px] text-destructive">
            A arte não carregou
          </span>
        )}

        {positionedFeedbacks.length > 0 && (
          <>
            <span aria-hidden className="mx-0.5 h-5 w-px shrink-0 bg-border" />
            <button onClick={() => navigatePin("prev")} className="shrink-0 rounded-full p-1.5 hover:bg-muted" aria-label="Marcação anterior">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="shrink-0 whitespace-nowrap text-[11px] tabular-nums text-muted-foreground">
              {activeFeedback
                ? `${positionedFeedbacks.findIndex((f) => f.id === activeFeedback) + 1}/${positionedFeedbacks.length}`
                : `${positionedFeedbacks.length} na arte`}
            </span>
            <button onClick={() => navigatePin("next")} className="shrink-0 rounded-full p-1.5 hover:bg-muted" aria-label="Próxima marcação">
              <ChevronRight className="h-4 w-4" />
            </button>
          </>
        )}
      </div>
    </div>
  );

  /*
   * O compositor é UM só, montado em dois lugares.
   *
   * Com marcação ele nasce no pin: é para lá que a pessoa está olhando, e é o
   * que qualquer ferramenta de revisão faz. Sem marcação segue no rodapé da
   * trilha, que é onde cabe um comentário sobre a arte inteira.
   *
   * Escrever dois seria mais fácil e garantiria divergência: dois campos, dois
   * gravadores, dois caminhos de envio para manter iguais para sempre.
   */
  const compositor = (
            <div className={!canComment ? "opacity-60 pointer-events-none" : ""}>
              {!audioAtivo && <Textarea
                className="rounded-[1.25rem] border-2 border-dashed border-stitch bg-background"
                placeholder={readOnly ? "Comentários desabilitados" : "Escreva um comentário… ♡"}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />}
              {aprovacoes && !cartaoEncostado && (
                <p className="mt-2 text-xs text-muted-foreground">
                  O comentário é enviado ao publicar. Para concluir a revisão,
                  use a aba Aprovações e escolha “Amei, aprovado!” ou “Pedir um ajuste”.
                </p>
              )}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <div className={audioAtivo ? "w-full min-w-0" : "flex items-center gap-2"}>
                  <AudioCommentComposer draft={audioDraft} />
                </div>
                {!audioAtivo && <div className="flex items-center gap-2">
                  {/* Desistir precisa estar ao lado de enviar. Antes a única
                      saída era um X no rodapé da trilha — que no celular é
                      gaveta fechada, e aí não havia saída nenhuma. */}
                  {pin && (
                    <StickerButton
                      tone="ghost"
                      size="sm"
                      onClick={() => { setPin(null); setComment(""); }}
                      disabled={sending !== "none" || audioAtivo}
                    >
                      Cancelar
                    </StickerButton>
                  )}
                  <StickerButton
                    tone="mint"
                    size={pin ? "sm" : "default"}
                    onClick={handleAddComment}
                    disabled={!canComment || !comment.trim() || sending !== "none" || audioAtivo}
                  >
                    {sending === "text" ? "Enviando..." : pin ? "Enviar" : "Enviar comentário"}
                  </StickerButton>
                </div>}
              </div>
            </div>
  );

  const porta = (
              <div className="rounded-[1.5rem] border-2 border-dashed border-stitch bg-lilac-soft/50 p-4 text-center">
                <Mascot pose="oi" size={72} decorative className="mx-auto" />
                <p className="mt-1 font-display text-base font-semibold">
                  Você pode olhar a arte sem conta ♡
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Pra comentar e registrar sua decisão, precisa entrar — é rapidinho
                  e você volta pra esta mesma arte.
                </p>
                {/*
                  Duas portas, não uma.
                  
                  Só o login estava aqui, e login é porta para quem JÁ tem
                  chave. Quem recebe o link no WhatsApp e nunca usou o VIU lia
                  "precisa de conta" e não tinha para onde ir. O servidor não
                  exige vínculo com o projeto — "quem autorizou foi o token" —,
                  então criar conta ali mesmo e voltar para a arte sempre
                  funcionou; faltava oferecer.
                */}
                <div className="mt-2 flex flex-col items-stretch gap-2 sm:flex-row sm:justify-center">
                  <StickerButton asChild tone="lilac" className="h-11 flex-1">
                    <Link href={urlDeCadastro ?? "/cadastro"}>Criar conta</Link>
                  </StickerButton>
                  <StickerButton asChild tone="ghost" className="h-11 flex-1">
                    <Link href={urlDeLogin ?? "/login"}>Já tenho conta</Link>
                  </StickerButton>
                </div>
              </div>
  );

  const canvas = (
    <div
      ref={imgContainerRef}
      className={`relative min-h-0 flex-1 select-none overflow-hidden bg-canvas lg:h-full ${
        commentModeActive ? "cursor-crosshair" : scale > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-default"
      }`}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      <div ref={areaRef} className="absolute inset-0 flex items-center justify-center p-4 sm:p-8">
        {/* A moldura É a caixa da imagem — ver o comentário de `caixa`. */}
        <div
          data-arte-moldura
          className="relative shadow-2xl ring-1 ring-black/10"
          style={{
            width: caixa?.w,
            height: caixa?.h,
            transform: `translate(${translate.x}px, ${translate.y}px) scale(${scale})`,
            transformOrigin: "center center",
            transition: isPanning.current ? "none" : "transform 0.2s ease",
          }}
          onClick={handleImageClick}
        >
          <img
            src={arte.arquivo}
            alt={arte.nome}
            onLoad={(e) => {
              const el = e.currentTarget;
              if (el.naturalWidth && el.naturalHeight) {
                setRazao(el.naturalWidth / el.naturalHeight);
                setImagemFalhou(false);
              }
            }}
            ref={imgRef}
            onError={() => setImagemFalhou(true)}
            className="block h-full w-full"
            draggable={false}
          />
          {/* Pin markers — speech-bubble style with avatar */}
          {positionedFeedbacks.map((f) => {
            const isActive = activeFeedback === f.id;
            const isResolved = f.status === "RESOLVIDO";
            const initials = getInitials(f.autor_nome, f.autor_email);
            const color = avatarColor(f.autor_email || f.autor_nome || f.id);

            return (
              <Tooltip key={f.id}>
                <TooltipTrigger asChild>
                  <button
                    data-pin-id={f.id}
                    className={`absolute z-10 -translate-x-1/2 -translate-y-full group
                      transition-all duration-200 ease-out
                      ${isActive ? "scale-110 z-20" : "hover:scale-105"}
                      ${isResolved ? "opacity-50" : ""}
                      animate-in fade-in zoom-in-75 duration-300`}
                    style={{ left: `${f.posicao_x}%`, top: `${f.posicao_y}%` }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveFeedback(isActive ? null : f.id);
                      scrollToFeedback(f.id);
                    }}
                  >
                    {/* Bubble body */}
                    <div className={`relative flex items-center gap-1 rounded-full px-1 py-0.5 shadow-lg border-2
                      ${isResolved
                        ? "bg-green-100 border-green-400 dark:bg-green-950 dark:border-green-600"
                        : isActive
                        ? "bg-blue-100 border-blue-500 dark:bg-blue-950 dark:border-blue-400"
                        : "bg-popover border-border"
                      }`}
                    >
                      {/* Avatar circle */}
                      <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold text-white shrink-0 ${color}`}>
                        {isResolved ? <Check className="h-3 w-3" /> : initials}
                      </div>
                      {/*
                        Expande no pino ativo.
                        A condição era `f.conteudo !== "Áudio"`, guarda contra
                        um valor que o produto nunca gravou: "Áudio" era o
                        texto de EXIBIÇÃO que esta mesma tela usava quando
                        faltava transcrição, e alguém o tomou por dado.
                        Procurado no histórico dos dois repositórios: nenhum
                        código jamais escreveu isso em `conteudo`. Áudio sem
                        transcrição tem `conteudo` vazio, e `f.conteudo` já
                        resolve isso.
                      */}
                      {isActive && f.conteudo && (
                        <span className="text-[10px] max-w-[120px] truncate pr-1">
                          {f.conteudo}
                        </span>
                      )}
                    </div>
                    {/* Tail / pointer */}
                    <div className={`w-2.5 h-2.5 rotate-45 -mt-1.5 ml-[calc(50%-5px)]
                      ${isResolved
                        ? "bg-green-100 border-b-2 border-r-2 border-green-400 dark:bg-green-950 dark:border-green-600"
                        : isActive
                        ? "bg-blue-100 border-b-2 border-r-2 border-blue-500 dark:bg-blue-950 dark:border-blue-400"
                        : "bg-popover border-b-2 border-r-2 border-border"
                      }`}
                    />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-[200px]">
                  <p className="text-xs font-medium">{f.autor_nome || f.autor_email || "Anônimo"}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {ehAudio(f) ? (f.conteudo || f.transcricao || "Áudio sem transcrição") : (f.conteudo || "(sem texto)")}
                  </p>
                </TooltipContent>
              </Tooltip>
            );
          })}

          {/* Current pin being placed */}
          {pin && (
            <div
              className="absolute z-30 -translate-x-1/2 -translate-y-full animate-in zoom-in-50 fade-in duration-200"
              style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
            >
              <div className="flex items-center gap-1 rounded-full px-1.5 py-0.5 shadow-lg border-2 bg-red-50 dark:bg-red-950/40 border-red-400 dark:bg-red-950 dark:border-red-500">
                <div className="w-5 h-5 rounded-full bg-red-500 flex items-center justify-center text-[9px] font-bold text-white">
                  +
                </div>
              </div>
              <div className="w-2.5 h-2.5 rotate-45 -mt-1.5 ml-[calc(50%-5px)] bg-red-50 dark:bg-red-950/40 border-b-2 border-r-2 border-red-400 dark:bg-red-950 dark:border-red-500" />
            </div>
          )}

          {/*
            O compositor, ancorado no ponto marcado.

            Ancorar pelo lado oposto quando a marcação cai na metade direita ou
            inferior é o que impede o cartão de sair pela borda — o canvas
            recorta o que passa, e um compositor recortado não tem como ser
            enviado nem cancelado.

            A escala inversa existe porque o cartão mora dentro da moldura, que
            é quem recebe o zoom: sem ela o texto dobraria de tamanho junto com
            a arte. E as duas paradas de propagação impedem que escrever vire
            mover o pin (clique) ou arrastar a arte (mousedown).
          */}
          {pin && temSessao && !cartaoEncostado && (() => {
            /*
             * O cartão é preso à MOLDURA, não ao ponto.
             *
             * Ancorá-lo só pelo lado da marcação estourava a borda: 288px
             * ancorados a 60% de uma moldura de 362px começam em -55px, e num
             * telefone "Escreva um comentário" aparecia cortado como "eva um
             * comentário", com o "Gravar áudio" pela metade. Centralizar no pin
             * e depois prender nas bordas mantém o cartão inteiro e ainda ao
             * lado da marcação.
             *
             * Na vertical basta trocar de lado: na metade de baixo o cartão
             * sobe, e aí nunca passa do rodapé.
             */
            const { largura, esquerda } = posicaoDoCartao({
              pinX: pin.x,
              larguraMoldura: caixa?.w ?? 0,
              larguraArea: areaTam?.w ?? caixa?.w ?? 0,
            });
            const acima = pin.y > 55;
            return (
              <div
                className="absolute z-40 rounded-lg border bg-background p-2.5 shadow-xl"
                style={{
                  left: esquerda,
                  width: largura,
                  ...(acima ? { bottom: `${100 - pin.y}%` } : { top: `${pin.y}%` }),
                  /* O cartão mora dentro da moldura, que é quem recebe o zoom:
                     sem a escala inversa o texto dobraria junto com a arte. */
                  transform: `scale(${1 / scale})`,
                  transformOrigin: `left ${acima ? "bottom" : "top"}`,
                }}
                /* Escrever não pode virar mover o pin (clique) nem arrastar a
                   arte (mousedown). */
                onClick={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
              >
                {compositor}
              </div>
            );
          })()}
        </div>
      </div>

      {cartaoEncostado ? (
        <div
          className={`absolute inset-x-2 z-40 mx-auto max-h-[calc(100%-1rem)] max-w-sm cursor-default overflow-y-auto rounded-[1.75rem] border-2 border-dashed border-stitch bg-card p-2.5 shadow-sticker ${
            pin!.y > 50 ? "top-2" : "bottom-2"
          }`}
          onMouseDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
        >
          {compositor}
        </div>
      ) : barra}
    </div>
  );

  const trilha = (
    <div className="flex h-full min-h-0 flex-col bg-card">
      {aprovacoes && (
        <div className="flex shrink-0 gap-1 border-b-2 border-dashed border-stitch bg-lilac-soft/50 p-2">
          {(["comentarios", "aprovacoes"] as const).map((aba) => (
            <button
              key={aba}
              onClick={() => setAbaTrilha(aba)}
              className={`rounded-full px-3.5 py-1.5 font-display text-sm font-semibold transition-colors ${
                abaTrilha === aba ? "bg-card text-ink shadow-sticker-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {aba === "comentarios" ? "Comentários" : "Aprovações"}
            </button>
          ))}
        </div>
      )}

      {aprovacoes && abaTrilha === "aprovacoes" ? (
        <div className="min-h-0 flex-1 overflow-y-auto">{aprovacoes}</div>
      ) : (
        <>
          <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-dashed border-stitch px-3 py-2">
            <h2 className="flex items-center gap-1.5 font-display text-base font-semibold">
              <Sparkle className="size-3.5" /> Comentários
              <span className="rounded-full bg-pink-soft px-2 py-0.5 text-xs font-bold tabular-nums text-ink">{abertos}</span>
            </h2>
            <button
              onClick={() => setShowResolved(!showResolved)}
              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:text-foreground"
              title={showResolved ? "Esconder resolvidos" : "Mostrar resolvidos"}
            >
              {showResolved ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              {showResolved ? "Todos" : "Abertos"}
            </button>
          </div>

          {/* A lista rola e o campo de escrever fica ancorado embaixo, como em
              qualquer conversa: antes o campo vinha primeiro e empurrava os
              comentários para fora da vista. */}
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {/* Feedback list */}
            <ul ref={feedbackListRef} className="mt-2 space-y-3">
              {visibleFeedbacks.map((fb) => {
                const isActive = activeFeedback === fb.id;
                const isResolved = fb.status === "RESOLVIDO";
                const isExpanded = expandedThreads.has(fb.id);
                const fbReplies = respostasPorPai[fb.id] ?? [];
                const initials = getInitials(fb.autor_nome, fb.autor_email);
                const color = avatarColor(fb.autor_email || fb.autor_nome || fb.id);

                return (
                  <li
                    key={fb.id}
                    data-feedback-id={fb.id}
                    className={`rounded-[1.25rem] border-2 border-dashed border-stitch bg-card p-3.5 shadow-card transition-all duration-200 ${
                      isActive ? "ring-2 ring-lilac-deep" : ""
                    } ${isResolved ? "opacity-60" : ""}`}
                    onMouseEnter={() => fb.posicao_x != null ? setActiveFeedback(fb.id) : undefined}
                    onMouseLeave={() => setActiveFeedback(null)}
                    onClick={() => {
                      if (fb.posicao_x != null) setActiveFeedback(fb.id);
                    }}
                  >
                    {/* Header */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0 ${color}`}>
                          {initials}
                        </div>
                        <span className="text-sm font-medium truncate">
                          {fb.autor_nome || fb.autor_email || "Anônimo"}
                        </span>
                        {fb.posicao_x != null && (
                          <MessageCircle className="h-3 w-3 text-lilac-deep shrink-0" />
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {/* Resolve button */}
                        {!readOnly && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                onClick={(e) => { e.stopPropagation(); toggleResolve(fb); }}
                                className={`p-1 rounded transition-colors ${
                                  isResolved
                                    ? "text-green-500 hover:text-green-700 bg-green-50 dark:bg-green-950/40 dark:bg-green-950"
                                    : "text-muted-foreground hover:text-green-500 hover:bg-green-50 dark:bg-green-950/40 dark:hover:bg-green-950"
                                }`}
                              >
                                {isResolved ? <CheckCheck className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
                              </button>
                            </TooltipTrigger>
                            <TooltipContent>
                              {isResolved ? "Reabrir feedback" : "Marcar como resolvido"}
                            </TooltipContent>
                          </Tooltip>
                        )}
                        <span
                          className="text-[10px] text-muted-foreground"
                          title={
                            fb.versao_numero == null
                              ? "Comentário anterior ao registro de versão"
                              : `Feito sobre a versão ${fb.versao_numero}`
                          }
                        >
                          {fb.versao_numero == null ? "sem versão" : `v${fb.versao_numero}`}
                        </span>
                        <span suppressHydrationWarning className="text-[10px] text-muted-foreground">
                          {new Date(fb.criado_em).toLocaleString()}
                        </span>
                      </div>
                    </div>

                    {/* Content */}
                    {ehAudio(fb) ? (
                      <div className="mt-2 space-y-1.5">
                        <audio src={fb.arquivo || ""} controls className="w-full" />
                        {/*
                          A falta de transcrição é DITA, e não escondida.
                          Antes, sem texto, este bloco simplesmente não
                          aparecia — e a tela ficava igual à de um áudio que
                          ninguém tentou transcrever. Agora que a transcrição
                          pode falhar sem derrubar o comentário, esse é um
                          estado normal, e calar sobre ele faz a pessoa achar
                          que o recurso não existe.
                        */}
                        <div className="flex items-start gap-1.5 text-xs bg-muted/50 rounded p-2">
                          <FileText className="h-3.5 w-3.5 mt-0.5 shrink-0 text-muted-foreground" />
                          <p className="whitespace-pre-wrap text-muted-foreground">
                            {fb.conteudo || fb.transcricao || (
                              <em>Áudio sem transcrição</em>
                            )}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2 mt-1">
                        <p className={`text-sm whitespace-pre-wrap flex-1 ${isResolved ? "line-through" : ""}`}>
                          {fb.conteudo}
                        </p>
                        {/*
                          `temSessao` junto: ouvir exige conta.
                          O backend pede sessão para sintetizar — custa
                          dinheiro na conta da OpenAI. Sem esta condição, o
                          visitante anônimo via o botão, clicava, levava 401, e
                          o `apiBlob` tentava renovar e mandava a página
                          INTEIRA para o login: quem só queria ouvir um
                          comentário era expulso do link público que tinha todo
                          o direito de estar lendo. É o mesmo acidente que já
                          aconteceu com "Respostas", e que `listarRespostas`
                          resolveu com `redirecionarNo401: false`.
                        */}
                        {fb.conteudo && temSessao && (
                          <button
                            onClick={(e) => { e.stopPropagation(); handleTTS(fb.id); }}
                            className={`shrink-0 p-1 rounded hover:bg-muted transition-colors ${
                              ttsPlaying === fb.id ? "text-blue-500 animate-pulse" : "text-muted-foreground"
                            }`}
                            title={ttsPlaying === fb.id ? "Parar áudio" : "Ouvir comentário"}
                          >
                            <Volume2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    )}

                    {/* Footer: badge + thread toggle */}
                    <div className="mt-2 flex items-center justify-between">
                      <Badge
                        variant={fb.status === "RESOLVIDO" ? "default" : "secondary"}
                        className="text-[10px] font-bold uppercase"
                      >
                        {rotuloFeedback(fb.status)}
                      </Badge>
                      <button
                        onClick={(e) => { e.stopPropagation(); toggleThread(fb.id); }}
                        className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
                      >
                        <MessageCircle className="h-3 w-3" />
                        {isExpanded ? "Ocultar respostas" : "Respostas"}
                        {fbReplies.length > 0 && ` (${fbReplies.length})`}
                      </button>
                    </div>

                    {/* Thread / Replies */}
                    {isExpanded && (
                      <div className="mt-3 pl-3 border-l-2 border-muted space-y-2">
                        {fbReplies.length === 0 && (
                          <p className="text-xs text-muted-foreground">Nenhuma resposta ainda.</p>
                        )}
                        {fbReplies.map((r) => (
                          <div key={r.id} className="text-xs">
                            <span className="font-medium">{r.autor_nome ?? "—"}</span>
                            <span className="text-muted-foreground ml-1.5" suppressHydrationWarning>
                              {new Date(r.criado_em).toLocaleString()}
                            </span>
                            <p className="text-muted-foreground mt-0.5">{r.conteudo}</p>
                          </div>
                        ))}
                        {/* Reply input — responder exige conta, como comentar.
                            Era gated só por `!readOnly`, então o visitante
                            anônimo de um link gravável via o campo e o botão
                            de uma ação que o servidor recusa. */}
                        {!readOnly && temSessao && (
                          <div className="flex gap-1.5 mt-1">
                            <Input
                              className="h-7 text-xs"
                              placeholder="Responder..."
                              value={replyText[fb.id] || ""}
                              onChange={(e) => setReplyText((p) => ({ ...p, [fb.id]: e.target.value }))}
                              onKeyDown={(e) => { if (e.key === "Enter") sendReply(fb.id); }}
                            />
                            <Button
                              size="sm"
                              className="h-7 px-2"
                              onClick={() => sendReply(fb.id)}
                              disabled={replyLoading[fb.id] || !(replyText[fb.id] || "").trim()}
                            >
                              <Send className="h-3 w-3" />
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
              {visibleFeedbacks.length === 0 && (
                <li className="flex flex-col items-center gap-2 py-4 text-center text-sm text-muted-foreground">
                  <Mascot pose="dormindo" size={88} decorative />
                  {showResolved ? "Nenhum comentário ainda." : "Nenhum comentário em aberto."}
                </li>
              )}
            </ul>
          </div>

          <div className="shrink-0 space-y-2 border-t-2 border-dashed border-stitch bg-card p-3">
            {!temSessao ? (
              entrada ?? porta
            ) : pin ? (
              /* Com marcação o compositor está sobre a arte, ao lado do pin —
                 repeti-lo aqui daria dois campos disputando o mesmo texto. */
              <p className="text-center text-xs text-muted-foreground">
                Escrevendo na marcação, sobre a arte.
              </p>
            ) : (
              compositor
            )}
          </div>
        </>
      )}
    </div>
  );

  return (
    <TooltipProvider delayDuration={200}>
      {/* Desktop: arte e trilha lado a lado. Celular: arte em cima e a trilha
          numa gaveta, para a arte não virar uma tarja no topo de um formulário. */}
      <div className="flex h-full min-h-0 flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_380px]">
        {canvas}

        <aside className="hidden min-h-0 border-l-2 border-dashed border-stitch lg:flex lg:h-full lg:flex-col">{trilha}</aside>

        {decisao}

        {/* A alça da gaveta, só no celular. */}
        <button
          onClick={() => setTrilhaAberta(true)}
          className="flex shrink-0 items-center justify-between gap-2 border-t-2 border-dashed border-stitch bg-card px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-sm lg:hidden"
        >
          <span className="flex items-center gap-2 font-display text-base font-semibold">
            <MessageCircle className="h-4 w-4" />
            Comentários
            <span className="rounded-full bg-pink-soft px-2 py-0.5 text-xs font-bold tabular-nums text-ink">{abertos}</span>
          </span>
          <span className="text-xs text-muted-foreground">
            {canComment ? "toque para escrever" : "toque para ler"}
          </span>
        </button>

        <Drawer open={trilhaAberta} onOpenChange={setTrilhaAberta}>
          {/* `DrawerContent` vem como `grid gap-4 p-6`: a grade dava uma faixa
              vazia acima do conteúdo e o respiro interno brigava com a trilha,
              que já tem o próprio espaçamento. Coluna flex e sem padding. */}
          <DrawerContent className="flex h-[80dvh] flex-col gap-0 rounded-t-[2rem] border-t-2 border-dashed border-stitch p-0 lg:hidden">
            <DrawerTitle className="sr-only">Comentários da arte</DrawerTitle>
            <div className="min-h-0 flex-1 overflow-hidden">{trilha}</div>
          </DrawerContent>
        </Drawer>
      </div>
    </TooltipProvider>
  );
}
