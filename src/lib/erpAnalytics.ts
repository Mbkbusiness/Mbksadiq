import type { BankStatementRecord, TransactionRecord, WorkspacePayload } from '../types/erp';
import { roundMoney } from './accounting';

export interface FinancialOverviewMetrics {
  totalCash: number;
  totalBank: number;
  totalPos: number;
  totalSavings: number;
  totalAvailableMoney: number;
  totalOwnerCapital: number;
  totalStockValue: number;
  totalInventoryInvestment: number;
  expectedSellingValue: number;
  expectedStockProfit: number;
  totalReceivables: number;
  totalPayables: number;
  totalExpenses: number;
  totalBankCharges: number;
  netSales: number;
  cogs: number;
  otherIncome: number;
  grossProfit: number;
  netProfit: number;
}

export interface DailyOverviewMetrics {
  todaySales: number;
  todayPurchases: number;
  todayExpenses: number;
  todayBankCharges: number;
  todayRefunds: number;
  todayProfit: number;
  todayCashIn: number;
  todayCashOut: number;
  todayTransactions: number;
}

export interface BalanceSheetSummary {
  assets: Array<{ code: string; nameEn: string; nameHa: string; balance: number }>;
  liabilities: Array<{ code: string; nameEn: string; nameHa: string; balance: number }>;
  equity: Array<{ code: string; nameEn: string; nameHa: string; balance: number }>;
  totalAssets: number;
  totalLiabilities: number;
  totalEquity: number;
  netIncomeRetained: number;
  balanced: boolean;
}

export interface CashFlowSummary {
  operatingInflows: number;
  operatingOutflows: number;
  netOperatingCashFlow: number;
  investingCashFlow: number;
  financingCashFlow: number;
  netCashChange: number;
}

export interface ReconMatchResult {
  matched: number;
  unmatched: number;
  duplicates: number;
  missingCharges: number;
  statementTotalInflow: number;
  statementTotalOutflow: number;
  bookNetMovement: number;
  discrepancy: number;
}

export function computeFinancialOverview(
  ws: WorkspacePayload,
  branchId?: string
): FinancialOverviewMetrics {
  const sumSubtype = (subtype: string) =>
    ws.accounts
      .filter((a) => a.accountSubtype === subtype)
      .reduce((acc, a) => acc + Number(a.currentBalance || 0), 0);

  const totalCash = roundMoney(sumSubtype('cash'));
  const totalBank = roundMoney(sumSubtype('bank'));
  const totalPos = roundMoney(sumSubtype('pos'));
  const totalSavings = roundMoney(
    ws.savingsAccounts.length > 0
      ? ws.savingsAccounts.reduce((acc, s) => acc + Number(s.currentBalance || 0), 0)
      : sumSubtype('savings')
  );
  // Available money strictly excludes stock value, receivables, and payables (Part 8.H & 31)
  const totalAvailableMoney = roundMoney(totalCash + totalBank + totalPos + totalSavings);
  const totalOwnerCapital = roundMoney(sumSubtype('owner_capital'));

  const filteredInv =
    branchId && branchId !== 'all'
      ? ws.inventory.filter((i) => i.branchId === branchId)
      : ws.inventory;

  let totalStockValue = 0;
  let expectedSellingValue = 0;
  for (const inv of filteredInv) {
    const prod = ws.products.find((p) => p.id === inv.productId);
    const qty = Math.max(0, Number(inv.quantityOnHand || 0));
    const cost = Number(inv.averageCost || prod?.costPrice || 0);
    const sell = Number(prod?.sellingPrice || 0);
    totalStockValue = roundMoney(totalStockValue + qty * cost);
    expectedSellingValue = roundMoney(expectedSellingValue + qty * sell);
  }
  const totalInventoryInvestment = roundMoney(Math.max(totalStockValue, sumSubtype('inventory')));
  const expectedStockProfit = roundMoney(expectedSellingValue - totalStockValue);

  const totalReceivables = roundMoney(
    ws.receivables.reduce((acc, r) => acc + Number(r.balanceDue || 0), 0)
  );
  const totalPayables = roundMoney(
    ws.payables.reduce((acc, p) => acc + Number(p.balanceDue || 0), 0)
  );

  const totalBankCharges = roundMoney(
    ws.bankCharges.reduce((acc, c) => acc + Number(c.totalCharge || 0), 0)
  );
  const operatingExpenses = roundMoney(
    ws.expenses.reduce((acc, e) => acc + Number(e.amount || 0), 0)
  );
  const totalExpenses = roundMoney(operatingExpenses + totalBankCharges);

  const grossSalesRev = roundMoney(sumSubtype('sales_revenue'));
  const totalDiscounts = roundMoney(
    ws.sales.reduce((acc, s) => acc + Number(s.discountAmount || 0), 0)
  );
  const totalRefunds = roundMoney(
    ws.refunds.reduce((acc, r) => acc + Number(r.refundAmount || 0), 0)
  );
  const netSales = roundMoney(Math.max(0, grossSalesRev - totalDiscounts - totalRefunds));
  const cogs = roundMoney(sumSubtype('cogs'));
  const otherIncome = roundMoney(sumSubtype('other_income'));
  const grossProfit = roundMoney(netSales - cogs);
  const netProfit = roundMoney(grossProfit + otherIncome - totalExpenses);

  return {
    totalCash,
    totalBank,
    totalPos,
    totalSavings,
    totalAvailableMoney,
    totalOwnerCapital,
    totalStockValue,
    totalInventoryInvestment,
    expectedSellingValue,
    expectedStockProfit,
    totalReceivables,
    totalPayables,
    totalExpenses,
    totalBankCharges,
    netSales,
    cogs,
    otherIncome,
    grossProfit,
    netProfit,
  };
}

export function computeDailyOverview(
  ws: WorkspacePayload,
  targetDate = new Date().toISOString().slice(0, 10)
): DailyOverviewMetrics {
  const daySales = ws.sales.filter((s) => s.saleDate.slice(0, 10) === targetDate);
  const todaySales = roundMoney(daySales.reduce((acc, s) => acc + Number(s.totalAmount || 0), 0));

  const todayPurchases = roundMoney(
    ws.purchases
      .filter((p) => p.purchaseDate.slice(0, 10) === targetDate)
      .reduce((acc, p) => acc + Number(p.totalAmount || 0), 0)
  );
  const todayExpenses = roundMoney(
    ws.expenses
      .filter((e) => e.expenseDate.slice(0, 10) === targetDate)
      .reduce((acc, e) => acc + Number(e.amount || 0), 0)
  );
  const todayBankCharges = roundMoney(
    ws.bankCharges
      .filter((c) => c.chargedAt.slice(0, 10) === targetDate)
      .reduce((acc, c) => acc + Number(c.totalCharge || 0), 0)
  );
  const todayRefunds = roundMoney(
    ws.refunds
      .filter((r) => r.refundDate.slice(0, 10) === targetDate)
      .reduce((acc, r) => acc + Number(r.refundAmount || 0), 0)
  );

  const dayTxns = ws.transactions.filter((t) => t.transactionDate.slice(0, 10) === targetDate);
  const todayCashIn = roundMoney(
    dayTxns
      .filter((t) => t.direction === 'inflow')
      .reduce((acc, t) => acc + Number(t.amount || 0), 0)
  );
  const todayCashOut = roundMoney(
    dayTxns
      .filter((t) => t.direction === 'outflow')
      .reduce((acc, t) => acc + Number(t.amount || 0), 0)
  );

  // Estimate today's realized profit from today's net sales less estimated product cost ratio and today's costs
  const revSub = daySales.reduce((acc, s) => acc + Number(s.subtotal || 0), 0);
  const todayProfit = roundMoney(revSub - todayRefunds - todayExpenses - todayBankCharges);

  return {
    todaySales,
    todayPurchases,
    todayExpenses,
    todayBankCharges,
    todayRefunds,
    todayProfit,
    todayCashIn,
    todayCashOut,
    todayTransactions: dayTxns.length,
  };
}

export function computeBalanceSheet(ws: WorkspacePayload): BalanceSheetSummary {
  const assets = ws.accounts
    .filter((a) => a.accountType === 'asset')
    .map((a) => ({
      code: a.code,
      nameEn: a.nameEn,
      nameHa: a.nameHa,
      balance: roundMoney(Number(a.currentBalance || 0)),
    }));

  const liabilities = ws.accounts
    .filter((a) => a.accountType === 'liability')
    .map((a) => ({
      code: a.code,
      nameEn: a.nameEn,
      nameHa: a.nameHa,
      balance: roundMoney(Number(a.currentBalance || 0)),
    }));

  const equity = ws.accounts
    .filter((a) => a.accountType === 'equity')
    .map((a) => ({
      code: a.code,
      nameEn: a.nameEn,
      nameHa: a.nameHa,
      balance: roundMoney(Number(a.currentBalance || 0)),
    }));

  const rev = ws.accounts
    .filter((a) => a.accountType === 'revenue')
    .reduce((acc, a) => acc + Number(a.currentBalance || 0), 0);
  const exp = ws.accounts
    .filter((a) => a.accountType === 'expense')
    .reduce((acc, a) => acc + Number(a.currentBalance || 0), 0);
  const netIncomeRetained = roundMoney(rev - exp);

  const totalAssets = roundMoney(assets.reduce((acc, a) => acc + a.balance, 0));
  const totalLiabilities = roundMoney(liabilities.reduce((acc, l) => acc + l.balance, 0));
  const totalEquity = roundMoney(equity.reduce((acc, e) => acc + e.balance, 0) + netIncomeRetained);

  return {
    assets,
    liabilities,
    equity,
    totalAssets,
    totalLiabilities,
    totalEquity,
    netIncomeRetained,
    balanced: Math.abs(totalAssets - (totalLiabilities + totalEquity)) < 0.05,
  };
}

export function computeCashFlowStatement(
  ws: WorkspacePayload,
  startDate?: string,
  endDate?: string
): CashFlowSummary {
  const inRange = (d: string) => {
    const day = d.slice(0, 10);
    if (startDate && day < startDate) return false;
    if (endDate && day > endDate) return false;
    return true;
  };

  const operatingInflows = roundMoney(
    ws.transactions
      .filter(
        (t) =>
          inRange(t.transactionDate) &&
          t.direction === 'inflow' &&
          t.sourceModule !== 'capital' &&
          t.sourceModule !== 'transfer' &&
          t.sourceModule !== 'savings'
      )
      .reduce((acc, t) => acc + Number(t.amount || 0), 0)
  );

  const operatingOutflows = roundMoney(
    ws.transactions
      .filter(
        (t) =>
          inRange(t.transactionDate) &&
          t.direction === 'outflow' &&
          t.sourceModule !== 'capital' &&
          t.sourceModule !== 'transfer' &&
          t.sourceModule !== 'savings'
      )
      .reduce((acc, t) => acc + Number(t.amount || 0), 0)
  );

  const netOperatingCashFlow = roundMoney(operatingInflows - operatingOutflows);

  const investingCashFlow = roundMoney(
    ws.savingsTransactions
      .filter((s) => inRange(s.txnDate))
      .reduce(
        (acc, s) =>
          acc +
          (s.txnType === 'withdrawal' || s.txnType === 'interest'
            ? Number(s.amount || 0)
            : -Number(s.amount || 0)),
        0
      )
  );

  const financingCashFlow = roundMoney(
    ws.investments
      .filter((inv) => inRange(inv.entryDate))
      .reduce(
        (acc, inv) =>
          acc +
          (inv.entryType === 'initial_capital' || inv.entryType === 'additional_capital'
            ? Number(inv.amount || 0)
            : -Number(inv.amount || 0)),
        0
      )
  );

  return {
    operatingInflows,
    operatingOutflows,
    netOperatingCashFlow,
    investingCashFlow,
    financingCashFlow,
    netCashChange: roundMoney(netOperatingCashFlow + investingCashFlow + financingCashFlow),
  };
}

export function reconcileBankStatements(
  statements: BankStatementRecord[],
  transactions: TransactionRecord[],
  accountId?: string
): ReconMatchResult {
  const scopedStmts = accountId
    ? statements.filter((s) => s.accountId === accountId)
    : statements;
  const scopedTxns = accountId
    ? transactions.filter((t) => t.accountId === accountId)
    : transactions;

  let matched = 0;
  let unmatched = 0;
  let duplicates = 0;
  let missingCharges = 0;
  let statementTotalInflow = 0;
  let statementTotalOutflow = 0;

  for (const st of scopedStmts) {
    const amt = Number(st.amount || 0);
    if (st.direction === 'inflow') statementTotalInflow += amt;
    else statementTotalOutflow += amt;

    if (st.status === 'duplicate') {
      duplicates++;
    } else if (st.status === 'missing_charge') {
      missingCharges++;
    } else if (st.status === 'matched' || st.matchedTransactionId) {
      matched++;
    } else {
      unmatched++;
    }
  }

  const bookNetMovement = roundMoney(
    scopedTxns.reduce(
      (acc, t) => acc + (t.direction === 'inflow' ? Number(t.amount || 0) : -Number(t.amount || 0)),
      0
    )
  );
  const statementNet = roundMoney(statementTotalInflow - statementTotalOutflow);

  return {
    matched,
    unmatched,
    duplicates,
    missingCharges,
    statementTotalInflow: roundMoney(statementTotalInflow),
    statementTotalOutflow: roundMoney(statementTotalOutflow),
    bookNetMovement,
    discrepancy: roundMoney(statementNet - bookNetMovement),
  };
}
