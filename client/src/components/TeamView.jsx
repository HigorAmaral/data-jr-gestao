import React, { useEffect, useState } from 'react';
import { showConfirm } from './UiDialogHost';
import {
  Plus,
  UserCheck,
  Clock,
  Building2,
  Edit3,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch, formatDateBR } from '../api';

const EMPTY_MEMBER = {
  name: '',
  role_title: '',
  department: 'Tecnologia & Software',
  course: 'IFC Campus Araquari',
  email: '',
  status: 'Ativo',
  internship_hours: 0,
  internship_target: 160,
  is_founder: false,
  notes: '',
};

export default function TeamView() {
  const [members, setMembers] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [hoursLogs, setHoursLogs] = useState([]);
  const [totalTeamHours, setTotalTeamHours] = useState(0);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_MEMBER);

  const [hourForm, setHourForm] = useState({
    member_id: '',
    work_date: new Date().toISOString().slice(0, 10),
    hours: '2',
    activity: '',
    project_name: 'Micro Estação de Monitoramento',
  });

  async function loadData() {
    setLoading(true);
    try {
      const [mRes, hRes] = await Promise.all([apiFetch('/api/members'), apiFetch('/api/hours')]);
      const mems = mRes.members || [];
      setMembers(mems);
      setContacts(mRes.institutionalContacts || []);
      setHoursLogs(hRes.logs || []);
      setTotalTeamHours(hRes.totalHours || 0);
      if (mems.length > 0 && !hourForm.member_id) {
        setHourForm((prev) => ({ ...prev, member_id: String(mems[0].id) }));
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function openNew() {
    setEditingId(null);
    setForm(EMPTY_MEMBER);
    setModalOpen(true);
  }

  function openEdit(m) {
    setEditingId(m.id);
    setForm({
      name: m.name,
      role_title: m.role_title,
      department: m.department,
      course: m.course || '',
      email: m.email || '',
      status: m.status,
      internship_hours: m.internship_hours,
      internship_target: m.internship_target,
      is_founder: m.is_founder,
      notes: m.notes || '',
    });
    setModalOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    if (editingId) {
      await apiFetch(`/api/members/${editingId}`, { method: 'PUT', body: JSON.stringify(form) });
    } else {
      await apiFetch('/api/members', { method: 'POST', body: JSON.stringify(form) });
    }
    setModalOpen(false);
    await loadData();
  }

  async function handleDelete(id) {
    if (!(await showConfirm('Remover este membro da equipe?'))) return;
    await apiFetch(`/api/members/${id}`, { method: 'DELETE' });
    await loadData();
  }

  async function handleAddHour(e) {
    e.preventDefault();
    if (!hourForm.member_id || !hourForm.activity) return;
    await apiFetch('/api/hours', {
      method: 'POST',
      body: JSON.stringify(hourForm),
    });
    setHourForm((prev) => ({ ...prev, activity: '', hours: '2' }));
    await loadData();
  }

  async function handleDeleteHour(id) {
    await apiFetch(`/api/hours/${id}`, { method: 'DELETE' });
    await loadData();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-800">Equipe DATA Jr. & Registro de Horas</h3>
          <p className="text-xs text-slate-500">
            Atuação voluntária e formativa sem remuneração (Resolução IFC nº 63/2021) com registro de horas dedicadas por projeto e diretoria.
          </p>
        </div>
        <button
          onClick={openNew}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-xl bg-forest text-white hover:bg-forest-dark transition"
        >
          <Plus className="w-4 h-4" />
          Adicionar Membro
        </button>
      </div>

      {/* Cards de Membros */}
      {loading ? (
        <div className="text-sm text-slate-500 p-6">Carregando equipe...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {members.map((m) => {
            const pct = m.internship_target
              ? Math.min(100, Math.round((m.internship_hours / m.internship_target) * 100))
              : 0;
            return (
              <div
                key={m.id}
                className="bg-white rounded-2xl p-5 border border-emerald-100 shadow-sm flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-slate-800 text-sm">{m.name}</h4>
                        {m.is_founder && (
                          <span className="text-[10px] font-bold bg-sprout-light text-forest px-2 py-0.5 rounded-full">
                            Fundador
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-semibold text-forest mt-0.5">{m.role_title}</p>
                      <p className="text-[11px] text-slate-500">{m.department}</p>
                    </div>
                    <div className="flex gap-1">
                      <button onClick={() => openEdit(m)} className="p-1 text-slate-400 hover:text-forest">
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDelete(m.id)} className="p-1 text-slate-400 hover:text-red-600">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {m.notes && (
                    <p className="text-xs text-slate-600 mt-3 bg-slate-50 p-2.5 rounded-xl">{m.notes}</p>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100">
                  <div className="flex items-center justify-between text-[11px] text-slate-600 mb-1">
                    <span className="flex items-center gap-1 font-medium">
                      <Clock className="w-3.5 h-3.5 text-forest" />
                      Horas Dedicadas à EJ
                    </span>
                    <span className="font-semibold">
                      {m.internship_hours}h / {m.internship_target}h
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                    <div className="bg-sprout h-2 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Registro de Horas Trabalhadas */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm p-5">
          <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2 mb-1">
            <Clock className="w-4 h-4 text-forest" />
            Lançar Horas na DATA Jr.
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Total acumulado da equipe: <strong className="text-forest">{totalTeamHours}h</strong>
          </p>

          <form onSubmit={handleAddHour} className="space-y-3 text-xs">
            <div>
              <label className="block font-medium text-slate-600 mb-1">Membro</label>
              <select
                required
                value={hourForm.member_id}
                onChange={(e) => setHourForm({ ...hourForm, member_id: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-medium text-slate-600 mb-1">Data</label>
                <input
                  type="date"
                  required
                  value={hourForm.work_date}
                  onChange={(e) => setHourForm({ ...hourForm, work_date: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">Horas</label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  required
                  value={hourForm.hours}
                  onChange={(e) => setHourForm({ ...hourForm, hours: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-1">Projeto / Área</label>
              <input
                type="text"
                value={hourForm.project_name}
                onChange={(e) => setHourForm({ ...hourForm, project_name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 mb-1">Atividade realizada</label>
              <input
                type="text"
                required
                placeholder="Ex.: Montagem da estação / Planilha / Reunião NuVaBo"
                value={hourForm.activity}
                onChange={(e) => setHourForm({ ...hourForm, activity: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <button
              type="submit"
              className="w-full bg-forest hover:bg-forest-dark text-white font-semibold py-2.5 rounded-xl transition"
            >
              Registrar Horas
            </button>
          </form>
        </div>

        <div className="lg:col-span-2 bg-white rounded-2xl border border-emerald-100 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h3 className="font-bold text-slate-800 text-sm">Histórico de Atividades & Horas</h3>
          </div>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6F9F6] text-slate-600 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-2.5">Data</th>
                  <th className="px-4 py-2.5">Membro</th>
                  <th className="px-4 py-2.5">Atividade / Projeto</th>
                  <th className="px-3 py-2.5 text-right">Horas</th>
                  <th className="px-3 py-2.5"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {hoursLogs.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="px-4 py-8 text-center text-slate-400">
                      Nenhuma hora lançada ainda. Use o formulário ao lado para registrar.
                    </td>
                  </tr>
                ) : (
                  hoursLogs.map((h) => (
                    <tr key={h.id}>
                      <td className="px-4 py-2.5 whitespace-nowrap text-slate-500">{formatDateBR(h.work_date)}</td>
                      <td className="px-4 py-2.5 font-semibold text-slate-800">{h.member_name}</td>
                      <td className="px-4 py-2.5">
                        <p className="text-slate-700">{h.activity}</p>
                        {h.project_name && <p className="text-[11px] text-forest">{h.project_name}</p>}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-forest">{h.hours}h</td>
                      <td className="px-3 py-2.5 text-right">
                        <button onClick={() => handleDeleteHour(h.id)} className="text-slate-400 hover:text-red-600">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Apoio Institucional IFC e Mentoria NuVaBo */}
      <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm p-6">
        <h3 className="font-bold text-slate-800 flex items-center gap-2 mb-4">
          <Building2 className="w-5 h-5 text-forest" />
          Apoio Institucional (IFC / NIT-PROEPPI) & Mentoria (NuVaBo)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {contacts.map((c) => (
            <div key={c.name} className="p-3.5 rounded-xl bg-[#F6F9F6] border border-emerald-50 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800">{c.name}</span>
                <span className="text-[10px] font-semibold bg-white text-forest px-2 py-0.5 rounded-full border border-emerald-100">
                  {c.organization}
                </span>
              </div>
              <p className="text-slate-600 mt-1">{c.role}</p>
              <p className="text-forest font-medium mt-1">{c.contact}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Modal Membro */}
      {modalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-slate-800 flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-forest" />
                {editingId ? 'Editar Membro' : 'Novo Membro'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-600 mb-1">Nome completo</label>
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
                  <label className="block font-medium text-slate-600 mb-1">Cargo</label>
                  <input
                    type="text"
                    required
                    value={form.role_title}
                    onChange={(e) => setForm({ ...form, role_title: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Diretoria / Área</label>
                  <input
                    type="text"
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Horas Dedicadas</label>
                  <input
                    type="number"
                    min="0"
                    value={form.internship_hours}
                    onChange={(e) => setForm({ ...form, internship_hours: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Meta de Horas</label>
                  <input
                    type="number"
                    min="1"
                    value={form.internship_target}
                    onChange={(e) => setForm({ ...form, internship_target: Number(e.target.value) })}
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
              <label className="flex items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={form.is_founder}
                  onChange={(e) => setForm({ ...form, is_founder: e.target.checked })}
                />
                Membro fundador da DATA Jr.
              </label>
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
