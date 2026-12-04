import { useState, type FormEvent } from 'react';
import { formatNaira, TRANSLATIONS, type AppLanguage } from '../lib/i18n';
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
}

export function StaffBranchesView({
  workspace,
  activeBranchId,
  language,
  onUpdateStaff,
  onCreateBranch,
  onClockInShift,
  onClockOutShift,
}: StaffBranchesViewProps) {
  const t = TRANSLATIONS[language];
  const [subTab, setSubTab] = useState<'staff' | 'shifts' | 'branches' | 'audit'>('staff');

  const [branchCode, setBranchCode] = useState('');
  const [branchName, setBranchName] = useState('');
  const [branchCity, setBranchCity] = useState('');
  const [branchState, setBranchState] = useState('');

  const [shiftStaffId, setShiftStaffId] = useState(
    workspace.me.profile.id || workspace.staff[0]?.id || ''
  );
  const [openingCash, setOpeningCash] = useState('50000');
  const [closingAmounts, setClosingAmounts] = useState<Record<string, string>>({});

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
        {[
          { id: 'staff', label: language === 'ha' ? 'Ma’aikata da Iko (Roles)' : language === 'ar' ? 'الموظفون والصلاحيات' : 'Staff & Permissions' },
          { id: 'shifts', label: language === 'ha' ? 'Shift & Cash Drawer' : language === 'ar' ? 'المناوبات' : 'Shifts (Clock In/Out)' },
          { id: 'branches', label: language === 'ha' ? 'Rassa (Branches)' : language === 'ar' ? 'الفروع' : 'Branches' },
          { id: 'audit', label: t.auditLogsTitle },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id as any)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              subTab === tab.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subTab === 'staff' && (
        <div className="space-y-6">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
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

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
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
            className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 h-fit"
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
              className="w-full py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg cursor-pointer"
            >
              Clock In
            </button>
          </form>

          <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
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
                                className="px-2.5 py-1 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-700 rounded cursor-pointer"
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

      {subTab === 'branches' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddBranch}
            className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 h-fit"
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
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-700 rounded-lg cursor-pointer"
            >
              {t.addBranch}
            </button>
          </form>

          <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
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
                <span className="font-semibold text-teal-700 dark:text-teal-400">
                  {b.isHeadOffice ? 'Head Office' : 'Branch'}
                </span>
              </div>
            ))}
          </section>
        </div>
      )}

      {subTab === 'audit' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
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
