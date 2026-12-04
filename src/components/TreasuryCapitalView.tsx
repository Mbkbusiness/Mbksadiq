import { useMemo, useState, type FormEvent } from 'react';
import { formatNaira, TRANSLATIONS, type AppLanguage } from '../lib/i18n';
import { calculateStraightLineDepreciation, roundMoney } from '../lib/accounting';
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
    expenseDate?: string;
    vendorName?: string;
    paidBy?: string;
    receiptRef?: string;
    renewalDate?: string;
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
  onCreateBusinessInvestment: (payload: {
    branchId: string;
    title: string;
    counterParty?: string;
    currencyCode?: string;
    notes?: string;
  }) => Promise<void>;
  onBusinessInvestmentTxn: (payload: {
    branchId: string;
    investmentId: string;
    txnType: 'deposit' | 'withdrawal' | 'profit' | 'loss';
    amount: number;
    accountId?: string;
    txnDate?: string;
    notes?: string;
  }) => Promise<void>;
  onRecordFxConversion: (payload: {
    branchId: string;
    direction: 'ngn_to_fx' | 'fx_to_ngn';
    foreignCurrency: string;
    foreignAmount: number;
    exchangeRate: number;
    feeAmount?: number;
    sourceAccountId: string;
    destinationAccountId: string;
    feeAccountId?: string;
    conversionDate?: string;
    notes?: string;
  }) => Promise<void>;
  onCreateFixedAsset: (payload: {
    branchId: string;
    assetCode: string;
    name: string;
    category?: string;
    purchaseCost: number;
    salvageValue?: number;
    usefulLifeYears: number;
    purchaseDate?: string;
    paymentAccountId?: string;
  }) => Promise<void>;
  onDepreciateAsset: (payload: {
    assetId: string;
    periodType: 'monthly' | 'annual' | 'custom';
    customAmount?: number;
    postingDate?: string;
  }) => Promise<void>;
  onRecordLoanEntry: (payload: {
    branchId: string;
    action: 'borrow' | 'repay';
    loanId?: string;
    lenderName: string;
    amount: number;
    accountId: string;
    entryDate?: string;
    dueDate?: string;
    notes?: string;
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
  onCreateBusinessInvestment,
  onBusinessInvestmentTxn,
  onRecordFxConversion,
  onCreateFixedAsset,
  onDepreciateAsset,
  onRecordLoanEntry,
}: TreasuryCapitalViewProps) {
  const t = TRANSLATIONS[language];
  const [subTab, setSubTab] = useState<
    'accounts' | 'savings' | 'business_investments' | 'fx' | 'fixed_assets' | 'expenses' | 'capital'
  >('accounts');

  const liquidityAccounts = workspace.accounts.filter((a) =>
    ['cash', 'bank', 'pos', 'savings', 'investment', 'fx_reserve'].includes(a.accountSubtype)
  );
  const cashBankPos = workspace.accounts.filter((a) =>
    ['cash', 'bank', 'pos'].includes(a.accountSubtype)
  );
  const fxReserveAcc = workspace.accounts.find((a) => a.accountSubtype === 'fx_reserve');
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

  // Enhanced Expenses state
  const [expCat, setExpCat] = useState('Cash Handling');
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expChannel, setExpChannel] = useState<'cash' | 'bank_transfer' | 'pos'>('cash');
  const [expDate, setExpDate] = useState(new Date().toISOString().slice(0, 10));
  const [expVendor, setExpVendor] = useState('');
  const [expPaidBy, setExpPaidBy] = useState(workspace.me.profile.fullName || '');
  const [expReceiptRef, setExpReceiptRef] = useState('');
  const [expRenewalDate, setExpRenewalDate] = useState('');

  // Business Investment Account state
  const [biTitle, setBiTitle] = useState('');
  const [biCounterParty, setBiCounterParty] = useState('');
  const [biNotes, setBiNotes] = useState('');
  const [biTargetId, setBiTargetId] = useState((workspace.businessInvestments || [])[0]?.id || '');
  const [biTxnType, setBiTxnType] = useState<'deposit' | 'withdrawal' | 'profit' | 'loss'>('deposit');
  const [biAmount, setBiAmount] = useState('');
  const [biAccountId, setBiAccountId] = useState(
    cashBankPos.find((a) => a.accountSubtype === 'bank')?.id || cashBankPos[0]?.id || ''
  );
  const [biDate, setBiDate] = useState(new Date().toISOString().slice(0, 10));
  const [biTxnNotes, setBiTxnNotes] = useState('');

  // FX & Conversion Charges state
  const [fxDirection, setFxDirection] = useState<'ngn_to_fx' | 'fx_to_ngn'>('ngn_to_fx');
  const [fxCurrency, setFxCurrency] = useState('USD');
  const [fxForeignAmt, setFxForeignAmt] = useState('1000');
  const [fxRate, setFxRate] = useState('1500');
  const [fxFee, setFxFee] = useState('5000');
  const [fxNgnAccId, setFxNgnAccId] = useState(
    cashBankPos.find((a) => a.accountSubtype === 'bank')?.id || cashBankPos[0]?.id || ''
  );
  const [fxDate, setFxDate] = useState(new Date().toISOString().slice(0, 10));
  const [fxNotes, setFxNotes] = useState('');

  // Fixed Assets & Depreciation state
  const [astCode, setAstCode] = useState('');
  const [astName, setAstName] = useState('');
  const [astCategory, setAstCategory] = useState('Computer & Electronics');
  const [astCost, setAstCost] = useState('300000');
  const [astSalvage, setAstSalvage] = useState('0');
  const [astLife, setAstLife] = useState('3');
  const [astPayAcc, setAstPayAcc] = useState(
    cashBankPos.find((a) => a.accountSubtype === 'bank')?.id || 'opening_equity'
  );
  const [astDate, setAstDate] = useState(new Date().toISOString().slice(0, 10));
  const [deprDate, setDeprDate] = useState(new Date().toISOString().slice(0, 10));

  // Shareholders & Capital + Loans state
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

  const [loanAction, setLoanAction] = useState<'borrow' | 'repay'>('borrow');
  const [loanId, setLoanId] = useState((workspace.businessLoans || [])[0]?.id || '');
  const [loanLender, setLoanLender] = useState('');
  const [loanAmount, setLoanAmount] = useState('');
  const [loanAccId, setLoanAccId] = useState(
    cashBankPos.find((a) => a.accountSubtype === 'bank')?.id || cashBankPos[0]?.id || ''
  );
  const [loanDueDate, setLoanDueDate] = useState('');
  const [loanNotes, setLoanNotes] = useState('');

  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const deprPreview = useMemo(
    () =>
      calculateStraightLineDepreciation(
        Number(astCost) || 0,
        Number(astSalvage) || 0,
        Number(astLife) || 1
      ),
    [astCost, astSalvage, astLife]
  );

  const businessInvestments = workspace.businessInvestments || [];
  const businessInvTotals = useMemo(() => {
    return businessInvestments.reduce(
      (acc, b) => ({
        capital: roundMoney(acc.capital + Number(b.capitalAmount || 0)),
        profit: roundMoney(acc.profit + Number(b.profitAmount || 0)),
        loss: roundMoney(acc.loss + Number(b.lossAmount || 0)),
        withdrawn: roundMoney(acc.withdrawn + Number(b.withdrawnAmount || 0)),
        balance: roundMoney(acc.balance + Number(b.currentBalance || 0)),
      }),
      { capital: 0, profit: 0, loss: 0, withdrawn: 0, balance: 0 }
    );
  }, [businessInvestments]);

  const fixedAssets = workspace.fixedAssets || [];
  const fixedAssetTotals = useMemo(() => {
    return fixedAssets.reduce(
      (acc, fa) => ({
        cost: roundMoney(acc.cost + Number(fa.purchaseCost || 0)),
        accumDepr: roundMoney(acc.accumDepr + Number(fa.accumulatedDepreciation || 0)),
        bookValue: roundMoney(acc.bookValue + Number(fa.currentBookValue || 0)),
      }),
      { cost: 0, accumDepr: 0, bookValue: 0 }
    );
  }, [fixedAssets]);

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
        expenseDate: expDate,
        vendorName: expVendor || undefined,
        paidBy: expPaidBy || undefined,
        receiptRef: expReceiptRef || undefined,
        renewalDate: expRenewalDate || undefined,
      });
      setExpTitle('');
      setExpAmount('');
      setExpVendor('');
      setExpReceiptRef('');
      setExpRenewalDate('');
      setMsg('Operating expense posted to journal & register.');
    } catch (e: any) {
      setErr(e?.message || 'Failed to record expense');
    }
  };

  const handleCreateBizInv = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await onCreateBusinessInvestment({
        branchId: activeBranchId,
        title: biTitle,
        counterParty: biCounterParty || undefined,
        currencyCode: 'NGN',
        notes: biNotes || undefined,
      });
      setBiTitle('');
      setBiCounterParty('');
      setBiNotes('');
      setMsg('Investment portfolio created.');
    } catch (e: any) {
      setErr(e?.message || 'Failed to create investment portfolio');
    }
  };

  const handleBizInvTxn = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      const targetPortfolioId = biTargetId || businessInvestments[0]?.id;
      if (!targetPortfolioId) throw new Error('Create an investment portfolio first.');
      await onBusinessInvestmentTxn({
        branchId: activeBranchId,
        investmentId: targetPortfolioId,
        txnType: biTxnType,
        amount: Number(biAmount) || 0,
        accountId: biAccountId,
        txnDate: biDate,
        notes: biTxnNotes || undefined,
      });
      setBiAmount('');
      setBiTxnNotes('');
      setMsg(`Investment ${biTxnType} posted cleanly.`);
    } catch (e: any) {
      setErr(e?.message || 'Investment transaction failed');
    }
  };

  const handleFxConversion = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      if (!fxReserveAcc) throw new Error('FX Reserve account missing.');
      const isBuy = fxDirection === 'ngn_to_fx';
      await onRecordFxConversion({
        branchId: activeBranchId,
        direction: fxDirection,
        foreignCurrency: fxCurrency,
        foreignAmount: Number(fxForeignAmt) || 0,
        exchangeRate: Number(fxRate) || 0,
        feeAmount: Number(fxFee) || 0,
        sourceAccountId: isBuy ? fxNgnAccId : fxReserveAcc.id,
        destinationAccountId: isBuy ? fxReserveAcc.id : fxNgnAccId,
        feeAccountId: fxNgnAccId,
        conversionDate: fxDate,
        notes: fxNotes || undefined,
      });
      setFxNotes('');
      setMsg('Foreign exchange conversion and FX fee posted.');
    } catch (e: any) {
      setErr(e?.message || 'FX conversion failed');
    }
  };

  const handleCreateAsset = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await onCreateFixedAsset({
        branchId: activeBranchId,
        assetCode: astCode || `AST-${Date.now().toString(36).slice(-4).toUpperCase()}`,
        name: astName,
        category: astCategory,
        purchaseCost: Number(astCost) || 0,
        salvageValue: Number(astSalvage) || 0,
        usefulLifeYears: Number(astLife) || 1,
        purchaseDate: astDate,
        paymentAccountId: astPayAcc,
      });
      setAstCode('');
      setAstName('');
      setMsg('Fixed asset registered in ledger.');
    } catch (e: any) {
      setErr(e?.message || 'Fixed asset registration failed');
    }
  };

  const handleDepreciate = async (assetId: string, periodType: 'monthly' | 'annual') => {
    setMsg(null);
    setErr(null);
    try {
      await onDepreciateAsset({ assetId, periodType, postingDate: deprDate });
      setMsg('Depreciation posted (Cash/Bank unchanged).');
    } catch (e: any) {
      setErr(e?.message || 'Depreciation failed');
    }
  };

  const handleLoanSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await onRecordLoanEntry({
        branchId: activeBranchId,
        action: loanAction,
        loanId: loanAction === 'repay' ? loanId || (workspace.businessLoans || [])[0]?.id : undefined,
        lenderName: loanLender || 'Bank / Lender',
        amount: Number(loanAmount) || 0,
        accountId: loanAccId,
        dueDate: loanDueDate || undefined,
        notes: loanNotes || undefined,
      });
      setLoanAmount('');
      setLoanNotes('');
      setMsg(`Business loan ${loanAction} posted as Liability.`);
    } catch (e: any) {
      setErr(e?.message || 'Loan entry failed');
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
        <div className="p-3 text-xs font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg">
          {msg}
        </div>
      )}

      <div className="flex flex-wrap gap-1 p-1.5 bg-white dark:bg-[#0f161b] border border-slate-200/80 dark:border-slate-800 rounded-2xl w-fit shadow-xs">
        {[
          { id: 'accounts', label: language === 'ha' ? 'Cash, Banki, POS & Transfer' : language === 'ar' ? 'النقد والبنوك والتحويلات' : 'Cash, Bank, POS & Transfers' },
          { id: 'savings', label: language === 'ha' ? 'Asusun Ajiya (Savings)' : language === 'ar' ? 'حسابات الادخار' : 'Savings Management' },
          { id: 'business_investments', label: t.investmentAccountTab },
          { id: 'fx', label: t.fxChargesTab },
          { id: 'fixed_assets', label: t.fixedAssetsTab },
          { id: 'expenses', label: language === 'ha' ? 'Kashe-Kashe (Expenses)' : language === 'ar' ? 'المصروفات' : 'Expenses' },
          { id: 'capital', label: language === 'ha' ? 'Jari & Basussuka (Capital & Loans)' : language === 'ar' ? 'رأس المال والقروض' : 'Capital, Shareholders & Loans' },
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

      {subTab === 'accounts' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            {liquidityAccounts.map((acc) => (
              <div
                key={acc.id}
                className="erp-card rounded-2xl p-3 sm:p-4 min-w-0"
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
                <div className="mt-2 font-mono-num text-sm sm:text-lg font-bold text-emerald-700 dark:text-emerald-400 truncate">
                  {formatNaira(acc.currentBalance)}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleCreateAccount}
              className="erp-card rounded-2xl p-5 space-y-3"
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
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg cursor-pointer"
              >
                {t.save}
              </button>
            </form>

            <form
              onSubmit={handleTransfer}
              className="erp-card rounded-2xl p-5 space-y-3"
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
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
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
                className="erp-card rounded-2xl p-3 sm:p-4 min-w-0"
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
                <div className="mt-2 font-mono-num text-sm sm:text-lg font-bold text-emerald-700 dark:text-emerald-400 truncate">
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
              className="erp-card rounded-2xl p-5 space-y-3"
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
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg cursor-pointer"
              >
                Create Savings Account
              </button>
            </form>

            <form
              onSubmit={handleSavingsTxn}
              className="erp-card rounded-2xl p-5 space-y-3"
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
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                {t.save}
              </button>
            </form>
          </div>
        </div>
      )}

      {subTab === 'business_investments' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="erp-card rounded-2xl p-4">
              <div className="text-xs text-slate-500">Investment Capital</div>
              <div className="mt-1 font-mono-num text-lg font-bold text-slate-900 dark:text-white">
                {formatNaira(businessInvTotals.capital)}
              </div>
            </div>
            <div className="erp-card rounded-2xl p-4">
              <div className="text-xs text-slate-500">Investment Profit</div>
              <div className="mt-1 font-mono-num text-lg font-bold text-emerald-700 dark:text-emerald-400">
                {formatNaira(businessInvTotals.profit)}
              </div>
            </div>
            <div className="erp-card rounded-2xl p-4">
              <div className="text-xs text-slate-500">Investment Loss</div>
              <div className="mt-1 font-mono-num text-lg font-bold text-red-600 dark:text-red-400">
                {formatNaira(businessInvTotals.loss)}
              </div>
            </div>
            <div className="erp-card rounded-2xl p-4">
              <div className="text-xs text-slate-500">Current Investment Balance</div>
              <div className="mt-1 font-mono-num text-lg font-bold text-emerald-700 dark:text-emerald-400">
                {formatNaira(businessInvTotals.balance)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleCreateBizInv}
              className="erp-card rounded-2xl p-5 space-y-3"
            >
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {language === 'ha' ? 'Ƙirƙiri Sabon Aikin Zuba Jari' : 'Create Investment Account / Venture'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  required
                  value={biTitle}
                  onChange={(e) => setBiTitle(e.target.value)}
                  placeholder="Venture Title (e.g. Kano Grains Trade)"
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  value={biCounterParty}
                  onChange={(e) => setBiCounterParty(e.target.value)}
                  placeholder="Partner / Platform (Optional)"
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  value={biNotes}
                  onChange={(e) => setBiNotes(e.target.value)}
                  placeholder="Terms / Notes"
                  className="sm:col-span-2 px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg cursor-pointer"
              >
                Create Investment Venture
              </button>
            </form>

            <form
              onSubmit={handleBizInvTxn}
              className="erp-card rounded-2xl p-5 space-y-3"
            >
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {language === 'ha' ? 'Motsin Zuba Jari (Deposit / Riba / Asara / Cirewa)' : 'Post Investment Entry'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={biTargetId || businessInvestments[0]?.id || ''}
                  onChange={(e) => setBiTargetId(e.target.value)}
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {businessInvestments.length === 0 ? (
                    <option value="">Create venture first</option>
                  ) : (
                    businessInvestments.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title} ({formatNaira(b.currentBalance)})
                      </option>
                    ))
                  )}
                </select>
                <select
                  value={biTxnType}
                  onChange={(e) => setBiTxnType(e.target.value as any)}
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="deposit">Investment Deposit (Asset Transfer)</option>
                  <option value="profit">Investment Profit (Income)</option>
                  <option value="loss">Investment Loss (Write-down)</option>
                  <option value="withdrawal">Investment Withdrawal (Back to Cash/Bank)</option>
                </select>
                {(biTxnType === 'deposit' || biTxnType === 'withdrawal') && (
                  <select
                    value={biAccountId}
                    onChange={(e) => setBiAccountId(e.target.value)}
                    className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {cashBankPos.map((a) => (
                      <option key={a.id} value={a.id}>
                        {language === 'ha' ? a.nameHa : a.nameEn}
                      </option>
                    ))}
                  </select>
                )}
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  value={biAmount}
                  onChange={(e) => setBiAmount(e.target.value)}
                  placeholder="Amount (₦)"
                  className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="date"
                  value={biDate}
                  onChange={(e) => setBiDate(e.target.value)}
                  className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  value={biTxnNotes}
                  onChange={(e) => setBiTxnNotes(e.target.value)}
                  placeholder="Narration"
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={businessInvestments.length === 0}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                Post Investment Entry
              </button>
            </form>
          </div>

          <section className="erp-card rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Investment History ({(workspace.businessInvestmentTxns || []).length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Ref</th>
                    <th className="py-2.5 px-4">Venture</th>
                    <th className="py-2.5 px-4">Type</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {(workspace.businessInvestmentTxns || []).length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-500">
                        {t.noData}
                      </td>
                    </tr>
                  ) : (
                    (workspace.businessInvestmentTxns || []).map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-2.5 px-4 font-mono-num text-slate-500">{tx.txnDate}</td>
                        <td className="py-2.5 px-4 font-mono-num font-semibold">{tx.referenceNo}</td>
                        <td className="py-2.5 px-4">
                          {businessInvestments.find((b) => b.id === tx.investmentId)?.title || tx.investmentId}
                        </td>
                        <td className="py-2.5 px-4 capitalize font-medium">{tx.txnType}</td>
                        <td className="py-2.5 px-4 text-right font-mono-num font-bold">
                          {formatNaira(tx.amount)}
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

      {subTab === 'fx' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleFxConversion}
            className="lg:col-span-5 erp-card rounded-2xl p-5 space-y-3 h-fit"
          >
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {t.fxChargesTab}
            </h3>
            <div className="text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
              <span>
                {language === 'ha'
                  ? 'Canjin Naira zuwa Dala/FX da kuɗin caji ba a rikita su da riba ba.'
                  : 'FX conversion & fees tracked separately from profit.'}
              </span>
              <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                FX Reserve: {formatNaira(fxReserveAcc?.currentBalance || 0)}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={fxDirection}
                onChange={(e) => setFxDirection(e.target.value as any)}
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="ngn_to_fx">NGN → Foreign Currency</option>
                <option value="fx_to_ngn">Foreign Currency → NGN</option>
              </select>
              <select
                value={fxCurrency}
                onChange={(e) => setFxCurrency(e.target.value)}
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="USD">USD ($)</option>
                <option value="GBP">GBP (£)</option>
                <option value="EUR">EUR (€)</option>
                <option value="SAR">SAR (﷼)</option>
                <option value="AED">AED</option>
                <option value="CNY">CNY (¥)</option>
              </select>
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={fxForeignAmt}
                onChange={(e) => setFxForeignAmt(e.target.value)}
                placeholder="Foreign Amount"
                className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={fxRate}
                onChange={(e) => setFxRate(e.target.value)}
                placeholder="Exchange Rate (₦/1 FX)"
                className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <select
                value={fxNgnAccId}
                onChange={(e) => setFxNgnAccId(e.target.value)}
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
                min="0"
                step="0.01"
                value={fxFee}
                onChange={(e) => setFxFee(e.target.value)}
                placeholder="FX / Bank Fee (₦)"
                className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="date"
                value={fxDate}
                onChange={(e) => setFxDate(e.target.value)}
                className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                value={fxNotes}
                onChange={(e) => setFxNotes(e.target.value)}
                placeholder="Notes"
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-lg text-xs flex justify-between font-semibold">
              <span>Naira Equivalent:</span>
              <span className="font-mono-num">
                {formatNaira(roundMoney((Number(fxForeignAmt) || 0) * (Number(fxRate) || 0)))} + Fee{' '}
                {formatNaira(Number(fxFee) || 0)}
              </span>
            </div>
            <button
              type="submit"
              className="w-full py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg cursor-pointer"
            >
              Record FX Conversion
            </button>
          </form>

          <section className="lg:col-span-7 erp-card rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                FX Conversions ({(workspace.fxConversions || []).length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Currency</th>
                    <th className="py-2.5 px-4 text-right">Rate</th>
                    <th className="py-2.5 px-4 text-right">NGN Amount</th>
                    <th className="py-2.5 px-4 text-right">FX Fee</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {(workspace.fxConversions || []).length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-500">
                        {t.noData}
                      </td>
                    </tr>
                  ) : (
                    (workspace.fxConversions || []).map((fx) => (
                      <tr key={fx.id}>
                        <td className="py-2.5 px-4 font-mono-num text-slate-500">{fx.conversionDate}</td>
                        <td className="py-2.5 px-4 font-mono-num font-semibold">
                          {fx.foreignAmount} {fx.foreignCurrency}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-num">{fx.exchangeRate}</td>
                        <td className="py-2.5 px-4 text-right font-mono-num font-bold">
                          {formatNaira(fx.nairaAmount)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-num text-red-600 dark:text-red-400">
                          {formatNaira(fx.feeAmount)}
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

      {subTab === 'fixed_assets' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="erp-card rounded-2xl p-4">
              <div className="text-xs text-slate-500">Asset Purchase Value</div>
              <div className="mt-1 font-mono-num text-lg font-bold text-slate-900 dark:text-white">
                {formatNaira(fixedAssetTotals.cost)}
              </div>
            </div>
            <div className="erp-card rounded-2xl p-4">
              <div className="text-xs text-slate-500">Accumulated Depreciation</div>
              <div className="mt-1 font-mono-num text-lg font-bold text-amber-700 dark:text-amber-400">
                {formatNaira(fixedAssetTotals.accumDepr)}
              </div>
            </div>
            <div className="erp-card rounded-2xl p-4">
              <div className="text-xs text-slate-500">Current Book Value</div>
              <div className="mt-1 font-mono-num text-lg font-bold text-emerald-700 dark:text-emerald-400">
                {formatNaira(fixedAssetTotals.bookValue)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleCreateAsset}
              className="lg:col-span-5 erp-card rounded-2xl p-5 space-y-3 h-fit"
            >
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {language === 'ha' ? 'Yi Rajistar Kayan Aiki (Equipment)' : 'Register Equipment / Fixed Asset'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  value={astCode}
                  onChange={(e) => setAstCode(e.target.value)}
                  placeholder="Asset Code (e.g. EQ-01)"
                  className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  required
                  value={astName}
                  onChange={(e) => setAstName(e.target.value)}
                  placeholder="Asset Name (e.g. POS Computer)"
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  value={astCost}
                  onChange={(e) => setAstCost(e.target.value)}
                  placeholder="Purchase Cost (₦)"
                  className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={astSalvage}
                  onChange={(e) => setAstSalvage(e.target.value)}
                  placeholder="Salvage Value (₦)"
                  className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="number"
                  required
                  min="0.5"
                  step="0.5"
                  value={astLife}
                  onChange={(e) => setAstLife(e.target.value)}
                  placeholder="Useful Life (Years)"
                  className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <select
                  value={astPayAcc}
                  onChange={(e) => setAstPayAcc(e.target.value)}
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {cashBankPos.map((a) => (
                    <option key={a.id} value={a.id}>
                      Paid via: {language === 'ha' ? a.nameHa : a.nameEn}
                    </option>
                  ))}
                  <option value="opening_equity">Existing Equipment (Owner Capital)</option>
                </select>
                <input
                  type="date"
                  value={astDate}
                  onChange={(e) => setAstDate(e.target.value)}
                  className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  value={astCategory}
                  onChange={(e) => setAstCategory(e.target.value)}
                  placeholder="Category"
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-lg text-xs space-y-1">
                <div className="flex justify-between">
                  <span>Annual Depreciation:</span>
                  <span className="font-mono-num font-bold">{formatNaira(deprPreview.annualDepreciation)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Monthly Depreciation:</span>
                  <span className="font-mono-num font-bold">{formatNaira(deprPreview.monthlyDepreciation)}</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Depreciation adjusts book value & expense only — it never reduces Shop Cash or Bank.
                </p>
              </div>
              <button
                type="submit"
                className="w-full py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg cursor-pointer"
              >
                Register Fixed Asset
              </button>
            </form>

            <section className="lg:col-span-7 erp-card rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Fixed Assets Schedule ({fixedAssets.length})
                </h3>
                <input
                  type="date"
                  aria-label="Depreciation posting date"
                  value={deprDate}
                  onChange={(e) => setDeprDate(e.target.value)}
                  className="px-2.5 py-1 text-xs font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                      <th className="py-2.5 px-4">Asset</th>
                      <th className="py-2.5 px-4 text-right">Cost</th>
                      <th className="py-2.5 px-4 text-right">Accum. Depr.</th>
                      <th className="py-2.5 px-4 text-right">Book Value</th>
                      <th className="py-2.5 px-4 text-right">Post Depr.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {fixedAssets.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-500">
                          {t.noData}
                        </td>
                      </tr>
                    ) : (
                      fixedAssets.map((fa) => (
                        <tr key={fa.id}>
                          <td className="py-2.5 px-4">
                            <div className="font-semibold text-slate-900 dark:text-white">{fa.name}</div>
                            <div className="text-[11px] font-mono-num text-slate-500">
                              {fa.assetCode} · {fa.usefulLifeYears}y ({formatNaira(fa.monthlyDepreciation)}/mo)
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-num">{formatNaira(fa.purchaseCost)}</td>
                          <td className="py-2.5 px-4 text-right font-mono-num text-amber-700 dark:text-amber-400">
                            {formatNaira(fa.accumulatedDepreciation)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                            {formatNaira(fa.currentBookValue)}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <div className="inline-flex gap-1">
                              <button
                                type="button"
                                disabled={fa.status === 'fully_depreciated'}
                                onClick={() => handleDepreciate(fa.id, 'monthly')}
                                className="px-2 py-1 text-[11px] font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded disabled:opacity-40 cursor-pointer"
                              >
                                +1 Mo
                              </button>
                              <button
                                type="button"
                                disabled={fa.status === 'fully_depreciated'}
                                onClick={() => handleDepreciate(fa.id, 'annual')}
                                className="px-2 py-1 text-[11px] font-semibold border border-slate-300 dark:border-slate-700 rounded disabled:opacity-40 cursor-pointer"
                              >
                                +1 Yr
                              </button>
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
        </div>
      )}

      {subTab === 'expenses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleExpense}
            className="lg:col-span-5 erp-card rounded-2xl p-5 space-y-3 h-fit"
          >
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {t.recordExpense}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={expCat}
                onChange={(e) => setExpCat(e.target.value)}
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="Cash Handling">Cash Handling Charges</option>
                <option value="Legal & Professional">Legal & Professional Fees</option>
                <option value="Advertising & Marketing">Advertising & Marketing</option>
                <option value="Software & Technology">Software & Technology</option>
                <option value="Utilities">Utilities & Power</option>
                <option value="Rent">Rent</option>
                <option value="Transport">Transport & Logistics</option>
                <option value="Fuel">Fuel / Diesel</option>
                <option value="Other">Other Operating Expense</option>
              </select>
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
                placeholder="Reason / Expense Description"
                className="sm:col-span-2 px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="Amount (₦)"
                className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="date"
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                value={expVendor}
                onChange={(e) => setExpVendor(e.target.value)}
                placeholder="Payee / Vendor Name"
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                value={expPaidBy}
                onChange={(e) => setExpPaidBy(e.target.value)}
                placeholder="Paid By (Staff)"
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                value={expReceiptRef}
                onChange={(e) => setExpReceiptRef(e.target.value)}
                placeholder="Receipt / Invoice Ref"
                className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              {expCat === 'Software & Technology' && (
                <input
                  type="date"
                  aria-label="Subscription Renewal Date"
                  value={expRenewalDate}
                  onChange={(e) => setExpRenewalDate(e.target.value)}
                  className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              )}
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
            >
              {t.recordExpense}
            </button>
          </form>

          <section className="lg:col-span-7 erp-card rounded-2xl overflow-hidden">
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
                    <th className="py-2.5 px-4">Title / Payee</th>
                    <th className="py-2.5 px-4">Staff / Ref</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {workspace.expenses.map((ex) => (
                    <tr key={ex.id}>
                      <td className="py-2.5 px-4 font-mono-num text-slate-500">{ex.expenseDate}</td>
                      <td className="py-2.5 px-4 font-medium">{ex.category}</td>
                      <td className="py-2.5 px-4 text-slate-800 dark:text-slate-200">
                        <div>{ex.title}</div>
                        {(ex.vendorName || ex.renewalDate) && (
                          <div className="text-[11px] text-slate-400">
                            {ex.vendorName ? `${ex.vendorName}` : ''}
                            {ex.renewalDate ? ` · Renew: ${ex.renewalDate}` : ''}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-slate-500">
                        {ex.paidBy || '-'} {ex.receiptRef ? `(${ex.receiptRef})` : ''}
                      </td>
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
              className="erp-card rounded-2xl p-5 space-y-3"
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
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                Add Shareholder
              </button>
            </form>

            <form
              onSubmit={handleInvestment}
              className="erp-card rounded-2xl p-5 space-y-3"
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
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg cursor-pointer"
              >
                Post Capital Entry
              </button>
            </form>
          </div>

          <section className="erp-card rounded-2xl overflow-hidden">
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
                        <td className="py-2.5 px-4 text-right font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                          {formatNaira(inv.amount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleLoanSubmit}
              className="lg:col-span-5 erp-card rounded-2xl p-5 space-y-3 h-fit"
            >
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {language === 'ha' ? 'Basussukan Kasuwanci (2200 Loans Payable)' : 'Business Loans (Liability)'}
              </h3>
              <p className="text-xs text-slate-500">
                Loans are recorded strictly as Liabilities (2200), never as profit or sales revenue.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={loanAction}
                  onChange={(e) => setLoanAction(e.target.value as any)}
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="borrow">Receive Loan (Borrow)</option>
                  <option value="repay">Repay Loan Principal</option>
                </select>
                {loanAction === 'repay' ? (
                  <select
                    value={loanId || (workspace.businessLoans || [])[0]?.id || ''}
                    onChange={(e) => setLoanId(e.target.value)}
                    className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {(workspace.businessLoans || []).map((ln) => (
                      <option key={ln.id} value={ln.id}>
                        {ln.lenderName} (Due {formatNaira(ln.balanceDue)})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    required
                    value={loanLender}
                    onChange={(e) => setLoanLender(e.target.value)}
                    placeholder="Lender Name / Bank"
                    className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                )}
                <select
                  value={loanAccId}
                  onChange={(e) => setLoanAccId(e.target.value)}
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
                  step="0.01"
                  value={loanAmount}
                  onChange={(e) => setLoanAmount(e.target.value)}
                  placeholder="Loan Amount (₦)"
                  className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="date"
                  value={loanDueDate}
                  onChange={(e) => setLoanDueDate(e.target.value)}
                  className="px-3 py-2 text-sm font-mono-num bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  value={loanNotes}
                  onChange={(e) => setLoanNotes(e.target.value)}
                  placeholder="Loan Terms / Notes"
                  className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                {loanAction === 'borrow' ? 'Record Loan Received' : 'Post Loan Repayment'}
              </button>
            </form>

            <section className="lg:col-span-7 erp-card rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Business Loans ({(workspace.businessLoans || []).length})
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/60">
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4">Lender</th>
                      <th className="py-2.5 px-4 text-right">Principal</th>
                      <th className="py-2.5 px-4 text-right">Balance Due</th>
                      <th className="py-2.5 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {(workspace.businessLoans || []).length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-500">
                          {t.noData}
                        </td>
                      </tr>
                    ) : (
                      (workspace.businessLoans || []).map((ln) => (
                        <tr key={ln.id}>
                          <td className="py-2.5 px-4 font-mono-num text-slate-500">{ln.loanDate}</td>
                          <td className="py-2.5 px-4 font-semibold">{ln.lenderName}</td>
                          <td className="py-2.5 px-4 text-right font-mono-num">{formatNaira(ln.principalAmount)}</td>
                          <td className="py-2.5 px-4 text-right font-mono-num font-bold text-amber-700 dark:text-amber-400">
                            {formatNaira(ln.balanceDue)}
                          </td>
                          <td className="py-2.5 px-4 text-right capitalize">{ln.status}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
