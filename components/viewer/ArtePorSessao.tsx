"use client";

import { useEffect, useState } from "react";
import { api, getAll, type ApiError } from "@/lib/api";
import ArteNaTela from "@/components/viewer/ArteNaTela";
import Logo from "@/components/atoms/Logo";
import Mascot from "@/components/atoms/Mascot";
import TemaMascoteToggle from "@/components/viewer/TemaMascoteToggle";

/**
 * A arte pela própria conta — buscada pelo NAVEGADOR.
 *
 * Isto era um server component que lia o cookie com `credenciaisDaSessao()` e,
 * sem ele, mandava para `/login?next=…`. Funcionava em desenvolvimento e
 * falhava sempre em produção, pelo mesmo motivo: o cookie é gravado pelo
 * backend sem atributo `Domain`, portanto host-only, e o navegador só o
 * entrega ao host que o criou. Local, API e app dividem o host `localhost` —
 * porta não conta para cookie — e o servidor Next enxergava tudo. Publicados,
 * são dois domínios: o servidor Next nunca via cookie nenhum, concluía
 * "deslogada" e devolvia o login. Quem fizesse login voltava para cá e levava
 * o mesmo 307, para sempre.
 *
 * Buscar daqui resolve na origem: o navegador TEM o cookie e o manda direto
 * ao backend, que é quem sabe se esta pessoa pode ver esta arte. Um 200 é a
 * autorização, igual a antes — só que perguntado de onde dá para perguntar.
 *
 * O desvio para o login não sumiu: continua existindo em `request()`, que o
 * dispara depois de tentar renovar a sessão. A diferença é que agora ele
 * acontece quando a pessoa está REALMENTE deslogada.
 */
export default function ArtePorSessao({ id }: { id: string }) {
  const [dados, setDados] = useState<any | null>(null);
  const [estado, setEstado] = useState<"carregando" | "pronto" | "sem-acesso">("carregando");

  useEffect(() => {
    let ativo = true;

    (async () => {
      try {
        const resArte = await api.get<{ data: any }>(`/artes/${encodeURIComponent(id)}`);
        const arte = resArte?.data;
        if (!ativo) return;
        if (!arte?.id) {
          setEstado("sem-acesso");
          return;
        }

        /*
         * Os comentários vêm à parte porque `/preview` (que os traz junto) só
         * existe para token. Se esta chamada falhar, a arte ainda abre: ver a
         * peça sem a trilha é melhor que não ver nada.
         */
        let erroFeedbacks = false;
        // getAll pagina no teto de 100 do backend; `limit=200` truncava
        // arte com mais comentários que o chute.
        const feedbacks = await getAll<any>(`/feedbacks?arteId=${encodeURIComponent(id)}`)
          .catch(() => { erroFeedbacks = true; return []; });

        if (!ativo) return;
        setDados({
          arte,
          feedbacks,
          erroFeedbacks,
          licenca: arte.licenca ?? null,
          /*
           * `somenteLeitura` é do LINK, e aqui não há link. A permissão de quem
           * está na própria conta vem do acesso ao projeto — que o backend já
           * checou para devolver esta arte. Herdar o switch de algum link faria
           * a mesma pessoa poder ou não comentar conforme qual link o designer
           * configurou por último.
           */
          somenteLeitura: false,
        });
        setEstado("pronto");
      } catch (erro) {
        if (!ativo) return;
        /*
         * 401 não chega aqui: `request()` já terá renovado a sessão ou mandado
         * para o login. O que sobra é a arte que não existe, ou que existe e
         * não é desta pessoa — e os dois têm a mesma resposta honesta, porque
         * distinguir contaria a quem não deveria que a arte existe.
         */
        void (erro as ApiError);
        setEstado("sem-acesso");
      }
    })();

    return () => {
      ativo = false;
    };
  }, [id]);

  if (estado === "carregando") {
    return (
      <main className="relative grid h-[100dvh] place-items-center bg-background p-6">
        <TemaMascoteToggle className="absolute right-4 top-4 h-9 px-3 text-xs" />
        <div className="flex flex-col items-center gap-3 text-center">
          <Logo width={72} />
          <Mascot pose="arte" size={120} decorative />
          <p className="font-display text-base font-semibold">Abrindo a arte… ♡</p>
        </div>
      </main>
    );
  }

  if (estado === "sem-acesso" || !dados) {
    return (
      <main className="relative grid h-[100dvh] place-items-center bg-background p-6 text-center">
        <TemaMascoteToggle className="absolute right-4 top-4 h-9 px-3 text-xs" />
        <div className="flex max-w-sm flex-col items-center gap-2 rounded-[1.625rem] border-2 border-dashed border-stitch bg-card p-6 shadow-card">
          <Mascot pose="dormindo" size={110} decorative />
          <p className="font-display text-lg font-semibold">Não encontramos esta arte</p>
          <p className="text-sm text-muted-foreground">
            Ela pode ter sido removida, ou pertencer a um projeto que não é seu.
          </p>
        </div>
      </main>
    );
  }

  return <ArteNaTela token="" d={dados} />;
}
