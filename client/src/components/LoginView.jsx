import React, { useState } from 'react';
import { ShieldCheck, Lock, Mail, ArrowRight } from 'lucide-react';
import { apiFetch, setToken } from '../api';

export default function LoginView({ onLogin }) {
  const [email, setEmail] = useState('ej.datajunior@gmail.com');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setToken(data.token);
      onLogin(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F6F9F6] flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-emerald-100 p-8">
        <div className="flex flex-col items-center text-center mb-8">
          <img
            src="/logo-horizontal.png"
            alt="DATA Jr."
            className="h-14 object-contain mb-3"
          />
          <p className="text-xs font-semibold uppercase tracking-wider text-forest">
            Desenvolvimento de Automação e Tecnologia Agrícola
          </p>
          <span className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-500 bg-sprout-light px-3 py-1 rounded-full font-medium">
            Empresa Júnior • IFC Campus Araquari
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              E-mail institucional
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sprout focus:border-forest text-sm"
                placeholder="ej.datajunior@gmail.com"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Senha
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sprout focus:border-forest text-sm"
                placeholder="••••••••"
              />
            </div>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl p-3">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-forest hover:bg-forest-dark text-white font-semibold py-3 rounded-xl transition flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
          >
            {loading ? 'Entrando...' : 'Acessar Painel de Gestão'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-100 text-xs text-slate-500 space-y-2">
          <div className="flex items-start gap-2 bg-slate-50 p-3 rounded-xl">
            <ShieldCheck className="w-4 h-4 text-forest shrink-0 mt-0.5" />
            <span>
              Sistema estruturado sob a <strong>Resolução IFC nº 63/2021</strong> (associação sem fins lucrativos e finalidade formativa).
            </span>
          </div>
          <p className="text-center text-[11px] text-slate-400">
            Primeiro acesso padrão: <code className="text-forest font-medium">ej.datajunior@gmail.com</code> / <code className="text-forest font-medium">datajr2027</code>
          </p>
        </div>
      </div>
    </div>
  );
}
