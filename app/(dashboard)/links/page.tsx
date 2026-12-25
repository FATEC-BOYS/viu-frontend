'use client';

import PageShell from '@/components/layout/PageShell';
import PageHeader from '@/components/layout/PageHeader';
import EmptyState from '@/components/molecules/EmptyState';
import StitchedCard from '@/components/atoms/StitchedCard';
import StitchedInput from '@/components/atoms/StitchedInput';
import StickerButton from '@/components/atoms/StickerButton';
import { useEffect, useMemo, useState } from 'react';
import NextLink from 'next/link';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import EnviarLinkDialog from '@/components/compartilhar/EnviarLinkDialog';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Copy, ExternalLink, Loader2, MoreHorizontal, Search, Trash2, Ban,
  CalendarPlus, Infinity as InfinityIcon,
} from 'lucide-react';

/**
 * Quem abriu, quem ainda não abriu, e o que já não vale mais.
 *
 * `LinkCompartilhado` tem dez campos. A tela antiga mostrava quatro, inventava
 * dois que não existem em lugar nenhum do schema — "Pode comentar" e "Pode
 * baixar", ambos com o `onChange` vazio — e ignorava os três que decidem se o
 * link serve para alguma coisa:
 *
 *   revogado          um link revogado aparecia como "Permanente ✓", e o
 *                     designer copiava e mandava ao cliente um 404
 *   acessos           a única prova de que o link chegou do outro lado
 *   limiteTentativas  um quarto jeito de o link morrer, invisível na tela
 *
 * Havia também dois interruptores para o mesmo campo. No banco,
 * `somenteLeitura = true` significa que o cliente NÃO pode comentar — é o que
 * `linkService.resolveArteIdFromToken` recusa. A tela oferecia "Somente
 * leitura" (que funcionava) e "Pode comentar" (que não fazia nada), e dava
 * para ligar os dois ao mesmo tempo. Sobrou um: o que o cliente pode fazer.
 *
 * E metade da tela era para um tipo que não existe: `createSharedLink` grava
 * `tipo: 'ARTE'` fixo, mas havia filtro de Projeto, pílula de Projeto,
 * ordenação por tipo e um campo `projeto` que o mapper preenchia com `null`.
 *
 * O agrupamento carrega o que os filtros faziam à mão. Esperando abrir é a
 * faixa que pede ação — é ela que responde "mandei e sumiu?".
 *
 * Sobre a linha não ser clicável: não existe rota de arte individual no app
 * (`/artes` é só a lista). Um link que não leva a lugar nenhum é pior do que
 * nenhum; as ações à direita são o que esta tela tem para oferecer.
 */

import {
  PINO,
  TITULO,
  agrupar,
  avisoDeValidade,
  estadoDoLink,
  recadoDosLinks,
  type Faixa,
  type LinkCompartilhado,
} from '@/lib/links';

/**
 * A faixa vira pílula-adesivo: esperando é manteiga (pedindo atenção sem
 * gritar), aberto é menta (andou), e o que morreu fica num rosado neutro —
 * presente no histórico, sem competir com link vivo.
 */
const PILULA_FAIXA: Record<Faixa, { variant: 'butter' | 'mint' | 'neutral'; className?: string }> = {
  esperando: { variant: 'butter' },
  aberto: { variant: 'mint' },
  morto: { variant: 'neutral', className: 'border-pink/50 bg-pink-soft text-muted-foreground shadow-none' },
};

/* ===================== Linha ===================== */

function LinhaLink({
  link,
  faixa,
  rotulo,
  aoCopiar,
  aoAlternarComentario,
  aoEstender,
  aoTornarPermanente,
  aoRevogar,
  aoExcluir,
}: {
  link: LinkCompartilhado;
  faixa: Faixa;
  rotulo: string;
  aoCopiar: (url: string) => void;
  aoAlternarComentario: (id: string, podeComentar: boolean) => void;
  aoEstender: (id: string, dias: number) => void;
  aoTornarPermanente: (id: string) => void;
  aoRevogar: (id: string) => void;
  aoExcluir: (id: string) => void;
}) {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const url = `${origin}/l/${link.token}`;
  const morto = faixa === 'morto';

  const titulo = link.arte?.nome ?? 'Arte removida';
  const projeto = link.arte?.projeto.nome ?? '';
  const cliente = link.arte?.projeto.cliente.nome ?? '';
  const apoio = [projeto, cliente].filter(Boolean).join(' · ');
  const aviso = avisoDeValidade(link);

  return (
    <li className="border-b border-dashed border-border last:border-b-0">
      <div className={`flex items-stretch gap-3 py-3 ${morto ? 'opacity-70' : ''}`}>
        <span aria-hidden className={`w-1.5 shrink-0 rounded-full ${PINO[faixa]}`} />

        {/*
          Mesmo arranjo da agenda de Prazos: com `flex-wrap` e base de 13rem,
          no desktop o estado fica à direita e no celular ele desce para a
          própria linha, em vez de espremer o nome da arte até o reticências.
        */}
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="min-w-0 flex-1 basis-52">
            <p className="truncate text-sm font-bold">{titulo}</p>
            {apoio && <p className="truncate text-xs font-semibold text-muted-foreground">{apoio}</p>}
            <p className="text-xs text-muted-foreground">{link.somenteLeitura ? 'Apenas visualizar' : 'Revisar e comentar'}</p>
          </div>
          <p className="flex shrink-0 flex-wrap items-center gap-1.5">
            <Badge
              variant={PILULA_FAIXA[faixa].variant}
              className={`h-auto min-h-6 whitespace-normal py-1 text-center leading-tight tabular-nums ${PILULA_FAIXA[faixa].className ?? ''}`}
            >
              {rotulo}
            </Badge>
            {aviso && <span className="text-xs font-bold">· {aviso}</span>}
          </p>
        </div>

        <div className="flex shrink-0 items-start gap-1.5">
          {!morto && (
            <Button
              variant="ghost"
              size="icon"
              className="size-9 rounded-full bg-lilac-soft/70 hover:bg-pink-soft hover:text-foreground"
              onClick={() => aoCopiar(url)}
              aria-label={`Copiar link de ${titulo}`}
            >
              <Copy className="size-4" />
            </Button>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-9 rounded-full bg-lilac-soft/70 hover:bg-pink-soft hover:text-foreground"
                aria-label={`Ações do link de ${titulo}`}
              >
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {!morto && (
                <>
                  <DropdownMenuItem onClick={() => window.open(url, '_blank', 'noopener')}>
                    <ExternalLink className="mr-2 size-4" />
                    Abrir como o cliente vê
                  </DropdownMenuItem>

                  {/*
                    Um interruptor só, e com o nome do que o cliente ganha.
                    `somenteLeitura` é o campo, e ele é o avesso disto.
                  */}
                  <DropdownMenuCheckboxItem
                    checked={!link.somenteLeitura}
                    onCheckedChange={(v) => aoAlternarComentario(link.id, v)}
                  >
                    Revisar e comentar
                  </DropdownMenuCheckboxItem>

                  <DropdownMenuSeparator />
                </>
              )}

              {!link.revogado && (
                <>
                  <DropdownMenuItem onClick={() => aoEstender(link.id, 7)}>
                    <CalendarPlus className="mr-2 size-4" />
                    Adiar 7 dias
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => aoEstender(link.id, 30)}>
                    <CalendarPlus className="mr-2 size-4" />
                    Adiar 30 dias
                  </DropdownMenuItem>
                  {link.expiraEm && (
                    <DropdownMenuItem onClick={() => aoTornarPermanente(link.id)}>
                      <InfinityIcon className="mr-2 size-4" />
                      Tirar a validade
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  {/*
                    Revogar mata o link e mantém o registro — o histórico de
                    acessos continua contando a história. Excluir apaga os dois.
                  */}
                  <DropdownMenuItem onClick={() => aoRevogar(link.id)}>
                    <Ban className="mr-2 size-4" />
                    Revogar
                  </DropdownMenuItem>
                </>
              )}

              <DropdownMenuItem
                onClick={() => aoExcluir(link.id)}
                className="text-destructive focus:text-destructive"
              >
                <Trash2 className="mr-2 size-4" />
                Excluir
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* O envio fica fora do menu porque é o que se faz com um link que
          ninguém abriu ainda — esconder num "…" é enterrar a ação principal. */}
      {faixa === 'esperando' && (
        <div className="pb-3 pl-[18px]">
          <EnviarLinkDialog
            token={link.token}
            reviewUrl={url}
            projectName={projeto || titulo}
            clientName={cliente || null}
            clientPhone={link.arte?.projeto.cliente.telefone ?? null}
          />
        </div>
      )}
    </li>
  );
}

/* ===================== Página ===================== */

export default function LinksPage() {
  const [links, setLinks] = useState<LinkCompartilhado[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState('');

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const res = await api.get<{ data: unknown[] }>('/links');
        if (!vivo) return;
        // Os nomes vêm do Prisma em camelCase; não há segunda convenção a
        // acomodar, e o `?? snake_case` de antes só escondia isso.
        setLinks(((res.data ?? []) as LinkCompartilhado[]).map((r) => ({
          ...r,
          acessos: r.acessos ?? 0,
          revogado: Boolean(r.revogado),
          somenteLeitura: Boolean(r.somenteLeitura),
          limiteTentativas: r.limiteTentativas ?? null,
        })));
      } catch {
        if (vivo) setErro('Não foi possível carregar os links.');
      } finally {
        if (vivo) setCarregando(false);
      }
    })();
    return () => {
      vivo = false;
    };
  }, []);

  const visiveis = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return links;
    return links.filter((l) => {
      const campos = [
        l.arte?.nome,
        l.arte?.projeto.nome,
        l.arte?.projeto.cliente.nome,
        l.token,
      ];
      return campos.some((c) => c?.toLowerCase().includes(q));
    });
  }, [links, busca]);

  const grupos = useMemo(() => agrupar(visiveis), [visiveis]);

  /* ===== Ações ===== */

  const remendar = (id: string, patch: Partial<LinkCompartilhado>) =>
    setLinks((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  async function aoCopiar(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link copiado.');
    } catch {
      toast.error('Não foi possível copiar o link.');
    }
  }

  async function aoAlternarComentario(id: string, podeComentar: boolean) {
    const antes = links.find((l) => l.id === id)?.somenteLeitura ?? true;
    remendar(id, { somenteLeitura: !podeComentar });
    try {
      await api.put(`/links/${id}`, { somenteLeitura: !podeComentar });
    } catch {
      remendar(id, { somenteLeitura: antes });
      toast.error('Não foi possível mudar a permissão.');
    }
  }

  async function aoEstender(id: string, dias: number) {
    const item = links.find((l) => l.id === id);
    if (!item) return;
    // Adiar a partir de hoje quando o link já venceu: somar sobre uma data
    // passada devolveria um prazo que nasce vencido.
    const agora = Date.now();
    const base = item.expiraEm ? Math.max(new Date(item.expiraEm).getTime(), agora) : agora;
    const novo = new Date(base + dias * 86400000).toISOString();
    remendar(id, { expiraEm: novo });
    try {
      await api.put(`/links/${id}`, { expiraEm: novo });
    } catch {
      remendar(id, { expiraEm: item.expiraEm });
      toast.error('Não foi possível adiar a validade.');
    }
  }

  async function aoTornarPermanente(id: string) {
    const antes = links.find((l) => l.id === id)?.expiraEm ?? null;
    remendar(id, { expiraEm: null });
    try {
      await api.put(`/links/${id}`, { expiraEm: null });
    } catch {
      remendar(id, { expiraEm: antes });
      toast.error('Não foi possível tirar a validade.');
    }
  }

  async function aoRevogar(id: string) {
    remendar(id, { revogado: true });
    try {
      await api.put(`/links/${id}/revogar`, {});
      toast.success('Link revogado. Quem tiver o endereço não abre mais.');
    } catch {
      remendar(id, { revogado: false });
      toast.error('Não foi possível revogar o link.');
    }
  }

  async function aoExcluir(id: string) {
    const antes = links;
    setLinks((prev) => prev.filter((l) => l.id !== id));
    try {
      await api.delete(`/links/${id}`);
    } catch {
      setLinks(antes);
      toast.error('Não foi possível excluir o link.');
    }
  }

  /* ===== Render ===== */

  if (carregando) {
    return (
      <PageShell>
        <div className="flex h-[60vh] items-center justify-center">
          <Loader2 className="size-7 animate-spin text-lilac-deep" />
          <span className="sr-only">Carregando links…</span>
        </div>
      </PageShell>
    );
  }

  if (erro) {
    return (
      <PageShell>
        <StitchedCard className="mx-auto mt-[12vh] max-w-md items-center gap-4 bg-pink-soft/50 px-6 py-8 text-center">
          <p className="text-sm font-semibold text-muted-foreground">{erro}</p>
          <StickerButton tone="lilac" onClick={() => location.reload()}>
            Recarregar
          </StickerButton>
        </StitchedCard>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHeader title="Links compartilhados" description={recadoDosLinks(links)} />

      {links.length > 0 && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 z-10 size-4 -translate-y-1/2 text-lilac-deep" />
          <StitchedInput
            placeholder="Buscar por arte, projeto, cliente ou código do link…"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="h-11 rounded-full pl-11 font-semibold shadow-sticker-sm"
          />
        </div>
      )}

      {links.length === 0 ? (
        <EmptyState
          title="Nenhum link ainda"
          description="Compartilhe uma arte para criar seu primeiro link de compartilhamento. Depois, acompanhe os acessos e gerencie os links por aqui."
          actionLabel="Ir para Artes"
          actionHref="/artes"
        />
      ) : grupos.length === 0 ? (
        <EmptyState
          title="Nenhum link encontrado"
          description="Busque pelo nome da arte, do projeto, do cliente ou pelo código do link."
          actionLabel="Limpar busca"
          onAction={() => setBusca('')}
        />
      ) : (
        <div className="flex flex-col gap-5">
          {grupos.map((grupo) => (
            <StitchedCard key={grupo.faixa} className="gap-2 px-6 py-5">
              <h2 className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display text-xl font-semibold leading-tight">{TITULO[grupo.faixa]}</span>
                <Badge
                  variant={PILULA_FAIXA[grupo.faixa].variant}
                  className={`tabular-nums ${PILULA_FAIXA[grupo.faixa].className ?? ''}`}
                  aria-label={`${grupo.itens.length} ${grupo.itens.length === 1 ? 'link' : 'links'}`}
                >
                  {grupo.itens.length}
                </Badge>
              </h2>

              <ul className="flex flex-col">
                {grupo.itens.map((link) => (
                  <LinhaLink
                    key={link.id}
                    link={link}
                    faixa={grupo.faixa}
                    rotulo={estadoDoLink(link).rotulo}
                    aoCopiar={aoCopiar}
                    aoAlternarComentario={aoAlternarComentario}
                    aoEstender={aoEstender}
                    aoTornarPermanente={aoTornarPermanente}
                    aoRevogar={aoRevogar}
                    aoExcluir={aoExcluir}
                  />
                ))}
              </ul>
            </StitchedCard>
          ))}
        </div>
      )}

      {/* O link nasce no passo 3 do wizard de envio da arte — não aqui. O rodapé
          diz onde ele nasce em vez de um botão prometendo uma tela que não há. */}
      {links.length > 0 && (
        <p className="text-xs font-semibold text-muted-foreground">
          Links novos nascem ao enviar uma arte.{' '}
          <NextLink
            href="/artes"
            className="font-bold text-lilac-deep underline decoration-pink-deep decoration-2 underline-offset-4 hover:text-foreground"
          >
            Ir para Artes
          </NextLink>
        </p>
      )}
    </PageShell>
  );
}
