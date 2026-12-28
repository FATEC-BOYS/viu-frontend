'use client';

import { useRef, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import Mascot from '@/components/atoms/Mascot';
import Sparkle from '@/components/atoms/Sparkle';
import StickerButton from '@/components/atoms/StickerButton';
import StitchedCard from '@/components/atoms/StitchedCard';
import StitchedInput from '@/components/atoms/StitchedInput';
import {
  CardContent, CardDescription, CardFooter, CardHeader, CardTitle,
} from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import Link from 'next/link';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { CaptchaTurnstile, captchaAuthAtivo } from '@/components/auth/CaptchaTurnstile';
import { loginSchema, validarCampos } from '@/lib/schemas';
import { destinoInternoSeguro, proximoSeguro } from '@/lib/redirectSeguro';

function LoginContent() {
  const router = useRouter();
  const search = useSearchParams();
  // `next` é entrada de quem montou o link, não destino confiável: só
  // caminho interno passa (open redirect mandava quem acabou de entrar
  // para site de terceiro, já confiante).
  const nextParam = proximoSeguro(search.get('next'));
  const destinoAposLogin = destinoInternoSeguro(nextParam);
  const { signIn, completeTwoFactorLogin } = useAuth();

  const [step, setStep] = useState<'login' | '2fa'>('login');
  /*
   * O desafio de 2FA mora só neste estado — memória da tela, nunca
   * localStorage. Ele é a prova assinada de que a senha já foi conferida
   * (vale 5 minutos) e o backend o exige na conclusão; guardá-lo em
   * storage o deixaria legível para qualquer script da página, junto do
   * código, sem a senha. Recarregar a página o perde de propósito: aí o
   * caminho é entrar de novo.
   */
  const [pendingDesafio2FA, setPendingDesafio2FA] = useState('');
  // Conta criada por terceiro, ainda sem senha: a mensagem é a do servidor
  // e o próximo passo é definir a senha em /recuperar.
  const [contaSemSenha, setContaSemSenha] = useState(false);

  // O cadastro manda `?email=` quando descobre que a conta já existe;
  // ignorar fazia a pessoa digitar tudo de novo justamente no passo em
  // que ela já estava confusa.
  const [email, setEmail] = useState(search.get('email') ?? '');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaVersion, setCaptchaVersion] = useState(0);
  // Estado não basta contra duplo Enter/clique: dois logins simultâneos
  // criam duas sessões e os cookies disputam; a que perde vira 401 logo
  // depois de "entrar". A trava é síncrona, como no cadastro.
  const sendingRef = useRef(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sendingRef.current || (captchaAuthAtivo && !captchaToken)) return;
    setMsg(null);
    setContaSemSenha(false);

    // Formato de e-mail e senha vazia são erros que dá para apontar no campo,
    // sem gastar uma ida ao servidor para voltar com "credenciais inválidas".
    // O e-mail vai aparado: espaço de colar não é formato inválido.
    const validacao = validarCampos(loginSchema, { email: email.trim(), senha: password });
    if (!validacao.ok) {
      setErros(validacao.erros);
      return;
    }
    setErros({});

    sendingRef.current = true;
    setSending(true);
    try {
      if (captchaToken) await signIn(email.trim(), password, captchaToken);
      else await signIn(email.trim(), password);
      router.push(destinoAposLogin);
    } catch (err: any) {
      if (err.message === '2FA_REQUIRED') {
        setPendingDesafio2FA(err.desafio2FA ?? '');
        setStep('2fa');
        return;
      }
      /*
       * Conta sem senha (criada pelo designer) volta 401 com código
       * CONTA_SEM_SENHA e a frase que diz o caminho. Ela sobe como veio —
       * rota pública de autenticação não passa pela tradução de "sessão
       * expirada" do cliente HTTP — e aqui só ganhamos o atalho para
       * definir a senha, em vez de deixar a pessoa relendo a frase.
       */
      if (err?.codigoServidor === 'CONTA_SEM_SENHA') {
        setContaSemSenha(true);
      }
      setMsg(err?.message ?? 'E-mail ou senha inválidos.');
    } finally {
      sendingRef.current = false;
      setSending(false);
      setCaptchaToken(null);
      setCaptchaVersion(version => version + 1);
    }
  };

  const handle2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setMsg(null);
    try {
      await completeTwoFactorLogin(pendingDesafio2FA, code);
      router.push(destinoAposLogin);
    } catch (err: any) {
      if (err?.desafioExpirado) {
        /*
         * Desafio vencido (5 minutos) ou perdido: outro código não resolve,
         * porque quem morreu foi a prova da senha. Volta para o login com a
         * explicação, em vez de deixar a pessoa tentando códigos contra um
         * desafio morto e concluindo que o autenticador quebrou.
         */
        setPendingDesafio2FA('');
        setCode('');
        setStep('login');
        setMsg(
          err?.message ??
            'A verificação em dois fatores expirou. Faça login novamente.',
        );
        return;
      }
      setMsg(err?.message ?? 'Código inválido. Tente novamente.');
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  if (step === '2fa') {
    return (
      <div className="mx-auto w-full max-w-md">
        <StitchedCard washi className="mx-auto w-full max-w-md">
          <CardHeader className="space-y-2 text-center">
            <Mascot pose="coracao" size={110} decorative className="mx-auto" />
            <CardTitle className="font-display text-2xl font-semibold">Verificação em dois fatores</CardTitle>
            <CardDescription>
              Digite o código de 6 dígitos do seu aplicativo autenticador (ou um código de backup).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handle2FA} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="code">Código</Label>
                <StitchedInput
                  id="code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  maxLength={10}
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\s/g, ''))}
                  disabled={sending}
                  className="text-center text-lg tracking-widest"
                  autoFocus
                />
              </div>
              {msg && (
                <p className="text-sm text-center text-destructive" aria-live="polite">{msg}</p>
              )}
              <StickerButton tone="mint" type="submit" className="w-full" disabled={sending || code.length < 6}>
                {sending ? 'Verificando...' : 'Verificar'}
              </StickerButton>
            </form>
          </CardContent>
          <CardFooter className="justify-center">
            <button
              type="button"
              className="text-sm text-muted-foreground hover:underline"
              onClick={() => { setStep('login'); setCode(''); setMsg(null); setPendingDesafio2FA(''); }}
            >
              Voltar para o login
            </button>
          </CardFooter>
        </StitchedCard>
      </div>
    );
  }

  return (
    <div className="mx-auto grid w-full max-w-4xl overflow-hidden rounded-[2rem] shadow-card lg:grid-cols-2">
      <section className="relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-lilac-soft to-pink-soft px-8 py-10 text-center lg:py-14">
        <Sparkle className="absolute left-8 top-8 size-5 rotate-12 opacity-70" />
        <Sparkle className="absolute bottom-10 right-10 size-4 -rotate-12 opacity-60" />
        <Mascot pose="oi" size={190} decorative />
        <h2 className="mt-4 font-display text-3xl font-semibold text-ink">Oi de novo! ♡</h2>
        <p className="mt-2 max-w-xs font-semibold text-muted-foreground">
          Suas artes tavam com saudade.
        </p>
        <p className="mt-6 max-w-xs text-sm leading-relaxed text-muted-foreground">
          Projetos, clientes e entregas em um só lugar — do primeiro rascunho ao aceite com data e hora.
        </p>
      </section>

      <StitchedCard className="w-full rounded-none shadow-none">
        <CardHeader className="space-y-2">
          <CardTitle className="font-display text-3xl font-semibold">Bem-vindo de volta</CardTitle>
          <CardDescription className="text-[15px]">Entre para continuar de onde parou.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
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
                aria-invalid={erros.email ? true : undefined}
                aria-describedby={erros.email ? 'email-erro' : undefined}
              />
              {erros.email && (
                <p id="email-erro" className="text-sm text-destructive">
                  {erros.email}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Senha</Label>
              <StitchedInput
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Digite sua senha"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={sending}
                aria-invalid={erros.senha ? true : undefined}
                aria-describedby={erros.senha ? 'senha-erro' : undefined}
                className="pr-11"
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                className="relative -mt-10 mb-3 ml-auto mr-3 flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              >
                {showPassword ? <EyeOff data-icon="inline-start" /> : <Eye data-icon="inline-start" />}
              </button>
              {erros.senha && (
                <p id="senha-erro" className="text-sm text-destructive">
                  {erros.senha}
                </p>
              )}
            </div>
            {msg && (
              <p className="text-sm text-center text-destructive" aria-live="polite">{msg}</p>
            )}
            {contaSemSenha && (
              <p className="text-sm text-center">
                <Link href="/recuperar" className="font-semibold text-primary hover:underline">
                  Definir minha senha
                </Link>
              </p>
            )}
            {captchaAuthAtivo && <CaptchaTurnstile key={captchaVersion} action="login" onToken={setCaptchaToken} />}
            <StickerButton tone="mint" type="submit" className="group w-full" disabled={sending || (captchaAuthAtivo && !captchaToken)}>
              {sending ? 'Entrando...' : <>Entrar <ArrowRight data-icon="inline-end" className="transition-transform group-hover:translate-x-0.5" /></>}
            </StickerButton>
          </form>
        </CardContent>
        <CardFooter className="flex flex-col gap-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <Link href="/recuperar" className="text-muted-foreground hover:underline">
            Esqueci minha senha
          </Link>
          {/* O `next` atravessa: quem caiu aqui vindo de uma arte e descobre
              que não tem conta não pode perder a volta ao trocar de tela. */}
          <Link
            href={nextParam ? `/cadastro?next=${encodeURIComponent(nextParam)}` : "/cadastro"}
            className="font-semibold text-primary hover:underline"
          >
            Criar conta
          </Link>
        </CardFooter>
      </StitchedCard>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginContent />
    </Suspense>
  );
}
