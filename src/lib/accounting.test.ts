import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateJournalLines,
  computeAccountBalanceDelta,
  buildSaleJournalLines,
  buildPurchaseJournalLines,
  computeClosingVariance,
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
