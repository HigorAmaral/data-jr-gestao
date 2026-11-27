import React, { useEffect, useState } from 'react';
import { showConfirm } from './UiDialogHost';
import {
  Sheet,
  Plus,
  RefreshCw,
  UploadCloud,
  DownloadCloud,
  Trash2,
  ExternalLink,
  CheckCircle2,
  Info,
  Eye,
  FileUp,
  Download,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { apiFetch, formatBRL, formatDateBR, getToken } from '../api';

export default function SheetsView({ year }) {
  const [status, setStatus] = useState({
    serviceAccountConfigured: false,
    serviceAccountEmail: null,
    connections: [],
  });
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    name: '',
    spreadsheet_url: '',
    sheet_name: 'Lançamentos',
    notes: '',
  });
  const [feedback, setFeedback] = useState(null);
  const [previewData, setPreviewData] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [csvFileState, setCsvFileState] = useState(null);

  async function loadStatus() {
    setLoading(true);
    try {
      const res = await apiFetch('/api/sheets/status');
      setStatus(res);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadStatus();
    const timer = setInterval(loadStatus, 60000);
    return () => clearInterval(timer);
  }, []);

  async function handleAddConnection(e) {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await apiFetch('/api/sheets/connections', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setForm({ name: '', spreadsheet_url: '', sheet_name: 'Lançamentos', notes: '' });
      if (res.initialSync && !res.initialSync.error) {
        const yrs = res.initialSync.years?.length ? ` • Exercício(s): ${res.initialSync.years.join(', ')}` : '';
        setFeedback({
          type: 'success',
          text: `Planilha conectada e sincronizada automaticamente! ${res.initialSync.imported} lançamento(s) importado(s)${yrs}.`,
        });
      } else {
        setFeedback({
          type: 'success',
          text: 'Planilha conectada! A sincronização automática continuará verificando atualizações.',
        });
      }
      await loadStatus();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handlePreview(conn) {
    setBusyId(conn.id);
    setFeedback(null);
    try {
      const res = await apiFetch(`/api/sheets/connections/${conn.id}/preview`, {
        method: 'POST',
      });
      setPreviewData({ sourceType: 'connection', connection: conn, connectionName: conn.name, ...res });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusyId(null);
    }
  }

  async function handleImport(conn) {
    setBusyId(conn.id);
    setFeedback(null);
    try {
      const res = await apiFetch(`/api/sheets/connections/${conn.id}/import`, {
        method: 'POST',
      });
      const yearsLabel = res.years?.length ? ` • Exercício(s): ${res.years.join(', ')}` : '';
      const extraTabs = [];
      if (res.stockSynced && (res.stockSynced.imported > 0 || res.stockSynced.updated > 0)) {
        extraTabs.push(`Estoque: ${res.stockSynced.imported} nova(s), ${res.stockSynced.updated} atualizada(s)`);
      }
      if (res.projectsSynced && (res.projectsSynced.imported > 0 || res.projectsSynced.updated > 0)) {
        extraTabs.push(`Projetos: ${res.projectsSynced.imported} novo(s), ${res.projectsSynced.updated} atualizado(s)`);
      }
      const extraStr = extraTabs.length ? ` • ${extraTabs.join(' | ')}` : '';
      setFeedback({
        type: 'success',
        text: `Importação concluída de "${conn.name}": ${res.imported} lançamento(s) adicionado(s)${yearsLabel}${extraStr}.`,
      });
      setPreviewData(null);
      await loadStatus();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusyId(null);
    }
  }

  async function handleSyncAll() {
    setSyncingAll(true);
    setFeedback(null);
    try {
      const res = await apiFetch('/api/sheets/sync-all', { method: 'POST' });
      const failed = (res.results || []).filter((r) => !r.ok);
      if (failed.length > 0) {
        setFeedback({
          type: 'error',
          text: `${res.totalImported} novo(s) lançamento(s) importado(s). Falha em: ${failed.map((f) => `${f.name} (${f.error})`).join('; ')}`,
        });
      } else {
        setFeedback({
          type: 'success',
          text: `Sincronização em lote concluída! ${res.totalImported} novo(s) lançamento(s) importado(s) de ${res.results.length} planilha(s).`,
        });
      }
      await loadStatus();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setSyncingAll(false);
    }
  }

  async function handleExport(conn) {
    setBusyId(conn.id);
    setFeedback(null);
    try {
      const res = await apiFetch(`/api/sheets/connections/${conn.id}/export`, {
        method: 'POST',
        body: JSON.stringify({ year }),
      });
      setFeedback({
        type: 'success',
        text: `${res.exportedCount} lançamentos de ${year} enviados para "${conn.name}" (aba ${conn.sheet_name}).`,
      });
      await loadStatus();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id) {
    if (!(await showConfirm('Desconectar esta planilha? Os lançamentos já importados permanecem no sistema.'))) return;
    await apiFetch(`/api/sheets/connections/${id}`, { method: 'DELETE' });
    if (previewData) setPreviewData(null);
    await loadStatus();
  }

  async function handleCsvUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    const csvText = await file.text();
    try {
      const res = await apiFetch('/api/sheets/import-csv', {
        method: 'POST',
        body: JSON.stringify({ csvText, fileName: file.name, previewOnly: true }),
      });
      setCsvFileState({ csvText, fileName: file.name });
      setPreviewData({
        sourceType: 'csv',
        connectionName: `Arquivo CSV: ${file.name}`,
        ...res,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      e.target.value = '';
    }
  }

  async function handleConfirmCsvImport() {
    if (!csvFileState) return;
    setBusyId('csv');
    try {
      const res = await apiFetch('/api/sheets/import-csv', {
        method: 'POST',
        body: JSON.stringify({ ...csvFileState, previewOnly: false }),
      });
      setFeedback({
        type: 'success',
        text: `CSV "${csvFileState.fileName}" importado: ${res.imported} lançamentos adicionados (${res.skipped} duplicados ignorados).`,
      });
      setPreviewData(null);
      setCsvFileState(null);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDownloadTemplate() {
    const res = await fetch('/api/sheets/template', {
      headers: { Authorization: `Bearer ${getToken()}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'modelo-gestao-financeira-datajr.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  const previewTotals = previewData?.preview?.reduce(
    (acc, row) => {
      if (row.type === 'entrada') acc.in += row.amount;
      else acc.out += row.amount;
      return acc;
    },
    { in: 0, out: 0 }
  );

  return (
    <div className="space-y-6">
      {/* Banner Principal */}
      <div className="bg-gradient-to-r from-[#0E4B1D] to-[#16682A] text-white rounded-2xl p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 max-w-2xl">
          <div className="p-2.5 rounded-xl bg-white/15 text-sprout shrink-0">
            <Sheet className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold text-sm flex flex-wrap items-center gap-2">
              <span>Integração Google Sheets</span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold bg-sprout/20 text-sprout border border-sprout/40 px-2.5 py-0.5 rounded-full">
                <span className="w-2 h-2 rounded-full bg-sprout animate-pulse" />
                Auto-Sync ativo (a cada {status.autoSyncIntervalMinutes || 5} min)
              </span>
            </h3>
            <p className="text-xs text-emerald-100 mt-1 leading-relaxed">
              As abas <strong>Lançamentos</strong>, <strong>Estoque (Produtos & Peças)</strong> e <strong>Projetos</strong> das planilhas conectadas são sincronizadas automaticamente ao conectar e a cada {status.autoSyncIntervalMinutes || 5} minutos.
              {status.lastAutoSyncAt && (
                <span className="block mt-0.5 text-emerald-100/90">
                  Última verificação automática: {new Date(status.lastAutoSyncAt).toLocaleString('pt-BR')}
                </span>
              )}
              {status.serviceAccountConfigured && (
                <span className="block mt-1 text-sprout font-semibold">
                  ✓ Conta de Serviço ativa ({status.serviceAccountEmail}) — leitura privada e escrita habilitadas.
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition"
          >
            <Download className="w-3.5 h-3.5" />
            Baixar Modelo CSV
          </button>
          {status.connections.length > 0 && (
            <button
              onClick={handleSyncAll}
              disabled={syncingAll}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-xl bg-sprout text-forest-dark hover:bg-sprout/90 transition disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingAll ? 'animate-spin' : ''}`} />
              {syncingAll ? 'Sincronizando...' : 'Sincronizar Todas'}
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`alert-card text-xs flex items-start gap-2.5 ${
            feedback.type === 'success' ? 'alert-success' : 'alert-error'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Coluna Esquerda: Conectar Link + Upload CSV */}
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm p-5">
            <h3 className="font-bold text-slate-800 text-sm mb-1 flex items-center gap-2">
              <Plus className="w-4 h-4 text-forest" />
              Conectar Planilha por Link
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Cole a URL da planilha no Google Sheets e o nome da aba.
            </p>

            <form onSubmit={handleAddConnection} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-600 mb-1">Nome de identificação</label>
                <input
                  type="text"
                  required
                  placeholder="Ex.: Gestão Financeira - DATA 2027"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-sprout"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">Link ou ID da Planilha</label>
                <input
                  type="text"
                  required
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  value={form.spreadsheet_url}
                  onChange={(e) => setForm({ ...form, spreadsheet_url: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-sprout"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">Nome da Aba (Sheet)</label>
                <input
                  type="text"
                  required
                  placeholder="Lançamentos"
                  value={form.sheet_name}
                  onChange={(e) => setForm({ ...form, sheet_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-sprout"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">Observações (opcional)</label>
                <input
                  type="text"
                  placeholder="Ex.: Planilha oficial da Diretoria Financeira"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-sprout"
                />
              </div>

              <button
                type="submit"
                className="w-full bg-forest hover:bg-forest-dark text-white font-semibold py-2.5 rounded-xl transition flex items-center justify-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Salvar Conexão
              </button>
            </form>
          </div>

          {/* Upload CSV direto (para planilhas privadas sem precisar abrir link) */}
          <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm p-5">
            <h3 className="font-bold text-slate-800 text-sm mb-1 flex items-center gap-2">
              <FileUp className="w-4 h-4 text-forest" />
              Importar CSV Baixado do Sheets
            </h3>
            <p className="text-xs text-slate-500 mb-3">
              Se a planilha for restrita no Drive, vá em <em>Arquivo → Fazer download → CSV</em> e envie aqui.
            </p>
            <label className="cursor-pointer flex flex-col items-center justify-center border-2 border-dashed border-emerald-200 hover:border-forest rounded-2xl p-4 text-center bg-[#F6F9F6] transition">
              <FileUp className="w-6 h-6 text-forest mb-1.5" />
              <span className="text-xs font-semibold text-forest">Selecionar arquivo .csv</span>
              <span className="text-[11px] text-slate-500 mt-0.5">Pré-visualização antes de gravar</span>
              <input type="file" accept=".csv,text/csv" onChange={handleCsvUpload} className="hidden" />
            </label>
          </div>
        </div>

        {/* Coluna Direita: Lista de Planilhas Conectadas */}
        <div className="lg:col-span-2 space-y-4">
          {loading ? (
            <div className="bg-white rounded-2xl p-6 text-sm text-slate-500 border border-emerald-100">
              Carregando conexões...
            </div>
          ) : status.connections.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center border border-dashed border-emerald-200">
              <Sheet className="w-10 h-10 text-forest/40 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">Nenhuma planilha conectada por link ainda</p>
              <p className="text-xs text-slate-500 mt-1">
                Conecte a URL da planilha ao lado ou envie um arquivo <code>.csv</code> exportado do Google Sheets.
              </p>
            </div>
          ) : (
            status.connections.map((conn) => (
              <div
                key={conn.id}
                className="bg-white rounded-2xl border border-emerald-100 shadow-sm p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-bold text-slate-800 text-sm">{conn.name}</h4>
                      <span className="text-[11px] font-semibold bg-sprout-light text-forest px-2.5 py-0.5 rounded-full">
                        Aba: {conn.sheet_name}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5 font-mono truncate max-w-md">
                      ID: {conn.spreadsheet_id}
                    </p>
                    {conn.notes && <p className="text-xs text-slate-600 mt-1">{conn.notes}</p>}
                  </div>

                  <div className="flex items-center gap-2">
                    {conn.spreadsheet_url && (
                      <a
                        href={conn.spreadsheet_url}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:text-forest"
                        title="Abrir no Google Sheets"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    )}
                    <button
                      onClick={() => handleDelete(conn.id)}
                      className="p-2 rounded-xl border border-slate-200 text-slate-400 hover:text-red-600"
                      title="Remover conexão"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
                  <span className="text-[11px] text-slate-500">
                    {conn.last_synced_at
                      ? `Última sincronização: ${new Date(conn.last_synced_at).toLocaleString('pt-BR')}`
                      : 'Nunca sincronizada'}
                  </span>

                  <div className="flex flex-wrap gap-2">
                    <button
                      disabled={busyId === conn.id}
                      onClick={() => handlePreview(conn)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Pré-visualizar
                    </button>
                    <button
                      disabled={busyId === conn.id}
                      onClick={() => handleImport(conn)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-1.5 rounded-xl bg-forest text-white hover:bg-forest-dark disabled:opacity-50"
                    >
                      {busyId === conn.id ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <DownloadCloud className="w-3.5 h-3.5" />
                      )}
                      Importar
                    </button>
                    <button
                      disabled={busyId === conn.id}
                      onClick={() => handleExport(conn)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl bg-sprout-light text-forest hover:bg-sprout/30 disabled:opacity-50"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      Enviar ({year})
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}

          {/* Guia retrátil de Service Account */}
          <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm overflow-hidden">
            <button
              onClick={() => setGuideOpen(!guideOpen)}
              className="w-full px-5 py-3.5 flex items-center justify-between text-xs font-semibold text-slate-700 hover:bg-[#F6F9F6]"
            >
              <span>Como habilitar escrita automática e planilhas privadas (Google Service Account)</span>
              {guideOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {guideOpen && (
              <div className="px-5 pb-4 text-xs text-slate-600 space-y-2 border-t border-slate-100 pt-3">
                <p>1. No Google Cloud Console, ative a <strong>Google Sheets API</strong> e crie uma Conta de Serviço (JSON).</p>
                <p>2. No Fabroku (ou arquivo <code>.env</code>), defina a variável <code>GOOGLE_SERVICE_ACCOUNT_JSON</code> com o conteúdo JSON da chave.</p>
                <p>3. Compartilhe suas planilhas no Google Drive com o e-mail <code>client_email</code> da conta de serviço como <strong>Editor</strong>.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Preview da Planilha / CSV */}
      {previewData && (
        <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="font-bold text-sm text-slate-800">
                Pré-visualização: {previewData.connectionName}
              </h4>
              <p className="text-xs text-slate-500">
                {previewData.detectedCount} lançamentos válidos • Entradas:{' '}
                <strong className="text-emerald-700">{formatBRL(previewTotals?.in)}</strong> • Saídas:{' '}
                <strong className="text-rose-700">{formatBRL(previewTotals?.out)}</strong>
              </p>
              {previewData.mappingInfo?.fields && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  <span className="text-[10px] font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                    Cabeçalho: Linha {previewData.mappingInfo.headerRow}
                  </span>
                  {Object.entries(previewData.mappingInfo.fields)
                    .filter(([, col]) => Boolean(col))
                    .map(([field, col]) => (
                      <span
                        key={field}
                        className="text-[10px] bg-sprout-light text-forest px-2 py-0.5 rounded-full font-medium"
                      >
                        <strong>{field}:</strong> {col}
                      </span>
                    ))}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              {previewData.sourceType === 'csv' ? (
                <button
                  onClick={handleConfirmCsvImport}
                  disabled={busyId === 'csv'}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-xl bg-forest text-white hover:bg-forest-dark"
                >
                  <DownloadCloud className="w-3.5 h-3.5" />
                  Confirmar Importação
                </button>
              ) : (
                <button
                  onClick={() => handleImport(previewData.connection)}
                  disabled={busyId === previewData.connection?.id}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-xl bg-forest text-white hover:bg-forest-dark"
                >
                  <DownloadCloud className="w-3.5 h-3.5" />
                  Confirmar Importação
                </button>
              )}
              <button
                onClick={() => setPreviewData(null)}
                className="text-xs px-3 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
              >
                Fechar
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6F9F6] text-slate-600 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-2.5">Data</th>
                  <th className="px-4 py-2.5">Descrição</th>
                  <th className="px-4 py-2.5">Categoria</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {previewData.preview.map((row, idx) => (
                  <tr key={idx}>
                    <td className="px-4 py-2.5 whitespace-nowrap">{formatDateBR(row.tx_date)}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-800">{row.description}</td>
                    <td className="px-4 py-2.5">{row.category}</td>
                    <td className="px-4 py-2.5">{row.status}</td>
                    <td
                      className={`px-4 py-2.5 text-right font-bold whitespace-nowrap ${
                        row.type === 'entrada' ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {row.type === 'entrada' ? '+ ' : '- '}
                      {formatBRL(row.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
