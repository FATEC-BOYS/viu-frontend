import Link from "next/link";
import { CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import StitchedCard from "@/components/atoms/StitchedCard";
import StickerButton from "@/components/atoms/StickerButton";
import WashiTape from "@/components/atoms/WashiTape";
import { Calendar as CalendarIcon, DollarSign, Users2 } from "lucide-react";
import type { Projeto } from "@/lib/projects";
import PeopleStack from "./PeopleStack";
import StatusBadge from "./StatusBadge";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import AdminOnly from '@/components/layout/AdminOnly';

/*
 * Sem `as any`.
 *
 * Era `(p as any)?.metricas?.totalArtes`, e o cast desligou a única checagem
 * que teria denunciado o problema: o backend nunca mandou `metricas`. A barra
 * ficava zerada em todo projeto, para sempre, e nada reclamava — nem o
 * compilador, nem a tela, que desenha uma barra vazia com a mesma cara de
 * "0% feito".
 */
function useProjetoProgress(p: Projeto) {
  const totalArtes = p.metricas?.totalArtes ?? 0;
  const aprovadas = p.metricas?.aprovadas ?? 0;
  if (!totalArtes) return null;
  const v = Math.round((aprovadas / totalArtes) * 100);
  return { value: v, texto: `${aprovadas} de ${totalArtes} aprovadas` };
}

export default function ProjectCard({
  p,
  onEdit,
  onDelete,
  formatBRLFromCents,
}: {
  p: Projeto;
  /**
   * Editar e excluir — de quem pode.
   *
   * Opcionais porque a lista é vista por duas pessoas com direitos
   * diferentes. Para o cliente os dois respondem 403 desde que escrever no
   * projeto virou do designer, e "Excluir" aparecia em vermelho no cartão do
   * trabalho que não é dele.
   */
  onEdit?: () => void;
  onDelete?: () => void;
  formatBRLFromCents: (cents: number) => string;
}) {
  const prog = useProjetoProgress(p);

  return (
    <StitchedCard className="group card-interativo h-full gap-4 pt-7">
      {/* Washi pequenininha colando o cartão, alternando o lado pelo id para
          a grade não virar fileira de fitas idênticas. */}
      <WashiTape
        className={
          p.id.charCodeAt(p.id.length - 1) % 2 === 0
            ? "left-auto right-8 h-5 w-16 translate-x-0 rotate-3"
            : "left-8 h-5 w-16 translate-x-0 -rotate-3"
        }
      />
      <CardHeader className="pb-0">
        {/* O status em cima, e não ao lado: disputando a linha, ele espremia o
            nome em uma palavra por linha ou ficava por cima dele. */}
        <div className="flex min-w-0 flex-col items-start gap-2">
          <StatusBadge status={p.status} />
          <div className="w-full min-w-0 space-y-1.5">
            <CardTitle className="line-clamp-2 break-words font-display text-lg font-semibold leading-snug tracking-wide" title={p.nome}>
              <Link href={`/projetos/${p.id}`} className="hover:underline focus:outline-none focus:underline">
                {p.nome}
              </Link>
            </CardTitle>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <PeopleStack
                designer={p.designer ? { nome: p.designer.nome } : undefined}
                cliente={p.cliente ? { nome: p.cliente.nome } : undefined}
              />
              {p.designer?.nome && p.cliente?.nome && <span className="text-xs">•</span>}
              {/* `min-w-0` para o `line-clamp` ter onde encolher: sem ele o
                  nome do cliente sumia atrás do "&", e ficava "Ana Silva &…"
                  em todo cartão — o cliente é metade do que identifica um
                  projeto numa lista. */}
              <span className="min-w-0 line-clamp-1">
                {p.designer?.nome}{p.designer?.nome && p.cliente?.nome ? " & " : ""}{p.cliente?.nome}
              </span>
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3">
        {/*
          Sem artes não há barra.

          Desenhar a régua vazia com um "—" ao lado ocupava a mesma altura de
          um progresso real para dizer que não há nada a mostrar — e as três
          barras vazias lado a lado davam à grade a aparência de um projeto
          travado. Uma linha diz melhor.

          E o rótulo diz a contagem, não a porcentagem: "1 de 2 aprovadas" é
          o que a pessoa quer saber; "50%" ela teria que reconstituir.
        */}
        {prog ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
              <span>{prog.texto}</span>
              <span>{prog.value}%</span>
            </div>
            <Progress value={prog.value} />
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Nenhuma arte neste projeto ainda.</p>
        )}

        {/* Infos como adesivinhos pastel, um tom por significado. */}
        <div className="flex flex-wrap gap-2 text-xs">
          <Badge variant={p.prazo ? "sky" : "neutral"} className="gap-1">
            <CalendarIcon className="h-3 w-3" />
            {p.prazo ? format(parseISO(p.prazo), "P", { locale: ptBR }) : "Sem prazo"}
          </Badge>
          <AdminOnly>
            <Badge variant="butter" className="gap-1">
              <DollarSign className="h-3 w-3" />
              {formatBRLFromCents(p.orcamento ?? 0)}
            </Badge>
          </AdminOnly>
          {p.equipe && (
            <Badge variant="lilac" className="gap-1">
              <Users2 className="h-3 w-3" />
              {p.equipe.nome}
            </Badge>
          )}
        </div>

        {/*
          As três ações viviam atrás de `opacity-0 group-hover:opacity-100`.
          Celular e tablet não têm hover: no telefone sobrava uma faixa vazia
          no rodapé do cartão, com três botões invisíveis e ainda clicáveis, e
          "Abrir" — a ação principal — entre eles. Dava para chegar ao projeto
          só acertando o nome no título.

          "Abrir" sai do grupo e fica sempre visível, porque esconder a ação
          principal de um cartão nunca foi a intenção. Editar e Excluir usam
          `acoes-hover`, que só se esconde onde existe cursor. E Excluir deixa
          de ser um bloco vermelho: visível o tempo todo em cada cartão de uma
          grade, ele virava a coisa mais chamativa da tela.
        */}
        <div className="mt-auto flex flex-wrap items-center justify-end gap-2 border-t border-dashed border-stitch pt-3">
          {(onDelete || onEdit) && (
            <div className="flex gap-1 acoes-hover">
              {onDelete && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="rounded-full text-destructive hover:text-destructive"
                  onClick={onDelete}
                >
                  Excluir
                </Button>
              )}
              {onEdit && (
                <Button variant="ghost" size="sm" className="rounded-full" onClick={onEdit}>
                  Editar
                </Button>
              )}
            </div>
          )}
          <StickerButton tone="lilac" size="sm" asChild>
            <Link href={`/projetos/${p.id}`}>Abrir</Link>
          </StickerButton>
        </div>
      </CardContent>
    </StitchedCard>
  );
}
