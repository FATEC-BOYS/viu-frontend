'use client';

import PageHeader from "@/components/layout/PageHeader";
import PageShell from "@/components/layout/PageShell";
import StickerButton from '@/components/atoms/StickerButton';
import StitchedCard from '@/components/atoms/StitchedCard';
import StitchedInput from '@/components/atoms/StitchedInput';
import { useState, useEffect, useCallback } from 'react';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import {
  CardContent, CardHeader, CardTitle,
} from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Trash2, Loader2, ShieldCheck, ShieldOff, KeyRound, Copy, Check } from 'lucide-react';

/*
 * Configurações de verdade: 2FA e exclusão de conta.
 *
 * Antes esta tela tinha um formulário inteiro de "preferências" — idioma,
 * fuso, SMS, resumo por e-mail, backup automático, retenção de dados,
 * visibilidade do perfil, compartilhamento padrão "permitir edição" —
 * que salvava só no localStorage e não mudava comportamento nenhum, nem
 * aqui nem no servidor. Controle que promete regra inexistente é pior do
 * que controle ausente: a pessoa desliga "notificações por e-mail",
 * continua recebendo, e conclui que o produto não obedece. Quando uma
 * preferência existir de verdade (com regra no backend), ela volta.
 */

/** ---------- Seção 2FA ---------- */
type TwoFAStep = 'idle' | 'setup' | 'verify' | 'disable' | 'regenerate' | 'show-backup';

/* Destrutivo sem gritar: rosa suave com texto de perigo, não bloco vermelho. */
const DESTRUTIVO_SUAVE =
  'bg-pink-soft text-destructive shadow-sticker-sm hover:bg-pink hover:text-destructive';

function TwoFactorSection() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [step, setStep] = useState<TwoFAStep>('idle');
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');

  const [setupData, setSetupData] = useState<{ qrCode: string; manualEntryKey: string; backupCodes: string[] } | null>(null);
  const [shownCodes, setShownCodes] = useState<string[]>([]);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [copied, setCopied] = useState(false);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await api.get<{ data: { enabled: boolean }; success: boolean }>('/2fa/status');
      setEnabled(res.data.enabled);
    } catch {
      setEnabled(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchStatus(); }, [fetchStatus]);

  const handleSetup = async () => {
    setWorking(true);
    setError('');
    try {
      const res = await api.post<{ data: { qrCode: string; manualEntryKey: string; backupCodes: string[] }; success: boolean }>('/2fa/setup', {});
      setSetupData(res.data);
      setStep('setup');
    } catch (e: any) {
      setError(e.message ?? 'Erro ao iniciar configuração');
    } finally {
      setWorking(false);
    }
  };

  const handleEnable = async (e: React.FormEvent) => {
    e.preventDefault();
    setWorking(true);
    setError('');
    try {
      await api.post('/2fa/enable', { code });
      setEnabled(true);
      setSetupData(null);
      setCode('');
      setStep('idle');
    } catch (e: any) {
      setError(e.message ?? 'Código inválido');
    } finally {
      setWorking(false);
    }
  };

  const handleDisable = async (e: React.FormEvent) => {
    e.preventDefault();
    setWorking(true);
    setError('');
    try {
      await api.post('/2fa/disable', { password });
      setEnabled(false);
      setPassword('');
      setStep('idle');
    } catch (e: any) {
      setError(e.message ?? 'Senha incorreta');
    } finally {
      setWorking(false);
    }
  };

  const handleRegenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setWorking(true);
    setError('');
    try {
      const res = await api.post<{ data: { backupCodes: string[] }; success: boolean }>('/2fa/regenerate-backup-codes', { password });
      setShownCodes(res.data.backupCodes);
      setPassword('');
      setStep('show-backup');
    } catch (e: any) {
      setError(e.message ?? 'Senha incorreta');
    } finally {
      setWorking(false);
    }
  };

  const copyBackupCodes = (codes: string[]) => {
    navigator.clipboard.writeText(codes.join('\n')).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const reset = () => { setStep('idle'); setCode(''); setPassword(''); setError(''); setSetupData(null); setShownCodes([]); };

  if (loading) return <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;

  return (
    <section className="space-y-4">
      {/*
        O selo anda com o título, não com o bloco inteiro.
        
        Era `justify-between` com o texto de um lado e o selo do outro: num
        telefone o título quebrava em duas linhas e o selo ficava centralizado
        contra o bloco todo, flutuando ao lado do "(2FA)". Colado ao título ele
        diz o que veio dizer — o estado daquilo — em qualquer largura.
      */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span aria-hidden className="grid size-10 shrink-0 -rotate-3 place-items-center rounded-2xl bg-mint-soft text-mint-deep shadow-sticker-sm">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <h3 className="font-display text-base font-semibold">Autenticação de dois fatores (2FA)</h3>
          <Badge variant={enabled ? 'mint' : 'butter'}>
            {enabled ? 'Ativo' : 'Inativo'}
          </Badge>
        </div>
        <p className="text-sm font-semibold text-muted-foreground">
          Proteja sua conta exigindo um código adicional no login.
        </p>
      </div>

      {/* idle — botões de ação */}
      {step === 'idle' && (
        <div className="flex flex-wrap gap-3">
          {!enabled ? (
            <StickerButton tone="mint" size="sm" onClick={handleSetup} disabled={working}>
              {working ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              Configurar 2FA
            </StickerButton>
          ) : (
            <>
              <StickerButton tone="ghost" size="sm" onClick={() => setStep('regenerate')}>
                <KeyRound className="h-4 w-4" /> Regenerar códigos de backup
              </StickerButton>
              <StickerButton tone="ghost" size="sm" className={DESTRUTIVO_SUAVE} onClick={() => setStep('disable')}>
                <ShieldOff className="h-4 w-4" /> Desativar 2FA
              </StickerButton>
            </>
          )}
        </div>
      )}

      {/* setup — QR Code */}
      {step === 'setup' && setupData && (
        <div className="space-y-4 rounded-[var(--radius)] border-2 border-dashed border-stitch bg-lilac-soft/30 p-5">
          <p className="font-display text-sm font-semibold">1. Escaneie o QR code com seu app autenticador</p>
          <div className="flex justify-center">
            <img src={setupData.qrCode} alt="QR Code 2FA" className="h-48 w-48 rounded-3xl border-2 border-lilac bg-white p-2 shadow-sticker-sm" />
          </div>
          <p className="text-center text-xs font-semibold text-muted-foreground">
            Ou insira manualmente: <code className="rounded-full bg-lilac-soft px-2 py-0.5 font-mono text-xs">{setupData.manualEntryKey}</code>
          </p>

          <p className="font-display text-sm font-semibold">2. Salve seus códigos de backup</p>
          <div className="grid grid-cols-2 gap-1.5">
            {setupData.backupCodes.map((c) => (
              <code key={c} className="rounded-xl border border-border bg-paper px-2.5 py-1.5 text-center font-mono text-xs font-semibold">{c}</code>
            ))}
          </div>
          <StickerButton tone="ghost" size="sm" className="w-full" onClick={() => copyBackupCodes(setupData.backupCodes)}>
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copiado!' : 'Copiar códigos'}
          </StickerButton>

          <p className="font-display text-sm font-semibold">3. Confirme com o código gerado</p>
          <form onSubmit={handleEnable} className="space-y-3">
            <StitchedInput
              type="text"
              inputMode="numeric"
              placeholder="000000"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              disabled={working}
              className="text-center tracking-widest"
            />
            {error && <p className="text-center text-xs font-semibold text-destructive">{error}</p>}
            <div className="flex flex-wrap gap-3">
              <StickerButton type="button" tone="ghost" className="flex-1" onClick={reset} disabled={working}>Cancelar</StickerButton>
              <StickerButton type="submit" tone="mint" className="flex-1" disabled={working || code.length < 6}>
                {working ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Ativar 2FA'}
              </StickerButton>
            </div>
          </form>
        </div>
      )}

      {/* disable */}
      {step === 'disable' && (
        <form onSubmit={handleDisable} className="space-y-3 rounded-[var(--radius)] border-2 border-dashed border-pink bg-pink-soft/50 p-5">
          <p className="font-display text-sm font-semibold text-destructive">Confirme sua senha para desativar o 2FA</p>
          <StitchedInput type="password" placeholder="Sua senha atual" value={password} onChange={(e) => setPassword(e.target.value)} disabled={working} />
          {error && <p className="text-xs font-semibold text-destructive">{error}</p>}
          <div className="flex flex-wrap gap-3">
            <StickerButton type="button" tone="ghost" className="flex-1" onClick={reset} disabled={working}>Cancelar</StickerButton>
            <StickerButton type="submit" tone="ghost" className={`flex-1 ${DESTRUTIVO_SUAVE}`} disabled={working || !password}>
              {working ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Desativar'}
            </StickerButton>
          </div>
        </form>
      )}

      {/* regenerate */}
      {step === 'regenerate' && (
        <form onSubmit={handleRegenerate} className="space-y-3 rounded-[var(--radius)] border-2 border-dashed border-stitch bg-lilac-soft/30 p-5">
          <p className="font-display text-sm font-semibold">Confirme sua senha para gerar novos códigos</p>
          <p className="text-xs font-semibold text-muted-foreground">Os códigos atuais serão invalidados.</p>
          <StitchedInput type="password" placeholder="Sua senha atual" value={password} onChange={(e) => setPassword(e.target.value)} disabled={working} />
          {error && <p className="text-xs font-semibold text-destructive">{error}</p>}
          <div className="flex flex-wrap gap-3">
            <StickerButton type="button" tone="ghost" className="flex-1" onClick={reset} disabled={working}>Cancelar</StickerButton>
            <StickerButton type="submit" tone="lilac" className="flex-1" disabled={working || !password}>
              {working ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Gerar novos códigos'}
            </StickerButton>
          </div>
        </form>
      )}

      {/* show-backup */}
      {step === 'show-backup' && (
        <div className="space-y-3 rounded-[var(--radius)] border-2 border-dashed border-stitch bg-mint-soft/40 p-5">
          <p className="font-display text-sm font-semibold">Novos códigos de backup — salve agora</p>
          <div className="grid grid-cols-2 gap-1.5">
            {shownCodes.map((c) => (
              <code key={c} className="rounded-xl border border-border bg-paper px-2.5 py-1.5 text-center font-mono text-xs font-semibold">{c}</code>
            ))}
          </div>
          <StickerButton tone="ghost" size="sm" className="w-full" onClick={() => copyBackupCodes(shownCodes)}>
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copiado!' : 'Copiar códigos'}
          </StickerButton>
          <StickerButton tone="mint" size="sm" className="w-full" onClick={reset}>Concluir</StickerButton>
        </div>
      )}
    </section>
  );
}

/** ---------- Página principal ---------- */
export default function ConfiguracoesPage() {
  const { user, signOut } = useAuth();
  const [showExcluirDialog, setShowExcluirDialog] = useState(false);
  /*
   * Digitar EXCLUIR para confirmar.
   *
   * A ação é irreversível e apaga a identidade da própria pessoa: um botão
   * vermelho a um clique de distância é acidente esperando acontecer. Digitar
   * obriga a ler.
   */
  const [confirmacaoExclusao, setConfirmacaoExclusao] = useState('');
  const [excluindo, setExcluindo] = useState(false);

  /**
   * Excluir a própria conta (LGPD Art. 18 IV).
   *
   * Depois de excluir, a sessão no servidor já caiu: `signOut` é para limpar o
   * estado local e mandar a pessoa para fora. Sem isso ela ficaria numa tela do
   * app levando 401 a cada clique.
   */
  const handleExcluirConta = async () => {
    if (!user?.id || confirmacaoExclusao !== 'EXCLUIR') return;
    setExcluindo(true);
    try {
      await api.delete(`/usuarios/${user.id}`);
      toast.success('Conta excluída. Seus dados pessoais foram anonimizados.');
      await signOut();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível excluir a conta.');
      setExcluindo(false);
    }
  };

  return (
    <PageShell>
      <PageHeader
        title="Configurações"
        description="Segurança da conta: autenticação de dois fatores e exclusão."
      />

      <StitchedCard washi>
        <CardHeader className="pb-0">
          <CardTitle className="font-display text-lg font-semibold">Segurança</CardTitle>
        </CardHeader>
        <CardContent>
          <TwoFactorSection />
        </CardContent>
      </StitchedCard>

      {/* Perigo em rosa suave costurado: sério, sem bloco vermelho gritando. */}
      <StitchedCard className="border-pink bg-pink-soft/50">
        <CardHeader className="pb-0">
          <CardTitle className="flex items-center gap-2.5 font-display text-base font-semibold text-destructive">
            <span aria-hidden className="grid size-9 shrink-0 -rotate-3 place-items-center rounded-xl bg-pink text-destructive shadow-sticker-sm">
              <Trash2 className="h-4 w-4" />
            </span>
            Zona de perigo
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm">
            <p className="font-display text-base font-semibold">Excluir minha conta</p>
            <p className="font-semibold text-muted-foreground">
              Definitivo: seus dados pessoais são anonimizados e o acesso cai na hora.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 sm:shrink-0">
            <StickerButton tone="ghost" size="sm" className={DESTRUTIVO_SUAVE} onClick={() => setShowExcluirDialog(true)}>
              <Trash2 className="h-4 w-4" /> Excluir minha conta
            </StickerButton>
          </div>
        </CardContent>
      </StitchedCard>

      <Dialog
        open={showExcluirDialog}
        onOpenChange={(aberto) => {
          setShowExcluirDialog(aberto);
          // Zera a confirmação ao fechar: reabrir com "EXCLUIR" ainda digitado
          // deixaria o botão armado sem a pessoa ter lido nada desta vez.
          if (!aberto) setConfirmacaoExclusao('');
        }}
      >
        <DialogContent className="stitched rounded-[var(--radius)] bg-pink-soft/40">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2.5 font-display">
              <span aria-hidden className="grid size-10 shrink-0 -rotate-3 place-items-center rounded-2xl bg-pink text-destructive shadow-sticker-sm">
                <Trash2 className="h-5 w-5" />
              </span>
              Excluir minha conta
            </DialogTitle>
            <DialogDescription>
              Não dá para desfazer. Você perde o acesso imediatamente.
            </DialogDescription>
          </DialogHeader>

          {/*
            O que acontece de verdade, em vez de "todos os seus dados serão
            apagados" — que seria mentira: os registros financeiros ficam por
            obrigação fiscal, e dizer o contrário seria uma promessa que o
            produto não cumpre.
          */}
          <div className="space-y-2 rounded-3xl border-2 border-dashed border-pink bg-paper/70 p-4 text-sm">
            <p className="font-display font-semibold">O que acontece:</p>
            <ul className="ml-4 list-disc space-y-1 font-semibold text-muted-foreground marker:text-pink-deep">
              <li>Nome, e-mail, telefone e foto são anonimizados e não voltam.</li>
              <li>Suas sessões abertas caem na hora, em todos os aparelhos.</li>
              <li>
                Faturas e registros contratuais ficam guardados por obrigação fiscal, já sem
                seus dados pessoais.
              </li>
              <li>Projetos e artes que você compartilhou continuam com a outra parte.</li>
            </ul>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="confirmar-exclusao">
              Para confirmar, digite <span className="font-mono font-semibold">EXCLUIR</span>
            </Label>
            <StitchedInput
              id="confirmar-exclusao"
              value={confirmacaoExclusao}
              onChange={(e) => setConfirmacaoExclusao(e.target.value)}
              placeholder="EXCLUIR"
              autoComplete="off"
              className="tracking-widest"
            />
          </div>

          <DialogFooter className="gap-3">
            <StickerButton tone="ghost" onClick={() => setShowExcluirDialog(false)}>
              Cancelar
            </StickerButton>
            <StickerButton
              tone="ghost"
              className={DESTRUTIVO_SUAVE}
              onClick={() => void handleExcluirConta()}
              disabled={confirmacaoExclusao !== 'EXCLUIR' || excluindo}
            >
              {excluindo ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              Excluir minha conta
            </StickerButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
