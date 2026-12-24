'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import Mascot from '@/components/atoms/Mascot'
import Sparkle from '@/components/atoms/Sparkle'
import StickerButton from '@/components/atoms/StickerButton'
import StitchedCard from '@/components/atoms/StitchedCard'

/**
 * A primeira pergunta de quem abre o VIU é "o que precisa de mim agora?".
 *
 * O Dashboard respondia com seis cartões de peso igual — projetos, artes,
 * feedbacks, tarefas, prazos, financeiro — todos do mesmo tamanho, cada um
 * com título e um subtítulo que repetia o título. Quem chegava lia seis coisas
 * e não sabia o que fazer com nenhuma.
 *
 * Aqui a resposta é uma frase e uma ação. O que sobra desce de peso.
 */

export type Pendencia = {
  ajustes?: { total: number; href: string }
  feedbacks: number
  tarefas: number
  prazoProximo?: { nome: string; dias: number } | null
  /**
   * Quem ainda não subiu nenhuma arte não tem "próxima" — tem a primeira.
   * O Dashboard passou a aparecer já no primeiro projeto, e esse estado, que
   * antes ficava escondido atrás do onboarding, virou o mais comum de todos.
   */
  temArte?: boolean
}

/** A frase é derivada do que já foi buscado — nada aqui pede dado novo. */
export function recadoDoDia(p: Pendencia, nome: string): {
  titulo: string
  detalhe: string
  acao: { label: string; href: string }
} {
  if (p.ajustes?.total) {
    return {
      titulo: p.ajustes.total === 1 ? '1 arte com ajustes pedidos' : `${p.ajustes.total} artes com ajustes pedidos`,
      detalhe: 'Confira os pedidos e prepare a próxima versão.',
      acao: { label: 'Ver ajustes', href: p.ajustes.href },
    }
  }
  if (p.feedbacks > 0) {
    return {
      titulo:
        p.feedbacks === 1
          ? '1 comentário em aberto'
          : `${p.feedbacks} comentários em aberto`,
      detalhe: 'Confira os comentários que ainda não foram marcados como resolvidos.',
      acao: { label: 'Ver feedbacks', href: '/feedbacks' },
    }
  }
  if (p.prazoProximo && p.prazoProximo.dias <= 7) {
    const { nome: projeto, dias } = p.prazoProximo
    return {
      titulo:
        dias < 0
          ? `${projeto} passou do prazo`
          : dias === 0
            ? `${projeto} entrega hoje`
            : `${projeto} entrega em ${dias} ${dias === 1 ? 'dia' : 'dias'}`,
      detalhe: 'É o prazo mais próximo da sua fila.',
      acao: { label: 'Abrir projeto', href: '/projetos' },
    }
  }
  if (p.tarefas > 0) {
    return {
      titulo: p.tarefas === 1 ? '1 tarefa aberta' : `${p.tarefas} tarefas abertas`,
      detalhe: 'Nada de fora esperando por você — só o seu próprio roteiro.',
      acao: { label: 'Abrir projetos', href: '/projetos' },
    }
  }
  if (p.temArte === false) {
    return {
      titulo: `Tudo pronto para começar, ${nome}`,
      detalhe: 'O projeto está de pé. Falta a arte — é ela que o cliente abre e comenta.',
      acao: { label: 'Enviar primeira arte', href: '/artes?novo=1' },
    }
  }
  return {
    titulo: `Tudo em dia, ${nome}`,
    detalhe: 'Ninguém está esperando resposta sua. Bom momento para subir a próxima arte.',
    acao: { label: 'Subir arte', href: '/artes?novo=1' },
  }
}

export default function PainelDoDia({
  pendencia,
  nome,
  comTrilha = false,
}: {
  pendencia: Pendencia
  nome: string
  /**
   * Se a trilha de onboarding está na tela acima.
   *
   * Enquanto ela aparece, o passo dela é O que fazer — e o botão dela já é
   * cheio. Dois botões cheios na mesma dobra, na mesma cor, fazem a pessoa
   * escolher entre duas coisas que o produto acabou de dizer serem a próxima.
   * Aqui o recado continua sendo a manchete; só a ação cede a vez.
   */
  comTrilha?: boolean
}) {
  const { titulo, detalhe, acao } = recadoDoDia(pendencia, nome)
  const primeiroNome = nome.trim().split(/\s+/)[0] || nome
  /* Saudação pela hora local, só depois de montar: no servidor não se sabe
     o fuso de quem lê, e chutar faria a tela piscar "boa noite" de manhã. */
  const [saudacao, setSaudacao] = useState('Oi')
  useEffect(() => {
    const h = new Date().getHours()
    setSaudacao(h < 6 ? 'Boa madrugada' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite')
  }, [])
  const tudoEmDia = !pendencia.ajustes?.total && pendencia.feedbacks === 0 && pendencia.tarefas === 0

  return (
    <StitchedCard washi className="gap-0 px-5 py-5 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <Mascot pose={tudoEmDia ? 'festa' : 'oi'} size={104} decorative className="hidden shrink-0 sm:block" />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 font-display text-sm font-semibold text-primary">
            <Sparkle className="size-3.5" />
            {saudacao}, {primeiroNome} ♡
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold leading-tight sm:text-3xl">{titulo}</h1>
          <p className="mt-1 text-sm font-semibold text-muted-foreground">{detalhe}</p>
        </div>
        <StickerButton asChild tone={comTrilha ? 'ghost' : 'mint'} size="lg" className="shrink-0">
          <Link href={acao.href}>{acao.label}</Link>
        </StickerButton>
      </div>
    </StitchedCard>
  )
}
