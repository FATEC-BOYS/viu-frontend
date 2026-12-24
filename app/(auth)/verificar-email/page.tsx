'use client'

import { useRef, useState, useEffect, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import StickerButton from '@/components/atoms/StickerButton';
import StitchedCard from '@/components/atoms/StitchedCard';
import StitchedInput from '@/components/atoms/StitchedInput';
import {
  CardContent, CardDescription, CardFooter, CardHeader, CardTitle,
} from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { MailCheck, MailX, Loader2, Mail } from 'lucide-react'
import { proximoSeguro } from '@/lib/redirectSeguro'

type Status = 'idle' | 'verifying' | 'success' | 'error'

function VerificarEmailContent() {
  const search = useSearchParams()
  const token = search.get('token')
  // O cadastro manda o endereço na URL. Sem ele a tela só sabia falar em "o
  // e-mail cadastrado", e quem digitou errado ficava esperando um e-mail que
  // nunca ia chegar, sem nada na tela que ajudasse a perceber.
  const emailDoCadastro = search.get('email') ?? ''
  /*
   * A volta para onde a pessoa estava, quando ela chegou aqui vinda de uma
   * arte compartilhada. Como o cadastro não cria sessão, o login é a última
   * parada antes da arte — e é para lá que estes links precisam levar o `next`.
   */
  const proximo = proximoSeguro(search.get('next'))
  const urlDeLogin = proximo ? `/login?next=${encodeURIComponent(proximo)}` : '/login'

  const [status, setStatus] = useState<Status>(token ? 'verifying' : 'idle')
  const [errorMsg, setErrorMsg] = useState('')

  // Resend form
  const [email, setEmail] = useState(emailDoCadastro)
  const [resending, setResending] = useState(false)
  const [resent, setResent] = useState(false)

  // Uma vez só por montagem: o token é consumido na verificação, e uma
  // segunda chamada (StrictMode em dev, remontagem) voltaria "inválido"
  // para uma conta que acabou de ser confirmada.
  const verificacaoIniciada = useRef(false)
  useEffect(() => {
    if (!token || verificacaoIniciada.current) return
    verificacaoIniciada.current = true

    api.get<{ success: boolean }>(`/auth/verify-email?token=${encodeURIComponent(token)}`)
      .then(() => setStatus('success'))
      .catch((err: any) => {
        setErrorMsg(err?.message ?? 'Link inválido ou expirado.')
        setStatus('error')
      })
  }, [token])

  const [resendError, setResendError] = useState<string | null>(null)
  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault()
    setResending(true)
    setResendError(null)
    try {
      await api.post('/auth/resend-verification', { email: email.trim() })
      setResent(true)
    } catch (err: any) {
      /*
       * Anti-enumeração vale para "este e-mail existe?": a resposta sobre a
       * conta é sempre a mesma. Não vale para "o pedido chegou?": 429 e
       * rede caída significam que nada foi enviado, e dizer "novo link
       * enviado" fazia a pessoa esperar um e-mail que nunca viria.
       */
      if (err?.status === 429 || err?.status === 0 || (err?.status ?? 0) >= 500) {
        setResendError(
          err?.message ?? 'Não foi possível enviar agora. Tente de novo em instantes.',
        )
      } else {
        setResent(true)
      }
    } finally {
      setResending(false)
    }
  }

  // Verificando token...
  if (status === 'verifying') {
    return (
      <div className="mx-auto w-full max-w-md">
        <StitchedCard washi className="mx-auto w-full max-w-md">
          <CardHeader className="text-center">
            <div className="flex justify-center mb-2">
              <Loader2 className="h-10 w-10 animate-spin text-muted-foreground" />
            </div>
            <CardTitle className="text-2xl">Verificando...</CardTitle>
            <CardDescription>Aguarde enquanto confirmamos seu e-mail.</CardDescription>
          </CardHeader>
        </StitchedCard>
      </div>
    )
  }

  // Verificado com sucesso
  if (status === 'success') {
    return (
      <div className="mx-auto w-full max-w-md">
        <StitchedCard washi className="mx-auto w-full max-w-md">
          <CardHeader className="text-center">
            <div className="flex justify-center mb-2">
              <MailCheck className="h-10 w-10 text-primary" />
            </div>
            <CardTitle className="text-2xl">E-mail confirmado!</CardTitle>
            <CardDescription>
              Sua conta está ativa. Faça login para começar a usar o VIU.
            </CardDescription>
          </CardHeader>
          <CardFooter className="flex justify-center">
            <Button asChild>
              <Link href={urlDeLogin}>Fazer login</Link>
            </Button>
          </CardFooter>
        </StitchedCard>
      </div>
    )
  }

  // Token inválido / expirado
  if (status === 'error') {
    return (
      <div className="mx-auto w-full max-w-md">
        <StitchedCard washi className="mx-auto w-full max-w-md">
          <CardHeader className="text-center">
            <div className="flex justify-center mb-2">
              <MailX className="h-10 w-10 text-destructive" />
            </div>
            <CardTitle className="text-2xl">Link inválido</CardTitle>
            <CardDescription>{errorMsg} Solicite um novo link abaixo.</CardDescription>
          </CardHeader>
          <CardContent>
            {resent ? (
              <p className="text-sm text-center text-muted-foreground">
                Se o e-mail estiver pendente de verificação, você receberá um novo link em breve.
              </p>
            ) : (
              <form onSubmit={handleResend} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Seu e-mail</Label>
                  <StitchedInput
                    id="email"
                    type="email"
                    placeholder="seu@email.com"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={resending}
                  />
                </div>
                {resendError && (
                  <p className="text-sm text-center text-destructive" aria-live="polite">{resendError}</p>
                )}
                <StickerButton tone="mint" type="submit" className="w-full" disabled={resending}>
                  {resending ? 'Enviando...' : 'Reenviar link de verificação'}
                </StickerButton>
              </form>
            )}
          </CardContent>
          <CardFooter className="flex justify-center text-sm">
            <Link href={urlDeLogin} className="text-muted-foreground hover:underline">
              Voltar para o login
            </Link>
          </CardFooter>
        </StitchedCard>
      </div>
    )
  }

  // Sem token — mostrado após o cadastro
  return (
    <div className="mx-auto w-full max-w-md">
      <StitchedCard washi className="mx-auto w-full max-w-md">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-2">
            <Mail className="h-10 w-10 text-primary" />
          </div>
          <CardTitle className="text-2xl">Verifique seu e-mail</CardTitle>
          <CardDescription>
            {emailDoCadastro ? (
              <>
                Enviamos um link de confirmação para{' '}
                <strong className="text-foreground">{emailDoCadastro}</strong>. Clique nele
                para ativar sua conta. O link vale por 24 horas. Verifique também a pasta de spam.
              </>
            ) : (
              <>
                Enviamos um link de confirmação para o e-mail cadastrado. Clique nele para
                ativar sua conta. Verifique também a pasta de spam.
              </>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {resent ? (
            <p className="text-sm text-center text-muted-foreground">
              Novo link enviado. Verifique sua caixa de entrada.
            </p>
          ) : (
            <form onSubmit={handleResend} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Não recebeu? Reenviar para:</Label>
                <StitchedInput
                  id="email"
                  type="email"
                  placeholder="seu@email.com"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={resending}
                />
              </div>
              {resendError && (
                <p className="text-sm text-center text-destructive" aria-live="polite">{resendError}</p>
              )}
              <Button type="submit" variant="outline" className="w-full" disabled={resending}>
                {resending ? 'Enviando...' : 'Reenviar link'}
              </Button>
            </form>
          )}
        </CardContent>
        <CardFooter className="flex justify-center text-sm">
          <Link href={urlDeLogin} className="text-muted-foreground hover:underline">
            Já verificou? Fazer login
          </Link>
        </CardFooter>
      </StitchedCard>
    </div>
  )
}

export default function VerificarEmailPage() {
  return (
    <Suspense fallback={
      <div className="mx-auto w-full max-w-md">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    }>
      <VerificarEmailContent />
    </Suspense>
  )
}
