import React, { useEffect, useState } from 'react';
import { Plus, Briefcase, Edit3, Trash2, X } from 'lucide-react';
import { apiFetch, formatBRL, formatDateBR } from '../api';
import { showConfirm } from './UiDialogHost';

const EMPTY_PROJECT = {
  name: '',
  client_name: '',
  category: 'Automação Agrícola',
  status: 'Em prospecção',
  contract_value: '',
  responsible_member: '',
  ifc_advisor: 'A definir (Servidor habilitado IFC)',
  start_date: '',
  end_date: '',
  description: '',
};

export default function ProjectsView() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_PROJECT);

  async function loadProjects() {
    setLoading(true);
    try {
      const res = await apiFetch('/api/projects');
      setProjects(res.projects);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProjects();
  }, []);

  function openNew() {
    setEditingId(null);
    setForm(EMPTY_PROJECT);
    setModalOpen(true);
  }

  function openEdit(p) {
    setEditingId(p.id);
    setForm({
      name: p.name,
      client_name: p.client_name,
      category: p.category,
      status: p.status,
      contract_value: String(p.contract_value),
      responsible_member: p.responsible_member || '',
      ifc_advisor: p.ifc_advisor || '',
      start_date: p.start_date || '',
      end_date: p.end_date || '',
      description: p.description || '',
    });
    setModalOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    const payload = { ...form, contract_value: Number(form.contract_value || 0) };
    if (editingId) {
      await apiFetch(`/api/projects/${editingId}`, { method: 'PUT', body: JSON.stringify(payload) });
    } else {
      await apiFetch('/api/projects', { method: 'POST', body: JSON.stringify(payload) });
    }
    setModalOpen(false);
    await loadProjects();
  }

  async function handleDelete(id) {
    if (!(await showConfirm('Excluir este projeto?'))) return;
    await apiFetch(`/api/projects/${id}`, { method: 'DELETE' });
    await loadProjects();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-800">Projetos & Clientes (Setor Agro e Tecnologia)</h3>
          <p className="text-xs text-slate-500">
            Todos os projetos contam com finalidade formativa e previsão de supervisão técnica por servidor habilitado do IFC.
          </p>
        </div>
        <button
          onClick={openNew}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-xl bg-forest text-white hover:bg-forest-dark transition"
        >
          <Plus className="w-4 h-4" />
          Novo Projeto
        </button>
      </div>

      {loading ? (
        <div className="text-sm text-slate-500 p-6">Carregando projetos...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {projects.map((p) => (
            <div key={p.id} className="bg-white rounded-2xl p-5 border border-emerald-100 shadow-sm space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-sprout-light text-forest">
                    {p.category}
                  </span>
                  <h4 className="font-bold text-slate-800 mt-2">{p.name}</h4>
                  <p className="text-xs text-slate-500">Cliente: {p.client_name}</p>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => openEdit(p)} className="p-1.5 text-slate-400 hover:text-forest">
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button onClick={() => handleDelete(p.id)} className="p-1.5 text-slate-400 hover:text-red-600">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {p.description && <p className="text-xs text-slate-600">{p.description}</p>}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 text-xs">
                <div>
                  <span className="text-slate-400">Contratado</span>
                  <p className="font-bold text-forest">{formatBRL(p.contract_value)}</p>
                </div>
                <div>
                  <span className="text-slate-400">Recebido</span>
                  <p className="font-semibold text-emerald-700">{formatBRL(p.received_value)}</p>
                </div>
                <div>
                  <span className="text-slate-400">A Receber</span>
                  <p className="font-semibold text-amber-700">{formatBRL(p.pending_value)}</p>
                </div>
                <div>
                  <span className="text-slate-400">Resultado / Margem</span>
                  <p className="font-bold text-slate-800">
                    {formatBRL(p.net_result)}{' '}
                    {p.margin_pct ? <span className="text-emerald-700">({p.margin_pct})</span> : ''}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs">
                <div>
                  <span className="text-slate-400">Status</span>
                  <p className="font-semibold text-slate-700">{p.status}</p>
                </div>
                <div>
                  <span className="text-slate-400">Custo Total</span>
                  <p className="text-slate-700 font-medium">{formatBRL(p.total_cost)}</p>
                </div>
                <div>
                  <span className="text-slate-400">Responsável</span>
                  <p className="text-slate-700">{p.responsible_member || '—'}</p>
                </div>
                <div>
                  <span className="text-slate-400">Orientador Técnico IFC</span>
                  <p className="text-slate-700">{p.ifc_advisor || '—'}</p>
                </div>
              </div>
              {(p.start_date || p.end_date) && (
                <p className="text-[11px] text-slate-400">
                  Período: {formatDateBR(p.start_date)} até {formatDateBR(p.end_date)}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-slate-800 flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-forest" />
                {editingId ? 'Editar Projeto' : 'Novo Projeto'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-600 mb-1">Nome do Projeto</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Cliente</label>
                  <input
                    type="text"
                    required
                    value={form.client_name}
                    onChange={(e) => setForm({ ...form, client_name: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Valor (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.contract_value}
                    onChange={(e) => setForm({ ...form, contract_value: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Categoria</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option>Automação Agrícola</option>
                    <option>Sistemas de Informação</option>
                    <option>IoT & Sensores no Campo</option>
                    <option>Consultoria & Dados</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option>Em prospecção</option>
                    <option>Em andamento</option>
                    <option>Concluído</option>
                    <option>Cancelado</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Membro Responsável</label>
                  <input
                    type="text"
                    value={form.responsible_member}
                    onChange={(e) => setForm({ ...form, responsible_member: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Servidor Orientador IFC</label>
                  <input
                    type="text"
                    value={form.ifc_advisor}
                    onChange={(e) => setForm({ ...form, ifc_advisor: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Início</label>
                  <input
                    type="date"
                    value={form.start_date}
                    onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Entrega Prevista</label>
                  <input
                    type="date"
                    value={form.end_date}
                    onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">Escopo / Descrição</label>
                <textarea
                  rows="2"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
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
                  Salvar Projeto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
