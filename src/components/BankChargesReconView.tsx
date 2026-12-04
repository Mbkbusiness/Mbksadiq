import { useMemo, useState, type FormEvent } from 'react';
import { formatNaira, TRANSLATIONS, type AppLanguage } from '../lib/i18n';
import { reconcileBankStatements } from '../lib/erpAnalytics';
import type { WorkspacePayload } from '../types/erp';

interface BankChargesReconViewProps {
  workspace: WorkspacePayload;
  activeBranchId: string;
  language: AppLanguage;
  onImportBankStatement: (payload: {
    branchId: string;
    accountId: string;
    statementDate: string;
    referenceNo: string;
    description: string;
    direction: 'inflow' | 'outflow';
    amount: number;
  }) => Promise<void>;
  onRecordMissingCharge: (statementId: string) => Promise<void>;
  onSaveReconciliation: (payload: {
    branchId: string;
    accountId: string;
    statementBalance: number;
    bookBalance: number;
  }) => Promise<void>;
}

export function BankChargesReconView({
  workspace,
  activeBranchId,
  language,
  onImportBankStatement,
  onRecordMissingCharge,
  onSaveReconciliation,
}: BankChargesReconViewProps) {
  const t = TRANSLATIONS[language];
  const [subTab, setSubTab] = useState<'charges' | 'recon'>('charges');

  const bankPosAccounts = workspace.accounts.filter((a) =>
    ['bank', 'pos', 'savings'].includes(a.accountSubtype)
  );
  const [reconAccId, setReconAccId] = useState(bankPosAccounts[0]?.id || '');
  const [stmtDate, setStmtDate] = useState(new Date().toISOString().slice(0, 10));
  const [stmtRef, setStmtRef] = useState('');
  const [stmtDir, setStmtDir] = useState<'inflow' | 'outflow'>('outflow');
  const [stmtAmt, setStmtAmt] = useState('');
  const [stmtDesc, setStmtDesc] = useState('');
  const [csvBulk, setCsvBulk] = useState('');
  const selectedBookAcc = bankPosAccounts.find((a) => a.id === reconAccId) || bankPosAccounts[0];
  const [stmtClosingBal, setStmtClosingBal] = useState(selectedBookAcc?.currentBalance || '0');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const totalCharges = workspace.bankCharges.reduce((s, c) => s + Number(c.totalCharge), 0);
  const totalVat = workspace.bankCharges.reduce((s, c) => s + Number(c.vatAmount), 0);

  const reconSummary = useMemo(
    () =>
      reconcileBankStatements(
        workspace.bankStatements,
        workspace.transactions,
        reconAccId || undefined
      ),
    [workspace.bankStatements, workspace.transactions, reconAccId]
  );

  const handleManualStmt = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await onImportBankStatement({
        branchId: activeBranchId,
        accountId: reconAccId || bankPosAccounts[0]?.id || '',
        statementDate: stmtDate,
        referenceNo: stmtRef,
        description: stmtDesc || 'Bank Statement Line',
        direction: stmtDir,
        amount: Number(stmtAmt) || 0,
      });
      setStmtRef('');
      setStmtAmt('');
      setStmtDesc('');
      setMsg('Statement line imported & checked for duplicates.');
    } catch (e: any) {
      setErr(e?.message || 'Import failed');
    }
  };

  const handleBulkCsv = async () => {
    if (!csvBulk.trim()) return;
    setMsg(null);
    setErr(null);
    try {
      const lines = csvBulk
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      let imported = 0;
      for (const line of lines) {
        const parts = line.split(',').map((p) => p.trim());
        if (parts.length < 4) continue;
        const [d, ref, dirRaw, amtRaw, ...rest] = parts;
        const amt = Number(amtRaw);
        if (!Number.isFinite(amt) || amt <= 0) continue;
        await onImportBankStatement({
          branchId: activeBranchId,
          accountId: reconAccId || bankPosAccounts[0]?.id || '',
          statementDate: d || stmtDate,
          referenceNo: ref || `CSV-${Date.now().toString(36)}`,
          direction: dirRaw?.toLowerCase().includes('in') ? 'inflow' : 'outflow',
          amount: amt,
          description: rest.join(' ') || 'Imported CSV Line',
        });
        imported++;
      }
      setCsvBulk('');
      setMsg(`Imported & reconciled ${imported} CSV line(s).`);
    } catch (e: any) {
      setErr(e?.message || 'CSV import failed');
    }
  };

  return (
    <div className="space-y-6">
      {err && (
        <div
          role="alert"
          className="p-3 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-lg"
        >
          {err}
        </div>
      )}
      {msg && (
        <div className="p-3 text-xs font-medium text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 rounded-lg">
          {msg}
        </div>
      )}

      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setSubTab('charges')}
          className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
            subTab === 'charges'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {t.bankChargeRulesTitle}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('recon')}
          className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
            subTab === 'recon'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {language === 'ha'
            ? 'Daidaita Statement na Banki (Reconciliation)'
            : language === 'ar'
            ? 'مطابقة كشف الحساب البنكي'
            : 'Bank Reconciliation & Statement Import'}
        </button>
      </div>

      {subTab === 'charges' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-4 min-w-0">
              <div className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">
                {t.kpiBankCharges}
              </div>
              <div className="mt-1 font-mono-num text-sm sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                {formatNaira(totalCharges)}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-4 min-w-0">
              <div className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">
                VAT on Bank/POS Charges
              </div>
              <div className="mt-1 font-mono-num text-sm sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                {formatNaira(totalVat)}
              </div>
            </div>
            <div className="col-span-2 sm:col-span-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-4 min-w-0">
              <div className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">
                Active Charge Rules
              </div>
              <div className="mt-1 font-mono-num text-sm sm:text-lg font-bold text-teal-700 dark:text-teal-400">
                {workspace.bankChargeRules.filter((r) => r.isActive).length}
              </div>
            </div>
          </div>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {t.bankChargeRulesTitle}
              </h3>
              <span className="text-xs text-slate-500">
                {language === 'ha'
                  ? 'Ana sabunta waɗannan ƙa’idoji a Settings ba tare da taɓa lissafin baya ba'
                  : 'Effective-dated rules preserve historical ledger entries'}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                    <th className="py-2.5 px-4">Code</th>
                    <th className="py-2.5 px-4">Rule Name</th>
                    <th className="py-2.5 px-4">Channel</th>
                    <th className="py-2.5 px-4">Formula</th>
                    <th className="py-2.5 px-4">{t.effectiveFrom}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {workspace.bankChargeRules.map((rule) => (
                    <tr key={rule.id}>
                      <td className="py-2.5 px-4 font-mono-num font-semibold text-slate-700 dark:text-slate-300">
                        {rule.ruleCode}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">
                        {language === 'ha' ? rule.ruleNameHa : rule.ruleNameEn}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">
                        {rule.appliesToChannel} · {rule.appliesDirection}
                      </td>
                      <td className="py-2.5 px-4 font-mono-num">
                        {rule.calculationType === 'flat'
                          ? formatNaira(rule.flatAmount)
                          : rule.calculationType === 'percentage'
                          ? `${rule.percentageRate}%`
                          : `${formatNaira(rule.flatAmount)} + ${rule.percentageRate}%`}
                        {rule.applyVat ? ` (+${rule.vatRate}% VAT)` : ''}
                      </td>
                      <td className="py-2.5 px-4 font-mono-num text-slate-500">
                        {rule.effectiveFrom}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {t.deductedChargesLog}
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                    <th className="py-2.5 px-4">Reference</th>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-4 text-right">Base Amount</th>
                    <th className="py-2.5 px-4 text-right">Fee</th>
                    <th className="py-2.5 px-4 text-right">VAT</th>
                    <th className="py-2.5 px-4 text-right">Total Deducted</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {workspace.bankCharges.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500">
                        {t.noData}
                      </td>
                    </tr>
                  ) : (
                    workspace.bankCharges.map((chg) => (
                      <tr key={chg.id}>
                        <td className="py-2.5 px-4 font-mono-num text-slate-900 dark:text-white">
                          {chg.chargeReference}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                          {chg.chargeCategory}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-num">
                          {formatNaira(chg.baseAmount)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-num">
                          {formatNaira(chg.chargeAmount)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-num">
                          {formatNaira(chg.vatAmount)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-num font-bold text-amber-700 dark:text-amber-400">
                          {formatNaira(chg.totalCharge)}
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

      {subTab === 'recon' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500">Matched Lines</div>
              <div className="mt-1 font-mono-num text-lg font-bold text-emerald-700 dark:text-emerald-400">
                {reconSummary.matched}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500">Unmatched Lines</div>
              <div className="mt-1 font-mono-num text-lg font-bold text-amber-700 dark:text-amber-400">
                {reconSummary.unmatched}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500">Duplicate Prevented</div>
              <div className="mt-1 font-mono-num text-lg font-bold text-red-600 dark:text-red-400">
                {reconSummary.duplicates}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500">Book vs Statement Diff</div>
              <div className="mt-1 font-mono-num text-lg font-bold text-slate-900 dark:text-white">
                {formatNaira(reconSummary.discrepancy)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleManualStmt}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
            >
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Manual Bank Statement Entry
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={reconAccId}
                  onChange={(e) => setReconAccId(e.target.value)}
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {bankPosAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {language === 'ha' ? a.nameHa : a.nameEn}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  required
                  value={stmtDate}
                  onChange={(e) => setStmtDate(e.target.value)}
                  className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  required
                  value={stmtRef}
                  onChange={(e) => setStmtRef(e.target.value)}
                  placeholder="Bank Reference (e.g. TXN-DEMO-001)"
                  className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <select
                  value={stmtDir}
                  onChange={(e) => setStmtDir(e.target.value as 'inflow' | 'outflow')}
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="inflow">Credit / Inflow</option>
                  <option value="outflow">Debit / Outflow / Fee</option>
                </select>
                <input
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  value={stmtAmt}
                  onChange={(e) => setStmtAmt(e.target.value)}
                  placeholder="Amount (₦)"
                  className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  value={stmtDesc}
                  onChange={(e) => setStmtDesc(e.target.value)}
                  placeholder="Narration / Description"
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg cursor-pointer"
              >
                Import & Auto-Match Line
              </button>
            </form>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Paste Bank Statement CSV
              </h3>
              <p className="text-xs text-slate-500">
                Format per line: YYYY-MM-DD, REF, inflow|outflow, AMOUNT, Description
              </p>
              <textarea
                rows={4}
                value={csvBulk}
                onChange={(e) => setCsvBulk(e.target.value)}
                placeholder="2026-12-03, STMT-901, outflow, 53.75, SMS & Stamp Duty Fee"
                className="w-full px-3 py-2 text-xs font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <button
                type="button"
                onClick={handleBulkCsv}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-700 rounded-lg cursor-pointer"
              >
                Parse & Reconcile CSV
              </button>
            </div>
          </div>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {t.saveReconciliation}
                </h3>
                <p className="text-xs text-slate-500">
                  Book Balance: <span className="font-mono-num font-semibold">{formatNaira(selectedBookAcc?.currentBalance || 0)}</span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="number"
                  step="0.01"
                  aria-label="Statement Closing Balance"
                  value={stmtClosingBal}
                  onChange={(e) => setStmtClosingBal(e.target.value)}
                  className="px-3 py-1.5 text-xs font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <button
                  type="button"
                  onClick={async () => {
                    setMsg(null);
                    setErr(null);
                    try {
                      await onSaveReconciliation({
                        branchId: activeBranchId,
                        accountId: selectedBookAcc?.id || reconAccId,
                        statementBalance: Number(stmtClosingBal) || 0,
                        bookBalance: Number(selectedBookAcc?.currentBalance || 0),
                      });
                      setMsg('Bank reconciliation snapshot saved.');
                    } catch (e: any) {
                      setErr(e?.message || 'Save failed');
                    }
                  }}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
                >
                  {t.saveReconciliation}
                </button>
              </div>
            </div>
          </section>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Imported Statement Lines ({workspace.bankStatements.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Ref</th>
                    <th className="py-2.5 px-4">Description</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                    <th className="py-2.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {workspace.bankStatements.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500">
                        {t.noData}
                      </td>
                    </tr>
                  ) : (
                    workspace.bankStatements.map((st) => (
                      <tr key={st.id}>
                        <td className="py-2.5 px-4 font-mono-num text-slate-500">{st.statementDate}</td>
                        <td className="py-2.5 px-4 font-mono-num font-semibold">{st.referenceNo}</td>
                        <td className="py-2.5 px-4">{st.description}</td>
                        <td className="py-2.5 px-4 font-semibold">{st.status}</td>
                        <td className="py-2.5 px-4 text-right font-mono-num font-bold">
                          {st.direction === 'inflow' ? '+' : '-'}
                          {formatNaira(st.amount)}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          {(st.status === 'missing_charge' ||
                            (st.status === 'unmatched' && st.direction === 'outflow')) && (
                            <button
                              type="button"
                              onClick={async () => {
                                setMsg(null);
                                setErr(null);
                                try {
                                  await onRecordMissingCharge(st.id);
                                  setMsg(`Missing bank charge posted for ${st.referenceNo}.`);
                                } catch (e: any) {
                                  setErr(e?.message || 'Charge posting failed');
                                }
                              }}
                              className="px-2.5 py-1 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded cursor-pointer whitespace-nowrap"
                            >
                              {t.recordMissingCharge}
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

          {workspace.bankReconciliations.length > 0 && (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Saved Reconciliations ({workspace.bankReconciliations.length})
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                      <th className="py-2 px-4">Date</th>
                      <th className="py-2 px-4 text-right">Statement</th>
                      <th className="py-2 px-4 text-right">Book</th>
                      <th className="py-2 px-4 text-right">Discrepancy</th>
                      <th className="py-2 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {workspace.bankReconciliations.map((rec) => (
                      <tr key={rec.id}>
                        <td className="py-2 px-4 font-mono-num">{rec.reconciledDate}</td>
                        <td className="py-2 px-4 text-right font-mono-num">{formatNaira(rec.statementBalance)}</td>
                        <td className="py-2 px-4 text-right font-mono-num">{formatNaira(rec.bookBalance)}</td>
                        <td className="py-2 px-4 text-right font-mono-num font-bold">{formatNaira(rec.discrepancy)}</td>
                        <td className="py-2 px-4 text-right font-semibold">{rec.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
