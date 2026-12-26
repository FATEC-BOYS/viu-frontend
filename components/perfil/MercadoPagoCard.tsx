'use client'

import { useEffect, useState, useRef } from 'react'
import { Wallet, Loader2, CheckCircle2, ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import StitchedCard from '@/components/atoms/StitchedCard'
import StickerButton from '@/components/atoms/StickerButton'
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
      if (dados.conectado || !dados.disponivel || typeof dados.modoTeste !== 'boolean' || dados.modoTeste !== status?.modoTeste) throw new Error('Status inesperado')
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

  // Só ofereça o vínculo quando a API confirmar disponibilidade e ambiente.
  if (!status?.disponivel || typeof status.modoTeste !== 'boolean') return null

  return (
    <StitchedCard className="lg:col-span-7">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <CardTitle className="flex items-center gap-2.5 font-display text-lg sm:text-xl">
            <span className="grid size-9 place-items-center rounded-full bg-sky-soft shadow-sticker-sm">
              <Wallet className="h-4.5 w-4.5" />
            </span>
            Mercado Pago
          </CardTitle>
          {status.conectado && (
            <p className="inline-flex items-center gap-2 rounded-full bg-mint-soft px-3 py-1 text-sm font-bold shadow-sticker-sm" role="status">
              <CheckCircle2 className="h-4 w-4" /> {status.modoTeste ? 'Conta de teste conectada' : 'Conta conectada'}
            </p>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          {status.modoTeste
            ? 'Conecte sua conta de teste para preparar o recebimento direto dos projetos. Ainda não há cobranças reais.'
            : status.pixDisponivel
              ? status.conectado
                ? 'O recebimento direto está habilitado para novas faturas. O Mercado Pago pode cobrar tarifas.'
                : 'Conecte sua conta Mercado Pago para receber diretamente pelas novas faturas.'
              : 'Conecte sua conta Mercado Pago ao VIU para preparar o recebimento direto dos projetos. As cobranças ainda não estão habilitadas.'}
        </p>
        {!status.conectado && (
          <StickerButton type="button" tone="mint" className="w-full gap-2 sm:w-auto" onClick={conectar} disabled={iniciando || confirmando || desvinculando}>
            {iniciando ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
            {iniciando ? 'Conectando…' : 'Conectar Mercado Pago'}
          </StickerButton>
        )}
        {(status.conectado || status.expiraEm) && (
          confirmando ? (
            <div className="space-y-3">
              <p className="text-sm">Remover o vínculo e as credenciais salvas no VIU? Para conectar novamente, será preciso autorizar a conta.</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button type="button" variant="destructive" className="w-full sm:w-auto" disabled={desvinculando} onClick={desvincular}>
                  {desvinculando ? 'Desvinculando…' : 'Confirmar desvinculação'}
                </Button>
                <Button type="button" variant="ghost" className="w-full sm:w-auto" disabled={desvinculando} onClick={() => setConfirmando(false)}>Cancelar</Button>
              </div>
            </div>
          ) : (
            <StickerButton type="button" tone="ghost" className="w-full sm:w-auto" disabled={iniciando} onClick={() => setConfirmando(true)}>Desvincular Mercado Pago</StickerButton>
          )
        )}
        {aviso && <p className="text-sm text-muted-foreground" role="status">{aviso}</p>}
      </CardContent>
    </StitchedCard>
  )
}
