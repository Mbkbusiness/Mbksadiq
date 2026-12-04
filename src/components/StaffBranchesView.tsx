import { useMemo, useState, type FormEvent } from 'react';
import { formatNaira, TRANSLATIONS, type AppLanguage } from '../lib/i18n';
import { calculatePayrollBreakdown } from '../lib/accounting';
import type { WorkspacePayload } from '../types/erp';

interface StaffBranchesViewProps {
  workspace: WorkspacePayload;
  activeBranchId: string;
  language: AppLanguage;
  onUpdateStaff: (
    staffId: string,
    updates: { roleId?: string; branchId?: string | null; isActive?: boolean }
  ) => Promise<void>;
  onCreateBranch: (payload: {
    code: string;
    name: string;
    city: string;
    state: string;
  }) => Promise<void>;
  onClockInShift: (payload: {
    branchId: string;
    staffId: string;
    openingCash: number;
  }) => Promise<void>;
  onClockOutShift: (payload: { shiftId: string; closingCash: number }) => Promise<void>;
  onRunPayroll: (payload: {
    branchId: string;
    staffId?: string | null;
    staffName: string;
    payPeriod: string;
    grossSalary: number;
    employeePensionRate: number;
    employerPensionRate: number;
    payeRate?: number;
    payeAmountOverride?: number;
    paymentChannel: 'bank_transfer' | 'cash';
    payDate?: string;
  }) => Promise<void>;
  onRemitPayrollLiability: (payload: {
    payrollId: string;
    liabilityType: 'paye' | 'pension';
    paymentChannel: 'bank_transfer' | 'cash';
    remitDate?: string;
  }) => Promise<void>;
}

export function StaffBranchesView({
  workspace,
  activeBranchId,
  language,
  onUpdateStaff,
  onCreateBranch,
  onClockInShift,
  onClockOutShift,
  onRunPayroll,
  onRemitPayrollLiability,
}: StaffBranchesViewProps) {
  const t = TRANSLATIONS[language];
  const [subTab, setSubTab] = useState<'staff' | 'shifts' | 'payroll' | 'branches' | 'audit'>('staff');

  const [branchCode, setBranchCode] = useState('');
  const [branchName, setBranchName] = useState('');
  const [branchCity, setBranchCity] = useState('');
  const [branchState, setBranchState] = useState('');

  const [shiftStaffId, setShiftStaffId] = useState(
    workspace.me.profile.id || workspace.staff[0]?.id || ''
  );
  const [openingCash, setOpeningCash] = useState('50000');
  const [closingAmounts, setClosingAmounts] = useState<Record<string, string>>({});

  // Payroll, Pension & PAYE state
  const [payStaffId, setPayStaffId] = useState(workspace.staff[0]?.id || '');
  const [payPeriod, setPayPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [grossSalary, setGrossSalary] = useState('100000');
  const [empPensionRate, setEmpPensionRate] = useState('8');
  const [employerPensionRate, setEmployerPensionRate] = useState('10');
  const [payeMode, setPayeMode] = useState<'amount' | 'rate'>('amount');
  const [payeValue, setPayeValue] = useState('5000');
  const [payChannel, setPayChannel] = useState<'bank_transfer' | 'cash'>('bank_transfer');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));

  const payrollPreview = useMemo(
    () =>
      calculatePayrollBreakdown({
        grossSalary: Number(grossSalary) || 0,
        employeePensionRate: Number(empPensionRate) || 0,
        employerPensionRate: Number(employerPensionRate) || 0,
        payeRate: payeMode === 'rate' ? Number(payeValue) || 0 : undefined,
        payeAmountOverride: payeMode === 'amount' ? Number(payeValue) || 0 : undefined,
      }),
    [grossSalary, empPensionRate, employerPensionRate, payeMode, payeValue]
  );

  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const handleAddBranch = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await onCreateBranch({
        code: branchCode,
        name: branchName,
        city: branchCity,
        state: branchState,
      });
      setBranchCode('');
      setBranchName('');
      setBranchCity('');
      setBranchState('');
      setMsg('New branch created.');
    } catch (e: any) {
      setErr(e?.message || 'Failed to create branch');
    }
  };

  const handleClockIn = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await onClockInShift({
        branchId: activeBranchId,
        staffId: shiftStaffId,
        openingCash: Number(openingCash) || 0,
      });
      setMsg('Staff shift clocked in.');
    } catch (e: any) {
      setErr(e?.message || 'Clock in failed');
    }
  };

  const handleClockOut = async (shiftId: string) => {
    setMsg(null);
    setErr(null);
    try {
      await onClockOutShift({
        shiftId,
        closingCash: Number(closingAmounts[shiftId] ?? 0) || 0,
      });
      setMsg('Staff shift closed.');
    } catch (e: any) {
      setErr(e?.message || 'Clock out failed');
    }
  };

  const handleRunPayroll = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      const member = workspace.staff.find((s) => s.id === payStaffId);
      await onRunPayroll({
        branchId: activeBranchId,
        staffId: member?.id || null,
        staffName: member?.fullName || workspace.me.profile.fullName,
        payPeriod,
        grossSalary: Number(grossSalary) || 0,
        employeePensionRate: Number(empPensionRate) || 0,
        employerPensionRate: Number(employerPensionRate) || 0,
        payeRate: payeMode === 'rate' ? Number(payeValue) || 0 : undefined,
        payeAmountOverride: payeMode === 'amount' ? Number(payeValue) || 0 : undefined,
        paymentChannel: payChannel,
        payDate,
      });
      setMsg('Payroll, Pension & PAYE posted cleanly.');
    } catch (e: any) {
      setErr(e?.message || 'Payroll posting failed');
    }
  };

  const handleRemit = async (payrollId: string, liabilityType: 'paye' | 'pension') => {
    setMsg(null);
    setErr(null);
    try {
      await onRemitPayrollLiability({
        payrollId,
        liabilityType,
        paymentChannel: payChannel,
        remitDate: payDate,
      });
      setMsg(`${liabilityType.toUpperCase()} liability remitted.`);
    } catch (e: any) {
      setErr(e?.message || 'Remittance failed');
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
        <div className="p-3 text-xs font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg">
          {msg}
        </div>
      )}

      <div className="flex flex-wrap gap-1 p-1.5 bg-white dark:bg-[#0f161b] border border-slate-200/80 dark:border-slate-800 rounded-2xl w-fit shadow-xs">
        {[
          { id: 'staff', label: language === 'ha' ? 'Ma’aikata da Iko (Roles)' : language === 'ar' ? 'الموظفون والصلاحيات' : 'Staff & Permissions' },
          { id: 'shifts', label: language === 'ha' ? 'Shift & Cash Drawer' : language === 'ar' ? 'المناوبات' : 'Shifts (Clock In/Out)' },
          { id: 'payroll', label: t.payrollTab },
          { id: 'branches', label: language === 'ha' ? 'Rassa (Branches)' : language === 'ar' ? 'الفروع' : 'Branches' },
          { id: 'audit', label: t.auditLogsTitle },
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

      {subTab === 'staff' && (
        <div className="space-y-6">
          <section className="erp-card rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {t.branchesAndStaff} ({workspace.staff.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                    <th className="py-2.5 px-4">Staff Name</th>
                    <th className="py-2.5 px-4">Email</th>
                    <th className="py-2.5 px-4">Role</th>
                    <th className="py-2.5 px-4">Branch</th>
                    <th className="py-2.5 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {workspace.staff.map((st) => (
                    <tr key={st.id}>
                      <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white">
                        {st.fullName}
                      </td>
                      <td className="py-2.5 px-4 text-slate-500">{st.email || '-'}</td>
                      <td className="py-2.5 px-4">
                        <select
                          aria-label={`Role for ${st.fullName}`}
                          value={st.roleId}
                          onChange={(e) => onUpdateStaff(st.id, { roleId: e.target.value })}
                          className="px-2 py-1 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
                        >
                          {workspace.roles.map((r) => (
                            <option key={r.id} value={r.id}>
                              {language === 'ha' ? r.nameHa : r.nameEn}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-4">
                        <select
                          aria-label={`Branch for ${st.fullName}`}
                          value={st.branchId || ''}
                          onChange={(e) =>
                            onUpdateStaff(st.id, { branchId: e.target.value || null })
                          }
                          className="px-2 py-1 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
                        >
                          <option value="">All Branches</option>
                          {workspace.branches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onUpdateStaff(st.id, { isActive: !st.isActive })}
                          className={`px-2.5 py-1 text-xs font-semibold rounded border cursor-pointer ${
                            st.isActive
                              ? 'text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
                              : 'text-red-700 dark:text-red-400 border-red-200 dark:border-red-800'
                          }`}
                        >
                          {st.isActive ? 'Active' : 'Suspended'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="erp-card rounded-2xl p-5">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white mb-3">
              Roles & Permissions Matrix
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {workspace.roles.map((role) => {
                const permIds = new Set(
                  workspace.rolePermissions
                    .filter((rp) => rp.roleId === role.id)
                    .map((rp) => rp.permissionId)
                );
                const perms = workspace.permissions.filter((p) => permIds.has(p.id));
                return (
                  <div
                    key={role.id}
                    className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-lg space-y-2"
                  >
                    <div className="font-semibold text-sm text-slate-900 dark:text-white">
                      {language === 'ha' ? role.nameHa : role.nameEn} ({role.code})
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      {perms.length === 0
                        ? 'Default limited POS access'
                        : perms
                            .map((p) => (language === 'ha' ? p.nameHa : p.nameEn))
                            .join(' · ')}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {subTab === 'shifts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleClockIn}
            className="lg:col-span-4 erp-card rounded-2xl p-5 space-y-3 h-fit"
          >
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Start Staff Shift (Clock In)
            </h3>
            <select
              value={shiftStaffId}
              onChange={(e) => setShiftStaffId(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              {workspace.staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="0"
              required
              value={openingCash}
              onChange={(e) => setOpeningCash(e.target.value)}
              placeholder="Opening Cash Float (₦)"
              className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
            <button
              type="submit"
              className="w-full py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg cursor-pointer"
            >
              Clock In
            </button>
          </form>

          <section className="lg:col-span-8 erp-card rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Shift Log ({workspace.staffShifts.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                    <th className="py-2.5 px-4">Staff</th>
                    <th className="py-2.5 px-4">Clock In</th>
                    <th className="py-2.5 px-4 text-right">Opening Cash</th>
                    <th className="py-2.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {workspace.staffShifts.map((sh) => {
                    const member = workspace.staff.find((s) => s.id === sh.staffId);
                    return (
                      <tr key={sh.id}>
                        <td className="py-2.5 px-4 font-semibold">{member?.fullName || sh.staffId}</td>
                        <td className="py-2.5 px-4 font-mono-num text-slate-500">
                          {sh.clockInAt.slice(0, 16).replace('T', ' ')}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-num">
                          {formatNaira(sh.openingCash)}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          {sh.status === 'open' ? (
                            <div className="inline-flex items-center gap-1.5">
                              <input
                                type="number"
                                min="0"
                                placeholder="Closing ₦"
                                value={closingAmounts[sh.id] ?? sh.openingCash}
                                onChange={(e) =>
                                  setClosingAmounts((prev) => ({
                                    ...prev,
                                    [sh.id]: e.target.value,
                                  }))
                                }
                                className="w-24 px-2 py-1 text-xs font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
                              />
                              <button
                                type="button"
                                onClick={() => handleClockOut(sh.id)}
                                className="px-2.5 py-1 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer"
                              >
                                Clock Out
                              </button>
                            </div>
                          ) : (
                            <span className="font-mono-num text-slate-500">
                              Closed ({formatNaira(sh.closingCash || 0)})
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {subTab === 'payroll' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleRunPayroll}
            className="lg:col-span-5 erp-card rounded-2xl p-5 space-y-3 h-fit"
          >
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {t.payrollTab}
            </h3>
            <p className="text-xs text-slate-500">
              Customizable Employee & Employer Pension rates + PAYE Tax Withholding (tracked under 2110 PAYE & 2120 Pension Liabilities).
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={payStaffId}
                onChange={(e) => setPayStaffId(e.target.value)}
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {workspace.staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName}
                  </option>
                ))}
              </select>
              <input
                type="month"
                value={payPeriod}
                onChange={(e) => setPayPeriod(e.target.value)}
                required
                className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={grossSalary}
                onChange={(e) => setGrossSalary(e.target.value)}
                placeholder="Gross Salary (₦)"
                className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <select
                value={payChannel}
                onChange={(e) => setPayChannel(e.target.value as any)}
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cash">Cash in Hand</option>
              </select>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Employee Pension %</label>
                <input
                  type="number"
                  min="0"
                  max="50"
                  step="0.1"
                  value={empPensionRate}
                  onChange={(e) => setEmpPensionRate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Employer Pension %</label>
                <input
                  type="number"
                  min="0"
                  max="50"
                  step="0.1"
                  value={employerPensionRate}
                  onChange={(e) => setEmployerPensionRate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <select
                value={payeMode}
                onChange={(e) => setPayeMode(e.target.value as any)}
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="amount">PAYE Fixed Amount (₦)</option>
                <option value="rate">PAYE Percentage (%)</option>
              </select>
              <input
                type="number"
                min="0"
                step="0.01"
                value={payeValue}
                onChange={(e) => setPayeValue(e.target.value)}
                placeholder={payeMode === 'amount' ? 'PAYE (₦)' : 'PAYE (%)'}
                className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="date"
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                className="sm:col-span-2 px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-lg text-xs space-y-1">
              <div className="flex justify-between">
                <span>Employee Pension ({empPensionRate}%):</span>
                <span className="font-mono-num">{formatNaira(payrollPreview.employeePension)}</span>
              </div>
              <div className="flex justify-between">
                <span>Employer Pension ({employerPensionRate}%):</span>
                <span className="font-mono-num">{formatNaira(payrollPreview.employerPension)}</span>
              </div>
              <div className="flex justify-between font-semibold">
                <span>Total Pension Remittance:</span>
                <span className="font-mono-num">{formatNaira(payrollPreview.totalPension)}</span>
              </div>
              <div className="flex justify-between">
                <span>PAYE Tax Payable:</span>
                <span className="font-mono-num">{formatNaira(payrollPreview.payeAmount)}</span>
              </div>
              <div className="flex justify-between font-bold text-emerald-700 dark:text-emerald-400 pt-1 border-t border-slate-200 dark:border-slate-700">
                <span>Net Salary Paid:</span>
                <span className="font-mono-num">{formatNaira(payrollPreview.netSalary)}</span>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg cursor-pointer"
            >
              Post Payroll & Withholding
            </button>
          </form>

          <section className="lg:col-span-7 erp-card rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Payroll, Pension & PAYE Register ({(workspace.payrollRuns || []).length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                    <th className="py-2.5 px-4">Staff / Period</th>
                    <th className="py-2.5 px-4 text-right">Gross</th>
                    <th className="py-2.5 px-4 text-right">Net Paid</th>
                    <th className="py-2.5 px-4 text-right">PAYE</th>
                    <th className="py-2.5 px-4 text-right">Pension</th>
                    <th className="py-2.5 px-4 text-right">Remit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {(workspace.payrollRuns || []).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500">
                        {t.noData}
                      </td>
                    </tr>
                  ) : (
                    (workspace.payrollRuns || []).map((pr) => (
                      <tr key={pr.id}>
                        <td className="py-2.5 px-4">
                          <div className="font-semibold text-slate-900 dark:text-white">{pr.staffName}</div>
                          <div className="text-[11px] font-mono-num text-slate-500">
                            {pr.payPeriod} · {pr.payDate}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-num">{formatNaira(pr.grossSalary)}</td>
                        <td className="py-2.5 px-4 text-right font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                          {formatNaira(pr.netSalary)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-num">{formatNaira(pr.payeAmount)}</td>
                        <td className="py-2.5 px-4 text-right font-mono-num">{formatNaira(pr.totalPension)}</td>
                        <td className="py-2.5 px-4 text-right">
                          <div className="inline-flex gap-1">
                            {pr.payeStatus === 'pending' && Number(pr.payeAmount) > 0 ? (
                              <button
                                type="button"
                                onClick={() => handleRemit(pr.id, 'paye')}
                                className="px-2 py-1 text-[11px] font-semibold bg-amber-600 text-white rounded cursor-pointer"
                              >
                                Remit PAYE
                              </button>
                            ) : (
                              <span className="text-[11px] text-emerald-700 dark:text-emerald-400">PAYE OK</span>
                            )}
                            {pr.pensionStatus === 'pending' && Number(pr.totalPension) > 0 ? (
                              <button
                                type="button"
                                onClick={() => handleRemit(pr.id, 'pension')}
                                className="px-2 py-1 text-[11px] font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded cursor-pointer"
                              >
                                Remit Pen
                              </button>
                            ) : (
                              <span className="text-[11px] text-emerald-700 dark:text-emerald-400">Pen OK</span>
                            )}
                          </div>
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

      {subTab === 'branches' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddBranch}
            className="lg:col-span-5 erp-card rounded-2xl p-5 space-y-3 h-fit"
          >
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {t.addBranch}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                value={branchCode}
                onChange={(e) => setBranchCode(e.target.value)}
                placeholder="Branch Code (LAG-03)"
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                required
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                placeholder="Branch Name"
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                required
                value={branchCity}
                onChange={(e) => setBranchCity(e.target.value)}
                placeholder="City"
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                required
                value={branchState}
                onChange={(e) => setBranchState(e.target.value)}
                placeholder="State"
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
            >
              {t.addBranch}
            </button>
          </form>

          <section className="lg:col-span-7 erp-card rounded-2xl p-5 space-y-2">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white mb-2">
              Active Branches ({workspace.branches.length})
            </h3>
            {workspace.branches.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800/60 rounded-lg text-xs"
              >
                <div>
                  <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                    {b.code}
                  </span>{' '}
                  · {b.name}
                  <div className="text-slate-500 mt-0.5">
                    {b.city}, {b.state}
                  </div>
                </div>
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                  {b.isHeadOffice ? 'Head Office' : 'Branch'}
                </span>
              </div>
            ))}
          </section>
        </div>
      )}

      {subTab === 'audit' && (
        <section className="erp-card rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {t.auditLogsTitle} ({workspace.auditLogs.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-4">Action</th>
                  <th className="py-2.5 px-4">Table</th>
                  <th className="py-2.5 px-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {workspace.auditLogs.slice(0, 40).map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 px-4 font-mono-num text-slate-500">
                      {log.createdAt.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="py-2 px-4 font-semibold">{log.action}</td>
                    <td className="py-2 px-4 font-mono-num">{log.tableName}</td>
                    <td className="py-2 px-4 text-slate-600 dark:text-slate-400 truncate max-w-md">
                      {log.newData ? JSON.stringify(log.newData) : log.recordId || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
