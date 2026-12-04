import { useState, type FormEvent } from 'react';
import { formatNaira, TRANSLATIONS, type AppLanguage } from '../lib/i18n';
import type { WorkspacePayload } from '../types/erp';

interface PartnersDebtsViewProps {
  workspace: WorkspacePayload;
  activeBranchId: string;
  language: AppLanguage;
  onCreateCustomer: (payload: {
    fullName: string;
    phone: string;
    address: string;
    creditLimit: number;
  }) => Promise<void>;
  onCreateSupplier: (payload: {
    name: string;
    phone: string;
    address: string;
  }) => Promise<void>;
  onCollectReceivable: (payload: {
    receivableId: string;
    amount: number;
    paymentChannel: 'cash' | 'bank_transfer' | 'pos';
  }) => Promise<void>;
  onPayPayable: (payload: {
    payableId: string;
    amount: number;
    paymentChannel: 'cash' | 'bank_transfer';
  }) => Promise<void>;
}

export function PartnersDebtsView({
  workspace,
  language,
  onCreateCustomer,
  onCreateSupplier,
  onCollectReceivable,
  onPayPayable,
}: PartnersDebtsViewProps) {
  const t = TRANSLATIONS[language];
  const [subTab, setSubTab] = useState<'customers' | 'suppliers'>('customers');

  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custLimit, setCustLimit] = useState('250000');

  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supAddress, setSupAddress] = useState('');

  const [collectAmounts, setCollectAmounts] = useState<Record<string, string>>({});
  const [collectChannel, setCollectChannel] = useState<'cash' | 'bank_transfer' | 'pos'>('cash');

  const [payAmounts, setPayAmounts] = useState<Record<string, string>>({});
  const [payChannel, setPayChannel] = useState<'cash' | 'bank_transfer'>('bank_transfer');

  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const handleAddCustomer = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await onCreateCustomer({
        fullName: custName,
        phone: custPhone,
        address: custAddress,
        creditLimit: Number(custLimit) || 0,
      });
      setCustName('');
      setCustPhone('');
      setCustAddress('');
      setMsg(
        language === 'ha'
          ? 'An ƙara sabon abokin ciniki.'
          : language === 'ar'
          ? 'تمت إضافة العميل بنجاح.'
          : 'Customer added successfully.'
      );
    } catch (e: any) {
      setErr(e?.message || 'Failed to add customer');
    }
  };

  const handleAddSupplier = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await onCreateSupplier({
        name: supName,
        phone: supPhone,
        address: supAddress,
      });
      setSupName('');
      setSupPhone('');
      setSupAddress('');
      setMsg(
        language === 'ha'
          ? 'An ƙara sabon mai kawo kaya.'
          : language === 'ar'
          ? 'تمت إضافة المورد بنجاح.'
          : 'Supplier added successfully.'
      );
    } catch (e: any) {
      setErr(e?.message || 'Failed to add supplier');
    }
  };

  const handleCollect = async (recId: string, maxDue: number) => {
    setMsg(null);
    setErr(null);
    const amt = Math.min(maxDue, Math.max(0, Number(collectAmounts[recId] ?? maxDue)));
    if (amt <= 0) return;
    try {
      await onCollectReceivable({ receivableId: recId, amount: amt, paymentChannel: collectChannel });
      setCollectAmounts((prev) => ({ ...prev, [recId]: '' }));
      setMsg(
        language === 'ha'
          ? `An karɓi biyan ${formatNaira(amt)}.`
          : language === 'ar'
          ? `تم تحصيل مبلغ ${formatNaira(amt)}.`
          : `Collected ${formatNaira(amt)}.`
      );
    } catch (e: any) {
      setErr(e?.message || 'Failed to collect payment');
    }
  };

  const handlePaySupplier = async (payId: string, maxDue: number) => {
    setMsg(null);
    setErr(null);
    const amt = Math.min(maxDue, Math.max(0, Number(payAmounts[payId] ?? maxDue)));
    if (amt <= 0) return;
    try {
      await onPayPayable({ payableId: payId, amount: amt, paymentChannel: payChannel });
      setPayAmounts((prev) => ({ ...prev, [payId]: '' }));
      setMsg(
        language === 'ha'
          ? `An biya mai kaya ${formatNaira(amt)}.`
          : language === 'ar'
          ? `تم سداد مبلغ ${formatNaira(amt)} للمورد.`
          : `Paid supplier ${formatNaira(amt)}.`
      );
    } catch (e: any) {
      setErr(e?.message || 'Failed to pay supplier');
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
          onClick={() => setSubTab('customers')}
          className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
            subTab === 'customers'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {language === 'ha'
            ? 'Abokan Ciniki da Basussuka'
            : language === 'ar'
            ? 'العملاء والذمم المدينة'
            : 'Customers & Receivables'}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('suppliers')}
          className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
            subTab === 'suppliers'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {language === 'ha'
            ? 'Masu Kawo Kaya da Bashinmu'
            : language === 'ar'
            ? 'الموردون والذمم الدائنة'
            : 'Suppliers & Payables'}
        </button>
      </div>

      {subTab === 'customers' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleAddCustomer}
              className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 h-fit"
            >
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {language === 'ha'
                  ? 'Ƙara Sabon Abokin Ciniki'
                  : language === 'ar'
                  ? 'إضافة عميل جديد'
                  : 'Register Customer'}
              </h3>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.fullNameLabel}
                </label>
                <input
                  required
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  placeholder="Alhaji Bello Trading"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Phone
                </label>
                <input
                  value={custPhone}
                  onChange={(e) => setCustPhone(e.target.value)}
                  placeholder="+234 803..."
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Address
                </label>
                <input
                  value={custAddress}
                  onChange={(e) => setCustAddress(e.target.value)}
                  placeholder="Kano / Abuja"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Credit Limit (₦)
                </label>
                <input
                  type="number"
                  min="0"
                  value={custLimit}
                  onChange={(e) => setCustLimit(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                {t.save}
              </button>
            </form>

            <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {t.receivablesTitle}
                </h3>
                <select
                  aria-label={t.paymentChannel}
                  value={collectChannel}
                  onChange={(e) => setCollectChannel(e.target.value as any)}
                  className="px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="cash">{t.channelCash}</option>
                  <option value="bank_transfer">{t.channelBankTransfer}</option>
                  <option value="pos">{t.channelPos}</option>
                </select>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                      <th className="py-2.5 px-4">Ref</th>
                      <th className="py-2.5 px-4">{t.customerLabel}</th>
                      <th className="py-2.5 px-4 text-right">Due (₦)</th>
                      <th className="py-2.5 px-4 text-right">{t.collectPayment}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {workspace.receivables.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-slate-500">
                          {t.noData}
                        </td>
                      </tr>
                    ) : (
                      workspace.receivables.map((rec) => {
                        const cust = workspace.customers.find((c) => c.id === rec.customerId);
                        const due = Number(rec.balanceDue || 0);
                        return (
                          <tr key={rec.id}>
                            <td className="py-2.5 px-4 font-mono-num font-semibold text-slate-900 dark:text-white">
                              {rec.referenceNo}
                            </td>
                            <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                              {cust?.fullName || rec.customerId}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono-num font-bold text-red-600 dark:text-red-400">
                              {formatNaira(due)}
                            </td>
                            <td className="py-2.5 px-4 text-right">
                              {due > 0 ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <input
                                    type="number"
                                    min="1"
                                    max={due}
                                    value={collectAmounts[rec.id] ?? String(due)}
                                    onChange={(e) =>
                                      setCollectAmounts((prev) => ({
                                        ...prev,
                                        [rec.id]: e.target.value,
                                      }))
                                    }
                                    className="w-24 px-2 py-1 text-xs font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleCollect(rec.id, due)}
                                    className="px-2.5 py-1 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded cursor-pointer whitespace-nowrap"
                                  >
                                    {t.collectPayment}
                                  </button>
                                </div>
                              ) : (
                                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                                  Settled
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {language === 'ha'
                  ? `Jerin Abokan Ciniki (${workspace.customers.length})`
                  : language === 'ar'
                  ? `قائمة العملاء (${workspace.customers.length})`
                  : `Customer Directory (${workspace.customers.length})`}
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                    <th className="py-2.5 px-4">Code</th>
                    <th className="py-2.5 px-4">Name</th>
                    <th className="py-2.5 px-4">Phone</th>
                    <th className="py-2.5 px-4 text-right">Credit Limit</th>
                    <th className="py-2.5 px-4 text-right">Current Debt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {workspace.customers.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 px-4 font-mono-num text-slate-500">{c.customerCode}</td>
                      <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white">
                        {c.fullName}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">
                        {c.phone || '-'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num">
                        {formatNaira(c.creditLimit)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num font-bold text-amber-700 dark:text-amber-400">
                        {formatNaira(c.currentDebt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {subTab === 'suppliers' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleAddSupplier}
              className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 h-fit"
            >
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {language === 'ha'
                  ? 'Ƙara Sabon Mai Kawo Kaya'
                  : language === 'ar'
                  ? 'إضافة مورد جديد'
                  : 'Register Supplier'}
              </h3>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Supplier Name
                </label>
                <input
                  required
                  value={supName}
                  onChange={(e) => setSupName(e.target.value)}
                  placeholder="Northern Agro Mills"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Phone
                </label>
                <input
                  value={supPhone}
                  onChange={(e) => setSupPhone(e.target.value)}
                  placeholder="+234 805..."
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Address
                </label>
                <input
                  value={supAddress}
                  onChange={(e) => setSupAddress(e.target.value)}
                  placeholder="Sharada / Bompai"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-700 rounded-lg cursor-pointer"
              >
                {t.save}
              </button>
            </form>

            <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {t.payablesTitle}
                </h3>
                <select
                  aria-label={t.paymentChannel}
                  value={payChannel}
                  onChange={(e) => setPayChannel(e.target.value as any)}
                  className="px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="bank_transfer">{t.channelBankTransfer}</option>
                  <option value="cash">{t.channelCash}</option>
                </select>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                      <th className="py-2.5 px-4">Ref</th>
                      <th className="py-2.5 px-4">{t.supplierLabel}</th>
                      <th className="py-2.5 px-4 text-right">Due (₦)</th>
                      <th className="py-2.5 px-4 text-right">{t.paySupplier}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {workspace.payables.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-slate-500">
                          {t.noData}
                        </td>
                      </tr>
                    ) : (
                      workspace.payables.map((pay) => {
                        const sup = workspace.suppliers.find((s) => s.id === pay.supplierId);
                        const due = Number(pay.balanceDue || 0);
                        return (
                          <tr key={pay.id}>
                            <td className="py-2.5 px-4 font-mono-num font-semibold text-slate-900 dark:text-white">
                              {pay.referenceNo}
                            </td>
                            <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                              {sup?.name || pay.supplierId}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono-num font-bold text-amber-700 dark:text-amber-400">
                              {formatNaira(due)}
                            </td>
                            <td className="py-2.5 px-4 text-right">
                              {due > 0 ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <input
                                    type="number"
                                    min="1"
                                    max={due}
                                    value={payAmounts[pay.id] ?? String(due)}
                                    onChange={(e) =>
                                      setPayAmounts((prev) => ({
                                        ...prev,
                                        [pay.id]: e.target.value,
                                      }))
                                    }
                                    className="w-24 px-2 py-1 text-xs font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handlePaySupplier(pay.id, due)}
                                    className="px-2.5 py-1 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-700 rounded cursor-pointer whitespace-nowrap"
                                  >
                                    {t.paySupplier}
                                  </button>
                                </div>
                              ) : (
                                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                                  Settled
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {language === 'ha'
                  ? `Jerin Masu Kawo Kaya (${workspace.suppliers.length})`
                  : language === 'ar'
                  ? `قائمة الموردين (${workspace.suppliers.length})`
                  : `Supplier Directory (${workspace.suppliers.length})`}
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                    <th className="py-2.5 px-4">Code</th>
                    <th className="py-2.5 px-4">Supplier Name</th>
                    <th className="py-2.5 px-4">Phone</th>
                    <th className="py-2.5 px-4">Address</th>
                    <th className="py-2.5 px-4 text-right">Balance Due</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {workspace.suppliers.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 px-4 font-mono-num text-slate-500">{s.supplierCode}</td>
                      <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white">
                        {s.name}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">
                        {s.phone || '-'}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">
                        {s.address || '-'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num font-bold text-amber-700 dark:text-amber-400">
                        {formatNaira(s.currentBalance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
