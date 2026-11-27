import React, { useEffect, useState } from 'react';
import { Plus, UserCog, Edit3, Trash2, X, ShieldCheck } from 'lucide-react';
import { apiFetch, formatBRL } from '../api';
import { showConfirm } from './UiDialogHost';

const EMPTY_PROVIDER = {
  name: '',
  document: '',
  service_type: 'Desenvolvimento / Consultoria',
  email: '',
  phone: '',
  status: 'Ativo',
  notes: '',
};

export default function ProvidersView() {
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_PROVIDER);

  async function loadProviders() {
    setLoading(true);
    try {
      const res = await apiFetch('/api/providers');
      setProviders(res.providers || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProviders();
  }, []);

  function openNew() {
    setEditingId(null);
    setForm(EMPTY_PROVIDER);
    setModalOpen(true);
  }

  function openEdit(p) {
    setEditingId(p.id);
    setForm({
      name: p.name,
      document: p.document || '',
      service_type: p.service_type || 'Serviço Técnico',
      email: p.email || '',
      phone: p.phone || '',
      status: p.status || 'Ativo',
      notes: p.notes || '',
    });
    setModalOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    if (editingId) {
      await apiFetch(`/api/providers/${editingId}`, {
        method: 'PUT',
        body: JSON.stringify(form),
      });
    } else {
      await apiFetch('/api/providers', {
        method: 'POST',
        body: JSON.stringify(form),
      });
    }
    setModalOpen(false);
    await loadProviders();
  }

  async function handleDelete(id) {
    if (!(await showConfirm('Remover este prestador externo?'))) return;
    await apiFetch(`/api/providers/${id}`, { method: 'DELETE' });
    await loadProviders();
  }

  return (
    <div className="space-y-5">
      <div className="alert-card alert-warning flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-forest shrink-0 mt-0.5" />
        <p className="text-xs text-slate-700 leading-relaxed">
          <strong className="text-forest">Contratação Permitida (Resolução IFC nº 63/2021):</strong> Diferente dos membros da EJ (que não podem receber remuneração), a DATA Jr. pode contratar e remunerar <strong>prestadores externos</strong> mediante documentação fiscal.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-800">Prestadores Externos & Fornecedores</h3>
          <p className="text-xs text-slate-500">
            Cadastro de profissionais e empresas parceiras com soma automática de pagamentos efetuados.
          </p>
        </div>
        <button
          onClick={openNew}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2.5 rounded-xl bg-forest text-white hover:bg-forest-dark transition"
        >
          <Plus className="w-4 h-4" />
          Novo Prestador
        </button>
      </div>

      {loading ? (
        <div className="text-sm text-slate-500 p-6">Carregando prestadores...</div>
      ) : providers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-emerald-200 p-8 text-center">
          <UserCog className="w-10 h-10 text-forest/40 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">Nenhum prestador externo cadastrado</p>
          <p className="text-xs text-slate-500 mt-1">
            Cadastre contadores, designers, consultores ou fornecedores de infraestrutura contratados pela EJ.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {providers.map((p) => (
            <div
              key={p.id}
              className="bg-white rounded-2xl p-5 border border-emerald-100 shadow-sm flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-sprout-light text-forest">
                      {p.service_type}
                    </span>
                    <h4 className="font-bold text-slate-800 text-sm mt-2">{p.name}</h4>
                    {p.document && <p className="text-[11px] text-slate-500 font-mono">{p.document}</p>}
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => openEdit(p)} className="p-1.5 text-slate-400 hover:text-forest">
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button onClick={() => handleDelete(p.id)} className="p-1.5 text-slate-400 hover:text-red-600">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {(p.email || p.phone) && (
                  <div className="mt-2 text-xs text-slate-600 space-y-0.5">
                    {p.email && <p>{p.email}</p>}
                    {p.phone && <p>{p.phone}</p>}
                  </div>
                )}
                {p.notes && (
                  <p className="mt-2 text-xs text-slate-500 bg-slate-50 p-2.5 rounded-xl">{p.notes}</p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500">Total pago (NF/lançamentos):</span>
                <span className="font-bold text-forest">{formatBRL(p.total_paid)}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-slate-800">
                {editingId ? 'Editar Prestador Externo' : 'Novo Prestador Externo'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-600 mb-1">Nome / Razão Social</label>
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
                  <label className="block font-medium text-slate-600 mb-1">CPF / CNPJ</label>
                  <input
                    type="text"
                    value={form.document}
                    onChange={(e) => setForm({ ...form, document: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Tipo de Serviço</label>
                  <input
                    type="text"
                    value={form.service_type}
                    onChange={(e) => setForm({ ...form, service_type: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">E-mail</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Telefone / WhatsApp</label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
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
                  Salvar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
