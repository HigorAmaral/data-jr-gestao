import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  ArrowLeftRight,
  FileSpreadsheet,
  Sheet,
  Users,
  Briefcase,
  ShieldCheck,
  UserCog,
  Receipt,
  Settings,
  LogOut,
  Menu,
  X,
  Bell,
  ChevronRight,
  Search,
  Calendar,
  AlertCircle,
  CheckCircle2,
  Cpu,
  Boxes,
  FileCheck2,
  Kanban,
  Sun,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
} from 'lucide-react';
import { apiFetch, formatBRL, getToken, setToken } from './api';
import LoginView from './components/LoginView';
import UiDialogHost from './components/UiDialogHost';

const DashboardView = lazy(() => import('./components/DashboardView'));
const TransactionsView = lazy(() => import('./components/TransactionsView'));
const DreSummaryView = lazy(() => import('./components/DreSummaryView'));
const SheetsView = lazy(() => import('./components/SheetsView'));
const TeamView = lazy(() => import('./components/TeamView'));
const ProjectsView = lazy(() => import('./components/ProjectsView'));
const GovernanceView = lazy(() => import('./components/GovernanceView'));
const ProvidersView = lazy(() => import('./components/ProvidersView'));
const BillingView = lazy(() => import('./components/BillingView'));
const ProductsView = lazy(() => import('./components/ProductsView'));
const StockView = lazy(() => import('./components/StockView'));
const ProposalsView = lazy(() => import('./components/ProposalsView'));
const OperationsView = lazy(() => import('./components/OperationsView'));
const SettingsView = lazy(() => import('./components/SettingsView'));

const NAV_GROUPS = [
  {
    group: 'Visão Geral',
    items: [{ id: 'dashboard', label: 'Dashboard & Indicadores', icon: LayoutDashboard }],
  },
  {
    group: 'Financeiro',
    items: [
      { id: 'transactions', label: 'Lançamentos Financeiros', icon: ArrowLeftRight },
      { id: 'proposals', label: 'Orçamentos & Propostas', icon: FileCheck2 },
      { id: 'billing', label: 'Notas Fiscais & Contratos', icon: Receipt },
      { id: 'dre', label: 'Resumo Mensal & DRE', icon: FileSpreadsheet },
      { id: 'sheets', label: 'Google Sheets', icon: Sheet, badge: 'Sync' },
      { id: 'providers', label: 'Prestadores Externos', icon: UserCog },
    ],
  },
  {
    group: 'Administrativo',
    items: [
      { id: 'products', label: 'Produtos & Peças', icon: Cpu },
      { id: 'stock', label: 'Estoque de Hardware', icon: Boxes },
      { id: 'team', label: 'Equipe & Horas', icon: Users },
      { id: 'projects', label: 'Projetos & Clientes', icon: Briefcase },
      { id: 'operations', label: 'CRM & Estações', icon: Kanban },
      { id: 'governance', label: 'Formalização & Atas', icon: ShieldCheck },
      { id: 'settings', label: 'Acessos & Senha', icon: Settings },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);
const VALID_TAB_IDS = new Set(ALL_NAV_ITEMS.map((item) => item.id));

function getInitialTab() {
  try {
    const hashTab = window.location.hash.replace(/^#/, '');
    if (VALID_TAB_IDS.has(hashTab)) return hashTab;
    const saved = localStorage.getItem('datajr_active_tab');
    if (saved && VALID_TAB_IDS.has(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'dashboard';
}

export default function App() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeTab, setActiveTab] = useState(getInitialTab);
  const [year, setYear] = useState(() => {
    try {
      return localStorage.getItem('datajr_year') || '2027';
    } catch {
      return '2027';
    }
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [alerts, setAlerts] = useState([]);
  const [dismissedKeys, setDismissedKeys] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('datajr_dismissed_alerts') || '[]');
    } catch {
      return [];
    }
  });
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('datajr_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return localStorage.getItem('datajr_theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('datajr_sidebar_collapsed', String(sidebarCollapsed));
    } catch {
      // ignore storage errors
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('datajr_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
        setAlertsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener('datajr:unauthorized', onUnauthorized);

    if (!getToken()) {
      setCheckingAuth(false);
      return () => window.removeEventListener('datajr:unauthorized', onUnauthorized);
    }

    apiFetch('/api/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => setToken(null))
      .finally(() => setCheckingAuth(false));

    return () => window.removeEventListener('datajr:unauthorized', onUnauthorized);
  }, []);

  useEffect(() => {
    if (!user) return;
    apiFetch(`/api/dashboard?year=${year}`)
      .then((res) => {
        const list = [];
        if (res.formalization && res.formalization.completed < res.formalization.total) {
          const remaining = res.formalization.total - res.formalization.completed;
          list.push({
            id: 'form',
            kind: 'governance',
            title: `${remaining} etapa(s) pendente(s) na Resolução IFC 63/2021`,
            subtitle: `${res.formalization.percent}% do checklist institucional concluído`,
            tab: 'governance',
          });
        }
        if (res.kpis && (res.kpis.pendenteEntradas > 0 || res.kpis.pendenteSaidas > 0)) {
          const totalPend = (res.kpis.pendenteEntradas || 0) + (res.kpis.pendenteSaidas || 0);
          list.push({
            id: 'tx',
            kind: 'finance',
            title: `Lançamentos pendentes em ${year}`,
            subtitle: `Total pendente: ${formatBRL(totalPend)}`,
            tab: 'transactions',
          });
        }
        if (res.stockAndProjects && res.stockAndProjects.pendingOrders > 0) {
          list.push({
            id: 'stock',
            kind: 'finance',
            title: `${res.stockAndProjects.pendingOrders} pedido(s) de hardware em trânsito`,
            subtitle: 'Clique para acompanhar ou marcar como entregue',
            tab: 'stock',
          });
        }
        list.push({
          id: 'nuvabo',
          kind: 'mentoring',
          title: 'Mentoria NuVaBo <> Data Jr.',
          subtitle: 'Quartas-feiras, das 15h às 16h • Aslan Adolfo',
          tab: 'governance',
        });
        setAlerts(list);
      })
      .catch(() => {});
  }, [user, year, activeTab]);

  function getAlertKey(a) {
    return `${a.id}:${a.title}:${a.subtitle || ''}`;
  }

  function saveDismissedKeys(nextKeys) {
    setDismissedKeys(nextKeys);
    try {
      localStorage.setItem('datajr_dismissed_alerts', JSON.stringify(nextKeys));
    } catch {
      // ignore storage errors
    }
  }

  function dismissAlert(alert) {
    const key = getAlertKey(alert);
    if (!dismissedKeys.includes(key)) {
      saveDismissedKeys([...dismissedKeys, key]);
    }
  }

  function clearAllAlerts() {
    const keys = Array.from(new Set([...dismissedKeys, ...alerts.map(getAlertKey)]));
    saveDismissedKeys(keys);
  }

  function restoreDismissedAlerts() {
    saveDismissedKeys([]);
  }

  const visibleAlerts = alerts.filter((a) => !dismissedKeys.includes(getAlertKey(a)));

  function handleLogout() {
    setToken(null);
    setUser(null);
  }

  useEffect(() => {
    try {
      localStorage.setItem('datajr_active_tab', activeTab);
    } catch {
      // ignore storage errors
    }
    if (window.location.hash !== `#${activeTab}`) {
      window.history.replaceState(null, '', `#${activeTab}`);
    }
  }, [activeTab]);

  useEffect(() => {
    try {
      localStorage.setItem('datajr_year', year);
    } catch {
      // ignore storage errors
    }
  }, [year]);

  useEffect(() => {
    const onHashChange = () => {
      const hashTab = window.location.hash.replace(/^#/, '');
      if (VALID_TAB_IDS.has(hashTab)) {
        setActiveTab(hashTab);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  function navigateTo(tabId) {
    if (!VALID_TAB_IDS.has(tabId)) return;
    setActiveTab(tabId);
    setDrawerOpen(false);
    setAlertsOpen(false);
  }

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-[#F6F9F6] flex items-center justify-center text-sm text-forest font-medium">
        Carregando sistema DATA Jr...
      </div>
    );
  }

  if (!user) {
    return <LoginView onLogin={setUser} />;
  }

  const currentNav = ALL_NAV_ITEMS.find((n) => n.id === activeTab) || ALL_NAV_ITEMS[0];
  const currentGroup =
    NAV_GROUPS.find((g) => g.items.some((item) => item.id === activeTab))?.group || 'Visão Geral';
  const initials = (user.name || 'DJ')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

  const SidebarContent = ({ isMobile = false }) => {
    const compact = sidebarCollapsed && !isMobile;
    return (
      <div className="flex flex-col justify-between h-full">
        <div className="space-y-4">
          {/* Topo da barra lateral: logo + botão recolher */}
          <div className={`flex items-center ${compact ? 'flex-col gap-2' : 'justify-between gap-2'}`}>
            {compact ? (
              <div
                className="w-10 h-10 bg-white rounded-2xl shadow-md flex items-center justify-center font-extrabold text-forest text-xs tracking-tight"
                title="DATA Jr."
              >
                DJ
              </div>
            ) : (
              <div className="flex-1 bg-white rounded-2xl p-2.5 shadow-md flex items-center justify-center">
                <img src="/logo-horizontal.png" alt="DATA Jr." className="h-8 object-contain" />
              </div>
            )}

            {isMobile ? (
              <button
                onClick={() => setDrawerOpen(false)}
                className="p-2 rounded-xl bg-white/10 text-white hover:bg-white/20"
                aria-label="Fechar menu"
              >
                <X className="w-5 h-5" />
              </button>
            ) : (
              <button
                onClick={() => setSidebarCollapsed((prev) => !prev)}
                className="p-2 rounded-xl bg-white/10 text-emerald-100 hover:bg-white/20 hover:text-white transition shrink-0"
                title={compact ? 'Expandir barra lateral' : 'Recolher barra lateral'}
                aria-label={compact ? 'Expandir barra lateral' : 'Recolher barra lateral'}
              >
                {compact ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
              </button>
            )}
          </div>

          {/* Navegação agrupada */}
          <nav className="space-y-3.5">
            {NAV_GROUPS.map((section) => (
              <div key={section.group}>
                {!compact && (
                  <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-200/60">
                    {section.group}
                  </p>
                )}
                <div className="space-y-0.5">
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => navigateTo(item.id)}
                        title={compact ? item.label : undefined}
                        className={`group relative w-full flex items-center ${
                          compact ? 'justify-center px-2 py-2' : 'justify-between px-3 py-2'
                        } rounded-xl text-[13px] font-medium transition-all duration-150 ${
                          active
                            ? 'bg-white/15 text-white font-semibold shadow-sm backdrop-blur-sm'
                            : 'text-emerald-100/80 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {active && (
                          <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-sprout" />
                        )}
                        <span className={`flex items-center ${compact ? '' : 'gap-2.5 min-w-0'}`}>
                          <span
                            className={`p-1.5 rounded-lg transition-colors ${
                              active
                                ? 'bg-sprout text-forest-dark'
                                : 'bg-white/5 text-emerald-200 group-hover:bg-white/10 group-hover:text-white'
                            }`}
                          >
                            <Icon className="w-4 h-4 shrink-0" />
                          </span>
                          {!compact && <span className="truncate">{item.label}</span>}
                        </span>

                        {!compact &&
                          (item.badge ? (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sprout/20 text-sprout border border-sprout/30">
                              {item.badge}
                            </span>
                          ) : (
                            active && <ChevronRight className="w-3.5 h-3.5 text-sprout shrink-0" />
                          ))}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* Rodapé institucional e perfil */}
        <div className="space-y-2.5 pt-3 border-t border-white/10 mt-4">
          {!compact && (
            <div className="bg-black/20 border border-white/10 rounded-xl p-2.5 text-[11px] text-emerald-100/90">
              <div className="flex items-center gap-1.5 font-semibold text-white">
                <ShieldCheck className="w-3.5 h-3.5 text-sprout" />
                Resolução IFC nº 63/2021
              </div>
              <p className="mt-0.5 text-[10px] text-emerald-200/80 leading-snug">
                Associação sem fins lucrativos • IFC Campus Araquari
              </p>
            </div>
          )}

          <div
            className={`flex items-center ${
              compact ? 'flex-col gap-2 p-1.5' : 'justify-between gap-2 p-2'
            } bg-white/10 border border-white/10 rounded-2xl`}
          >
            <div className={`flex items-center ${compact ? '' : 'gap-2.5 min-w-0'}`}>
              <div
                className="w-8 h-8 rounded-xl bg-sprout text-forest-dark font-bold text-xs flex items-center justify-center shrink-0 shadow-sm"
                title={`${user.name} (${user.email})`}
              >
                {initials}
              </div>
              {!compact && (
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">{user.name}</p>
                  <p className="text-[10px] text-emerald-200/80 truncate">{user.email}</p>
                </div>
              )}
            </div>
            <button
              onClick={handleLogout}
              title="Sair do sistema"
              className="p-2 rounded-xl bg-white/5 hover:bg-rose-500/20 text-emerald-100 hover:text-rose-200 transition shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#F6F9F6] flex flex-col lg:flex-row">
      {/* Sidebar Desktop */}
      <aside
        className={`no-print hidden lg:flex ${
          sidebarCollapsed ? 'lg:w-[76px] px-2.5 py-4' : 'lg:w-[275px] p-4'
        } lg:sticky lg:top-0 lg:h-screen bg-gradient-to-b from-[#0C3F18] via-[#0E4B1D] to-[#07290F] text-white flex-col shrink-0 relative overflow-hidden shadow-xl transition-all duration-200`}
      >
        <div className="pointer-events-none absolute -top-24 -right-24 w-56 h-56 rounded-full bg-sprout/15 blur-3xl" />
        <div className="pointer-events-none absolute bottom-12 -left-20 w-44 h-44 rounded-full bg-sprout/10 blur-3xl" />
        <div className="relative z-10 h-full overflow-y-auto no-scrollbar">
          <SidebarContent />
        </div>
      </aside>

      {/* Drawer Mobile / Tablet */}
      {drawerOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-[280px] max-w-[85vw] bg-gradient-to-b from-[#0C3F18] via-[#0E4B1D] to-[#07290F] text-white p-4 overflow-y-auto no-scrollbar shadow-2xl">
            <SidebarContent isMobile />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar responsiva */}
        <header className="no-print sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-emerald-100 px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-[#F6F9F6] text-forest border border-emerald-100 hover:bg-sprout-light"
              aria-label="Abrir menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                <span className="text-forest">{currentGroup}</span>
                <span>›</span>
                <span className="truncate">{currentNav.label}</span>
              </div>
              <h1 className="text-base sm:text-xl font-bold text-slate-800 truncate leading-tight">
                {currentNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <div className="relative">
              <button
                onClick={() => setQuickAddOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 bg-forest hover:bg-forest-dark text-white px-3 py-1.5 rounded-xl text-xs font-semibold shadow-xs transition"
                title="Atalho rápido para criar registros"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Novo</span>
              </button>
              {quickAddOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setQuickAddOpen(false)} />
                  <div className="bell-popover absolute right-0 mt-2 w-56 bg-white rounded-2xl border border-emerald-100 z-50 p-1.5 text-xs">
                    <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Acesso Rápido
                    </p>
                    {[
                      { tab: 'transactions', label: 'Lançamento Financeiro', icon: ArrowLeftRight },
                      { tab: 'proposals', label: 'Orçamento / Proposta', icon: FileCheck2 },
                      { tab: 'billing', label: 'Nota Fiscal / Contrato', icon: Receipt },
                      { tab: 'operations', label: 'Lead CRM / Estação', icon: Kanban },
                      { tab: 'stock', label: 'Componente no Estoque', icon: Boxes },
                    ].map((qa) => {
                      const QIcon = qa.icon;
                      return (
                        <button
                          key={qa.tab}
                          onClick={() => {
                            setQuickAddOpen(false);
                            navigateTo(qa.tab);
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-700 hover:bg-[#F6F9F6] hover:text-forest font-medium transition"
                        >
                          <QIcon className="w-3.5 h-3.5 text-forest" />
                          {qa.label}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
            <button
              onClick={() => setDarkMode((prev) => !prev)}
              className="p-2 rounded-xl border border-emerald-100 bg-[#F6F9F6] text-forest hover:bg-sprout-light transition"
              title={darkMode ? 'Alternar para Modo Claro' : 'Alternar para Modo Escuro'}
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              onClick={() => {
                setCmdQuery('');
                setCmdOpen(true);
              }}
              className="inline-flex items-center gap-2 bg-[#F6F9F6] hover:bg-sprout-light/60 border border-emerald-100 text-slate-600 px-3 py-1.5 rounded-xl text-xs transition"
              title="Busca rápida (Ctrl+K)"
            >
              <Search className="w-3.5 h-3.5 text-forest" />
              <span className="hidden md:inline">Busca rápida</span>
              <kbd className="hidden md:inline text-[10px] font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200 text-slate-400">
                Ctrl+K
              </kbd>
            </button>

            {(activeTab === 'dashboard' ||
              activeTab === 'transactions' ||
              activeTab === 'dre' ||
              activeTab === 'sheets') && (
              <div className="flex items-center gap-1.5 bg-[#F6F9F6] px-2.5 sm:px-3 py-1.5 rounded-xl border border-emerald-100 text-xs">
                <span className="hidden sm:inline text-slate-500 font-medium">Exercício:</span>
                <select
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className="font-bold text-forest bg-transparent focus:outline-none"
                >
                  <option value="2026">2026</option>
                  <option value="2027">2027</option>
                  <option value="2028">2028</option>
                </select>
              </div>
            )}

            {/* Sino de alertas / lembretes */}
            <div className="relative">
              <button
                onClick={() => setAlertsOpen(!alertsOpen)}
                className={`relative p-2 rounded-xl border transition ${
                  alertsOpen
                    ? 'bg-forest text-white border-forest'
                    : 'bg-[#F6F9F6] border-emerald-100 text-forest hover:bg-sprout-light'
                }`}
                title="Alertas e Lembretes"
              >
                <Bell className="w-4 h-4" />
                {visibleAlerts.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-sprout text-forest-dark text-[10px] font-bold flex items-center justify-center shadow-sm">
                    {visibleAlerts.length}
                  </span>
                )}
              </button>

              {alertsOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setAlertsOpen(false)}
                  />
                  <div className="bell-popover absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-emerald-100 z-50 overflow-hidden">
                    <div className="flex items-center justify-between px-4 py-3 bg-[#F6F9F6] border-b border-emerald-100">
                      <div className="flex items-center gap-2">
                        <Bell className="w-3.5 h-3.5 text-forest" />
                        <span className="text-xs font-bold text-slate-800">
                          Alertas & Lembretes ({visibleAlerts.length})
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {visibleAlerts.length > 0 && (
                          <button
                            onClick={clearAllAlerts}
                            className="text-[11px] font-semibold text-forest hover:underline"
                          >
                            Limpar
                          </button>
                        )}
                        <button
                          onClick={() => setAlertsOpen(false)}
                          className="text-slate-400 hover:text-slate-600"
                          aria-label="Fechar alertas"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {visibleAlerts.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500 space-y-1.5">
                        <CheckCircle2 className="w-7 h-7 text-sprout-dark mx-auto" />
                        <p className="font-semibold text-slate-700">Tudo em dia por aqui!</p>
                        <p className="text-[11px] text-slate-400">
                          Nenhum alerta pendente no momento.
                        </p>
                        {alerts.length > 0 && (
                          <button
                            onClick={restoreDismissedAlerts}
                            className="mt-1 text-[11px] font-semibold text-forest hover:underline"
                          >
                            Mostrar {alerts.length} aviso(s) dispensado(s)
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                        {visibleAlerts.map((a) => {
                          const Icon =
                            a.kind === 'finance'
                              ? AlertCircle
                              : a.kind === 'mentoring'
                              ? Calendar
                              : ShieldCheck;
                          const badgeStyle =
                            a.kind === 'finance'
                              ? 'bg-amber-50 text-amber-700'
                              : a.kind === 'mentoring'
                              ? 'bg-sprout-light text-forest'
                              : 'bg-emerald-50 text-forest';
                          return (
                            <div
                              key={a.id}
                              className="px-4 py-3 hover:bg-[#F6F9F6] flex items-start gap-2.5 transition group"
                            >
                              <button
                                onClick={() => navigateTo(a.tab)}
                                className="flex-1 min-w-0 flex items-start gap-3 text-left"
                              >
                                <div className={`p-2 rounded-xl shrink-0 mt-0.5 ${badgeStyle}`}>
                                  <Icon className="w-4 h-4" />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="text-xs font-semibold text-slate-800 group-hover:text-forest leading-snug">
                                    {a.title}
                                  </p>
                                  {a.subtitle && (
                                    <p className="text-[11px] text-slate-500 mt-0.5">{a.subtitle}</p>
                                  )}
                                </div>
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  dismissAlert(a);
                                }}
                                className="p-1 rounded-lg text-slate-300 hover:text-slate-600 hover:bg-slate-100 shrink-0 mt-0.5"
                                title="Dispensar notificação"
                                aria-label="Dispensar notificação"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Suspense
            fallback={
              <div className="bg-white rounded-2xl border border-emerald-100 p-8 text-center text-xs text-slate-500">
                Carregando módulo...
              </div>
            }
          >
            {activeTab === 'dashboard' && <DashboardView year={year} onNavigate={navigateTo} />}
            {activeTab === 'transactions' && <TransactionsView year={year} />}
            {activeTab === 'proposals' && <ProposalsView />}
            {activeTab === 'billing' && <BillingView />}
            {activeTab === 'dre' && <DreSummaryView year={year} />}
            {activeTab === 'sheets' && <SheetsView year={year} />}
            {activeTab === 'providers' && <ProvidersView />}
            {activeTab === 'products' && <ProductsView />}
            {activeTab === 'stock' && <StockView />}
            {activeTab === 'team' && <TeamView />}
            {activeTab === 'projects' && <ProjectsView />}
            {activeTab === 'operations' && <OperationsView />}
            {activeTab === 'governance' && <GovernanceView />}
            {activeTab === 'settings' && <SettingsView user={user} />}
          </Suspense>
        </main>
      </div>

      {/* Modal Busca Rápida Ctrl+K */}
      {cmdOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-start justify-center pt-20 p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-emerald-100 max-w-md w-full overflow-hidden">
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-100">
              <Search className="w-4 h-4 text-forest" />
              <input
                type="text"
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Ir para módulo (ex.: Notas, Sheets, DRE, Equipe)..."
                className="flex-1 text-sm focus:outline-none"
              />
              <button onClick={() => setCmdOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-2 max-h-72 overflow-y-auto space-y-1">
              {ALL_NAV_ITEMS.filter((item) =>
                item.label.toLowerCase().includes(cmdQuery.toLowerCase())
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      navigateTo(item.id);
                      setCmdOpen(false);
                    }}
                    className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium text-slate-700 hover:bg-[#F6F9F6] hover:text-forest transition"
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 text-forest" />
                      {item.label}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
      <UiDialogHost />
    </div>
  );
}
