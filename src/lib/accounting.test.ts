import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateJournalLines,
  computeAccountBalanceDelta,
  buildSaleJournalLines,
  buildPurchaseJournalLines,
  computeClosingVariance,
  calculateStraightLineDepreciation,
  calculatePayrollBreakdown,
  buildPayrollJournalLines,
} from './accounting';

test('validateJournalLines accepts balanced multi-line entry', () => {
  const res = validateJournalLines([
    { accountId: 'acc-cash', debit: 10750, credit: 0 },
    { accountId: 'acc-sales', debit: 0, credit: 10000 },
    { accountId: 'acc-vat', debit: 0, credit: 750 },
  ]);
  assert.equal(res.valid, true);
  assert.equal(res.totalDebit, 10750);
  assert.equal(res.totalCredit, 10750);
});

test('validateJournalLines rejects unbalanced debit vs credit', () => {
  const res = validateJournalLines([
    { accountId: 'acc-cash', debit: 10000, credit: 0 },
    { accountId: 'acc-sales', debit: 0, credit: 9500 },
  ]);
  assert.equal(res.valid, false);
  assert.match(res.error ?? '', /Unbalanced/);
});

test('validateJournalLines rejects line with both debit and credit', () => {
  const res = validateJournalLines([
    { accountId: 'acc-cash', debit: 500, credit: 500 },
    { accountId: 'acc-sales', debit: 0, credit: 500 },
  ]);
  assert.equal(res.valid, false);
});

test('buildSaleJournalLines produces balanced split payment + VAT + COGS entry', () => {
  const lines = buildSaleJournalLines({
    paymentAccountId: 'acc-pos',
    receivableAccountId: 'acc-ar',
    salesRevenueAccountId: 'acc-sales',
    vatPayableAccountId: 'acc-vat',
    cogsAccountId: 'acc-cogs',
    inventoryAccountId: 'acc-inv',
    totalAmount: 107500,
    amountPaid: 50000,
    taxAmount: 7500,
    totalCogs: 80000,
    invoiceNo: 'INV-001',
  });
  const check = validateJournalLines(lines);
  assert.equal(check.valid, true);
  assert.equal(check.totalDebit, 187500);
  assert.equal(check.totalCredit, 187500);
});

test('buildSaleJournalLines handles multi-leg paymentSplits plus partial receivable balance', () => {
  const lines = buildSaleJournalLines({
    paymentAccountId: 'acc-cash',
    receivableAccountId: 'acc-ar',
    salesRevenueAccountId: 'acc-sales',
    vatPayableAccountId: 'acc-vat',
    cogsAccountId: 'acc-cogs',
    inventoryAccountId: 'acc-inv',
    totalAmount: 107500,
    amountPaid: 80000,
    taxAmount: 7500,
    totalCogs: 70000,
    invoiceNo: 'INV-SPLIT-1',
    paymentSplits: [
      { accountId: 'acc-cash', amount: 30000, label: 'Cash leg' },
      { accountId: 'acc-pos', amount: 50000, label: 'POS leg' },
    ],
  });
  const check = validateJournalLines(lines);
  assert.equal(check.valid, true);
  assert.equal(lines.find((l) => l.accountId === 'acc-cash')?.debit, 30000);
  assert.equal(lines.find((l) => l.accountId === 'acc-pos')?.debit, 50000);
  assert.equal(lines.find((l) => l.accountId === 'acc-ar')?.debit, 27500);
});

test('buildPurchaseJournalLines balances inventory debit against cash payment and payable credit', () => {
  const lines = buildPurchaseJournalLines({
    inventoryAccountId: 'acc-inv',
    paymentAccountId: 'acc-bank',
    payableAccountId: 'acc-ap',
    totalAmount: 250000,
    amountPaid: 100000,
    purchaseNo: 'PUR-009',
  });
  const check = validateJournalLines(lines);
  assert.equal(check.valid, true);
  assert.equal(check.totalDebit, 250000);
  assert.equal(lines.find((l) => l.accountId === 'acc-bank')?.credit, 100000);
  assert.equal(lines.find((l) => l.accountId === 'acc-ap')?.credit, 150000);
});

test('computeAccountBalanceDelta handles debit-normal vs credit-normal accounts', () => {
  assert.equal(computeAccountBalanceDelta('debit', 5000, 1200), 3800);
  assert.equal(computeAccountBalanceDelta('credit', 200, 1500), 1300);
});

test('computeClosingVariance accurately computes drawer shortage/surplus', () => {
  assert.equal(computeClosingVariance(50000, 49500), -500);
  assert.equal(computeClosingVariance(50000, 50200), 200);
});

test('calculateStraightLineDepreciation matches practical example (300,000 / 3 yrs = 100,000/yr & 8,333.33/mo)', () => {
  const res = calculateStraightLineDepreciation(300000, 0, 3);
  assert.equal(res.annualDepreciation, 100000);
  assert.equal(res.monthlyDepreciation, 8333.33);
});

test('calculatePayrollBreakdown & buildPayrollJournalLines match Pension 8%/10% & PAYE 5,000 example', () => {
  const brk = calculatePayrollBreakdown({
    grossSalary: 100000,
    employeePensionRate: 8,
    employerPensionRate: 10,
    payeAmountOverride: 5000,
  });
  assert.equal(brk.employeePension, 8000);
  assert.equal(brk.employerPension, 10000);
  assert.equal(brk.totalPension, 18000);
  assert.equal(brk.payeAmount, 5000);
  assert.equal(brk.netSalary, 87000);
  assert.equal(brk.totalEmployerCost, 110000); // Gross + Employer Pension (never extra PAYE expense)

  const lines = buildPayrollJournalLines({
    payrollExpenseAccountId: 'acc-5400',
    paymentAccountId: 'acc-1020',
    payePayableAccountId: 'acc-2110',
    pensionPayableAccountId: 'acc-2120',
    staffName: 'Sadiq',
    payPeriod: '2026-12',
    breakdown: brk,
  });
  const check = validateJournalLines(lines);
  assert.equal(check.valid, true);
  assert.equal(check.totalDebit, 110000);
  assert.equal(check.totalCredit, 110000);
});
