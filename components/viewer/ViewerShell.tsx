"use client";
// components/viewer/ViewerShell.tsx
import AdminOnly from '@/components/layout/AdminOnly';

import { useEffect, useMemo, useState } from "react";
import ErroDeConsulta from '@/components/layout/ErroDeConsulta';
import Link from "next/link";
import { getProjeto } from "@/lib/projects";
import { useAuth } from "@/contexts/AuthContext";
import FeedbackViewer from "@/components/viewer/FeedbackViewer";
import ApprovalsPanel from "@/components/viewer/ApprovalsPanel";
import BarraDecisao from "@/components/viewer/BarraDecisao";
import EntradaPorCodigo from "@/components/viewer/EntradaPorCodigo";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useMinhaDecisao } from "@/components/viewer/hooks/useMinhaDecisao";
import { rotuloArte } from "@/lib/rotulos";
import { SeloLicencaCompacto, type Licenca } from "@/components/licenca/SeloLicenca";
import Logo from "@/components/atoms/Logo";
import Mascot from "@/components/atoms/Mascot";
import TemaMascoteToggle from "@/components/viewer/TemaMascoteToggle";

/**
 * A mesa onde o cliente olha a arte.
 *
 * Isto era uma página: faixa laranja de 80px que não dizia nada, dois cartões
 * arredondados lado a lado, e a arte — o assunto — espremida num `max-h-[70vh]`
 * dentro de uma caixa dentro de um `max-w-7xl`. No celular sobrava uma imagem
 * do tamanho de uma linha e três telas de formulário embaixo.
 *
 * Pior: a lista de feedback aparecia duas vezes. `FeedbackViewer` já trazia o
 * campo de texto, o "Gravar áudio" e a lista abaixo da imagem, e a coluna da
 * direita montava `FeedbackPanel`, que é outra lista da mesma coisa — alimentada
 * com `versoes` sintética de um item só e `aprovacoesByVersao` vazio. Sobrou uma
 * superfície só; o que o painel tinha de próprio (ouvir o comentário) o viewer
 * já fazia.
 *
 * Agora a arte ocupa o que sobra da altura, flutuando sobre cinza neutro, e a
 * moldura encolheu ao que precisa existir: uma faixa fina em cima dizendo o que
 * é e quem está falando, e a trilha de comentários ao lado.
 */

type Arte = {
  id: string;
  nome: string;
  arquivo: string;
  largura_px?: number | null;
  altura_px?: number | null;
  versao: number;
  status: string | null;
  tipo: string | null;
  projeto_id: string | null;
};

type Props = {
  historica?: boolean;
  /** Chegou pelo link compartilhado: é o cliente, recebe a saudação. */
  viaLink?: boolean;
  arte: Arte;
  initialFeedbacks: any[];
  onFeedbacksChange?: (feedbacks: any[]) => void;
  versoes: { id: string | null; numero: number; criado_em: string; status: string | null }[];
  aprovacoesByVersao: Record<string, any[]>;
  readOnly: boolean;
  token: string;
  /**
   * Estado da licença de uso, da cláusula 7.1 do anexo. `null` quando o projeto
   * não tem fatura: sem cobrança não há o que afirmar sobre licença.
   */
  licenca?: Licenca | null;
};

export default function ViewerShell({
  arte,
  historica = false,
  viaLink = false,
  initialFeedbacks,
  onFeedbacksChange,
  readOnly,
  token,
  licenca,
}: Props) {
  /**
   * Sessão decide o que a interface pode prometer.
   *
   * Ler pelo link é público, mas comentar exige conta (Feedback.autorId é
   * obrigatório com FK) e aprovar exige ainda ser o cliente do projeto.
   *
   * Quem responde é o `AuthProvider`, e não mais um `sessaoNoServidor` vindo
   * da página. Aquela resposta era o cookie LIDO PELO SERVIDOR NEXT — e o
   * cookie é gravado pelo backend, que em produção mora em outro domínio.
   * Cookie sem atributo `Domain` é host-only: o navegador só o entrega ao
   * host que o criou, então o servidor Next NUNCA o via e a resposta era
   * sempre `false`. Quem estava logada abria o link e recebia a porta de
   * login no lugar dos próprios controles.
   *
   * O provider não tem esse problema: ele mostra o perfil em cache de
   * imediato e confirma com `/auth/me`, que o navegador chama direto no
   * backend — levando o cookie, porque aí o host confere. Ele começa `null`
   * nos dois lados da hidratação, então a primeira renderização continua
   * casando.
   */
  const { user } = useAuth();
  const temConta = !!user;
  const [podeGerenciar, setPodeGerenciar] = useState(false);
  useEffect(() => {
    let ativo = true;
    setPodeGerenciar(false);
    if (user?.tipo === "DESIGNER" && arte.projeto_id) {
      getProjeto(arte.projeto_id)
        .then(p => { if (ativo) setPodeGerenciar(p.designer.id === user.id); })
        .catch(() => { if (ativo) setPodeGerenciar(false); });
    }
    return () => { ativo = false; };
  }, [user?.id, user?.tipo, arte.projeto_id]);

  const viewer = useMemo(
    () => (user ? { email: user.email ?? "", nome: user.nome ?? null } : null),
    [user],
  );

  const [statusAtual, setStatusAtual] = useState(arte.status);
  useEffect(() => { setStatusAtual(arte.status); }, [arte.id, arte.versao, arte.status]);
  const statusLabel = useMemo(() => rotuloArte(statusAtual), [statusAtual]);

  /*
   * Para onde mandar quem precisa entrar — e de volta para ESTA arte.
   *
   * Calculado no efeito, não na renderização: `window` não existe no servidor,
   * e ler ali daria divergência de hidratação pelo mesmo motivo de `temConta`.
   */
  const [voltarPara, setVoltarPara] = useState<string | null>(null);

  /*
   * As duas portas, montadas no mesmo lugar para não divergirem.
   *
   * `next` carrega a volta para ESTA arte. Sem ele a pessoa entra e cai no
   * dashboard, longe do que o designer pediu para ela olhar — e ela não tem
   * outro endereço para a arte além do link que recebeu.
   */
  const volta = voltarPara ? `?next=${encodeURIComponent(voltarPara)}` : "";
  const urlDeLogin = `/login${volta}`;
  const urlDeCadastro = `/cadastro${volta}`;
  useEffect(() => {
    setVoltarPara(window.location.pathname + window.location.search);
  }, []);

  /*
   * A porta do cliente aparece em dois lugares: na trilha de comentários e no
   * botão do topo. No celular a trilha é uma gaveta fechada, e o topo é a única
   * porta à vista — mandá-lo ao login pediria uma senha que ele nunca criou.
   */
  const [entradaAberta, setEntradaAberta] = useState(false);
  const entrada = (aoEntrar?: () => void) => (
    <EntradaPorCodigo
      token={token}
      podeComentar={!readOnly}
      urlDeLogin={urlDeLogin}
      urlDeCadastro={urlDeCadastro}
      aoEntrar={aoEntrar}
    />
  );
  const classeDoBotaoEntrar =
    "shrink-0 rounded-full border-2 border-dashed border-stitch bg-pink-soft px-3 py-1.5 text-xs font-semibold text-ink shadow-sticker-sm";
  const rotuloEntrar = (
    <>
      <span className="sm:hidden">Entrar ♡</span>
      <span className="hidden sm:inline">{readOnly ? "Entrar para aprovar" : "Entrar para comentar"}</span>
    </>
  );

  /*
   * A pendência de quem está olhando mora aqui, e não dentro da barra, porque
   * o painel lateral mostra a mesma linha. Dois donos do mesmo estado fariam a
   * gaveta continuar dizendo "aguardando decisão" depois de decidida na barra
   * — por isso `chaveDoPainel` remonta o painel quando a barra decide.
   */
  const { pendencia, decidir, decidindo, erro: erroDecisao, recarregar } = useMinhaDecisao(arte.id, token, arte.versao);
  const [chaveDoPainel, setChaveDoPainel] = useState(0);

  const decidirEAtualizarPainel = async (
    status: "APROVADO" | "REJEITADO",
    comentario?: string,
  ) => {
    const r = await decidir(status, comentario);
    if (r.ok) { setChaveDoPainel((n) => n + 1); setStatusAtual(status); }
    return r;
  };

  /*
   * Duas perguntas diferentes, que estavam coladas numa só.
   *
   * `readOnly` vem de `somenteLeitura` do link e diz se dá para COMENTAR —
   * e o link que o produto cria nasce assim (o wizard começa com o switch
   * ligado). Só que "Somente leitura" vinha antes de tudo, inclusive de quem
   * não tem sessão: o visitante do link padrão via a frase e nenhuma porta.
   *
   * Quem tem conta lê a situação; quem não tem recebe a porta — com a promessa
   * que o link realmente cumpre. Entrar num link só-leitura continua valendo:
   * é como o cliente chega na própria decisão, que não depende da permissão do
   * link e sim de ser o cliente do projeto.
   */
  const situacao = !temConta
    ? null
    : readOnly
      ? "Somente leitura"
      : viewer?.email
        ? `Comentando como ${viewer.email}`
        : "Comentando com sua conta";

  return (
    /*
     * `100dvh` e não `100vh`: no navegador do celular a barra de endereço
     * entra e sai, e com `vh` a arte ficava cortada por baixo justamente no
     * aparelho em que o cliente abre o link.
     */
    /* `pb-0`: o respiro que o painel reserva ao botão de Ajuda no celular aqui
       só roubava altura da arte. */
    <main className="flex h-full flex-col overflow-hidden bg-background pb-0">
      {/* A faixa de cima: logo, saudação e mascote — chrome fofo, sem
          encostar na arte. No celular ela encolhe, mas a mascote fica:
          é ela quem recebe o cliente do outro lado do link. */}
      <header className="flex shrink-0 items-center gap-2.5 border-b-2 border-dashed border-stitch bg-card px-3 py-2 sm:gap-3 sm:px-4">
        <Logo width={52} className="hidden shrink-0 min-[420px]:block" />
        <Mascot
          pose={statusAtual === "APROVADO" ? "festa" : statusAtual === "REJEITADO" ? "arte" : "coracao"}
          size={48}
          decorative
          className="shrink-0"
        />
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-base font-semibold leading-tight sm:text-lg">
            {viaLink ? "Oi! Viu sua arte? ♡" : arte.nome}
          </h1>
          <p className="truncate text-xs text-muted-foreground">
            {viaLink
              ? `${arte.nome} · v${arte.versao} — olha com calma: aprovou ou quer um ajustezinho?`
              : `v${arte.versao}`}
          </p>
        </div>

        {statusLabel && (
          <span className="hidden shrink-0 rounded-full border-2 border-dashed border-stitch bg-lilac-soft px-2.5 py-0.5 text-[11px] font-semibold text-ink sm:inline-block">
            {statusLabel}
          </span>
        )}

        {erroDecisao && <ErroDeConsulta mensagem="Não foi possível consultar sua aprovação." tentar={recarregar} />}
        <AdminOnly><SeloLicencaCompacto licenca={licenca} contexto="publico" /></AdminOnly>

        {podeGerenciar && (
          <Link href={`/artes?arte=${encodeURIComponent(arte.id)}`} className="hidden shrink-0 text-xs font-semibold underline underline-offset-2 sm:inline">
            Nova versão e aprovação
          </Link>
        )}
        {situacao ? (
          <p className="hidden max-w-44 shrink-0 truncate text-xs text-muted-foreground lg:block">{situacao}</p>
        ) : token ? (
          <button
            type="button"
            onClick={() => setEntradaAberta(true)}
            aria-label={readOnly ? "Entrar para aprovar" : "Entrar para comentar"}
            className={classeDoBotaoEntrar}
          >
            {rotuloEntrar}
          </button>
        ) : (
          <Link
            href={urlDeLogin}
            aria-label={readOnly ? "Entrar para aprovar" : "Entrar para comentar"}
            className={classeDoBotaoEntrar}
          >
            {rotuloEntrar}
          </Link>
        )}
        <TemaMascoteToggle className="h-9 shrink-0 px-3 text-xs" />
      </header>

      {statusAtual === "APROVADO" && (
        <div className="flex shrink-0 items-center justify-center gap-3 border-b-2 border-dashed border-stitch bg-mint-soft px-4 py-2 text-center">
          <Mascot pose="festa" size={42} decorative />
          <p className="text-sm font-semibold text-ink">
            ♡ Aprovado! Registramos aqui com data e hora.
            <span className="block text-xs font-normal text-muted-foreground">Agora é só aguardar — quem enviou a arte cuida do resto.</span>
          </p>
        </div>
      )}
      {statusAtual === "REJEITADO" && (
        <div className="flex shrink-0 items-center justify-center gap-3 border-b-2 border-dashed border-stitch bg-butter-soft px-4 py-2 text-center">
          <Mascot pose="arte" size={42} decorative />
          <p className="text-sm font-semibold text-ink">
            Pedido de ajuste enviado ♡
            <span className="block text-xs font-normal text-muted-foreground">Quem enviou a arte já pode ver o que você pediu.</span>
          </p>
        </div>
      )}

      {/* `min-h-0` deixa o filho encolher dentro do flex — sem isto a área da
          arte cresce com o conteúdo e empurra a página para fora da tela. */}
      <div className="min-h-0 flex-1">
        <FeedbackViewer
          arte={arte}
          initialFeedbacks={initialFeedbacks}
          onFeedbacksChange={onFeedbacksChange}
          viewer={viewer}
          readOnly={readOnly}
          token={token}
          /* Sem sessão a área de escrita não existe — ver o comentário na
             prop. A porta leva de volta para esta mesma arte. */
          temSessao={temConta}
          urlDeLogin={urlDeLogin}
          urlDeCadastro={urlDeCadastro}
          entrada={token ? entrada() : null}
          /* Aprovar exige sessão e ser o cliente do projeto. Sem conta a aba
             inteira sai, em vez de existir para devolver 401. */
          aprovacoes={
            temConta ? (
              <ApprovalsPanel somenteConsulta={historica} versaoAtual={arte.versao} key={chaveDoPainel} arteId={arte.id} />
            ) : null
          }
          /* Só quando é a vez de quem está olhando — caso contrário a barra
             não existe e a arte fica com a altura inteira. */
          /*
             Sem `!readOnly`: aprovar não passa pelo link. A permissão do link
             governa comentário (`createFeedbackViaLink` recusa com 403); a
             decisão vai por `PUT /aprovacoes/:id` com a sessão, e o backend só
             exige ser o aprovador. Condicionar a barra ao link escondia o
             botão justamente no link padrão do produto, que é só-leitura.
          */
          decisao={
            !historica && pendencia ? (
              <BarraDecisao
                versaoNumero={pendencia.versaoNumero}
                decidindo={decidindo}
                aoDecidir={decidirEAtualizarPainel}
              />
            ) : null
          }
        />
      </div>

      <Dialog open={entradaAberta && !temConta} onOpenChange={setEntradaAberta}>
        <DialogContent className="sm:max-w-sm">
          <DialogTitle className="font-display">Entrar com código</DialogTitle>
          <DialogDescription className="sr-only">
            Receba um código no seu e-mail para comentar ou aprovar esta arte.
          </DialogDescription>
          {entrada(() => setEntradaAberta(false))}
        </DialogContent>
      </Dialog>
    </main>
  );
}
