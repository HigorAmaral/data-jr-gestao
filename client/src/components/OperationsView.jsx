import React, { useEffect, useState } from 'react';
import { showConfirm } from './UiDialogHost';
import {
  Kanban,
  Radio,
  Plus,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Trash2,
  X,
  Phone,
  MapPin,
  Cpu,
  UserPlus,
  Search,
} from 'lucide-react';
import { apiFetch, formatBRL, formatDateBR } from '../api';

const STAGES = ['Lead', 'Visita Técnica', 'Proposta', 'Contrato', 'Instalado'];

const EMPTY_LEAD = {
  name: '',
  phone: '',
  property_name: '',
  crop_type: '',
  city: '',
  stage: 'Lead',
  estimated_value: '',
  next_action: '',
  notes: '',
  assignee_member_id: '',
};

function getInitials(name) {
  if (!name) return '?';
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const EMPTY_UNIT = {
  serial_code: '',
  product_id: '',
  client_name: '',
  location_desc: '',
  sim_carrier: '',
  sim_number: '',
  firmware_version: 'v1.0.0',
  installed_at: '',
  warranty_until: '',
  status: 'Ativa',
  maintenance_log: '',
};

export default function OperationsView() {
  const [subTab, setSubTab] = useState('crm');
  const [leads, setLeads] = useState([]);
  const [units, setUnits] = useState([]);
  const [products, setProducts] = useState([]);
  const [members, setMembers] = useState([]);
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [leadSearch, setLeadSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [leadModal, setLeadModal] = useState(false);
  const [editingLeadId, setEditingLeadId] = useState(null);
  const [leadForm, setLeadForm] = useState(EMPTY_LEAD);

  const [unitModal, setUnitModal] = useState(false);
  const [editingUnitId, setEditingUnitId] = useState(null);
  const [unitForm, setUnitForm] = useState(EMPTY_UNIT);
  const [draggedLeadId, setDraggedLeadId] = useState(null);
  const [dragOverStage, setDragOverStage] = useState(null);
  const [selectedLeadId, setSelectedLeadId] = useState(null);
  const [drawerNotes, setDrawerNotes] = useState('');
  const [drawerNextAction, setDrawerNextAction] = useState('');
  const [savingDrawer, setSavingDrawer] = useState(false);

  async function loadAll() {
    setLoading(true);
    try {
      const [lRes, uRes, pRes, mRes] = await Promise.all([
        apiFetch('/api/crm/leads'),
        apiFetch('/api/crm/units'),
        apiFetch('/api/products'),
        apiFetch('/api/members'),
      ]);
      setLeads(lRes.leads || []);
      setUnits(uRes.units || []);
      setProducts(pRes.products || []);
      setMembers(mRes.members || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  // --- Leads CRM ---
  async function saveLead(e) {
    e.preventDefault();
    const payload = {
      ...leadForm,
      estimated_value: Number(leadForm.estimated_value || 0),
      assignee_member_id: leadForm.assignee_member_id ? Number(leadForm.assignee_member_id) : null,
    };
    if (editingLeadId) {
      await apiFetch(`/api/crm/leads/${editingLeadId}`, { method: 'PUT', body: JSON.stringify(payload) });
    } else {
      await apiFetch('/api/crm/leads', { method: 'POST', body: JSON.stringify(payload) });
    }
    setLeadModal(false);
    await loadAll();
  }

  async function assignLead(leadId, memberIdValue) {
    const memberId = memberIdValue ? Number(memberIdValue) : null;
    const member = members.find((m) => m.id === memberId);
    setLeads((prev) =>
      prev.map((item) =>
        item.id === leadId
          ? {
              ...item,
              assignee_member_id: memberId,
              assignee_name: member ? member.name : '',
            }
          : item
      )
    );
    try {
      await apiFetch(`/api/crm/leads/${leadId}/assignee`, {
        method: 'PATCH',
        body: JSON.stringify({ assignee_member_id: memberId }),
      });
    } catch {
      await loadAll();
    }
  }

  async function moveLeadToStage(leadId, nextStage) {
    const lead = leads.find((item) => item.id === leadId);
    if (!lead || lead.stage === nextStage) return;
    setLeads((prev) => prev.map((item) => (item.id === leadId ? { ...item, stage: nextStage } : item)));
    try {
      await apiFetch(`/api/crm/leads/${leadId}/stage`, {
        method: 'PATCH',
        body: JSON.stringify({ stage: nextStage }),
      });
    } catch {
      await loadAll();
    }
  }

  async function moveLead(lead, dir) {
    const idx = STAGES.indexOf(lead.stage);
    const next = STAGES[idx + dir];
    if (!next) return;
    await moveLeadToStage(lead.id, next);
  }

  async function deleteLead(id) {
    if (!(await showConfirm('Remover este lead do CRM?'))) return;
    await apiFetch(`/api/crm/leads/${id}`, { method: 'DELETE' });
    if (selectedLeadId === id) setSelectedLeadId(null);
    await loadAll();
  }

  function openLeadDrawer(lead) {
    setSelectedLeadId(lead.id);
    setDrawerNotes(lead.notes || '');
    setDrawerNextAction(lead.next_action || '');
  }

  async function saveDrawerDetails(e) {
    e.preventDefault();
    const current = leads.find((l) => l.id === selectedLeadId);
    if (!current) return;
    setSavingDrawer(true);
    try {
      await apiFetch(`/api/crm/leads/${current.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          ...current,
          next_action: drawerNextAction,
          notes: drawerNotes,
        }),
      });
      await loadAll();
    } finally {
      setSavingDrawer(false);
    }
  }

  // --- Estações em Campo ---
  async function saveUnit(e) {
    e.preventDefault();
    if (editingUnitId) {
      await apiFetch(`/api/crm/units/${editingUnitId}`, { method: 'PUT', body: JSON.stringify(unitForm) });
    } else {
      await apiFetch('/api/crm/units', { method: 'POST', body: JSON.stringify(unitForm) });
    }
    setUnitModal(false);
    await loadAll();
  }

  async function deleteUnit(id) {
    if (!(await showConfirm('Remover esta estação em campo?'))) return;
    await apiFetch(`/api/crm/units/${id}`, { method: 'DELETE' });
    await loadAll();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex bg-white p-1 rounded-2xl border border-emerald-100 shadow-sm">
          <button
            onClick={() => setSubTab('crm')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
              subTab === 'crm' ? 'bg-forest text-white' : 'text-slate-600 hover:text-forest'
            }`}
          >
            <Kanban className="w-4 h-4" />
            Funil de Clientes CRM ({leads.length})
          </button>
          <button
            onClick={() => setSubTab('units')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
              subTab === 'units' ? 'bg-forest text-white' : 'text-slate-600 hover:text-forest'
            }`}
          >
            <Radio className="w-4 h-4" />
            Estações em Campo ({units.length})
          </button>
        </div>

        <button
          onClick={() => {
            if (subTab === 'crm') {
              setEditingLeadId(null);
              setLeadForm(EMPTY_LEAD);
              setLeadModal(true);
            } else {
              setEditingUnitId(null);
              setUnitForm({
                ...EMPTY_UNIT,
                product_id: products[0]?.id ? String(products[0].id) : '',
              });
              setUnitModal(true);
            }
          }}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2.5 rounded-xl bg-forest text-white hover:bg-forest-dark transition"
        >
          <Plus className="w-4 h-4" />
          {subTab === 'crm' ? 'Novo Lead / Produtor' : 'Nova Estação Instalada'}
        </button>
      </div>

      {loading ? (
        <div className="p-6 text-sm text-slate-500">Carregando operação agro...</div>
      ) : subTab === 'crm' ? (
        <div className="space-y-4">
          {/* Barra de Filtros estilo GitHub Projects */}
          <div className="bg-white rounded-2xl p-3.5 border border-emerald-100 shadow-sm flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={leadSearch}
                  onChange={(e) => setLeadSearch(e.target.value)}
                  placeholder="Filtrar cards (cliente, sítio, cultura)..."
                  className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sprout w-64 max-w-full"
                />
              </div>
              <select
                value={assigneeFilter}
                onChange={(e) => setAssigneeFilter(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                <option value="all">Responsável: Todos</option>
                <option value="unassigned">Sem responsável</option>
                {members.map((m) => (
                  <option key={m.id} value={String(m.id)}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <span className="text-[11px] text-slate-500">
              Arraste os cards entre as colunas ou atribua um responsável diretamente no card.
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4">
          {STAGES.map((stage, sIdx) => {
            const stageLeads = leads.filter((l) => {
              if (l.stage !== stage) return false;
              if (assigneeFilter === 'unassigned' && l.assignee_member_id) return false;
              if (
                assigneeFilter !== 'all' &&
                assigneeFilter !== 'unassigned' &&
                String(l.assignee_member_id || '') !== assigneeFilter
              ) {
                return false;
              }
              if (leadSearch.trim()) {
                const q = leadSearch.toLowerCase();
                return (
                  (l.name || '').toLowerCase().includes(q) ||
                  (l.property_name || '').toLowerCase().includes(q) ||
                  (l.crop_type || '').toLowerCase().includes(q) ||
                  (l.assignee_name || '').toLowerCase().includes(q)
                );
              }
              return true;
            });
            const isOver = dragOverStage === stage;
            return (
              <div
                key={stage}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverStage !== stage) setDragOverStage(stage);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) {
                    setDragOverStage((prev) => (prev === stage ? null : prev));
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const droppedId = Number(e.dataTransfer.getData('text/plain')) || draggedLeadId;
                  setDragOverStage(null);
                  setDraggedLeadId(null);
                  if (droppedId) moveLeadToStage(droppedId, stage);
                }}
                className={`bg-white rounded-2xl border border-emerald-100 shadow-sm p-3.5 flex flex-col gap-3 min-h-[260px] transition ${
                  isOver ? 'kanban-col-over' : ''
                }`}
              >
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <span className="text-xs font-bold text-forest">{stage}</span>
                  <span className="text-[10px] font-bold bg-sprout-light text-forest px-2 py-0.5 rounded-full">
                    {stageLeads.length}
                  </span>
                </div>

                <div className="space-y-2.5 flex-1">
                  {stageLeads.map((l) => (
                    <div
                      key={l.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggedLeadId(l.id);
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', String(l.id));
                      }}
                      onDragEnd={() => {
                        setDraggedLeadId(null);
                        setDragOverStage(null);
                      }}
                      onClick={(e) => {
                        if (e.target.closest('button, select, option')) return;
                        openLeadDrawer(l);
                      }}
                      className={`kanban-card p-3 rounded-xl bg-[#F6F9F6] border text-xs space-y-1.5 ${
                        selectedLeadId === l.id ? 'border-forest ring-2 ring-sprout/40' : 'border-emerald-50'
                      } ${draggedLeadId === l.id ? 'kanban-card-dragging' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <div className="min-w-0">
                          <span className="text-[10px] font-mono font-semibold text-slate-400">#{l.id}</span>
                          <p className="font-bold text-slate-800 leading-tight">{l.name}</p>
                        </div>
                        <div className="flex gap-1 shrink-0">
                          <button
                            onClick={() => {
                              setEditingLeadId(l.id);
                              setLeadForm({
                                name: l.name,
                                phone: l.phone || '',
                                property_name: l.property_name || '',
                                crop_type: l.crop_type || '',
                                city: l.city || '',
                                stage: l.stage,
                                estimated_value: String(l.estimated_value || ''),
                                next_action: l.next_action || '',
                                notes: l.notes || '',
                                assignee_member_id: l.assignee_member_id ? String(l.assignee_member_id) : '',
                              });
                              setLeadModal(true);
                            }}
                            className="text-slate-400 hover:text-forest"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button onClick={() => deleteLead(l.id)} className="text-slate-400 hover:text-red-600">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      {(l.property_name || l.crop_type) && (
                        <p className="text-[11px] text-slate-600">
                          {l.property_name} {l.crop_type ? `• ${l.crop_type}` : ''}
                        </p>
                      )}
                      {l.phone && (
                        <p className="text-[11px] text-slate-500 flex items-center gap-1">
                          <Phone className="w-3 h-3" /> {l.phone}
                        </p>
                      )}
                      {l.estimated_value > 0 && (
                        <p className="font-bold text-forest">{formatBRL(l.estimated_value)}</p>
                      )}

                      {/* Responsável estilo GitHub Issues */}
                      <div
                        className="flex items-center gap-1.5 pt-1"
                        onMouseDown={(e) => e.stopPropagation()}
                      >
                        {l.assignee_name ? (
                          <span
                            className="w-5 h-5 rounded-full bg-forest text-white text-[9px] font-bold flex items-center justify-center shrink-0"
                            title={l.assignee_name}
                          >
                            {getInitials(l.assignee_name)}
                          </span>
                        ) : (
                          <span className="w-5 h-5 rounded-full border border-dashed border-slate-300 text-slate-400 flex items-center justify-center shrink-0">
                            <UserPlus className="w-2.5 h-2.5" />
                          </span>
                        )}
                        <select
                          value={l.assignee_member_id ? String(l.assignee_member_id) : ''}
                          onChange={(e) => assignLead(l.id, e.target.value)}
                          className="flex-1 min-w-0 text-[11px] bg-white/80 border border-emerald-100 rounded-lg px-1.5 py-0.5 text-slate-700 focus:outline-none focus:ring-1 focus:ring-sprout truncate"
                          title="Atribuir responsável"
                        >
                          <option value="">Sem responsável</option>
                          {members.map((m) => (
                            <option key={m.id} value={String(m.id)}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center justify-between pt-1 border-t border-emerald-100/60">
                        <button
                          disabled={sIdx === 0}
                          onClick={() => moveLead(l, -1)}
                          className="p-1 rounded hover:bg-white disabled:opacity-30"
                          title="Etapa anterior"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-[10px] text-slate-400 truncate max-w-[90px]">
                          {l.next_action || 'Mover'}
                        </span>
                        <button
                          disabled={sIdx === STAGES.length - 1}
                          onClick={() => moveLead(l, 1)}
                          className="p-1 rounded hover:bg-white disabled:opacity-30"
                          title="Próxima etapa"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {units.length === 0 ? (
            <div className="md:col-span-2 bg-white rounded-2xl border border-dashed border-emerald-200 p-8 text-center text-xs text-slate-500">
              Nenhuma estação instalada registrada ainda. Clique em "Nova Estação Instalada" para controlar série, chip SIM e firmware.
            </div>
          ) : (
            units.map((u) => (
              <div key={u.id} className="bg-white rounded-2xl p-5 border border-emerald-100 shadow-sm space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-sprout-light text-forest font-mono">
                        {u.serial_code}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          u.status === 'Ativa'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {u.status}
                      </span>
                    </div>
                    <h4 className="font-bold text-slate-800 text-sm mt-2">{u.client_name}</h4>
                    <p className="text-xs text-slate-500 flex items-center gap-1">
                      <Cpu className="w-3.5 h-3.5 text-forest" /> {u.product_name || 'Estação DATA Jr.'} • FW {u.firmware_version}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => {
                        setEditingUnitId(u.id);
                        setUnitForm({
                          serial_code: u.serial_code,
                          product_id: u.product_id ? String(u.product_id) : '',
                          client_name: u.client_name,
                          location_desc: u.location_desc || '',
                          sim_carrier: u.sim_carrier || '',
                          sim_number: u.sim_number || '',
                          firmware_version: u.firmware_version || 'v1.0.0',
                          installed_at: u.installed_at || '',
                          warranty_until: u.warranty_until || '',
                          status: u.status,
                          maintenance_log: u.maintenance_log || '',
                        });
                        setUnitModal(true);
                      }}
                      className="p-1.5 text-slate-400 hover:text-forest"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button onClick={() => deleteUnit(u.id)} className="p-1.5 text-slate-400 hover:text-red-600">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-100">
                  <div>
                    <span className="text-slate-400">Chip SIM / Operadora</span>
                    <p className="font-medium text-slate-700">
                      {u.sim_carrier || '—'} {u.sim_number ? `(${u.sim_number})` : ''}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-400">Instalação / Garantia</span>
                    <p className="font-medium text-slate-700">
                      {formatDateBR(u.installed_at)} → {formatDateBR(u.warranty_until)}
                    </p>
                  </div>
                </div>
                {u.location_desc && (
                  <p className="text-xs text-slate-500 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-forest" /> {u.location_desc}
                  </p>
                )}
                {u.maintenance_log && (
                  <p className="text-xs bg-slate-50 p-2.5 rounded-xl text-slate-600">
                    <strong>Log:</strong> {u.maintenance_log}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Modal Lead */}
      {leadModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-slate-800">{editingLeadId ? 'Editar Lead' : 'Novo Lead CRM'}</h3>
              <button onClick={() => setLeadModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={saveLead} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-600 mb-1">Nome do Produtor / Cliente</label>
                <input
                  type="text"
                  required
                  value={leadForm.name}
                  onChange={(e) => setLeadForm({ ...leadForm, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Telefone / WhatsApp</label>
                  <input
                    type="text"
                    value={leadForm.phone}
                    onChange={(e) => setLeadForm({ ...leadForm, phone: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Etapa do Funil</label>
                  <select
                    value={leadForm.stage}
                    onChange={(e) => setLeadForm({ ...leadForm, stage: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    {STAGES.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Propriedade / Sítio</label>
                  <input
                    type="text"
                    value={leadForm.property_name}
                    onChange={(e) => setLeadForm({ ...leadForm, property_name: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Cultura (ex.: Banana)</label>
                  <input
                    type="text"
                    value={leadForm.crop_type}
                    onChange={(e) => setLeadForm({ ...leadForm, crop_type: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Valor Estimado (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={leadForm.estimated_value}
                    onChange={(e) => setLeadForm({ ...leadForm, estimated_value: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Próxima Ação</label>
                  <input
                    type="text"
                    placeholder="Ex.: Agendar visita"
                    value={leadForm.next_action}
                    onChange={(e) => setLeadForm({ ...leadForm, next_action: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">Responsável (Membro da EJ)</label>
                <select
                  value={leadForm.assignee_member_id}
                  onChange={(e) => setLeadForm({ ...leadForm, assignee_member_id: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                >
                  <option value="">Sem responsável atribuído</option>
                  {members.map((m) => (
                    <option key={m.id} value={String(m.id)}>
                      {m.name} {m.role_title ? `(${m.role_title})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setLeadModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600">
                  Cancelar
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-forest text-white font-semibold">
                  Salvar Lead
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Estação */}
      {unitModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-slate-800">{editingUnitId ? 'Editar Estação' : 'Nova Estação em Campo'}</h3>
              <button onClick={() => setUnitModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={saveUnit} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Código de Série</label>
                  <input
                    type="text"
                    required
                    placeholder="DATA-EST-001"
                    value={unitForm.serial_code}
                    onChange={(e) => setUnitForm({ ...unitForm, serial_code: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Status</label>
                  <select
                    value={unitForm.status}
                    onChange={(e) => setUnitForm({ ...unitForm, status: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option>Ativa</option>
                    <option>Em Manutenção</option>
                    <option>Offline</option>
                    <option>Recolhida</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Cliente</label>
                  <input
                    type="text"
                    required
                    value={unitForm.client_name}
                    onChange={(e) => setUnitForm({ ...unitForm, client_name: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Modelo / Produto</label>
                  <select
                    value={unitForm.product_id}
                    onChange={(e) => setUnitForm({ ...unitForm, product_id: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option value="">Outro</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Operadora SIM</label>
                  <input
                    type="text"
                    placeholder="Vivo / Claro"
                    value={unitForm.sim_carrier}
                    onChange={(e) => setUnitForm({ ...unitForm, sim_carrier: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Nº Chip SIM</label>
                  <input
                    type="text"
                    value={unitForm.sim_number}
                    onChange={(e) => setUnitForm({ ...unitForm, sim_number: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Firmware</label>
                  <input
                    type="text"
                    value={unitForm.firmware_version}
                    onChange={(e) => setUnitForm({ ...unitForm, firmware_version: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Data Instalação</label>
                  <input
                    type="date"
                    value={unitForm.installed_at}
                    onChange={(e) => setUnitForm({ ...unitForm, installed_at: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Garantia até</label>
                  <input
                    type="date"
                    value={unitForm.warranty_until}
                    onChange={(e) => setUnitForm({ ...unitForm, warranty_until: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">Localização / Talhão</label>
                <input
                  type="text"
                  value={unitForm.location_desc}
                  onChange={(e) => setUnitForm({ ...unitForm, location_desc: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">Log de Manutenção</label>
                <textarea
                  rows="2"
                  value={unitForm.maintenance_log}
                  onChange={(e) => setUnitForm({ ...unitForm, maintenance_log: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setUnitModal(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600">
                  Cancelar
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-forest text-white font-semibold">
                  Salvar Estação
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Drawer Lateral Estilo GitHub Projects */}
      {(() => {
        const selectedLead = leads.find((l) => l.id === selectedLeadId);
        if (!selectedLead) return null;
        return (
          <div className="fixed inset-0 z-50 flex justify-end">
            <div
              className="fixed inset-0 bg-black/35 backdrop-blur-[2px]"
              onClick={() => setSelectedLeadId(null)}
            />
            <aside className="relative z-10 w-full max-w-md bg-white h-full shadow-2xl border-l border-emerald-100 flex flex-col justify-between overflow-y-auto">
              <div className="p-5 sm:p-6 space-y-5">
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-slate-400">#{selectedLead.id}</span>
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-sprout-light text-forest">
                        {selectedLead.stage}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-800 mt-1 leading-snug">
                      {selectedLead.name}
                    </h3>
                    {(selectedLead.property_name || selectedLead.crop_type) && (
                      <p className="text-xs text-slate-500 mt-0.5">
                        {selectedLead.property_name}
                        {selectedLead.crop_type ? ` • ${selectedLead.crop_type}` : ''}
                        {selectedLead.city ? ` • ${selectedLead.city}` : ''}
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() => setSelectedLeadId(null)}
                    className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                    aria-label="Fechar detalhes"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Etapa & Responsável */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-500 mb-1">Etapa do Funil</label>
                    <select
                      value={selectedLead.stage}
                      onChange={(e) => moveLeadToStage(selectedLead.id, e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 font-semibold text-forest"
                    >
                      {STAGES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-500 mb-1">Responsável</label>
                    <select
                      value={selectedLead.assignee_member_id ? String(selectedLead.assignee_member_id) : ''}
                      onChange={(e) => assignLead(selectedLead.id, e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 font-medium text-slate-700"
                    >
                      <option value="">Sem responsável</option>
                      {members.map((m) => (
                        <option key={m.id} value={String(m.id)}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Informações Comerciais */}
                <div className="grid grid-cols-2 gap-3 text-xs bg-[#F6F9F6] rounded-2xl p-3.5 border border-emerald-100">
                  <div>
                    <span className="text-[11px] text-slate-500 block">Valor Estimado</span>
                    <strong className="text-sm font-bold text-forest">
                      {formatBRL(selectedLead.estimated_value || 0)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">Telefone / WhatsApp</span>
                    <strong className="text-slate-800">{selectedLead.phone || 'Não informado'}</strong>
                  </div>
                </div>

                {/* Formulário Rápido de Próxima Ação & Notas */}
                <form onSubmit={saveDrawerDetails} className="space-y-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Próxima Ação</label>
                    <input
                      type="text"
                      value={drawerNextAction}
                      onChange={(e) => setDrawerNextAction(e.target.value)}
                      placeholder="Ex.: Enviar proposta técnica, agendar visita..."
                      className="w-full rounded-xl border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      Notas e Histórico da Negociação
                    </label>
                    <textarea
                      rows="5"
                      value={drawerNotes}
                      onChange={(e) => setDrawerNotes(e.target.value)}
                      placeholder="Anote detalhes da propriedade, sinal 2G, necessidades do produtor..."
                      className="w-full rounded-xl border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingDrawer}
                    className="w-full py-2.5 rounded-xl bg-forest text-white font-semibold hover:bg-forest-dark disabled:opacity-50 transition"
                  >
                    {savingDrawer ? 'Salvando...' : 'Salvar Alterações'}
                  </button>
                </form>
              </div>

              <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-2 text-xs">
                <button
                  onClick={() => {
                    window.location.hash = '#proposals';
                  }}
                  className="px-3.5 py-2 rounded-xl bg-sprout-light text-forest font-semibold hover:bg-sprout/40 transition"
                >
                  Ir para Propostas →
                </button>
                <button
                  onClick={() => deleteLead(selectedLead.id)}
                  className="px-3.5 py-2 rounded-xl text-rose-600 hover:bg-rose-50 font-semibold transition"
                >
                  Excluir Lead
                </button>
              </div>
            </aside>
          </div>
        );
      })()}
    </div>
  );
}
