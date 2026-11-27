import React, { useEffect, useState } from 'react';
import { showConfirm } from './UiDialogHost';
import {
  Plus,
  Download,
  Trash2,
  Edit3,
  AlertTriangle,
  Search,
  X,
  Check,
  Paperclip,
} from 'lucide-react';
import { apiFetch, formatBRL, formatDateBR, getToken } from '../api';

const CATEGORIES_IN = ['Projetos', 'Consultoria Agro', 'Automação & IoT', 'Patrocínio / Editais', 'Outros'];
const CATEGORIES_OUT = [
  'Prestador Externo',
  'Infraestrutura & Nuvem',
  'Equipamentos & Sensores',
  'Contabilidade & Taxas',
  'Capacitação de Membros',
  'Marketing & Pitch',
  'Outros',
];

const EMPTY_FORM = {
  tx_date: '2027-02-01',
  due_date: '',
  installments: 1,
  description: '',
  type: 'entrada',
  category: 'Projetos',
  amount: '',
  status: 'pago',
  payment_method: 'PIX / Conta EJ',
  project_id: '',
  external_provider: '',
  invoice_number: '',
  attachment_name: '',
  attachment_data: '',
  notes: '',
};

export default function TransactionsView({ year }) {
  const [transactions, setTransactions] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ month: '', type: '', status: '', search: '' });
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');

  async function loadData() {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ year });
      if (filters.month) qs.set('month', filters.month);
      if (filters.type) qs.set('type', filters.type);
      if (filters.status) qs.set('status', filters.status);
      if (filters.search) qs.set('search', filters.search);

      const [txRes, projRes] = await Promise.all([
        apiFetch(`/api/transactions?${qs.toString()}`),
        apiFetch('/api/projects'),
      ]);
      setTransactions(txRes.transactions);
      setProjects(projRes.projects);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [year, filters.month, filters.type, filters.status]);

  function openNewModal() {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, tx_date: `${year}-02-01` });
    setFormError('');
    setModalOpen(true);
  }

  function openEditModal(tx) {
    setEditingId(tx.id);
    setForm({
      tx_date: tx.tx_date,
      due_date: tx.due_date || '',
      installments: 1,
      description: tx.description,
      type: tx.type,
      category: tx.category,
      amount: String(tx.amount),
      status: tx.status,
      payment_method: tx.payment_method || 'PIX / Conta EJ',
      project_id: tx.project_id ? String(tx.project_id) : '',
      external_provider: tx.external_provider || '',
      invoice_number: tx.invoice_number || '',
      attachment_name: tx.attachment_name || '',
      attachment_data: tx.attachment_data || '',
      notes: tx.notes || '',
    });
    setFormError('');
    setModalOpen(true);
  }

  async function handleQuickPay(id) {
    await apiFetch(`/api/transactions/${id}/pay`, { method: 'PATCH' });
    await loadData();
  }

  async function handleSave(e) {
    e.preventDefault();
    setFormError('');
    try {
      const payload = {
        ...form,
        amount: Number(form.amount),
        project_id: form.project_id ? Number(form.project_id) : null,
      };
      if (editingId) {
        await apiFetch(`/api/transactions/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/transactions', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err.message);
    }
  }

  async function handleDelete(id) {
    if (!(await showConfirm('Deseja realmente excluir este lançamento?'))) return;
    await apiFetch(`/api/transactions/${id}`, { method: 'DELETE' });
    await loadData();
  }

  async function handleExportCsv() {
    const res = await fetch(`/api/transactions/export?year=${year}`, {
      headers: { Authorization: `Bearer ${getToken()}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `datajr-lancamentos-${year}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const totalIn = transactions
    .filter((t) => t.type === 'entrada' && t.status === 'pago')
    .reduce((acc, t) => acc + t.amount, 0);
  const totalOut = transactions
    .filter((t) => t.type === 'saida' && t.status === 'pago')
    .reduce((acc, t) => acc + t.amount, 0);

  return (
    <div className="space-y-5">
      {/* Aviso de conformidade legal */}
      <div className="alert-card alert-warning flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-forest shrink-0 mt-0.5" />
        <div className="text-xs text-slate-700 leading-relaxed">
          <strong className="text-forest">Regra Financeira (Resolução IFC nº 63/2021):</strong> A DATA Jr. recebe diretamente dos clientes, emite nota fiscal e mantém os recursos em conta própria para <strong>reinvestimento integral na EJ</strong>. É proibida a distribuição de bolsa ou pró-labore a membros; é permitida a contratação remunerada de <strong>prestadores externos</strong>.
        </div>
      </div>

      {/* Barra de ações e filtros */}
      <div className="bg-white rounded-2xl p-4 border border-emerald-100 shadow-sm flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2 items-center">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Buscar descrição..."
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              onKeyDown={(e) => e.key === 'Enter' && loadData()}
              className="pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sprout"
            />
          </div>
          <select
            value={filters.month}
            onChange={(e) => setFilters({ ...filters, month: e.target.value })}
            className="text-xs rounded-xl border border-slate-200 px-3 py-2"
          >
            <option value="">Todos os meses</option>
            {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map((m) => (
              <option key={m} value={m}>
                Mês {m}
              </option>
            ))}
          </select>
          <select
            value={filters.type}
            onChange={(e) => setFilters({ ...filters, type: e.target.value })}
            className="text-xs rounded-xl border border-slate-200 px-3 py-2"
          >
            <option value="">Entradas e Saídas</option>
            <option value="entrada">Entradas</option>
            <option value="saida">Saídas</option>
          </select>
          <select
            value={filters.status}
            onChange={(e) => setFilters({ ...filters, status: e.target.value })}
            className="text-xs rounded-xl border border-slate-200 px-3 py-2"
          >
            <option value="">Todos os status</option>
            <option value="pago">Pago</option>
            <option value="pendente">Pendente</option>
            <option value="cancelado">Cancelado</option>
          </select>
        </div>

        <div className="flex gap-2">
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-xl border border-forest text-forest hover:bg-sprout-light/50 transition"
          >
            <Download className="w-4 h-4" />
            Exportar CSV
          </button>
          <button
            onClick={openNewModal}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-xl bg-forest text-white hover:bg-forest-dark transition"
          >
            <Plus className="w-4 h-4" />
            Novo Lançamento
          </button>
        </div>
      </div>

      {/* Totais rápidos do filtro */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-xl p-3.5 border border-emerald-100 text-xs">
          <span className="text-slate-500">Entradas pagas (filtro):</span>
          <p className="text-base font-bold text-emerald-700 mt-0.5">{formatBRL(totalIn)}</p>
        </div>
        <div className="bg-white rounded-xl p-3.5 border border-emerald-100 text-xs">
          <span className="text-slate-500">Saídas pagas (filtro):</span>
          <p className="text-base font-bold text-amber-700 mt-0.5">{formatBRL(totalOut)}</p>
        </div>
        <div className="bg-white rounded-xl p-3.5 border border-emerald-100 text-xs">
          <span className="text-slate-500">Saldo líquido (filtro):</span>
          <p className="text-base font-bold text-forest mt-0.5">{formatBRL(totalIn - totalOut)}</p>
        </div>
      </div>

      {/* Tabela */}
      <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F6F9F6] text-slate-600 uppercase text-[11px]">
              <tr>
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3">Descrição</th>
                <th className="px-4 py-3">Categoria</th>
                <th className="px-4 py-3">NF / Meio</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Valor</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="7" className="px-4 py-8 text-center text-slate-400">
                    Carregando lançamentos...
                  </td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-4 py-8 text-center text-slate-400">
                    Nenhum lançamento encontrado para os filtros atuais.
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                      {formatDateBR(tx.tx_date)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{tx.description}</p>
                      {tx.external_provider && (
                        <p className="text-[11px] text-slate-500">
                          Prestador externo: {tx.external_provider}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-medium">
                        {tx.category}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {tx.invoice_number ? `${tx.invoice_number} • ` : ''}
                      {tx.payment_method}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2.5 py-1 rounded-full font-semibold ${
                          tx.status === 'pago'
                            ? 'bg-emerald-100 text-emerald-800'
                            : tx.status === 'pendente'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {tx.status}
                      </span>
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-bold whitespace-nowrap ${
                        tx.type === 'entrada' ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {tx.type === 'entrada' ? '+ ' : '- '}
                      {formatBRL(tx.amount)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                      {tx.status === 'pendente' && (
                        <button
                          onClick={() => handleQuickPay(tx.id)}
                          className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg bg-forest text-white text-[10px] font-semibold hover:bg-forest-dark"
                          title="Marcar como Pago"
                        >
                          <Check className="w-3 h-3" />
                          Pagar
                        </button>
                      )}
                      {tx.attachment_data && (
                        <a
                          href={tx.attachment_data}
                          download={tx.attachment_name || 'comprovante'}
                          className="inline-flex p-1.5 text-forest hover:text-sprout-dark"
                          title={`Baixar anexo: ${tx.attachment_name}`}
                        >
                          <Paperclip className="w-4 h-4" />
                        </a>
                      )}
                      <button
                        onClick={() => openEditModal(tx)}
                        className="p-1.5 text-slate-500 hover:text-forest"
                        title="Editar"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(tx.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600"
                        title="Excluir"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-slate-800">
                {editingId ? 'Editar Lançamento' : 'Novo Lançamento Financeiro'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Tipo</label>
                  <select
                    value={form.type}
                    onChange={(e) => {
                      const nextType = e.target.value;
                      setForm({
                        ...form,
                        type: nextType,
                        category: nextType === 'entrada' ? CATEGORIES_IN[0] : CATEGORIES_OUT[0],
                      });
                    }}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option value="entrada">Entrada (Receita)</option>
                    <option value="saida">Saída (Despesa)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Data</label>
                  <input
                    type="date"
                    required
                    value={form.tx_date}
                    onChange={(e) => setForm({ ...form, tx_date: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">Descrição</label>
                <input
                  type="text"
                  required
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Ex.: Contrato de monitoramento de estufa / Hospedagem nuvem"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Categoria</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    {(form.type === 'entrada' ? CATEGORIES_IN : CATEGORIES_OUT).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Valor (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option value="pago">Pago</option>
                    <option value="pendente">Pendente</option>
                    <option value="cancelado">Cancelado</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Nota Fiscal / Recibo</label>
                  <input
                    type="text"
                    value={form.invoice_number}
                    onChange={(e) => setForm({ ...form, invoice_number: e.target.value })}
                    placeholder="Opcional"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Projeto vinculado</label>
                  <select
                    value={form.project_id}
                    onChange={(e) => setForm({ ...form, project_id: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option value="">Nenhum</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">
                    Prestador Externo (se aplicável)
                  </label>
                  <input
                    type="text"
                    value={form.external_provider}
                    onChange={(e) => setForm({ ...form, external_provider: e.target.value })}
                    placeholder="Nome / CNPJ"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Vencimento</label>
                  <input
                    type="date"
                    value={form.due_date}
                    onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                {!editingId && (
                  <div>
                    <label className="block font-medium text-slate-600 mb-1">Parcelas</label>
                    <select
                      value={form.installments}
                      onChange={(e) => setForm({ ...form, installments: Number(e.target.value) })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2"
                    >
                      {[1, 2, 3, 4, 5, 6, 10, 12].map((n) => (
                        <option key={n} value={n}>
                          {n === 1 ? 'À vista (1x)' : `${n}x mensais`}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Comprovante / NF (PDF/Img)</label>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (file.size > 4 * 1024 * 1024) {
                        setFormError('O anexo deve ter no máximo 4MB.');
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = () => {
                        setForm((prev) => ({
                          ...prev,
                          attachment_name: file.name,
                          attachment_data: String(reader.result || ''),
                        }));
                      };
                      reader.readAsDataURL(file);
                    }}
                    className="w-full text-[11px]"
                  />
                  {form.attachment_name && (
                    <span className="text-[10px] text-forest">Anexado: {form.attachment_name}</span>
                  )}
                </div>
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

              {formError && (
                <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded-xl">
                  {formError}
                </div>
              )}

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
                  Salvar Lançamento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
