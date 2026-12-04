import { useMemo, useState, type FormEvent } from 'react';
import { Download } from 'lucide-react';
import { formatNaira, TRANSLATIONS, type AppLanguage } from '../lib/i18n';
import { computeClosingVariance, roundMoney, validateJournalLines } from '../lib/accounting';
import {
  computeBalanceSheet,
  computeCashFlowStatement,
  computeFinancialOverview,
  computeGeneralLedger,
  computeTrialBalance,
} from '../lib/erpAnalytics';
import { convertReportToCsv } from '../lib/erpReports';
import type { WorkspacePayload } from '../types/erp';

interface AccountingClosingViewProps {
  workspace: WorkspacePayload;
  activeBranchId: string;
  language: AppLanguage;
  onPostJournal: (payload: {
    branchId: string;
    entryDate: string;
    description: string;
    lines: Array<{ accountId: string; description: string; debit: number; credit: number }>;
  }) => Promise<void>;
  onSubmitClosing: (payload: {
    branchId: string;
    closingDate: string;
    openingCash: number;
    actualCashCounted: number;
  }) => Promise<void>;
  onApproveClosing: (closingId: string) => Promise<void>;
}

export function AccountingClosingView({
  workspace,
  activeBranchId,
  language,
  onPostJournal,
  onSubmitClosing,
  onApproveClosing,
}: AccountingClosingViewProps) {
  const t = TRANSLATIONS[language];
  const [subTab, setSubTab] = useState<
    'journal' | 'coa' | 'general_ledger' | 'trial_balance' | 'register' | 'statements' | 'closing'
  >('journal');

  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [lines, setLines] = useState([
    { accountId: workspace.accounts[0]?.id || '', description: '', debit: '0', credit: '0' },
    { accountId: workspace.accounts[1]?.id || '', description: '', debit: '0', credit: '0' },
  ]);

  const cashAcc = workspace.accounts.find((a) => a.accountSubtype === 'cash');
  const expectedCash = Number(cashAcc?.currentBalance ?? 0);
  const [closingDate, setClosingDate] = useState(new Date().toISOString().slice(0, 10));
  const [openingCash, setOpeningCash] = useState(String(expectedCash));
  const [actualCash, setActualCash] = useState(String(expectedCash));
  const closingVariance = computeClosingVariance(expectedCash, Number(actualCash) || 0);

  // General Ledger filters
  const [glAccountId, setGlAccountId] = useState(workspace.accounts[0]?.id || '');
  const [glStartDate, setGlStartDate] = useState('');
  const [glEndDate, setGlEndDate] = useState('');

  // Transaction Register filters
  const [regStartDate, setRegStartDate] = useState('');
  const [regEndDate, setRegEndDate] = useState('');
  const [regModule, setRegModule] = useState('all');
  const [regAccountId, setRegAccountId] = useState('all');
  const [regStaff, setRegStaff] = useState('');
  const [regRef, setRegRef] = useState('');
  const [regMinAmt, setRegMinAmt] = useState('');
  const [regMaxAmt, setRegMaxAmt] = useState('');

  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const validation = validateJournalLines(
    lines.map((l) => ({
      accountId: l.accountId,
      debit: Number(l.debit) || 0,
      credit: Number(l.credit) || 0,
    }))
  );

  const financialOverview = useMemo(
    () => computeFinancialOverview(workspace, activeBranchId),
    [workspace, activeBranchId]
  );
  const balanceSheet = useMemo(() => computeBalanceSheet(workspace), [workspace]);
  const cashFlow = useMemo(() => computeCashFlowStatement(workspace), [workspace]);
  const trialBalance = useMemo(() => computeTrialBalance(workspace), [workspace]);
  const selectedLedger = useMemo(() => {
    const targetId = glAccountId || workspace.accounts[0]?.id || '';
    return computeGeneralLedger(workspace, targetId, glStartDate || undefined, glEndDate || undefined)[0] || null;
  }, [workspace, glAccountId, glStartDate, glEndDate]);

  const registerModules = useMemo(() => {
    const set = new Set<string>();
    for (const tx of workspace.transactions) {
      if (tx.sourceModule) set.add(tx.sourceModule);
    }
    return Array.from(set).sort();
  }, [workspace.transactions]);

  const filteredRegister = useMemo(() => {
    const staffQ = regStaff.trim().toLowerCase();
    const refQ = regRef.trim().toLowerCase();
    const minAmt = regMinAmt ? Number(regMinAmt) : null;
    const maxAmt = regMaxAmt ? Number(regMaxAmt) : null;

    return workspace.transactions.filter((tx) => {
      const day = tx.transactionDate.slice(0, 10);
      if (regStartDate && day < regStartDate) return false;
      if (regEndDate && day > regEndDate) return false;
      if (regModule !== 'all' && (tx.sourceModule || 'general') !== regModule) return false;
      if (regAccountId !== 'all' && tx.accountId !== regAccountId) return false;
      if (staffQ && !(tx.staffName || '').toLowerCase().includes(staffQ)) return false;
      if (
        refQ &&
        !tx.referenceNo.toLowerCase().includes(refQ) &&
        !tx.description.toLowerCase().includes(refQ)
      ) {
        return false;
      }
      const amt = Number(tx.amount || 0);
      if (minAmt !== null && !Number.isNaN(minAmt) && amt < minAmt) return false;
      if (maxAmt !== null && !Number.isNaN(maxAmt) && amt > maxAmt) return false;
      return true;
    });
  }, [
    workspace.transactions,
    regStartDate,
    regEndDate,
    regModule,
    regAccountId,
    regStaff,
    regRef,
    regMinAmt,
    regMaxAmt,
  ]);

  const handleExportRegisterCsv = () => {
    const columns = ['Date', 'Reference', 'Module', 'Account', 'Description', 'Staff', 'Direction', 'Amount (NGN)'];
    const rows = filteredRegister.map((tx) => {
      const acc = workspace.accounts.find((a) => a.id === tx.accountId);
      const signedAmt =
        tx.direction === 'inflow' ? `+${Number(tx.amount).toFixed(2)}` : `-${Number(tx.amount).toFixed(2)}`;
      return [
        tx.transactionDate.slice(0, 10),
        tx.referenceNo,
        tx.sourceModule || 'general',
        acc ? `${acc.code} ${acc.nameEn}` : tx.accountId,
        tx.description,
        tx.staffName || '-',
        tx.direction,
        signedAmt,
      ];
    });
    const csv = convertReportToCsv({ columns, rows });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mbksadiq-transaction-register-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSubmitJournal = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!validation.valid) {
      setError(validation.error || 'Unbalanced entry');
      return;
    }
    setPosting(true);
    try {
      await onPostJournal({
        branchId: activeBranchId,
        entryDate,
        description,
        lines: lines.map((l) => ({
          accountId: l.accountId,
          description: l.description || description,
          debit: roundMoney(Number(l.debit) || 0),
          credit: roundMoney(Number(l.credit) || 0),
        })),
      });
      setDescription('');
      setLines([
        { accountId: workspace.accounts[0]?.id || '', description: '', debit: '0', credit: '0' },
        { accountId: workspace.accounts[1]?.id || '', description: '', debit: '0', credit: '0' },
      ]);
      setSuccess(
        language === 'ha'
          ? 'An shigar da lissafin Double-Entry cikin nasara.'
          : language === 'ar'
          ? 'تم ترحيل القيد المزدوج بنجاح.'
          : 'Journal entry posted to general ledger.'
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to post journal');
    } finally {
      setPosting(false);
    }
  };

  const handleClosingSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      await onSubmitClosing({
        branchId: activeBranchId,
        closingDate,
        openingCash: Number(openingCash) || 0,
        actualCashCounted: Number(actualCash) || 0,
      });
      setSuccess(
        language === 'ha'
          ? 'An rufe lissafin rana.'
          : language === 'ar'
          ? 'تم تقديم الإقفال اليومي.'
          : 'Daily closing submitted.'
      );
    } catch (err: any) {
      setError(err?.message || 'Daily closing failed');
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="p-3 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-lg"
        >
          {error}
        </div>
      )}
      {success && (
        <div className="p-3 text-xs font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg">
          {success}
        </div>
      )}

      <div className="flex flex-wrap gap-1 p-1.5 bg-white dark:bg-[#0f161b] border border-slate-200/80 dark:border-slate-800 rounded-2xl w-fit shadow-xs">
        {[
          { id: 'journal', label: t.newJournalEntry },
          { id: 'coa', label: t.chartOfAccounts },
          { id: 'general_ledger', label: t.generalLedgerTab },
          { id: 'trial_balance', label: t.trialBalanceTab },
          { id: 'register', label: t.transactionRegisterTab },
          {
            id: 'statements',
            label:
              language === 'ha'
                ? 'P&L, Balance Sheet & Cash Flow'
                : language === 'ar'
                ? 'القوائم المالية'
                : 'Financial Statements',
          },
          { id: 'closing', label: t.dailyClosing },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id as any)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              subTab === tab.id
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subTab === 'journal' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSubmitJournal}
            className="erp-card rounded-2xl p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {t.newJournalEntry}
              </h3>
              <span
                className={`text-xs font-semibold ${
                  validation.valid ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                DR {formatNaira(validation.totalDebit)} / CR {formatNaira(validation.totalCredit)} ·{' '}
                {validation.valid ? t.balanced : t.unbalanced}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                required
                className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="text"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Journal entry narration"
                className="sm:col-span-2 px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            <div className="space-y-2">
              {lines.map((line, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <select
                    value={line.accountId}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, accountId: e.target.value } : l))
                      )
                    }
                    className="sm:col-span-5 px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {workspace.accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.code} · {language === 'ha' ? a.nameHa : a.nameEn}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={line.description}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, description: e.target.value } : l))
                      )
                    }
                    placeholder="Line note"
                    className="sm:col-span-3 px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={line.debit}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, debit: e.target.value } : l))
                      )
                    }
                    placeholder={t.debit}
                    className="sm:col-span-2 px-3 py-2 text-xs font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={line.credit}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, credit: e.target.value } : l))
                      )
                    }
                    placeholder={t.credit}
                    className="sm:col-span-2 px-3 py-2 text-xs font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() =>
                  setLines((prev) => [
                    ...prev,
                    {
                      accountId: workspace.accounts[0]?.id || '',
                      description: '',
                      debit: '0',
                      credit: '0',
                    },
                  ])
                }
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
              >
                + Add Line
              </button>
              <button
                type="submit"
                disabled={posting || !validation.valid}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                {t.save}
              </button>
            </div>
          </form>

          <section className="erp-card rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {t.journalEntries} ({workspace.journalEntries.length})
              </h3>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {workspace.journalEntries.slice(0, 15).map((je) => {
                const jeLines = workspace.journalLines.filter((l) => l.journalEntryId === je.id);
                return (
                  <div key={je.id} className="p-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                        {je.entryNumber} · {je.entryDate}
                      </span>
                      <span className="text-slate-500 uppercase">{je.referenceType}</span>
                    </div>
                    <div className="text-sm text-slate-700 dark:text-slate-300 mt-0.5">
                      {je.description}
                    </div>
                    {jeLines.length > 0 && (
                      <div className="mt-2 space-y-1 text-xs font-mono-num text-slate-600 dark:text-slate-400">
                        {jeLines.map((jl) => {
                          const acc = workspace.accounts.find((a) => a.id === jl.accountId);
                          return (
                            <div key={jl.id} className="flex justify-between">
                              <span>
                                {acc ? `${acc.code} ${language === 'ha' ? acc.nameHa : acc.nameEn}` : jl.accountId}
                              </span>
                              <span>
                                DR {formatNaira(jl.debit)} · CR {formatNaira(jl.credit)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {subTab === 'coa' && (
        <section className="erp-card rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {t.chartOfAccounts} ({workspace.accounts.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                  <th className="py-2.5 px-4">Code</th>
                  <th className="py-2.5 px-4">Account Name</th>
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-4">Normal</th>
                  <th className="py-2.5 px-4 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {workspace.accounts.map((acc) => (
                  <tr key={acc.id}>
                    <td className="py-2.5 px-4 font-mono-num font-semibold">{acc.code}</td>
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">
                      {language === 'ha' ? acc.nameHa : acc.nameEn}
                    </td>
                    <td className="py-2.5 px-4 capitalize text-slate-600 dark:text-slate-400">
                      {acc.accountType}
                    </td>
                    <td className="py-2.5 px-4 capitalize text-slate-500">{acc.normalBalance}</td>
                    <td className="py-2.5 px-4 text-right font-mono-num font-bold text-slate-900 dark:text-white">
                      {formatNaira(acc.currentBalance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {subTab === 'general_ledger' && (
        <section className="erp-card rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {t.generalLedgerTab}
              </h3>
              {selectedLedger && (
                <p className="text-xs text-slate-500 mt-0.5 font-mono-num">
                  {selectedLedger.code} · {language === 'ha' ? selectedLedger.nameHa : selectedLedger.nameEn} · Opening:{' '}
                  {formatNaira(selectedLedger.openingBalance)} · Closing:{' '}
                  <span className="font-bold text-slate-900 dark:text-white">
                    {formatNaira(selectedLedger.closingBalance)}
                  </span>
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="General ledger account"
                value={glAccountId}
                onChange={(e) => setGlAccountId(e.target.value)}
                className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {workspace.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} · {language === 'ha' ? a.nameHa : a.nameEn}
                  </option>
                ))}
              </select>
              <input
                type="date"
                aria-label="Ledger start date"
                value={glStartDate}
                onChange={(e) => setGlStartDate(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="date"
                aria-label="Ledger end date"
                value={glEndDate}
                onChange={(e) => setGlEndDate(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>

          {selectedLedger && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 text-xs">
              <div>
                <span className="text-slate-500">Opening Balance</span>
                <div className="font-mono-num font-bold text-slate-900 dark:text-white">
                  {formatNaira(selectedLedger.openingBalance)}
                </div>
              </div>
              <div>
                <span className="text-slate-500">Period Debits (DR)</span>
                <div className="font-mono-num font-bold text-slate-900 dark:text-white">
                  {formatNaira(selectedLedger.totalDebit)}
                </div>
              </div>
              <div>
                <span className="text-slate-500">Period Credits (CR)</span>
                <div className="font-mono-num font-bold text-slate-900 dark:text-white">
                  {formatNaira(selectedLedger.totalCredit)}
                </div>
              </div>
              <div>
                <span className="text-slate-500">Closing Balance</span>
                <div className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                  {formatNaira(selectedLedger.closingBalance)}
                </div>
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Journal #</th>
                  <th className="py-2.5 px-4">Description</th>
                  <th className="py-2.5 px-4">Module</th>
                  <th className="py-2.5 px-4 text-right">{t.debit}</th>
                  <th className="py-2.5 px-4 text-right">{t.credit}</th>
                  <th className="py-2.5 px-4 text-right">Running Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {!selectedLedger || selectedLedger.entries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      {t.noData}
                    </td>
                  </tr>
                ) : (
                  selectedLedger.entries.map((row, idx) => (
                    <tr key={`${row.entryNumber}-${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-4 font-mono-num whitespace-nowrap">{row.date}</td>
                      <td className="py-2.5 px-4 font-mono-num font-semibold whitespace-nowrap">{row.entryNumber}</td>
                      <td className="py-2.5 px-4 text-slate-800 dark:text-slate-200">{row.description}</td>
                      <td className="py-2.5 px-4 uppercase text-slate-500">{row.referenceType}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num">
                        {row.debit > 0 ? formatNaira(row.debit) : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num">
                        {row.credit > 0 ? formatNaira(row.credit) : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num font-bold text-slate-900 dark:text-white">
                        {formatNaira(row.runningBalance)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {subTab === 'trial_balance' && (
        <section className="erp-card rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {t.trialBalanceTab}
              </h3>
              <p className="text-xs text-slate-500">
                {language === 'ha'
                  ? 'Tabbatar da daidaiton jimillar Debit da Credit a dukkan asusun lissafi'
                  : 'Verifies Total Debits equal Total Credits across all ledger accounts'}
              </p>
            </div>
            <span
              className={`px-2.5 py-1 text-xs font-semibold rounded-md ${
                trialBalance.balanced
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
              }`}
            >
              {trialBalance.balanced ? 'Balanced (DR === CR)' : 'Variance Alert'}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                  <th className="py-2.5 px-4">Code</th>
                  <th className="py-2.5 px-4">Account</th>
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-4 text-right">{t.debit}</th>
                  <th className="py-2.5 px-4 text-right">{t.credit}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {trialBalance.rows.map((r) => (
                  <tr key={r.accountId}>
                    <td className="py-2.5 px-4 font-mono-num font-semibold">{r.code}</td>
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">
                      {language === 'ha' ? r.nameHa : r.nameEn}
                    </td>
                    <td className="py-2.5 px-4 capitalize text-slate-500">{r.accountType}</td>
                    <td className="py-2.5 px-4 text-right font-mono-num">
                      {r.debit > 0 ? formatNaira(r.debit) : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-num">
                      {r.credit > 0 ? formatNaira(r.credit) : '—'}
                    </td>
                  </tr>
                ))}
                <tr className="bg-slate-50 dark:bg-slate-800/70 font-bold text-sm border-t-2 border-slate-200 dark:border-slate-700">
                  <td colSpan={3} className="py-3 px-4 text-slate-900 dark:text-white">
                    Total Trial Balance
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num text-slate-900 dark:text-white">
                    {formatNaira(trialBalance.totalDebit)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num text-slate-900 dark:text-white">
                    {formatNaira(trialBalance.totalCredit)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {subTab === 'register' && (
        <section className="erp-card rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {t.transactionRegisterTab} ({filteredRegister.length})
                </h3>
                <p className="text-xs text-slate-500">
                  {language === 'ha'
                    ? 'Bincika kowane motsin kuɗi ta rana, nau’i, asusu, ma’aikaci, lamba ko adadi'
                    : 'Search every transaction by date, type, account, staff name, reference or amount'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportRegisterCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.exportCsv}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
              <input
                type="date"
                aria-label="Register from date"
                value={regStartDate}
                onChange={(e) => setRegStartDate(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="date"
                aria-label="Register to date"
                value={regEndDate}
                onChange={(e) => setRegEndDate(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <select
                aria-label="Filter by module"
                value={regModule}
                onChange={(e) => setRegModule(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="all">All Types</option>
                {registerModules.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by account"
                value={regAccountId}
                onChange={(e) => setRegAccountId(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="all">All Accounts</option>
                {workspace.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} · {a.nameEn}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={regStaff}
                onChange={(e) => setRegStaff(e.target.value)}
                placeholder="Staff name"
                className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="text"
                value={regRef}
                onChange={(e) => setRegRef(e.target.value)}
                placeholder="Ref # / Desc"
                className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="number"
                value={regMinAmt}
                onChange={(e) => setRegMinAmt(e.target.value)}
                placeholder="Min ₦"
                className="px-2.5 py-1.5 text-xs font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="number"
                value={regMaxAmt}
                onChange={(e) => setRegMaxAmt(e.target.value)}
                placeholder="Max ₦"
                className="px-2.5 py-1.5 text-xs font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Reference</th>
                  <th className="py-2.5 px-4">Module</th>
                  <th className="py-2.5 px-4">Account</th>
                  <th className="py-2.5 px-4">Description</th>
                  <th className="py-2.5 px-4">Staff</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {filteredRegister.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      {t.noData}
                    </td>
                  </tr>
                ) : (
                  filteredRegister.map((tx) => {
                    const acc = workspace.accounts.find((a) => a.id === tx.accountId);
                    return (
                      <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-4 font-mono-num whitespace-nowrap">
                          {tx.transactionDate.slice(0, 10)}
                        </td>
                        <td className="py-2.5 px-4 font-mono-num font-semibold whitespace-nowrap">
                          {tx.referenceNo}
                        </td>
                        <td className="py-2.5 px-4 uppercase text-slate-500 whitespace-nowrap">
                          {tx.sourceModule || 'general'}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap text-slate-700 dark:text-slate-300">
                          {acc ? `${acc.code} · ${language === 'ha' ? acc.nameHa : acc.nameEn}` : tx.accountId}
                        </td>
                        <td className="py-2.5 px-4 text-slate-800 dark:text-slate-200">{tx.description}</td>
                        <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">
                          {tx.staffName || '—'}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono-num font-bold whitespace-nowrap ${
                            tx.direction === 'inflow'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {tx.direction === 'inflow' ? '+' : '-'}
                          {formatNaira(tx.amount)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {subTab === 'statements' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="erp-card rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {language === 'ha'
                ? 'Rahoton Riba da Asara (P&L)'
                : language === 'ar'
                ? 'قائمة الأرباح والخسائر'
                : 'Profit & Loss Statement'}
            </h3>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Net Sales Revenue</span>
                <span className="font-mono-num font-semibold">{formatNaira(financialOverview.netSales)}</span>
              </div>
              {financialOverview.salesReturns > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Less: Sales Returns & Refunds</span>
                  <span className="font-mono-num text-amber-700 dark:text-amber-400">
                    ({formatNaira(financialOverview.salesReturns)})
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Cost of Goods Sold (COGS)</span>
                <span className="font-mono-num text-red-600 dark:text-red-400">
                  -{formatNaira(financialOverview.cogs)}
                </span>
              </div>
              <div className="flex justify-between font-bold pt-1 border-t border-slate-200 dark:border-slate-800">
                <span>{t.kpiGrossProfit}</span>
                <span className="font-mono-num">{formatNaira(financialOverview.grossProfit)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Other & Investment Income</span>
                <span className="font-mono-num text-emerald-700 dark:text-emerald-400">
                  +{formatNaira(financialOverview.otherIncome)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Operating Expenses</span>
                <span className="font-mono-num text-red-600 dark:text-red-400">
                  -{formatNaira(
                    roundMoney(
                      financialOverview.totalExpenses -
                        financialOverview.totalBankCharges -
                        financialOverview.totalFxCharges -
                        financialOverview.totalDepreciationExpense -
                        financialOverview.totalPayrollExpense -
                        financialOverview.totalInvestmentLoss
                    )
                  )}
                </span>
              </div>
              {financialOverview.totalPayrollExpense > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Payroll & Employer Pension</span>
                  <span className="font-mono-num text-red-600 dark:text-red-400">
                    -{formatNaira(financialOverview.totalPayrollExpense)}
                  </span>
                </div>
              )}
              {financialOverview.totalDepreciationExpense > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Depreciation Expense (Non-Cash)</span>
                  <span className="font-mono-num text-red-600 dark:text-red-400">
                    -{formatNaira(financialOverview.totalDepreciationExpense)}
                  </span>
                </div>
              )}
              {(financialOverview.totalBankCharges > 0 || financialOverview.totalFxCharges > 0) && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Bank & FX Charges</span>
                  <span className="font-mono-num text-red-600 dark:text-red-400">
                    -{formatNaira(financialOverview.totalBankCharges + financialOverview.totalFxCharges)}
                  </span>
                </div>
              )}
              {financialOverview.totalInvestmentLoss > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Investment Losses</span>
                  <span className="font-mono-num text-red-600 dark:text-red-400">
                    -{formatNaira(financialOverview.totalInvestmentLoss)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold pt-2 border-t border-slate-200 dark:border-slate-800 text-emerald-700 dark:text-emerald-400">
                <span>{t.kpiNetProfit}</span>
                <span className="font-mono-num">{formatNaira(financialOverview.netProfit)}</span>
              </div>
            </div>
          </section>

          <section className="erp-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {language === 'ha'
                  ? 'Balance Sheet (Kadara da Bashi)'
                  : language === 'ar'
                  ? 'الميزانية العمومية'
                  : 'Balance Sheet'}
              </h3>
              <span
                className={`text-xs font-semibold ${
                  balanceSheet.balanced
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {balanceSheet.balanced ? 'A = L + E Balanced' : 'Variance Alert'}
              </span>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between font-semibold">
                <span>Total Assets</span>
                <span className="font-mono-num">{formatNaira(balanceSheet.totalAssets)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Liabilities</span>
                <span className="font-mono-num">{formatNaira(balanceSheet.totalLiabilities)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Equity + Retained Net Income</span>
                <span className="font-mono-num">{formatNaira(balanceSheet.totalEquity)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold pt-2 border-t border-slate-200 dark:border-slate-800">
                <span>Liabilities + Equity</span>
                <span className="font-mono-num">
                  {formatNaira(balanceSheet.totalLiabilities + balanceSheet.totalEquity)}
                </span>
              </div>
            </div>
          </section>

          <section className="erp-card rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {language === 'ha'
                ? 'Rahoton Gudanar Kuɗi (Cash Flow)'
                : language === 'ar'
                ? 'قائمة التدفقات النقدية'
                : 'Cash Flow Statement'}
            </h3>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Operating Cash Inflows</span>
                <span className="font-mono-num text-emerald-700 dark:text-emerald-400">
                  +{formatNaira(cashFlow.operatingInflows)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Operating Cash Outflows</span>
                <span className="font-mono-num text-red-600 dark:text-red-400">
                  -{formatNaira(cashFlow.operatingOutflows)}
                </span>
              </div>
              <div className="flex justify-between font-semibold">
                <span>Net Operating Cash Flow</span>
                <span className="font-mono-num">{formatNaira(cashFlow.netOperatingCashFlow)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Investing / Savings Net Flow</span>
                <span className="font-mono-num">{formatNaira(cashFlow.investingCashFlow)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Financing / Capital Net Flow</span>
                <span className="font-mono-num">{formatNaira(cashFlow.financingCashFlow)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold pt-2 border-t border-slate-200 dark:border-slate-800">
                <span>Net Change in Cash</span>
                <span className="font-mono-num">{formatNaira(cashFlow.netCashChange)}</span>
              </div>
            </div>
          </section>
        </div>
      )}

      {subTab === 'closing' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleClosingSubmit}
            className="lg:col-span-5 erp-card rounded-2xl p-5 space-y-4 h-fit"
          >
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {t.dailyClosing}
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Closing Date
                </label>
                <input
                  type="date"
                  value={closingDate}
                  onChange={(e) => setClosingDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.expectedCash}
                </label>
                <div className="px-3 py-2 text-sm font-mono-num font-bold bg-slate-100 dark:bg-slate-800 rounded-lg">
                  {formatNaira(expectedCash)}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Opening Cash (₦)
                </label>
                <input
                  type="number"
                  value={openingCash}
                  onChange={(e) => setOpeningCash(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.actualCash}
                </label>
                <input
                  type="number"
                  value={actualCash}
                  onChange={(e) => setActualCash(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-between text-xs font-semibold pt-1">
                <span>{t.variance}</span>
                <span
                  className={`font-mono-num ${
                    Math.abs(closingVariance) < 1
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {formatNaira(closingVariance)}
                </span>
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg cursor-pointer"
            >
              {t.submitClosing}
            </button>
          </form>

          <section className="lg:col-span-7 erp-card rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Closing History ({workspace.dailyClosings.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4 text-right">Expected</th>
                    <th className="py-2.5 px-4 text-right">Actual</th>
                    <th className="py-2.5 px-4 text-right">Variance</th>
                    <th className="py-2.5 px-4 text-right">Approval</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {workspace.dailyClosings.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-500">
                        {t.noData}
                      </td>
                    </tr>
                  ) : (
                    workspace.dailyClosings.map((dc) => (
                      <tr key={dc.id}>
                        <td className="py-2.5 px-4 font-mono-num">{dc.closingDate}</td>
                        <td className="py-2.5 px-4 text-right font-mono-num">
                          {formatNaira(dc.expectedCashInDrawer)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-num">
                          {formatNaira(dc.actualCashCounted)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-num font-bold">
                          {formatNaira(dc.cashVariance)}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          {dc.status === 'approved' ? (
                            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                              Approved
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onApproveClosing(dc.id)}
                              className="px-2.5 py-1 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer"
                            >
                              Approve
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
