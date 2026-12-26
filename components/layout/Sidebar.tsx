'use client';

import { useEffect, useMemo, useState, useCallback } from 'react';
import Link from 'next/link';
import { LucideIcon } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Home, FolderOpen, FileImage, Users, Users2, MessageSquare, Bell,
  BarChart3, Clock, Settings, User, Link as LinkIcon, ChevronDown, ChevronRight,
  ChevronLeft, PanelRightClose, PanelLeftOpen, Monitor,
  CreditCard, Wallet, Receipt, ArrowDownToLine, Scale, ShieldCheck, MailOpen, Gauge, Lock, Layers,
  Palette, UserRound, LifeBuoy
} from 'lucide-react';
import { consultarSidebar, EVENTO_CONTADORES, limparCacheSidebar } from '@/lib/sidebarRequestCache';
import { api } from '@/lib/api';
import { convitesApi, convitesEquipeApi } from '@/lib/convites';
import { useAuth } from '@/contexts/AuthContext';
import { podeVerFinanceiro } from '@/lib/financeiro';
import Logo from '@/components/atoms/Logo';
import Mascot from '@/components/atoms/Mascot';
import Sparkle from '@/components/atoms/Sparkle';
import TemaMascoteToggle from '@/components/viewer/TemaMascoteToggle';

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

// --- helpers ---------------------------------------------------------------

function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

function useLocalStorageBoolean(key: string, initial = false) {
  const mounted = useMounted();
  const [value, setValue] = useState(initial);

  useEffect(() => {
    if (!mounted) return;
    try {
      const raw = localStorage.getItem(key);
      if (raw === 'true' || raw === 'false') setValue(raw === 'true');
    } catch {}
  }, [key, mounted]);

  const update = useCallback((v: boolean) => {
    setValue(v);
    try { localStorage.setItem(key, String(v)); } catch {}
  }, [key]);

  return [value, update] as const;
}

type MaybeNumber = number | null | undefined;

interface Contadores {
  feedbacksPendentes: MaybeNumber;
  notificacoesNaoLidas: MaybeNumber;
  convitesPendentes: MaybeNumber;
  chamadosAbertos: MaybeNumber;
}

interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
  badge?: MaybeNumber;
  disabled?: boolean;
  /**
   * O que a conta precisa ter para esta tela fazer sentido.
   *
   * Sem isso, quem acabou de chegar clica em Artes, Feedbacks, Links, Extrato
   * — e encontra uma sequência de telas vazias, sem saber se o produto está
   * quebrado ou se é ela que não sabe usar.
   */
  precisa?: 'projeto' | 'arte';
}
interface NavSection {
  title: string;
  items: NavItem[];
  collapsible?: boolean;
}

function renderBadge(value: MaybeNumber) {
  if (typeof value !== 'number' || value <= 0) return null;
  return (
    <Badge variant="pink" className="h-5 min-w-[20px] px-1.5 text-[11px]">
      {value > 99 ? '99+' : value}
    </Badge>
  );
}

// --- componente ------------------------------------------------------------

export function Sidebar({ semColapso = false }: { semColapso?: boolean } = {}) {
  const pathname = usePathname();
  const mounted = useMounted();

  const [collapsadaSalva, setCollapsed] = useLocalStorageBoolean('viu.sidebar.collapsed', false);
  // Dentro da gaveta do mobile não existe "recolher": a barra ocupa a gaveta
  // inteira e some ao navegar. Manter o estado salvo aqui abriria o menu com
  // ícones sem rótulo, que no celular não se lê.
  const collapsed = semColapso ? false : collapsadaSalva;
  /**
   * `null` enquanto não sabemos: o menu nasce liberado e só ganha cadeado
   * depois da resposta. O contrário faria todo usuário existente ver a barra
   * inteira travada por um instante a cada carga de página.
   */
  const [conteudo, setConteudo] = useState<{ temProjeto: boolean; temArte: boolean } | null>(null);

  const [contadores, setContadores] = useState<Contadores>({
    feedbacksPendentes: undefined,
    notificacoesNaoLidas: undefined,
    convitesPendentes: undefined,
    chamadosAbertos: undefined
  });

  const [sectionsCollapsed, setSectionsCollapsed] = useState<Record<string, boolean>>({});
  const { user } = useAuth();
  const ehAdmin = user?.tipo === 'ADMIN';
  const ehCliente = user?.tipo === 'CLIENTE';
  // Piloto financeiro: a flag vem do servidor na sessão. Ausente (carregando,
  // cache, back antigo) = só ADM, sem piscar menu financeiro para ninguém.
  const financeiroVisivel = podeVerFinanceiro(user);

  const toggleCollapsed = useCallback(() => setCollapsed(!collapsadaSalva), [collapsadaSalva, setCollapsed]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleCollapsed();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleCollapsed]);

  const isActive = (href: string) => {
    if (!mounted) return false;
    if (href === '/admin') return pathname === '/admin' || pathname === '/dashboard';
    if (href === '/dashboard') {
      return pathname === '/dashboard' || pathname === '/';
    }
    return pathname.startsWith(href);
  };

  /**
   * Busca só o contador que o papel realmente mostra.
   *
   * Eram 7 chamadas no mount para todo mundo. O cliente só tem badge em
   * Notificações e Convites: as outras eram desperdício e algumas voltam
   * 403, porque feedbacks e projetos do designer não são dele.
   */
  /*
   * O efeito depende do ID, não do objeto `user`.
   *
   * Com `[user, ...]` a lista mudava sempre que o contexto trocava a
   * referência — e ele troca no mount: a tela nasce com o perfil em cache do
   * localStorage e o `/auth/me` chega logo depois com um objeto novo. Cada
   * troca refazia a leva inteira de contadores, que são NOVE chamadas.
   *
   * Medido: uma carga de /projetos disparava 20 requisições ao backend, com
   * `GET /projetos` cinco vezes. Depois desta linha, 11 — e o limite de
   * produção é 100 por 15 minutos, então cada tela custava 20% da cota.
   *
   * É a mesma correção que a tela de /faturas já documentava: "depende do id
   * e não do objeto `user`, porque o contexto devolve uma referência nova a
   * cada render". Aqui ela não tinha chegado.
   *
   * A trava `emVoo` não pegava isto: ela mora dentro do efeito, então cada
   * execução tem a sua — serve para o tique de 5 minutos não se sobrepor, não
   * para impedir uma segunda execução do efeito.
   */
  const usuarioId = user?.id;

  useEffect(() => {
    if (!usuarioId) return;
    let alive = true;
    /**
     * A trava de "já tem uma busca em voo" vive dentro do efeito, não em um
     * ref do componente. Com um ref compartilhado, o remount em série do
     * StrictMode travava tudo: a primeira execução marcava o ref e era
     * descartada pelo cleanup (`alive = false`), e a segunda desistia porque
     * o ref continuava marcado — resultado, nenhum contador e nenhum cadeado
     * em desenvolvimento. Por instância, a execução nova sempre busca de novo;
     * a trava segue valendo para o tique de 5 minutos, que é o caso real de
     * sobreposição.
     */
    let emVoo = false;
    // Uma busca forçada (aviso de contador mudado) pode passar por cima de uma
    // em voo que partiu antes da mudança; a sequência impede a resposta velha
    // de sobrescrever a nova quando ela finalmente chega.
    let sequencia = 0;

    async function fetchContadores(forcar = false) {
      if (emVoo && !forcar) return;
      const minha = ++sequencia;
      emVoo = true;
      try {
        const consultar = <T,>(recurso: string, buscar: () => Promise<T>) => consultarSidebar(`${usuarioId}:${ehCliente}:${ehAdmin}`, recurso, buscar);
        const zero = Promise.resolve({ pagination: { total: 0 } });
        const vazio = Promise.resolve([] as unknown[]);

        const [resFeedbacks, resNotificacoes, resConvites, resConvitesEquipe, resTemProjeto, resTemArte, resChamados] =
          await Promise.allSettled([
            /*
             * `status=ABERTO`, como todos os vizinhos aqui filtram.
             *
             * Sem ele o crachá contava TODO feedback já recebido e nunca
             * baixava: resolver um não mudava o número, nem recarregando. Um
             * crachá que não desce deixa de ser aviso e vira enfeite — e o
             * Quadro da própria tela de Feedbacks já calculava "Aberto 2 /
             * Resolvido 1" enquanto a barra lateral dizia 3.
             */
            (ehCliente || ehAdmin) ? zero : consultar("/feedbacks?status=ABERTO&limit=1", () => api.get<{ pagination: { total: number } }>('/feedbacks?status=ABERTO&limit=1')),
            // O único que todo papel exibe.
            consultar("/notificacoes?lida=false&limit=1", () => api.get<{ pagination: { total: number } }>('/notificacoes?lida=false&limit=1')),
            // Convites não são paginados: o backend devolve só os pendentes.
            // Cliente também recebe convite (de projeto e de equipe) — o badge
            // dele depende destas duas listas. Admin não tem item de convites.
            ehAdmin ? vazio : consultar("convites", () => convitesApi.listarPendentes()),
            ehAdmin ? vazio : consultar("convites-equipe", () => convitesEquipeApi.listarPendentes()),
            // Qualquer status, não só EM_ANDAMENTO: quem tem só projeto
            // concluído já conhece o produto e não precisa de cadeado.
            (ehCliente || ehAdmin) ? zero : consultar("/projetos?limit=1", () => api.get<{ pagination: { total: number } }>('/projetos?limit=1')),
            (ehCliente || ehAdmin) ? zero : consultar("/artes?limit=1", () => api.get<{ pagination: { total: number } }>('/artes?limit=1')),
            // Só quem atende: é a fila de pedidos de ajuda sem resposta.
            ehAdmin ? consultar("/admin/chamados?status=ABERTO&limit=1", () => api.get<{ pagination: { total: number } }>('/admin/chamados?status=ABERTO&limit=1')) : zero,
          ]);

        if (!alive || minha !== sequencia) return;

        const total = (r: PromiseSettledResult<{ pagination: { total: number } }>) =>
          r.status === 'fulfilled' ? (r.value.pagination?.total ?? 0) : 0;

        const quantidade = (r: PromiseSettledResult<unknown[]>) =>
          r.status === 'fulfilled' ? r.value.length : 0;

        setContadores({
          feedbacksPendentes: total(resFeedbacks),
          notificacoesNaoLidas: total(resNotificacoes),
          convitesPendentes: quantidade(resConvites) + quantidade(resConvitesEquipe),
          chamadosAbertos: total(resChamados),
        });

        if (!ehCliente && !ehAdmin && resTemProjeto.status === 'fulfilled' && resTemArte.status === 'fulfilled') {
          setConteudo({ temProjeto: total(resTemProjeto) > 0, temArte: total(resTemArte) > 0 });
        }
      } catch (err) {
        console.error('Erro ao buscar contadores:', err);
      } finally {
        if (minha === sequencia) emVoo = false;
      }
    }

    fetchContadores();
    const interval = setInterval(() => fetchContadores(), 5 * 60 * 1000);

    // "Marcar todas como lidas" (e afins) avisa na hora: sem isto o selo só
    // descia no tique de 5 minutos, e parecia que nada tinha sido limpo.
    function aoMudarContador() {
      limparCacheSidebar();
      void fetchContadores(true);
    }
    window.addEventListener(EVENTO_CONTADORES, aoMudarContador);

    return () => {
      alive = false;
      clearInterval(interval);
      window.removeEventListener(EVENTO_CONTADORES, aoMudarContador);
    };
  }, [usuarioId, ehCliente, ehAdmin]);

  /**
   * O menu segue o papel de quem está olhando.
   *
   * Antes DESIGNER, CLIENTE e ADMIN viam quase a mesma lista, e só a seção
   * Administração era filtrada. O cliente enxergava Equipes, Tarefas, Saques,
   * Extrato e Disputas — telas que o backend recusa (403) ou que não dizem
   * nada para ele.
   *
   * ADMIN tem menu próprio de plataforma, mais "Meu financeiro" com as
   * telas financeiras da conta dele. Rótulos de moderação são explícitos
   * ("Saques a moderar") para não confundir com os saques dele.
   */
  const navigationSections: NavSection[] = useMemo(() => {
    if (ehAdmin) return [
      { title: 'Plataforma', items: [
        { title: 'Visão geral', href: '/admin', icon: Gauge },
        { title: 'Usuários e acesso', href: '/admin/usuarios', icon: ShieldCheck },
        { title: 'Suporte', href: '/admin/suporte', icon: LifeBuoy, badge: contadores.chamadosAbertos },
        { title: 'Status do sistema', href: '/status', icon: BarChart3 },
        { title: 'Notificações', href: '/notificacoes', icon: Bell, badge: contadores.notificacoesNaoLidas },
      ] },
      { title: 'Operação financeira', items: [
        { title: 'Financeiro da plataforma', href: '/admin/financeiro', icon: Receipt },
        { title: 'Saques a moderar', href: '/admin/saques', icon: ArrowDownToLine },
        { title: 'Disputas', href: '/admin/disputas', icon: Scale },
        { title: 'Planos e preços', href: '/admin/planos', icon: Layers },
      ] },
      { title: 'Meu financeiro', collapsible: true, items: [
        { title: 'Faturas', href: '/faturas', icon: Receipt },
        { title: 'Saques', href: '/saques', icon: ArrowDownToLine },
        { title: 'Extrato', href: '/extrato', icon: Receipt },
        { title: 'Assinaturas', href: '/assinaturas', icon: Wallet },
        { title: 'Planos', href: '/planos', icon: CreditCard },
      ] },
      { title: 'Conta administrativa', collapsible: true, items: [
        { title: 'Perfil', href: '/perfil', icon: User },
        { title: 'Sessões', href: '/sessoes', icon: Monitor },
        { title: 'Configurações', href: '/configuracoes', icon: Settings },
      ] },
    ];
    if (ehCliente) {
      return [
        {
          title: 'Principal',
          items: [
            /*
             * Sem "Projetos" para o cliente — era a SEGUNDA porta do mesmo
             * cômodo, e a pior das duas.
             *
             * O dashboard dele já abre com "Aguardando você" e, abaixo, a
             * lista "Seus projetos" com o contexto que lhe importa: com quem
             * é, e como vai o prazo. `/projetos` entregava a lista do
             * DESIGNER sem adaptação nenhuma — "+ Novo" como o botão mais
             * chamativo da tela, "Editar" e "Excluir" em cada cartão (os dois
             * respondem 403 desde que a escrita no projeto virou do designer),
             * abas Board e Calendário, e um filtro "Cliente" na tela do
             * próprio cliente.
             *
             * A rota continua existindo e abrindo por URL: ela é escopada no
             * backend e não vaza projeto de ninguém. O que muda é parar de
             * oferecê-la.
             */
            { title: 'Dashboard', href: '/dashboard', icon: Home },
            { title: 'Convites', href: '/convites', icon: MailOpen, badge: contadores.convitesPendentes },
            { title: 'Equipes', href: '/equipes', icon: Users2 },
            { title: 'Notificações', href: '/notificacoes', icon: Bell, badge: contadores.notificacoesNaoLidas },
            // Escopada por clienteId no backend, e a página já abre em
            // `tipo: 'cliente'` — não é a tela do designer reaproveitada.

          ],
        },
        // Com o piloto desligado, o cliente ganha as telas do lado dele do
        // financeiro: as faturas que ele paga e as disputas. Saques, extrato,
        // assinatura e planos são da conta do designer — não entram aqui.
        ...(financeiroVisivel ? [{
          title: 'Financeiro',
          collapsible: true,
          items: [
            { title: 'Faturas', href: '/faturas', icon: Receipt },
            { title: 'Disputas', href: '/disputas', icon: Scale },
          ],
        }] : []),
        {
          title: 'Conta',
          collapsible: true,
          items: [
            { title: 'Perfil', href: '/perfil', icon: User },
            { title: 'Sessões', href: '/sessoes', icon: Monitor },
            { title: 'Configurações', href: '/configuracoes', icon: Settings },
            { title: 'Ajuda', href: '/suporte', icon: LifeBuoy },
          ],
        },
      ];
    }

    return [
      {
        title: 'Trabalho',
        items: [
          { title: 'Dashboard', href: '/dashboard', icon: Home },
          { title: 'Projetos', href: '/projetos', icon: FolderOpen },
          { title: 'Artes', href: '/artes', icon: FileImage, precisa: 'projeto' },
          // Tarefas saiu do menu enquanto não existe criador de tarefa no
          // produto — ver app/(dashboard)/tarefas/page.tsx. As tarefas seguem
          // dentro do projeto, na aba Tarefas.
          { title: 'Prazos', href: '/prazos', icon: Clock, precisa: 'projeto' },
        ],
      },
      {
        // Links compartilhados sai de Configurações: mandar o link ao cliente
        // é fluxo de revisão, não ajuste de conta.
        title: 'Colaboração',
        items: [
          { title: 'Feedbacks', href: '/feedbacks', icon: MessageSquare, badge: contadores.feedbacksPendentes, precisa: 'arte' },
          { title: 'Links compartilhados', href: '/links', icon: LinkIcon, precisa: 'arte' },
          { title: 'Convites', href: '/convites', icon: MailOpen, badge: contadores.convitesPendentes },
          { title: 'Notificações', href: '/notificacoes', icon: Bell, badge: contadores.notificacoesNaoLidas },
        ],
      },
      {
        title: 'Pessoas',
        collapsible: true,
        items: [
          { title: 'Clientes', href: '/clientes', icon: Users },
          { title: 'Equipes', href: '/equipes', icon: Users2 },
        ],
      },
      // A seção Financeiro do designer só existe com o piloto desligado
      // (flag do servidor). No piloto ela era uma seção morta — o ADM tem
      // menu próprio e designer/cliente nunca a viam — e saiu no #190;
      // agora ela volta condicionada à flag, não ao papel.
      ...(financeiroVisivel ? [{
        title: 'Financeiro',
        collapsible: true,
        items: [
          { title: 'Faturas', href: '/faturas', icon: Receipt, precisa: 'projeto' as const },
          { title: 'Saques', href: '/saques', icon: ArrowDownToLine, precisa: 'projeto' as const },
          { title: 'Extrato', href: '/extrato', icon: Receipt, precisa: 'projeto' as const },
          { title: 'Disputas', href: '/disputas', icon: Scale, precisa: 'projeto' as const },
          { title: 'Assinatura', href: '/assinaturas', icon: Wallet },
          { title: 'Planos', href: '/planos', icon: CreditCard },
        ],
      }] : []),
      {
        title: 'Conta',
        collapsible: true,
        items: [
          { title: 'Perfil', href: '/perfil', icon: User },
          { title: 'Sessões', href: '/sessoes', icon: Monitor },
          { title: 'Configurações', href: '/configuracoes', icon: Settings },
          { title: 'Ajuda', href: '/suporte', icon: LifeBuoy },
        ],
      },
    ];
  }, [
    ehAdmin,
    ehCliente,
    financeiroVisivel,
    contadores.feedbacksPendentes,
    contadores.notificacoesNaoLidas,
    contadores.convitesPendentes,
    contadores.chamadosAbertos
  ]);

  const toggleSection = (sectionTitle: string) => {
    setSectionsCollapsed(prev => ({ ...prev, [sectionTitle]: !prev[sectionTitle] }));
  };

  return (
    <TooltipProvider delayDuration={50}>
      <div
        className={cn(
          "group/sidebar relative flex h-full flex-col overflow-hidden border-r-2 border-dashed border-stitch bg-sidebar transition-[width] duration-300 ease-out",
          semColapso ? "w-full border-r-0" : collapsed ? "w-[4.5rem]" : "w-72"
        )}
        aria-label="Barra lateral de navegação"
      >
        {/* Header */}
        <div className={cn("flex items-center justify-between px-4 pb-1 pt-4", collapsed && "justify-center px-2")}>
          <div className={cn("flex items-center gap-2", collapsed && "hidden")}>
            <div>
              <Logo width={76} />
              <p className="mt-1 flex items-center gap-1 text-xs font-bold text-muted-foreground">
                <Sparkle className="size-3" />
                {ehAdmin ? 'Administração do VIU' : 'Revisão de design'}
              </p>
            </div>
          </div>
          {collapsed && <Sparkle className="size-5" />}

          {!semColapso && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={toggleCollapsed}
                  aria-label={collapsed ? "Expandir navegação (Ctrl/Cmd+B)" : "Recolher navegação (Ctrl/Cmd+B)"}
                  aria-pressed={collapsed}
                >
                  {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelRightClose className="h-4 w-4" />}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">
                <span>{collapsed ? 'Expandir' : 'Recolher'} (Ctrl/Cmd + B)</span>
              </TooltipContent>
            </Tooltip>
          )}
        </div>

        <Separator className="my-3 bg-stitch/60" />

        {/*
          Navegação — `min-h-0` junto do `flex-1`.

          O `ScrollArea` já estava aqui e já pedia `overflow: scroll`, mas
          `flex-1` sozinho não o limita: um item flex nasce com
          `min-height: auto`, então ele cresce até caber o conteúdo em vez de
          caber na casca. Medido: viewport de 942px dentro de uma casca de
          600px, `scrollHeight === clientHeight`, logo nada para rolar — e o
          rodapé da barra ficava inalcançável.

          Com ~24 itens, o último ("Configurações") terminava em 1015px: em
          qualquer janela mais baixa que isso — ou seja, todo notebook — FINANCEIRO
          e CONTA inteiros, e o cartão da própria pessoa, ficavam fora da tela
          sem nenhum jeito de chegar lá.
        */}
        <ScrollArea className="min-h-0 flex-1 basis-0 overflow-hidden px-2">
          <nav className="space-y-5">
            {navigationSections.map((section) => {
              const isCollapsedSection = sectionsCollapsed[section.title];
              // Recolhida, a barra não mostra o botão de expandir a seção:
              // respeitar o colapso aqui faria os itens sumirem sem volta.
              const showItems = collapsed || !section.collapsible || !isCollapsedSection;

              return (
                <div key={section.title}>
                  <div className={cn(
                    "mb-1 flex items-center justify-between px-2",
                    collapsed && "justify-center"
                  )}>
                    {!collapsed && (
                      <h3 className="font-display text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft">
                        {section.title}
                      </h3>
                    )}

                    {section.collapsible && !collapsed && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => toggleSection(section.title)}
                        aria-label={isCollapsedSection ? "Expandir seção" : "Recolher seção"}
                      >
                        {isCollapsedSection ? (
                          <ChevronRight className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </Button>
                    )}

                    {collapsed && <div className="h-px w-8 bg-border" />}
                  </div>

                  {showItems && (
                    <div className={cn("space-y-1", collapsed && "space-y-2")}>
                      {section.items.map((item) => (
                        <NavItemRow
                          key={item.href}
                          item={item}
                          active={isActive(item.href)}
                          collapsed={collapsed}
                          bloqueio={motivoDoBloqueio(item, conteudo)}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </ScrollArea>

        {/* Rodapé: mascote, tema e conta. Admin fica sem mascote (DESIGN.md:
            financeiro/admin é só token). */}
        {!ehAdmin && !collapsed && (
          <div className="stitched relative mx-3 mb-3 rounded-[var(--radius)] border border-border bg-pink-soft/70 px-3 pb-3 pt-2 text-center">
            <Mascot pose="festa" size={72} decorative className="mx-auto" />
            <p className="font-display text-sm font-semibold leading-snug">
              Mandou a arte. <span className="text-primary">Viu?</span> Aprovou. ♡
            </p>
          </div>
        )}
        <div className={cn("px-3 pb-2", collapsed && "flex justify-center px-1")}>
          <TemaMascoteToggle compacto={collapsed} className={collapsed ? "h-9 w-9 px-0" : "h-9 w-full text-xs"} />
        </div>
        <SidebarUser collapsed={collapsed} />
      </div>
    </TooltipProvider>
  );
}

/**
 * Por que a tela ainda não faz sentido — ou `null` quando faz.
 *
 * Enquanto `conteudo` é `null` ninguém é bloqueado: não saber ainda não é
 * motivo para trancar.
 */
function motivoDoBloqueio(
  item: NavItem,
  conteudo: { temProjeto: boolean; temArte: boolean } | null,
): string | null {
  if (!item.precisa || !conteudo) return null;
  if (item.precisa === 'projeto' && !conteudo.temProjeto) {
    return 'Disponível depois do seu primeiro projeto';
  }
  if (item.precisa === 'arte' && !conteudo.temArte) {
    return 'Disponível depois da primeira arte enviada';
  }
  return null;
}

function NavItemRow({
  item,
  active,
  collapsed,
  bloqueio,
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  bloqueio?: string | null;
}) {
  const Icon = item.icon;

  const classe = cn(
    "group/item relative flex items-center rounded-full px-2.5 py-1.5 text-sm font-bold transition-all duration-200 outline-none",
    bloqueio
      ? "cursor-not-allowed text-muted-foreground/60"
      : "hover:-rotate-[0.5deg] hover:bg-pink-soft hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
    active && !bloqueio
      ? "bg-pink-soft text-foreground shadow-sticker-sm ring-1 ring-pink"
      : !bloqueio && "text-muted-foreground",
    item.disabled && "pointer-events-none opacity-50",
  );
  /* Ícone-adesivo: pastilha pastel com contorno branco, tom gira pelo href
     para a mesma tela ter sempre a mesma cor. */
  const tons = ["bg-pink-soft text-primary", "bg-lilac-soft text-[#46307a] dark:text-lilac", "bg-mint-soft text-[#166b4d] dark:text-mint", "bg-butter-soft text-[#7a5510] dark:text-butter", "bg-sky-soft text-[#245a86] dark:text-sky"];
  const tom = tons[[...item.href].reduce((n, c) => n + c.charCodeAt(0), 0) % tons.length];
  const chip = cn(
    "grid size-8 shrink-0 place-items-center rounded-full shadow-sticker-sm",
    active ? "bg-pink text-[#7a2d52] dark:text-[#5c1f3d]" : tom,
  );

  /**
   * Bloqueado não é `<Link>` com `pointer-events-none`: isso só engana o
   * mouse — teclado e leitor de tela continuam entrando. Aqui vira um `span`,
   * fora da ordem de tabulação, com `aria-disabled` para quem ouve a tela.
   */
  if (bloqueio) {
    const conteudoBloqueado = (
      <span className={classe} aria-disabled="true">
        {/*
          * Recolhida, a barra mostra só ícones: sem o cadeado sobreposto, a
          * única pista de "trancado" seria o cinza mais claro, que não se lê.
          * O cadeado fica pequeno e no canto para não apagar o ícone da tela,
          * que é o que identifica o item.
          */}
        <span className={cn(chip, "relative opacity-70", collapsed ? "mx-auto" : "mr-2.5")}>
          <Icon className="h-4 w-4" />
          {collapsed && (
            <Lock className="absolute -bottom-1 -right-1 h-2.5 w-2.5 rounded-full bg-background" aria-hidden />
          )}
        </span>
        {!collapsed && (
          <div className="ml-1 flex w-full items-center justify-between gap-2">
            <span>{item.title}</span>
            <Lock className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden />
          </div>
        )}
      </span>
    );

    return (
      <Tooltip>
        <TooltipTrigger asChild>{conteudoBloqueado}</TooltipTrigger>
        <TooltipContent side="right">
          <span>{bloqueio}</span>
        </TooltipContent>
      </Tooltip>
    );
  }

  const content = (
    <Link
      href={item.href}
      className={classe}
      aria-current={active ? 'page' : undefined}
    >
      <span className={cn(chip, collapsed ? "mx-auto" : "mr-2.5")} aria-hidden>
        <Icon className="h-4 w-4" />
      </span>

      {!collapsed && (
        <div className="ml-1 flex w-full items-center justify-between">
          <span>{item.title}</span>
          {renderBadge(item.badge)}
        </div>
      )}
    </Link>
  );

  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>{content}</TooltipTrigger>
        <TooltipContent side="right" className="flex items-center gap-2">
          <span className="font-medium">{item.title}</span>
          {renderBadge(item.badge)}
        </TooltipContent>
      </Tooltip>
    );
  }

  return content;
}

/**
 * O rodapé dizia nome e e-mail — quem é a conta, nunca que tipo de conta é.
 *
 * O tipo é escolhido uma vez no cadastro e nunca mais aparece: decide o que
 * entra no menu e de que lado das faturas a conta está, e a única tela que o
 * mostrava era o Perfil, com a palavra crua do banco. Dava para usar o VIU sem
 * lembrar o que se escolheu.
 *
 * Aqui ele vira uma tarja acima do nome, no mesmo idioma dos rótulos de seção
 * do produto. Recolhida, a barra guarda só o ícone — por isso o ícone também
 * muda com o papel, em vez do bonequinho genérico que servia para os dois.
 */
function SidebarUser({ collapsed }: { collapsed: boolean }) {
  const { user } = useAuth();
  const nome = user?.nome ?? 'Usuário';
  const email = user?.email ?? '—';

  const tipo = (user as { tipo?: string } | null)?.tipo;
  const papel =
    tipo === 'DESIGNER' ? { rotulo: 'Designer', Icone: Palette }
    : tipo === 'CLIENTE' ? { rotulo: 'Cliente', Icone: UserRound }
    : tipo === 'ADMIN' ? { rotulo: 'Admin', Icone: ShieldCheck }
    // Enquanto a sessão não chega não se inventa papel: o ícone genérico é a
    // resposta honesta para "ainda não sei".
    : { rotulo: null, Icone: User };

  return (
    <div className="border-t-2 border-dashed border-stitch p-3">
      <div className={cn("flex items-center gap-3", collapsed && "justify-center")}>
        <div
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-lilac-soft shadow-sticker-sm"
          title={papel.rotulo ? `${nome} — conta de ${papel.rotulo.toLowerCase()}` : nome}
        >
          <papel.Icone className="h-4 w-4 text-lilac-deep" />
        </div>
        {!collapsed && (
          <div className="min-w-0 flex-1">
            {papel.rotulo && (
              <p className="font-display text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-soft">
                {papel.rotulo}
              </p>
            )}
            <p className="truncate font-display text-sm font-semibold leading-tight">{nome}</p>
            <p className="truncate text-xs text-muted-foreground">{email}</p>
          </div>
        )}
      </div>
    </div>
  );
}
