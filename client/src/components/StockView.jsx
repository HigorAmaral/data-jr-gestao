import React, { useEffect, useState } from 'react';
import { showConfirm } from './UiDialogHost';
import {
  Boxes,
  Search,
  Plus,
  Minus,
  ShoppingCart,
  ExternalLink,
  Truck,
  Package,
  AlertTriangle,
  Wallet,
  Download,
  Check,
  Edit3,
  Trash2,
  X,
  CheckCircle2,
  Store,
  Copy,
} from 'lucide-react';
import { apiFetch, formatBRL, formatDateBR, getToken } from '../api';

const EMPTY_ITEM = {
  product_id: '',
  part_name: '',
  qty_required: 1,
  qty_in_stock: 1,
  unit: 'un',
  unit_cost: '',
  supplier: '',
  order_status: 'Em estoque',
  order_number: '',
  purchase_date: '',
  location: '',
  buy_url: '',
  notes: '',
};

export default function StockView() {
  const [items, setItems] = useState([]);
  const [products, setProducts] = useState([]);
  const [summary, setSummary] = useState({
    totalItems: 0,
    totalUnits: 0,
    pendingOrders: 0,
    totalStockValue: 0,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [viewMode, setViewMode] = useState('stock');
  const [shoppingCenter, setShoppingCenter] = useState({
    totalStores: 0,
    totalMissingItems: 0,
    totalEstimatedCost: 0,
    stores: [],
  });
  const [copiedStore, setCopiedStore] = useState('');
  const [feedback, setFeedback] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(EMPTY_ITEM);

  async function loadAll() {
    setLoading(true);
    try {
      const [stockRes, prodRes, shopRes] = await Promise.all([
        apiFetch('/api/products/stock'),
        apiFetch('/api/products'),
        apiFetch('/api/products/shopping-center'),
      ]);
      setItems(stockRes.items || []);
      setSummary(stockRes.summary || {});
      setProducts(prodRes.products || []);
      setShoppingCenter(shopRes || { totalStores: 0, totalMissingItems: 0, totalEstimatedCost: 0, stores: [] });
    } finally {
      setLoading(false);
    }
  }

  function handleCopyStoreList(store) {
    const lines = [
      `LISTA DE COMPRAS — ${store.supplier} (Est. ${formatBRL(store.totalCost)})`,
      ...store.items.map(
        (it) =>
          `• ${it.qty_to_buy} ${it.unit} x ${it.part_name}${it.product_name ? ` [${it.product_name}]` : ''} — Est. ${formatBRL(it.estimated_cost)}${it.buy_url ? ` (${it.buy_url})` : ''}`
      ),
    ];
    navigator.clipboard?.writeText(lines.join('\n'));
    setCopiedStore(store.supplier);
    setTimeout(() => setCopiedStore(''), 2500);
  }

  useEffect(() => {
    loadAll();
  }, []);

  function openNewModal() {
    setEditingItem(null);
    setForm({
      ...EMPTY_ITEM,
      product_id: products[0]?.id ? String(products[0].id) : '',
    });
    setModalOpen(true);
  }

  function openEditModal(item) {
    setEditingItem(item);
    setForm({
      product_id: String(item.product_id || ''),
      part_name: item.part_name,
      qty_required: item.qty_required,
      qty_in_stock: item.qty_in_stock,
      unit: item.unit || 'un',
      unit_cost: String(item.unit_cost || ''),
      supplier: item.supplier || '',
      order_status: item.order_status || '',
      order_number: item.order_number || '',
      purchase_date: item.purchase_date || '',
      location: item.location || '',
      buy_url: item.buy_url || '',
      notes: item.notes || '',
    });
    setModalOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setFeedback(null);
    const targetProdId = form.product_id || (products[0]?.id ? String(products[0].id) : '');
    if (!targetProdId) {
      setFeedback({ type: 'error', text: 'Cadastre pelo menos 1 produto antes de adicionar componentes.' });
      return;
    }

    const payload = {
      ...form,
      qty_required: Number(form.qty_required || 1),
      qty_in_stock: Number(form.qty_in_stock || 0),
      unit_cost: Number(form.unit_cost || 0),
    };

    if (editingItem) {
      await apiFetch(`/api/products/${editingItem.product_id}/parts/${editingItem.id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setFeedback({ type: 'success', text: `Componente "${form.part_name}" atualizado!` });
    } else {
      await apiFetch(`/api/products/${targetProdId}/parts`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setFeedback({ type: 'success', text: `Componente "${form.part_name}" adicionado ao estoque!` });
    }
    setModalOpen(false);
    await loadAll();
  }

  async function adjustStock(partId, delta) {
    await apiFetch(`/api/products/parts/${partId}/stock`, {
      method: 'PATCH',
      body: JSON.stringify({ delta }),
    });
    await loadAll();
  }

  async function markDelivered(item) {
    await apiFetch(`/api/products/parts/${item.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ order_status: 'Entregue' }),
    });
    setFeedback({ type: 'success', text: `Pedido de "${item.part_name}" marcado como Entregue!` });
    await loadAll();
  }

  async function handleDelete(item) {
    if (!(await showConfirm(`Remover "${item.part_name}" do estoque?`))) return;
    await apiFetch(`/api/products/${item.product_id}/parts/${item.id}`, {
      method: 'DELETE',
    });
    setFeedback({ type: 'success', text: `Componente "${item.part_name}" removido.` });
    await loadAll();
  }

  async function handleExportCsv() {
    const res = await fetch('/api/products/stock/export', {
      headers: { Authorization: `Bearer ${getToken()}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'datajr-estoque-hardware.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  const filtered = items.filter((item) => {
    const q = search.toLowerCase().trim();
    const matchesSearch =
      !q ||
      item.part_name.toLowerCase().includes(q) ||
      (item.supplier || '').toLowerCase().includes(q) ||
      (item.product_name || '').toLowerCase().includes(q) ||
      (item.order_number || '').toLowerCase().includes(q) ||
      (item.location || '').toLowerCase().includes(q) ||
      (item.notes || '').toLowerCase().includes(q);

    const st = String(item.order_status || '').toLowerCase();
    const isTransit = st.includes('aguard') || st.includes('process') || st.includes('transit');

    if (filter === 'transit') return matchesSearch && isTransit;
    if (filter === 'available') return matchesSearch && item.qty_in_stock > 0;
    if (filter === 'empty') return matchesSearch && item.qty_in_stock === 0;
    return matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Resumo do Estoque */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-emerald-100 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500">Componentes Cadastrados</span>
            <div className="p-2 rounded-xl bg-sprout-light text-forest">
              <Boxes className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-forest mt-2">{summary.totalItems}</p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-emerald-100 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500">Unidades Totais em Estoque</span>
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-2">{summary.totalUnits}</p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-emerald-100 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500">Pedidos em Trânsito / Processando</span>
            <div className="p-2 rounded-xl bg-amber-50 text-amber-700">
              <Truck className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-amber-700 mt-2">{summary.pendingOrders}</p>
        </div>

        <div className="bg-forest text-white rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs text-emerald-100">Valor Atual em Estoque</span>
            <div className="p-2 rounded-xl bg-white/10 text-sprout">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold mt-2">{formatBRL(summary.totalStockValue)}</p>
        </div>
      </div>

      {feedback && (
        <div
          className={`alert-card text-xs flex items-center gap-2.5 ${
            feedback.type === 'success' ? 'alert-success' : 'alert-error'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Filtros e Ações */}
      <div className="bg-white rounded-2xl p-4 border border-emerald-100 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar peça, loja, projeto ou pedido..."
              className="pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sprout w-64 max-w-full"
            />
          </div>

          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="text-xs rounded-xl border border-slate-200 px-3 py-2"
          >
            <option value="all">Todos os itens ({items.length})</option>
            <option value="available">Com saldo em estoque</option>
            <option value="transit">Em trânsito / Processando</option>
            <option value="empty">Estoque zerado</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="inline-flex rounded-xl border border-emerald-200 p-0.5 bg-[#F6F9F6]">
            <button
              onClick={() => setViewMode('stock')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                viewMode === 'stock' ? 'bg-forest text-white' : 'text-slate-600 hover:text-forest'
              }`}
            >
              Estoque Geral
            </button>
            <button
              onClick={() => setViewMode('shopping')}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                viewMode === 'shopping' ? 'bg-forest text-white' : 'text-slate-600 hover:text-forest'
              }`}
            >
              <Store className="w-3.5 h-3.5" />
              Central de Compras ({shoppingCenter.totalMissingItems || 0})
            </button>
          </div>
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
            Novo Componente
          </button>
        </div>
      </div>

      {/* Tabela Geral de Componentes OU Central de Compras por Loja */}
      {viewMode === 'shopping' ? (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl p-4 border border-emerald-100 shadow-sm flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <h3 className="font-bold text-slate-800 flex items-center gap-2 text-sm">
                <Store className="w-4 h-4 text-forest" />
                Central de Compras Agrupada por Loja / Fornecedor
              </h3>
              <p className="text-slate-500 mt-0.5">
                Componentes abaixo do necessário ou zerados agrupados para facilitar pedidos e reduzir fretes.
              </p>
            </div>
            <div className="flex items-center gap-4">
              <div>
                <span className="text-slate-500">Lojas: </span>
                <strong className="text-forest">{shoppingCenter.totalStores || 0}</strong>
              </div>
              <div>
                <span className="text-slate-500">Custo Estimado Total: </span>
                <strong className="text-forest">{formatBRL(shoppingCenter.totalEstimatedCost || 0)}</strong>
              </div>
            </div>
          </div>

          {(shoppingCenter.stores || []).length === 0 ? (
            <div className="bg-white rounded-2xl p-8 border border-emerald-100 text-center text-xs text-slate-500">
              Todos os componentes estão abastecidos no momento! Nenhuma compra pendente.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {shoppingCenter.stores.map((store) => (
                <div
                  key={store.supplier}
                  className="bg-white rounded-2xl border border-emerald-100 shadow-sm p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <h4 className="font-bold text-slate-800 text-sm">{store.supplier}</h4>
                      <p className="text-[11px] text-slate-500">
                        {store.items.length} item(ns) • Estimativa: {formatBRL(store.totalCost)}
                      </p>
                    </div>
                    <button
                      onClick={() => handleCopyStoreList(store)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-[#F6F9F6] text-forest hover:bg-sprout-light transition"
                    >
                      {copiedStore === store.supplier ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedStore === store.supplier ? 'Copiado!' : 'Copiar lista'}
                    </button>
                  </div>
                  <div className="space-y-2 text-xs">
                    {store.items.map((it) => (
                      <div
                        key={it.id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 truncate">{it.part_name}</p>
                          <p className="text-[11px] text-slate-500">
                            Comprar: <strong className="text-rose-600">{it.qty_to_buy} {it.unit}</strong> • Em estoque: {it.qty_in_stock}
                            {it.product_name ? ` • ${it.product_name}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-bold text-slate-700">{formatBRL(it.estimated_cost)}</span>
                          {it.buy_url && (
                            <a
                              href={it.buy_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sprout-light text-forest font-semibold hover:bg-sprout/40"
                            >
                              Comprar
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
      <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F6F9F6] text-slate-600 uppercase text-[11px]">
              <tr>
                <th className="px-4 py-3">Componente / Hardware</th>
                <th className="px-4 py-3">Projeto / Produto</th>
                <th className="px-4 py-3">Pedido / Status</th>
                <th className="px-3 py-3 text-center">Em Estoque</th>
                <th className="px-3 py-3 text-right">Custo Unit.</th>
                <th className="px-3 py-3 text-right">Total Estoque</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="7" className="px-4 py-8 text-center text-slate-400">
                    Carregando estoque de componentes...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-4 py-8 text-center text-slate-400">
                    Nenhum componente encontrado para o filtro selecionado.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const st = String(item.order_status || '').toLowerCase();
                  const isTransit = st.includes('aguard') || st.includes('process') || st.includes('transit');
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-800">{item.part_name}</p>
                        <p className="text-[11px] text-slate-500">
                          {item.supplier || 'Sem loja'}
                          {item.location ? ` • Local: ${item.location}` : ''}
                          {item.notes ? ` • ${item.notes}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2.5 py-0.5 rounded-full bg-sprout-light text-forest font-semibold text-[11px]">
                          {item.product_name || 'Geral'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.order_status ? (
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full font-semibold text-[10px] ${
                                isTransit
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {item.order_status}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                          {isTransit && (
                            <button
                              onClick={() => markDelivered(item)}
                              className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-forest text-white text-[10px] font-semibold hover:bg-forest-dark"
                              title="Marcar pedido como Entregue"
                            >
                              <Check className="w-3 h-3" />
                              Entregue
                            </button>
                          )}
                        </div>
                        {(item.order_number || item.purchase_date) && (
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {item.order_number ? `#${item.order_number}` : ''}
                            {item.purchase_date ? ` • ${formatDateBR(item.purchase_date)}` : ''}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => adjustStock(item.id, -1)}
                            className="p-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span
                            className={`min-w-[38px] text-center font-bold ${
                              item.qty_in_stock === 0 ? 'text-rose-600' : 'text-emerald-700'
                            }`}
                          >
                            {item.qty_in_stock} {item.unit}
                          </span>
                          <button
                            onClick={() => adjustStock(item.id, 1)}
                            className="p-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        {item.qty_in_stock === 0 && (
                          <p className="text-[10px] text-rose-600 text-center font-semibold mt-0.5 flex items-center justify-center gap-0.5">
                            <AlertTriangle className="w-3 h-3" />
                            Zerado
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap text-slate-600">
                        {formatBRL(item.unit_cost)}
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap font-bold text-slate-800">
                        {formatBRL(item.qty_in_stock * item.unit_cost)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                        {item.buy_url && (
                          <a
                            href={item.buy_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sprout-light text-forest font-semibold hover:bg-sprout/40"
                            title="Abrir link para comprar novamente"
                          >
                            <ShoppingCart className="w-3.5 h-3.5" />
                            Comprar
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        <button
                          onClick={() => openEditModal(item)}
                          className="p-1.5 text-slate-400 hover:text-forest"
                          title="Editar componente"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(item)}
                          className="p-1.5 text-slate-400 hover:text-red-600"
                          title="Excluir componente"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* Modal Adicionar / Editar Componente no Estoque */}
      {modalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-slate-800">
                {editingItem ? 'Editar Componente do Estoque' : 'Adicionar Componente ao Estoque'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-600 mb-1">Nome do Componente / Hardware</label>
                <input
                  type="text"
                  required
                  placeholder="Ex.: ESP32-C3 Super Mini, Sensor DHT22, Relé 5V..."
                  value={form.part_name}
                  onChange={(e) => setForm({ ...form, part_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>

              {!editingItem && (
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Produto / Projeto Vinculado</label>
                  <select
                    required
                    value={form.product_id}
                    onChange={(e) => setForm({ ...form, product_id: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Em Estoque</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={form.qty_in_stock}
                    onChange={(e) => setForm({ ...form, qty_in_stock: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Qtd p/ Receita</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={form.qty_required}
                    onChange={(e) => setForm({ ...form, qty_required: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Unidade</label>
                  <input
                    type="text"
                    placeholder="un, kit..."
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Custo Unit. (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.unit_cost}
                    onChange={(e) => setForm({ ...form, unit_cost: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Status do Pedido</label>
                  <select
                    value={form.order_status}
                    onChange={(e) => setForm({ ...form, order_status: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option>Em estoque</option>
                    <option>Entregue</option>
                    <option>Processando</option>
                    <option>Aguardando entrega</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Nº do Pedido</label>
                  <input
                    type="text"
                    value={form.order_number}
                    onChange={(e) => setForm({ ...form, order_number: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Data da Compra</label>
                  <input
                    type="date"
                    value={form.purchase_date}
                    onChange={(e) => setForm({ ...form, purchase_date: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Loja / Fornecedor</label>
                  <input
                    type="text"
                    placeholder="Ex.: AliExpress, Mercado Livre"
                    value={form.supplier}
                    onChange={(e) => setForm({ ...form, supplier: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Local de Armazenamento</label>
                  <input
                    type="text"
                    placeholder="Ex.: Caixa 2, Lab IFC..."
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">
                  Link para comprar novamente (URL)
                </label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={form.buy_url}
                  onChange={(e) => setForm({ ...form, buy_url: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">Especificação / Observações</label>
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
                  Salvar Componente
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
