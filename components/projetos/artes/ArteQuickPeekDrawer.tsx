"use client";

import ErroDeConsulta from '@/components/layout/ErroDeConsulta';
import { useEffect, useMemo, useState } from "react";
import Thumb from "@/components/layout/Thumb";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription, DrawerFooter } from "@/components/ui/drawer";
import StickerButton from "@/components/atoms/StickerButton";
import Mascot from "@/components/atoms/Mascot";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Loader2 } from "lucide-react";
import { rotuloArte } from "@/lib/rotulos";
import { cn } from "@/lib/utils";
import { getArteQuickPeek, type ArteQuickPeek } from "@/lib/projects";

/*
 * O tipo vem de quem busca os dados.
 *
 * Havia uma cópia local do formato aqui, e o `as unknown as PeekData` no
 * fetch calava a diferença entre ela e o que `getArteQuickPeek` devolvia de
 * verdade. Era esse cast que deixava a tela dizer "Sem preview disponível" e
 * "Sem feedbacks" sem ninguém notar: o compilador tinha como saber, e foi
 * mandado não olhar.
 */
type PeekData = ArteQuickPeek;

export default function ArteQuickPeekDrawer({
  open,
  onOpenChange,
  arteId,
  onNovaVersao,
  onSolicitarAprovacao,
  onVerFeedbacks,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  arteId?: string | null;
  onNovaVersao?: (arteId: string) => void;
  onSolicitarAprovacao?: (arteId: string) => void;
  onVerFeedbacks?: (arteId: string) => void;
}) {
  const [erro, setErro] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const [loading, setLoading] = useState(false);
  const [peek, setPeek] = useState<PeekData | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      if (!open || !arteId) return;
      setLoading(true);
      setErro(false);
      try {
        const data = await getArteQuickPeek(arteId);
        if (!mounted) return;
        setPeek(data);
      } catch (e) {
        console.error("Erro ao carregar quick peek:", e);
        if (mounted) { setPeek(null); setErro(true); }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [open, arteId, tentativa]);

  const last = useMemo(() => peek?.versoes?.[0] ?? null, [peek]); // assumindo primeira é a mais recente

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[92vh] rounded-t-[var(--radius)]">
        <DrawerHeader>
          <DrawerTitle className="flex flex-wrap items-center gap-2 font-display text-xl">
            <Mascot pose="arte" size={52} decorative className="hidden sm:block" />
            {peek?.arte?.nome ?? "Arte"}
            {peek?.arte?.status && (
              <Badge variant={peek.arte.status === "APROVADO" ? "pink" : peek.arte.status === "REJEITADO" ? "butter" : "lilac"}>
                {rotuloArte(peek.arte.status)}
              </Badge>
            )}
            {last && <Badge variant="neutral">v{last.versao}</Badge>}
          </DrawerTitle>
          {peek?.arte?.tipo && (
            <DrawerDescription>{peek.arte.tipo} • {peek.arte.autor?.nome ?? "—"} • {peek.arte?.criado_em ? new Date(peek.arte.criado_em).toLocaleDateString("pt-BR") : ""}</DrawerDescription>
          )}
        </DrawerHeader>

        {erro && <ErroDeConsulta mensagem="Não foi possível carregar a arte e seu histórico." tentar={() => setTentativa(v => v + 1)} />}
        {!erro && <div className="px-6 pb-6 grid gap-6 md:grid-cols-2">
          {/* Preview grande */}
          {/* Canvas neutro nos dois temas: chrome fofo, arte calma. */}
          <div className="relative min-h-[280px] overflow-hidden rounded-[var(--radius)] bg-canvas shadow-sticker-sm ring-4 ring-white dark:ring-white/15">
            {loading ? (
              <div className="h-full grid place-items-center text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin mr-2" />
                Carregando…
              </div>
            ) : last?.preview_url ? (
              /*
                `Thumb` e não `<Image>` cru.
                
                O `next/image` ESTOURA quando o host da URL não está em
                `remotePatterns` — e derruba a tela inteira, não só a imagem.
                Enquanto `preview_url` vinha sempre vazio isso nunca aconteceu;
                bastou o campo passar a ser preenchido para o drawer matar a
                página. `Thumb` usa `unoptimized`, que pula essa checagem, e
                troca a falha por um ícone: é o que o resto do produto já faz.
              */
              <Thumb
                src={last.preview_url}
                alt={peek?.arte?.nome ?? "preview"}
                sizes="(max-width: 768px) 100vw, 50vw"
                className="object-contain"
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
                <Mascot pose="dormindo" size={110} decorative />
                <p className="text-sm font-semibold text-muted-foreground">Sem preview disponível</p>
              </div>
            )}
          </div>

          {/* Lado direito: versões + feedbacks */}
          <div className="space-y-4">
            {/* Versões */}
            <div>
              <div className="mb-2 font-display text-base font-semibold">Versões</div>
              <ScrollArea className="stitched relative h-40 rounded-[var(--radius)] border bg-card">
                <ul className="p-2 space-y-2">
                  {peek?.versoes?.map((v) => (
                    <li key={v.id} className={cn("flex items-center gap-3 rounded-2xl border border-dashed p-2", v.id === last?.id && "bg-lilac-soft/60")}>
                      <Badge variant={v.id === last?.id ? "lilac" : "sky"} className="shrink-0">v{v.versao}</Badge>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs">{rotuloArte(v.status)}</div>
                        <div className="text-[10px] text-muted-foreground">
                          {new Date(v.criado_em).toLocaleDateString("pt-BR")}
                        </div>
                      </div>
                      {v.preview_url ? (
                        <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-xl bg-canvas ring-2 ring-white dark:ring-white/20">
                          <Thumb src={v.preview_url} alt={`v${v.versao}`} sizes="40px" iconClassName="h-3 w-3" />
                        </div>
                      ) : null}
                    </li>
                  ))}
                  {!peek?.versoes?.length && (
                    <li className="flex items-center gap-2 p-2 text-xs font-semibold text-muted-foreground">
                      <Mascot pose="dormindo" size={40} decorative /> Sem versões ainda.
                    </li>
                  )}
                </ul>
              </ScrollArea>
            </div>

            <Separator />

            {/* Feedbacks */}
            <div>
              <div className="mb-2 font-display text-base font-semibold">Feedbacks recentes</div>
              <ScrollArea className="stitched relative h-32 rounded-[var(--radius)] border bg-card">
                <ul className="p-2 space-y-2">
                  {peek?.feedbacks?.map((f) => (
                    <li key={f.id} className="flex gap-2.5 p-1">
                      <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-pink font-display text-xs font-bold text-[#7a2d52] shadow-sticker-sm">
                        {f.autor.nome?.trim()?.[0]?.toUpperCase() ?? "♡"}
                      </span>
                      <div className="min-w-0 rounded-[4px_18px_18px_18px] border-2 border-dashed bg-background px-3 py-2">
                        <div className="text-xs font-bold">{f.autor.nome}</div>
                        <div className="text-[11px] font-semibold text-muted-foreground">{new Date(f.criado_em).toLocaleString("pt-BR")}</div>
                        <div className="mt-1 line-clamp-2 text-sm font-semibold">{f.conteudo}</div>
                      </div>
                    </li>
                  ))}
                  {!peek?.feedbacks?.length && (
                    <li className="flex items-center gap-2 p-2 text-xs font-semibold text-muted-foreground">
                      <Mascot pose="dormindo" size={40} decorative /> Sem feedbacks ainda.
                    </li>
                  )}
                </ul>
              </ScrollArea>
            </div>
          </div>
        </div>}

        <DrawerFooter className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-muted-foreground">
            Dica: você pode enviar esta versão para aprovação diretamente daqui.
          </div>
          <div className="flex gap-2">
            {!erro && peek && arteId && onVerFeedbacks && (
              <StickerButton tone="ghost" onClick={() => onVerFeedbacks(arteId)}>Ver feedbacks</StickerButton>
            )}
            {!erro && peek && arteId && onNovaVersao && (
              <StickerButton tone="mint" onClick={() => onNovaVersao(arteId)}>Nova versão</StickerButton>
            )}
            {!erro && peek && arteId && onSolicitarAprovacao && (
              <StickerButton tone="lilac" onClick={() => onSolicitarAprovacao(arteId)}>Solicitar aprovação</StickerButton>
            )}
          </div>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
