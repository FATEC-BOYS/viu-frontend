'use client'

import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import Sparkle from '@/components/atoms/Sparkle'
import StitchedCard from '@/components/atoms/StitchedCard'

/**
 * Onde a volta trava.
 *
 * O produto promete encurtar o caminho entre "mandei a arte" e "está
 * aprovado", e até aqui ninguém sabia em qual trecho ele emperra. São quatro
 * travas diferentes com remédios diferentes: link que não chega (reenviar),
 * link que chega e não abre (cobrar), abre e o cliente não fala (perguntar
 * direto), fala e não decide (pedir a decisão). Sem o número, escolher o
 * remédio é palpite.
 *
 * Os dados sempre existiram — `acessos` no link, `autorId` no feedback,
 * `decididoEm` na aprovação. Faltava alguém somar.
 *
 * Não mostra porcentagem de uma etapa para a outra quando a de cima é pequena:
 * "50% de queda" sobre dois links é ruído com cara de estatística.
 */

type Funil = {
  compartilhadas: number
  abertas: number
  comentadas: number
  decididas: number
  medianaDiasAteDecidir: number | null
}

const MINIMO_PARA_PORCENTAGEM = 5

function Etapa({
  rotulo,
  valor,
  anterior,
  destaque,
}: {
  rotulo: string
  valor: number
  anterior: number | null
  destaque: boolean
}) {
  const perdeu = anterior === null ? 0 : anterior - valor
  // Valor zero é barra vazia sempre: antes, anterior 0 (Comentadas 0 ->
  // Decididas 0) caía no 100 e a barra saía cheia com número zero.
  const largura = valor === 0 ? 0 : anterior === null || anterior === 0 ? 100 : (valor / anterior) * 100

  return (
    <li className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm">{rotulo}</span>
        <span className="font-mono text-sm tabular-nums">{valor}</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-lilac-soft shadow-[inset_0_1px_3px_rgb(91_67_112/18%)]">
        <div
          className={destaque ? 'progress-stripe h-full rounded-full bg-butter-deep' : 'progress-stripe h-full rounded-full bg-pink-deep'}
          style={{ width: `${Math.max(0, Math.min(100, largura))}%` }}
        />
      </div>
      {perdeu > 0 && anterior !== null ? (
        <span className="text-[11px] font-bold text-muted-foreground">
          {perdeu === 1 ? 'parou 1 aqui' : `pararam ${perdeu} aqui`}
          {anterior >= MINIMO_PARA_PORCENTAGEM
            ? ` · ${Math.round((perdeu / anterior) * 100)}%`
            : ''}
        </span>
      ) : null}
    </li>
  )
}

export default function FunilDoLink() {
  const [funil, setFunil] = useState<Funil | null>(null)

  useEffect(() => {
    let vivo = true
    ;(async () => {
      try {
        const r = await api.get<{ data: Funil }>('/funil')
        if (vivo) setFunil(r.data)
      } catch {
        /*
         * Cliente recebe 403 e a faixa simplesmente não existe para ele — este
         * panorama é de quem entrega. A recusa é do backend
         * (`funilController`, testada lá); aqui ela só não vira caixa de erro
         * numa tela onde o dado é contexto, não tarefa.
         */
        if (vivo) setFunil(null)
      }
    })()
    return () => {
      vivo = false
    }
  }, [])

  if (!funil || funil.compartilhadas === 0) return null

  // A maior queda é o que se faz a respeito; por isso ela é a barra em âmbar.
  const quedas = [
    funil.compartilhadas - funil.abertas,
    funil.abertas - funil.comentadas,
    funil.comentadas - funil.decididas,
  ]
  const maiorQueda = Math.max(...quedas)
  const indiceDaMaiorQueda = maiorQueda > 0 ? quedas.indexOf(maiorQueda) : -1

  return (
    <StitchedCard className="h-full px-6 py-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="flex items-center gap-1.5 font-display text-base font-semibold">
          <Sparkle className="size-4" /> O caminho do link
        </h2>
        {funil.medianaDiasAteDecidir !== null ? (
          <p className="text-xs text-muted-foreground">
            {/* Mediana, não média: com poucos casos um cliente que sumiu por um
                mês move a média e não move a verdade. */}
            Metade das decisões sai em até{' '}
            <b className="font-semibold tabular-nums text-foreground">
              {funil.medianaDiasAteDecidir < 1
                ? 'menos de um dia'
                : `${Math.round(funil.medianaDiasAteDecidir)} ${
                    Math.round(funil.medianaDiasAteDecidir) === 1 ? 'dia' : 'dias'
                  }`}
            </b>
            .
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            Nenhuma decisão fechada ainda — sem isso não dá para dizer quanto tempo leva.
          </p>
        )}
      </div>

      <ul className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-4">
        <Etapa
          rotulo="Compartilhadas"
          valor={funil.compartilhadas}
          anterior={null}
          destaque={false}
        />
        <Etapa
          rotulo="Abertas pelo cliente"
          valor={funil.abertas}
          anterior={funil.compartilhadas}
          destaque={indiceDaMaiorQueda === 0}
        />
        <Etapa
          rotulo="Comentadas"
          valor={funil.comentadas}
          anterior={funil.abertas}
          destaque={indiceDaMaiorQueda === 1}
        />
        <Etapa
          rotulo="Decididas"
          valor={funil.decididas}
          anterior={funil.comentadas}
          destaque={indiceDaMaiorQueda === 2}
        />
      </ul>

    </StitchedCard>
  )
}
