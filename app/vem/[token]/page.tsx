'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import Mascot from '@/components/atoms/Mascot'
import StickerButton from '@/components/atoms/StickerButton'
import StitchedCard from '@/components/atoms/StitchedCard'
import { useAuth } from '@/contexts/AuthContext'
import { conviteDesignerApi } from '@/lib/conviteDesigner'

type Estado =
  | { fase: 'carregando' }
  | { fase: 'aberto'; cliente: string }
  | { fase: 'invalido' }
  | { fase: 'erro' }

const invalido = (err: unknown) => (err as { status?: number })?.status === 404

/**
 * O convite que um cliente mandou ao designer dele.
 *
 * Cadastro e login voltam para cá pelo `next`, e o aceite é sempre este botão:
 * um caminho só, tenha a pessoa conta ou não.
 */
export default function ConviteDoClientePage() {
  const token = String(useParams<{ token: string }>()?.token ?? '')
  const router = useRouter()
  const { user, loading } = useAuth()
  const [estado, setEstado] = useState<Estado>({ fase: 'carregando' })
  const [aceitando, setAceitando] = useState(false)

  const carregar = useCallback(() => {
    let vivo = true
    setEstado({ fase: 'carregando' })
    conviteDesignerApi
      .ler(token)
      .then((cliente) => { if (vivo) setEstado({ fase: 'aberto', cliente }) })
      .catch((err) => { if (vivo) setEstado({ fase: invalido(err) ? 'invalido' : 'erro' }) })
    return () => { vivo = false }
  }, [token])
  useEffect(carregar, [carregar])

  async function aceitar() {
    setAceitando(true)
    try {
      const cliente = await conviteDesignerApi.aceitar(token)
      toast.success(`${cliente} já está na sua carteira ♡`)
      router.replace('/dashboard')
    } catch (err) {
      setAceitando(false)
      if (invalido(err)) setEstado({ fase: 'invalido' })
      else toast.error((err as Error)?.message ?? 'Não foi possível aceitar agora.')
    }
  }

  const volta = encodeURIComponent(`/vem/${encodeURIComponent(token)}`)

  return (
    <main className="paper-grid grid min-h-dvh place-items-center p-4">
      <StitchedCard washi className="w-full max-w-md items-center gap-3 px-6 py-9 text-center">
        {estado.fase === 'carregando' || loading ? (
          <p role="status" className="flex items-center gap-2 py-10 font-semibold text-muted-foreground">
            <Loader2 aria-hidden className="size-4 animate-spin" /> Abrindo o convite…
          </p>
        ) : estado.fase === 'aberto' ? (
          <>
            <Mascot pose="coracao" size={140} decorative />
            <h1 className="text-balance font-display text-2xl font-semibold leading-tight">{estado.cliente} te chamou pro VIU</h1>
            <p className="font-semibold text-muted-foreground">
              Você manda a arte, {estado.cliente} comenta em cima dela e aprova. Tudo guardado num lugar só.
            </p>
            {!user ? (
              <div className="mt-2 flex w-full flex-col gap-3">
                <StickerButton asChild><Link href={`/cadastro?next=${volta}`}>Criar minha conta de designer</Link></StickerButton>
                <StickerButton asChild tone="ghost"><Link href={`/login?next=${volta}`}>Já tenho conta</Link></StickerButton>
              </div>
            ) : user.tipo === 'DESIGNER' ? (
              <StickerButton className="mt-2" onClick={() => void aceitar()} disabled={aceitando}>
                {aceitando && <Loader2 className="animate-spin" />}
                Aceitar convite
              </StickerButton>
            ) : (
              <p className="mt-2 rounded-2xl bg-butter-soft px-4 py-3 text-sm font-semibold">
                Este convite é para contas de designer, e você entrou com outra. Mande o link para o seu designer.
              </p>
            )}
          </>
        ) : estado.fase === 'invalido' ? (
          <>
            <Mascot pose="dormindo" size={140} decorative />
            <h1 className="font-display text-2xl font-semibold">Este convite não vale mais</h1>
            <p className="font-semibold text-muted-foreground">Ele venceu ou já foi usado. Peça um link novo a quem te chamou.</p>
          </>
        ) : (
          <>
            <h1 className="font-display text-2xl font-semibold">Não conseguimos abrir o convite</h1>
            <p className="font-semibold text-muted-foreground">Ele continua valendo. Tente de novo em instantes.</p>
            <StickerButton tone="ghost" onClick={carregar}>Tentar de novo</StickerButton>
          </>
        )}
      </StitchedCard>
    </main>
  )
}
