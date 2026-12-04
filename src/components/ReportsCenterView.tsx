import { useMemo, useState } from 'react';
import { Download, Printer, Search } from 'lucide-react';
import { TRANSLATIONS, type AppLanguage } from '../lib/i18n';
import {
  ALL_30_REPORTS,
  EXTENDED_FINANCIAL_REPORTS,
  buildReportData,
  convertReportToCsv,
} from '../lib/erpReports';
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
  const [reportScope, setReportScope] = useState<'all' | 'core' | 'extended'>('all');
  const [reportFinder, setReportFinder] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [branchFilter, setBranchFilter] = useState(activeBranchId || 'all');
  const [searchTerm, setSearchTerm] = useState('');

  const allReportDefs = useMemo(
    () => [...ALL_30_REPORTS, ...EXTENDED_FINANCIAL_REPORTS],
    []
  );
  const activeDef = allReportDefs.find((r) => r.id === selectedReportId) || ALL_30_REPORTS[0];
  const reportTitle =
    language === 'ha'
      ? activeDef.titleHa
      : language === 'ar'
      ? activeDef.titleAr
      : activeDef.titleEn;

  const visibleReports = useMemo(() => {
    const base =
      reportScope === 'core'
        ? ALL_30_REPORTS
        : reportScope === 'extended'
        ? EXTENDED_FINANCIAL_REPORTS
        : allReportDefs;
    const q = reportFinder.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (r) =>
        String(r.number).includes(q) ||
        r.titleHa.toLowerCase().includes(q) ||
        r.titleEn.toLowerCase().includes(q) ||
        r.titleAr.toLowerCase().includes(q)
    );
  }, [reportScope, reportFinder, allReportDefs]);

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
      <section className="erp-card rounded-2xl p-5 no-print space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {t.navReports}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {language === 'ha'
                ? 'Zaɓi kowane rahoto daga cikin rahotanni 38 masu fitar da CSV da bugawa'
                : 'Select any of the 38 live business, tax, and ledger reports'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              aria-label="Start date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-3 py-1.5 text-xs font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
            />
            <input
              type="date"
              aria-label="End date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-3 py-1.5 text-xs font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
            />
            <select
              aria-label={t.branchLabel}
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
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

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 rounded-xl">
            {(
              [
                ['all', language === 'ha' ? 'Duka (38)' : 'All (38)'],
                ['core', language === 'ha' ? 'Asali (#1–#30)' : 'Core (#1–#30)'],
                ['extended', language === 'ha' ? 'Kuɗi & Haraji (#31–#38)' : 'Financial & Tax (#31–#38)'],
              ] as const
            ).map(([scopeKey, label]) => (
              <button
                key={scopeKey}
                type="button"
                onClick={() => setReportScope(scopeKey)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  reportScope === scopeKey
                    ? 'bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
            <input
              type="text"
              value={reportFinder}
              onChange={(e) => setReportFinder(e.target.value)}
              placeholder={language === 'ha' ? 'Nemi rahoto (# ko suna)...' : 'Find report (# or name)...'}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {visibleReports.map((rep) => {
            const label =
              language === 'ha' ? rep.titleHa : language === 'ar' ? rep.titleAr : rep.titleEn;
            const active = rep.id === selectedReportId;
            return (
              <button
                key={rep.id}
                type="button"
                onClick={() => setSelectedReportId(rep.id)}
                className={`text-left px-3 py-2.5 rounded-xl border text-xs transition-all duration-150 cursor-pointer flex items-start gap-1.5 ${
                  active
                    ? 'bg-emerald-700 border-emerald-700 text-white font-semibold shadow-sm'
                    : 'bg-slate-50/90 dark:bg-slate-800/50 border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:border-emerald-600/50 hover:bg-white dark:hover:bg-slate-800'
                }`}
              >
                <span className="font-mono-num opacity-75 shrink-0">#{rep.number}</span>
                <span className="line-clamp-2 leading-snug">{label}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="erp-card rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              #{activeDef.number} · {reportTitle}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {workspace.settings?.businessName || t.appName} · {filteredRows.length} rows
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t.filterRows}
                aria-label={t.filterRows}
                className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
              />
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl cursor-pointer shadow-sm"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.exportCsv}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 rounded-xl cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.printAction}</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200/80 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 bg-slate-50/90 dark:bg-slate-800/60">
                {rawData.columns.map((col) => (
                  <th key={col} className="py-3 px-4 font-semibold whitespace-nowrap">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={rawData.columns.length} className="py-10 text-center text-slate-500">
                    {t.noData}
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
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
