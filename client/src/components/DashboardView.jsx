import React, { useEffect, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Sprout,
  Users,
  Briefcase,
  CheckCircle2,
  Calendar,
  Target,
  Edit3,
  Check,
  Clock,
  Copy,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { apiFetch, formatBRL, formatDateBR } from '../api';

const PIE_COLORS = ['#0E4B1D', '#76B800', '#1B7A33', '#9BD333', '#093414', '#4A934A'];

export default function DashboardView({ year, onNavigate }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState('');
  const [editingPanel, setEditingPanel] = useState(false);
  const [panelForm, setPanelForm] = useState({ openingBalance: '0', minCash: '0', realisticMarginPct: '20' });
  const [payingId, setPayingId] = useState(null);
  const [copiedAgenda, setCopiedAgenda] = useState(false);

  async function fetchDashboard() {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/dashboard?year=${year}`);
      setData(res);
      setGoalInput(String(res.annualGoal || 20000));
      if (res.panelConfig) {
        setPanelForm({
          openingBalance: String(res.panelConfig.openingBalance || 0),
          minCash: String(res.panelConfig.minCash || 0),
          realisticMarginPct: String(res.panelConfig.realisticMarginPct ?? 20),
        });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchDashboard();
  }, [year]);

  async function handleSaveGoal(e) {
    e.preventDefault();
    await apiFetch('/api/dashboard/goal', {
      method: 'PUT',
      body: JSON.stringify({ year, goal: Number(goalInput) }),
    });
    setEditingGoal(false);
    await fetchDashboard();
  }

  async function handleSavePanelConfig(e) {
    e.preventDefault();
    await apiFetch('/api/dashboard/panel-config', {
      method: 'PUT',
      body: JSON.stringify({
        year,
        openingBalance: Number(panelForm.openingBalance || 0),
        minCash: Number(panelForm.minCash || 0),
        realisticMarginPct: Number(panelForm.realisticMarginPct || 0),
      }),
    });
    setEditingPanel(false);
    await fetchDashboard();
  }

  async function handleQuickPay(id) {
    setPayingId(id);
    try {
      await apiFetch(`/api/transactions/${id}/pay`, { method: 'PATCH' });
      await fetchDashboard();
    } finally {
      setPayingId(null);
    }
  }

  function handleCopyNuvaboAgenda(agenda) {
    if (!agenda) return;
    const text = [
      `PAUTA PRÉ-MENTORIA NUVABO — DATA Jr. (${year})`,
      `• Saldo em Caixa (Pago): ${formatBRL(agenda.cashBalance)}`,
      `• Saldo Projetado Total: ${formatBRL(agenda.expectedBalance)}`,
      `• Projetos Ativos/Prospecção: ${agenda.activeProjects}`,
      `• Leads Ativos no Funil CRM: ${agenda.crmActiveLeads}`,
      `• Estações Instaladas em Campo: ${agenda.fieldUnitsActive}`,
      `• Pedidos de Hardware Pendentes: ${agenda.pendingOrders}`,
      `• Itens de Formalização Pendentes: ${agenda.pendingFormalization}`,
      `• Horas Dedicadas pela Equipe: ${Number(agenda.totalTeamHours || 0).toFixed(1)}h`,
    ].join('\n');
    navigator.clipboard?.writeText(text);
    setCopiedAgenda(true);
    setTimeout(() => setCopiedAgenda(false), 2500);
  }

  if (loading) {
    return <div className="p-8 text-sm text-slate-500">Carregando indicadores de {year}...</div>;
  }
  if (error) {
    return <div className="p-6 bg-red-50 text-red-700 rounded-2xl text-sm">{error}</div>;
  }
  if (!data) return null;

  const {
    kpis,
    monthly,
    categories,
    formalization,
    pinnedDocs,
    annualGoal = 20000,
    panelConfig = { openingBalance: 0, minCash: 0, realisticMarginPct: 20, scenario: 'Confortável' },
    stockAndProjects = { stockSpent: 0, pendingOrders: 0, projectsContracted: 0, projectsExpectedResult: 0 },
    pendingTransactions = [],
    nuvaboAgenda = null,
  } = data;
  const goalPct = annualGoal > 0 ? Math.min(100, Math.round((kpis.totalEntradas / annualGoal) * 100)) : 0;
  const fund = kpis.reinvestmentFund || 0;
  const allocation = [
    { label: 'Infraestrutura & Nuvem', pct: 30, value: fund * 0.3 },
    { label: 'Equipamentos & IoT Agro', pct: 30, value: fund * 0.3 },
    { label: 'Capacitação de Membros', pct: 20, value: fund * 0.2 },
    { label: 'Reserva de Caixa EJ', pct: 20, value: fund * 0.2 },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-emerald-100 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Saldo Líquido ({year})</span>
            <div className="p-2 rounded-xl bg-sprout-light text-forest">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-forest mt-2">{formatBRL(kpis.saldoLiquido)}</p>
          <p className="text-xs text-slate-500 mt-1">
            Previsto: <strong className="text-emerald-700">{formatBRL(kpis.saldoPrevisto ?? kpis.saldoLiquido)}</strong> • Média:{' '}
            <strong className="text-slate-700">{formatBRL(kpis.mediaMensal)}</strong>
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-emerald-100 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Receitas Pagas</span>
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-2">{formatBRL(kpis.totalEntradas)}</p>
          <p className="text-xs text-slate-500 mt-1">
            A receber: {formatBRL(kpis.pendenteEntradas)}
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-emerald-100 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Despesas Pagas</span>
            <div className="p-2 rounded-xl bg-amber-50 text-amber-700">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-2">{formatBRL(kpis.totalSaidas)}</p>
          <p className="text-xs text-slate-500 mt-1">
            Pendentes: {formatBRL(kpis.pendenteSaidas)}
          </p>
        </div>

        <div className="bg-forest text-white rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-emerald-100">Fundo de Reinvestimento</span>
            <div className="p-2 rounded-xl bg-white/10 text-sprout">
              <Sprout className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold mt-2">{formatBRL(kpis.reinvestmentFund)}</p>
          <p className="text-[11px] text-emerald-100 mt-1">
            100% retido na EJ (Resolução IFC nº 63/2021)
          </p>
        </div>
      </div>

      {/* Meta Anual & Alocação do Fundo */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-emerald-100 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-forest" />
              <h3 className="font-semibold text-slate-800 text-sm">
                Meta Anual de Faturamento ({year})
              </h3>
            </div>
            {!editingGoal ? (
              <button
                onClick={() => setEditingGoal(true)}
                className="inline-flex items-center gap-1 text-xs text-forest hover:underline font-medium"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Editar meta
              </button>
            ) : (
              <form onSubmit={handleSaveGoal} className="flex items-center gap-1.5">
                <input
                  type="number"
                  min="1"
                  step="100"
                  value={goalInput}
                  onChange={(e) => setGoalInput(e.target.value)}
                  className="w-28 text-xs rounded-lg border border-slate-300 px-2 py-1"
                />
                <button
                  type="submit"
                  className="p-1.5 rounded-lg bg-forest text-white hover:bg-forest-dark"
                  title="Salvar meta"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              </form>
            )}
          </div>

          <div className="flex items-baseline justify-between text-xs mb-2">
            <span className="text-slate-600">
              Realizado: <strong className="text-forest">{formatBRL(kpis.totalEntradas)}</strong> de{' '}
              <strong>{formatBRL(annualGoal)}</strong>
            </span>
            <span className="font-bold text-forest bg-sprout-light px-2.5 py-0.5 rounded-full">
              {goalPct}%
            </span>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden">
            <div
              className="bg-gradient-to-r from-forest to-sprout h-3 rounded-full transition-all duration-300"
              style={{ width: `${goalPct}%` }}
            />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-emerald-100 shadow-sm">
          <h3 className="font-semibold text-slate-800 text-sm mb-3">
            Plano Sugerido de Reinvestimento na EJ
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            {allocation.map((a) => (
              <div key={a.label} className="p-2.5 rounded-xl bg-[#F6F9F6] border border-emerald-50">
                <span className="text-[10px] font-bold text-forest bg-sprout-light px-2 py-0.5 rounded-full">
                  {a.pct}%
                </span>
                <p className="font-bold text-slate-800 mt-1.5">{formatBRL(a.value)}</p>
                <p className="text-[10px] text-slate-500 leading-tight mt-0.5">{a.label}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Resumo da Aba Painel: Estoque, Projetos & Parâmetros do Caixa */}
      <div className="bg-white rounded-2xl p-5 border border-emerald-100 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-slate-800 text-sm">
              Painel de Estoque, Projetos & Parâmetros do Caixa ({year})
            </h3>
            <span
              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                panelConfig.scenario === 'Confortável'
                  ? 'bg-emerald-100 text-emerald-800'
                  : panelConfig.scenario === 'Atenção'
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-red-100 text-red-700'
              }`}
            >
              Cenário: {panelConfig.scenario}
            </span>
          </div>
          <button
            onClick={() => setEditingPanel(!editingPanel)}
            className="text-xs font-semibold text-forest hover:underline"
          >
            {editingPanel ? 'Fechar parâmetros' : 'Configurar caixa inicial / mínimo / folga'}
          </button>
        </div>

        {editingPanel && (
          <form
            onSubmit={handleSavePanelConfig}
            className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-[#F6F9F6] p-3.5 rounded-xl border border-emerald-50 text-xs items-end"
          >
            <div>
              <label className="block font-medium text-slate-600 mb-1">Saldo inicial do ano (R$)</label>
              <input
                type="number"
                step="0.01"
                value={panelForm.openingBalance}
                onChange={(e) => setPanelForm({ ...panelForm, openingBalance: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-1">Caixa mínimo essencial (R$)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={panelForm.minCash}
                onChange={(e) => setPanelForm({ ...panelForm, minCash: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-1">Folga cenário realista (%)</label>
              <input
                type="number"
                step="1"
                min="0"
                value={panelForm.realisticMarginPct}
                onChange={(e) => setPanelForm({ ...panelForm, realisticMarginPct: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-forest text-white font-semibold hover:bg-forest-dark"
            >
              Salvar Parâmetros
            </button>
          </form>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <button
            onClick={() => onNavigate('products')}
            className="text-left p-3.5 rounded-xl bg-[#F6F9F6] border border-emerald-50 hover:border-forest/40 transition"
          >
            <span className="text-slate-500">Gasto em compras de estoque</span>
            <p className="text-base font-bold text-slate-800 mt-1">
              {formatBRL(stockAndProjects.stockSpent)}
            </p>
          </button>
          <button
            onClick={() => onNavigate('products')}
            className="text-left p-3.5 rounded-xl bg-[#F6F9F6] border border-emerald-50 hover:border-forest/40 transition"
          >
            <span className="text-slate-500">Pedidos ainda não recebidos</span>
            <p className="text-base font-bold text-amber-700 mt-1">
              {stockAndProjects.pendingOrders} pedido(s)
            </p>
          </button>
          <button
            onClick={() => onNavigate('projects')}
            className="text-left p-3.5 rounded-xl bg-[#F6F9F6] border border-emerald-50 hover:border-forest/40 transition"
          >
            <span className="text-slate-500">Valor contratado em projetos</span>
            <p className="text-base font-bold text-forest mt-1">
              {formatBRL(stockAndProjects.projectsContracted)}
            </p>
          </button>
          <button
            onClick={() => onNavigate('projects')}
            className="text-left p-3.5 rounded-xl bg-[#F6F9F6] border border-emerald-50 hover:border-forest/40 transition"
          >
            <span className="text-slate-500">Resultado previsto dos projetos</span>
            <p className="text-base font-bold text-emerald-700 mt-1">
              {formatBRL(stockAndProjects.projectsExpectedResult)}
            </p>
          </button>
        </div>
      </div>

      {/* Gráficos */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl p-5 border border-emerald-100 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-semibold text-slate-800">Fluxo Mensal ({year})</h3>
              <p className="text-xs text-slate-500">Entradas vs. Saídas realizadas por mês</p>
            </div>
            <button
              onClick={() => onNavigate('dre')}
              className="text-xs font-medium text-forest hover:underline"
            >
              Ver Resumo Mensal & DRE →
            </button>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(val) => formatBRL(val)} />
                <Legend />
                <Bar dataKey="entradas" name="Entradas" fill="#0E4B1D" radius={[6, 6, 0, 0]} />
                <Bar dataKey="saidas" name="Saídas" fill="#76B800" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-emerald-100 shadow-sm">
          <h3 className="font-semibold text-slate-800 mb-1">Distribuição por Categoria</h3>
          <p className="text-xs text-slate-500 mb-4">Lançamentos pagos no exercício</p>
          {categories.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-slate-400">
              Sem lançamentos pagos neste ano.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categories}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={80}
                    paddingAngle={3}
                  >
                    {categories.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => formatBRL(val)} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Painel Administrativo: Formalização, Equipe/Projetos e Mentoria NuVaBo */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl p-5 border border-emerald-100 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-slate-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-sprout" />
              Formalização IFC (63/2021)
            </h3>
            <span className="text-xs font-bold text-forest bg-sprout-light px-2.5 py-1 rounded-full">
              {formalization.percent}%
            </span>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-2.5 mb-3 overflow-hidden">
            <div
              className="bg-sprout h-2.5 rounded-full transition-all"
              style={{ width: `${formalization.percent}%` }}
            />
          </div>
          <p className="text-xs text-slate-500 mb-3">
            {formalization.completed} de {formalization.total} encaminhamentos concluídos
          </p>
          <ul className="space-y-2">
            {formalization.pendingTop.map((t) => (
              <li
                key={t.id}
                className="text-xs bg-slate-50 rounded-xl p-2.5 text-slate-700 border border-slate-100"
              >
                {t.title}
              </li>
            ))}
          </ul>
          <button
            onClick={() => onNavigate('governance')}
            className="mt-4 text-xs font-semibold text-forest hover:underline"
          >
            Gerenciar checklist completo →
          </button>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-emerald-100 shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="font-semibold text-slate-800 mb-3">Operação & Equipe</h3>
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 rounded-xl bg-[#F6F9F6]">
                <div className="flex items-center gap-3">
                  <Users className="w-5 h-5 text-forest" />
                  <div>
                    <p className="text-sm font-semibold text-slate-800">Membros Ativos</p>
                    <p className="text-xs text-slate-500">Atuação formativa • Resolução IFC nº 63/2021</p>
                  </div>
                </div>
                <span className="text-xl font-bold text-forest">{kpis.activeMembers}</span>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-[#F6F9F6]">
                <div className="flex items-center gap-3">
                  <Briefcase className="w-5 h-5 text-sprout-dark" />
                  <div>
                    <p className="text-sm font-semibold text-slate-800">Projetos Cadastrados</p>
                    <p className="text-xs text-slate-500">{kpis.activeProjects} em andamento/prospecção</p>
                  </div>
                </div>
                <span className="text-xl font-bold text-forest">{kpis.totalProjects}</span>
              </div>
            </div>
          </div>

          <div className="mt-4 flex gap-3">
            <button
              onClick={() => onNavigate('team')}
              className="flex-1 text-xs font-semibold py-2 rounded-xl border border-forest text-forest hover:bg-sprout-light/40 transition"
            >
              Ver Equipe
            </button>
            <button
              onClick={() => onNavigate('projects')}
              className="flex-1 text-xs font-semibold py-2 rounded-xl bg-forest text-white hover:bg-forest-dark transition"
            >
              Ver Projetos
            </button>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-emerald-100 shadow-sm">
          <h3 className="font-semibold text-slate-800 flex items-center gap-2 mb-3">
            <Calendar className="w-4 h-4 text-forest" />
            Mentoria NuVaBo & Registros
          </h3>
          <div className="space-y-2.5">
            {pinnedDocs.map((doc) => (
              <div key={doc.id} className="p-3 rounded-xl bg-[#F6F9F6] border border-emerald-50">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase text-forest bg-sprout-light px-2 py-0.5 rounded-full">
                    {doc.doc_type}
                  </span>
                  <span className="text-[11px] text-slate-500">{formatDateBR(doc.event_date)}</span>
                </div>
                <p className="text-xs font-semibold text-slate-800 mt-1.5">{doc.title}</p>
                <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">{doc.summary}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Contas Pendentes & Pauta Pré-Mentoria NuVaBo */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-emerald-100 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-slate-800 flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-600" />
                Contas Pendentes (Baixa Rápida)
              </h3>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                {pendingTransactions.length} pendente(s)
              </span>
            </div>

            {pendingTransactions.length === 0 ? (
              <p className="text-xs text-slate-500 bg-[#F6F9F6] rounded-xl p-4 border border-emerald-100">
                Nenhuma conta ou recebimento pendente no exercício de {year}.
              </p>
            ) : (
              <div className="space-y-2">
                {pendingTransactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-800 truncate">
                        {tx.description}
                        {tx.installment_label ? ` (${tx.installment_label})` : ''}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {tx.category} • Venc.: {formatDateBR(tx.due_date || tx.date)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`font-bold ${
                          tx.type === 'entrada' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {tx.type === 'entrada' ? '+' : '-'} {formatBRL(tx.amount)}
                      </span>
                      <button
                        onClick={() => handleQuickPay(tx.id)}
                        disabled={payingId === tx.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-forest text-white text-[11px] font-semibold hover:bg-forest-dark disabled:opacity-50 transition"
                        title="Dar baixa como Pago"
                      >
                        <Check className="w-3 h-3" />
                        {payingId === tx.id ? '...' : 'Pagar'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <button
            onClick={() => onNavigate('transactions')}
            className="mt-4 text-xs font-semibold text-forest hover:underline text-left"
          >
            Ver todos os lançamentos e anexos →
          </button>
        </div>

        {nuvaboAgenda && (
          <div className="bg-white rounded-2xl p-5 border border-emerald-100 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold text-slate-800 flex items-center gap-2">
                  <Target className="w-4 h-4 text-forest" />
                  Pauta Automática Pré-Mentoria NuVaBo
                </h3>
                <button
                  onClick={() => handleCopyNuvaboAgenda(nuvaboAgenda)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-emerald-200 bg-[#F6F9F6] text-forest hover:bg-sprout-light transition"
                >
                  {copiedAgenda ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedAgenda ? 'Copiado!' : 'Copiar Pauta'}
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="bg-[#F6F9F6] rounded-xl p-2.5 border border-emerald-100">
                  <p className="text-[11px] text-slate-500">Caixa Pago</p>
                  <p className="font-bold text-forest">{formatBRL(nuvaboAgenda.cashBalance)}</p>
                </div>
                <div className="bg-[#F6F9F6] rounded-xl p-2.5 border border-emerald-100">
                  <p className="text-[11px] text-slate-500">Projetos Ativos</p>
                  <p className="font-bold text-slate-800">{nuvaboAgenda.activeProjects}</p>
                </div>
                <div className="bg-[#F6F9F6] rounded-xl p-2.5 border border-emerald-100">
                  <p className="text-[11px] text-slate-500">Leads no CRM</p>
                  <p className="font-bold text-slate-800">{nuvaboAgenda.crmActiveLeads}</p>
                </div>
                <div className="bg-[#F6F9F6] rounded-xl p-2.5 border border-emerald-100">
                  <p className="text-[11px] text-slate-500">Estações em Campo</p>
                  <p className="font-bold text-emerald-700">{nuvaboAgenda.fieldUnitsActive}</p>
                </div>
                <div className="bg-[#F6F9F6] rounded-xl p-2.5 border border-emerald-100">
                  <p className="text-[11px] text-slate-500">Compras Pendentes</p>
                  <p className="font-bold text-amber-700">{nuvaboAgenda.pendingOrders}</p>
                </div>
                <div className="bg-[#F6F9F6] rounded-xl p-2.5 border border-emerald-100">
                  <p className="text-[11px] text-slate-500">Horas da Equipe</p>
                  <p className="font-bold text-forest">
                    {Number(nuvaboAgenda.totalTeamHours || 0).toFixed(1)}h
                  </p>
                </div>
              </div>
            </div>
            <p className="mt-4 text-[11px] text-slate-500">
              Pendências de formalização: <strong>{nuvaboAgenda.pendingFormalization}</strong> item(ns). Use o botão acima para colar os indicadores no grupo da incubadora.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
