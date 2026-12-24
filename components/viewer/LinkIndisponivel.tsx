import Link from 'next/link'
import { LinkIcon, Clock, Ban, Eye, RefreshCw } from 'lucide-react'
import Logo from '@/components/atoms/Logo'
import Mascot from '@/components/atoms/Mascot'
import StickerButton from '@/components/atoms/StickerButton'
import TemaMascoteToggle from '@/components/viewer/TemaMascoteToggle'

/**
 * A tela de quando o link não abre.
 *
 * Antes isto era `notFound()` — página em branco, igual para revogado,
 * expirado, limite atingido e token que nunca existiu. O backend distinguia os
 * quatro e jogava fora antes de responder; o front jogava fora o que sobrava.
 *
 * O efeito era o cliente abrindo no celular, vendo nada, e voltando para o
 * WhatsApp dizendo "não abriu" — sem o designer saber qual dos casos tinha
 * sido, e sem ninguém saber o que fazer a respeito.
 *
 * Cada motivo tem um próximo passo diferente, e é isso que a tela diz.
 *
 * Os quatro primeiros motivos dizem que o LINK está ruim. `FALHA_TEMPORARIA`
 * diz o contrário: o link está bom e quem falhou fomos nós. A diferença não é
 * cosmética — ela decide quem age. "Não encontramos esta arte" manda o cliente
 * cobrar um link novo de quem já mandou o certo, e o designer fica parecendo
 * desleixado por um erro que é nosso. Mais: ele nem descobre que houve erro,
 * porque do outro lado a mensagem parece um caso normal de link vencido.
 */

export type MotivoLinkIndisponivel =
  | 'NAO_ENCONTRADO'
  | 'REVOGADO'
  | 'EXPIRADO'
  | 'LIMITE_ATINGIDO'
  | 'TIPO_NAO_SUPORTADO'
  | 'FALHA_TEMPORARIA'


/** Os motivos que falam do LINK. Tudo que não está aqui é falha nossa. */
const MOTIVOS_DO_LINK: readonly MotivoLinkIndisponivel[] = [
  'NAO_ENCONTRADO',
  'REVOGADO',
  'EXPIRADO',
  'LIMITE_ATINGIDO',
  'TIPO_NAO_SUPORTADO',
]

/**
 * O que dizer diante de uma resposta que não deu certo.
 *
 * A regra é por LISTA DE PERMISSÃO, e isso importa: a versão anterior
 * perguntava "é 5xx?" para decidir falha nossa, e caía no genérico em todo o
 * resto. Mas o backend só manda `motivo` quando quem recusou foi o link —
 * 404 para inexistente, 410 para revogado, expirado e limite. Um **429** do
 * limitador nem chega a esse handler, então vem sem motivo, escapava do
 * `>= 500` e virava "Não encontramos esta arte": a tela voltava a culpar um
 * link perfeitamente bom.
 *
 * Invertido, qualquer status operacional novo — 429, 403, 502, o que vier —
 * cai sozinho no lado certo, sem ninguém precisar lembrar de atualizar uma
 * lista de erros.
 */
export function motivoDaResposta(corpo: unknown): MotivoLinkIndisponivel {
  const motivo = (corpo as { motivo?: unknown } | null)?.motivo
  return MOTIVOS_DO_LINK.includes(motivo as MotivoLinkIndisponivel)
    ? (motivo as MotivoLinkIndisponivel)
    : 'FALHA_TEMPORARIA'
}

function dataCurta(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR')
}

function conteudo(motivo: MotivoLinkIndisponivel, expiraEm: string | null) {
  switch (motivo) {
    case 'EXPIRADO':
      return {
        icone: Clock,
        titulo: expiraEm ? `Este link expirou em ${dataCurta(expiraEm)}` : 'Este link expirou',
        // O próximo passo é sempre com o designer: o cliente não tem como
        // renovar nada sozinho, e mandá-lo "tentar de novo" seria cruel.
        ajuda: 'Peça um link novo para quem enviou a arte. O trabalho continua lá.',
      }
    case 'REVOGADO':
      return {
        icone: Ban,
        titulo: 'Este link foi desativado',
        ajuda: 'Quem enviou a arte encerrou o acesso por este link. Fale com essa pessoa para receber outro.',
      }
    case 'FALHA_TEMPORARIA':
      return {
        icone: RefreshCw,
        titulo: 'Não conseguimos abrir agora',
        // O único motivo em que insistir é o conselho certo: o link continua
        // válido, e quem precisa consertar algo somos nós, não o cliente.
        ajuda: 'O problema é do nosso lado, não do link que você recebeu. Tente de novo em alguns instantes.',
      }
    case 'LIMITE_ATINGIDO':
      return {
        icone: Eye,
        titulo: 'Este link atingiu o limite de aberturas',
        ajuda: 'Ele foi criado com um número máximo de acessos. Peça um novo a quem enviou a arte.',
      }
    // NAO_ENCONTRADO e TIPO_NAO_SUPORTADO caem juntos de propósito: para quem
    // está do outro lado, "endereço errado" e "tipo de link que não abre aqui"
    // levam à mesma ação, e inventar duas telas não ajudaria ninguém.
    default:
      return {
        icone: LinkIcon,
        titulo: 'Não encontramos esta arte',
        ajuda: 'O endereço pode estar incompleto. Confira se o link foi copiado inteiro, ou peça outro a quem enviou.',
      }
  }
}

export default function LinkIndisponivel({
  motivo,
  expiraEm = null,
  tentarEm = null,
}: {
  motivo: MotivoLinkIndisponivel
  expiraEm?: string | null
  /** Endereço para insistir. Só faz sentido quando a falha é nossa. */
  tentarEm?: string | null
}) {
  const { icone: Icone, titulo, ajuda } = conteudo(motivo, expiraEm)

  return (
    <main className="paper-grid relative flex min-h-[100dvh] items-center justify-center bg-background px-6 py-10">
      <TemaMascoteToggle className="absolute right-4 top-4 h-9 px-3 text-xs" />
      <div className="stitched relative w-full max-w-sm space-y-3 rounded-[1.625rem] border-2 border-dashed border-stitch bg-card p-6 pt-8 text-center shadow-card">
        <span aria-hidden className="washi pointer-events-none absolute -top-3 left-1/2 h-6 w-24 -translate-x-1/2 -rotate-3 rounded-[3px]" />
        <Logo width={72} className="mx-auto block" />
        <Mascot pose={motivo === 'FALHA_TEMPORARIA' ? 'oi' : 'dormindo'} size={120} decorative className="mx-auto" />
        <Icone className="mx-auto h-6 w-6 text-lilac-deep" aria-hidden />
        <h1 className="text-balance font-display text-xl font-semibold leading-tight">{titulo}</h1>
        <p className="text-pretty text-sm text-muted-foreground">{ajuda}</p>
        {motivo === 'FALHA_TEMPORARIA' && tentarEm ? (
          <StickerButton asChild tone="mint" className="h-12 w-full text-base">
            <Link href={tentarEm} prefetch={false}>Tentar de novo</Link>
          </StickerButton>
        ) : (
          <StickerButton asChild tone="ghost" className="h-11">
            <Link href="/">Conhecer o VIU</Link>
          </StickerButton>
        )}
      </div>
    </main>
  )
}
