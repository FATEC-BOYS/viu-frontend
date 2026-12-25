"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { motivoDaRecusa, pedirCodigo, type CodigoEnviado } from "@/lib/entradaPorCodigo";
import Mascot from "@/components/atoms/Mascot";
import StickerButton from "@/components/atoms/StickerButton";
import StitchedInput from "@/components/atoms/StitchedInput";
import { Label } from "@/components/ui/label";

/**
 * A porta do cliente, sem sair da arte.
 *
 * Eram dois links: "Criar conta" e "Já tenho conta". Só que o cliente já TEM
 * conta — o designer a criou ao abrir o projeto — e não sabe. Criando outra,
 * com outro e-mail, ele caía num painel vazio e a aprovação ficava no nome da
 * primeira. Aqui ele prova que é dono do e-mail cadastrado e continua de onde
 * estava.
 *
 * As portas antigas continuam embaixo, para quem recebeu o link encaminhado e
 * quer comentar com o próprio nome, e para quem já usa senha.
 */
export default function EntradaPorCodigo({
  token,
  podeComentar,
  urlDeLogin,
  urlDeCadastro,
  aoEntrar,
}: {
  token: string;
  /** Link só-leitura não aceita comentário; prometer aqui seria mentira. */
  podeComentar: boolean;
  urlDeLogin: string;
  urlDeCadastro: string;
  aoEntrar?: () => void;
}) {
  const { entrarComCodigo } = useAuth();
  const id = useId();
  const [enviado, setEnviado] = useState<CodigoEnviado | null>(null);
  const [codigo, setCodigo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [exigeLogin, setExigeLogin] = useState(false);
  const [espera, setEspera] = useState(0);

  useEffect(() => {
    if (espera <= 0) return;
    const t = setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [espera]);

  async function pedir() {
    if (ocupado) return;
    setOcupado(true);
    setErro(null);
    try {
      const r = await pedirCodigo(token);
      setEnviado(r);
      setEspera(r.reenviarEmSegundos);
      setCodigo("");
    } catch (e) {
      const motivo = motivoDaRecusa(e);
      if (motivo === "EXIGE_LOGIN") setExigeLogin(true);
      else if (motivo === "EMAIL_INDISPONIVEL") {
        // 5xx: o cliente HTTP troca a frase por uma genérica de servidor.
        setErro("Não conseguimos enviar o código agora. Tente de novo em alguns minutos.");
      } else setErro((e as Error)?.message ?? "Não conseguimos enviar o código. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  }

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    if (ocupado || codigo.length !== 6) return;
    setOcupado(true);
    setErro(null);
    try {
      await entrarComCodigo(token, codigo);
      aoEntrar?.();
    } catch (e) {
      setErro((e as Error)?.message ?? "Não foi possível entrar. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  }

  const acao = podeComentar ? "comentar e aprovar" : "registrar sua decisão";

  return (
    <div className="rounded-[1.5rem] border-2 border-dashed border-stitch bg-lilac-soft/50 p-4 text-center">
      <Mascot pose={enviado ? "coracao" : "oi"} size={72} decorative className="mx-auto" />

      {exigeLogin ? (
        <>
          <p className="mt-1 font-display text-base font-semibold">Esta conta entra com senha</p>
          <p className="mt-1 text-sm text-muted-foreground">Você volta pra esta mesma arte.</p>
          <StickerButton asChild tone="lilac" className="mt-3 h-11 w-full">
            <Link href={urlDeLogin}>Entrar com senha</Link>
          </StickerButton>
        </>
      ) : enviado ? (
        <form onSubmit={entrar} className="space-y-3">
          <div>
            <p className="mt-1 font-display text-base font-semibold">Chegou um código pra você ♡</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Enviamos para <strong className="break-all text-foreground">{enviado.email}</strong>. Se não achar, olha o spam.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={id} className="justify-center">Código de 6 números</Label>
            <StitchedInput
              id={id}
              value={codigo}
              // Colar "123 456" do e-mail precisa funcionar: por isso não há maxLength.
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              aria-invalid={erro ? true : undefined}
              aria-describedby={erro ? `${id}-erro` : undefined}
              className="h-12 text-center text-xl font-semibold tracking-[0.4em]"
            />
          </div>
          {erro && <p id={`${id}-erro`} role="alert" className="text-sm text-destructive">{erro}</p>}
          <StickerButton type="submit" tone="mint" className="h-11 w-full" disabled={ocupado || codigo.length !== 6}>
            {ocupado ? "Entrando…" : "Entrar"}
          </StickerButton>
          <button
            type="button"
            onClick={pedir}
            disabled={ocupado || espera > 0}
            className="min-h-11 text-sm font-semibold underline underline-offset-2 disabled:no-underline disabled:opacity-60"
          >
            {espera > 0 ? `Pedir outro código em ${espera}s` : "Pedir outro código"}
          </button>
          <p className="text-xs text-muted-foreground">
            Não é o seu e-mail? Avise quem te mandou a arte para corrigir.
          </p>
        </form>
      ) : (
        <>
          <p className="mt-1 font-display text-base font-semibold">Esta arte é pra você? ♡</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Pra {acao}, enviamos um código pro seu e-mail. Sem senha e sem cadastro.
          </p>
          {erro && <p role="alert" className="mt-2 text-sm text-destructive">{erro}</p>}
          <StickerButton type="button" tone="lilac" className="mt-3 h-11 w-full" onClick={pedir} disabled={ocupado}>
            {ocupado ? "Enviando…" : "Receber meu código"}
          </StickerButton>
        </>
      )}

      {!exigeLogin && (
        <p className="mt-3 text-xs text-muted-foreground">
          <Link href={urlDeLogin} className="font-semibold underline underline-offset-2">Entrar com senha</Link>
          {podeComentar && (
            <>
              {" · "}
              <Link href={urlDeCadastro} className="font-semibold underline underline-offset-2">Comentar com outro e-mail</Link>
            </>
          )}
        </p>
      )}
    </div>
  );
}
