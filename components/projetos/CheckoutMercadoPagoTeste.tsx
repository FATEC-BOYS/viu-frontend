'use client'
import { useEffect, useState, useCallback, useRef } from 'react'
import { z } from 'zod'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const schema = z.object({ success: z.literal(true), data: z.object({
  disponivel: z.boolean(), status: z.string().optional(), valor: z.number().nullable().optional(), podePagar: z.boolean().optional(),
}) })
const inicio = z.object({ success: z.literal(true), data: z.object({ url: z.string().url() }) })

export default function CheckoutMercadoPagoTeste({ projetoId }: { projetoId: string }) {
  const [dados,setDados] = useState<z.infer<typeof schema>['data'] | null>(null)
  const [erro,setErro] = useState(false)
  const [ocupado,setOcupado] = useState(false)
  const processando = useRef(false)
  const path = '/marketplace/mercado-pago/checkout-teste/' + encodeURIComponent(projetoId)
  const consultar = useCallback(async () => {
    try { setDados(schema.parse(await api.get<unknown>(path)).data); setErro(false) }
    catch { setDados(null) }
  }, [path])
  useEffect(() => { void consultar() }, [consultar])
  async function conferir() {
    if (processando.current) return
    processando.current=true; setOcupado(true); setErro(false)
    try {
      setDados(schema.parse(await api.post<unknown>(path + '/conferir')).data)
    } catch { setErro(true) }
    finally { processando.current=false; setOcupado(false) }
  }
  async function pagar() {
    if (processando.current) return
    processando.current=true; setOcupado(true); setErro(false)
    try {
      const { url } = inicio.parse(await api.post<unknown>(path)).data
      const destino = new URL(url)
      if (destino.protocol !== 'https:' || !['www.mercadopago.com.br','sandbox.mercadopago.com.br'].includes(destino.hostname) ||
          destino.port || destino.username || destino.password || !destino.pathname.startsWith('/checkout/')) throw new Error('Destino inválido')
      window.location.assign(destino.toString())
    } catch { setErro(true); processando.current=false; setOcupado(false) }
  }
  if (!dados?.disponivel) return null
  const valor = (dados.valor ?? 0)/100
  const status = dados.status === 'APROVADO' ? 'Pagamento fictício confirmado' :
    dados.status === 'EXPIRADO' ? 'Link expirado. Atualize o status para conferir se o pagamento chegou.' :
    dados.status === 'ABERTO' ? 'Aguardando pagamento de teste' : dados.status === 'REVISAR' || dados.status === 'CRIANDO' ? 'Checkout em revisão' : 'Aguardando início do teste'
  return <Card>
    <CardHeader><CardTitle className="text-base">Pagamento de teste — Mercado Pago</CardTitle></CardHeader>
    <CardContent className="space-y-3">
      <p className="text-sm text-muted-foreground">Use somente a conta compradora fictícia. Este piloto não movimenta o saldo do VIU.</p>
      <p className="text-sm font-medium" role="status">{status}</p>
      <p>{valor.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})} (fictício)</p>
      {dados.podePagar && !erro && <Button type="button" disabled={ocupado} onClick={pagar}>{ocupado ? 'Aguarde…' : dados.status === 'EXPIRADO' ? 'Gerar novo link de teste' : 'Abrir checkout de teste'}</Button>}
      <Button type="button" variant="outline" disabled={ocupado} onClick={conferir}>Atualizar status do teste</Button>
      {erro && <p role="alert" className="text-sm">Não foi possível concluir a operação de teste. Atualize o status antes de tentar novamente.</p>}
    </CardContent>
  </Card>
}
