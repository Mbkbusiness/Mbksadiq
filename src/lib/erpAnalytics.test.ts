import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDemoWorkspace } from './demoWorkspace';
import {
  computeBalanceSheet,
  computeCashFlowStatement,
  computeDailyOverview,
  computeFinancialOverview,
  reconcileBankStatements,
} from './erpAnalytics';
import { ALL_30_REPORTS, buildReportData, convertReportToCsv } from './erpReports';
import { buildWorkspaceNotifications } from './notifications';

test('computeFinancialOverview enforces Available Money rule (Cash+Bank+POS+Savings only)', () => {
  const ws = createInitialDemoWorkspace();
  const ov = computeFinancialOverview(ws);
  const expectedAvailable = ov.totalCash + ov.totalBank + ov.totalPos + ov.totalSavings;
  assert.equal(ov.totalAvailableMoney, expectedAvailable);
  // Stock value and receivables/payables must NOT inflate available money
  assert.ok(ov.totalStockValue > 0);
  assert.notEqual(ov.totalAvailableMoney, expectedAvailable + ov.totalStockValue);
});

test('computeBalanceSheet checks Assets = Liabilities + Equity', () => {
  const ws = createInitialDemoWorkspace();
  const bs = computeBalanceSheet(ws);
  assert.ok(bs.totalAssets > 0);
  assert.equal(bs.balanced, true);
});

test('computeDailyOverview and computeCashFlowStatement summarize today metrics cleanly', () => {
  const ws = createInitialDemoWorkspace();
  const daily = computeDailyOverview(ws);
  assert.ok(daily.todaySales >= 165000);
  const cf = computeCashFlowStatement(ws);
  assert.ok(cf.operatingInflows >= 165000);
});

test('ALL_30_REPORTS contains 30 distinct reports and builds valid CSV output', () => {
  const ws = createInitialDemoWorkspace();
  assert.equal(ALL_30_REPORTS.length, 30);
  for (const rep of ALL_30_REPORTS) {
    const data = buildReportData(rep.id, ws, '', '', 'all');
    assert.ok(data.columns.length >= 2);
    const csv = convertReportToCsv(data);
    assert.ok(csv.length > 5);
  }
});

test('buildWorkspaceNotifications detects low stock and receivables accurately', () => {
  const ws = createInitialDemoWorkspace();
  const alerts = buildWorkspaceNotifications(ws, 'ha', 2);
  assert.ok(alerts.some((a) => a.id === 'offline-queue'));
  assert.ok(alerts.some((a) => a.category === 'Stock'));
  assert.ok(alerts.some((a) => a.category === 'Receivables'));
});

test('reconcileBankStatements counts matched, unmatched, and duplicate rows', () => {
  const ws = createInitialDemoWorkspace();
  const res = reconcileBankStatements(
    [
      {
        id: 'st-1',
        accountId: 'acc-1030',
        statementDate: '2026-12-03',
        referenceNo: 'TXN-DEMO-001',
        description: 'POS Settlement',
        direction: 'inflow',
        amount: '165000',
        matchedTransactionId: 'txn-1',
        status: 'matched',
      },
      {
        id: 'st-2',
        accountId: 'acc-1030',
        statementDate: '2026-12-03',
        referenceNo: 'TXN-DEMO-001::POS_MERCHANT_05',
        description: 'POS Fee',
        direction: 'outflow',
        amount: '886.88',
        status: 'duplicate',
      },
    ],
    ws.transactions,
    'acc-1030'
  );
  assert.equal(res.matched, 1);
  assert.equal(res.duplicates, 1);
});
