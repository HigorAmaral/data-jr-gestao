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
  Building2,
  QrCode,
  Handshake,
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
  const [partnerMode, setPartnerMode] = useState(true);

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
    const verificationCode = `DJR-${String(d.issue_date || '2026').slice(0, 4)}-${String(d.id || 1).padStart(4, '0')}-${String(d.invoice_number || d.contract_number || 'DOC').replace(/[^A-Z0-9]/gi, '').slice(-4).toUpperCase()}`;
    const competence = d.issue_date && d.issue_date.length >= 7 ? `${d.issue_date.slice(5, 7)}/${d.issue_date.slice(0, 4)}` : '11/2026';

    return (
      <div className="space-y-4">
        <div className="no-print flex flex-wrap items-center justify-between gap-2">
          <button
            onClick={() => setPrintDoc(null)}
            className="text-xs font-semibold px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          >
            ← Voltar para {isInvoice ? 'Notas Fiscais' : 'Contratos'}
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setPartnerMode((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-xl border transition ${
                partnerMode
                  ? 'bg-sprout-light border-emerald-200 text-forest'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
              title="Alternar exibição da parceira intermediadora ConsuPEJ"
            >
              <Handshake className="w-4 h-4" />
              {partnerMode ? 'Com Parceira ConsuPEJ ✓' : 'Direto (Sem Parceira)'}
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-xl bg-forest text-white hover:bg-forest-dark"
            >
              <Printer className="w-4 h-4" />
              Imprimir / Salvar PDF
            </button>
          </div>
        </div>

        {isInvoice ? (
          <div className="bg-white rounded-2xl border border-slate-300 shadow-sm max-w-4xl mx-auto text-xs text-slate-800 overflow-hidden">
            {/* Cabeçalho Oficial DANFSe / NFS-e */}
            <div className="grid grid-cols-1 md:grid-cols-12 border-b-2 border-forest">
              <div className="md:col-span-6 p-5 flex items-center gap-3.5 border-b md:border-b-0 md:border-r border-slate-200">
                <img src="/logo-horizontal.png" alt="DATA Jr." className="h-11 object-contain shrink-0" />
                <div className="min-w-0">
                  <p className="font-extrabold text-forest text-sm leading-tight">
                    DATA Jr. — Tecnologia e Automação Agrícola
                  </p>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Instituto Federal Catarinense (IFC) — Campus Araquari
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Rodovia BR-280, km 27 • CEP 89245-000 • Araquari/SC
                  </p>
                  <p className="text-[10px] text-slate-500">ej.datajunior@gmail.com</p>
                </div>
              </div>

              <div className="md:col-span-3 p-4 bg-[#F6F9F6] flex flex-col justify-center items-center text-center border-b md:border-b-0 md:border-r border-slate-200">
                <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500">
                  Documento Fiscal de Serviços
                </span>
                <p className="text-sm font-extrabold text-forest mt-0.5">NFS-e / DANFSe</p>
                <span className="mt-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                  {d.status || 'Emitida'}
                </span>
              </div>

              <div className="md:col-span-3 p-4 flex items-center justify-between gap-2 bg-slate-50">
                <div className="space-y-1">
                  <div>
                    <p className="text-[9px] uppercase font-bold text-slate-400">Número da Nota</p>
                    <p className="font-mono font-extrabold text-sm text-forest">{d.invoice_number}</p>
                  </div>
                  <div>
                    <p className="text-[9px] uppercase font-bold text-slate-400">Emissão / Competência</p>
                    <p className="font-semibold text-[11px]">
                      {formatDateBR(d.issue_date)} • {competence}
                    </p>
                  </div>
                  <div>
                    <p className="text-[9px] uppercase font-bold text-slate-400">Cód. Verificação</p>
                    <p className="font-mono text-[10px] font-bold text-slate-700">{verificationCode}</p>
                  </div>
                </div>
                <div className="p-1.5 rounded-lg border border-slate-200 bg-white shrink-0">
                  <QrCode className="w-10 h-10 text-forest" />
                </div>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              {/* Quadro Prestador & Parceira */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 p-3.5 bg-[#F6F9F6]/60">
                  <p className="text-[10px] uppercase tracking-wide font-bold text-forest mb-1.5 flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5" />
                    Prestador Técnico Executor
                  </p>
                  <p className="font-bold text-slate-800">
                    DATA Jr. — Desenvolvimento de Automação e Tecnologia Agrícola
                  </p>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Natureza: Associação Civil sem Fins Lucrativos (Resolução IFC nº 63/2021)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Município da Prestação: Araquari / SC • Operação: {d.kind}
                  </p>
                </div>

                {partnerMode ? (
                  <div className="rounded-xl border border-emerald-200 p-3.5 bg-emerald-50/40">
                    <p className="text-[10px] uppercase tracking-wide font-bold text-forest mb-1.5 flex items-center gap-1">
                      <Handshake className="w-3.5 h-3.5" />
                      Empresa Júnior Parceira / Intermediadora
                    </p>
                    <p className="font-bold text-slate-800">ConsuPEJ — Consultoria Agropecuária</p>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      CNPJ: 34.935.339/0001-00 • Sala C-211, Bloco C — IFC Araquari
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Banco 403 (Cora SCD) • Ag. 0001 • Conta 1300173-2 • consupej@gmail.com
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 p-3.5 bg-slate-50">
                    <p className="text-[10px] uppercase tracking-wide font-bold text-slate-500 mb-1.5">
                      Vinculação / Projeto
                    </p>
                    <p className="font-bold text-slate-800">{d.project_name || 'Faturamento Direto DATA Jr.'}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Supervisão técnica institucional • IFC Campus Araquari
                    </p>
                  </div>
                )}
              </div>

              {/* Quadro Tomador do Serviço */}
              <div className="rounded-xl border border-slate-200 p-3.5">
                <p className="text-[10px] uppercase tracking-wide font-bold text-slate-400 mb-1.5">
                  Tomador do Serviço (Cliente / Contratante)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <div>
                    <span className="text-slate-400 text-[10px] block">Nome / Razão Social</span>
                    <strong className="text-slate-900">{d.client_name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[10px] block">CPF / CNPJ</span>
                    <span className="font-mono font-medium text-slate-700">
                      {d.client_document || 'Não informado'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[10px] block">E-mail / Projeto</span>
                    <span className="text-slate-700">
                      {d.client_email || '—'} {d.project_name ? `• ${d.project_name}` : ''}
                    </span>
                  </div>
                </div>
              </div>

              {/* Tabela de Discriminação dos Serviços */}
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-forest text-white text-[10px] uppercase">
                    <tr>
                      <th className="px-3.5 py-2.5 w-16">Item</th>
                      <th className="px-3.5 py-2.5">Discriminação dos Serviços / Produtos Tecnológicos</th>
                      <th className="px-3.5 py-2.5 text-center w-16">Qtd</th>
                      <th className="px-3.5 py-2.5 text-right w-32">Valor Unit.</th>
                      <th className="px-3.5 py-2.5 text-right w-32">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-slate-100">
                      <td className="px-3.5 py-3 font-mono text-slate-500 align-top">001</td>
                      <td className="px-3.5 py-3 whitespace-pre-line text-slate-800 leading-relaxed">
                        {d.description}
                      </td>
                      <td className="px-3.5 py-3 text-center align-top">1,00</td>
                      <td className="px-3.5 py-3 text-right align-top">{formatBRL(d.gross_amount)}</td>
                      <td className="px-3.5 py-3 text-right font-bold align-top">{formatBRL(d.gross_amount)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Quadro Tributação & Totais */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Valor Bruto Serviços</span>
                  <p className="text-sm font-bold text-slate-800 mt-0.5">{formatBRL(d.gross_amount)}</p>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Deduções / Descontos</span>
                  <p className="text-sm font-bold text-slate-600 mt-0.5">{formatBRL(0)}</p>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-amber-50/50">
                  <span className="text-[10px] uppercase font-bold text-amber-700">ISS / Retenções</span>
                  <p className="text-sm font-bold text-amber-800 mt-0.5">- {formatBRL(d.tax_amount)}</p>
                </div>
                <div className="p-3 rounded-xl bg-forest text-white">
                  <span className="text-[10px] uppercase font-bold text-emerald-100">Valor Líquido da NF</span>
                  <p className="text-base font-extrabold mt-0.5">{formatBRL(d.net_amount)}</p>
                </div>
              </div>

              {/* Informações Complementares + Canhoto */}
              <div className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/60 text-[11px] text-slate-600 space-y-1">
                <p className="font-bold text-slate-700 uppercase text-[10px]">Informações Complementares</p>
                <p>
                  {d.notes ||
                    'Associação sem fins lucrativos (Resolução IFC nº 63/2021). Receita integralmente revertida para custeio operacional, pesquisa e formação técnica dos membros da DATA Jr.'}
                </p>
              </div>

              <div className="border-t-2 border-dashed border-slate-300 pt-3 mt-4">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end text-[10px] text-slate-500">
                  <div className="sm:col-span-6">
                    <p className="font-bold text-slate-700">
                      Recebemos de DATA Jr. / ConsuPEJ os serviços constantes na {d.invoice_number}.
                    </p>
                    <p className="mt-4 border-b border-slate-400 pb-0.5">Data do Recebimento: ____/____/________</p>
                  </div>
                  <div className="sm:col-span-6">
                    <p className="mt-7 border-b border-slate-400 pb-0.5 text-center">
                      Identificação e Assinatura do Tomador ({d.client_name})
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm p-6 sm:p-10 max-w-4xl mx-auto text-xs text-slate-700 space-y-6">
            {/* Cabeçalho Institucional Contrato */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <img src="/logo-horizontal.png" alt="DATA Jr." className="h-10 object-contain" />
                <div>
                  <p className="font-bold text-forest">
                    DATA Jr. — Desenvolvimento de Automação e Tecnologia Agrícola
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Instituto Federal Catarinense – Campus Araquari • Rodovia BR-280, km 27 • ej.datajunior@gmail.com
                  </p>
                  {partnerMode && (
                    <p className="text-[11px] text-emerald-700 font-semibold">
                      Parceira Intermediadora: ConsuPEJ – Consultoria Agropecuária (CNPJ 34.935.339/0001-00)
                    </p>
                  )}
                </div>
              </div>
              <div className="text-right">
                <span className="inline-block px-3 py-1 rounded-full bg-sprout-light text-forest font-bold uppercase text-[11px]">
                  Contrato {d.contract_number}
                </span>
                <p className="text-[11px] text-slate-500 mt-1">Status: {d.status}</p>
              </div>
            </div>

            <div className="text-center">
              <h2 className="text-base font-bold text-slate-900 uppercase tracking-wide">
                {partnerMode
                  ? 'CONTRATO COLABORATIVO DE PRESTAÇÃO DE SERVIÇOS'
                  : `CONTRATO DE PRESTAÇÃO DE SERVIÇOS TECNOLÓGICOS — ${d.contract_number}`}
              </h2>
              <p className="text-slate-500 mt-0.5">{d.title}</p>
            </div>

            <div className="space-y-3 leading-relaxed text-justify">
              <p>Pelo presente instrumento particular, celebram entre si as partes:</p>
              <p>
                <strong>CONTRATANTE:</strong> {d.client_name}
                {d.client_document ? `, inscrito(a) no CPF/CNPJ sob nº ${d.client_document}` : ''}
                {d.client_address ? `, residente/sediado(a) em ${d.client_address}` : ''}.
              </p>

              {partnerMode ? (
                <>
                  <p>
                    <strong>CONTRATADA 1 (Intermediadora):</strong>{' '}
                    <strong>ConsuPEJ - Consultoria Agropecuária</strong>, associação civil sem fins lucrativos, com sede na sala C-211 no Bloco C do Instituto Federal Catarinense - Campus Araquari, Rodovia BR 280 - km 27, Araquari/SC, CEP 89245-000, inscrita no CNPJ sob o nº <strong>34.935.339/0001-00</strong>, e-mail: consupej@gmail.com.
                  </p>
                  <p>
                    <strong>CONTRATADA 2 (Executora Técnica):</strong>{' '}
                    <strong>DATA Jr. — Desenvolvimento de Automação e Tecnologia Agrícola</strong>, Empresa Júnior vinculada ao Instituto Federal Catarinense (IFC – Campus Araquari), regida pela Resolução IFC nº 63/2021, e-mail: ej.datajunior@gmail.com, sob supervisão técnica de: <strong>{d.ifc_advisor}</strong>.
                  </p>
                </>
              ) : (
                <p>
                  <strong>CONTRATADA:</strong>{' '}
                  <strong>DATA Jr. — Desenvolvimento de Automação e Tecnologia Agrícola</strong>, Empresa Júnior sem fins lucrativos vinculada ao Instituto Federal Catarinense (IFC – Campus Araquari), regida pela Resolução IFC nº 63/2021, sob supervisão de: <strong>{d.ifc_advisor}</strong>.
                </p>
              )}

              <p>
                <strong>CLÁUSULA PRIMEIRA — DISPOSIÇÕES INICIAIS:</strong> As partes declaram possuir capacidade jurídica para firmar o presente instrumento, comprometendo-se reciprocamente a respeitar suas cláusulas sem exclusividade, desde que não haja conflito de interesses.
              </p>

              <p>
                <strong>CLÁUSULA SEGUNDA — DO OBJETO:</strong>{' '}
                {partnerMode
                  ? `Constitui objeto a intermediação pela CONTRATADA 1 (ConsuPEJ) e o desenvolvimento, configuração e entrega pela CONTRATADA 2 (DATA Jr.) do seguinte escopo: ${d.scope}`
                  : d.scope}
              </p>

              <p>
                <strong>CLÁUSULA TERCEIRA — DA EXECUÇÃO E OBRIGAÇÕES:</strong> Os serviços serão executados dentro da boa técnica e normas vigentes, incluindo levantamento de campo, desenvolvimento/montagem do sistema, configuração da plataforma de dados, instalação e testes de entrega com orientação ao CONTRATANTE. Caso aplicável chip SIM e plano de dados móveis para telemetria, o fornecimento e manutenção da franquia incumbem à CONTRATANTE.
              </p>

              <p>
                <strong>CLÁUSULA QUARTA — DO PRAZO E VIGÊNCIA:</strong> O contrato entra em vigor na data de sua assinatura, com previsão de execução entre <strong>{formatDateBR(d.start_date)}</strong> e <strong>{formatDateBR(d.end_date)}</strong>, podendo ser prorrogado por acordo entre as partes ou atraso no fornecimento de acessos/materiais pela CONTRATANTE.
              </p>

              <p>
                <strong>CLÁUSULA QUINTA — DOS VALORES, REPASSE E FORMA DE PAGAMENTO:</strong>{' '}
                {partnerMode
                  ? `Pela execução dos serviços, a CONTRATANTE pagará o valor total de ${formatBRL(d.total_value)} (${d.payment_terms}) na conta da CONTRATADA 1 (Banco 403 Cora SCD • Ag. 0001 • Conta 1300173-2 • Titular ConsuPEJ - Consultoria Agropecuária), que atuará sem remuneração própria de intermediação (R$ 0,00) e repassará integralmente o valor à CONTRATADA 2 (DATA Jr.) em até 5 dias úteis, mediante emissão de Nota Fiscal. O inadimplemento acarretará multa de 1,8% e juros de 1% ao mês.`
                  : `Pela execução dos serviços, a CONTRATANTE pagará diretamente à conta institucional da CONTRATADA o valor total de ${formatBRL(d.total_value)} (${d.payment_terms}), mediante emissão de Nota Fiscal.`}
              </p>

              <p>
                <strong>CLÁUSULA SEXTA — PROPRIEDADE INTELECTUAL E USO DE IMAGEM:</strong> Estudos, códigos-fonte base, relatórios e arquiteturas desenvolvidas permanecem sob propriedade intelectual das CONTRATADAS, garantindo-se à CONTRATANTE o pleno uso das entregas contratadas, bem como autorizada a divulgação institucional/acadêmica do projeto pela EJ.
              </p>

              <p>
                <strong>CLÁUSULA SÉTIMA — RESCISÃO E FORO:</strong> Eventual rescisão imotivada exigirá aviso prévio de 30 (trinta) dias e multa compensatória de 10% sobre o saldo contratual. As partes elegem o foro da Comarca de <strong>Araquari/SC</strong> (título executivo extrajudicial, art. 784 do CPC) para dirimir quaisquer controvérsias.
              </p>
            </div>

            <p className="text-right text-slate-600 pt-2">
              Araquari/SC, {formatDateBR(d.start_date) || '27/11/2026'}.
            </p>

            <div className={`grid grid-cols-1 ${partnerMode ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-6 pt-8 text-center`}>
              <div className="border-t border-slate-400 pt-2">
                <p className="font-bold text-slate-800">{d.client_name}</p>
                <p className="text-slate-500">Contratante</p>
              </div>
              {partnerMode && (
                <div className="border-t border-slate-400 pt-2">
                  <p className="font-bold text-forest">ConsuPEJ — Consultoria Agropecuária</p>
                  <p className="text-slate-500">Contratada 1 (Intermediadora)</p>
                </div>
              )}
              <div className="border-t border-slate-400 pt-2">
                <p className="font-bold text-forest">DATA Jr. — IFC Campus Araquari</p>
                <p className="text-slate-500">{partnerMode ? 'Contratada 2 (Executora)' : 'Contratada'}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-6 text-xs text-slate-500">
              <div className="border-t border-slate-300 pt-2">
                <p className="font-semibold text-slate-700">Testemunha 1</p>
                <p>Nome / CPF / RG:</p>
              </div>
              <div className="border-t border-slate-300 pt-2">
                <p className="font-semibold text-slate-700">Testemunha 2</p>
                <p>Nome / CPF / RG:</p>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 text-[11px] text-slate-400 text-center">
              Documento gerado pelo Sistema de Gestão DATA Jr. • Conformidade Resolução IFC nº 63/2021
            </div>
          </div>
        )}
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
