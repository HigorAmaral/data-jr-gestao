import React, { useEffect, useState } from 'react';
import { showConfirm } from './UiDialogHost';
import {
  Cpu,
  Plus,
  ExternalLink,
  Edit3,
  Trash2,
  X,
  PackageCheck,
  AlertTriangle,
  Minus,
  ShoppingCart,
  ClipboardCopy,
  CheckCircle2,
  Hammer,
  ListChecks,
} from 'lucide-react';
import { apiFetch, formatBRL } from '../api';

const EMPTY_PRODUCT = {
  name: '',
  category: 'Estação / IoT Agro',
  description: '',
  sale_price: '',
  status: 'Em desenvolvimento',
  assembly_steps: '',
};

const EMPTY_PART = {
  part_name: '',
  qty_required: 1,
  qty_in_stock: 0,
  unit_cost: '',
  unit: 'un',
  location: '',
  order_status: '',
  order_number: '',
  purchase_date: '',
  supplier: '',
  buy_url: '',
  notes: '',
};

export default function ProductsView() {
  const [products, setProducts] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [batchQty, setBatchQty] = useState(1);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);

  const [prodModal, setProdModal] = useState(false);
  const [editingProdId, setEditingProdId] = useState(null);
  const [prodForm, setProdForm] = useState(EMPTY_PRODUCT);

  const [partModal, setPartModal] = useState(false);
  const [editingPartId, setEditingPartId] = useState(null);
  const [partForm, setPartForm] = useState(EMPTY_PART);

  async function loadProducts() {
    setLoading(true);
    try {
      const res = await apiFetch('/api/products');
      const list = res.products || [];
      setProducts(list);
      if (list.length > 0 && (!selectedId || !list.some((p) => p.id === selectedId))) {
        setSelectedId(list[0].id);
      } else if (list.length === 0) {
        setSelectedId(null);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProducts();
  }, []);

  const selectedProduct = products.find((p) => p.id === selectedId) || null;
  const safeBatch = Math.max(1, Number(batchQty) || 1);

  // --- Produto ---
  function openNewProduct() {
    setEditingProdId(null);
    setProdForm(EMPTY_PRODUCT);
    setProdModal(true);
  }

  function openEditProduct(p) {
    setEditingProdId(p.id);
    setProdForm({
      name: p.name,
      category: p.category,
      description: p.description || '',
      sale_price: String(p.sale_price || ''),
      status: p.status,
      assembly_steps: p.assembly_steps || '',
    });
    setProdModal(true);
  }

  async function saveProduct(e) {
    e.preventDefault();
    const payload = { ...prodForm, sale_price: Number(prodForm.sale_price || 0) };
    if (editingProdId) {
      await apiFetch(`/api/products/${editingProdId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    } else {
      const res = await apiFetch('/api/products', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res.product?.id) setSelectedId(res.product.id);
    }
    setProdModal(false);
    await loadProducts();
  }

  async function deleteProduct(id) {
    if (!(await showConfirm('Excluir este produto e toda a sua receita de peças?'))) return;
    await apiFetch(`/api/products/${id}`, { method: 'DELETE' });
    await loadProducts();
  }

  // --- Produção (Baixa automática na receita) ---
  async function handleProduce() {
    if (!selectedProduct) return;
    setFeedback(null);
    try {
      await apiFetch(`/api/products/${selectedProduct.id}/produce`, {
        method: 'POST',
        body: JSON.stringify({ units: safeBatch }),
      });
      setFeedback({
        type: 'success',
        text: `Produção de ${safeBatch}x "${selectedProduct.name}" registrada! As peças da receita foram descontadas do estoque.`,
      });
      await loadProducts();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  }

  function handleCopyShoppingList() {
    if (!selectedProduct) return;
    const missingItems = selectedProduct.parts
      .map((part) => {
        const needed = part.qty_required * safeBatch;
        const missing = Math.max(0, needed - part.qty_in_stock);
        return { part, missing };
      })
      .filter((x) => x.missing > 0);

    if (missingItems.length === 0) {
      setFeedback({
        type: 'success',
        text: `Você já tem todas as peças em estoque para montar ${safeBatch} unidade(s)!`,
      });
      return;
    }

    const lines = [
      `Lista de Compras — ${selectedProduct.name} (para ${safeBatch} un.):`,
      ...missingItems.map(
        ({ part, missing }) =>
          `- ${missing}x ${part.part_name} (${formatBRL(missing * part.unit_cost)})${
            part.buy_url ? ` → ${part.buy_url}` : ''
          }`
      ),
    ];
    navigator.clipboard?.writeText(lines.join('\n'));
    setFeedback({
      type: 'success',
      text: `Lista de compras (${missingItems.length} item(ns) faltante(s)) copiada para a área de transferência!`,
    });
  }

  // --- Peças ---
  function openNewPart() {
    setEditingPartId(null);
    setPartForm(EMPTY_PART);
    setPartModal(true);
  }

  function openEditPart(part) {
    setEditingPartId(part.id);
    setPartForm({
      part_name: part.part_name,
      qty_required: part.qty_required,
      qty_in_stock: part.qty_in_stock,
      unit_cost: String(part.unit_cost || ''),
      unit: part.unit || 'un',
      location: part.location || '',
      order_status: part.order_status || '',
      order_number: part.order_number || '',
      purchase_date: part.purchase_date || '',
      supplier: part.supplier || '',
      buy_url: part.buy_url || '',
      notes: part.notes || '',
    });
    setPartModal(true);
  }

  async function savePart(e) {
    e.preventDefault();
    if (!selectedProduct) return;
    const payload = {
      ...partForm,
      qty_required: Number(partForm.qty_required || 1),
      qty_in_stock: Number(partForm.qty_in_stock || 0),
      unit_cost: Number(partForm.unit_cost || 0),
    };
    if (editingPartId) {
      await apiFetch(`/api/products/${selectedProduct.id}/parts/${editingPartId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    } else {
      await apiFetch(`/api/products/${selectedProduct.id}/parts`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }
    setPartModal(false);
    await loadProducts();
  }

  async function adjustStock(partId, delta) {
    await apiFetch(`/api/products/parts/${partId}/stock`, {
      method: 'PATCH',
      body: JSON.stringify({ delta }),
    });
    await loadProducts();
  }

  async function deletePart(partId) {
    if (!selectedProduct || !(await showConfirm('Remover esta peça da receita?'))) return;
    await apiFetch(`/api/products/${selectedProduct.id}/parts/${partId}`, {
      method: 'DELETE',
    });
    await loadProducts();
  }

  const batchMissingCost = selectedProduct
    ? selectedProduct.parts.reduce((sum, part) => {
        const missing = Math.max(0, part.qty_required * safeBatch - part.qty_in_stock);
        return sum + missing * part.unit_cost;
      }, 0)
    : 0;

  const canProduceBatch = selectedProduct
    ? selectedProduct.parts.length > 0 && selectedProduct.producible_units >= safeBatch
    : false;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-800">Produtos, Receita de Montagem & Link de Recompra</h3>
          <p className="text-xs text-slate-500">
            Funciona como uma receita de bolo: defina os ingredientes (peças e quantidades por unidade), simule um lote e veja o que falta comprar.
          </p>
        </div>
        <button
          onClick={openNewProduct}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2.5 rounded-xl bg-forest text-white hover:bg-forest-dark transition"
        >
          <Plus className="w-4 h-4" />
          Novo Produto / Estação
        </button>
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

      {loading ? (
        <div className="p-6 text-sm text-slate-500">Carregando receitas e produtos...</div>
      ) : products.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-emerald-200 p-8 text-center">
          <Cpu className="w-10 h-10 text-forest/40 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">Nenhum produto cadastrado</p>
          <p className="text-xs text-slate-500 mt-1">
            Crie seu primeiro produto (ex.: Micro Estação de Monitoramento) para montar sua receita de peças.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Lista de Produtos */}
          <div className="space-y-3">
            {products.map((p) => {
              const isSelected = p.id === selectedId;
              return (
                <div
                  key={p.id}
                  onClick={() => {
                    setSelectedId(p.id);
                    setBatchQty(1);
                    setFeedback(null);
                  }}
                  className={`cursor-pointer rounded-2xl p-4 border transition shadow-sm ${
                    isSelected
                      ? 'bg-forest text-white border-forest'
                      : 'bg-white text-slate-800 border-emerald-100 hover:border-forest/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                          isSelected ? 'bg-white/15 text-sprout' : 'bg-sprout-light text-forest'
                        }`}
                      >
                        {p.category}
                      </span>
                      <h4 className="font-bold text-sm mt-2">{p.name}</h4>
                    </div>
                    <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => openEditProduct(p)}
                        className={`p-1.5 rounded-lg ${
                          isSelected ? 'hover:bg-white/15 text-emerald-100' : 'text-slate-400 hover:text-forest'
                        }`}
                        title="Editar produto e modo de preparo"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => deleteProduct(p.id)}
                        className={`p-1.5 rounded-lg ${
                          isSelected ? 'hover:bg-white/15 text-emerald-100' : 'text-slate-400 hover:text-red-600'
                        }`}
                        title="Excluir produto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div
                    className={`mt-3 pt-2.5 border-t flex items-center justify-between text-xs ${
                      isSelected ? 'border-white/15 text-emerald-100' : 'border-slate-100 text-slate-500'
                    }`}
                  >
                    <span>
                      {p.parts.length} ingrediente(s) • {formatBRL(p.total_bom_cost)}/un
                    </span>
                    {p.producible_units > 0 ? (
                      <span
                        className={`inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded-full text-[10px] ${
                          isSelected ? 'bg-sprout/25 text-sprout' : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        <PackageCheck className="w-3 h-3" />
                        Faz {p.producible_units} un.
                      </span>
                    ) : (
                      <span
                        className={`inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded-full text-[10px] ${
                          isSelected ? 'bg-amber-400/20 text-amber-200' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        <AlertTriangle className="w-3 h-3" />
                        Faltam {p.missing_parts_count}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Receita do Produto Selecionado */}
          {selectedProduct && (
            <div className="lg:col-span-2 space-y-5">
              <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm overflow-hidden">
                <div className="p-5 border-b border-slate-100 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-slate-800 text-base">{selectedProduct.name}</h3>
                        <span className="text-[11px] font-semibold bg-sprout-light text-forest px-2.5 py-0.5 rounded-full">
                          {selectedProduct.status}
                        </span>
                      </div>
                      {selectedProduct.description && (
                        <p className="text-xs text-slate-500 mt-1">{selectedProduct.description}</p>
                      )}
                    </div>

                    <button
                      onClick={openNewPart}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-xl bg-forest text-white hover:bg-forest-dark transition"
                    >
                      <Plus className="w-4 h-4" />
                      Adicionar Peça à Receita
                    </button>
                  </div>

                  {/* Simulador de Lote ("Receita para N unidades") */}
                  <div className="bg-[#F6F9F6] border border-emerald-100 rounded-2xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-forest flex items-center gap-1.5">
                          <ListChecks className="w-4 h-4" />
                          Quantidade que quero montar:
                        </span>
                        <div className="inline-flex items-center gap-1">
                          {[1, 2, 5, 10].map((q) => (
                            <button
                              key={q}
                              type="button"
                              onClick={() => setBatchQty(q)}
                              className={`px-2.5 py-1 rounded-lg font-bold transition ${
                                safeBatch === q
                                  ? 'bg-forest text-white'
                                  : 'bg-white border border-slate-200 text-slate-600 hover:border-forest'
                              }`}
                            >
                              {q}x
                            </button>
                          ))}
                          <input
                            type="number"
                            min="1"
                            value={batchQty}
                            onChange={(e) => setBatchQty(e.target.value)}
                            className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 text-center font-bold text-forest"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={handleCopyShoppingList}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl border border-forest text-forest bg-white hover:bg-sprout-light/50 transition"
                        >
                          <ClipboardCopy className="w-3.5 h-3.5" />
                          Copiar Lista de Compras
                        </button>
                        <button
                          type="button"
                          disabled={!canProduceBatch}
                          onClick={handleProduce}
                          title={
                            canProduceBatch
                              ? 'Descontar as peças desta receita do estoque'
                              : 'Estoque insuficiente para montar este lote'
                          }
                          className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-1.5 rounded-xl bg-sprout text-forest-dark hover:bg-sprout/85 disabled:opacity-45 disabled:cursor-not-allowed transition"
                        >
                          <Hammer className="w-3.5 h-3.5" />
                          Registrar Montagem ({safeBatch}x)
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                      <div className="bg-white rounded-xl p-2.5 border border-emerald-50">
                        <span className="text-slate-500">Montáveis com estoque atual</span>
                        <p className="text-sm font-bold text-forest mt-0.5">
                          {selectedProduct.producible_units} unidade(s)
                        </p>
                      </div>
                      <div className="bg-white rounded-xl p-2.5 border border-emerald-50">
                        <span className="text-slate-500">Custo da receita ({safeBatch}x)</span>
                        <p className="text-sm font-bold text-slate-800 mt-0.5">
                          {formatBRL(selectedProduct.total_bom_cost * safeBatch)}
                        </p>
                      </div>
                      <div className="bg-white rounded-xl p-2.5 border border-emerald-50">
                        <span className="text-slate-500">Falta comprar para {safeBatch}x</span>
                        <p
                          className={`text-sm font-bold mt-0.5 ${
                            batchMissingCost > 0 ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                        >
                          {batchMissingCost > 0 ? formatBRL(batchMissingCost) : 'Tudo em estoque!'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Tabela de Ingredientes / Peças */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F6F9F6] text-slate-600 uppercase text-[11px]">
                      <tr>
                        <th className="px-4 py-3">Ingrediente / Peça</th>
                        <th className="px-3 py-3 text-center">Por 1 un.</th>
                        <th className="px-3 py-3 text-center">Para {safeBatch}x</th>
                        <th className="px-3 py-3 text-center">Estoque</th>
                        <th className="px-3 py-3 text-center">Falta</th>
                        <th className="px-3 py-3 text-right">Custo Lote</th>
                        <th className="px-4 py-3 text-right">Recompra & Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedProduct.parts.length === 0 ? (
                        <tr>
                          <td colSpan="7" className="px-4 py-8 text-center text-slate-400">
                            Nenhuma peça na receita ainda. Clique em "Adicionar Peça à Receita".
                          </td>
                        </tr>
                      ) : (
                        selectedProduct.parts.map((part) => {
                          const neededBatch = part.qty_required * safeBatch;
                          const missing = Math.max(0, neededBatch - part.qty_in_stock);
                          return (
                            <tr key={part.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="font-semibold text-slate-800">{part.part_name}</p>
                                  {part.order_status && (
                                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium">
                                      {part.order_status}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-500">
                                  {part.supplier ? `Loja: ${part.supplier}` : 'Sem loja'}
                                  {part.order_number ? ` • Pedido ${part.order_number}` : ''}
                                  {part.location ? ` • Local: ${part.location}` : ''}
                                  {part.notes ? ` • ${part.notes}` : ''}
                                </p>
                              </td>
                              <td className="px-3 py-3 text-center text-slate-600 font-medium">
                                {part.qty_required} {part.unit || 'un'}
                              </td>
                              <td className="px-3 py-3 text-center font-bold text-forest">
                                {neededBatch}
                              </td>
                              <td className="px-3 py-3">
                                <div className="flex items-center justify-center gap-1">
                                  <button
                                    onClick={() => adjustStock(part.id, -1)}
                                    className="p-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600"
                                  >
                                    <Minus className="w-3 h-3" />
                                  </button>
                                  <span
                                    className={`min-w-[22px] text-center font-bold ${
                                      missing > 0 ? 'text-amber-700' : 'text-emerald-700'
                                    }`}
                                  >
                                    {part.qty_in_stock}
                                  </span>
                                  <button
                                    onClick={() => adjustStock(part.id, 1)}
                                    className="p-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600"
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                </div>
                              </td>
                              <td className="px-3 py-3 text-center">
                                {missing > 0 ? (
                                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[11px]">
                                    -{missing}
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                                    OK
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-3 text-right whitespace-nowrap font-bold text-slate-800">
                                {formatBRL(neededBatch * part.unit_cost)}
                              </td>
                              <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                                {part.buy_url ? (
                                  <a
                                    href={part.buy_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sprout-light text-forest font-semibold hover:bg-sprout/40"
                                    title="Abrir link para comprar novamente"
                                  >
                                    <ShoppingCart className="w-3.5 h-3.5" />
                                    Comprar
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                ) : (
                                  <button
                                    onClick={() => openEditPart(part)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-dashed border-slate-300 text-slate-500 hover:text-forest text-[11px]"
                                  >
                                    + Link
                                  </button>
                                )}
                                <button
                                  onClick={() => openEditPart(part)}
                                  className="p-1.5 text-slate-400 hover:text-forest"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => deletePart(part.id)}
                                  className="p-1.5 text-slate-400 hover:text-red-600"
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

              {/* Modo de Preparo / Passo a Passo de Montagem */}
              <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm p-5">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h4 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                    <Hammer className="w-4 h-4 text-forest" />
                    Modo de Preparo / Etapas de Montagem
                  </h4>
                  <button
                    onClick={() => openEditProduct(selectedProduct)}
                    className="text-xs font-semibold text-forest hover:underline"
                  >
                    Editar etapas
                  </button>
                </div>
                {selectedProduct.assembly_steps ? (
                  <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-700 bg-[#F6F9F6] p-4 rounded-xl">
                    {selectedProduct.assembly_steps
                      .split(/\r?\n/)
                      .filter((l) => l.trim().length > 0)
                      .map((step, i) => (
                        <li key={i}>{step.replace(/^\d+[\).\-\s]+/, '')}</li>
                      ))}
                  </ol>
                ) : (
                  <p className="text-xs text-slate-400">
                    Nenhuma etapa cadastrada ainda. Clique em "Editar etapas" para escrever o passo a passo de montagem deste produto.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal Produto */}
      {prodModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-slate-800">
                {editingProdId ? 'Editar Produto & Receita' : 'Novo Produto / Estação'}
              </h3>
              <button onClick={() => setProdModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={saveProduct} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-600 mb-1">Nome do Produto / Estação</label>
                <input
                  type="text"
                  required
                  placeholder="Ex.: Micro Estação de Monitoramento"
                  value={prodForm.name}
                  onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Categoria</label>
                  <select
                    value={prodForm.category}
                    onChange={(e) => setProdForm({ ...prodForm, category: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option>Estação / IoT Agro</option>
                    <option>Kit de Automação</option>
                    <option>Sensor Inteligente</option>
                    <option>Software / Sistema</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Status</label>
                  <select
                    value={prodForm.status}
                    onChange={(e) => setProdForm({ ...prodForm, status: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option>Em desenvolvimento</option>
                    <option>Em produção</option>
                    <option>Pronto para venda</option>
                    <option>Pausado</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">Preço de Venda Referência (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={prodForm.sale_price}
                  onChange={(e) => setProdForm({ ...prodForm, sale_price: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">Descrição</label>
                <textarea
                  rows="2"
                  value={prodForm.description}
                  onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">
                  Modo de Preparo / Etapas de Montagem (uma etapa por linha)
                </label>
                <textarea
                  rows="4"
                  placeholder={"1. Soldar pinos no ESP32-C3\n2. Conectar sensor SHT30 no barramento I2C\n3. Gravar firmware e testar envio GSM"}
                  value={prodForm.assembly_steps}
                  onChange={(e) => setProdForm({ ...prodForm, assembly_steps: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setProdModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-forest text-white font-semibold hover:bg-forest-dark"
                >
                  Salvar Produto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Peça */}
      {partModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-slate-800">
                {editingPartId ? 'Editar Peça da Receita' : `Adicionar Peça — ${selectedProduct?.name}`}
              </h3>
              <button onClick={() => setPartModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={savePart} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-600 mb-1">Nome da Peça / Componente</label>
                <input
                  type="text"
                  required
                  placeholder="Ex.: ESP32 DevKit / Sensor SHT30 / Módulo SIM800L"
                  value={partForm.part_name}
                  onChange={(e) => setPartForm({ ...partForm, part_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Qtd por 1 Produto</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={partForm.qty_required}
                    onChange={(e) => setPartForm({ ...partForm, qty_required: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Qtd em Estoque</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={partForm.qty_in_stock}
                    onChange={(e) => setPartForm({ ...partForm, qty_in_stock: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Custo Unit. (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={partForm.unit_cost}
                    onChange={(e) => setPartForm({ ...partForm, unit_cost: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Unidade</label>
                  <input
                    type="text"
                    placeholder="un, kit, m..."
                    value={partForm.unit}
                    onChange={(e) => setPartForm({ ...partForm, unit: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Status do Pedido</label>
                  <input
                    type="text"
                    placeholder="Ex.: Aguardando entrega, Entregue"
                    value={partForm.order_status}
                    onChange={(e) => setPartForm({ ...partForm, order_status: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Nº do Pedido</label>
                  <input
                    type="text"
                    value={partForm.order_number}
                    onChange={(e) => setPartForm({ ...partForm, order_number: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Fornecedor / Loja</label>
                  <input
                    type="text"
                    placeholder="Ex.: Mercado Livre, FilipeFlop, AliExpress"
                    value={partForm.supplier}
                    onChange={(e) => setPartForm({ ...partForm, supplier: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Observações</label>
                  <input
                    type="text"
                    placeholder="Ex.: Versão 5V, pino soldado..."
                    value={partForm.notes}
                    onChange={(e) => setPartForm({ ...partForm, notes: e.target.value })}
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
                  placeholder="https://produto.mercadolivre.com.br/..."
                  value={partForm.buy_url}
                  onChange={(e) => setPartForm({ ...partForm, buy_url: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPartModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-forest text-white font-semibold hover:bg-forest-dark"
                >
                  Salvar Peça
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
