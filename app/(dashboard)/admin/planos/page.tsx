'use client';

import PageShell from '@/components/layout/PageShell';
import PageHeader from '@/components/layout/PageHeader';
import EmptyState from '@/components/molecules/EmptyState';
import StickerButton from '@/components/atoms/StickerButton';
import StitchedCard from '@/components/atoms/StitchedCard';
import StitchedInput from '@/components/atoms/StitchedInput';
import { Badge } from '@/components/ui/badge';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { pagamentosApi, type Plano, type PlanoEntrada } from '@/lib/pagamentos';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Loader2, Pencil, Plus } from 'lucide-react';

/**
 * Cadastro de planos.
 *
 * Sem esta tela, habilitar assinaturas dependia de alguém rodar um `curl`:
 * `POST /planos` é ADMIN e nenhuma tela chamava. O resultado é que a tabela
 * `planos` está vazia, `GET /planos` devolve `[]`, a tela de Planos mostra o
 * estado vazio, e `POST /assinaturas` não tem `planoId` que receber — o
 * produto tem o mecanismo de assinatura inteiro e nada para assinar.
 *
 * O campo que exige mais cuidado é a taxa. No banco ela é fração (0.10 = 10%)
 * e vai crua para `faturaService`, que calcula quanto o designer recebe de
 * cada fatura. Ninguém digita "0,10" pensando em taxa — digita "10". Então o
 * formulário fala em por cento, converte na hora de enviar, e mostra o efeito
 * em dinheiro antes de salvar.
 */

const TAXA_PADRAO_PCT = 10;

type Rascunho = {
  nome: string;
  tipo: 'DESIGNER' | 'CLIENTE';
  precoMensalReais: string;
  taxaPercentual: string;
  limitesProjetos: string;
  limitesArtes: string;
  limitesStorageMb: string;
  descricao: string;
  ativo: boolean;
};

const VAZIO: Rascunho = {
  nome: '',
  tipo: 'DESIGNER',
  precoMensalReais: '',
  taxaPercentual: String(TAXA_PADRAO_PCT),
  limitesProjetos: '',
  limitesArtes: '',
  limitesStorageMb: '',
  descricao: '',
  ativo: true,
};

function reaisParaCentavos(v: string): number {
  const n = Number(v.replace(/\./g, '').replace(',', '.').trim());
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

function centavosParaReais(c: number): string {
  return (c / 100).toFixed(2).replace('.', ',');
}

function inteiroOuNulo(v: string): number | null {
  const t = v.trim();
  if (!t) return null;
  const n = Number.parseInt(t, 10);
  return Number.isFinite(n) ? n : null;
}

function formatBRL(centavos: number) {
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export default function AdminPlanosPage() {
  const [planos, setPlanos] = useState<Plano[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [aberto, setAberto] = useState(false);
  const [editando, setEditando] = useState<Plano | null>(null);
  const [rascunho, setRascunho] = useState<Rascunho>(VAZIO);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const res = await pagamentosApi.getPlanosAdmin();
      setPlanos(res.data ?? []);
      setErro(null);
    } catch (e: unknown) {
      setErro((e as { message?: string })?.message ?? 'Não foi possível carregar os planos.');
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  function abrirNovo() {
    setEditando(null);
    setRascunho(VAZIO);
    setAberto(true);
  }

  function abrirEdicao(p: Plano) {
    setEditando(p);
    setRascunho({
      nome: p.nome,
      tipo: p.tipo,
      precoMensalReais: centavosParaReais(p.precoMensal),
      // A fração vira por cento para a pessoa ler o que escreveu.
      taxaPercentual: String(Math.round(p.taxaPlataforma * 1000) / 10),
      limitesProjetos: p.limitesProjetos != null ? String(p.limitesProjetos) : '',
      limitesArtes: p.limitesArtes != null ? String(p.limitesArtes) : '',
      limitesStorageMb: p.limitesStorageMb != null ? String(p.limitesStorageMb) : '',
      descricao: p.descricao ?? '',
      ativo: p.ativo,
    });
    setAberto(true);
  }

  const precoCentavos = reaisParaCentavos(rascunho.precoMensalReais);
  /*
   * O plano que está sendo editado é o piso do produto?
   *
   * O piso é o gratuito de designer ativo — é dele que saem a taxa e o teto de
   * quem não assina nada. Editar o piso tem consequência que editar um plano
   * pago não tem, e a tela precisa dizer isso enquanto a pessoa edita.
   */
  const ehOPiso =
    editando !== null &&
    editando.tipo === 'DESIGNER' &&
    editando.precoMensal === 0 &&
    editando.ativo;
  const taxaPct = Number(rascunho.taxaPercentual.replace(',', '.'));
  const taxaValida = Number.isFinite(taxaPct) && taxaPct >= 0 && taxaPct <= 100;
  const podeSalvar = rascunho.nome.trim().length >= 2 && taxaValida && !salvando;

  async function salvar() {
    const dados: PlanoEntrada = {
      nome: rascunho.nome.trim(),
      tipo: rascunho.tipo,
      precoMensal: precoCentavos,
      // Por cento vira fração aqui, e em nenhum outro lugar: é a única
      // conversão, e ela existe porque o banco guarda 0.10 e a pessoa pensa 10.
      taxaPlataforma: Math.round(taxaPct * 100) / 10000,
      limitesProjetos: inteiroOuNulo(rascunho.limitesProjetos),
      limitesArtes: inteiroOuNulo(rascunho.limitesArtes),
      limitesStorageMb: inteiroOuNulo(rascunho.limitesStorageMb),
      descricao: rascunho.descricao.trim() || null,
      ativo: rascunho.ativo,
    };

    setSalvando(true);
    try {
      if (editando) {
        await pagamentosApi.atualizarPlano(editando.id, dados);
        toast.success('Plano atualizado.');
      } else {
        await pagamentosApi.criarPlano(dados);
        toast.success('Plano criado. Já aparece para quem vai assinar.');
      }
      setAberto(false);
      await carregar();
    } catch (e: unknown) {
      // O servidor valida a taxa e o preço; repetir a mensagem dele é o que
      // diz qual campo recusar.
      toast.error((e as { message?: string })?.message ?? 'Não foi possível salvar o plano.');
    } finally {
      setSalvando(false);
    }
  }

  if (carregando) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Loader2 className="size-7 animate-spin text-muted-foreground" />
        <span className="sr-only">Carregando planos…</span>
      </div>
    );
  }

  if (erro) {
    return (
      <PageShell>
        <EmptyState
          title="Não deu pra carregar os planos"
          description={erro}
          actionLabel="Tentar de novo"
          onAction={() => { setCarregando(true); void carregar(); }}
        />
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHeader
        title="Planos"
        description={
          planos.length === 0
            ? 'Sem plano cadastrado, ninguém consegue assinar.'
            : 'A taxa de cada plano decide quanto o designer recebe por fatura.'
        }
        actions={
          <StickerButton tone="pink" onClick={abrirNovo} className="shrink-0">
            <Plus className="h-4 w-4" /> Novo plano
          </StickerButton>
        }
      />

      {planos.length === 0 ? (
        <EmptyState
          title="Nenhum plano cadastrado"
          description="Crie o primeiro plano e defina o preço, os limites e a taxa da plataforma."
          actionLabel="Criar o primeiro plano"
          onAction={abrirNovo}
        />
      ) : (
        <section className="space-y-3">
          <h2 className="flex items-baseline justify-between gap-2 font-mono text-[11px] uppercase tracking-[0.09em] text-muted-foreground">
            <span>Cadastrados</span>
            <span className="tabular-nums">{planos.length}</span>
          </h2>

          <ul className="grid gap-4 pt-2 sm:grid-cols-2">
            {planos.map((p) => (
              <li key={p.id}>
                <StitchedCard
                  washi={p.ativo && p.precoMensal > 0}
                  className={`h-full px-6 py-5 ${p.ativo ? '' : 'opacity-60'}`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="min-w-0 truncate font-display text-lg font-semibold">{p.nome}</h3>
                    <Badge variant={p.tipo === 'DESIGNER' ? 'lilac' : 'sky'}>
                      {p.tipo === 'DESIGNER' ? 'para designers' : 'para clientes'}
                    </Badge>
                    {!p.ativo && <Badge variant="neutral">inativo</Badge>}
                  </div>

                  <p className="font-display text-3xl font-semibold tabular-nums">
                    {p.precoMensal === 0 ? (
                      'gratuito'
                    ) : (
                      <>
                        {formatBRL(p.precoMensal)}
                        <span className="text-base font-medium text-muted-foreground">/mês</span>
                      </>
                    )}
                  </p>

                  {p.descricao && (
                    <p className="line-clamp-2 text-sm text-muted-foreground">{p.descricao}</p>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="butter">taxa {p.taxaPlataformaFormatada}</Badge>
                    <Badge variant="mint">
                      {p.limitesProjetos != null ? `${p.limitesProjetos} projetos` : 'projetos sem limite'}
                    </Badge>
                    <Badge variant="pink">
                      {p.limitesArtes != null ? `${p.limitesArtes} artes` : 'artes sem limite'}
                    </Badge>
                    <Badge variant="sky">
                      {p.limitesStorageMb != null
                        ? `${p.limitesStorageMb} MB`
                        : 'armazenamento sem limite'}
                    </Badge>
                  </div>

                  <div className="mt-auto pt-1">
                    <StickerButton
                      tone="ghost"
                      size="sm"
                      onClick={() => abrirEdicao(p)}
                      aria-label={`Editar ${p.nome}`}
                    >
                      <Pencil className="size-4" /> Editar
                    </StickerButton>
                  </div>
                </StitchedCard>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="stitched flex max-h-[90dvh] flex-col overflow-hidden rounded-[var(--radius)] sm:max-w-lg">
          <DialogHeader className="shrink-0">
            <DialogTitle className="font-display text-xl">{editando ? 'Editar plano' : 'Novo plano'}</DialogTitle>
            <DialogDescription>Preço, taxa sobre projeto pago e limites que o servidor aplica.</DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-1">
            <div className="space-y-2">
              <Label htmlFor="nome">Nome</Label>
              <StitchedInput
                id="nome"
                value={rascunho.nome}
                onChange={(e) => setRascunho({ ...rascunho, nome: e.target.value })}
                placeholder="Essencial, Pro, Estúdio…"
              />
            </div>

            <div className="space-y-2">
              <Label>Para quem</Label>
              <div className="flex gap-2">
                {(['DESIGNER', 'CLIENTE'] as const).map((t) => (
                  <StickerButton
                    key={t}
                    type="button"
                    size="sm"
                    tone={rascunho.tipo === t ? 'lilac' : 'ghost'}
                    className="rounded-full"
                    aria-pressed={rascunho.tipo === t}
                    onClick={() => setRascunho({ ...rascunho, tipo: t })}
                  >
                    {t === 'DESIGNER' ? 'Designers' : 'Clientes'}
                  </StickerButton>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="preco">Mensalidade (R$)</Label>
                <StitchedInput
                  id="preco"
                  inputMode="decimal"
                  value={rascunho.precoMensalReais}
                  onChange={(e) => setRascunho({ ...rascunho, precoMensalReais: e.target.value })}
                  placeholder="0,00"
                />
                <p className="text-xs text-muted-foreground">
                  {precoCentavos === 0
                    ? 'Gratuito: a assinatura ativa na hora, sem passar pelo Mercado Pago.'
                    : 'Cobrado por recorrência no Mercado Pago.'}
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="taxa">Taxa da plataforma (%)</Label>
                <StitchedInput
                  id="taxa"
                  inputMode="decimal"
                  value={rascunho.taxaPercentual}
                  onChange={(e) => setRascunho({ ...rascunho, taxaPercentual: e.target.value })}
                  aria-invalid={!taxaValida || undefined}
                />
                {!taxaValida && (
                  <p className="text-xs text-destructive">Use um número entre 0 e 100.</p>
                )}
              </div>
            </div>

            {/*
              A taxa é o número que mais importa e o mais fácil de errar: ela
              sai daqui direto para o cálculo do que o designer recebe. Mostrar
              o efeito em dinheiro antes de salvar é mais honesto do que
              confiar que quem digitou entendeu a unidade.
            */}
            {taxaValida && (
              <p className="rounded-2xl border-2 border-butter bg-butter-soft/60 p-4 text-xs text-muted-foreground">
                Numa fatura de <b className="text-foreground">R$ 1.000,00</b>, a plataforma retém{' '}
                <b className="text-foreground">{formatBRL(Math.round(100000 * (taxaPct / 100)))}</b>{' '}
                e o designer recebe{' '}
                <b className="text-foreground">
                  {formatBRL(100000 - Math.round(100000 * (taxaPct / 100)))}
                </b>
                .
              </p>
            )}

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="lim-proj">Projetos</Label>
                <StitchedInput
                  id="lim-proj"
                  inputMode="numeric"
                  value={rascunho.limitesProjetos}
                  onChange={(e) => setRascunho({ ...rascunho, limitesProjetos: e.target.value })}
                  placeholder="sem limite"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="lim-artes">Artes</Label>
                <StitchedInput
                  id="lim-artes"
                  inputMode="numeric"
                  value={rascunho.limitesArtes}
                  onChange={(e) => setRascunho({ ...rascunho, limitesArtes: e.target.value })}
                  placeholder="sem limite"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="lim-storage">Armazenamento (MB)</Label>
                <StitchedInput
                  id="lim-storage"
                  inputMode="numeric"
                  value={rascunho.limitesStorageMb}
                  onChange={(e) => setRascunho({ ...rascunho, limitesStorageMb: e.target.value })}
                  placeholder="sem limite"
                />
              </div>
            </div>
            {/*
              * O texto dizia "nada no produto lê estes números por enquanto".
              * Era verdade e deixou de ser: o teto de projetos e artes agora
              * sai daqui para todo designer que assina este plano — e, no caso
              * do Gratuito, para todo designer que não assina nada. Dizer a um
              * administrador que a edição dele é inerte é o convite para
              * editar sem olhar.
              */}
            <p className="text-xs text-muted-foreground">
              Estes números são o teto de verdade: o produto recusa criar projeto ou arte acima
              deles. Campo em branco significa <strong>sem limite</strong>.
              {ehOPiso && ' Como este é o plano gratuito, eles valem também para quem não assina nada.'}
            </p>

            <div className="space-y-2">
              <Label htmlFor="descricao">Descrição</Label>
              <Textarea
                className="rounded-2xl border-lilac bg-paper focus-visible:border-lilac-deep"
                id="descricao"
                rows={2}
                value={rascunho.descricao}
                onChange={(e) => setRascunho({ ...rascunho, descricao: e.target.value })}
                placeholder="Descreva para quem este plano é indicado."
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl border-2 border-lilac bg-lilac-soft/40 p-4">
              <div>
                <p className="text-sm font-medium">Disponível para assinar</p>
                <p className="text-xs text-muted-foreground">
                  Desligado, o plano some da tela de Planos. Quem já assinou continua como está.
                  {/* O servidor recusa com 409, mas quem está prestes a clicar
                      merece saber antes, e não depois do erro. */}
                  {ehOPiso &&
                    ' Este é o plano gratuito, o piso de quem não assina nada — o servidor não deixa desligá-lo sem que exista outro gratuito ativo.'}
                </p>
              </div>
              <Switch
                checked={rascunho.ativo}
                onCheckedChange={(v) => setRascunho({ ...rascunho, ativo: v })}
              />
            </div>
          </div>

          <div className="flex shrink-0 justify-end gap-2 border-t border-dashed border-lilac pt-4">
            <StickerButton tone="ghost" onClick={() => setAberto(false)} disabled={salvando}>
              Cancelar
            </StickerButton>
            <StickerButton tone="pink" onClick={salvar} disabled={!podeSalvar}>
              {salvando && <Loader2 className="h-4 w-4 animate-spin" />}
              {editando ? 'Salvar' : 'Criar plano'}
            </StickerButton>
          </div>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
