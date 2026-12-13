'use client';

import PageHeader from "@/components/layout/PageHeader";
import { FadeIn } from "@/components/layout/Motion";
import { useState, useEffect, useCallback } from 'react';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import {
  Card, CardContent, CardHeader, CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-medium">Autenticação de dois fatores (2FA)</h3>
          <Badge variant={enabled ? 'default' : 'secondary'}>
            {enabled ? 'Ativado' : 'Desativado'}
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          Proteja sua conta exigindo um código adicional no login.
        </p>
      </div>

      {/* idle — botões de ação */}
      {step === 'idle' && (
        <div className="flex gap-2 flex-wrap">
          {!enabled ? (
            <Button size="sm" onClick={handleSetup} disabled={working}>
              {working ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <ShieldCheck className="h-4 w-4 mr-2" />}
              Configurar 2FA
            </Button>
          ) : (
            <>
              <Button size="sm" variant="outline" onClick={() => setStep('regenerate')}>
                <KeyRound className="h-4 w-4 mr-2" /> Regenerar códigos de backup
              </Button>
              <Button size="sm" variant="destructive" onClick={() => setStep('disable')}>
                <ShieldOff className="h-4 w-4 mr-2" /> Desativar 2FA
              </Button>
            </>
          )}
        </div>
      )}

      {/* setup — QR Code */}
      {step === 'setup' && setupData && (
        <div className="space-y-4 rounded-lg border p-4">
          <p className="text-sm font-medium">1. Escaneie o QR code com seu app autenticador</p>
          <div className="flex justify-center">
            <img src={setupData.qrCode} alt="QR Code 2FA" className="h-48 w-48 rounded border" />
          </div>
          <p className="text-xs text-muted-foreground text-center">
            Ou insira manualmente: <code className="font-mono bg-muted px-1 rounded text-xs">{setupData.manualEntryKey}</code>
          </p>

          <p className="text-sm font-medium">2. Salve seus códigos de backup</p>
          <div className="grid grid-cols-2 gap-1">
            {setupData.backupCodes.map((c) => (
              <code key={c} className="text-xs font-mono bg-muted rounded px-2 py-1">{c}</code>
            ))}
          </div>
          <Button size="sm" variant="outline" className="w-full" onClick={() => copyBackupCodes(setupData.backupCodes)}>
            {copied ? <Check className="h-4 w-4 mr-2" /> : <Copy className="h-4 w-4 mr-2" />}
            {copied ? 'Copiado!' : 'Copiar códigos'}
          </Button>

          <p className="text-sm font-medium">3. Confirme com o código gerado</p>
          <form onSubmit={handleEnable} className="space-y-3">
            <Input
              type="text"
              inputMode="numeric"
              placeholder="000000"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              disabled={working}
              className="text-center tracking-widest"
            />
            {error && <p className="text-xs text-destructive text-center">{error}</p>}
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="flex-1" onClick={reset} disabled={working}>Cancelar</Button>
              <Button type="submit" className="flex-1" disabled={working || code.length < 6}>
                {working ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Ativar 2FA'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* disable */}
      {step === 'disable' && (
        <form onSubmit={handleDisable} className="space-y-3 rounded-lg border border-destructive/30 p-4">
          <p className="text-sm text-destructive font-medium">Confirme sua senha para desativar o 2FA</p>
          <Input type="password" placeholder="Sua senha atual" value={password} onChange={(e) => setPassword(e.target.value)} disabled={working} />
          {error && <p className="text-xs text-destructive">{error}</p>}
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="flex-1" onClick={reset} disabled={working}>Cancelar</Button>
            <Button type="submit" variant="destructive" className="flex-1" disabled={working || !password}>
              {working ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Desativar'}
            </Button>
          </div>
        </form>
      )}

      {/* regenerate */}
      {step === 'regenerate' && (
        <form onSubmit={handleRegenerate} className="space-y-3 rounded-lg border p-4">
          <p className="text-sm font-medium">Confirme sua senha para gerar novos códigos</p>
          <p className="text-xs text-muted-foreground">Os códigos atuais serão invalidados.</p>
          <Input type="password" placeholder="Sua senha atual" value={password} onChange={(e) => setPassword(e.target.value)} disabled={working} />
          {error && <p className="text-xs text-destructive">{error}</p>}
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="flex-1" onClick={reset} disabled={working}>Cancelar</Button>
            <Button type="submit" className="flex-1" disabled={working || !password}>
              {working ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Gerar novos códigos'}
            </Button>
          </div>
        </form>
      )}

      {/* show-backup */}
      {step === 'show-backup' && (
        <div className="space-y-3 rounded-lg border p-4">
          <p className="text-sm font-medium">Novos códigos de backup — salve agora</p>
          <div className="grid grid-cols-2 gap-1">
            {shownCodes.map((c) => (
              <code key={c} className="text-xs font-mono bg-muted rounded px-2 py-1">{c}</code>
            ))}
          </div>
          <Button size="sm" variant="outline" className="w-full" onClick={() => copyBackupCodes(shownCodes)}>
            {copied ? <Check className="h-4 w-4 mr-2" /> : <Copy className="h-4 w-4 mr-2" />}
            {copied ? 'Copiado!' : 'Copiar códigos'}
          </Button>
          <Button size="sm" className="w-full" onClick={reset}>Concluir</Button>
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
    <FadeIn className="mx-auto w-full max-w-3xl p-6 space-y-6">
      <PageHeader
        title="Configurações"
        description="Segurança da conta: autenticação de dois fatores e exclusão."
      />

      <Card className="shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Segurança</CardTitle>
        </CardHeader>
        <CardContent>
          <TwoFactorSection />
        </CardContent>
      </Card>

      <Card className="border-destructive/20">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-destructive">Zona de perigo</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm">
            <p className="font-medium">Excluir minha conta</p>
            <p className="text-muted-foreground">
              Definitivo: seus dados pessoais são anonimizados e o acesso cai na hora.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 sm:shrink-0">
            <Button variant="destructive" size="sm" onClick={() => setShowExcluirDialog(true)}>
              <Trash2 className="h-4 w-4 mr-2" /> Excluir minha conta
            </Button>
          </div>
        </CardContent>
      </Card>

      <Dialog
        open={showExcluirDialog}
        onOpenChange={(aberto) => {
          setShowExcluirDialog(aberto);
          // Zera a confirmação ao fechar: reabrir com "EXCLUIR" ainda digitado
          // deixaria o botão armado sem a pessoa ter lido nada desta vez.
          if (!aberto) setConfirmacaoExclusao('');
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir minha conta</DialogTitle>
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
          <div className="space-y-2 text-sm">
            <p className="font-medium">O que acontece:</p>
            <ul className="ml-4 list-disc space-y-1 text-muted-foreground">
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
            <Input
              id="confirmar-exclusao"
              value={confirmacaoExclusao}
              onChange={(e) => setConfirmacaoExclusao(e.target.value)}
              placeholder="EXCLUIR"
              autoComplete="off"
            />
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowExcluirDialog(false)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleExcluirConta()}
              disabled={confirmacaoExclusao !== 'EXCLUIR' || excluindo}
            >
              {excluindo ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4 mr-2" />
              )}
              Excluir minha conta
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </FadeIn>
  );
}
