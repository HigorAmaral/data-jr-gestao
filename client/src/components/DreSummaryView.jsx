import React, { useEffect, useState } from 'react';
import { Printer, FileSpreadsheet, Building2, CheckCircle2, Clock, Package } from 'lucide-react';
import { apiFetch, formatBRL } from '../api';

export default function DreSummaryView({ year }) {
  const [summary, setSummary] = useState(null);
  const [dre, setDre] = useState(null);
  const [dashData, setDashData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      apiFetch(`/api/transactions/monthly-summary?year=${year}`),
      apiFetch(`/api/transactions/dre?year=${year}`),
      apiFetch(`/api/dashboard?year=${year}`),
    ])
      .then(([sRes, dRes, dashRes]) => {
        setSummary(sRes.months);
        setDre(dRes);
        setDashData(dashRes);
      })
      .finally(() => setLoading(false));
  }, [year]);

  if (loading) {
    return <div className="p-8 text-sm text-slate-500">Carregando Resumo Mensal e DRE de {year}...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between no-print">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <FileSpreadsheet className="w-4 h-4 text-forest" />
          <span>
            Estrutura espelhada da planilha <strong>Gestão Financeira - DATA</strong> (Resumo Mensal + DRE & Resultado Anual)
          </span>
        </div>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-xl bg-forest text-white hover:bg-forest-dark transition"
        >
          <Printer className="w-4 h-4" />
          Imprimir / Salvar PDF
        </button>
      </div>

      {/* DRE Anual */}
      {dre && (
        <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm p-6">
          <div className="border-b border-slate-100 pb-4 mb-4 flex flex-wrap justify-between items-end gap-2">
            <div>
              <h3 className="text-base font-bold text-forest">
                DRE & Resultado Anual — Exercício {year}
              </h3>
              <p className="text-xs text-slate-500">
                Associação sem fins lucrativos • Resolução IFC nº 63/2021 (Reinvestimento Integral)
              </p>
            </div>
            <span className="text-xs font-semibold bg-sprout-light text-forest px-3 py-1 rounded-full">
              Média mensal: {formatBRL(dre.mediaMensal)}
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex justify-between font-bold text-slate-800 py-2 border-b border-slate-100">
              <span>1. RECEITA OPERACIONAL BRUTA (Projetos e Serviços)</span>
              <span className="text-emerald-700">{formatBRL(dre.receitaBruta)}</span>
            </div>
            {dre.entradasPorCategoria.map((item) => (
              <div key={item.category} className="flex justify-between pl-4 text-slate-600">
                <span>• {item.category}</span>
                <span>{formatBRL(item.total)}</span>
              </div>
            ))}

            <div className="flex justify-between font-bold text-slate-800 py-2 border-b border-slate-100 mt-4">
              <span>2. DESPESAS OPERACIONAIS E PRESTADORES EXTERNOS</span>
              <span className="text-rose-700">- {formatBRL(dre.despesasTotais)}</span>
            </div>
            {dre.saidasPorCategoria.length === 0 ? (
              <div className="pl-4 text-slate-400">Nenhuma despesa paga registrada no exercício.</div>
            ) : (
              dre.saidasPorCategoria.map((item) => (
                <div key={item.category} className="flex justify-between pl-4 text-slate-600">
                  <span>• {item.category}</span>
                  <span>- {formatBRL(item.total)}</span>
                </div>
              ))
            )}

            <div className="flex justify-between font-bold text-sm bg-[#F6F9F6] p-3.5 rounded-xl border border-emerald-100 mt-4">
              <span className="text-forest">3. SUPERÁVIT / RESULTADO LÍQUIDO DO EXERCÍCIO</span>
              <span className="text-forest">{formatBRL(dre.superavitAnual)}</span>
            </div>

            <div className="flex justify-between font-semibold bg-forest text-white p-3.5 rounded-xl">
              <span>4. DESTINAÇÃO: FUNDO DE REINVESTIMENTO NA EJ (100%)</span>
              <span>{formatBRL(dre.reinvestimentoObrigatorio)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Resumo Mensal */}
      {summary && (
        <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100">
            <h3 className="font-bold text-slate-800 text-sm">Resumo Mensal ({year})</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6F9F6] text-slate-600 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">Mês</th>
                  <th className="px-4 py-3 text-right">Entradas</th>
                  <th className="px-4 py-3 text-right">Saídas</th>
                  <th className="px-4 py-3 text-right">Resultado do Mês</th>
                  <th className="px-4 py-3 text-right">Saldo Acumulado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.map((m) => (
                  <tr key={m.month} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-medium text-slate-700">{m.name}</td>
                    <td className="px-4 py-2.5 text-right text-emerald-700">{formatBRL(m.entradas)}</td>
                    <td className="px-4 py-2.5 text-right text-rose-700">{formatBRL(m.saidas)}</td>
                    <td className="px-4 py-2.5 text-right font-semibold text-slate-800">
                      {formatBRL(m.saldo)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold text-forest">
                      {formatBRL(m.acumulado)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Prestação de Contas NIT/PROEPPI & NuVaBo */}
      {dre && dashData && (
        <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-sprout-light text-forest flex items-center justify-center">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-forest">
                  Dossiê de Prestação de Contas — NIT / PROEPPI & NuVaBo ({year})
                </h3>
                <p className="text-xs text-slate-500">
                  Relatório consolidado para avaliação institucional (IFC Campus Araquari • Resolução nº 63/2021)
                </p>
              </div>
            </div>
            <span className="text-[11px] font-semibold bg-[#F6F9F6] text-forest px-3 py-1 rounded-full border border-emerald-100">
              Pronto para Impressão / PDF
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl bg-[#F6F9F6] p-3.5 border border-emerald-100">
              <p className="text-slate-500 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-forest" />
                Fundo de Reinvestimento
              </p>
              <p className="text-lg font-bold text-forest mt-1">
                {formatBRL(dashData.kpis?.reinvestmentFund || 0)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                100% retido na associação (sem remuneração a membros)
              </p>
            </div>

            <div className="rounded-xl bg-[#F6F9F6] p-3.5 border border-emerald-100">
              <p className="text-slate-500 flex items-center gap-1">
                <Package className="w-3.5 h-3.5 text-forest" />
                Projetos & Campo
              </p>
              <p className="text-lg font-bold text-slate-800 mt-1">
                {dashData.kpis?.totalProjects || 0} projeto(s)
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {dashData.nuvaboAgenda?.fieldUnitsActive || 0} estação(ões) instalada(s) • Estoque {formatBRL(dashData.stockAndProjects?.stockSpent || 0)}
              </p>
            </div>

            <div className="rounded-xl bg-[#F6F9F6] p-3.5 border border-emerald-100">
              <p className="text-slate-500 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-forest" />
                Equipe & Horas Dedicadas
              </p>
              <p className="text-lg font-bold text-slate-800 mt-1">
                {Number(dashData.nuvaboAgenda?.totalTeamHours || 0).toFixed(1)}h
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {dashData.kpis?.activeMembers || 0} membro(s) ativos no exercício
              </p>
            </div>

            <div className="rounded-xl bg-[#F6F9F6] p-3.5 border border-emerald-100">
              <p className="text-slate-500 flex items-center gap-1">
                <FileSpreadsheet className="w-3.5 h-3.5 text-forest" />
                Formalização Estatutária
              </p>
              <p className="text-lg font-bold text-forest mt-1">
                {dashData.formalization?.percent || 0}%
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {dashData.formalization?.completed || 0} de {dashData.formalization?.total || 0} etapas concluídas
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
