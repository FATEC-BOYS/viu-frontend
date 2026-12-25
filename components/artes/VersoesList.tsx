"use client";

import { useCallback, useEffect, useState } from "react";
import { listVersoes, type VersaoGroup } from "@/lib/artes";
import ErroDeConsulta from "@/components/layout/ErroDeConsulta";
import Mascot from "@/components/atoms/Mascot";
import { getArteDownloadUrl } from "@/lib/storage";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Download, File, Files, Image as ImageIcon, Loader2, MessageSquareHeart } from "lucide-react";

export default function VersoesList({ arteId }: { arteId: string }) {
  const [versoes, setVersoes] = useState<VersaoGroup[]>([]);
  const [loading, setLoading] = useState(false);

  const [erro, setErro] = useState(false);
  const carregar = useCallback(() => {
    if (!arteId) return;
    setLoading(true);
    listVersoes(arteId).then(v => { setVersoes(v); setErro(false); })
      .catch(() => setErro(true)).finally(() => setLoading(false));
  }, [arteId]);
  useEffect(carregar, [carregar]);

  async function handleDownload(path: string) {
    const url = await getArteDownloadUrl(path);
    if (url) window.open(url, "_blank");
  }

  const fmtDate = (d?: string | null) =>
    d ? new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground" role="status">
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
        Carregando versões…
      </div>
    );
  }

  if (erro) return <ErroDeConsulta mensagem="Não foi possível carregar as versões." tentar={carregar} />;

  if (!versoes.length) {
    return (
      <div className="paper-grid stitched relative grid place-items-center rounded-[var(--radius)] border border-border bg-lilac-soft/40 px-6 py-8 text-center">
        <Mascot pose="dormindo" size={110} decorative />
        <h3 className="mt-1 font-display text-lg font-semibold">Nenhuma versão no histórico</h3>
        <p className="mt-1 max-w-sm text-sm font-semibold text-muted-foreground">
          Envie uma nova versão para registrar a próxima entrega.
        </p>
      </div>
    );
  }

  return (
    <ScrollArea className="max-h-[60vh] pr-2">
      <div className="space-y-3">
        {versoes.map((v, i) => (
          <Card key={v.versao} className="stitched relative overflow-visible shadow-card">
            {/* Washi só na versão atual: é a que está valendo. */}
            {i === 0 && (
              <span
                aria-hidden
                className="washi pointer-events-none absolute -top-3 left-8 z-10 h-6 w-20 -rotate-3 rounded-[3px]"
              />
            )}
            <CardHeader className="px-5 pb-2 pt-5">
              <CardTitle className="flex flex-wrap items-center gap-2 font-display text-base font-semibold">
                <Files className="h-4 w-4" aria-hidden />
                Versão <span className="font-mono">v{v.versao}</span>
                {i === 0 && <Badge variant="pink">Atual ♡</Badge>}
                <Badge variant="neutral" className="ml-auto">{fmtDate(v.criado_em)}</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 px-5 pb-5">
              {v.descricao && <p className="text-sm leading-relaxed">{v.descricao}</p>}

              {/*
                O que esta versão atendeu, citando quem pediu. Sem isto o
                histórico diz "v3" e ninguém sabe qual comentário a v3
                respondeu — a designer tinha que caçar na aba de feedbacks.
              */}
              {v.feedbacksAtendidos && v.feedbacksAtendidos.length > 0 && (
                <div className="rounded-2xl border border-border bg-mint-soft/50 px-4 py-3">
                  <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-muted-foreground">
                    <MessageSquareHeart className="h-3.5 w-3.5" aria-hidden />
                    Atendeu:
                  </p>
                  <ul className="mt-2 space-y-2">
                    {v.feedbacksAtendidos.map((f) => (
                      <li key={f.id} className="text-sm leading-relaxed">
                        <span className="font-semibold">“{f.conteudo}”</span>
                        <span className="text-xs font-semibold text-muted-foreground">
                          {f.autorNome ? ` — ${f.autorNome}` : ""}
                          {f.versaoNumero != null ? `, na v${f.versaoNumero}` : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {v.arquivos.map((a) => {
                const isImg = (a.mime || "").startsWith("image/");
                return (
                  <div
                    key={a.id}
                    className="flex min-w-0 items-center justify-between gap-2 rounded-2xl border border-border bg-lilac-soft/30 p-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      {isImg ? (
                        <ImageIcon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                      ) : (
                        <File className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                      )}
                      <div className="min-w-0 text-sm">
                        <div className="truncate font-semibold">{a.arquivo.split("/").pop()}</div>
                        <div className="truncate text-xs font-semibold text-muted-foreground">
                          {a.kind} • {a.mime || "—"} •{" "}
                          {typeof a.tamanho === "number"
                            ? `${(a.tamanho / 1024 / 1024).toFixed(2)} MB`
                            : "—"}
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant="neutral">{a.kind}</Badge>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDownload(a.arquivo)}
                        title="Baixar"
                        aria-label={`Baixar ${a.arquivo.split("/").pop() ?? "arquivo"}`}
                      >
                        <Download className="h-4 w-4" aria-hidden />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        ))}
      </div>
    </ScrollArea>
  );
}
