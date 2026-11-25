import React, { useEffect, useState } from 'react';
import { CheckSquare, Square, Plus, Trash2, FileText, Shield } from 'lucide-react';
import { apiFetch, formatDateBR } from '../api';

export default function GovernanceView() {
  const [tasks, setTasks] = useState([]);
  const [docs, setDocs] = useState([]);
  const [newTask, setNewTask] = useState({ title: '', responsible: '', due_date: '' });
  const [newDoc, setNewDoc] = useState({
    title: '',
    doc_type: 'Ata de Reunião',
    event_date: '2026-11-25',
    organizer: '',
    summary: '',
  });

  async function loadAll() {
    const [tRes, dRes] = await Promise.all([
      apiFetch('/api/governance/tasks'),
      apiFetch('/api/governance/docs'),
    ]);
    setTasks(tRes.tasks);
    setDocs(dRes.docs);
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function toggleTask(id) {
    await apiFetch(`/api/governance/tasks/${id}/toggle`, { method: 'PATCH' });
    await loadAll();
  }

  async function addTask(e) {
    e.preventDefault();
    if (!newTask.title || !newTask.responsible) return;
    await apiFetch('/api/governance/tasks', {
      method: 'POST',
      body: JSON.stringify(newTask),
    });
    setNewTask({ title: '', responsible: '', due_date: '' });
    await loadAll();
  }

  async function deleteTask(id) {
    await apiFetch(`/api/governance/tasks/${id}`, { method: 'DELETE' });
    await loadAll();
  }

  async function addDoc(e) {
    e.preventDefault();
    if (!newDoc.title || !newDoc.event_date) return;
    await apiFetch('/api/governance/docs', {
      method: 'POST',
      body: JSON.stringify(newDoc),
    });
    setNewDoc({ title: '', doc_type: 'Ata de Reunião', event_date: '2026-11-25', organizer: '', summary: '' });
    await loadAll();
  }

  async function deleteDoc(id) {
    await apiFetch(`/api/governance/docs/${id}`, { method: 'DELETE' });
    await loadAll();
  }

  const completed = tasks.filter((t) => t.completed).length;
  const pct = tasks.length ? Math.round((completed / tasks.length) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Resumo jurídico Resolução 63/2021 */}
      <div className="bg-forest text-white rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3 max-w-2xl">
          <Shield className="w-6 h-6 text-sprout shrink-0 mt-0.5" />
          <div>
            <h3 className="font-bold text-sm">Conformidade Institucional — Resolução IFC nº 63/2021</h3>
            <p className="text-xs text-emerald-100 mt-1">
              Associação sem fins lucrativos vinculada ao IFC Campus Araquari • CNPJ vinculado à instituição • Supervisão de servidor habilitado • Estágio curricular não remunerado.
            </p>
          </div>
        </div>
        <div className="bg-white/10 rounded-xl px-4 py-2 text-center">
          <span className="text-xl font-bold text-sprout">{pct}%</span>
          <p className="text-[11px] text-emerald-100">
            {completed}/{tasks.length} etapas
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Checklist Formalização */}
        <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm p-5 space-y-4">
          <h3 className="font-bold text-slate-800 text-sm">
            Checklist de Formalização & Encaminhamentos NIT/PROEPPI
          </h3>

          <form onSubmit={addTask} className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <input
              type="text"
              placeholder="Nova etapa / encaminhamento"
              value={newTask.title}
              onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
              className="sm:col-span-2 rounded-xl border border-slate-200 px-3 py-2"
            />
            <input
              type="text"
              placeholder="Responsável"
              value={newTask.responsible}
              onChange={(e) => setNewTask({ ...newTask, responsible: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2"
            />
            <button
              type="submit"
              className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 bg-forest text-white font-semibold py-2 rounded-xl hover:bg-forest-dark"
            >
              <Plus className="w-4 h-4" />
              Adicionar Encaminhamento
            </button>
          </form>

          <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
            {tasks.map((t) => (
              <div
                key={t.id}
                className={`p-3 rounded-xl border flex items-start justify-between gap-2 text-xs transition ${
                  t.completed ? 'bg-slate-50 border-slate-100 opacity-75' : 'bg-[#F6F9F6] border-emerald-100'
                }`}
              >
                <button
                  onClick={() => toggleTask(t.id)}
                  className="flex items-start gap-2.5 text-left flex-1"
                >
                  {t.completed ? (
                    <CheckSquare className="w-4 h-4 text-sprout-dark shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-4 h-4 text-forest shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className={`font-semibold ${t.completed ? 'line-through text-slate-500' : 'text-slate-800'}`}>
                      {t.title}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Responsável: <strong>{t.responsible}</strong>
                      {t.due_date ? ` • Prazo: ${formatDateBR(t.due_date)}` : ''}
                    </p>
                  </div>
                </button>
                <button onClick={() => deleteTask(t.id)} className="text-slate-400 hover:text-red-600 p-1">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Atas, Mentorias NuVaBo & Documentos */}
        <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm p-5 space-y-4">
          <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
            <FileText className="w-4 h-4 text-forest" />
            Atas, Mentorias NuVaBo & Documentos de Referência
          </h3>

          <form onSubmit={addDoc} className="space-y-2 text-xs bg-[#F6F9F6] p-3.5 rounded-xl border border-emerald-50">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Título da ata ou documento"
                value={newDoc.title}
                onChange={(e) => setNewDoc({ ...newDoc, title: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 bg-white"
              />
              <input
                type="date"
                value={newDoc.event_date}
                onChange={(e) => setNewDoc({ ...newDoc, event_date: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 bg-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newDoc.doc_type}
                onChange={(e) => setNewDoc({ ...newDoc, doc_type: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 bg-white"
              >
                <option>Ata de Reunião</option>
                <option>Mentoria</option>
                <option>Documento Drive</option>
                <option>Branding & Pitch</option>
              </select>
              <input
                type="text"
                placeholder="Organizador / Participantes"
                value={newDoc.organizer}
                onChange={(e) => setNewDoc({ ...newDoc, organizer: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 bg-white"
              />
            </div>
            <textarea
              rows="2"
              placeholder="Resumo dos encaminhamentos..."
              value={newDoc.summary}
              onChange={(e) => setNewDoc({ ...newDoc, summary: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 bg-white"
            />
            <button
              type="submit"
              className="w-full bg-forest text-white font-semibold py-2 rounded-xl hover:bg-forest-dark"
            >
              Registrar Ata / Documento
            </button>
          </form>

          <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
            {docs.map((d) => (
              <div key={d.id} className="p-3.5 rounded-xl border border-slate-100 bg-white text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-sprout-light text-forest font-semibold text-[10px]">
                    {d.doc_type}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400">{formatDateBR(d.event_date)}</span>
                    <button onClick={() => deleteDoc(d.id)} className="text-slate-400 hover:text-red-600">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="font-bold text-slate-800 mt-1.5">{d.title}</p>
                {d.organizer && <p className="text-[11px] text-forest mt-0.5">{d.organizer}</p>}
                {d.summary && <p className="text-slate-600 mt-1">{d.summary}</p>}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
