import React, { useEffect, useState } from 'react';
import { showConfirm } from './UiDialogHost';
import {
  FileCheck2,
  Plus,
  Printer,
  ArrowRightCircle,
  Edit3,
  Trash2,
  X,
  CheckCircle2,
  Calculator,
} from 'lucide-react';
import { apiFetch, formatBRL, formatDateBR } from '../api';

const EMPTY_PROPOSAL = {
  proposal_number: '',
  client_name: '',
  client_contact: '',
  client_property: '',
  product_id: '',
  quantity: 1,
  bom_unit_cost: 0,
  extra_services_cost: 0,
  shipping_cost: 0,
  tax_pct: 0,
  margin_pct: 35,
  valid_until: '2026-12-30',
  status: 'Enviada',
  notes: '',
};

export default function ProposalsView() {
  const [proposals, setProposals] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_PROPOSAL);
  const [printProp, setPrintProp] = useState(null);

  async function loadAll() {
    setLoading(true);
    try {
      const [pRes, prodRes] = await Promise.all([
        apiFetch('/api/proposals'),
        apiFetch('/api/products'),
      ]);
      setProposals(pRes.proposals || []);
      setProducts(prodRes.products || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  function calcTotal(f) {
    const qty = Math.max(1, Number(f.quantity || 1));
    const base =
      qty * Number(f.bom_unit_cost || 0) +
      Number(f.extra_services_cost || 0) +
      Number(f.shipping_cost || 0);
    const withMargin = base * (1 + Number(f.margin_pct || 0) / 100);
    const withTax = withMargin * (1 + Number(f.tax_pct || 0) / 100);
    return Number(withTax.toFixed(2));
  }

  function openNew() {
    setEditingId(null);
    const num = `PROP-${new Date().getFullYear()}-${String(proposals.length + 1).padStart(3, '0')}`;
    const firstProd = products[0];
    setForm({
      ...EMPTY_PROPOSAL,
      proposal_number: num,
      product_id: firstProd ? String(firstProd.id) : '',
      bom_unit_cost: firstProd ? firstProd.total_bom_cost : 0,
    });
    setModalOpen(true);
  }

  function openEdit(p) {
    setEditingId(p.id);
    setForm({
      proposal_number: p.proposal_number,
      client_name: p.client_name,
      client_contact: p.client_contact || '',
      client_property: p.client_property || '',
      product_id: p.product_id ? String(p.product_id) : '',
      quantity: p.quantity,
      bom_unit_cost: p.bom_unit_cost,
      extra_services_cost: p.extra_services_cost,
      shipping_cost: p.shipping_cost,
      tax_pct: p.tax_pct,
      margin_pct: p.margin_pct,
      valid_until: p.valid_until || '',
      status: p.status,
      notes: p.notes || '',
    });
    setModalOpen(true);
  }

  function onSelectProduct(prodId) {
    const prod = products.find((p) => String(p.id) === String(prodId));
    setForm({
      ...form,
      product_id: prodId,
      bom_unit_cost: prod ? prod.total_bom_cost : form.bom_unit_cost,
    });
  }

  async function handleSave(e) {
    e.preventDefault();
    setFeedback(null);
    try {
      if (editingId) {
        await apiFetch(`/api/proposals/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
      } else {
        await apiFetch('/api/proposals', {
          method: 'POST',
          body: JSON.stringify(form),
        });
      }
      setModalOpen(false);
      setFeedback({ type: 'success', text: 'Orçamento salvo com sucesso!' });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleConvert(p) {
    if (!(await showConfirm(`Converter "${p.proposal_number}" em Projeto + Contrato?`, { danger: false }))) return;
    setFeedback(null);
    try {
      await apiFetch(`/api/proposals/${p.id}/convert`, { method: 'POST' });
      setFeedback({
        type: 'success',
        text: `Proposta ${p.proposal_number} convertida automaticamente em Projeto e Contrato!`,
      });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleDelete(id) {
    if (!(await showConfirm('Excluir este orçamento?'))) return;
    await apiFetch(`/api/proposals/${id}`, { method: 'DELETE' });
    await loadAll();
  }

  if (printProp) {
    const p = printProp;
    return (
      <div className="space-y-4">
        <div className="no-print flex justify-between gap-2">
          <button
            onClick={() => setPrintProp(null)}
            className="text-xs font-semibold px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700"
          >
            ← Voltar para Orçamentos
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-xl bg-forest text-white"
          >
            <Printer className="w-4 h-4" />
            Imprimir / Salvar PDF
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm p-8 max-w-4xl mx-auto text-xs text-slate-700 space-y-6">
          <div className="flex flex-wrap justify-between items-center gap-4 border-b border-slate-200 pb-5">
            <div>
              <img src="/logo-horizontal.png" alt="DATA Jr." className="h-10 object-contain mb-2" />
              <p className="font-bold text-forest">DATA Jr. — Desenvolvimento de Automação e Tecnologia Agrícola</p>
              <p className="text-[11px] text-slate-500">IFC – Campus Araquari • ej.datajunior@gmail.com</p>
            </div>
            <div className="text-right">
              <span className="px-3 py-1 rounded-full bg-sprout-light text-forest font-bold uppercase text-[11px]">
                Proposta {p.proposal_number}
              </span>
              <p className="text-[11px] text-slate-500 mt-1">Válida até: {formatDateBR(p.valid_until)}</p>
            </div>
          </div>

          <div className="bg-[#F6F9F6] p-4 rounded-xl grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-400">Cliente / Produtor</p>
              <p className="font-bold text-slate-800 text-sm">{p.client_name}</p>
              {p.client_property && <p>Propriedade: {p.client_property}</p>}
              {p.client_contact && <p>Contato: {p.client_contact}</p>}
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-400">Solução Proposta</p>
              <p className="font-semibold text-forest">{p.product_name || 'Solução Personalizada'} ({p.quantity}x)</p>
              <p>Status: {p.status}</p>
            </div>
          </div>

          <table className="w-full text-left border border-slate-200 rounded-xl overflow-hidden">
            <thead className="bg-[#F6F9F6]">
              <tr>
                <th className="px-4 py-2.5">Item / Composição</th>
                <th className="px-4 py-2.5 text-right">Valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="px-4 py-2.5">Hardware / Componentes ({p.quantity} un.)</td>
                <td className="px-4 py-2.5 text-right">{formatBRL(p.quantity * p.bom_unit_cost)}</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5">Instalação / Desenvolvimento / Serviços</td>
                <td className="px-4 py-2.5 text-right">{formatBRL(p.extra_services_cost)}</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5">Frete & Logística</td>
                <td className="px-4 py-2.5 text-right">{formatBRL(p.shipping_cost)}</td>
              </tr>
              <tr className="bg-forest text-white font-bold text-sm">
                <td className="px-4 py-3">INVESTIMENTO TOTAL (inclui margem de reinvestimento EJ e tributos)</td>
                <td className="px-4 py-3 text-right">{formatBRL(p.total_value)}</td>
              </tr>
            </tbody>
          </table>

          {p.notes && (
            <div className="p-4 rounded-xl border border-slate-200">
              <p className="font-bold text-slate-700 mb-1">Observações & Condições:</p>
              <p>{p.notes}</p>
            </div>
          )}

          <p className="text-[11px] text-slate-400 text-center pt-4 border-t border-slate-100">
            Empresa Júnior sem fins lucrativos vinculada ao IFC Campus Araquari (Resolução IFC nº 63/2021).
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-800">Orçamentos & Propostas Comerciais</h3>
          <p className="text-xs text-slate-500">
            Calcule automaticamente o orçamento com base no custo das peças da receita e converta em Projeto + Contrato com 1 clique.
          </p>
        </div>
        <button
          onClick={openNew}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2.5 rounded-xl bg-forest text-white hover:bg-forest-dark transition"
        >
          <Plus className="w-4 h-4" />
          Novo Orçamento
        </button>
      </div>

      {feedback && (
        <div
          className={`alert-card text-xs flex items-center gap-2 ${
            feedback.type === 'success' ? 'alert-success' : 'alert-error'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {loading ? (
        <div className="p-6 text-sm text-slate-500">Carregando propostas...</div>
      ) : proposals.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-emerald-200 p-8 text-center">
          <Calculator className="w-10 h-10 text-forest/40 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">Nenhum orçamento criado ainda</p>
          <p className="text-xs text-slate-500 mt-1">
            Crie uma proposta selecionando um produto (como a Micro Estação de Monitoramento) para calcular o preço ideal.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {proposals.map((p) => (
            <div key={p.id} className="bg-white rounded-2xl p-5 border border-emerald-100 shadow-sm space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-sprout-light text-forest">
                      {p.proposal_number}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">{p.status}</span>
                  </div>
                  <h4 className="font-bold text-slate-800 text-sm mt-2">{p.client_name}</h4>
                  <p className="text-xs text-slate-500">
                    {p.product_name || 'Personalizado'} ({p.quantity}x)
                    {p.client_property ? ` • ${p.client_property}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setPrintProp(p)}
                    className="p-1.5 text-slate-500 hover:text-forest"
                    title="Imprimir PDF"
                  >
                    <Printer className="w-4 h-4" />
                  </button>
                  <button onClick={() => openEdit(p)} className="p-1.5 text-slate-400 hover:text-forest">
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button onClick={() => handleDelete(p.id)} className="p-1.5 text-slate-400 hover:text-red-600">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs">
                <div>
                  <span className="text-slate-400">Valor Final:</span>
                  <p className="text-base font-bold text-forest">{formatBRL(p.total_value)}</p>
                </div>
                {p.status !== 'Convertida' && (
                  <button
                    onClick={() => handleConvert(p)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sprout text-forest-dark font-semibold hover:bg-sprout/85"
                  >
                    <ArrowRightCircle className="w-4 h-4" />
                    Converter em Projeto + Contrato
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-slate-800 flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-forest" />
                {editingId ? 'Editar Orçamento' : 'Novo Orçamento Comercial'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Nº Proposta</label>
                  <input
                    type="text"
                    required
                    value={form.proposal_number}
                    onChange={(e) => setForm({ ...form, proposal_number: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option>Rascunho</option>
                    <option>Enviada</option>
                    <option>Aprovada</option>
                    <option>Convertida</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Cliente / Produtor</label>
                  <input
                    type="text"
                    required
                    value={form.client_name}
                    onChange={(e) => setForm({ ...form, client_name: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Propriedade / Cidade</label>
                  <input
                    type="text"
                    value={form.client_property}
                    onChange={(e) => setForm({ ...form, client_property: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Produto Base (Receita)</label>
                  <select
                    value={form.product_id}
                    onChange={(e) => onSelectProduct(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option value="">Personalizado</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (BOM: {formatBRL(p.total_bom_cost)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Quantidade</label>
                  <input
                    type="number"
                    min="1"
                    value={form.quantity}
                    onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Custo Peças/un (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.bom_unit_cost}
                    onChange={(e) => setForm({ ...form, bom_unit_cost: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Serviços / Setup (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.extra_services_cost}
                    onChange={(e) => setForm({ ...form, extra_services_cost: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Frete (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.shipping_cost}
                    onChange={(e) => setForm({ ...form, shipping_cost: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Margem Reinv. (%)</label>
                  <input
                    type="number"
                    step="1"
                    value={form.margin_pct}
                    onChange={(e) => setForm({ ...form, margin_pct: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Impostos (%)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={form.tax_pct}
                    onChange={(e) => setForm({ ...form, tax_pct: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Validade</label>
                  <input
                    type="date"
                    value={form.valid_until}
                    onChange={(e) => setForm({ ...form, valid_until: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-forest text-white flex items-center justify-between">
                <span className="font-semibold">Total Calculado do Orçamento:</span>
                <span className="text-base font-bold">{formatBRL(calcTotal(form))}</span>
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">Observações</label>
                <textarea
                  rows="2"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-forest text-white font-semibold hover:bg-forest-dark"
                >
                  Salvar Orçamento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
