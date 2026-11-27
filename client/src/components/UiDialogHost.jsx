import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, HelpCircle, MessageSquare, X } from 'lucide-react';

const listeners = new Set();

function openDialog(payload) {
  return new Promise((resolve) => {
    const item = { ...payload, resolve };
    listeners.forEach((fn) => fn(item));
  });
}

export function showAlert(message, options = {}) {
  return openDialog({
    mode: 'alert',
    title: options.title || (options.variant === 'error' ? 'Atenção' : 'Aviso'),
    message: String(message || ''),
    variant: options.variant || 'info',
    confirmText: options.confirmText || 'Entendi',
  });
}

export function showConfirm(message, options = {}) {
  return openDialog({
    mode: 'confirm',
    title: options.title || 'Confirmar ação',
    message: String(message || ''),
    danger: options.danger ?? /excluir|remover|desconectar/i.test(String(message || '')),
    confirmText: options.confirmText || 'Confirmar',
    cancelText: options.cancelText || 'Cancelar',
  });
}

export function showPrompt(message, options = {}) {
  return openDialog({
    mode: 'prompt',
    title: options.title || 'Informar dado',
    message: String(message || ''),
    defaultValue: options.defaultValue ?? '',
    placeholder: options.placeholder || '',
    confirmText: options.confirmText || 'Salvar',
    cancelText: options.cancelText || 'Cancelar',
  });
}

export default function UiDialogHost() {
  const [queue, setQueue] = useState([]);
  const [promptValue, setPromptValue] = useState('');
  const inputRef = useRef(null);

  const current = queue[0] || null;

  useEffect(() => {
    const handler = (item) => {
      setQueue((prev) => [...prev, item]);
    };
    listeners.add(handler);
    return () => listeners.delete(handler);
  }, []);

  useEffect(() => {
    if (!current) return;
    setPromptValue(current.defaultValue ?? '');
    if (current.mode === 'prompt') {
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [current]);

  function finish(result) {
    if (!current) return;
    const { resolve } = current;
    setQueue((prev) => prev.slice(1));
    resolve(result);
  }

  useEffect(() => {
    if (!current) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        finish(current.mode === 'confirm' ? false : current.mode === 'prompt' ? null : undefined);
      } else if (e.key === 'Enter' && current.mode !== 'prompt') {
        e.preventDefault();
        finish(current.mode === 'confirm' ? true : undefined);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!current) return null;

  const isError = current.variant === 'error' || current.danger;
  const isSuccess = current.variant === 'success';

  const Icon =
    current.mode === 'prompt'
      ? MessageSquare
      : isError
      ? AlertCircle
      : isSuccess
      ? CheckCircle2
      : HelpCircle;

  const iconBoxClass = isError
    ? 'bg-rose-50 text-rose-600 border-rose-200'
    : isSuccess
    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
    : 'bg-sprout-light text-forest border-emerald-200';

  return (
    <div
      className="ui-dialog-backdrop fixed inset-0 z-[100] flex items-center justify-center p-4"
      onClick={() =>
        finish(current.mode === 'confirm' ? false : current.mode === 'prompt' ? null : undefined)
      }
    >
      <div
        className="ui-dialog-card bg-white rounded-3xl max-w-md w-full p-6 border border-emerald-100 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${iconBoxClass}`}>
              <Icon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800">{current.title}</h3>
              <p className="text-xs text-slate-600 mt-1 whitespace-pre-line leading-relaxed">
                {current.message}
              </p>
            </div>
          </div>
          <button
            onClick={() =>
              finish(current.mode === 'confirm' ? false : current.mode === 'prompt' ? null : undefined)
            }
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {current.mode === 'prompt' ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              finish(promptValue);
            }}
            className="space-y-4"
          >
            <input
              ref={inputRef}
              type="text"
              value={promptValue}
              onChange={(e) => setPromptValue(e.target.value)}
              placeholder={current.placeholder}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-sprout"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => finish(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition"
              >
                {current.cancelText}
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-forest text-white text-xs font-semibold hover:bg-forest-dark transition"
              >
                {current.confirmText}
              </button>
            </div>
          </form>
        ) : (
          <div className="flex justify-end gap-2 pt-1">
            {current.mode === 'confirm' && (
              <button
                type="button"
                onClick={() => finish(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition"
              >
                {current.cancelText}
              </button>
            )}
            <button
              type="button"
              onClick={() => finish(current.mode === 'confirm' ? true : undefined)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold text-white transition ${
                isError
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-forest hover:bg-forest-dark'
              }`}
            >
              {current.confirmText}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
