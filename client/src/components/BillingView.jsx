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
  Handshake,
  Download,
  Copy,
  Check,
  Mail,
} from 'lucide-react';
import { apiFetch, formatBRL, formatDateBR } from '../api';

function buildQrMatrix(seedStr) {
  const size = 21;
  const grid = Array.from({ length: size }, () => Array(size).fill(false));
  const drawFinder = (r0, c0) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = border || inner;
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inFinder =
        (r < 8 && c < 8) || (r < 8 && c >= size - 8) || (r >= size - 8 && c < 8);
      if (inFinder) continue;
      hash ^= (r * 31 + c * 17) & 0xff;
      hash = Math.imul(hash, 16777619);
      grid[r][c] = (hash >>> 31) === 1;
    }
  }
  return grid;
}

function VerificationQrSvg({ value }) {
  const matrix = buildQrMatrix(String(value || 'DATAJR'));
  return (
    <svg viewBox="0 0 21 21" className="w-16 h-16 shrink-0" shapeRendering="crispEdges">
      <rect width="21" height="21" fill="#ffffff" />
      {matrix.map((row, r) =>
        row.map((on, c) =>
          on ? <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#0E4B1D" /> : null
        )
      )}
    </svg>
  );
}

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
  const [copiedKey, setCopiedKey] = useState(false);

  function getVerificationCode(d) {
    return `DJR-${String(d.issue_date || '2026').slice(0, 4)}-${String(d.id || 1).padStart(4, '0')}-${String(
      d.invoice_number || d.contract_number || 'DOC'
    )
      .replace(/[^A-Z0-9]/gi, '')
      .slice(-4)
      .toUpperCase()}`;
  }

  function downloadInvoiceXml(inv) {
    const code = getVerificationCode(inv);
    const esc = (s) =>
      String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<CompNfse xmlns="http://www.abrasf.org.br/nfse.xsd">
  <Nfse>
    <InfNfse>
      <Numero>${esc(inv.invoice_number)}</Numero>
      <CodigoVerificacao>${esc(code)}</CodigoVerificacao>
      <DataEmissao>${esc(inv.issue_date)}T00:00:00</DataEmissao>
      <Status>${esc(inv.status)}</Status>
      <PrestadorServico>
        <RazaoSocial>DATA Jr. - Desenvolvimento de Automacao e Tecnologia Agricola</RazaoSocial>
        <Instituicao>Instituto Federal Catarinense - Campus Araquari</Instituicao>
        <Email>ej.datajunior@gmail.com</Email>
      </PrestadorServico>
      <ParceiraIntermediadora>
        <RazaoSocial>ConsuPEJ - Consultoria Agropecuaria</RazaoSocial>
        <Cnpj>34935339000100</Cnpj>
      </ParceiraIntermediadora>
      <TomadorServico>
        <RazaoSocial>${esc(inv.client_name)}</RazaoSocial>
        <CpfCnpj>${esc(inv.client_document)}</CpfCnpj>
        <Email>${esc(inv.client_email)}</Email>
      </TomadorServico>
      <Servico>
        <Discriminacao>${esc(inv.description)}</Discriminacao>
        <Valores>
          <ValorServicos>${Number(inv.gross_amount || 0).toFixed(2)}</ValorServicos>
          <ValorIss>${Number(inv.tax_amount || 0).toFixed(2)}</ValorIss>
          <ValorLiquidoNfse>${Number(inv.net_amount || 0).toFixed(2)}</ValorLiquidoNfse>
        </Valores>
      </Servico>
    </InfNfse>
  </Nfse>
</CompNfse>`;
    const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${String(inv.invoice_number || 'nfse').replace(/[^a-z0-9_-]/gi, '_')}.xml`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function updateInvoiceStatus(inv, nextStatus) {
    try {
      const res = await apiFetch(`/api/billing/invoices/${inv.id}`, {
        method: 'PUT',
        body: JSON.stringify({ ...inv, status: nextStatus }),
      });
      setFeedback({ type: 'success', text: `Nota ${inv.invoice_number} atualizada para "${nextStatus}".` });
      if (printDoc?.docType === 'invoice' && printDoc.data?.id === inv.id) {
        setPrintDoc({ docType: 'invoice', data: res.invoice });
      }
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  function copyInvoiceSummary(inv) {
    const code = getVerificationCode(inv);
    const msg = [
      `NFS-e ${inv.invoice_number} — DATA Jr. (IFC Campus Araquari)`,
      `Cliente: ${inv.client_name}${inv.client_document ? ` (${inv.client_document})` : ''}`,
      `Emissão: ${formatDateBR(inv.issue_date)} | Status: ${inv.status}`,
      `Serviço: ${inv.description}`,
      `Valor Bruto: ${formatBRL(inv.gross_amount)} | Retenções: ${formatBRL(inv.tax_amount)} | Valor Líquido: ${formatBRL(inv.net_amount)}`,
      `Cód. Verificação: ${code}`,
    ].join('\n');
    navigator.clipboard?.writeText(msg);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2500);
  }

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
    const verificationCode = getVerificationCode(d);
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
            {isInvoice && (
              <>
                <button
                  onClick={() => copyInvoiceSummary(d)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl border border-emerald-200 bg-white text-forest hover:bg-[#F6F9F6]"
                >
                  {copiedKey ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copiedKey ? 'Copiado!' : 'Copiar Resumo'}
                </button>
                <button
                  onClick={() => downloadInvoiceXml(d)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl border border-emerald-200 bg-white text-forest hover:bg-[#F6F9F6]"
                >
                  <Download className="w-4 h-4" />
                  Baixar XML
                </button>
                {d.client_email && (
                  <a
                    href={`mailto:${encodeURIComponent(d.client_email)}?subject=${encodeURIComponent(
                      `Nota Fiscal ${d.invoice_number} — DATA Jr.`
                    )}&body=${encodeURIComponent(
                      `Olá ${d.client_name},\n\nSegue o resumo da Nota Fiscal ${d.invoice_number} emitida em ${formatDateBR(
                        d.issue_date
                      )} no valor líquido de ${formatBRL(d.net_amount)} (Código de Verificação: ${verificationCode}).\n\nAtenciosamente,\nDATA Jr. — IFC Campus Araquari`
                    )}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl border border-emerald-200 bg-white text-forest hover:bg-[#F6F9F6]"
                  >
                    <Mail className="w-4 h-4" />
                    Enviar E-mail
                  </a>
                )}
                {!d.transaction_id && d.status !== 'Cancelada' && (
                  <button
                    onClick={() => launchInvoice(d)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl bg-sprout text-forest-dark hover:brightness-95"
                  >
                    <ArrowUpRight className="w-4 h-4" />
                    Lançar no Caixa
                  </button>
                )}
              </>
            )}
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
          <div className="print-doc bg-white rounded-2xl border border-slate-300 shadow-sm max-w-4xl mx-auto text-xs text-slate-800 overflow-hidden">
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
                <span
                  className={`mt-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                    d.status === 'Cancelada'
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {d.status || 'Emitida'}
                </span>
                {d.transaction_id && (
                  <span className="mt-1 text-[9px] font-semibold text-forest">
                    ✓ Lançada no Caixa (#{d.transaction_id})
                  </span>
                )}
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
                <div className="p-1 rounded-lg border border-slate-200 bg-white shrink-0">
                  <VerificationQrSvg value={`${d.invoice_number}|${d.net_amount}|${verificationCode}`} />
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

              {/* Informações Complementares + Ações de Status + Canhoto */}
              <div className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/60 text-[11px] text-slate-600 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-slate-700 uppercase text-[10px]">Informações Complementares</p>
                  <div className="no-print flex items-center gap-1.5">
                    {d.status !== 'Emitida' && (
                      <button
                        onClick={() => updateInvoiceStatus(d, 'Emitida')}
                        className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-semibold text-[10px]"
                      >
                        Marcar Emitida
                      </button>
                    )}
                    {d.status !== 'Cancelada' && (
                      <button
                        onClick={() => updateInvoiceStatus(d, 'Cancelada')}
                        className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 font-semibold text-[10px]"
                      >
                        Cancelar NF
                      </button>
                    )}
                  </div>
                </div>
                <p>
                  {d.notes ||
                    'Associação sem fins lucrativos (Resolução IFC nº 63/2021). Receita integralmente revertida para custeio operacional, pesquisa e formação técnica dos membros da DATA Jr.'}
                </p>
              </div>

              <div className="print-avoid-break border-t-2 border-dashed border-slate-300 pt-3 mt-4">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end text-[10px] text-slate-500">
                  <div className="sm:col-span-6">
                    <p className="font-bold text-slate-700">
                      Recebemos de DATA Jr.{partnerMode ? ' / ConsuPEJ' : ''} os serviços constantes na {d.invoice_number}.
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
          <div className="print-doc bg-white rounded-2xl border border-emerald-100 shadow-sm p-6 sm:p-10 max-w-4xl mx-auto text-[12px] text-slate-800 space-y-4 leading-relaxed">
            {/* Cabeçalho idêntico ao documento oficial */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-slate-900 pb-3">
              <div className="flex items-center gap-3.5">
                {partnerMode && (
                  <div className="border-r border-slate-200 pr-3.5">
                    <p className="font-bold text-emerald-800 text-sm">ConsuPEJ - Consultoria Agropecuária</p>
                    <p className="text-[11px] text-slate-600">Instituto Federal Catarinense – Campus Araquari</p>
                    <p className="text-[11px] text-slate-600">Colégio Agrícola, BR 280, km 27 – Araquari, SC</p>
                    <p className="text-[11px] text-slate-600">consupej@gmail.com</p>
                  </div>
                )}
                <div className="flex items-center gap-2.5">
                  <img src="/logo-horizontal.png" alt="DATA Jr." className="h-9 object-contain" />
                  <div>
                    <p className="font-bold text-forest text-xs">DATA Jr. — Tecnologia Agrícola</p>
                    <p className="text-[10px] text-slate-500">IFC Campus Araquari • ej.datajunior@gmail.com</p>
                  </div>
                </div>
              </div>
              <div className="no-print text-right">
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-sprout-light text-forest font-bold text-[10px]">
                  {d.contract_number} • {d.status}
                </span>
              </div>
            </div>

            <div className="text-center py-1">
              <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                {partnerMode
                  ? 'CONTRATO COLABORATIVO DE PRESTAÇÃO DE SERVIÇOS'
                  : `CONTRATO DE PRESTAÇÃO DE SERVIÇOS TECNOLÓGICOS — ${d.contract_number}`}
              </h2>
              <p className="text-[11px] text-slate-500">{d.title}</p>
            </div>

            <div className="space-y-3 text-justify">
              <p>Pelo presente instrumento particular, celebram entre si as partes:</p>

              <p>
                <strong>CONTRATANTE:</strong> <strong>{d.client_name}</strong>
                {d.client_document ? `, inscrito(a) sob o CPF/CNPJ nº ${d.client_document}` : ''}
                {d.client_address ? `, residente e domiciliado(a) em ${d.client_address}` : ''}.
              </p>

              {partnerMode ? (
                <>
                  <p>
                    <strong>CONTRATADA 1: ConsuPEJ - Consultoria Agropecuária</strong>, associação civil sem fins lucrativos, com sede na sala C-211 no Bloco C do Instituto Federal Catarinense - Campus Araquari, localizado na Rodovia BR 280 - km 27, Araquari/SC, CEP: 89245-000, inscrita no CNPJ sob o nº <strong>34.935.339/0001-00</strong>, e-mail: consupej@gmail.com, neste ato representada por sua Presidência.
                  </p>
                  <p>
                    <strong>CONTRATADA 2: DATA Jr. — Desenvolvimento de Automação e Tecnologia Agrícola</strong>, Empresa Júnior vinculada ao Instituto Federal Catarinense - Campus Araquari, localizada na Rodovia BR 280 - km 27, Araquari/SC, CEP: 89245-000, e-mail: ej.datajunior@gmail.com, sob supervisão técnica de: <strong>{d.ifc_advisor}</strong>.
                  </p>
                </>
              ) : (
                <p>
                  <strong>CONTRATADA: DATA Jr. — Desenvolvimento de Automação e Tecnologia Agrícola</strong>, Empresa Júnior sem fins lucrativos vinculada ao Instituto Federal Catarinense (IFC – Campus Araquari), regida pela Resolução IFC nº 63/2021, sob supervisão de: <strong>{d.ifc_advisor}</strong>.
                </p>
              )}

              <p>
                As partes acima identificadas têm, entre si, justo e acertado o presente contrato, que se regerá pelas cláusulas seguintes e pelas condições descritas no mesmo.
              </p>

              <h3 className="font-bold text-center uppercase pt-2">CLÁUSULA PRIMEIRA - DISPOSIÇÕES INICIAIS</h3>
              <p>
                1.1. Declarando que possuem autorização legal para representar estas empresas e firmar este contrato de prestação de serviços, sob risco de sanções legais, os representantes legais concordam com o conteúdo deste documento, compreendem o seu significado e abrangência, e se comprometem, reciprocamente, a respeitar e fazer respeitar as condições estabelecidas no contrato, por eles mesmos e seus herdeiros ou sucessores, em qualquer situação.
              </p>
              <p>
                1.2. As CONTRATADAS prestarão os serviços constantes neste instrumento contratual sem qualquer exclusividade, desempenhando atividades para terceiros em geral, desde que não haja conflito de interesses com o pactuado no presente contrato. Da mesma forma, a CONTRATANTE poderá contratar outros profissionais ou empresas para prestar os serviços constantes no objeto deste contrato sem qualquer exclusividade, desde que não haja conflito de interesses.
              </p>

              <h3 className="font-bold text-center uppercase pt-2">CLÁUSULA SEGUNDA - DO OBJETO</h3>
              <p>
                2.1.{' '}
                {partnerMode
                  ? `Constitui-se objeto do presente contrato a prestação de serviços de intermediação entre a CONTRATANTE e a CONTRATADA 2, a ser executada pela CONTRATADA 1 (ConsuPEJ), e o desenvolvimento e entrega tecnológica pela CONTRATADA 2 (DATA Jr.) em favor da CONTRATANTE, conforme escopo: ${d.scope}`
                  : d.scope}
              </p>
              <p>
                2.2. As CONTRATADAS não têm a obrigação de realizar qualquer serviço diferente daqueles mencionados neste instrumento contratual, ainda que correlatos à execução do objeto principal, bem como não estão obrigadas a prestar serviços à pessoa diferente da CONTRATANTE, ainda que esta o solicite.
              </p>

              <h3 className="font-bold text-center uppercase pt-2">CLÁUSULA TERCEIRA - DA EXECUÇÃO DO SERVIÇO</h3>
              {partnerMode && (
                <>
                  <p>3.1. Os serviços da CONTRATADA 1 serão desenvolvidos por meio da intermediação entre a CONTRATANTE e a CONTRATADA 2.</p>
                  <p>3.2. O serviço da CONTRATADA 2 será iniciado após a finalização dos serviços da CONTRATADA 1, contemplando: levantamento e definição do local, desenvolvimento/montagem e programação da solução, configuração da plataforma de dados, instalação em campo, testes e entrega com orientação de uso à CONTRATANTE.</p>
                </>
              )}
              <p>
                3.3. A CONTRATADA 1 e a CONTRATADA 2 contarão com equipe que cuidará de todas as etapas do projeto mencionadas acima.
              </p>
              <p>
                3.4. Caso a CONTRATANTE deseje a realização de qualquer serviço ou etapa diferente daquelas mencionadas no âmbito deste contrato, deverá solicitar sua execução por meio de uma nova contratação e contraprestação pelo serviço ou por meio da formalização de aditivo contratual.
              </p>
              <p>
                3.5. A responsabilidade das CONTRATADAS se limita ao desenvolvimento dos serviços contratados através deste instrumento contratual.
              </p>

              <h3 className="font-bold text-center uppercase pt-2">CLÁUSULA QUARTA - DAS OBRIGAÇÕES DAS CONTRATADAS</h3>
              <p>Compete às CONTRATADAS, após a assinatura deste instrumento, as seguintes obrigações:</p>
              <p>4.1. Executar os serviços contratados dentro da boa técnica e dos costumes usuais em trabalhos do gênero, zelando pela boa qualidade das ações e serviços prestados.</p>
              <p>4.2. Observar as orientações da CONTRATANTE, desde que não sejam contrárias à boa prática, legislação aplicável, ética ou boa-fé, elaboradas com base no acompanhamento e supervisão.</p>
              <p>4.3. Cumprir com os prazos e demais compromissos estabelecidos no presente instrumento.</p>
              <p>4.4. Tomar todas as precauções e cuidado para garantir a segurança dos envolvidos na execução deste contrato e garantir, quando solicitado, o sigilo sobre dados, materiais, documentos, especificações técnicas ou comerciais da CONTRATANTE.</p>
              <p>4.5. Comunicar imediatamente ao representante da CONTRATANTE a ocorrência de qualquer impedimento à execução dos serviços.</p>
              <p>4.6. Corrigir e refazer, conforme o caso, por sua inteira conta e responsabilidade, os serviços em que se verificarem vícios, defeitos ou incorreções resultantes de sua execução.</p>
              <p>4.7. Emitir termo de quitação de pagamento quando solicitado pelo CONTRATANTE.</p>
              <p>4.8. Emitir Nota Fiscal de todos os pagamentos realizados em seu favor pela CONTRATANTE e entregá-las em tempo hábil.</p>

              <h3 className="font-bold text-center uppercase pt-2">CLÁUSULA QUINTA - DOS DIREITOS DAS CONTRATADAS</h3>
              <p>5.1. Na finalização da prestação de serviços, solicitar que a CONTRATANTE firme declaração de que o contrato está findo, sendo consideradas as obrigações da CONTRATADA integralmente quitadas a partir de então.</p>
              <p>5.2. Suspender, independentemente de notificação, a prestação dos serviços até o devido adimplemento, isenta de qualquer responsabilidade pelo atraso na entrega final do projeto na hipótese de atraso no repasse de recursos da CONTRATANTE.</p>

              <h3 className="font-bold text-center uppercase pt-2">CLÁUSULA SEXTA - DAS OBRIGAÇÕES DA CONTRATANTE</h3>
              <p>6.1. Não transferir a terceiros os direitos e obrigações acerca do(s) serviço(s) ajustado(s) por meio do presente contrato.</p>
              <p>6.2. Permitir ao pessoal técnico das CONTRATADAS livre acesso às instalações, documentos, informações e arquivos necessários para a prestação do(s) serviço(s).</p>
              <p>6.3. Enviar todas as informações, documentos e arquivos necessários para a execução do projeto dentro do tempo estabelecido.</p>
              <p>6.4. Os documentos e informações de caráter sigiloso deverão ser informados pela CONTRATANTE às CONTRATADAS assim que compartilhados.</p>
              <p>6.5. Remunerar as CONTRATADAS pelos serviços prestados nos termos estabelecidos, cumprindo fielmente os prazos e a forma definidos.</p>
              <p>6.6. Informar as CONTRATADAS sobre quaisquer alterações de seus horários e rotinas que venham a afetar o andamento das atividades, acrescendo-se os dias de atraso ao prazo final.</p>
              <p>6.7. Não copiar, ceder a terceiros ou distribuir, a qualquer tempo, informações sobre as atividades realizadas pelas CONTRATADAS, sem prévia autorização.</p>
              <p>6.8. Notificar por escrito à CONTRATADA 1 defeitos e irregularidades encontradas, em até 5 (cinco) dias da entrega de cada etapa, fixando prazo mínimo de 5 (cinco) dias úteis para correção.</p>
              <p>6.9. Quando solicitado, firmar declaração, em favor das CONTRATADAS, de que o contrato está findo.</p>
              <p>6.10. Em caso de atraso por falta de cooperação da CONTRATANTE, esta será responsável por eventuais novas despesas de materiais e serviços.</p>
              <p>6.11. Quando o escopo envolver telemetria móvel (GPRS/2G/4G), providenciar e custear o chip (cartão SIM) e o plano de dados móveis necessários, entregando-o até a data da instalação; as CONTRATADAS não respondem por falhas de cobertura ou bloqueio do plano da operadora.</p>

              <h3 className="font-bold text-center uppercase pt-2">CLÁUSULA SÉTIMA - DOS DIREITOS DA CONTRATANTE</h3>
              <p>7.1. Receber o serviço contratado dentro da boa técnica, dos costumes usuais em trabalhos do gênero e com qualidade.</p>
              <p>7.2. Ter suas orientações e opiniões observadas pelas CONTRATADAS, desde que não contrárias à boa prática, legislação aplicável, ética ou boa-fé.</p>
              <p>7.3. Receber as etapas do serviço dentro dos prazos acordados, ressalvadas as hipóteses previstas neste instrumento.</p>
              <p>7.4. Ter seus dados e documentos mantidos em sigilo quando solicitados.</p>
              <p>7.5. Ser comunicado imediatamente em caso de impedimento à execução dos serviços.</p>
              <p>7.6. Pedir pela correção de eventuais vícios ou incorreções resultantes da execução.</p>
              <p>7.7. Solicitar termo de quitação de pagamento às CONTRATADAS.</p>
              <p>7.8. Receber em tempo hábil as Notas Fiscais referentes aos pagamentos efetuados.</p>

              <h3 className="font-bold text-center uppercase pt-2">CLÁUSULA OITAVA - DO PRAZO</h3>
              <p>8.1. O contrato entra em vigor após sua assinatura e possui vigência até a data de entrega dos serviços contratados e a quitação do pagamento pelo serviço.</p>
              <p>
                8.2. O projeto realizado tem previsão de início em <strong>{formatDateBR(d.start_date)}</strong> e finalização em <strong>{formatDateBR(d.end_date)}</strong>.
              </p>
              <p>8.3. Os serviços poderão ter sua data de entrega prorrogada em caso fortuito, força maior ou atraso de validações pela CONTRATANTE (8.4).</p>

              <h3 className="font-bold text-center uppercase pt-2">CLÁUSULA NONA - DOS VALORES E FORMAS DE PAGAMENTO</h3>
              {partnerMode ? (
                <>
                  <p>9.1. A CONTRATADA 1 não cobra remuneração própria pela intermediação (R$ 0,00), atuando como recebedora do pagamento da CONTRATANTE e repassando-o integralmente à CONTRATADA 2.</p>
                  <p>
                    9.2. Pela execução dos serviços contratados, pagará a CONTRATANTE à CONTRATADA 1 o valor total de <strong>{formatBRL(d.total_value)}</strong> ({d.payment_terms}), valor este que será integralmente repassado à CONTRATADA 2.
                  </p>
                  <p>
                    9.2.1. O pagamento será realizado por depósito/transferência bancária ou PIX, na conta da CONTRATADA 1: <strong>Agência 0001, Conta 1300173-2, Instituição 403 - Cora SCD, titular ConsuPEJ - Consultoria Agropecuária</strong>, devendo apresentar o comprovante pelo e-mail consupej@gmail.com.
                  </p>
                  <p>9.2.2. A CONTRATADA 1 repassará à CONTRATADA 2 o valor integral recebido, sem qualquer desconto, em até 5 (cinco) dias úteis contados do recebimento, enviando o comprovante à CONTRATADA 2.</p>
                  <p>9.2.3. O pagamento feito pela CONTRATANTE à CONTRATADA 1 quita a obrigação perante a CONTRATADA 2 no valor correspondente.</p>
                </>
              ) : (
                <p>
                  9.1. Pela execução dos serviços contratados, pagará a CONTRATANTE à CONTRATADA o valor total de <strong>{formatBRL(d.total_value)}</strong> ({d.payment_terms}), mediante emissão de Nota Fiscal.
                </p>
              )}
              <p>9.4. O inadimplemento acarretará multa de 1,8% sobre a parcela não paga, além de juros moratórios de 1% ao mês pro rata die e atualização pelo IGP-M. Em caso de atraso injustificado das CONTRATADAS, haverá redução de 2% sobre o valor total do contrato (9.5).</p>

              <h3 className="font-bold text-center uppercase pt-2">CLÁUSULA DÉCIMA - DO USO DE IMAGEM</h3>
              <p>10.1. Fica permitida a divulgação pelas CONTRATADAS do nome da CONTRATANTE como cliente, bem como imagens, ilustrações e resultados do projeto desenvolvido, para fins acadêmicos e comerciais, sem ônus.</p>

              <h3 className="font-bold text-center uppercase pt-2">CLÁUSULA DÉCIMA PRIMEIRA - DA PROPRIEDADE INTELECTUAL</h3>
              <p>11.1. Estudos, projetos, relatórios e bancos de dados desenvolvidos ao longo da prestação dos serviços serão de propriedade intelectual exclusiva das CONTRATADAS, cabendo à CONTRATANTE o direito de uso sobre as entregas descritas na Cláusula Segunda.</p>

              <h3 className="font-bold text-center uppercase pt-2">CLÁUSULA DÉCIMA SEGUNDA - DO DESCUMPRIMENTO E RESCISÃO</h3>
              <p>12.1. O contrato poderá ser rescindido mediante prévia e motivada notificação por mora superior a 30 dias, desídia injustificada, atraso superior a 10 dias no repasse de informações pela CONTRATANTE ou descumprimento reiterado, incorrendo a parte culpada em multa compensatória de 10% (12.3) e aviso prévio de 30 dias (12.4). Em caso de rescisão bilateral, será firmado distrato nos termos do art. 472 do Código Civil (12.5).</p>

              <h3 className="font-bold text-center uppercase pt-2">CLÁUSULA DÉCIMA TERCEIRA - DA RESILIÇÃO</h3>
              <p>13.1. Qualquer das partes poderá resilir o contrato antes de finalizada a prestação mediante notificação escrita com aviso prévio de 30 (trinta) dias (13.2), sujeita à quitação das etapas cumpridas e multa de 10% nos termos dos itens 13.3 e 13.4.</p>

              <h3 className="font-bold text-center uppercase pt-2">CLÁUSULA DÉCIMA QUARTA - DAS DISPOSIÇÕES GERAIS</h3>
              <p>14.1. Aplicam-se as disposições do Código Civil Brasileiro (Lei nº 10.406/2002), constituindo o presente instrumento título executivo extrajudicial nos termos do art. 784 do Código de Processo Civil (Lei nº 13.105/2015) (14.2).</p>
              <p>14.3. As partes elegem o foro da Comarca da cidade de <strong>Araquari/SC</strong> como competente para dirimir quaisquer controvérsias.</p>
              <p>14.4. Não existe entre as partes vínculo empregatício, trabalhista, previdenciário ou societário (14.5 e 14.9), sendo vedada cessão sem prévia autorização escrita (14.10). Este instrumento representa o acordo integral entre as partes, assinado em 2 (duas) vias de igual teor e forma.</p>
            </div>

            <div className="print-avoid-break space-y-6 pt-4">
              <p className="text-right text-slate-700">
                Araquari, {formatDateBR(d.start_date) || '27/11/2026'}.
              </p>

              <div className={`grid grid-cols-1 ${partnerMode ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-6 pt-6 text-center`}>
                {partnerMode && (
                  <div className="border-t border-slate-500 pt-2">
                    <p className="font-bold text-emerald-800">ConsuPEJ - Consultoria Agropecuária</p>
                    <p className="text-slate-500 italic">Representante da CONTRATADA 1</p>
                  </div>
                )}
                <div className="border-t border-slate-500 pt-2">
                  <p className="font-bold text-forest">DATA Jr. — IFC Campus Araquari</p>
                  <p className="text-slate-500 italic">
                    {partnerMode ? 'Representante da CONTRATADA 2' : 'Representante da CONTRATADA'}
                  </p>
                </div>
                <div className="border-t border-slate-500 pt-2">
                  <p className="font-bold text-slate-800">{d.client_name}</p>
                  <p className="text-slate-500 italic">Representante da CONTRATANTE</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 text-xs text-slate-600">
                <div className="border-t border-slate-300 pt-2">
                  <p className="font-semibold text-slate-700">Testemunha 1:</p>
                  <p>CPF:</p>
                  <p>RG:</p>
                </div>
                <div className="border-t border-slate-300 pt-2">
                  <p className="font-semibold text-slate-700">Testemunha 2:</p>
                  <p>CPF:</p>
                  <p>RG:</p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-500">
                <span>INSTITUTO FEDERAL Catarinense — Campus Araquari</span>
                <span>Resolução IFC nº 63/2021 • Sistema DATA Jr.</span>
              </div>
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
                          onClick={() => downloadInvoiceXml(inv)}
                          className="p-1.5 text-slate-500 hover:text-forest"
                          title="Baixar XML Fiscal"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setPrintDoc({ docType: 'invoice', data: inv })}
                          className="p-1.5 text-slate-500 hover:text-forest"
                          title="Visualizar / Imprimir PDF"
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
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-medium text-slate-600">Impostos (R$)</label>
                    <div className="flex gap-1">
                      {[0, 2, 5].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => {
                            const g = Number(invForm.gross_amount || 0);
                            setInvForm({ ...invForm, tax_amount: ((g * pct) / 100).toFixed(2) });
                          }}
                          className="px-1.5 py-0.5 rounded bg-[#F6F9F6] border border-emerald-200 text-[10px] font-semibold text-forest hover:bg-sprout-light"
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  </div>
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

              <div className="rounded-xl bg-[#F6F9F6] border border-emerald-100 px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-slate-600 font-medium">Valor Líquido Calculado:</span>
                <span className="text-sm font-bold text-forest">
                  {formatBRL(Math.max(0, Number(invForm.gross_amount || 0) - Number(invForm.tax_amount || 0)))}
                </span>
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
