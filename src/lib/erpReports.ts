import type { WorkspacePayload } from '../types/erp';
import {
  computeBalanceSheet,
  computeCashFlowStatement,
  computeFinancialOverview,
  computeGeneralLedger,
  computeTrialBalance,
  reconcileBankStatements,
} from './erpAnalytics';
import { roundMoney } from './accounting';

export interface ReportDefinition {
  id: string;
  number: number;
  titleEn: string;
  titleHa: string;
  titleAr: string;
}

export const ALL_30_REPORTS: ReportDefinition[] = [
  { id: 'daily_sales', number: 1, titleEn: 'Daily Sales Report', titleHa: 'Rahoton Cinikin Yau', titleAr: 'تقرير المبيعات اليومي' },
  { id: 'weekly_sales', number: 2, titleEn: 'Weekly Sales Report', titleHa: 'Rahoton Cinikin Mako', titleAr: 'تقرير المبيعات الأسبوعي' },
  { id: 'monthly_sales', number: 3, titleEn: 'Monthly Sales Report', titleHa: 'Rahoton Cinikin Wata', titleAr: 'تقرير المبيعات الشهري' },
  { id: 'annual_sales', number: 4, titleEn: 'Annual Sales Report', titleHa: 'Rahoton Cinikin Shekara', titleAr: 'تقرير المبيعات السنوي' },
  { id: 'purchase', number: 5, titleEn: 'Purchase & Restock Report', titleHa: 'Rahoton Sayen Kaya', titleAr: 'تقرير المشتريات' },
  { id: 'inventory', number: 6, titleEn: 'Inventory Valuation Report', titleHa: 'Rahoton Darajar Kaya a Sito', titleAr: 'تقرير تقييم المخزون' },
  { id: 'stock_movement', number: 7, titleEn: 'Stock Movement Report', titleHa: 'Rahoton Motsin Kaya', titleAr: 'تقرير حركة المخزون' },
  { id: 'pnl', number: 8, titleEn: 'Profit & Loss Statement', titleHa: 'Rahoton Riba da Asara', titleAr: 'قائمة الأرباح والخسائر' },
  { id: 'balance_sheet', number: 9, titleEn: 'Balance Sheet', titleHa: 'Takardar Kadara da Bashi', titleAr: 'الميزانية العمومية' },
  { id: 'cash_flow', number: 10, titleEn: 'Cash Flow Statement', titleHa: 'Rahoton Gudanar Kuɗi', titleAr: 'قائمة التدفقات النقدية' },
  { id: 'cash_report', number: 11, titleEn: 'Cash Management Report', titleHa: 'Rahoton Kuɗin Hannu', titleAr: 'تقرير الصندوق النقدي' },
  { id: 'bank_report', number: 12, titleEn: 'Bank Accounts Report', titleHa: 'Rahoton Asusun Banki', titleAr: 'تقرير الحسابات البنكية' },
  { id: 'pos_report', number: 13, titleEn: 'POS Settlement Report', titleHa: 'Rahoton Asusun POS', titleAr: 'تقرير نقاط البيع' },
  { id: 'savings_report', number: 14, titleEn: 'Savings Report', titleHa: 'Rahoton Asusun Ajiya', titleAr: 'تقرير الادخار' },
  { id: 'bank_charges', number: 15, titleEn: 'Bank Charges Report', titleHa: 'Rahoton Kuɗaɗen Banki', titleAr: 'تقرير رسوم البنك' },
  { id: 'expenses', number: 16, titleEn: 'Expense Report', titleHa: 'Rahoton Kashe-Kashe', titleAr: 'تقرير المصروفات' },
  { id: 'receivables', number: 17, titleEn: 'Receivables Report', titleHa: 'Rahoton Bashin da Ake Bi', titleAr: 'تقرير الذمم المدينة' },
  { id: 'payables', number: 18, titleEn: 'Payables Report', titleHa: 'Rahoton Bashin da Ake Bin Mu', titleAr: 'تقرير الذمم الدائنة' },
  { id: 'customers', number: 19, titleEn: 'Customer Report', titleHa: 'Rahoton Abokan Ciniki', titleAr: 'تقرير العملاء' },
  { id: 'suppliers', number: 20, titleEn: 'Supplier Report', titleHa: 'Rahoton Masu Kawo Kaya', titleAr: 'تقرير الموردين' },
  { id: 'staff_perf', number: 21, titleEn: 'Staff Performance & Shifts', titleHa: 'Rahoton Ma’aikata da Shift', titleAr: 'تقرير أداء الموظفين' },
  { id: 'branch_perf', number: 22, titleEn: 'Branch Performance Report', titleHa: 'Rahoton Ayyukan Rassa', titleAr: 'تقرير أداء الفروع' },
  { id: 'refunds', number: 23, titleEn: 'Refunds & Returns Report', titleHa: 'Rahoton Mayar da Kaya', titleAr: 'تقرير المرتجعات' },
  { id: 'ledger', number: 24, titleEn: 'General Ledger Report', titleHa: 'Rahoton Babban Littafin Kuɗi', titleAr: 'تقرير دفتر الأستاذ' },
  { id: 'daily_closing', number: 25, titleEn: 'Daily Closing Report', titleHa: 'Rahoton Rufe Rana', titleAr: 'تقرير الإقفال اليومي' },
  { id: 'audit', number: 26, titleEn: 'Security & Audit Report', titleHa: 'Rahoton Binciken Tsaro', titleAr: 'تقرير التدقيق الأمني' },
  { id: 'shareholders', number: 27, titleEn: 'Shareholder Investment Report', titleHa: 'Rahoton Masu Hannun Jari', titleAr: 'تقرير المساهمين' },
  { id: 'capital', number: 28, titleEn: 'Owner Capital Report', titleHa: 'Rahoton Jarin Mai Kasuwanci', titleAr: 'تقرير رأس المال' },
  { id: 'bank_recon', number: 29, titleEn: 'Bank Reconciliation Report', titleHa: 'Rahoton Daidaita Banki', titleAr: 'تقرير مطابقة البنك' },
  { id: 'financial_pos', number: 30, titleEn: 'Financial Position Summary', titleHa: 'Takaitaccen Matsayin Kuɗi', titleAr: 'ملخص المركز المالي' },
];

export const EXTENDED_FINANCIAL_REPORTS: ReportDefinition[] = [
  { id: 'trial_balance', number: 31, titleEn: 'Trial Balance', titleHa: 'Trial Balance (Daidaiton Debit & Credit)', titleAr: 'ميزان المراجعة' },
  { id: 'general_ledger_balances', number: 32, titleEn: 'General Ledger Account Balances', titleHa: 'Ma’aunin Kowane Asusun Ledger', titleAr: 'أرصدة دفتر الأستاذ العام' },
  { id: 'transaction_register', number: 33, titleEn: 'Transaction Register (Full)', titleHa: 'Cikakken Jerin Mu’amaloli (Register)', titleAr: 'سجل المعاملات الكامل' },
  { id: 'investment_account', number: 34, titleEn: 'Investment Account Portfolio', titleHa: 'Asusun Zuba Jari (Investment)', titleAr: 'محفظة حساب الاستثمار' },
  { id: 'fx_conversions', number: 35, titleEn: 'FX & Currency Exchange Charges', titleHa: 'Canjin Kuɗin Waje (FX & Fees)', titleAr: 'صرف العملات الأجنبية والرسوم' },
  { id: 'fixed_assets_depreciation', number: 36, titleEn: 'Fixed Assets & Depreciation', titleHa: 'Kayan Aiki da Raguwar Daraja', titleAr: 'الأصول الثابتة والإهلاك' },
  { id: 'payroll_paye_pension', number: 37, titleEn: 'Payroll, Pension & PAYE Tax', titleHa: 'Albashi, Fansho da Harajin PAYE', titleAr: 'الرواتب والمعاشات وضريبة الدخل' },
  { id: 'business_loans', number: 38, titleEn: 'Business Loans Payable', titleHa: 'Basussukan Kasuwanci (Loans)', titleAr: 'قروض الأعمال المستحقة' },
];

export interface ReportTableData {
  columns: string[];
  rows: Array<Array<string | number>>;
}

export function buildReportData(
  reportId: string,
  ws: WorkspacePayload,
  startDate: string,
  endDate: string,
  branchId: string
): ReportTableData {
  const inRange = (d: string) => {
    const day = (d || '').slice(0, 10);
    if (startDate && day < startDate) return false;
    if (endDate && day > endDate) return false;
    return true;
  };
  const matchBranch = (b?: string | null) => !branchId || branchId === 'all' || !b || b === branchId;

  const salesFiltered = ws.sales.filter((s) => inRange(s.saleDate) && matchBranch(s.branchId));

  switch (reportId) {
    case 'daily_sales':
    case 'weekly_sales':
    case 'monthly_sales':
    case 'annual_sales':
      return {
        columns: ['Invoice', 'Date', 'Channel', 'Type', 'Subtotal', 'VAT', 'Total', 'Paid', 'Status'],
        rows: salesFiltered.map((s) => [
          s.invoiceNo,
          s.saleDate.slice(0, 10),
          s.paymentChannel,
          s.saleType,
          s.subtotal,
          s.taxAmount,
          s.totalAmount,
          s.amountPaid,
          s.paymentStatus,
        ]),
      };
    case 'purchase':
      return {
        columns: ['Purchase No', 'Date', 'Supplier', 'Channel', 'Total', 'Paid', 'Status'],
        rows: ws.purchases
          .filter((p) => inRange(p.purchaseDate) && matchBranch(p.branchId))
          .map((p) => [
            p.purchaseNo,
            p.purchaseDate.slice(0, 10),
            ws.suppliers.find((s) => s.id === p.supplierId)?.name || p.supplierId,
            p.paymentChannel,
            p.totalAmount,
            p.amountPaid,
            p.paymentStatus,
          ]),
      };
    case 'inventory':
      return {
        columns: ['SKU', 'Product', 'Qty On Hand', 'Avg Cost', 'Stock Value', 'Selling Value'],
        rows: ws.inventory
          .filter((i) => matchBranch(i.branchId))
          .map((i) => {
            const p = ws.products.find((pr) => pr.id === i.productId);
            const qty = Number(i.quantityOnHand);
            const cost = Number(i.averageCost || p?.costPrice || 0);
            const sell = Number(p?.sellingPrice || 0);
            return [
              p?.sku || '-',
              p?.nameEn || i.productId,
              qty,
              cost.toFixed(2),
              roundMoney(qty * cost).toFixed(2),
              roundMoney(qty * sell).toFixed(2),
            ];
          }),
      };
    case 'stock_movement':
      return {
        columns: ['Date', 'Product', 'Movement', 'Change', 'Previous', 'New Qty', 'Reference'],
        rows: ws.stockMovements
          .filter((m) => inRange(m.createdAt) && matchBranch(m.branchId))
          .map((m) => [
            m.createdAt.slice(0, 10),
            ws.products.find((p) => p.id === m.productId)?.nameEn || m.productId,
            m.movementType,
            m.quantityChange,
            m.previousQty,
            m.newQty,
            m.referenceNo || '-',
          ]),
      };
    case 'pnl': {
      const ov = computeFinancialOverview(ws, branchId);
      return {
        columns: ['Line Item', 'Amount (NGN)'],
        rows: [
          ['Net Sales Revenue (after Returns & Discounts)', ov.netSales.toFixed(2)],
          ['Less: Sales Returns & Refunds', ov.salesReturns.toFixed(2)],
          ['Less: Cost of Goods Sold (COGS)', ov.cogs.toFixed(2)],
          ['Gross Profit', ov.grossProfit.toFixed(2)],
          ['Plus: Other & Investment Income', ov.otherIncome.toFixed(2)],
          ['Less: Operating, Depreciation, Payroll, FX & Bank Charges', ov.totalExpenses.toFixed(2)],
          ['Net Profit', ov.netProfit.toFixed(2)],
        ],
      };
    }
    case 'balance_sheet': {
      const bs = computeBalanceSheet(ws);
      return {
        columns: ['Section', 'Code', 'Account', 'Balance (NGN)'],
        rows: [
          ...bs.assets.map((a) => ['Asset', a.code, a.nameEn, a.balance.toFixed(2)]),
          ...bs.liabilities.map((l) => ['Liability', l.code, l.nameEn, l.balance.toFixed(2)]),
          ...bs.equity.map((e) => ['Equity', e.code, e.nameEn, e.balance.toFixed(2)]),
          ['Equity', 'NET', 'Current Net Income', bs.netIncomeRetained.toFixed(2)],
        ],
      };
    }
    case 'cash_flow': {
      const cf = computeCashFlowStatement(ws, startDate, endDate);
      return {
        columns: ['Cash Flow Component', 'Amount (NGN)'],
        rows: [
          ['Operating Cash Inflows', cf.operatingInflows.toFixed(2)],
          ['Operating Cash Outflows', cf.operatingOutflows.toFixed(2)],
          ['Net Operating Cash Flow', cf.netOperatingCashFlow.toFixed(2)],
          ['Investing / Savings / Assets Net Cash Flow', cf.investingCashFlow.toFixed(2)],
          ['Financing / Capital / Loans Net Cash Flow', cf.financingCashFlow.toFixed(2)],
          ['Net Change in Cash Position', cf.netCashChange.toFixed(2)],
        ],
      };
    }
    case 'cash_report':
    case 'bank_report':
    case 'pos_report': {
      const sub =
        reportId === 'cash_report' ? 'cash' : reportId === 'bank_report' ? 'bank' : 'pos';
      const accIds = new Set(ws.accounts.filter((a) => a.accountSubtype === sub).map((a) => a.id));
      return {
        columns: ['Reference', 'Date', 'Direction', 'Channel', 'Amount', 'Description'],
        rows: ws.transactions
          .filter((t) => accIds.has(t.accountId) && inRange(t.transactionDate) && matchBranch(t.branchId))
          .map((t) => [
            t.referenceNo,
            t.transactionDate.slice(0, 10),
            t.direction,
            t.paymentChannel,
            t.amount,
            t.description,
          ]),
      };
    }
    case 'savings_report':
      return {
        columns: ['Code', 'Title', 'Purpose', 'Target', 'Balance'],
        rows: ws.savingsAccounts
          .filter((sa) => matchBranch(sa.branchId))
          .map((sa) => [sa.accountCode, sa.title, sa.purpose || '-', sa.targetAmount || '0', sa.currentBalance]),
      };
    case 'bank_charges':
      return {
        columns: ['Reference', 'Category', 'Date', 'Base Amount', 'Fee', 'VAT', 'Total Charge'],
        rows: ws.bankCharges
          .filter((c) => inRange(c.chargedAt) && matchBranch(c.branchId))
          .map((c) => [
            c.chargeReference,
            c.chargeCategory,
            c.chargedAt.slice(0, 10),
            c.baseAmount,
            c.chargeAmount,
            c.vatAmount,
            c.totalCharge,
          ]),
      };
    case 'expenses':
      return {
        columns: ['Expense No', 'Date', 'Category', 'Title', 'Channel', 'Paid By', 'Receipt Ref', 'Amount'],
        rows: ws.expenses
          .filter((e) => inRange(e.expenseDate) && matchBranch(e.branchId))
          .map((e) => [
            e.expenseNo,
            e.expenseDate,
            e.category,
            e.title,
            e.paymentChannel,
            e.paidBy || '-',
            e.receiptRef || '-',
            e.amount,
          ]),
      };
    case 'receivables':
      return {
        columns: ['Ref', 'Customer', 'Original', 'Collected', 'Balance Due', 'Status'],
        rows: ws.receivables
          .filter((r) => matchBranch(r.branchId))
          .map((r) => [
            r.referenceNo,
            ws.customers.find((c) => c.id === r.customerId)?.fullName || r.customerId,
            r.originalAmount,
            r.collectedAmount,
            r.balanceDue,
            r.status,
          ]),
      };
    case 'payables':
      return {
        columns: ['Ref', 'Supplier', 'Original', 'Paid', 'Balance Due', 'Status'],
        rows: ws.payables
          .filter((p) => matchBranch(p.branchId))
          .map((p) => [
            p.referenceNo,
            ws.suppliers.find((s) => s.id === p.supplierId)?.name || p.supplierId,
            p.originalAmount,
            p.paidAmount,
            p.balanceDue,
            p.status,
          ]),
      };
    case 'customers':
      return {
        columns: ['Code', 'Name', 'Phone', 'Credit Limit', 'Current Debt'],
        rows: ws.customers.map((c) => [c.customerCode, c.fullName, c.phone || '-', c.creditLimit, c.currentDebt]),
      };
    case 'suppliers':
      return {
        columns: ['Code', 'Supplier Name', 'Phone', 'Outstanding Balance'],
        rows: ws.suppliers.map((s) => [s.supplierCode, s.name, s.phone || '-', s.currentBalance]),
      };
    case 'staff_perf':
      return {
        columns: ['Staff', 'Clock In', 'Clock Out', 'Opening Cash', 'Closing Cash', 'Status'],
        rows: ws.staffShifts
          .filter((sh) => matchBranch(sh.branchId))
          .map((sh) => [
            ws.staff.find((st) => st.id === sh.staffId)?.fullName || sh.staffId,
            sh.clockInAt.slice(0, 16).replace('T', ' '),
            sh.clockOutAt ? sh.clockOutAt.slice(0, 16).replace('T', ' ') : 'Active',
            sh.openingCash,
            sh.closingCash || '-',
            sh.status,
          ]),
      };
    case 'branch_perf':
      return {
        columns: ['Branch Code', 'Name', 'City', 'Sales Count', 'Sales Revenue'],
        rows: ws.branches.map((b) => {
          const bSales = ws.sales.filter((s) => s.branchId === b.id);
          const total = bSales.reduce((acc, s) => acc + Number(s.totalAmount || 0), 0);
          return [b.code, b.name, b.city || '-', bSales.length, total.toFixed(2)];
        }),
      };
    case 'refunds':
      return {
        columns: ['Refund No', 'Date', 'Channel', 'Condition', 'Amount', 'Reason', 'Status'],
        rows: ws.refunds
          .filter((r) => inRange(r.refundDate) && matchBranch(r.branchId))
          .map((r) => [r.refundNo, r.refundDate.slice(0, 10), r.paymentChannel, r.stockCondition, r.refundAmount, r.reason, r.status]),
      };
    case 'ledger':
      return {
        columns: ['Entry No', 'Date', 'Module', 'Description', 'Status'],
        rows: ws.journalEntries
          .filter((je) => inRange(je.entryDate) && matchBranch(je.branchId))
          .map((je) => [je.entryNumber, je.entryDate, je.referenceType, je.description, je.status]),
      };
    case 'daily_closing':
      return {
        columns: ['Date', 'Opening Cash', 'Total Sales', 'Expenses', 'Expected Cash', 'Actual Cash', 'Variance', 'Status'],
        rows: ws.dailyClosings
          .filter((dc) => inRange(dc.closingDate) && matchBranch(dc.branchId))
          .map((dc) => [
            dc.closingDate,
            dc.openingCash,
            dc.totalSales,
            dc.totalExpenses,
            dc.expectedCashInDrawer,
            dc.actualCashCounted,
            dc.cashVariance,
            dc.status,
          ]),
      };
    case 'audit':
      return {
        columns: ['Timestamp', 'Action', 'Table', 'User', 'Record ID'],
        rows: ws.auditLogs.map((a) => [
          a.createdAt.slice(0, 19).replace('T', ' '),
          a.action,
          a.tableName,
          a.userUid || '-',
          a.recordId || '-',
        ]),
      };
    case 'shareholders':
      return {
        columns: ['Shareholder', 'Phone', 'Ownership %', 'Contributed', 'Withdrawn'],
        rows: ws.shareholders.map((sh) => [
          sh.fullName,
          sh.phone || '-',
          sh.ownershipPct,
          sh.totalContributed,
          sh.totalWithdrawn,
        ]),
      };
    case 'capital':
      return {
        columns: ['Reference', 'Date', 'Type', 'Amount', 'Notes'],
        rows: ws.investments
          .filter((inv) => inRange(inv.entryDate) && matchBranch(inv.branchId))
          .map((inv) => [inv.referenceNo, inv.entryDate, inv.entryType, inv.amount, inv.notes || '-']),
      };
    case 'bank_recon': {
      const recon = reconcileBankStatements(ws.bankStatements, ws.transactions);
      return {
        columns: ['Metric', 'Value'],
        rows: [
          ['Matched Lines', recon.matched],
          ['Unmatched Lines', recon.unmatched],
          ['Duplicate Warnings', recon.duplicates],
          ['Missing Charges', recon.missingCharges],
          ['Statement Inflows', recon.statementTotalInflow.toFixed(2)],
          ['Statement Outflows', recon.statementTotalOutflow.toFixed(2)],
          ['Book Net Movement', recon.bookNetMovement.toFixed(2)],
          ['Discrepancy', recon.discrepancy.toFixed(2)],
        ],
      };
    }
    case 'trial_balance': {
      const tb = computeTrialBalance(ws);
      return {
        columns: ['Code', 'Account', 'Type', 'Debit (NGN)', 'Credit (NGN)'],
        rows: [
          ...tb.rows.map((r) => [
            r.code,
            r.nameEn,
            r.accountType,
            r.debit > 0 ? r.debit.toFixed(2) : '0.00',
            r.credit > 0 ? r.credit.toFixed(2) : '0.00',
          ]),
          ['TOTAL', tb.balanced ? 'Balanced' : 'Unbalanced', '-', tb.totalDebit.toFixed(2), tb.totalCredit.toFixed(2)],
        ],
      };
    }
    case 'general_ledger_balances': {
      const gl = computeGeneralLedger(ws, undefined, startDate || undefined, endDate || undefined);
      return {
        columns: ['Code', 'Account', 'Normal', 'Opening', 'Period DR', 'Period CR', 'Closing Balance'],
        rows: gl.map((g) => [
          g.code,
          g.nameEn,
          g.normalBalance,
          g.openingBalance.toFixed(2),
          g.totalDebit.toFixed(2),
          g.totalCredit.toFixed(2),
          g.closingBalance.toFixed(2),
        ]),
      };
    }
    case 'transaction_register':
      return {
        columns: ['Date', 'Reference', 'Module', 'Account', 'Description', 'Staff', 'Direction', 'Amount'],
        rows: ws.transactions
          .filter((t) => inRange(t.transactionDate) && matchBranch(t.branchId))
          .map((t) => [
            t.transactionDate.slice(0, 10),
            t.referenceNo,
            t.sourceModule || 'general',
            ws.accounts.find((a) => a.id === t.accountId)?.nameEn || t.accountId,
            t.description,
            t.staffName || '-',
            t.direction,
            `${t.direction === 'inflow' ? '+' : '-'}${t.amount}`,
          ]),
      };
    case 'investment_account':
      return {
        columns: ['Venture Title', 'Counterparty', 'Capital', 'Profit', 'Loss', 'Withdrawn', 'Current Balance', 'Status'],
        rows: (ws.businessInvestments || [])
          .filter((inv) => matchBranch(inv.branchId))
          .map((inv) => [
            inv.title,
            inv.counterParty || '-',
            inv.capitalAmount,
            inv.profitAmount,
            inv.lossAmount,
            inv.withdrawnAmount,
            inv.currentBalance,
            inv.status,
          ]),
      };
    case 'fx_conversions':
      return {
        columns: ['Date', 'Reference', 'Direction', 'Currency', 'FX Amount', 'Rate', 'Naira Amount', 'FX Fee'],
        rows: (ws.fxConversions || [])
          .filter((f) => inRange(f.conversionDate) && matchBranch(f.branchId))
          .map((f) => [
            f.conversionDate,
            f.referenceNo,
            f.direction,
            f.foreignCurrency,
            f.foreignAmount,
            f.exchangeRate,
            f.nairaAmount,
            f.feeAmount,
          ]),
      };
    case 'fixed_assets_depreciation':
      return {
        columns: ['Code', 'Asset Name', 'Purchase Cost', 'Salvage', 'Life (Yrs)', 'Annual Depr.', 'Monthly Depr.', 'Accum. Depr.', 'Book Value'],
        rows: (ws.fixedAssets || [])
          .filter((fa) => matchBranch(fa.branchId))
          .map((fa) => [
            fa.assetCode,
            fa.name,
            fa.purchaseCost,
            fa.salvageValue,
            fa.usefulLifeYears,
            fa.annualDepreciation,
            fa.monthlyDepreciation,
            fa.accumulatedDepreciation,
            fa.currentBookValue,
          ]),
      };
    case 'payroll_paye_pension':
      return {
        columns: ['Pay Date', 'Period', 'Staff', 'Gross Salary', 'Emp. Pension', 'Employer Pension', 'PAYE Tax', 'Net Salary', 'PAYE Status', 'Pension Status'],
        rows: (ws.payrollRuns || [])
          .filter((pr) => inRange(pr.payDate) && matchBranch(pr.branchId))
          .map((pr) => [
            pr.payDate,
            pr.payPeriod,
            pr.staffName,
            pr.grossSalary,
            pr.employeePension,
            pr.employerPension,
            pr.payeAmount,
            pr.netSalary,
            pr.payeStatus,
            pr.pensionStatus,
          ]),
      };
    case 'business_loans':
      return {
        columns: ['Loan Date', 'Reference', 'Lender', 'Principal', 'Repaid', 'Balance Due', 'Status'],
        rows: (ws.businessLoans || [])
          .filter((ln) => inRange(ln.loanDate) && matchBranch(ln.branchId))
          .map((ln) => [
            ln.loanDate,
            ln.referenceNo,
            ln.lenderName,
            ln.principalAmount,
            ln.repaidAmount,
            ln.balanceDue,
            ln.status,
          ]),
      };
    case 'financial_pos':
    default: {
      const ov = computeFinancialOverview(ws, branchId);
      return {
        columns: ['Position Metric', 'NGN (₦)'],
        rows: [
          ['Total Available Money', ov.totalAvailableMoney.toFixed(2)],
          ['Investment Account Balance', ov.totalBusinessInvestments.toFixed(2)],
          ['Fixed Assets Book Value', ov.totalFixedAssetsBookValue.toFixed(2)],
          ['Total Owner Capital', ov.totalOwnerCapital.toFixed(2)],
          ['Inventory Value (Cost)', ov.totalStockValue.toFixed(2)],
          ['Expected Selling Value', ov.expectedSellingValue.toFixed(2)],
          ['Total Receivables', ov.totalReceivables.toFixed(2)],
          ['Total Payables', ov.totalPayables.toFixed(2)],
          ['PAYE & Pension Payable', (ov.totalPayePayable + ov.totalPensionPayable).toFixed(2)],
          ['Business Loans Payable', ov.totalLoansPayable.toFixed(2)],
          ['Gross Profit', ov.grossProfit.toFixed(2)],
          ['Net Profit', ov.netProfit.toFixed(2)],
        ],
      };
    }
  }
}

export function convertReportToCsv(data: ReportTableData): string {
  const escape = (val: string | number) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  return [
    data.columns.map(escape).join(','),
    ...data.rows.map((r) => r.map(escape).join(',')),
  ].join('\n');
}
