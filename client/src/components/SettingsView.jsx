import React, { useEffect, useState } from 'react';
import { KeyRound, UserPlus, Users, CheckCircle2, AlertCircle, History, Download, Upload } from 'lucide-react';
import { apiFetch, formatDateBR, getToken } from '../api';
import { showAlert } from './UiDialogHost';

export default function SettingsView({ user }) {
  const [users, setUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [pwdMsg, setPwdMsg] = useState(null);

  const [newUser, setNewUser] = useState({
    name: '',
    email: '',
    password: '',
    role: 'diretoria',
  });
  const [userMsg, setUserMsg] = useState(null);

  async function loadUsers() {
    const [uRes, aRes] = await Promise.all([apiFetch('/api/auth/users'), apiFetch('/api/audit')]);
    setUsers(uRes.users || []);
    setAuditLogs(aRes.logs || []);
  }

  useEffect(() => {
    loadUsers();
  }, []);

  async function handleChangePassword(e) {
    e.preventDefault();
    setPwdMsg(null);
    if (pwdForm.newPassword !== pwdForm.confirm) {
      setPwdMsg({ type: 'error', text: 'A confirmação da nova senha não confere.' });
      return;
    }
    try {
      await apiFetch('/api/auth/password', {
        method: 'PUT',
        body: JSON.stringify({
          currentPassword: pwdForm.currentPassword,
          newPassword: pwdForm.newPassword,
        }),
      });
      setPwdForm({ currentPassword: '', newPassword: '', confirm: '' });
      setPwdMsg({ type: 'success', text: 'Senha atualizada com sucesso!' });
    } catch (err) {
      setPwdMsg({ type: 'error', text: err.message });
    }
  }

  async function handleCreateUser(e) {
    e.preventDefault();
    setUserMsg(null);
    try {
      await apiFetch('/api/auth/users', {
        method: 'POST',
        body: JSON.stringify(newUser),
      });
      setNewUser({ name: '', email: '', password: '', role: 'diretoria' });
      setUserMsg({ type: 'success', text: 'Novo acesso criado com sucesso!' });
      await loadUsers();
    } catch (err) {
      setUserMsg({ type: 'error', text: err.message });
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Alterar Senha */}
        <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm p-5 sm:p-6">
          <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2 mb-1">
            <KeyRound className="w-4 h-4 text-forest" />
            Alterar Minha Senha
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Conta conectada: <strong>{user.email}</strong>
          </p>

          <form onSubmit={handleChangePassword} className="space-y-3 text-xs">
            <div>
              <label className="block font-medium text-slate-600 mb-1">Senha atual</label>
              <input
                type="password"
                required
                value={pwdForm.currentPassword}
                onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-600 mb-1">Nova senha</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={pwdForm.newPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">Confirmar nova senha</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={pwdForm.confirm}
                  onChange={(e) => setPwdForm({ ...pwdForm, confirm: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
            </div>

            {pwdMsg && (
              <div
                className={`p-3 rounded-xl flex items-center gap-2 ${
                  pwdMsg.type === 'success'
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-red-50 text-red-700'
                }`}
              >
                {pwdMsg.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{pwdMsg.text}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-forest text-white font-semibold hover:bg-forest-dark transition"
            >
              Atualizar Senha
            </button>
          </form>
        </div>

        {/* Criar acesso para equipe */}
        <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm p-5 sm:p-6">
          <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2 mb-1">
            <UserPlus className="w-4 h-4 text-forest" />
            Criar Acesso para Diretoria / Membro
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Adicione contas individuais para a equipe da DATA Jr. acessar o painel.
          </p>

          <form onSubmit={handleCreateUser} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-600 mb-1">Nome completo</label>
                <input
                  type="text"
                  required
                  value={newUser.name}
                  onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">Perfil</label>
                <select
                  value={newUser.role}
                  onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                >
                  <option value="diretoria">Diretoria</option>
                  <option value="admin">Administrador</option>
                  <option value="membro">Membro (Operacional)</option>
                  <option value="orientador">Orientador IFC (Somente Leitura)</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-600 mb-1">E-mail</label>
                <input
                  type="email"
                  required
                  value={newUser.email}
                  onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">Senha inicial</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newUser.password}
                  onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
            </div>

            {userMsg && (
              <div
                className={`p-3 rounded-xl flex items-center gap-2 ${
                  userMsg.type === 'success'
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-red-50 text-red-700'
                }`}
              >
                {userMsg.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{userMsg.text}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-forest text-white font-semibold hover:bg-forest-dark transition"
            >
              Cadastrar Acesso
            </button>
          </form>
        </div>
      </div>

      {/* Lista de usuários com acesso */}
      <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
          <Users className="w-4 h-4 text-forest" />
          <h3 className="font-bold text-slate-800 text-sm">Usuários com Acesso ao Sistema</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F6F9F6] text-slate-600 uppercase text-[11px]">
              <tr>
                <th className="px-4 py-3">Nome</th>
                <th className="px-4 py-3">E-mail</th>
                <th className="px-4 py-3">Perfil</th>
                <th className="px-4 py-3">Criado em</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-semibold text-slate-800">{u.name}</td>
                  <td className="px-4 py-3 text-slate-600">{u.email}</td>
                  <td className="px-4 py-3">
                    <span className="px-2.5 py-0.5 rounded-full bg-sprout-light text-forest font-semibold uppercase text-[10px]">
                      {u.role}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-500">{formatDateBR(u.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Registro de Auditoria & Transparência */}
      <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-forest" />
            <h3 className="font-bold text-slate-800 text-sm">
              Registro de Auditoria & Transparência (IFC 63/2021)
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-slate-400">Últimas 50 ações</span>
            <label className="cursor-pointer inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl border border-forest text-forest hover:bg-sprout-light/40 transition">
              <Upload className="w-3.5 h-3.5" />
              Restaurar Backup
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const parsed = JSON.parse(await file.text());
                    const res = await apiFetch('/api/audit/restore', {
                      method: 'POST',
                      body: JSON.stringify({ data: parsed.data || parsed }),
                    });
                    await showAlert(`Backup restaurado com sucesso! ${res.restoredRows} registro(s) importado(s).`, {
                      title: 'Backup restaurado',
                      variant: 'success',
                    });
                    await loadUsers();
                  } catch (err) {
                    await showAlert(err.message, { title: 'Erro ao restaurar backup', variant: 'error' });
                  } finally {
                    e.target.value = '';
                  }
                }}
              />
            </label>
            <button
              onClick={async () => {
                const res = await fetch('/api/audit/backup', {
                  headers: { Authorization: `Bearer ${getToken()}` },
                });
                const blob = await res.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `datajr-backup-${new Date().toISOString().slice(0, 10)}.json`;
                a.click();
                URL.revokeObjectURL(url);
                await loadUsers();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl bg-sprout-light text-forest hover:bg-sprout/40 transition"
            >
              <Download className="w-3.5 h-3.5" />
              Backup Completo (JSON)
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F6F9F6] text-slate-600 uppercase text-[11px]">
              <tr>
                <th className="px-4 py-3">Data / Hora</th>
                <th className="px-4 py-3">Usuário</th>
                <th className="px-4 py-3">Módulo</th>
                <th className="px-4 py-3">Ação</th>
                <th className="px-4 py-3">Detalhes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan="5" className="px-4 py-6 text-center text-slate-400">
                    Nenhuma ação registrada ainda neste banco.
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 whitespace-nowrap text-slate-500">
                      {new Date(log.created_at).toLocaleString('pt-BR')}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700 font-medium">{log.user_email}</td>
                    <td className="px-4 py-2.5">
                      <span className="px-2 py-0.5 rounded-full bg-sprout-light text-forest font-semibold text-[10px]">
                        {log.entity}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-800">{log.action}</td>
                    <td className="px-4 py-2.5 text-slate-600">{log.details}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
