export interface JournalLineInput {
  accountId: string;
  description?: string;
  debit: number;
  credit: number;
}

export interface JournalValidationResult {
  valid: boolean;
  totalDebit: number;
  totalCredit: number;
  error?: string;
}

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function toKobo(value: number): number {
  return Math.round(roundMoney(value) * 100);
}

export function validateJournalLines(lines: JournalLineInput[]): JournalValidationResult {
  if (!Array.isArray(lines) || lines.length < 2) {
    return {
      valid: false,
      totalDebit: 0,
      totalCredit: 0,
      error: 'A journal entry must contain at least 2 lines (Debit and Credit).',
    };
  }

  let debitKobo = 0;
  let creditKobo = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const d = toKobo(line.debit);
    const c = toKobo(line.credit);

    if (!line.accountId) {
      return {
        valid: false,
        totalDebit: debitKobo / 100,
        totalCredit: creditKobo / 100,
        error: `Line ${i + 1} is missing an accountId.`,
      };
    }

    if (d < 0 || c < 0) {
      return {
        valid: false,
        totalDebit: debitKobo / 100,
        totalCredit: creditKobo / 100,
        error: `Line ${i + 1} cannot have negative amounts.`,
      };
    }

    if ((d > 0 && c > 0) || (d === 0 && c === 0)) {
      return {
        valid: false,
        totalDebit: debitKobo / 100,
        totalCredit: creditKobo / 100,
        error: `Line ${i + 1} must have strictly either a Debit or a Credit amount.`,
      };
    }

    debitKobo += d;
    creditKobo += c;
  }

  if (debitKobo <= 0 || debitKobo !== creditKobo) {
    return {
      valid: false,
      totalDebit: debitKobo / 100,
      totalCredit: creditKobo / 100,
      error: `Unbalanced journal entry: SUM(debit)=${(debitKobo / 100).toFixed(2)} does not equal SUM(credit)=${(creditKobo / 100).toFixed(2)}.`,
    };
  }

  return {
    valid: true,
    totalDebit: debitKobo / 100,
    totalCredit: creditKobo / 100,
  };
}

export function computeAccountBalanceDelta(
  normalBalance: 'debit' | 'credit',
  debit: number,
  credit: number
): number {
  const d = roundMoney(debit);
  const c = roundMoney(credit);
  return normalBalance === 'debit' ? roundMoney(d - c) : roundMoney(c - d);
}

export interface SaleAccountingParams {
  paymentAccountId: string;
  receivableAccountId: string;
  salesRevenueAccountId: string;
  vatPayableAccountId: string;
  cogsAccountId: string;
  inventoryAccountId: string;
  totalAmount: number;
  amountPaid: number;
  taxAmount: number;
  totalCogs: number;
  invoiceNo: string;
  paymentSplits?: Array<{ accountId: string; amount: number; label?: string }>;
}

export function buildSaleJournalLines(params: SaleAccountingParams): JournalLineInput[] {
  const total = roundMoney(params.totalAmount);
  const splits = (params.paymentSplits || []).filter((s) => roundMoney(s.amount) > 0 && s.accountId);
  const splitSum = roundMoney(splits.reduce((acc, s) => acc + roundMoney(s.amount), 0));
  const paid = Math.min(
    total,
    Math.max(0, roundMoney(splits.length > 0 ? splitSum : params.amountPaid))
  );
  const unpaid = roundMoney(total - paid);
  const tax = Math.min(total, Math.max(0, roundMoney(params.taxAmount)));
  const revenue = roundMoney(total - tax);
  const cogs = Math.max(0, roundMoney(params.totalCogs));

  const lines: JournalLineInput[] = [];

  if (paid > 0) {
    if (splits.length > 0) {
      let remainingPaid = paid;
      for (let i = 0; i < splits.length && remainingPaid > 0; i++) {
        const s = splits[i];
        const legAmt = i === splits.length - 1 ? remainingPaid : Math.min(remainingPaid, roundMoney(s.amount));
        if (legAmt > 0) {
          lines.push({
            accountId: s.accountId,
            description: `${s.label || 'Split payment'} on ${params.invoiceNo}`,
            debit: legAmt,
            credit: 0,
          });
          remainingPaid = roundMoney(remainingPaid - legAmt);
        }
      }
    } else {
      lines.push({
        accountId: params.paymentAccountId,
        description: `Payment received on ${params.invoiceNo}`,
        debit: paid,
        credit: 0,
      });
    }
  }

  if (unpaid > 0) {
    lines.push({
      accountId: params.receivableAccountId,
      description: `Customer credit balance on ${params.invoiceNo}`,
      debit: unpaid,
      credit: 0,
    });
  }

  if (revenue > 0) {
    lines.push({
      accountId: params.salesRevenueAccountId,
      description: `Sales revenue for ${params.invoiceNo}`,
      debit: 0,
      credit: revenue,
    });
  }

  if (tax > 0) {
    lines.push({
      accountId: params.vatPayableAccountId,
      description: `Output VAT on ${params.invoiceNo}`,
      debit: 0,
      credit: tax,
    });
  }

  if (cogs > 0) {
    lines.push({
      accountId: params.cogsAccountId,
      description: `Cost of goods sold for ${params.invoiceNo}`,
      debit: cogs,
      credit: 0,
    });
    lines.push({
      accountId: params.inventoryAccountId,
      description: `Inventory reduction for ${params.invoiceNo}`,
      debit: 0,
      credit: cogs,
    });
  }

  return lines;
}

export interface PurchaseAccountingParams {
  inventoryAccountId: string;
  paymentAccountId: string;
  payableAccountId: string;
  totalAmount: number;
  amountPaid: number;
  purchaseNo: string;
}

export function buildPurchaseJournalLines(params: PurchaseAccountingParams): JournalLineInput[] {
  const total = Math.max(0, roundMoney(params.totalAmount));
  const paid = Math.min(total, Math.max(0, roundMoney(params.amountPaid)));
  const unpaid = roundMoney(total - paid);

  const lines: JournalLineInput[] = [];
  if (total > 0) {
    lines.push({
      accountId: params.inventoryAccountId,
      description: `Inventory restock ${params.purchaseNo}`,
      debit: total,
      credit: 0,
    });
  }
  if (paid > 0) {
    lines.push({
      accountId: params.paymentAccountId,
      description: `Payment for purchase ${params.purchaseNo}`,
      debit: 0,
      credit: paid,
    });
  }
  if (unpaid > 0) {
    lines.push({
      accountId: params.payableAccountId,
      description: `Supplier credit balance ${params.purchaseNo}`,
      debit: 0,
      credit: unpaid,
    });
  }
  return lines;
}

export function computeClosingVariance(expectedCash: number, actualCashCounted: number): number {
  return roundMoney(actualCashCounted - expectedCash);
}

export interface DepreciationScheduleResult {
  depreciableBase: number;
  annualDepreciation: number;
  monthlyDepreciation: number;
}

export function calculateStraightLineDepreciation(
  purchaseCost: number,
  salvageValue: number,
  usefulLifeYears: number
): DepreciationScheduleResult {
  const cost = Math.max(0, roundMoney(purchaseCost));
  const salvage = Math.min(cost, Math.max(0, roundMoney(salvageValue)));
  const years = Math.max(0.25, Number(usefulLifeYears) || 1);
  const depreciableBase = roundMoney(cost - salvage);
  const annualDepreciation = roundMoney(depreciableBase / years);
  const monthlyDepreciation = roundMoney(annualDepreciation / 12);
  return { depreciableBase, annualDepreciation, monthlyDepreciation };
}

export interface PayrollBreakdownResult {
  grossSalary: number;
  employeePension: number;
  employerPension: number;
  totalPension: number;
  payeAmount: number;
  netSalary: number;
  totalEmployerCost: number;
}

export function calculatePayrollBreakdown(params: {
  grossSalary: number;
  employeePensionRate: number;
  employerPensionRate: number;
  payeRate?: number;
  payeAmountOverride?: number;
}): PayrollBreakdownResult {
  const grossSalary = Math.max(0, roundMoney(params.grossSalary));
  const empRate = Math.max(0, Number(params.employeePensionRate) || 0);
  const erRate = Math.max(0, Number(params.employerPensionRate) || 0);
  const employeePension = roundMoney(grossSalary * (empRate / 100));
  const employerPension = roundMoney(grossSalary * (erRate / 100));
  const totalPension = roundMoney(employeePension + employerPension);

  const payeAmount =
    params.payeAmountOverride !== undefined && Number.isFinite(params.payeAmountOverride)
      ? Math.max(0, Math.min(roundMoney(grossSalary - employeePension), roundMoney(params.payeAmountOverride)))
      : roundMoney(grossSalary * (Math.max(0, Number(params.payeRate) || 0) / 100));

  const netSalary = Math.max(0, roundMoney(grossSalary - employeePension - payeAmount));
  const totalEmployerCost = roundMoney(grossSalary + employerPension);

  return {
    grossSalary,
    employeePension,
    employerPension,
    totalPension,
    payeAmount,
    netSalary,
    totalEmployerCost,
  };
}

export function buildPayrollJournalLines(params: {
  payrollExpenseAccountId: string;
  paymentAccountId: string;
  payePayableAccountId: string;
  pensionPayableAccountId: string;
  staffName: string;
  payPeriod: string;
  breakdown: PayrollBreakdownResult;
}): JournalLineInput[] {
  const { breakdown } = params;
  const lines: JournalLineInput[] = [];
  if (breakdown.totalEmployerCost > 0) {
    lines.push({
      accountId: params.payrollExpenseAccountId,
      description: `Payroll Gross + Employer Pension (${params.staffName} · ${params.payPeriod})`,
      debit: breakdown.totalEmployerCost,
      credit: 0,
    });
  }
  if (breakdown.netSalary > 0) {
    lines.push({
      accountId: params.paymentAccountId,
      description: `Net salary paid to ${params.staffName}`,
      debit: 0,
      credit: breakdown.netSalary,
    });
  }
  if (breakdown.payeAmount > 0) {
    lines.push({
      accountId: params.payePayableAccountId,
      description: `PAYE tax withheld (${params.staffName})`,
      debit: 0,
      credit: breakdown.payeAmount,
    });
  }
  if (breakdown.totalPension > 0) {
    lines.push({
      accountId: params.pensionPayableAccountId,
      description: `Employee + Employer pension payable (${params.staffName})`,
      debit: 0,
      credit: breakdown.totalPension,
    });
  }
  return lines;
}
