import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateBankChargeRules, type BankChargeRuleInput } from './bankCharges';

const sampleRules: BankChargeRuleInput[] = [
  {
    id: 'r-old',
    branchId: null,
    ruleCode: 'POS_MERCHANT_05',
    ruleNameEn: 'Old POS Fee 0.75%',
    ruleNameHa: 'Tsohon Kuɗin POS',
    chargeCategory: 'pos',
    appliesToChannel: 'pos',
    appliesDirection: 'inflow',
    calculationType: 'percentage',
    flatAmount: 0,
    percentageRate: 0.75,
    applyVat: true,
    vatRate: 7.5,
    minAmount: 1,
    maxAmount: null,
    minCharge: 0,
    maxCharge: null,
    effectiveFrom: '2026-01-01',
    effectiveTo: '2026-06-30',
    isActive: true,
  },
  {
    id: 'r-new',
    branchId: null,
    ruleCode: 'POS_MERCHANT_05',
    ruleNameEn: 'POS Transaction Charge (0.5%)',
    ruleNameHa: 'Kuɗin POS (0.5%)',
    chargeCategory: 'pos',
    appliesToChannel: 'pos',
    appliesDirection: 'inflow',
    calculationType: 'percentage',
    flatAmount: 0,
    percentageRate: 0.5,
    applyVat: true,
    vatRate: 7.5,
    minAmount: 1,
    maxAmount: null,
    minCharge: 0,
    maxCharge: null,
    effectiveFrom: '2026-07-01',
    effectiveTo: null,
    isActive: true,
  },
  {
    id: 'r-emtl',
    branchId: null,
    ruleCode: 'STAMP_DUTY_10K',
    ruleNameEn: 'Stamp Duty / EMTL (₦10,000+)',
    ruleNameHa: 'Harajin Stamp Duty',
    chargeCategory: 'stamp_duty',
    appliesToChannel: 'all_bank',
    appliesDirection: 'inflow',
    calculationType: 'flat',
    flatAmount: 50,
    percentageRate: 0,
    applyVat: false,
    vatRate: 0,
    minAmount: 10000,
    maxAmount: null,
    minCharge: 0,
    maxCharge: null,
    effectiveFrom: '2026-01-01',
    effectiveTo: null,
    isActive: true,
  },
];

test('evaluateBankChargeRules respects effectiveFrom/effectiveTo dates without breaking historical transactions', () => {
  const historical = evaluateBankChargeRules({
    rules: sampleRules,
    branchId: 'b1',
    referenceNo: 'TXN-HIST-1',
    paymentChannel: 'pos',
    direction: 'inflow',
    amount: 20000,
    transactionDate: '2026-03-15',
    autoDeductEnabled: true,
  });

  // 0.75% of 20,000 = 150 + 7.5% VAT (11.25) = 161.25; plus 50 stamp duty
  assert.equal(historical.length, 2);
  assert.equal(historical[0].chargeAmount, 150);
  assert.equal(historical[0].vatAmount, 11.25);
  assert.equal(historical[1].chargeAmount, 50);

  const current = evaluateBankChargeRules({
    rules: sampleRules,
    branchId: 'b1',
    referenceNo: 'TXN-CURR-1',
    paymentChannel: 'pos',
    direction: 'inflow',
    amount: 20000,
    transactionDate: '2026-12-03',
    autoDeductEnabled: true,
  });

  // 0.5% of 20,000 = 100 + 7.5% VAT (7.50) = 107.50; plus 50 stamp duty
  assert.equal(current[0].chargeAmount, 100);
  assert.equal(current[0].vatAmount, 7.5);
});

test('evaluateBankChargeRules prevents duplicate charges using existingChargeReferences', () => {
  const existing = new Set(['TXN-DUP-1::POS_MERCHANT_05']);
  const charges = evaluateBankChargeRules({
    rules: sampleRules,
    branchId: 'b1',
    referenceNo: 'TXN-DUP-1',
    paymentChannel: 'pos',
    direction: 'inflow',
    amount: 5000,
    transactionDate: '2026-12-03',
    autoDeductEnabled: true,
    existingChargeReferences: existing,
  });
  assert.equal(charges.length, 0);
});

test('evaluateBankChargeRules does not charge cash transactions', () => {
  const charges = evaluateBankChargeRules({
    rules: sampleRules,
    branchId: 'b1',
    referenceNo: 'TXN-CASH-1',
    paymentChannel: 'cash',
    direction: 'inflow',
    amount: 50000,
    transactionDate: '2026-12-03',
    autoDeductEnabled: true,
  });
  assert.equal(charges.length, 0);
});
