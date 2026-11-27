const express = require('express');
const db = require('../db');
const { authMiddleware } = require('../auth');
const { logAudit } = require('../audit');

const router = express.Router();
router.use(authMiddleware);

const MONTH_LABELS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

router.get('/', async (req, res) => {
  try {
    const year = String(req.query.year || '2027');

    const { rows: txs } = await db.query(
      `SELECT id, tx_date, due_date, description, type, category, amount, status
       FROM transactions
       WHERE SUBSTR(tx_date, 1, 4) = $1 AND status != 'cancelado'
       ORDER BY tx_date ASC`,
      [year]
    );

    let totalEntradas = 0;
    let totalSaidas = 0;
    let totalPendenteEntradas = 0;
    let totalPendenteSaidas = 0;

    const monthly = MONTH_LABELS.map((label, idx) => ({
      month: idx + 1,
      label,
      entradas: 0,
      saidas: 0,
      saldo: 0,
    }));

    const categoryMap = new Map();

    for (const tx of txs) {
      const amount = Number(tx.amount) || 0;
      const monthIdx = Math.max(0, Math.min(11, Number(String(tx.tx_date).slice(5, 7)) - 1));

      if (tx.status === 'pago') {
        if (tx.type === 'entrada') {
          totalEntradas += amount;
          monthly[monthIdx].entradas += amount;
        } else {
          totalSaidas += amount;
          monthly[monthIdx].saidas += amount;
        }
        const catKey = `${tx.type}:${tx.category}`;
        const prev = categoryMap.get(catKey) || { name: tx.category, type: tx.type, value: 0 };
        prev.value += amount;
        categoryMap.set(catKey, prev);
      } else if (tx.status === 'pendente') {
        if (tx.type === 'entrada') totalPendenteEntradas += amount;
        else totalPendenteSaidas += amount;
      }
    }

    let running = 0;
    for (const m of monthly) {
      m.saldo = Number((m.entradas - m.saidas).toFixed(2));
      running += m.saldo;
      m.acumulado = Number(running.toFixed(2));
      m.entradas = Number(m.entradas.toFixed(2));
      m.saidas = Number(m.saidas.toFixed(2));
    }

    const saldoLiquido = Number((totalEntradas - totalSaidas).toFixed(2));
    const mediaMensal = Number((saldoLiquido / 12).toFixed(2));
    const saldoPrevisto = Number(
      (saldoLiquido + totalPendenteEntradas - totalPendenteSaidas).toFixed(2)
    );

    const { rows: tasks } = await db.query(
      'SELECT id, title, completed, due_date, priority FROM formalization_tasks ORDER BY id ASC'
    );
    const totalTasks = tasks.length;
    const completedTasks = tasks.filter((t) => Boolean(t.completed)).length;

    const { rows: projects } = await db.query(
      'SELECT id, status, contract_value, net_result, start_date FROM projects'
    );
    const { rows: parts } = await db.query(
      'SELECT qty_required, unit_cost, order_status FROM product_parts'
    );
    const { rows: members } = await db.query(
      'SELECT id, status, internship_hours FROM members'
    );
    const { rows: leads } = await db.query('SELECT id, stage FROM crm_leads');
    const { rows: units } = await db.query('SELECT id, status FROM field_units');
    const { rows: pinnedDocs } = await db.query(
      'SELECT id, title, doc_type, event_date, organizer, summary FROM meetings_docs WHERE is_pinned = $1 ORDER BY event_date DESC LIMIT 3',
      [true]
    );

    const { rows: settingsRows } = await db.query('SELECT key, value FROM app_settings');
    const settingsMap = new Map(settingsRows.map((s) => [s.key, s.value]));
    const annualGoal = Number(settingsMap.get(`annual_goal_${year}`)) || 20000;
    const openingBalance = Number(settingsMap.get(`opening_balance_${year}`)) || 0;
    const minCash = Number(settingsMap.get(`min_cash_${year}`)) || 0;
    const realisticMarginPct =
      settingsMap.has(`realistic_margin_${year}`)
        ? Number(settingsMap.get(`realistic_margin_${year}`))
        : 20;

    const saldoComAbertura = Number((saldoLiquido + openingBalance).toFixed(2));
    const saldoPrevistoFinal = Number((saldoPrevisto + openingBalance).toFixed(2));
    const scenario =
      saldoPrevistoFinal >= minCash * (1 + realisticMarginPct / 100)
        ? 'Confortável'
        : saldoPrevistoFinal >= minCash
        ? 'Atenção'
        : 'Crítico';

    const stockSpent = parts.reduce(
      (sum, pt) => sum + Number(pt.qty_required || 1) * Number(pt.unit_cost || 0),
      0
    );
    const pendingOrders = parts.filter((pt) => {
      const st = String(pt.order_status || '').toLowerCase();
      return st.includes('aguard') || st.includes('process') || st.includes('transit');
    }).length;

    const activeProjRows = projects.filter(
      (p) => p.status !== 'Cancelado' && (!p.start_date || String(p.start_date).startsWith(year))
    );
    const projectsContracted = activeProjRows.reduce(
      (sum, p) => sum + Number(p.contract_value || 0),
      0
    );
    const projectsExpectedResult = activeProjRows.reduce(
      (sum, p) => sum + Number(p.net_result || 0),
      0
    );

    const pendingTransactions = txs
      .filter((t) => t.status === 'pendente')
      .map((t) => ({ ...t, amount: Number(t.amount || 0) }));
    const totalTeamHours = members.reduce((s, m) => s + Number(m.internship_hours || 0), 0);

    return res.json({
      year,
      annualGoal,
      panelConfig: {
        openingBalance: Number(openingBalance.toFixed(2)),
        minCash: Number(minCash.toFixed(2)),
        realisticMarginPct,
        scenario,
      },
      stockAndProjects: {
        stockSpent: Number(stockSpent.toFixed(2)),
        pendingOrders,
        projectsContracted: Number(projectsContracted.toFixed(2)),
        projectsExpectedResult: Number(projectsExpectedResult.toFixed(2)),
      },
      pendingTransactions,
      nuvaboAgenda: {
        meetingSchedule: 'Quartas-feiras, 15h às 16h (Aslan Adolfo — NuVaBo)',
        cashBalance: saldoComAbertura,
        expectedBalance: saldoPrevistoFinal,
        pendingOrders,
        activeProjects: projects.filter((p) => p.status !== 'Concluído' && p.status !== 'Cancelado').length,
        crmActiveLeads: leads.filter((l) => l.stage !== 'Instalado').length,
        fieldUnitsActive: units.filter((u) => u.status === 'Ativa').length,
        pendingFormalization: totalTasks - completedTasks,
        totalTeamHours,
      },
      kpis: {
        totalEntradas: Number(totalEntradas.toFixed(2)),
        totalSaidas: Number(totalSaidas.toFixed(2)),
        saldoLiquido: saldoComAbertura,
        saldoPrevisto: saldoPrevistoFinal,
        mediaMensal,
        reinvestmentFund: saldoComAbertura > 0 ? saldoComAbertura : 0,
        pendenteEntradas: Number(totalPendenteEntradas.toFixed(2)),
        pendenteSaidas: Number(totalPendenteSaidas.toFixed(2)),
        activeMembers: members.filter((m) => m.status === 'Ativo').length,
        totalMembers: members.length,
        totalProjects: projects.length,
        activeProjects: projects.filter((p) => p.status !== 'Concluído' && p.status !== 'Cancelado').length,
      },
      monthly,
      categories: Array.from(categoryMap.values()).map((c) => ({
        ...c,
        value: Number(c.value.toFixed(2)),
      })),
      formalization: {
        total: totalTasks,
        completed: completedTasks,
        percent: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
        pendingTop: tasks.filter((t) => !t.completed).slice(0, 3),
      },
      pinnedDocs,
    });
  } catch (err) {
    console.error('Erro no dashboard:', err);
    return res.status(500).json({ error: 'Erro ao carregar indicadores.' });
  }
});

router.put('/goal', async (req, res) => {
  try {
    const { year = '2027', goal } = req.body || {};
    const numGoal = Number(goal);
    if (Number.isNaN(numGoal) || numGoal <= 0) {
      return res.status(400).json({ error: 'Informe uma meta anual positiva.' });
    }
    const key = `annual_goal_${year}`;
    const existing = await db.queryOne('SELECT key FROM app_settings WHERE key = $1', [key]);
    if (existing) {
      await db.query('UPDATE app_settings SET value = $1 WHERE key = $2', [String(numGoal), key]);
    } else {
      await db.query('INSERT INTO app_settings (key, value) VALUES ($1, $2)', [key, String(numGoal)]);
    }
    await logAudit(req.user?.email, 'Atualizar Meta Anual', 'Dashboard', `Meta ${year}: R$ ${numGoal.toFixed(2)}`);
    return res.json({ year, annualGoal: numGoal });
  } catch (err) {
    console.error('Erro ao salvar meta anual:', err);
    return res.status(500).json({ error: 'Erro ao salvar meta anual.' });
  }
});

router.put('/panel-config', async (req, res) => {
  try {
    const { year = '2026', openingBalance = 0, minCash = 0, realisticMarginPct = 20 } = req.body || {};
    const pairs = [
      [`opening_balance_${year}`, String(Number(openingBalance) || 0)],
      [`min_cash_${year}`, String(Number(minCash) || 0)],
      [`realistic_margin_${year}`, String(Number(realisticMarginPct) || 0)],
    ];
    for (const [key, value] of pairs) {
      const existing = await db.queryOne('SELECT key FROM app_settings WHERE key = $1', [key]);
      if (existing) {
        await db.query('UPDATE app_settings SET value = $1 WHERE key = $2', [value, key]);
      } else {
        await db.query('INSERT INTO app_settings (key, value) VALUES ($1, $2)', [key, value]);
      }
    }
    await logAudit(
      req.user?.email,
      'Atualizar Painel Financeiro',
      'Dashboard',
      `Ano ${year}: Abertura R$ ${Number(openingBalance || 0).toFixed(2)}, Mínimo R$ ${Number(minCash || 0).toFixed(2)}, Folga ${realisticMarginPct}%`
    );
    return res.json({ updated: true });
  } catch (err) {
    console.error('Erro ao salvar configurações do painel:', err);
    return res.status(500).json({ error: 'Erro ao salvar configurações.' });
  }
});

module.exports = router;
