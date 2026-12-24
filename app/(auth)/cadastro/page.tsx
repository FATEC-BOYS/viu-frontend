"use client";

import { useMemo, useRef, useState, useId, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";

import { Button } from "@/components/ui/button";
import StickerButton from "@/components/atoms/StickerButton";
import {
  CardContent, CardDescription, CardFooter, CardHeader, CardTitle,
} from "@/components/ui/card";
import StitchedCard from "@/components/atoms/StitchedCard";
import Mascot from "@/components/atoms/Mascot";
import Sparkle from "@/components/atoms/Sparkle";
import StitchedInput from "@/components/atoms/StitchedInput";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { Eye, EyeOff, Check, X, Mail, User, Shield } from "lucide-react";
import { CaptchaTurnstile, captchaAtivo } from "@/components/auth/CaptchaTurnstile";
import { proximoSeguro } from "@/lib/redirectSeguro";
import { senhaForteSchema } from "@/lib/schemas";

type Tipo = "DESIGNER" | "CLIENTE";

const STEPS = { ROLE: 0, EMAIL_NOME: 1, PASSWORD: 2 } as const;

/* ---------------------------------- helpers ---------------------------------- */
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;
const COMMON_SEQUENCES = [
  "1234", "12345", "123456", "qwer", "asdf", "zxcv",
  "abcd", "0000", "1111", "password", "senha", "qwerty"
];

function suggestEmailFix(email: string) {
  const m = email.match(/@(gmai|gmal|gmial|gmail\.c|gmail\.co)$/i);
  if (m) return "Você quis dizer @gmail.com?";
  return null;
}
function splitEmailParts(email?: string) {
  if (!email) return [];
  const [local, domain] = email.toLowerCase().split("@");
  const domainParts = (domain || "").split(".").filter(Boolean);
  return [local, ...domainParts].filter((s) => s && s.length >= 3);
}
function containsAny(h: string, needles: string[]) {
  return needles.some((n) => n && h.includes(n));
}

function validatePassword(pwd: string, opts?: { minLength?: number; email?: string }) {
  const min = opts?.minLength ?? 12;
  const lengthOK = pwd.length >= min;
  const lowerOK = /[a-z]/.test(pwd);
  const upperOK = /[A-Z]/.test(pwd);
  const numberOK = /\d/.test(pwd);
  const symbolOK = /[^A-Za-z0-9]/.test(pwd);

  const lowered = pwd.toLowerCase();
  const parts = splitEmailParts(opts?.email);
  const notEmailPart = !containsAny(lowered, parts);

  const noCommonSeq =
    !containsAny(lowered, COMMON_SEQUENCES) &&
    !/(.)\1{2,}/.test(pwd);

  let rawScore = 0;
  if (lengthOK) rawScore++;
  if (lowerOK && upperOK) rawScore++;
  if (numberOK) rawScore++;
  if (symbolOK) rawScore++;
  if (notEmailPart && noCommonSeq) rawScore = Math.min(4, rawScore + 1);
  if (pwd.length < Math.max(8, min - 2)) rawScore = Math.min(rawScore, 2);

  const suggestions: string[] = [];
  if (!lengthOK) suggestions.push(`Use ao menos ${min} caracteres.`);
  if (!(lowerOK && upperOK)) suggestions.push("Misture maiúsculas e minúsculas.");
  if (!numberOK) suggestions.push("Inclua pelo menos um número.");
  if (!symbolOK) suggestions.push("Inclua um símbolo (ex.: !@#$%).");
  if (!notEmailPart) suggestions.push("Evite usar partes do seu e-mail.");
  if (!noCommonSeq) suggestions.push("Evite sequências fáceis ou repetições.");

  return {
    lengthOK, lowerOK, upperOK, numberOK, symbolOK,
    notEmailPart, noCommonSeq,
    score: Math.max(0, Math.min(4, rawScore)) as 0 | 1 | 2 | 3 | 4,
    suggestions,
  };
}

/* --------------------------- sub-blocos (inline) --------------------------- */

function RoleSelector({
  value, onChange, disabled,
}: { value: Tipo | null; onChange: (t: Tipo) => void; disabled?: boolean }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Tipo de conta">
      {(["DESIGNER", "CLIENTE"] as const).map((t) => {
        const active = value === t;
        const isDesigner = t === "DESIGNER";
        return (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={active}
            className={cn(
              "group relative min-h-32 rounded-2xl border p-4 text-left transition-all duration-200",
              "hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
              active
                ? "border-primary bg-primary/[0.06] shadow-[0_0_0_3px_hsl(var(--primary)/.12)]"
                : "border-border/80 bg-background/70"
            )}
            onClick={() => onChange(t)}
            disabled={disabled}
          >
            <div className="flex items-start justify-between gap-3">
              <span className={cn(
                "flex size-10 items-center justify-center rounded-xl transition-colors",
                active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground group-hover:text-foreground"
              )}>
                {isDesigner ? <Shield className="h-5 w-5" /> : <User className="h-5 w-5" />}
              </span>
              <span className={cn(
                "mt-1 size-4 rounded-full border-2 transition-colors",
                active ? "border-primary bg-primary ring-2 ring-primary/20" : "border-muted-foreground/30"
              )} />
            </div>
            <p className="mt-4 font-semibold tracking-tight">{isDesigner ? "Sou designer" : "Sou cliente"}</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {isDesigner
                ? "Gerencie projetos, clientes e entregas em um só lugar."
                : "Acompanhe seus projetos e revise materiais compartilhados."}
            </p>
          </button>
        );
      })}
    </div>
  );
}

function EmailInput({
  value, onChange, disabled, autoFocus,
}: {
  value: string; onChange: (v: string, isValid: boolean) => void;
  disabled?: boolean; autoFocus?: boolean;
}) {
  const id = useId();
  const trimmed = value.trim();
  const valid = useMemo(() => emailRegex.test(trimmed), [trimmed]);
  const hint = useMemo(() => suggestEmailFix(trimmed), [trimmed]);

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>E-mail</Label>
      <div className="relative">
        <Mail className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <StitchedInput
          id={id}
          type="email"
          className="pl-8"
          value={value}
          onChange={(e) => onChange(e.target.value, emailRegex.test(e.target.value.trim()))}
          autoComplete="email"
          inputMode="email"
          spellCheck={false}
          autoFocus={autoFocus}
          aria-invalid={value ? (!valid || !!hint) : undefined}
          disabled={disabled}
          placeholder="seu@email.com"
        />
      </div>
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
      {!valid && value && (
        <p className="text-[11px] text-destructive">Digite um e-mail válido.</p>
      )}
    </div>
  );
}

function NomeInput({
  value, onChange, disabled,
}: {
  value: string; onChange: (v: string) => void; disabled?: boolean;
}) {
  const id = useId();
  const valid = value.trim().length >= 2;
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>Nome</Label>
      <StitchedInput
        id={id}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="name"
        placeholder="Seu nome"
        disabled={disabled}
        aria-invalid={value && !valid ? true : undefined}
      />
      {value && !valid && (
        <p className="text-[11px] text-destructive">Use ao menos 2 caracteres.</p>
      )}
    </div>
  );
}

function StrengthBar({ score }: { score: 0 | 1 | 2 | 3 | 4 }) {
  const labels = ["Muito fraca", "Fraca", "Ok", "Boa", "Excelente"];
  return (
    <div className="space-y-1">
      <div className="flex gap-1">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className={cn(
              "h-1.5 w-full rounded-full",
              i < score ? "bg-primary" : "bg-muted"
            )}
          />
        ))}
      </div>
      <p className="text-[11px] text-muted-foreground">{labels[score]}</p>
    </div>
  );
}

function PasswordInputs({
  email, password, setPassword, confirm, setConfirm, disabled, onStrongChange,
  aceitou, setAceitou,
}: {
  email: string;
  password: string;
  setPassword: (v: string) => void;
  confirm: string;
  setConfirm: (v: string) => void;
  disabled?: boolean;
  onStrongChange?: (ok: boolean) => void;
  aceitou: boolean;
  setAceitou: (v: boolean) => void;
}) {
  const [show, setShow] = useState(false);
  const [show2, setShow2] = useState(false);
  const v = useMemo(() => validatePassword(password, { email, minLength: 12 }), [password, email]);

  useEffect(() => {
    onStrongChange?.(v.score >= 3 && v.lengthOK && v.numberOK && v.symbolOK && v.lowerOK && v.upperOK);
  }, [v, onStrongChange]);

  const confirmOK = confirm.length > 0 && confirm === password;

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="cadastro-senha">Senha</Label>
        <div className="relative">
          <StitchedInput
            id="cadastro-senha"
            type={show ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            aria-invalid={password ? (!v.lengthOK || !confirmOK ? true : false) : undefined}
            disabled={disabled}
            placeholder="••••••••"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "Ocultar senha" : "Mostrar senha"}
            disabled={disabled}
          >
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </Button>
        </div>

        <StrengthBar score={v.score} />

        {password && (
          <details className="text-[11px] text-muted-foreground">
            <summary className="cursor-pointer hover:text-foreground transition-colors">
              Requisitos da senha
            </summary>
            <ul className="mt-2 space-y-1 pl-1">
              <li className="flex items-center gap-1.5">
                {v.lengthOK ? <Check className="h-3 w-3 text-green-600 dark:text-green-400 shrink-0" /> : <X className="h-3 w-3 text-muted-foreground shrink-0" />}
                <span className={v.lengthOK ? "text-foreground" : "text-muted-foreground"}>Mín. 12 caracteres</span>
              </li>
              <li className="flex items-center gap-1.5">
                {v.lowerOK && v.upperOK ? <Check className="h-3 w-3 text-green-600 dark:text-green-400 shrink-0" /> : <X className="h-3 w-3 text-muted-foreground shrink-0" />}
                <span className={(v.lowerOK && v.upperOK) ? "text-foreground" : "text-muted-foreground"}>Maiúsculas e minúsculas</span>
              </li>
              <li className="flex items-center gap-1.5">
                {v.numberOK ? <Check className="h-3 w-3 text-green-600 dark:text-green-400 shrink-0" /> : <X className="h-3 w-3 text-muted-foreground shrink-0" />}
                <span className={v.numberOK ? "text-foreground" : "text-muted-foreground"}>Pelo menos um número</span>
              </li>
              <li className="flex items-center gap-1.5">
                {v.symbolOK ? <Check className="h-3 w-3 text-green-600 dark:text-green-400 shrink-0" /> : <X className="h-3 w-3 text-muted-foreground shrink-0" />}
                <span className={v.symbolOK ? "text-foreground" : "text-muted-foreground"}>Pelo menos um símbolo</span>
              </li>
              <li className="flex items-center gap-1.5">
                {v.notEmailPart ? <Check className="h-3 w-3 text-green-600 dark:text-green-400 shrink-0" /> : <X className="h-3 w-3 text-muted-foreground shrink-0" />}
                <span className={v.notEmailPart ? "text-foreground" : "text-muted-foreground"}>Evite partes do e-mail</span>
              </li>
              <li className="flex items-center gap-1.5">
                {v.noCommonSeq ? <Check className="h-3 w-3 text-green-600 dark:text-green-400 shrink-0" /> : <X className="h-3 w-3 text-muted-foreground shrink-0" />}
                <span className={v.noCommonSeq ? "text-foreground" : "text-muted-foreground"}>Evite sequências óbvias</span>
              </li>
            </ul>
          </details>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="cadastro-confirmar-senha">Confirmar senha</Label>
        <div className="relative">
          <StitchedInput
            id="cadastro-confirmar-senha"
            type={show2 ? "text" : "password"}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            aria-invalid={confirm ? (!confirmOK ? true : false) : undefined}
            disabled={disabled}
            placeholder="••••••••"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8"
            onClick={() => setShow2((s) => !s)}
            aria-label={show2 ? "Ocultar confirmação" : "Mostrar confirmação"}
            disabled={disabled}
          >
            {show2 ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </Button>
        </div>
        {!!confirm && confirm !== password && (
          <p className="text-[11px] text-destructive">As senhas não coincidem.</p>
        )}
      </div>

      {/*
        O aceite dos termos, no último passo — é o clique que cria a conta.

        Antes disto o produto gravava um aceite na CRIAÇÃO DO PROJETO, com uma
        versão "1.0" que não apontava para documento nenhum. Provava que alguém
        clicou, não o que leu, e no momento errado: os termos regem a conta, não
        o projeto.

        O link abre em outra aba de propósito. Mandar a pessoa embora do
        formulário meio preenchido para ler o que está aceitando é como se
        escondesse o texto.
      */}
      <div className="flex items-start gap-2 rounded-lg border p-3">
        <Checkbox
          id="aceite-termos"
          checked={aceitou}
          onCheckedChange={(v) => setAceitou(v === true)}
          disabled={disabled}
          className="mt-0.5"
        />
        <Label htmlFor="aceite-termos" className="text-sm font-normal leading-snug">
          Li e aceito os{" "}
          <a
            href="/termos"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2"
          >
            termos de uso e o aviso de privacidade
          </a>
          .
        </Label>
      </div>
    </div>
  );
}

function Stepper({
  canBack, canNext, onBack, onNext, isLastStep, submitting,
}: {
  canBack: boolean; canNext: boolean; onBack(): void; onNext(): void;
  isLastStep: boolean; submitting?: boolean;
}) {
  return (
    <div className="flex items-center justify-between w-full">
      <Button type="button" variant="ghost" onClick={onBack} disabled={!canBack || submitting}>
        Voltar
      </Button>
      <StickerButton tone="pink" type={isLastStep ? "submit" : "button"} onClick={isLastStep ? undefined : onNext} disabled={!canNext || submitting}>
        {isLastStep ? (submitting ? "Criando…" : "Criar conta") : "Continuar"}
      </StickerButton>
    </div>
  );
}

/* ---------------------------------- página ---------------------------------- */

export default function CadastroPage() {
  const router = useRouter();
  // De onde a pessoa veio — uma arte compartilhada, quase sempre. Ver o
  // comentário no `router.replace` abaixo.
  // Só caminho interno atravessa: `next` externo aqui viraria open
  // redirect no login, duas telas depois.
  const proximo = proximoSeguro(useSearchParams().get("next"));
  const { signIn } = useAuth();

  const [step, setStep] = useState<number>(STEPS.ROLE);
  const [tipo, setTipo] = useState<Tipo | null>(null);
  const [email, setEmail] = useState("");
  const [emailValid, setEmailValid] = useState(false);
  const [nome, setNome] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  /*
   * O aceite dos termos da plataforma.
   *
   * Começa desmarcado e é o usuário quem marca. Nasce marcado é aceite que
   * ninguém deu — e o registro que o servidor grava (versão, hash, IP) só vale
   * se o clique for real.
   */
  const [aceitou, setAceitou] = useState(false);

  const sendingRef = useRef(false);
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  /*
   * "Este e-mail já tem conta" não é o mesmo tipo de erro que os outros.
   *
   * Nos outros, o próximo passo é tentar de novo. Neste, não existe tentar de
   * novo — e ele acontece bastante com quem NUNCA pediu conta: o designer
   * cadastrou o cliente pelo wizard, e meses depois o cliente vem se cadastrar
   * sozinho. Ele via "Email já está em uso", não tinha senha nenhuma (a conta
   * nasceu com uma aleatória que ninguém conhece) e parava ali.
   *
   * A saída sempre existiu — definir a senha pelo fluxo de recuperação —, só
   * não estava escrita em lugar nenhum.
   */
  const [emailJaTemConta, setEmailJaTemConta] = useState(false);

  const canNext = useMemo(() => {
    if (step === STEPS.ROLE) return !!tipo;
    if (step === STEPS.EMAIL_NOME) return emailValid && nome.trim().length >= 2;
    if (step === STEPS.PASSWORD) {
      const match = confirm.length > 0 && confirm === password;
      // A regra é a do backend (senhaForteSchema espelha o servidor):
      // antes bastavam 12 caracteres para liberar o botão, e a recusa só
      // chegava depois do envio. Sem o aceite o servidor também devolve
      // 400 — travar aqui evita bater numa porta que já se sabe fechada.
      return senhaForteSchema.safeParse(password).success && match && aceitou;
    }
    return false;
  }, [step, tipo, emailValid, nome, password, confirm, aceitou]);

  const isLast = step === STEPS.PASSWORD;

  // `null` enquanto o desafio não foi resolvido. Com o captcha ligado, enviar
  // sem token só renderia um 400 do servidor — melhor não deixar chegar lá.
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const faltaCaptcha = captchaAtivo && !captchaToken;

  const handleBack = () => setStep((s) => Math.max(0, s - 1));
  const handleNext = () => setStep((s) => Math.min(STEPS.PASSWORD, s + 1));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (sendingRef.current) return;
    if (!isLast || !canNext) return;

    try {
      sendingRef.current = true;
      setSending(true);
      setMsg(null);
      setEmailJaTemConta(false);

      // Conta nova nasce com o e-mail normalizado (aparado, minúsculas):
      // o backend compara e-mail como texto exato, então gravar
      // "Ana@Exemplo.com" criava uma conta que o login em minúsculas —
      // o jeito que todo mundo digita — nunca encontrava.
      const emailNormalizado = email.trim().toLowerCase();
      await api.post('/auth/register', {
        nome: nome.trim(),
        email: emailNormalizado,
        senha: password,
        tipo: tipo ?? 'DESIGNER',
        // O servidor grava versão, hash do texto, IP e user-agent a partir
        // disto. Sem o campo, `POST /auth/register` recusa com 400.
        aceiteTermos: true,
        // Ignorado pelo servidor quando o captcha está desligado.
        ...(captchaToken ? { captchaToken } : {}),
      });

      // O e-mail viaja para a próxima tela poder dizer para onde o link foi.
      // Sem isso ela só conseguia falar em "seu e-mail", e quem digitou errado
      // não tinha como perceber.
      /*
       * O `next` segue junto até o fim.
       *
       * Quem chega aqui por um link de arte compartilhada veio para comentar
       * numa arte específica, e não tem outro endereço para ela além do link
       * que recebeu. O cadastro não cria sessão — só o login cria —, então a
       * volta precisa atravessar esta tela e a de verificação até o login, ou
       * a pessoa termina no dashboard sem ideia de como voltar.
       */
      router.replace(
        `/verificar-email?email=${encodeURIComponent(emailNormalizado)}${proximo ? `&next=${encodeURIComponent(proximo)}` : ""}`,
      );
    } catch (err: any) {
      // Pelo `codigo`, não pela frase: a mensagem é copy e vai mudar.
      if (err?.body?.codigo === 'EMAIL_EM_USO') {
        setEmailJaTemConta(true);
        setMsg(null);
      } else {
        setMsg(err?.message ?? 'Erro inesperado ao cadastrar.');
      }
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-4xl overflow-hidden rounded-[2rem] shadow-card lg:grid-cols-2">
      <section className="relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-lilac-soft to-pink-soft px-8 py-8 text-center lg:py-14">
        <Sparkle className="absolute left-8 top-8 size-5 rotate-12 opacity-70" />
        <Sparkle className="absolute bottom-10 right-10 size-4 -rotate-12 opacity-60" />
        <Mascot pose="oi" size={140} decorative />
        <h2 className="mt-4 font-display text-3xl font-semibold text-ink">Oi! Que bom te ver ♡</h2>
        <p className="mt-2 max-w-xs font-semibold text-muted-foreground">
          Conta nova, arte aprovada sem caos no WhatsApp.
        </p>
        <p className="mt-6 hidden max-w-xs text-sm leading-relaxed text-muted-foreground lg:block">
          Projetos, clientes e entregas em um só lugar — do primeiro rascunho ao aceite com data e hora.
        </p>
      </section>

      <form onSubmit={handleSubmit} className="w-full">
        <StitchedCard className="h-full w-full rounded-none shadow-none">
          <CardHeader className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Passo {step + 1} de 3</p>
                <CardTitle className="mt-2 text-2xl tracking-tight">{step === STEPS.ROLE ? "Vamos começar" : step === STEPS.EMAIL_NOME ? "Seus dados" : "Proteja sua conta"}</CardTitle>
              </div>
              {tipo && (
                <div className="inline-flex items-center gap-2 rounded-full border bg-muted/60 px-3 py-1.5 text-xs font-medium text-muted-foreground">
                  {tipo === "DESIGNER" ? <Shield className="h-3.5 w-3.5 text-primary" /> : <User className="h-3.5 w-3.5 text-primary" />}
                  {tipo === "DESIGNER" ? "Conta de designer" : "Conta de cliente"}
                </div>
              )}
            </div>
            <CardDescription>
              {step === STEPS.ROLE
                ? "Escolha como você vai usar a plataforma. Você poderá ajustar seus dados depois."
                : step === STEPS.EMAIL_NOME
                  ? "Como podemos chamar você e para onde enviaremos as confirmações."
                  : "Crie uma senha forte para manter seus projetos protegidos."}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            {step === STEPS.ROLE && (
              <div className="space-y-3">
                <Label className="text-sm font-semibold">Qual perfil combina com você?</Label>
                <RoleSelector value={tipo} onChange={setTipo} />
                {tipo && (
                  <p className="rounded-xl bg-primary/[0.06] px-3 py-2.5 text-xs leading-relaxed text-muted-foreground" aria-live="polite">
                    Você selecionou <strong className="font-semibold text-foreground">{tipo === "DESIGNER" ? "Designer" : "Cliente"}</strong>. Vamos personalizar sua experiência a partir disso.
                  </p>
                )}
              </div>
            )}

            {step === STEPS.EMAIL_NOME && (
              <div className="space-y-4">
                <EmailInput
                  value={email}
                  onChange={(v, ok) => { setEmail(v); setEmailValid(ok); }}
                  autoFocus
                  disabled={sending}
                />
                <NomeInput
                  value={nome}
                  onChange={setNome}
                  disabled={sending}
                />
              </div>
            )}

            {step === STEPS.PASSWORD && (
              <PasswordInputs
                email={email}
                password={password}
                setPassword={setPassword}
                confirm={confirm}
                setConfirm={setConfirm}
                disabled={sending}
                aceitou={aceitou}
                setAceitou={setAceitou}
              />
            )}

            {isLast && captchaAtivo && (
              <div className="flex justify-center">
                {/* `setCaptchaToken` direto: a referência precisa ser estável,
                    senão o widget seria remontado a cada render. */}
                <CaptchaTurnstile onToken={setCaptchaToken} />
              </div>
            )}

            {msg && (
              <p className="text-sm text-center text-destructive" aria-live="polite">
                {msg}
              </p>
            )}

            {emailJaTemConta && (
              <div className="rounded-lg border bg-muted/40 p-4 text-center" aria-live="polite">
                <p className="text-sm font-medium">Já existe uma conta com este e-mail.</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Pode ser que alguém tenha criado para você — é o que acontece quando um
                  designer cadastra o cliente dele. Defina sua senha e entre.
                </p>
                <div className="mt-3 flex flex-col justify-center gap-2 sm:flex-row">
                  <Button asChild className="h-11 sm:h-9">
                    <Link href={`/recuperar?email=${encodeURIComponent(email)}`}>
                      Definir minha senha
                    </Link>
                  </Button>
                  {/* "Esqueci minha senha" seria mentira para quem nunca teve
                      uma. Quem já tem entra direto pelo segundo botão. */}
                  <Button asChild variant="outline" className="h-11 sm:h-9">
                    <Link href={`/login?email=${encodeURIComponent(email)}${proximo ? `&next=${encodeURIComponent(proximo)}` : ""}`}>Entrar</Link>
                  </Button>
                </div>
              </div>
            )}
          </CardContent>

          <CardFooter className="flex flex-col gap-4">
            <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <span className={cn("h-1.5 w-1.5 rounded-full", step >= 0 ? "bg-primary" : "bg-muted")} />
              <span className={cn("h-1.5 w-1.5 rounded-full", step >= 1 ? "bg-primary" : "bg-muted")} />
              <span className={cn("h-1.5 w-1.5 rounded-full", step >= 2 ? "bg-primary" : "bg-muted")} />
            </div>

            <Stepper
              canBack={step > STEPS.ROLE}
              canNext={canNext && !(isLast && faltaCaptcha)}
              onBack={handleBack}
              onNext={handleNext}
              isLastStep={isLast}
              submitting={sending}
            />

            <p className="text-sm text-center">
              Já tem uma conta?{" "}
              <Link href={proximo ? `/login?next=${encodeURIComponent(proximo)}` : "/login"} className="font-semibold text-primary hover:underline">
                Entrar
              </Link>
            </p>
          </CardFooter>
        </StitchedCard>
      </form>
    </div>
  );
}
