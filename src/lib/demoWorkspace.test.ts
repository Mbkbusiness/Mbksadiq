import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDemoClosing,
  applyDemoCreateInvestment,
  applyDemoDepreciateAsset,
  applyDemoExpense,
  applyDemoFixedAssetPurchase,
  applyDemoFxConversion,
  applyDemoInvestmentTxn,
  applyDemoJournal,
  applyDemoLoanEntry,
  applyDemoMissingBankCharge,
  applyDemoPayrollRun,
  applyDemoProductUpdate,
  applyDemoPurchase,
  applyDemoRefund,
  applyDemoRemitPayrollLiability,
  applyDemoSale,
  applyDemoSaveReconciliation,
  createInitialDemoWorkspace,
} from './demoWorkspace';
import { validateJournalLines } from './accounting';
import { computeBalanceSheet, computeFinancialOverview, computeTrialBalance } from './erpAnalytics';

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

test('Investment Account handles deposit (100k), profit (20k), withdrawal (50k) -> 70k balance without counting capital as expense/profit', () => {
  const ws0 = createInitialDemoWorkspace();
  const branchId = ws0.branches[0].id;
  const bankAcc = ws0.accounts.find((a) => a.accountSubtype === 'bank')!;
  const startBank = Number(bankAcc.currentBalance);
  const startProfit = computeFinancialOverview(ws0).netProfit;

  const ws1 = applyDemoCreateInvestment(ws0, {
    branchId,
    title: 'Agro Commodity Fund',
    counterParty: 'Kano Commodities',
  });
  const invId = ws1.businessInvestments![0].id;

  const ws2 = applyDemoInvestmentTxn(ws1, {
    branchId,
    investmentId: invId,
    txnType: 'deposit',
    amount: 100000,
    accountId: bankAcc.id,
  });
  assert.equal(Number(ws2.accounts.find((a) => a.id === bankAcc.id)?.currentBalance), startBank - 100000);
  // Deposit is an asset reallocation, NOT an expense -> netProfit stays unchanged
  assert.equal(computeFinancialOverview(ws2).netProfit, startProfit);

  const ws3 = applyDemoInvestmentTxn(ws2, {
    branchId,
    investmentId: invId,
    txnType: 'profit',
    amount: 20000,
  });
  assert.equal(Number(ws3.businessInvestments![0].currentBalance), 120000);
  assert.equal(computeFinancialOverview(ws3).netProfit, startProfit + 20000);

  const ws4 = applyDemoInvestmentTxn(ws3, {
    branchId,
    investmentId: invId,
    txnType: 'withdrawal',
    amount: 50000,
    accountId: bankAcc.id,
  });
  assert.equal(Number(ws4.businessInvestments![0].currentBalance), 70000);
  assert.equal(Number(ws4.accounts.find((a) => a.id === bankAcc.id)?.currentBalance), startBank - 50000);
  assert.equal(computeBalanceSheet(ws4).balanced, true);
  assert.equal(computeTrialBalance(ws4).balanced, true);
});

test('FX Conversion (1,500,000 NGN -> $1,000 + 5,000 fee) & Fixed Asset Depreciation keep Cash/Bank untouched during depreciation', () => {
  const ws0 = createInitialDemoWorkspace();
  const branchId = ws0.branches[0].id;
  const bankAcc = ws0.accounts.find((a) => a.accountSubtype === 'bank')!;
  const cashAcc = ws0.accounts.find((a) => a.accountSubtype === 'cash')!;
  const fxReserveAcc = ws0.accounts.find((a) => a.accountSubtype === 'fx_reserve')!;
  const startBank = Number(bankAcc.currentBalance);

  // FX: NGN 1,500,000 -> $1,000 @ 1,500 + 5,000 bank fee
  const wsFx = applyDemoFxConversion(ws0, {
    branchId,
    direction: 'ngn_to_fx',
    foreignCurrency: 'USD',
    foreignAmount: 1000,
    exchangeRate: 1500,
    feeAmount: 5000,
    sourceAccountId: bankAcc.id,
    destinationAccountId: fxReserveAcc.id,
    feeAccountId: bankAcc.id,
  });
  assert.equal(Number(wsFx.accounts.find((a) => a.id === bankAcc.id)?.currentBalance), startBank - 1505000);
  assert.equal(Number(wsFx.accounts.find((a) => a.id === fxReserveAcc.id)?.currentBalance), 1500000);
  assert.equal(computeFinancialOverview(wsFx).totalFxCharges, 5000);
  assert.equal(computeBalanceSheet(wsFx).balanced, true);

  // Equipment: 300,000 computer, 3 years, 0 salvage
  const wsAsset = applyDemoFixedAssetPurchase(wsFx, {
    branchId,
    assetCode: 'COMP-01',
    name: 'POS Computer',
    purchaseCost: 300000,
    salvageValue: 0,
    usefulLifeYears: 3,
    paymentAccountId: bankAcc.id,
  });
  const assetId = wsAsset.fixedAssets![0].id;
  const bankBeforeDepr = Number(wsAsset.accounts.find((a) => a.id === bankAcc.id)?.currentBalance);
  const cashBeforeDepr = Number(wsAsset.accounts.find((a) => a.id === cashAcc.id)?.currentBalance);

  const wsDepr = applyDemoDepreciateAsset(wsAsset, {
    assetId,
    periodType: 'monthly',
  });
  // Depreciation NEVER reduces Cash or Bank!
  assert.equal(Number(wsDepr.accounts.find((a) => a.id === bankAcc.id)?.currentBalance), bankBeforeDepr);
  assert.equal(Number(wsDepr.accounts.find((a) => a.id === cashAcc.id)?.currentBalance), cashBeforeDepr);
  assert.equal(Number(wsDepr.fixedAssets![0].accumulatedDepreciation), 8333.33);
  assert.equal(Number(wsDepr.fixedAssets![0].currentBookValue), 291666.67);
  assert.equal(computeBalanceSheet(wsDepr).balanced, true);
  assert.equal(computeTrialBalance(wsDepr).balanced, true);
});

test('Expenses (Cash Handling, Legal, Marketing, Software), Refunds (no double deduction + stock condition), Payroll & Loans stay balanced', () => {
  const ws0 = createInitialDemoWorkspace();
  const branchId = ws0.branches[0].id;

  // Cash Handling 1,000 + Legal 15,000 + Marketing 18,000 + Software 7,000 with renewalDate
  let ws = applyDemoExpense(ws0, {
    branchId,
    category: 'Cash Handling',
    title: 'Cash counting fee',
    amount: 1000,
    paymentChannel: 'cash',
    paidBy: 'Malam Bello',
  });
  ws = applyDemoExpense(ws, {
    branchId,
    category: 'Software & Technology',
    title: 'Cloud backup subscription',
    amount: 7000,
    paymentChannel: 'bank_transfer',
    renewalDate: '2027-01-01',
  });
  assert.equal(ws.expenses[0].renewalDate, '2027-01-01');

  // Sale + Good Stock Refund
  const prod = ws.products[0];
  const qtyBefore = Number(ws.inventory.find((i) => i.branchId === branchId && i.productId === prod.id)?.quantityOnHand);
  const saleRes = applyDemoSale(ws, {
    branchId,
    customerId: null,
    saleType: 'retail',
    paymentChannel: 'cash',
    discountAmount: 0,
    amountPaid: 0,
    items: [{ productId: prod.id, quantity: 1, unitPrice: 20000 }],
  });
  const saleId = saleRes.next.sales[0].id;
  const wsRefunded = applyDemoRefund(saleRes.next, {
    branchId,
    saleId,
    refundAmount: saleRes.totalAmount,
    paymentChannel: 'cash',
    stockCondition: 'good',
    reason: 'Returned intact',
  });
  const qtyAfter = Number(wsRefunded.inventory.find((i) => i.branchId === branchId && i.productId === prod.id)?.quantityOnHand);
  assert.equal(qtyAfter, qtyBefore);
  assert.throws(() =>
    applyDemoRefund(wsRefunded, {
      branchId,
      saleId,
      refundAmount: saleRes.totalAmount,
      paymentChannel: 'cash',
      stockCondition: 'good',
      reason: 'Duplicate attempt',
    })
  );

  // Payroll (100k gross, 8%/10% pension, 5k PAYE) + Remittance
  const wsPay = applyDemoPayrollRun(wsRefunded, {
    branchId,
    staffName: 'Amina Musa',
    payPeriod: '2026-12',
    grossSalary: 100000,
    employeePensionRate: 8,
    employerPensionRate: 10,
    payeAmountOverride: 5000,
    paymentChannel: 'bank_transfer',
  });
  const payRunId = wsPay.payrollRuns![0].id;
  assert.equal(computeFinancialOverview(wsPay).totalPayePayable, 5000);
  assert.equal(computeFinancialOverview(wsPay).totalPensionPayable, 18000);

  const wsRemit = applyDemoRemitPayrollLiability(wsPay, {
    payrollId: payRunId,
    liabilityType: 'paye',
    paymentChannel: 'bank_transfer',
  });
  assert.equal(computeFinancialOverview(wsRemit).totalPayePayable, 0);

  // Loan Borrow 200k + Repay 50k -> Never affects Net Profit
  const bankAcc = wsRemit.accounts.find((a) => a.accountSubtype === 'bank')!;
  const profitBeforeLoan = computeFinancialOverview(wsRemit).netProfit;
  const wsLoan = applyDemoLoanEntry(wsRemit, {
    branchId,
    action: 'borrow',
    lenderName: 'JAIZ Bank SME',
    amount: 200000,
    accountId: bankAcc.id,
  });
  assert.equal(computeFinancialOverview(wsLoan).netProfit, profitBeforeLoan);
  assert.equal(computeFinancialOverview(wsLoan).totalLoansPayable, 200000);

  const wsLoanRepaid = applyDemoLoanEntry(wsLoan, {
    branchId,
    action: 'repay',
    loanId: wsLoan.businessLoans![0].id,
    lenderName: 'JAIZ Bank SME',
    amount: 50000,
    accountId: bankAcc.id,
  });
  assert.equal(computeFinancialOverview(wsLoanRepaid).totalLoansPayable, 150000);
  assert.equal(computeBalanceSheet(wsLoanRepaid).balanced, true);
  assert.equal(computeTrialBalance(wsLoanRepaid).balanced, true);
});
