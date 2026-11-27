import React, { useEffect, useState } from 'react';
import { showConfirm } from './UiDialogHost';
import {
  Receipt,
  FileSignature,
  Plus,
  Printer,
  ArrowUpRight,
  Edit3,
  Trash2,
  X,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import { apiFetch, formatBRL, formatDateBR } from '../api';

const EMPTY_INVOICE = {
  invoice_number: '',
  kind: 'Serviço / Projeto',
  client_name: '',
  client_document: '',
  client_email: '',
  project_id: '',
  description: '',
  gross_amount: '',
  tax_amount: '0',
  issue_date: '2027-02-01',
  status: 'Emitida',
  notes: '',
};

const EMPTY_CONTRACT = {
  contract_number: '',
  title: '',
  client_name: '',
  client_document: '',
  client_address: '',
  project_id: '',
  scope: '',
  total_value: '',
  payment_terms: '50% na assinatura e 50% na entrega final',
  start_date: '2027-02-01',
  end_date: '2027-04-30',
  ifc_advisor: 'Servidor habilitado IFC Campus Araquari',
  status: 'Rascunho',
};

export default function BillingView() {
  const [subTab, setSubTab] = useState('invoices');
  const [invoices, setInvoices] = useState([]);
  const [contracts, setContracts] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);

  // Modais de criação/edição
  const [invModal, setInvModal] = useState(false);
  const [editingInvId, setEditingInvId] = useState(null);
  const [invForm, setInvForm] = useState(EMPTY_INVOICE);

  const [conModal, setConModal] = useState(false);
  const [editingConId, setEditingConId] = useState(null);
  const [conForm, setConForm] = useState(EMPTY_CONTRACT);

  // Visualização / Impressão de documento
  const [printDoc, setPrintDoc] = useState(null);

  async function loadAll() {
    setLoading(true);
    try {
      const [invRes, conRes, projRes] = await Promise.all([
        apiFetch('/api/billing/invoices'),
        apiFetch('/api/billing/contracts'),
        apiFetch('/api/projects'),
      ]);
      setInvoices(invRes.invoices || []);
      setContracts(conRes.contracts || []);
      setProjects(projRes.projects || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  // --- Notas Fiscais ---
  function openNewInvoice() {
    setEditingInvId(null);
    const nextNum = `NF-${new Date().getFullYear()}-${String(invoices.length + 1).padStart(3, '0')}`;
    setInvForm({ ...EMPTY_INVOICE, invoice_number: nextNum });
    setInvModal(true);
  }

  function openEditInvoice(inv) {
    setEditingInvId(inv.id);
    setInvForm({
      invoice_number: inv.invoice_number,
      kind: inv.kind,
      client_name: inv.client_name,
      client_document: inv.client_document || '',
      client_email: inv.client_email || '',
      project_id: inv.project_id ? String(inv.project_id) : '',
      description: inv.description,
      gross_amount: String(inv.gross_amount),
      tax_amount: String(inv.tax_amount),
      issue_date: inv.issue_date,
      status: inv.status,
      notes: inv.notes || '',
    });
    setInvModal(true);
  }

  async function saveInvoice(e) {
    e.preventDefault();
    setFeedback(null);
    const payload = {
      ...invForm,
      gross_amount: Number(invForm.gross_amount || 0),
      tax_amount: Number(invForm.tax_amount || 0),
      project_id: invForm.project_id ? Number(invForm.project_id) : null,
    };
    if (editingInvId) {
      await apiFetch(`/api/billing/invoices/${editingInvId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    } else {
      await apiFetch('/api/billing/invoices', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }
    setInvModal(false);
    await loadAll();
  }

  async function launchInvoice(inv) {
    setFeedback(null);
    try {
      await apiFetch(`/api/billing/invoices/${inv.id}/launch`, { method: 'POST' });
      setFeedback({
        type: 'success',
        text: `Nota Fiscal ${inv.invoice_number} lançada como entrada no financeiro!`,
      });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function deleteInvoice(id) {
    if (!(await showConfirm('Excluir esta nota fiscal?'))) return;
    await apiFetch(`/api/billing/invoices/${id}`, { method: 'DELETE' });
    await loadAll();
  }

  // --- Contratos ---
  function openNewContract() {
    setEditingConId(null);
    const nextNum = `CT-${new Date().getFullYear()}-${String(contracts.length + 1).padStart(3, '0')}`;
    setConForm({ ...EMPTY_CONTRACT, contract_number: nextNum });
    setConModal(true);
  }

  function openEditContract(c) {
    setEditingConId(c.id);
    setConForm({
      contract_number: c.contract_number,
      title: c.title,
      client_name: c.client_name,
      client_document: c.client_document || '',
      client_address: c.client_address || '',
      project_id: c.project_id ? String(c.project_id) : '',
      scope: c.scope,
      total_value: String(c.total_value),
      payment_terms: c.payment_terms || '',
      start_date: c.start_date || '',
      end_date: c.end_date || '',
      ifc_advisor: c.ifc_advisor || '',
      status: c.status,
    });
    setConModal(true);
  }

  async function saveContract(e) {
    e.preventDefault();
    const payload = {
      ...conForm,
      total_value: Number(conForm.total_value || 0),
      project_id: conForm.project_id ? Number(conForm.project_id) : null,
    };
    if (editingConId) {
      await apiFetch(`/api/billing/contracts/${editingConId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    } else {
      await apiFetch('/api/billing/contracts', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }
    setConModal(false);
    await loadAll();
  }

  async function deleteContract(id) {
    if (!(await showConfirm('Excluir este contrato?'))) return;
    await apiFetch(`/api/billing/contracts/${id}`, { method: 'DELETE' });
    await loadAll();
  }

  const totalEmitted = invoices
    .filter((i) => i.status !== 'Cancelada')
    .reduce((acc, i) => acc + i.net_amount, 0);
  const launchedCount = invoices.filter((i) => Boolean(i.transaction_id)).length;
  const signedContractsValue = contracts
    .filter((c) => c.status === 'Assinado' || c.status === 'Encerrado')
    .reduce((acc, c) => acc + c.total_value, 0);

  // Modo de visualização/impressão de NF ou Minuta de Contrato
  if (printDoc) {
    const isInvoice = printDoc.docType === 'invoice';
    const d = printDoc.data;
    return (
      <div className="space-y-4">
        <div className="no-print flex flex-wrap items-center justify-between gap-2">
          <button
            onClick={() => setPrintDoc(null)}
            className="text-xs font-semibold px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          >
            ← Voltar para {isInvoice ? 'Notas Fiscais' : 'Contratos'}
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-xl bg-forest text-white hover:bg-forest-dark"
          >
            <Printer className="w-4 h-4" />
            Imprimir / Salvar PDF
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm p-6 sm:p-10 max-w-4xl mx-auto text-xs text-slate-700 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
            <div>
              <img src="/logo-horizontal.png" alt="DATA Jr." className="h-10 object-contain mb-2" />
              <p className="font-bold text-forest">
                DATA Jr. — Desenvolvimento de Automação e Tecnologia Agrícola
              </p>
              <p className="text-[11px] text-slate-500">
                Empresa Júnior vinculada ao IFC – Campus Araquari • ej.datajunior@gmail.com
              </p>
            </div>
            <div className="text-right">
              <span className="inline-block px-3 py-1 rounded-full bg-sprout-light text-forest font-bold uppercase text-[11px]">
                {isInvoice ? `Nota / Recibo ${d.invoice_number}` : `Contrato ${d.contract_number}`}
              </span>
              <p className="text-[11px] text-slate-500 mt-1">
                {isInvoice ? `Emissão: ${formatDateBR(d.issue_date)}` : `Status: ${d.status}`}
              </p>
            </div>
          </div>

          {isInvoice ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#F6F9F6] p-4 rounded-xl">
                <div>
                  <p className="text-[10px] uppercase font-bold text-slate-400">Tomador / Cliente</p>
                  <p className="font-bold text-slate-800 text-sm mt-0.5">{d.client_name}</p>
                  {d.client_document && <p>CPF/CNPJ: {d.client_document}</p>}
                  {d.client_email && <p>E-mail: {d.client_email}</p>}
                </div>
                <div>
                  <p className="text-[10px] uppercase font-bold text-slate-400">Classificação</p>
                  <p className="font-semibold text-forest mt-0.5">{d.kind}</p>
                  {d.project_name && <p>Projeto: {d.project_name}</p>}
                </div>
              </div>

              <div>
                <p className="text-[10px] uppercase font-bold text-slate-400 mb-1">
                  Discriminação do Produto / Serviço
                </p>
                <div className="p-4 rounded-xl border border-slate-200 whitespace-pre-line">
                  {d.description}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl border border-slate-200">
                  <span className="text-slate-500">Valor Bruto</span>
                  <p className="text-base font-bold text-slate-800 mt-0.5">{formatBRL(d.gross_amount)}</p>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200">
                  <span className="text-slate-500">Impostos / Retenções</span>
                  <p className="text-base font-bold text-amber-700 mt-0.5">{formatBRL(d.tax_amount)}</p>
                </div>
                <div className="p-3.5 rounded-xl bg-forest text-white">
                  <span className="text-emerald-100">Valor Líquido (Conta EJ)</span>
                  <p className="text-base font-bold mt-0.5">{formatBRL(d.net_amount)}</p>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="text-center">
                <h2 className="text-base font-bold text-slate-900 uppercase">
                  Contrato de Prestação de Serviços Tecnológicos — {d.contract_number}
                </h2>
                <p className="text-slate-500 mt-0.5">{d.title}</p>
              </div>

              <div className="space-y-3 leading-relaxed text-justify">
                <p>
                  <strong>CONTRATANTE:</strong> {d.client_name}
                  {d.client_document ? `, inscrito(a) no CPF/CNPJ sob nº ${d.client_document}` : ''}
                  {d.client_address ? `, com endereço em ${d.client_address}` : ''}.
                </p>
                <p>
                  <strong>CONTRATADA:</strong> <strong>DATA Jr. — Desenvolvimento de Automação e Tecnologia Agrícola</strong>, Empresa Júnior sem fins lucrativos vinculada ao Instituto Federal Catarinense (IFC – Campus Araquari), regida pela Resolução IFC nº 63/2021.
                </p>
                <p>
                  <strong>CLÁUSULA 1ª — DO OBJETO:</strong> {d.scope}
                </p>
                <p>
                  <strong>CLÁUSULA 2ª — DO VALOR E PAGAMENTO:</strong> Pelos serviços/produtos descritos, a CONTRATANTE pagará diretamente à conta institucional da CONTRATADA o valor total de <strong>{formatBRL(d.total_value)}</strong> ({d.payment_terms}), mediante emissão de Nota Fiscal.
                </p>
                <p>
                  <strong>CLÁUSULA 3ª — DA NATUREZA FORMATIVA E SUPERVISÃO (RESOLUÇÃO IFC Nº 63/2021):</strong> Os valores recebidos destinam-se integralmente ao custeio operacional e reinvestimento na Empresa Júnior, vedada qualquer remuneração aos estudantes membros. As atividades contam com supervisão técnica de: <strong>{d.ifc_advisor}</strong>.
                </p>
                <p>
                  <strong>CLÁUSULA 4ª — DA VIGÊNCIA:</strong> Vigência de {formatDateBR(d.start_date)} até {formatDateBR(d.end_date)}.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 pt-10 text-center">
                <div className="border-t border-slate-400 pt-2">
                  <p className="font-bold text-slate-800">{d.client_name}</p>
                  <p className="text-slate-500">Contratante</p>
                </div>
                <div className="border-t border-slate-400 pt-2">
                  <p className="font-bold text-forest">DATA Jr. — IFC Campus Araquari</p>
                  <p className="text-slate-500">Contratada</p>
                </div>
              </div>
            </>
          )}

          <div className="pt-4 border-t border-slate-100 text-[11px] text-slate-400 text-center">
            Documento gerado pelo Sistema de Gestão DATA Jr. • Conformidade Resolução IFC nº 63/2021
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Banner legal */}
      <div className="alert-card alert-warning flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-forest shrink-0 mt-0.5" />
        <p className="text-xs text-slate-700 leading-relaxed">
          <strong className="text-forest">Faturamento & Contratos (Resolução IFC nº 63/2021):</strong> A DATA Jr. emite notas fiscais e firma contratos diretamente com clientes para produtos de automação/software e serviços, mantendo a receita em conta própria da EJ para reinvestimento.
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-emerald-100 shadow-sm">
          <span className="text-xs text-slate-500">Total Líquido em Notas Ativas</span>
          <p className="text-xl font-bold text-forest mt-1">{formatBRL(totalEmitted)}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-emerald-100 shadow-sm">
          <span className="text-xs text-slate-500">Notas Lançadas no Caixa</span>
          <p className="text-xl font-bold text-slate-800 mt-1">
            {launchedCount} / {invoices.length}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-emerald-100 shadow-sm">
          <span className="text-xs text-slate-500">Contratos Assinados/Encerrados</span>
          <p className="text-xl font-bold text-emerald-700 mt-1">{formatBRL(signedContractsValue)}</p>
        </div>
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

      {/* Sub-abas + Botão Novo */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex bg-white p-1 rounded-2xl border border-emerald-100 shadow-sm">
          <button
            onClick={() => setSubTab('invoices')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
              subTab === 'invoices' ? 'bg-forest text-white' : 'text-slate-600 hover:text-forest'
            }`}
          >
            <Receipt className="w-4 h-4" />
            Notas Fiscais ({invoices.length})
          </button>
          <button
            onClick={() => setSubTab('contracts')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
              subTab === 'contracts' ? 'bg-forest text-white' : 'text-slate-600 hover:text-forest'
            }`}
          >
            <FileSignature className="w-4 h-4" />
            Contratos ({contracts.length})
          </button>
        </div>

        <button
          onClick={subTab === 'invoices' ? openNewInvoice : openNewContract}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2.5 rounded-xl bg-forest text-white hover:bg-forest-dark transition"
        >
          <Plus className="w-4 h-4" />
          {subTab === 'invoices' ? 'Nova Nota Fiscal' : 'Novo Contrato'}
        </button>
      </div>

      {/* Conteúdo Notas Fiscais */}
      {subTab === 'invoices' && (
        <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6F9F6] text-slate-600 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">Número</th>
                  <th className="px-4 py-3">Emissão</th>
                  <th className="px-4 py-3">Cliente / Tipo</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Líquido</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan="6" className="px-4 py-8 text-center text-slate-400">
                      Carregando notas fiscais...
                    </td>
                  </tr>
                ) : invoices.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="px-4 py-8 text-center text-slate-400">
                      Nenhuma nota fiscal emitida. Clique em "Nova Nota Fiscal" para começar.
                    </td>
                  </tr>
                ) : (
                  invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-bold text-forest whitespace-nowrap">
                        {inv.invoice_number}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                        {formatDateBR(inv.issue_date)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-800">{inv.client_name}</p>
                        <p className="text-[11px] text-slate-500">
                          {inv.kind} • {inv.description}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-semibold ${
                            inv.status === 'Emitida' || inv.status === 'Enviada'
                              ? 'bg-emerald-100 text-emerald-800'
                              : inv.status === 'Cancelada'
                              ? 'bg-slate-200 text-slate-600'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {inv.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-slate-800 whitespace-nowrap">
                        {formatBRL(inv.net_amount)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                        {!inv.transaction_id && inv.status !== 'Cancelada' && (
                          <button
                            onClick={() => launchInvoice(inv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sprout-light text-forest font-semibold hover:bg-sprout/40"
                            title="Lançar entrada no caixa"
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" />
                            Lançar
                          </button>
                        )}
                        <button
                          onClick={() => setPrintDoc({ docType: 'invoice', data: inv })}
                          className="p-1.5 text-slate-500 hover:text-forest"
                          title="Imprimir / PDF"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => openEditInvoice(inv)}
                          className="p-1.5 text-slate-500 hover:text-forest"
                          title="Editar"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => deleteInvoice(inv.id)}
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
      )}

      {/* Conteúdo Contratos */}
      {subTab === 'contracts' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {contracts.length === 0 ? (
            <div className="md:col-span-2 bg-white rounded-2xl border border-dashed border-emerald-200 p-8 text-center text-xs text-slate-500">
              Nenhum contrato cadastrado ainda. Clique em "Novo Contrato" para gerar a minuta padrão DATA Jr. / IFC.
            </div>
          ) : (
            contracts.map((c) => (
              <div
                key={c.id}
                className="bg-white rounded-2xl p-5 border border-emerald-100 shadow-sm space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-sprout-light text-forest">
                        {c.contract_number}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500">{c.status}</span>
                    </div>
                    <h4 className="font-bold text-slate-800 text-sm mt-2">{c.title}</h4>
                    <p className="text-xs text-slate-500">Contratante: {c.client_name}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setPrintDoc({ docType: 'contract', data: c })}
                      className="p-1.5 text-slate-500 hover:text-forest"
                      title="Gerar Minuta / Imprimir PDF"
                    >
                      <Printer className="w-4 h-4" />
                    </button>
                    <button onClick={() => openEditContract(c)} className="p-1.5 text-slate-400 hover:text-forest">
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button onClick={() => deleteContract(c.id)} className="p-1.5 text-slate-400 hover:text-red-600">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <p className="text-xs text-slate-600 line-clamp-2">{c.scope}</p>
                <div className="pt-2 border-t border-slate-100 flex flex-wrap justify-between items-center text-xs gap-2">
                  <span className="font-bold text-forest">{formatBRL(c.total_value)}</span>
                  <span className="text-[11px] text-slate-400">
                    {formatDateBR(c.start_date)} → {formatDateBR(c.end_date)}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Modal Nota Fiscal */}
      {invModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-slate-800">
                {editingInvId ? 'Editar Nota Fiscal' : 'Emitir / Registrar Nota Fiscal'}
              </h3>
              <button onClick={() => setInvModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={saveInvoice} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Número da Nota</label>
                  <input
                    type="text"
                    required
                    value={invForm.invoice_number}
                    onChange={(e) => setInvForm({ ...invForm, invoice_number: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Tipo</label>
                  <select
                    value={invForm.kind}
                    onChange={(e) => setInvForm({ ...invForm, kind: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option>Serviço / Projeto</option>
                    <option>Produto / Hardware Agro</option>
                    <option>Licença de Software</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Cliente / Tomador</label>
                  <input
                    type="text"
                    required
                    value={invForm.client_name}
                    onChange={(e) => setInvForm({ ...invForm, client_name: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">CPF / CNPJ do Cliente</label>
                  <input
                    type="text"
                    value={invForm.client_document}
                    onChange={(e) => setInvForm({ ...invForm, client_document: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">E-mail do Cliente</label>
                  <input
                    type="email"
                    value={invForm.client_email}
                    onChange={(e) => setInvForm({ ...invForm, client_email: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Projeto Vinculado</label>
                  <select
                    value={invForm.project_id}
                    onChange={(e) => setInvForm({ ...invForm, project_id: e.target.value })}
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
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">Discriminação do Produto / Serviço</label>
                <textarea
                  rows="2"
                  required
                  value={invForm.description}
                  onChange={(e) => setInvForm({ ...invForm, description: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Valor Bruto (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={invForm.gross_amount}
                    onChange={(e) => setInvForm({ ...invForm, gross_amount: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Impostos (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={invForm.tax_amount}
                    onChange={(e) => setInvForm({ ...invForm, tax_amount: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Emissão</label>
                  <input
                    type="date"
                    required
                    value={invForm.issue_date}
                    onChange={(e) => setInvForm({ ...invForm, issue_date: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">Status</label>
                <select
                  value={invForm.status}
                  onChange={(e) => setInvForm({ ...invForm, status: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                >
                  <option>Rascunho</option>
                  <option>Emitida</option>
                  <option>Enviada</option>
                  <option>Cancelada</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setInvModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-forest text-white font-semibold hover:bg-forest-dark"
                >
                  Salvar Nota Fiscal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Contrato */}
      {conModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-slate-800">
                {editingConId ? 'Editar Contrato' : 'Novo Contrato DATA Jr.'}
              </h3>
              <button onClick={() => setConModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={saveContract} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Nº Contrato</label>
                  <input
                    type="text"
                    required
                    value={conForm.contract_number}
                    onChange={(e) => setConForm({ ...conForm, contract_number: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Status</label>
                  <select
                    value={conForm.status}
                    onChange={(e) => setConForm({ ...conForm, status: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option>Rascunho</option>
                    <option>Em Revisão</option>
                    <option>Assinado</option>
                    <option>Encerrado</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">Título do Contrato</label>
                <input
                  type="text"
                  required
                  value={conForm.title}
                  onChange={(e) => setConForm({ ...conForm, title: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Contratante</label>
                  <input
                    type="text"
                    required
                    value={conForm.client_name}
                    onChange={(e) => setConForm({ ...conForm, client_name: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">CPF / CNPJ</label>
                  <input
                    type="text"
                    value={conForm.client_document}
                    onChange={(e) => setConForm({ ...conForm, client_document: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">Objeto / Escopo</label>
                <textarea
                  rows="2"
                  required
                  value={conForm.scope}
                  onChange={(e) => setConForm({ ...conForm, scope: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Valor Total (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={conForm.total_value}
                    onChange={(e) => setConForm({ ...conForm, total_value: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Condição de Pagamento</label>
                  <input
                    type="text"
                    value={conForm.payment_terms}
                    onChange={(e) => setConForm({ ...conForm, payment_terms: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Início</label>
                  <input
                    type="date"
                    value={conForm.start_date}
                    onChange={(e) => setConForm({ ...conForm, start_date: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Fim</label>
                  <input
                    type="date"
                    value={conForm.end_date}
                    onChange={(e) => setConForm({ ...conForm, end_date: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">Supervisor Técnico IFC</label>
                <input
                  type="text"
                  value={conForm.ifc_advisor}
                  onChange={(e) => setConForm({ ...conForm, ifc_advisor: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-forest text-white font-semibold hover:bg-forest-dark"
                >
                  Salvar Contrato
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
