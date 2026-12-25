'use client';
import { podeVerFinanceiro } from '@/lib/financeiro';

import PageShell from "@/components/layout/PageShell";
import PageHeader from "@/components/layout/PageHeader";
import StickerButton from "@/components/atoms/StickerButton";
import StitchedCard from "@/components/atoms/StitchedCard";
import EmptyState from "@/components/molecules/EmptyState";
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { getAll } from '@/lib/api';
import { pagamentosApi } from '@/lib/pagamentos';
import { Calendar } from '@/components/ui/calendar';
import { Loader2 } from 'lucide-react';

/**
 * Uma agenda de entregas — o que vence, e quando.
 *
 * Esta tela era sete cartões de peso igual, e quatro deles respondiam o que
 * outra tela já responde: "Feedbacks abertos" duplicava a fila do Dashboard e
 * a tela de Feedbacks, "Aprovações pendentes" duplicava a aba do projeto, e
 * "Resumo" repetia em quatro caixinhas os números dos cartões logo acima dele.
 *
 * Pior: os três cartões principais eram de TAREFA — "Tarefas cuja data é
 * hoje", "Priorize estas tarefas" — num produto onde não existe criador de
 * tarefa e a tela de Tarefas está escondida. Uma tela inteira organizada em
 * volta do que o produto quase não tem.
 *
 * Sobrou o que só aqui existe: o calendário e as datas. Aprovação e feedback
 * não entram porque não têm data nenhuma no schema — marcá-los numa agenda
 * exigiria inventar um "quando" que não existe.
 */

import {
  PINO,
  ROTULO,
  agrupar,
  diaDo,
  meiaNoite,
  quandoPorExtenso,
  recadoDaAgenda,
  type Compromisso,
} from '@/lib/prazos';

export default function PrazosPage() {
  const { user } = useAuth();
  const usuarioId = (user as { id?: string } | null)?.id;
  const ehDesigner = (user as { tipo?: string } | null)?.tipo === 'DESIGNER';

  const [itens, setItens] = useState<Compromisso[]>([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [diaEscolhido, setDiaEscolhido] = useState<Date | undefined>(undefined);

  useEffect(() => {
    if (!usuarioId) return;
    let vivo = true;

    (async () => {
      setLoading(true);
      setErro(null);
      try {
        const [projetos, tarefasPendentes, tarefasAndamento, faturas] = await Promise.all([
          getAll<any>('/projetos'),
          getAll<any>('/tarefas?status=PENDENTE'),
          getAll<any>('/tarefas?status=EM_ANDAMENTO'),
          podeVerFinanceiro(user) ? pagamentosApi
            .getFaturas(ehDesigner ? 'designer' : 'cliente')
            .then((r) => r.data ?? [])
            .catch(() => []) : Promise.resolve([]),
        ]);
        if (!vivo) return;

        const lista: Compromisso[] = [
          ...projetos
            .filter((p: any) => p.prazo)
            .map((p: any) => ({
              id: `projeto-${p.id}`,
              tipo: 'projeto' as const,
              titulo: p.nome,
              apoio: p.cliente?.nome ?? 'Sem cliente',
              quando: p.prazo,
              href: `/projetos/${p.id}`,
            })),
          ...[...tarefasPendentes, ...tarefasAndamento]
            .filter((t: any) => t.prazo)
            .map((t: any) => ({
              id: `tarefa-${t.id}`,
              tipo: 'tarefa' as const,
              titulo: t.titulo,
              apoio: t.projeto?.nome ?? 'Sem projeto',
              quando: t.prazo,
              // A tarefa mora dentro do projeto — /tarefas hoje só redireciona.
              href: t.projeto?.id ? `/projetos/${t.projeto.id}?tab=tasks` : '/projetos',
            })),
          ...faturas
            .filter((f: any) => f.status === 'PENDENTE' && f.dataVencimento)
            .map((f: any) => ({
              id: `fatura-${f.id}`,
              tipo: 'fatura' as const,
              titulo: f.projeto?.nome ? `Fatura · ${f.projeto.nome}` : 'Fatura',
              apoio: f.valorFormatado ?? '',
              quando: f.dataVencimento,
              href: `/faturas/${f.id}`,
            })),
        ];

        setItens(lista);
      } catch (e: any) {
        if (vivo) setErro(e?.message ?? 'Não foi possível carregar os prazos.');
      } finally {
        if (vivo) setLoading(false);
      }
    })();

    return () => {
      vivo = false;
    };
  }, [usuarioId, ehDesigner, user?.financeiroApenasAdmin]);

  /** Os dias que têm alguma coisa — é o que o calendário marca. */
  const diasComItem = useMemo(() => itens.map(diaDo), [itens]);

  const visiveis = useMemo(
    () =>
      diaEscolhido
        // O dia escolhido vem do calendário, já em meia-noite local; o do item
        // vem de `diaDo`, que lê a data como dia. Comparar os dois pelo
        // instante só funciona porque ambos estão no mesmo referencial.
        ? itens.filter((i) => diaDo(i).getTime() === meiaNoite(diaEscolhido).getTime())
        : itens,
    [itens, diaEscolhido],
  );

  const faixas = useMemo(() => agrupar(visiveis), [visiveis]);

  if (loading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
        <span className="sr-only">Carregando prazos…</span>
      </div>
    );
  }

  if (erro) {
    return (
      <div className="flex h-[50vh] flex-col items-center justify-center gap-3 text-center">
        <p className="text-sm text-muted-foreground">{erro}</p>
        <StickerButton tone="lilac" onClick={() => location.reload()}>Recarregar</StickerButton>
      </div>
    );
  }

  return (
    <PageShell>
      <PageHeader title="Prazos" description={recadoDaAgenda(itens)} />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* A agenda */}
        <div className="flex flex-col gap-6">
          {faixas.length === 0 ? (
            <EmptyState
              title={diaEscolhido ? 'Nada neste dia' : 'Nenhuma data marcada'}
              description={
                diaEscolhido
                  ? 'Escolha outro dia no calendário, ou limpe o filtro.'
                  : 'Prazos de projetos e tarefas com data aparecem aqui.'
              }
              actionLabel={diaEscolhido ? 'Limpar filtro' : undefined}
              onAction={diaEscolhido ? () => setDiaEscolhido(undefined) : undefined}
            />
          ) : (
            faixas.map((faixa) => (
              <StitchedCard key={faixa.chave} className="gap-3 px-6 py-5">
                <h2 className="flex items-center justify-between gap-2 font-display text-lg font-semibold">
                  <span className={faixa.chave === 'atrasado' ? 'text-pink-deep' : 'text-ink'}>
                    {faixa.titulo}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${
                      faixa.chave === 'atrasado' ? 'bg-pink-soft text-pink-deep' : 'bg-lilac-soft text-ink-soft'
                    }`}
                  >
                    {faixa.itens.length}
                  </span>
                </h2>

                <ul className="flex flex-col divide-y divide-border/60">
                  {faixa.itens.map((item) => (
                    <li key={item.id}>
                      <Link
                        href={item.href}
                        className="-mx-3 flex items-start gap-3 rounded-2xl px-3 py-3 transition-colors hover:bg-lilac-soft/50"
                      >
                        <span
                          aria-hidden
                          className={`mt-1.5 size-2.5 shrink-0 rounded-full ring-2 ring-sticker-outline ${PINO[item.tipo]}`}
                        />
                        {/*
                          `flex-wrap` com base de 13rem no título: no desktop a
                          data fica à direita, e no celular ela desce para a
                          própria linha em vez de espremer o nome do projeto
                          até virar "Site Institucionа…".
                        */}
                        <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                          <span className="min-w-0 flex-1 basis-52">
                            <span className="block truncate text-sm font-bold text-ink">{item.titulo}</span>
                            <span className="block truncate text-xs font-semibold text-muted-foreground">
                              {ROTULO[item.tipo]}
                              {item.apoio ? ` · ${item.apoio}` : ''}
                            </span>
                          </span>
                          <span
                            className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${
                              faixa.chave === 'atrasado'
                                ? 'bg-pink-soft text-pink-deep'
                                : 'bg-butter-soft text-ink-soft'
                            }`}
                          >
                            {quandoPorExtenso(item.quando)}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </StitchedCard>
            ))
          )}
        </div>

        {/* O calendário: dá a forma do mês e filtra um dia */}
        <StitchedCard className="gap-3 px-6 py-5">
          <h2 className="font-display text-lg font-semibold text-ink">
            Calendário
          </h2>
          <Calendar
            mode="single"
            selected={diaEscolhido}
            onSelect={setDiaEscolhido}
            // Marca os dias que têm compromisso: sem isto o calendário é um
            // seletor às cegas, e quem clica descobre o vazio depois.
            modifiers={{ temItem: diasComItem }}
            modifiersClassNames={{ temItem: 'font-bold underline decoration-pink-deep decoration-2 underline-offset-4' }}
            className="w-full p-0"
          />
          {diaEscolhido && (
            <StickerButton tone="ghost" size="sm" className="w-full" onClick={() => setDiaEscolhido(undefined)}>
              Limpar filtro
            </StickerButton>
          )}
        </StitchedCard>
      </div>
    </PageShell>
  );
}
