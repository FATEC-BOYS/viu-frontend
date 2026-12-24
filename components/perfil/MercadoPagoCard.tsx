'use client'

import { useEffect, useState, useRef } from 'react'
import { Wallet, Loader2, CheckCircle2, ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { obterStatusMarketplace, iniciarConexaoMarketplace, desvincularMarketplace, type StatusMarketplace } from '@/lib/mercadoPagoMarketplace'

export default function MercadoPagoCard() {
  const [status, setStatus] = useState<StatusMarketplace | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [iniciando, setIniciando] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const [desvinculando, setDesvinculando] = useState(false)
  const desvinculandoRef = useRef(false)
  const iniciandoRef = useRef(false)
  const retorno = useRef<string | null>(null)

  useEffect(() => {
    const url = new URL(window.location.href)
    if (url.searchParams.has('mercadoPago')) {
      retorno.current = url.searchParams.get('mercadoPago')
      url.searchParams.delete('mercadoPago')
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
    }
    let ativo = true
    obterStatusMarketplace().then(dados => {
      if (!ativo) return
      setStatus(dados)
      // Um parâmetro de URL não prova que o vínculo ficou ativo; somente a API.
      if (retorno.current === 'conectado' && !dados.conectado) {
        setAviso('Não foi possível confirmar o vínculo. Tente novamente.')
      } else if (retorno.current === 'cancelado') {
        setAviso('Conexão cancelada. Você pode tentar novamente.')
      } else if (retorno.current === 'erro') {
        setAviso('Não foi possível conectar esta conta. Tente novamente.')
      }
    }).catch(() => {
      // Compatibilidade com o backend anterior e com a flag desligada:
      // não ofereça uma conexão que não foi confirmada como disponível.
      if (ativo) setStatus(null)
    })
    return () => { ativo = false }
  }, [])

  async function conectar() {
    if (iniciandoRef.current || confirmando || desvinculandoRef.current) return
    iniciandoRef.current = true
    setIniciando(true)
    setAviso(null)
    try {
      const url = await iniciarConexaoMarketplace()
      window.location.assign(url)
    } catch {
      setAviso('Não foi possível iniciar a conexão. Tente novamente.')
      iniciandoRef.current = false
      setIniciando(false)
    }
  }

  async function desvincular() {
    if (desvinculandoRef.current || iniciandoRef.current) return
    desvinculandoRef.current = true
    setDesvinculando(true)
    setAviso(null)
    try {
      const dados = await desvincularMarketplace()
      if (dados.conectado || !dados.disponivel || dados.modoTeste !== true) throw new Error('Status inesperado')
      setStatus(dados)
      setConfirmando(false)
      setAviso('Conta desvinculada do VIU. Para revogar a autorização no provedor, acesse sua conta Mercado Pago.')
    } catch {
      setAviso('Não foi possível confirmar a desvinculação. Tente novamente.')
    } finally {
      desvinculandoRef.current = false
      setDesvinculando(false)
    }
  }

  // Piloto: não mostra o botão se o serviço não confirmar modo de teste.
  if (!status?.disponivel || status.modoTeste !== true) return null

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Wallet className="h-4 w-4" />
          Mercado Pago
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Conecte sua conta de teste para preparar o recebimento direto dos projetos. Ainda não há cobranças reais.
        </p>
        {status.conectado ? (
          <p className="flex items-center gap-2 text-sm font-medium text-emerald-600 dark:text-emerald-400" role="status">
            <CheckCircle2 className="h-4 w-4" /> Conta de teste conectada
          </p>
        ) : (
          <Button type="button" className="w-full gap-2" onClick={conectar} disabled={iniciando || confirmando || desvinculando}>
            {iniciando ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
            {iniciando ? 'Conectando…' : 'Conectar Mercado Pago'}
          </Button>
        )}
        {(status.conectado || status.expiraEm) && (
          confirmando ? (
            <div className="space-y-2">
              <p className="text-sm">Remover o vínculo e as credenciais salvas no VIU? Para conectar novamente, será preciso autorizar a conta.</p>
              <Button type="button" variant="destructive" disabled={desvinculando} onClick={desvincular}>
                {desvinculando ? 'Desvinculando…' : 'Confirmar desvinculação'}
              </Button>
              <Button type="button" variant="ghost" disabled={desvinculando} onClick={() => setConfirmando(false)}>Cancelar</Button>
            </div>
          ) : (
            <Button type="button" variant="outline" disabled={iniciando} onClick={() => setConfirmando(true)}>Desvincular Mercado Pago</Button>
          )
        )}
        {aviso && <p className="text-sm text-muted-foreground" role="status">{aviso}</p>}
      </CardContent>
    </Card>
  )
}
