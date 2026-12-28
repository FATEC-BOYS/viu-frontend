'use client'

import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import StickerButton from '@/components/atoms/StickerButton';
import StitchedCard from '@/components/atoms/StitchedCard';
import StitchedInput from '@/components/atoms/StitchedInput';
import { CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { CaptchaTurnstile, captchaAuthAtivo } from '@/components/auth/CaptchaTurnstile'
import { MailCheck } from 'lucide-react'

function RecuperarPageConteudo() {
  /*
   * `?email=` vem da tela de cadastro, quando ela descobre que já existe conta
   * com aquele endereço. Sem isto a pessoa acabava de digitar o e-mail e teria
   * que digitar de novo — no passo em que ela já está confusa por ter sido
   * recusada num cadastro que nunca pediu.
   */
  const searchParams = useSearchParams()
  const [email, setEmail] = useState(searchParams.get('email') ?? '')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaVersion, setCaptchaVersion] = useState(0)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (sending || (captchaAuthAtivo && !captchaToken)) return
    setSending(true)
    setErro(null)

    try {
      await api.post('/auth/forgot-password', { email: email.trim(), ...(captchaToken ? { captchaToken } : {}) })
      setSent(true)
    } catch (err: any) {
      /*
       * A ambiguidade é sobre a conta existir, não sobre o pedido ter
       * chegado: 429/rede/5xx significam que nenhum e-mail saiu, e a tela
       * de "verifique seu e-mail" faria a pessoa esperar à toa — e depois
       * concluir que o login/recuperação não funciona.
       */
      if (err?.status === 400 || err?.status === 429 || err?.status === 0 || (err?.status ?? 0) >= 500) {
        setErro(err?.message ?? 'Não foi possível enviar agora. Tente de novo em instantes.')
      } else {
        setSent(true)
      }
    } finally {
      setSending(false)
      setCaptchaToken(null)
      setCaptchaVersion(version => version + 1)
    }
  }

  if (sent) {
    return (
      <div className="mx-auto w-full max-w-md">
        <StitchedCard washi className="mx-auto w-full max-w-md">
          <CardHeader className="text-center">
            <div className="flex justify-center mb-2">
              <MailCheck className="h-10 w-10 text-primary" />
            </div>
            <CardTitle className="text-2xl">Verifique seu e-mail</CardTitle>
            <CardDescription>
              Se <strong>{email}</strong> estiver cadastrado, você receberá um link
              de redefinição em breve. O link vale por 1 hora. Verifique também a pasta de spam.
            </CardDescription>
          </CardHeader>
          <CardFooter className="flex justify-center text-sm">
            <Link href="/login" className="text-primary hover:underline">
              Voltar para o login
            </Link>
          </CardFooter>
        </StitchedCard>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-md">
      <StitchedCard washi className="mx-auto w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">Esqueci minha senha</CardTitle>
          <CardDescription>Informe o e-mail da sua conta para solicitar um link e criar uma nova senha.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">E-mail</Label>
              <StitchedInput
                id="email"
                type="email"
                autoComplete="email"
                placeholder="seu@email.com"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={sending}
              />
            </div>

            {erro && (
              <p className="text-sm text-center text-destructive" aria-live="polite">{erro}</p>
            )}
            {captchaAuthAtivo && <CaptchaTurnstile key={captchaVersion} action="forgot" onToken={setCaptchaToken} />}
            <StickerButton tone="mint" type="submit" className="w-full" disabled={sending || (captchaAuthAtivo && !captchaToken)}>
              {sending ? 'Enviando...' : 'Enviar link de recuperação'}
            </StickerButton>
          </form>
        </CardContent>
        <CardFooter className="flex justify-center text-sm">
          <Link href="/login" className="text-primary hover:underline">
            Voltar para o login
          </Link>
        </CardFooter>
      </StitchedCard>
    </div>
  )
}

/*
 * `useSearchParams` exige fronteira de Suspense no App Router — mesmo padrão
 * que a tela de login já usa.
 */
export default function RecuperarPage() {
  return (
    <Suspense>
      <RecuperarPageConteudo />
    </Suspense>
  )
}
