import { useState, type FormEvent } from 'react';
import { formatNaira, TRANSLATIONS, type AppLanguage } from '../lib/i18n';
import type { WorkspacePayload } from '../types/erp';

interface TreasuryCapitalViewProps {
  workspace: WorkspacePayload;
  activeBranchId: string;
  language: AppLanguage;
  onCreateBankOrPosAccount: (payload: {
    code: string;
    nameEn: string;
    nameHa: string;
    subtype: 'bank' | 'pos';
    bankName?: string;
    accountNumber?: string;
    posProvider?: string;
  }) => Promise<void>;
  onCreateSavingsAccount: (payload: {
    branchId: string;
    ledgerAccountId: string;
    accountCode: string;
    title: string;
    purpose: string;
    targetAmount: number;
  }) => Promise<void>;
  onSavingsTxn: (payload: {
    branchId: string;
    savingsAccountId: string;
    counterAccountId: string;
    txnType: 'deposit' | 'withdrawal';
    amount: number;
  }) => Promise<void>;
  onTransfer: (payload: {
    branchId: string;
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    transferChannel: 'cash' | 'bank_transfer' | 'pos' | 'internal';
  }) => Promise<void>;
  onRecordExpense: (payload: {
    branchId: string;
    category: string;
    title: string;
    amount: number;
    paymentChannel: 'cash' | 'bank_transfer' | 'pos';
    vendorName?: string;
  }) => Promise<void>;
  onCreateShareholder: (payload: {
    fullName: string;
    phone: string;
    ownershipPct: number;
  }) => Promise<void>;
  onRecordInvestment: (payload: {
    branchId: string;
    shareholderId?: string | null;
    entryType: 'initial_capital' | 'additional_capital' | 'owner_withdrawal' | 'profit_distribution';
    amount: number;
    notes: string;
    capitalAccId: string;
    cashOrBankAccId: string;
  }) => Promise<void>;
}

export function TreasuryCapitalView({
  workspace,
  activeBranchId,
  language,
  onCreateBankOrPosAccount,
  onCreateSavingsAccount,
  onSavingsTxn,
  onTransfer,
  onRecordExpense,
  onCreateShareholder,
  onRecordInvestment,
}: TreasuryCapitalViewProps) {
  const t = TRANSLATIONS[language];
  const [subTab, setSubTab] = useState<'accounts' | 'savings' | 'expenses' | 'capital'>('accounts');

  const liquidityAccounts = workspace.accounts.filter((a) =>
    ['cash', 'bank', 'pos', 'savings'].includes(a.accountSubtype)
  );
  const cashBankPos = workspace.accounts.filter((a) =>
    ['cash', 'bank', 'pos'].includes(a.accountSubtype)
  );
  const savingsLedgerAcc =
    workspace.accounts.find((a) => a.accountSubtype === 'savings') || workspace.accounts[0];
  const capitalLedgerAcc =
    workspace.accounts.find((a) => a.accountSubtype === 'owner_capital') || workspace.accounts[0];

  const [accCode, setAccCode] = useState('');
  const [accName, setAccName] = useState('');
  const [accSubtype, setAccSubtype] = useState<'bank' | 'pos'>('bank');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');

  const [fromAcc, setFromAcc] = useState(cashBankPos[0]?.id || '');
  const [toAcc, setToAcc] = useState(cashBankPos[1]?.id || cashBankPos[0]?.id || '');
  const [trfAmt, setTrfAmt] = useState('');

  const [savCode, setSavCode] = useState('');
  const [savTitle, setSavTitle] = useState('');
  const [savPurpose, setSavPurpose] = useState('');
  const [savTarget, setSavTarget] = useState('1000000');

  const [savId, setSavId] = useState(workspace.savingsAccounts[0]?.id || '');
  const [savCounter, setSavCounter] = useState(cashBankPos[0]?.id || '');
  const [savType, setSavType] = useState<'deposit' | 'withdrawal'>('deposit');
  const [savAmt, setSavAmt] = useState('');

  const [expCat, setExpCat] = useState('Utilities');
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expChannel, setExpChannel] = useState<'cash' | 'bank_transfer' | 'pos'>('cash');
  const [expVendor, setExpVendor] = useState('');

  const [shrName, setShrName] = useState('');
  const [shrPhone, setShrPhone] = useState('');
  const [shrPct, setShrPct] = useState('25');

  const [invShrId, setInvShrId] = useState(workspace.shareholders[0]?.id || '');
  const [invType, setInvType] = useState<
    'initial_capital' | 'additional_capital' | 'owner_withdrawal' | 'profit_distribution'
  >('additional_capital');
  const [invAmount, setInvAmount] = useState('');
  const [invAccount, setInvAccount] = useState(cashBankPos[0]?.id || '');
  const [invNotes, setInvNotes] = useState('');

  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const handleCreateAccount = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await onCreateBankOrPosAccount({
        code: accCode,
        nameEn: accName,
        nameHa: accName,
        subtype: accSubtype,
        bankName: accSubtype === 'bank' ? bankName : undefined,
        accountNumber: accountNumber || undefined,
        posProvider: accSubtype === 'pos' ? bankName : undefined,
      });
      setAccCode('');
      setAccName('');
      setBankName('');
      setAccountNumber('');
      setMsg('Bank/POS ledger account added.');
    } catch (e: any) {
      setErr(e?.message || 'Account creation failed');
    }
  };

  const handleTransfer = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await onTransfer({
        branchId: activeBranchId,
        fromAccountId: fromAcc,
        toAccountId: toAcc,
        amount: Number(trfAmt) || 0,
        transferChannel: 'internal',
      });
      setTrfAmt('');
      setMsg('Internal transfer completed.');
    } catch (e: any) {
      setErr(e?.message || 'Transfer failed');
    }
  };

  const handleCreateSavings = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await onCreateSavingsAccount({
        branchId: activeBranchId,
        ledgerAccountId: savingsLedgerAcc?.id || '',
        accountCode: savCode,
        title: savTitle,
        purpose: savPurpose,
        targetAmount: Number(savTarget) || 0,
      });
      setSavCode('');
      setSavTitle('');
      setSavPurpose('');
      setMsg('Savings account created.');
    } catch (e: any) {
      setErr(e?.message || 'Failed to create savings account');
    }
  };

  const handleSavingsTxn = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await onSavingsTxn({
        branchId: activeBranchId,
        savingsAccountId: savId || workspace.savingsAccounts[0]?.id,
        counterAccountId: savCounter,
        txnType: savType,
        amount: Number(savAmt) || 0,
      });
      setSavAmt('');
      setMsg('Savings transaction recorded.');
    } catch (e: any) {
      setErr(e?.message || 'Savings transaction failed');
    }
  };

  const handleExpense = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await onRecordExpense({
        branchId: activeBranchId,
        category: expCat,
        title: expTitle,
        amount: Number(expAmount) || 0,
        paymentChannel: expChannel,
        vendorName: expVendor || undefined,
      });
      setExpTitle('');
      setExpAmount('');
      setExpVendor('');
      setMsg('Operating expense recorded.');
    } catch (e: any) {
      setErr(e?.message || 'Failed to record expense');
    }
  };

  const handleAddShareholder = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await onCreateShareholder({
        fullName: shrName,
        phone: shrPhone,
        ownershipPct: Number(shrPct) || 0,
      });
      setShrName('');
      setShrPhone('');
      setMsg('Shareholder added.');
    } catch (e: any) {
      setErr(e?.message || 'Failed to add shareholder');
    }
  };

  const handleInvestment = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await onRecordInvestment({
        branchId: activeBranchId,
        shareholderId: invShrId || null,
        entryType: invType,
        amount: Number(invAmount) || 0,
        notes: invNotes,
        capitalAccId: capitalLedgerAcc?.id || '',
        cashOrBankAccId: invAccount,
      });
      setInvAmount('');
      setInvNotes('');
      setMsg('Capital / investment entry posted to ledger.');
    } catch (e: any) {
      setErr(e?.message || 'Investment entry failed');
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
          { id: 'accounts', label: language === 'ha' ? 'Cash, Banki, POS & Transfer' : language === 'ar' ? 'النقد والبنوك والتحويلات' : 'Cash, Bank, POS & Transfers' },
          { id: 'savings', label: language === 'ha' ? 'Asusun Ajiya (Savings)' : language === 'ar' ? 'حسابات الادخار' : 'Savings Management' },
          { id: 'expenses', label: language === 'ha' ? 'Kashe-Kashe (Expenses)' : language === 'ar' ? 'المصروفات' : 'Expenses' },
          { id: 'capital', label: language === 'ha' ? 'Jari & Masu Hannun Jari' : language === 'ar' ? 'رأس المال والمساهمون' : 'Shareholders & Capital' },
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

      {subTab === 'accounts' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            {liquidityAccounts.map((acc) => (
              <div
                key={acc.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-4 min-w-0"
              >
                <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                  {acc.code} · {acc.accountSubtype.toUpperCase()}
                </div>
                <div className="mt-1 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {language === 'ha' ? acc.nameHa : acc.nameEn}
                </div>
                {(acc.bankName || acc.posProvider || acc.accountNumber) && (
                  <div className="text-[10px] sm:text-[11px] text-slate-500 mt-0.5 truncate">
                    {acc.bankName || acc.posProvider} {acc.accountNumber ? `· ${acc.accountNumber}` : ''}
                  </div>
                )}
                <div className="mt-2 font-mono-num text-sm sm:text-lg font-bold text-teal-700 dark:text-teal-400 truncate">
                  {formatNaira(acc.currentBalance)}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleCreateAccount}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
            >
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {language === 'ha'
                  ? 'Ƙara Asusun Banki ko POS'
                  : language === 'ar'
                  ? 'إضافة حساب بنكي أو نقطة بيع'
                  : 'Add Bank or POS Account'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  required
                  value={accCode}
                  onChange={(e) => setAccCode(e.target.value)}
                  placeholder="Account Code (e.g. 1025)"
                  className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <select
                  value={accSubtype}
                  onChange={(e) => setAccSubtype(e.target.value as 'bank' | 'pos')}
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="bank">Bank Account</option>
                  <option value="pos">POS Terminal Account</option>
                </select>
                <input
                  required
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  placeholder="Account Name (e.g. GTBank Operations)"
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder={accSubtype === 'bank' ? 'Bank Name' : 'POS Provider (OPay/Moniepoint)'}
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder="Account / Terminal Number"
                  className="sm:col-span-2 px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg cursor-pointer"
              >
                {t.save}
              </button>
            </form>

            <form
              onSubmit={handleTransfer}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
            >
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {language === 'ha'
                  ? 'Canja Wurin Kuɗi Tsakanin Asusu'
                  : language === 'ar'
                  ? 'تحويل داخلي بين الحسابات'
                  : 'Internal Fund Transfer'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={fromAcc}
                  onChange={(e) => setFromAcc(e.target.value)}
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {cashBankPos.map((a) => (
                    <option key={a.id} value={a.id}>
                      From: {language === 'ha' ? a.nameHa : a.nameEn}
                    </option>
                  ))}
                </select>
                <select
                  value={toAcc}
                  onChange={(e) => setToAcc(e.target.value)}
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {cashBankPos.map((a) => (
                    <option key={a.id} value={a.id}>
                      To: {language === 'ha' ? a.nameHa : a.nameEn}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  required
                  min="1"
                  value={trfAmt}
                  onChange={(e) => setTrfAmt(e.target.value)}
                  placeholder="Amount (₦)"
                  className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-700 rounded-lg cursor-pointer"
              >
                Transfer Now
              </button>
            </form>
          </div>
        </div>
      )}

      {subTab === 'savings' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4">
            {workspace.savingsAccounts.map((sa) => (
              <div
                key={sa.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-4 min-w-0"
              >
                <div className="text-[11px] sm:text-xs font-mono-num text-slate-500 truncate">
                  {sa.accountCode}
                </div>
                <div className="mt-1 text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                  {sa.title}
                </div>
                <div className="text-[11px] sm:text-xs text-slate-500 mt-0.5 truncate">
                  {sa.purpose || 'Reserve'}
                </div>
                <div className="mt-2 font-mono-num text-sm sm:text-lg font-bold text-teal-700 dark:text-teal-400 truncate">
                  {formatNaira(sa.currentBalance)}
                </div>
                {sa.targetAmount && (
                  <div className="text-[10px] sm:text-[11px] font-mono-num text-slate-400 mt-0.5 truncate">
                    Target: {formatNaira(sa.targetAmount)}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleCreateSavings}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
            >
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {language === 'ha'
                  ? 'Ƙirƙiri Sabon Asusun Ajiya'
                  : language === 'ar'
                  ? 'إنشاء حساب ادخار جديد'
                  : 'Create Savings Account'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  required
                  value={savCode}
                  onChange={(e) => setSavCode(e.target.value)}
                  placeholder="Code (e.g. SAV-EXP-02)"
                  className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  required
                  value={savTitle}
                  onChange={(e) => setSavTitle(e.target.value)}
                  placeholder="Title (e.g. Expansion Reserve)"
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  value={savPurpose}
                  onChange={(e) => setSavPurpose(e.target.value)}
                  placeholder="Purpose (Emergency / Project)"
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="number"
                  min="0"
                  value={savTarget}
                  onChange={(e) => setSavTarget(e.target.value)}
                  placeholder="Target Amount (₦)"
                  className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg cursor-pointer"
              >
                Create Savings Account
              </button>
            </form>

            <form
              onSubmit={handleSavingsTxn}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
            >
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {t.savingsAndTransfers}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={savId}
                  onChange={(e) => setSavId(e.target.value)}
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {workspace.savingsAccounts.map((sa) => (
                    <option key={sa.id} value={sa.id}>
                      {sa.title}
                    </option>
                  ))}
                </select>
                <select
                  value={savType}
                  onChange={(e) => setSavType(e.target.value as 'deposit' | 'withdrawal')}
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="deposit">Deposit to Savings</option>
                  <option value="withdrawal">Withdraw from Savings</option>
                </select>
                <select
                  value={savCounter}
                  onChange={(e) => setSavCounter(e.target.value)}
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {cashBankPos.map((a) => (
                    <option key={a.id} value={a.id}>
                      {language === 'ha' ? a.nameHa : a.nameEn}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  required
                  min="1"
                  value={savAmt}
                  onChange={(e) => setSavAmt(e.target.value)}
                  placeholder="Amount (₦)"
                  className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-700 rounded-lg cursor-pointer"
              >
                {t.save}
              </button>
            </form>
          </div>
        </div>
      )}

      {subTab === 'expenses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleExpense}
            className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 h-fit"
          >
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {t.recordExpense}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                value={expCat}
                onChange={(e) => setExpCat(e.target.value)}
                placeholder="Category (Rent / Fuel / Salary)"
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <select
                value={expChannel}
                onChange={(e) => setExpChannel(e.target.value as any)}
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="cash">{t.channelCash}</option>
                <option value="bank_transfer">{t.channelBankTransfer}</option>
                <option value="pos">{t.channelPos}</option>
              </select>
              <input
                required
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="Description"
                className="sm:col-span-2 px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="number"
                required
                min="1"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="Amount (₦)"
                className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                value={expVendor}
                onChange={(e) => setExpVendor(e.target.value)}
                placeholder="Vendor (Optional)"
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-700 rounded-lg cursor-pointer"
            >
              {t.recordExpense}
            </button>
          </form>

          <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Operating Expenses ({workspace.expenses.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-4">Title</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {workspace.expenses.map((ex) => (
                    <tr key={ex.id}>
                      <td className="py-2.5 px-4 font-mono-num text-slate-500">{ex.expenseDate}</td>
                      <td className="py-2.5 px-4 font-medium">{ex.category}</td>
                      <td className="py-2.5 px-4 text-slate-800 dark:text-slate-200">{ex.title}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num font-bold">
                        {formatNaira(ex.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {subTab === 'capital' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleAddShareholder}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
            >
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {language === 'ha'
                  ? 'Ƙara Mai Hannun Jari (Shareholder)'
                  : language === 'ar'
                  ? 'إضافة مساهم / شريك'
                  : 'Add Shareholder / Partner'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  required
                  value={shrName}
                  onChange={(e) => setShrName(e.target.value)}
                  placeholder="Full Name"
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  value={shrPhone}
                  onChange={(e) => setShrPhone(e.target.value)}
                  placeholder="Phone"
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={shrPct}
                  onChange={(e) => setShrPct(e.target.value)}
                  placeholder="Share %"
                  className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-700 rounded-lg cursor-pointer"
              >
                Add Shareholder
              </button>
            </form>

            <form
              onSubmit={handleInvestment}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
            >
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {language === 'ha'
                  ? 'Zuba Jari ko Cire Riba'
                  : language === 'ar'
                  ? 'إيداع رأس مال أو توزيع أرباح'
                  : 'Capital Injection / Withdrawal'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={invShrId}
                  onChange={(e) => setInvShrId(e.target.value)}
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="">Owner Direct</option>
                  {workspace.shareholders.map((sh) => (
                    <option key={sh.id} value={sh.id}>
                      {sh.fullName} ({sh.ownershipPct}%)
                    </option>
                  ))}
                </select>
                <select
                  value={invType}
                  onChange={(e) => setInvType(e.target.value as any)}
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="additional_capital">Additional Capital</option>
                  <option value="initial_capital">Initial Capital</option>
                  <option value="owner_withdrawal">Owner Withdrawal</option>
                  <option value="profit_distribution">Profit Distribution</option>
                </select>
                <select
                  value={invAccount}
                  onChange={(e) => setInvAccount(e.target.value)}
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {cashBankPos.map((a) => (
                    <option key={a.id} value={a.id}>
                      {language === 'ha' ? a.nameHa : a.nameEn}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  required
                  min="1"
                  value={invAmount}
                  onChange={(e) => setInvAmount(e.target.value)}
                  placeholder="Amount (₦)"
                  className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  value={invNotes}
                  onChange={(e) => setInvNotes(e.target.value)}
                  placeholder="Notes"
                  className="sm:col-span-2 px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg cursor-pointer"
              >
                Post Capital Entry
              </button>
            </form>
          </div>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Shareholders & Capital Ledger ({workspace.investments.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                    <th className="py-2.5 px-4">Reference</th>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Type</th>
                    <th className="py-2.5 px-4">Shareholder</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {workspace.investments.map((inv) => {
                    const sh = workspace.shareholders.find((s) => s.id === inv.shareholderId);
                    return (
                      <tr key={inv.id}>
                        <td className="py-2.5 px-4 font-mono-num font-semibold">{inv.referenceNo}</td>
                        <td className="py-2.5 px-4 font-mono-num text-slate-500">{inv.entryDate}</td>
                        <td className="py-2.5 px-4">{inv.entryType}</td>
                        <td className="py-2.5 px-4">{sh?.fullName || 'Owner'}</td>
                        <td className="py-2.5 px-4 text-right font-mono-num font-bold text-teal-700 dark:text-teal-400">
                          {formatNaira(inv.amount)}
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
    </div>
  );
}
