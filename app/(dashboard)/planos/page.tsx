'use client'

import { FadeIn } from "@/components/layout/Motion";
import { useEffect, useState } from 'react'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { Check, Zap, Crown, Star, Loader2, AlertCircle, CreditCard } from 'lucide-react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import { pagamentosApi, Plano, type Vigencia, formatReais } from '@/lib/pagamentos'
import { ctaDoPlano, resumoDoPlanoAtual, type CtaDoPlano } from '@/lib/planos'
import { useAuth } from '@/contexts/AuthContext'

const PLAN_ICONS = [Star, Zap, Crown]

/** MB decimais: 10000 MB = 10 GB. Dividir por 1024 dava "49 GB" para 50 GB. */
function formatarStorage(mb: number) {
  return mb >= 1000 ? `${Math.round(mb / 1000)} GB de storage` : `${mb} MB de storage`
}

/** null e -1 significam sem limite; qualquer outro valor é o teto. */
function formatarLimite(valor: number | null | undefined, plural: string, ilimitado: string) {
  if (valor == null || valor === -1) return ilimitado
  return `Até ${valor} ${plural}`
}

function PlanoCard({ plano, index, cta, onAssinar, loading }: {
  plano: Plano
  index: number
  cta: CtaDoPlano
  onAssinar: (id: string) => void
  loading: string | null
}) {
  const Icon = PLAN_ICONS[index % PLAN_ICONS.length]
  const isPopular = index === 1
  const reduzir = useReducedMotion()

  return (
    <motion.div
      initial={reduzir ? false : { opacity: 0, y: 24, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: reduzir ? 0 : index * 0.08, type: 'spring', stiffness: 260, damping: 24 }}
      whileHover={reduzir ? undefined : { y: -4, transition: { type: 'spring', stiffness: 400, damping: 24 } }}
      className="relative"
    >
      {isPopular && (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: reduzir ? 0 : index * 0.08 + 0.2 }}
          className="absolute -top-3 left-1/2 -translate-x-1/2 z-10"
        >
          <Badge className="bg-primary text-primary-foreground px-3 py-0.5 text-xs font-semibold shadow-lg">
            Mais popular
          </Badge>
        </motion.div>
      )}

      <div
        className={`relative overflow-hidden rounded-2xl border bg-card p-6 h-full flex flex-col transition-shadow ${
          cta.atual
            ? 'border-primary ring-2 ring-primary/30 shadow-lg shadow-primary/10'
            : isPopular
              ? 'border-primary ring-1 ring-primary/20 shadow-lg shadow-primary/10'
              : 'border-border hover:shadow-md'
        }`}
      >
        {/* brilho interno do plano em destaque, na cor do tema */}
        {isPopular && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-2xl"
            style={{ boxShadow: 'inset 0 0 48px color-mix(in oklch, var(--primary) 12%, transparent)' }}
          />
        )}

        <div className="relative z-10 flex flex-col h-full">
          <div className="flex items-center gap-3 mb-4">
            <div className={`p-2 rounded-xl ${
              isPopular ? 'bg-primary/10' : 'bg-muted'
            }`}>
              <Icon className={`h-5 w-5 ${isPopular ? 'text-primary' : 'text-muted-foreground'}`} />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-foreground">{plano.nome}</h3>
              <p className="text-xs text-muted-foreground capitalize">{plano.tipo.toLowerCase()}</p>
            </div>
            {cta.atual && (
              <Badge variant="outline" className="ml-auto border-primary/40 text-primary">
                Plano atual
              </Badge>
            )}
          </div>

          <div className="mb-5">
            <motion.span
              className="text-3xl font-bold tabular-nums text-foreground"
              initial={reduzir ? false : { opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: reduzir ? 0 : index * 0.08 + 0.15, type: 'spring' }}
            >
              {plano.precoMensal === 0 ? 'Grátis' : formatReais(plano.precoMensal)}
            </motion.span>
            {plano.precoMensal > 0 && (
              <span className="text-sm text-muted-foreground ml-1">/mês</span>
            )}
          </div>

          {plano.descricao && (
            <p className="text-sm text-muted-foreground mb-4 leading-relaxed">{plano.descricao}</p>
          )}

          <ul className="space-y-2 mb-6 flex-1">
            <FeatureItem>{formatarLimite(plano.limitesProjetos, 'projetos', 'Projetos ilimitados')}</FeatureItem>
            <FeatureItem>{formatarLimite(plano.limitesArtes, 'artes', 'Artes ilimitadas')}</FeatureItem>
            {plano.limitesStorageMb != null && (
              <FeatureItem>{formatarStorage(plano.limitesStorageMb)}</FeatureItem>
            )}
            <FeatureItem>Taxa de {plano.taxaPlataformaFormatada} sobre o valor de cada projeto pago pelo VIU</FeatureItem>
          </ul>

          <Button
            variant={isPopular || cta.rotulo === 'Fazer upgrade' ? 'default' : 'secondary'}
            className="w-full rounded-xl font-semibold"
            disabled={loading === plano.id || cta.desabilitado}
            onClick={() => onAssinar(plano.id)}
          >
            {loading === plano.id ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              cta.rotulo
            )}
          </Button>
        </div>
      </div>
    </motion.div>
  )
}

function FeatureItem({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-2 text-sm text-muted-foreground">
      <Check className="h-4 w-4 text-primary flex-shrink-0" />
      <span>{children}</span>
    </li>
  )
}

export default function PlanosPage() {
  const { user } = useAuth()
  const [planos, setPlanos] = useState<Plano[]>([])
  const [vigencia, setVigencia] = useState<Vigencia | null>(null)
  const [loading, setLoading] = useState(true)
  const [assinating, setAssinating] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  /*
   * Isto era um par de abas "Designer / Cliente", com useState('DESIGNER')
   * fixo — o mesmo parâmetro de API virado seletor de identidade que havia em
   * Faturas.
   *
   * Aqui era ainda mais estranho: o Sidebar não mostra /planos para conta
   * CLIENTE, então quem chega nesta tela é sempre designer (ou admin) — e a
   * tela oferecia navegar pelos planos de cliente, que não são dele. Pior:
   * `criarAssinatura` não confere se o tipo do plano bate com o tipo da conta,
   * então a aba era um caminho para assinar o plano errado.
   *
   * O tipo sai da conta. `useAuth` já era chamado aqui e o `user` ficava sem
   * uso — a página buscava quem era a pessoa e ignorava.
   */
  const tipo: 'DESIGNER' | 'CLIENTE' =
    (user as { tipo?: string } | null)?.tipo === 'CLIENTE' ? 'CLIENTE' : 'DESIGNER'
  const usuarioId = (user as { id?: string } | null)?.id
  /*
   * O comentário acima dizia "quem chega nesta tela é sempre designer, porque
   * o Sidebar não mostra /planos para cliente". Era verdade sobre o menu e
   * falso sobre o produto: o Perfil — que o cliente tem — mostrava um cartão
   * de Assinatura com "Ver planos". A suposição virou barreira explícita,
   * porque endereço se guarda e se compartilha.
   *
   * Conveniência de navegação, não segurança: o backend continua sendo quem
   * decide o que cada conta pode assinar.
   */
  const ehCliente = (user as { tipo?: string } | null)?.tipo === 'CLIENTE'

  useEffect(() => {
    if (!usuarioId) return
    setLoading(true)
    setError(null)
    pagamentosApi.getPlanos(tipo)
      .then(res => setPlanos(res.data ?? []))
      .catch(() => setError('Erro ao carregar planos'))
      .finally(() => setLoading(false))
    /*
     * O plano atual decide o rótulo de cada botão (upgrade, plano atual,
     * checkout pendente). Falhar esta leitura não pode derrubar a tela:
     * sem ela os botões voltam ao padrão e quem recusa, com a frase certa,
     * é o servidor — inclusive no piloto financeiro, em que esta rota
     * responde 403 para quem não é admin.
     */
    pagamentosApi.getMinhaAssinatura()
      .then(res => setVigencia(res.data))
      .catch(() => setVigencia(null))
  }, [usuarioId, tipo])

  async function handleAssinar(planoId: string) {
    setAssinating(planoId)
    try {
      const res = await pagamentosApi.assinar(planoId)
      if (res.data.checkoutUrl) {
        window.open(res.data.checkoutUrl, '_blank')
        toast.success('Checkout aberto em nova aba. Seu plano muda quando o pagamento for confirmado.')
      } else {
        toast.success('Assinatura ativada com sucesso!')
      }
      // Relê a vigência: o cartão vira "Checkout pendente" (ou "Plano
      // atual") sem precisar recarregar a página.
      pagamentosApi.getMinhaAssinatura()
        .then(atual => setVigencia(atual.data))
        .catch(() => {})
    } catch (e: any) {
      /*
       * A frase do servidor, não um genérico. Era "Erro ao assinar plano.
       * Tente novamente." para tudo — inclusive para a recusa que dizia
       * exatamente o que fazer (cancelar a atual, concluir o checkout
       * pendente). Tentar de novo, nesses casos, nunca ia funcionar.
       */
      toast.error(e?.message ?? 'Erro ao assinar plano. Tente novamente.')
    } finally {
      setAssinating(null)
    }
  }

  // `getPlanos` já filtra por tipo no servidor; filtrar de novo aqui protege
  // contra uma resposta em cache do tipo anterior, e custa nada.
  const filteredPlanos = planos.filter(p => p.tipo === tipo)

  if (ehCliente) {
    return (
      <div className="mx-auto w-full max-w-3xl p-6">
        <div className="grid place-items-center rounded-xl border border-dashed bg-muted/20 px-6 py-10 text-center">
          <div className="max-w-sm space-y-3">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-muted">
              <CreditCard className="h-5 w-5 text-muted-foreground" />
            </div>
            <div className="space-y-1">
              <h1 className="font-medium">Planos para designers</h1>
              <p className="text-sm text-muted-foreground">
                Quem assina o VIU é quem contrata o trabalho de revisão. Sua
                conta de cliente não precisa de plano.
              </p>
            </div>
            <Button asChild size="sm" variant="outline" className="mt-1">
              <Link href="/dashboard">Voltar ao dashboard</Link>
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <FadeIn className="mx-auto w-full max-w-7xl p-6 space-y-6">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 280, damping: 24 }}
        className="text-center space-y-2"
      >
        <h1 className="text-2xl font-semibold tracking-tight">Escolha seu plano</h1>
        <p className="text-sm text-muted-foreground">Compare os limites e as taxas para escolher o plano do seu trabalho.</p>
        {resumoDoPlanoAtual(vigencia) && (
          <p className="mx-auto max-w-xl rounded-xl border border-primary/25 bg-primary/5 px-4 py-2.5 text-sm text-foreground">
            {resumoDoPlanoAtual(vigencia)}
          </p>
        )}
      </motion.div>

      {/* Cards */}
      <AnimatePresence mode="wait">
        {loading ? (
          <motion.div
            key="loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex items-center justify-center py-20"
          >
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </motion.div>
        ) : error ? (
          <motion.div
            key="error"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center justify-center py-20 gap-3 text-muted-foreground"
          >
            <AlertCircle className="h-8 w-8" />
            <p className="text-sm">{error}</p>
          </motion.div>
        ) : filteredPlanos.length === 0 ? (
          /* Sem isto, uma lista vazia renderizava a grade sem nenhum cartão:
             a tela ficava em branco abaixo do título, sem dizer por quê. */
          <motion.div
            key="vazio"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center justify-center gap-2 py-20 text-center"
          >
            <p className="text-sm font-medium">Nenhum plano disponível agora</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Sua conta continua funcionando normalmente. Assim que houver plano para contratar,
              ele aparece aqui.
            </p>
          </motion.div>
        ) : (
          <motion.div
            key="planos"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-4xl mx-auto"
          >
            {filteredPlanos.map((plano, i) => (
              <PlanoCard
                key={plano.id}
                plano={plano}
                index={i}
                cta={ctaDoPlano(plano, vigencia)}
                onAssinar={handleAssinar}
                loading={assinating}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </FadeIn>
  )
}
