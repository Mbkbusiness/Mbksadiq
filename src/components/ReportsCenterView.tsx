import { useMemo, useState } from 'react';
import { Download, Printer, Search } from 'lucide-react';
import { TRANSLATIONS, type AppLanguage } from '../lib/i18n';
import { ALL_30_REPORTS, buildReportData, convertReportToCsv } from '../lib/erpReports';
import type { WorkspacePayload } from '../types/erp';

interface ReportsCenterViewProps {
  workspace: WorkspacePayload;
  activeBranchId: string;
  language: AppLanguage;
}

export function ReportsCenterView({
  workspace,
  activeBranchId,
  language,
}: ReportsCenterViewProps) {
  const t = TRANSLATIONS[language];
  const [selectedReportId, setSelectedReportId] = useState(ALL_30_REPORTS[0].id);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [branchFilter, setBranchFilter] = useState(activeBranchId || 'all');
  const [searchTerm, setSearchTerm] = useState('');

  const activeDef = ALL_30_REPORTS.find((r) => r.id === selectedReportId) || ALL_30_REPORTS[0];
  const reportTitle =
    language === 'ha'
      ? activeDef.titleHa
      : language === 'ar'
      ? activeDef.titleAr
      : activeDef.titleEn;

  const rawData = useMemo(
    () => buildReportData(selectedReportId, workspace, startDate, endDate, branchFilter),
    [selectedReportId, workspace, startDate, endDate, branchFilter]
  );

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return rawData.rows;
    return rawData.rows.filter((row) =>
      row.some((cell) => String(cell).toLowerCase().includes(q))
    );
  }, [rawData.rows, searchTerm]);

  const handleExportCsv = () => {
    const csv = convertReportToCsv({ columns: rawData.columns, rows: filteredRows });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mbksadiq-${selectedReportId}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            {t.navReports}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              aria-label="Start date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
            <input
              type="date"
              aria-label="End date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
            <select
              aria-label={t.branchLabel}
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <option value="all">{t.allBranches}</option>
              {workspace.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 max-h-60 overflow-y-auto pr-1">
          {ALL_30_REPORTS.map((rep) => {
            const label =
              language === 'ha' ? rep.titleHa : language === 'ar' ? rep.titleAr : rep.titleEn;
            const active = rep.id === selectedReportId;
            return (
              <button
                key={rep.id}
                type="button"
                onClick={() => setSelectedReportId(rep.id)}
                className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                  active
                    ? 'bg-teal-700 border-teal-700 text-white font-semibold'
                    : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-600'
                }`}
              >
                <span className="font-mono-num opacity-75 mr-1">#{rep.number}</span>
                <span className="line-clamp-2">{label}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              #{activeDef.number} · {reportTitle}
            </h3>
            <p className="text-xs text-slate-500">
              {workspace.settings?.businessName || t.appName} · {filteredRows.length} rows
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" aria-hidden="true" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t.filterRows}
                aria-label={t.filterRows}
                className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.exportCsv}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.printAction}</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                {rawData.columns.map((col) => (
                  <th key={col} className="py-2.5 px-4 font-medium whitespace-nowrap">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={rawData.columns.length} className="py-8 text-center text-slate-500">
                    {t.noData}
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className="py-2.5 px-4 font-mono-num text-slate-800 dark:text-slate-200 whitespace-nowrap"
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
