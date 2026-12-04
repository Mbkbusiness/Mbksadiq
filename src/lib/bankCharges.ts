import { roundMoney } from './accounting.ts';

export interface BankChargeRuleInput {
  id: string;
  branchId?: string | null;
  ruleCode: string;
  ruleNameEn: string;
  ruleNameHa: string;
  chargeCategory: string;
  appliesToChannel: string;
  appliesDirection: string;
  calculationType: string;
  flatAmount: number | string;
  percentageRate: number | string;
  applyVat: boolean;
  vatRate: number | string;
  minAmount: number | string;
  maxAmount?: number | string | null;
  minCharge: number | string;
  maxCharge?: number | string | null;
  expenseAccountId?: string | null;
  effectiveFrom: string;
  effectiveTo?: string | null;
  isActive: boolean;
}

export interface ComputedBankCharge {
  ruleId: string;
  ruleCode: string;
  ruleNameEn: string;
  ruleNameHa: string;
  chargeCategory: string;
  chargeReference: string;
  baseAmount: number;
  chargeAmount: number;
  vatAmount: number;
  totalCharge: number;
  expenseAccountId?: string | null;
}

export function evaluateBankChargeRules(params: {
  rules: BankChargeRuleInput[];
  branchId: string;
  referenceNo: string;
  paymentChannel: string;
  direction: 'inflow' | 'outflow';
  amount: number;
  transactionDate: string; // YYYY-MM-DD
  autoDeductEnabled: boolean;
  defaultVatRate?: number;
  existingChargeReferences?: Set<string>;
}): ComputedBankCharge[] {
  if (!params.autoDeductEnabled) return [];
  if (!['bank_transfer', 'pos', 'atm_card', 'bank_deposit', 'sms_alert'].includes(params.paymentChannel)) {
    return [];
  }

  const txnDate = params.transactionDate.slice(0, 10);
  const amount = roundMoney(params.amount);
  if (amount <= 0) return [];

  const results: ComputedBankCharge[] = [];
  const seenRefs = new Set<string>(params.existingChargeReferences ?? []);

  for (const rule of params.rules) {
    if (!rule.isActive) continue;
    if (rule.branchId && rule.branchId !== params.branchId) continue;
    if (rule.appliesToChannel !== params.paymentChannel && rule.appliesToChannel !== 'all_bank') continue;
    if (rule.appliesDirection !== 'both' && rule.appliesDirection !== params.direction) continue;
    if (rule.effectiveFrom > txnDate) continue;
    if (rule.effectiveTo && rule.effectiveTo < txnDate) continue;

    const minAmt = Number(rule.minAmount ?? 0);
    const maxAmt = rule.maxAmount !== null && rule.maxAmount !== undefined ? Number(rule.maxAmount) : null;
    if (amount < minAmt) continue;
    if (maxAmt !== null && amount > maxAmt) continue;

    const flat = Number(rule.flatAmount ?? 0);
    const pct = Number(rule.percentageRate ?? 0);
    let baseCharge = 0;

    if (rule.calculationType === 'flat') {
      baseCharge = roundMoney(flat);
    } else if (rule.calculationType === 'percentage') {
      baseCharge = roundMoney(amount * (pct / 100));
    } else {
      baseCharge = roundMoney(flat + amount * (pct / 100));
    }

    const minChg = Number(rule.minCharge ?? 0);
    const maxChg = rule.maxCharge !== null && rule.maxCharge !== undefined ? Number(rule.maxCharge) : null;
    if (baseCharge < minChg) baseCharge = roundMoney(minChg);
    if (maxChg !== null && baseCharge > maxChg) baseCharge = roundMoney(maxChg);

    const vatRate = Number(rule.vatRate ?? params.defaultVatRate ?? 7.5);
    const vatAmount = rule.applyVat ? roundMoney(baseCharge * (vatRate / 100)) : 0;
    const totalCharge = roundMoney(baseCharge + vatAmount);

    if (totalCharge <= 0) continue;

    const chargeReference = `${params.referenceNo}::${rule.ruleCode}`;
    if (seenRefs.has(chargeReference)) continue;
    seenRefs.add(chargeReference);

    results.push({
      ruleId: rule.id,
      ruleCode: rule.ruleCode,
      ruleNameEn: rule.ruleNameEn,
      ruleNameHa: rule.ruleNameHa,
      chargeCategory: rule.chargeCategory,
      chargeReference,
      baseAmount: amount,
      chargeAmount: baseCharge,
      vatAmount,
      totalCharge,
      expenseAccountId: rule.expenseAccountId,
    });
  }

  return results;
}
