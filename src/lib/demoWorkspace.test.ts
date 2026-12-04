import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDemoClosing,
  applyDemoJournal,
  applyDemoMissingBankCharge,
  applyDemoProductUpdate,
  applyDemoPurchase,
  applyDemoSale,
  applyDemoSaveReconciliation,
  createInitialDemoWorkspace,
} from './demoWorkspace';
import { validateJournalLines } from './accounting';
import { computeBalanceSheet } from './erpAnalytics';

test('applyDemoSale updates inventory, accounts, bank charges, and posts balanced journal', () => {
  const initial = createInitialDemoWorkspace();
  const branchId = initial.branches[0].id;
  const prod = initial.products[0];
  const initialPosBalance = Number(
    initial.accounts.find((a) => a.accountSubtype === 'pos')?.currentBalance
  );

  const { next, invoiceNo, totalAmount } = applyDemoSale(initial, {
    branchId,
    customerId: null,
    saleType: 'retail',
    paymentChannel: 'pos',
    discountAmount: 0,
    amountPaid: 0,
    items: [{ productId: prod.id, quantity: 2, unitPrice: Number(prod.sellingPrice) }],
  });

  assert.ok(invoiceNo.startsWith('INV-'));
  assert.ok(totalAmount > 0);
  const updatedInv = next.inventory.find((i) => i.branchId === branchId && i.productId === prod.id);
  assert.equal(Number(updatedInv?.quantityOnHand), 40);

  const latestJe = next.journalEntries[0];
  const latestLines = next.journalLines.filter((l) => l.journalEntryId === latestJe.id);
  const check = validateJournalLines(
    latestLines.map((l) => ({
      accountId: l.accountId,
      debit: Number(l.debit),
      credit: Number(l.credit),
    }))
  );
  assert.equal(check.valid, true);

  assert.equal(next.bankCharges.length, initial.bankCharges.length + 2);
  const updatedPosBalance = Number(
    next.accounts.find((a) => a.accountSubtype === 'pos')?.currentBalance
  );
  assert.notEqual(updatedPosBalance, initialPosBalance);
  assert.equal(computeBalanceSheet(next).balanced, true);
});

test('applyDemoSale handles split Cash + POS payments while preserving Balance Sheet invariant', () => {
  const initial = createInitialDemoWorkspace();
  const branchId = initial.branches[0].id;
  const prod = initial.products[0];
  const initialCash = Number(initial.accounts.find((a) => a.accountSubtype === 'cash')?.currentBalance);
  const initialPos = Number(initial.accounts.find((a) => a.accountSubtype === 'pos')?.currentBalance);

  // Unit price 76000 * 1 + 7.5% VAT = 81700
  const { next, totalAmount } = applyDemoSale(initial, {
    branchId,
    customerId: null,
    saleType: 'retail',
    paymentChannel: 'split',
    discountAmount: 0,
    amountPaid: 81700,
    splitDetails: {
      cashAmount: 31700,
      electronicChannel: 'pos',
      electronicAmount: 50000,
    },
    items: [{ productId: prod.id, quantity: 1, unitPrice: 76000 }],
  });

  assert.equal(totalAmount, 81700);
  assert.equal(next.sales[0].items?.length, 1);
  assert.equal(next.sales[0].paymentChannel, 'split');
  const nextCash = Number(next.accounts.find((a) => a.accountSubtype === 'cash')?.currentBalance);
  const nextPos = Number(next.accounts.find((a) => a.accountSubtype === 'pos')?.currentBalance);
  assert.equal(nextCash, initialCash + 31700);
  assert.ok(nextPos > initialPos);
  assert.equal(computeBalanceSheet(next).balanced, true);
});

test('applyDemoPurchase updates landed cost, payables, audit logs, and keeps Balance Sheet balanced', () => {
  const initial = createInitialDemoWorkspace();
  const branchId = initial.branches[0].id;
  const prod = initial.products[0];
  const supplierId = initial.suppliers[0].id;

  const afterPurchase = applyDemoPurchase(initial, {
    branchId,
    supplierId,
    paymentChannel: 'credit',
    transportCost: 10000,
    otherCost: 5000,
    amountPaid: 50000,
    items: [{ productId: prod.id, quantity: 10, unitCost: 68000 }],
  });

  // 10 * 68000 + 10000 + 5000 = 695000 total; 50000 paid; 645000 payable
  assert.equal(Number(afterPurchase.purchases[0].totalAmount), 695000);
  assert.equal(Number(afterPurchase.purchases[0].transportCost), 10000);
  assert.equal(afterPurchase.payables.length, initial.payables.length + 1);
  assert.equal(Number(afterPurchase.payables[0].balanceDue), 645000);
  assert.equal(afterPurchase.auditLogs.length, initial.auditLogs.length + 1);
  assert.equal(computeBalanceSheet(afterPurchase).balanced, true);
});

test('applyDemoProductUpdate, applyDemoMissingBankCharge duplicate guard, and reconciliation keep ledger balanced', () => {
  const initial = createInitialDemoWorkspace();
  const prodId = initial.products[0].id;
  const edited = applyDemoProductUpdate(initial, prodId, { sellingPrice: '78500' });
  assert.equal(edited.products.find((p) => p.id === prodId)?.sellingPrice, '78500');

  const bankAcc = edited.accounts.find((a) => a.accountSubtype === 'bank')!;
  const withStmt = {
    ...edited,
    bankStatements: [
      {
        id: 'stmt-test-1',
        branchId: edited.branches[0].id,
        accountId: bankAcc.id,
        statementDate: '2026-12-03',
        referenceNo: 'STMT-FEE-01',
        description: 'SMS Charge Fee',
        direction: 'outflow' as const,
        amount: '53.75',
        status: 'missing_charge' as const,
      },
      {
        id: 'stmt-test-2',
        branchId: edited.branches[0].id,
        accountId: bankAcc.id,
        statementDate: '2026-12-03',
        referenceNo: 'STMT-FEE-01',
        description: 'SMS Charge Fee Dup',
        direction: 'outflow' as const,
        amount: '53.75',
        status: 'missing_charge' as const,
      },
    ],
  };

  const afterCharge = applyDemoMissingBankCharge(withStmt, 'stmt-test-1');
  assert.equal(afterCharge.bankCharges.length, withStmt.bankCharges.length + 1);
  assert.equal(afterCharge.bankStatements[0].status, 'matched');
  assert.equal(computeBalanceSheet(afterCharge).balanced, true);

  // Duplicate charge on same ref should be marked duplicate instead of double-posting
  const afterDup = applyDemoMissingBankCharge(afterCharge, 'stmt-test-2');
  assert.equal(afterDup.bankCharges.length, afterCharge.bankCharges.length);
  assert.equal(afterDup.bankStatements[1].status, 'duplicate');

  const afterRecon = applyDemoSaveReconciliation(afterDup, {
    branchId: afterDup.branches[0].id,
    accountId: bankAcc.id,
    statementBalance: Number(
      afterDup.accounts.find((a) => a.id === bankAcc.id)?.currentBalance
    ),
    bookBalance: Number(afterDup.accounts.find((a) => a.id === bankAcc.id)?.currentBalance),
  });
  assert.equal(afterRecon.bankReconciliations.length, 1);
  assert.equal(afterRecon.bankReconciliations[0].status, 'reconciled');
});

test('applyDemoJournal and applyDemoClosing enforce double-entry and compute variance', () => {
  const initial = createInitialDemoWorkspace();
  const branchId = initial.branches[0].id;
  const cash = initial.accounts.find((a) => a.accountSubtype === 'cash')!;
  const bank = initial.accounts.find((a) => a.accountSubtype === 'bank')!;

  const afterJe = applyDemoJournal(initial, {
    branchId,
    entryDate: '2026-12-03',
    description: 'Cash deposit to bank',
    lines: [
      { accountId: bank.id, description: 'Deposit', debit: 50000, credit: 0 },
      { accountId: cash.id, description: 'Cash out', debit: 0, credit: 50000 },
    ],
  });

  assert.equal(Number(afterJe.accounts.find((a) => a.id === cash.id)?.currentBalance), 435000);
  assert.equal(Number(afterJe.accounts.find((a) => a.id === bank.id)?.currentBalance), 2500000);

  const afterClose = applyDemoClosing(afterJe, {
    branchId,
    closingDate: '2026-12-03',
    openingCash: 485000,
    actualCashCounted: 434500,
  });

  assert.equal(afterClose.dailyClosings.length, 1);
  assert.equal(Number(afterClose.dailyClosings[0].cashVariance), -500);
});
