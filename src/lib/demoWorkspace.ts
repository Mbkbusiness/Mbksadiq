import {
  buildPayrollJournalLines,
  buildPurchaseJournalLines,
  buildSaleJournalLines,
  calculatePayrollBreakdown,
  calculateStraightLineDepreciation,
  computeAccountBalanceDelta,
  computeClosingVariance,
  roundMoney,
  validateJournalLines,
} from './accounting';
import { evaluateBankChargeRules } from './bankCharges';
import type { LedgerAccount, ProductRecord, WorkspacePayload } from '../types/erp';

const DEMO_BRANCH_HQ = '11111111-1111-4111-8111-111111111101';
const DEMO_BRANCH_ABJ = '11111111-1111-4111-8111-111111111102';
const ROLE_OWNER_ID = '22222222-2222-4222-8222-222222222201';
const ROLE_CASHIER_ID = '22222222-2222-4222-8222-222222222202';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export const EXTENDED_SYSTEM_ACCOUNTS: LedgerAccount[] = [
  { id: 'acc-1050', branchId: null, code: '1050', nameEn: 'Investment Account', nameHa: 'Asusun Zuba Jari', accountType: 'asset', accountSubtype: 'investment', normalBalance: 'debit', currentBalance: '0.00', isSystem: true, isActive: true },
  { id: 'acc-1060', branchId: null, code: '1060', nameEn: 'FX Currency Reserve', nameHa: 'Asusun Kuɗin Waje (FX)', accountType: 'asset', accountSubtype: 'fx_reserve', normalBalance: 'debit', currentBalance: '0.00', isSystem: true, isActive: true },
  { id: 'acc-1500', branchId: null, code: '1500', nameEn: 'Equipment & Fixed Assets', nameHa: 'Kayan Aiki (Fixed Assets)', accountType: 'asset', accountSubtype: 'fixed_assets', normalBalance: 'debit', currentBalance: '0.00', isSystem: true, isActive: true },
  { id: 'acc-1590', branchId: null, code: '1590', nameEn: 'Accumulated Depreciation', nameHa: 'Tarar Raguwar Daraja', accountType: 'asset', accountSubtype: 'accumulated_depreciation', normalBalance: 'credit', currentBalance: '0.00', isSystem: true, isActive: true },
  { id: 'acc-2110', branchId: null, code: '2110', nameEn: 'PAYE Tax Payable', nameHa: 'Harajin Albashi (PAYE)', accountType: 'liability', accountSubtype: 'paye_payable', normalBalance: 'credit', currentBalance: '0.00', isSystem: true, isActive: true },
  { id: 'acc-2120', branchId: null, code: '2120', nameEn: 'Pension Payable', nameHa: 'Fanshon Ma’aikata (Pension)', accountType: 'liability', accountSubtype: 'pension_payable', normalBalance: 'credit', currentBalance: '0.00', isSystem: true, isActive: true },
  { id: 'acc-2200', branchId: null, code: '2200', nameEn: 'Business Loans Payable', nameHa: 'Bashin Kasuwanci (Loans)', accountType: 'liability', accountSubtype: 'loans_payable', normalBalance: 'credit', currentBalance: '0.00', isSystem: true, isActive: true },
  { id: 'acc-4015', branchId: null, code: '4015', nameEn: 'Sales Returns & Allowances', nameHa: 'Mayar da Kaya (Refunds)', accountType: 'revenue', accountSubtype: 'sales_returns', normalBalance: 'debit', currentBalance: '0.00', isSystem: true, isActive: true },
  { id: 'acc-4030', branchId: null, code: '4030', nameEn: 'Investment Income', nameHa: 'Ribar Zuba Jari', accountType: 'revenue', accountSubtype: 'investment_income', normalBalance: 'credit', currentBalance: '0.00', isSystem: true, isActive: true },
  { id: 'acc-5210', branchId: null, code: '5210', nameEn: 'FX Conversion Charges', nameHa: 'Kuɗin Canjin Kuɗi (FX Fee)', accountType: 'expense', accountSubtype: 'fx_charges', normalBalance: 'debit', currentBalance: '0.00', isSystem: true, isActive: true },
  { id: 'acc-5300', branchId: null, code: '5300', nameEn: 'Depreciation Expense', nameHa: 'Kashe-Kashen Raguwar Daraja', accountType: 'expense', accountSubtype: 'depreciation_expense', normalBalance: 'debit', currentBalance: '0.00', isSystem: true, isActive: true },
  { id: 'acc-5400', branchId: null, code: '5400', nameEn: 'Payroll & Pension Expense', nameHa: 'Albashi da Fansho', accountType: 'expense', accountSubtype: 'payroll_expense', normalBalance: 'debit', currentBalance: '0.00', isSystem: true, isActive: true },
  { id: 'acc-5500', branchId: null, code: '5500', nameEn: 'Investment Loss', nameHa: 'Asarar Zuba Jari', accountType: 'expense', accountSubtype: 'investment_loss', normalBalance: 'debit', currentBalance: '0.00', isSystem: true, isActive: true },
];

export function ensureExtendedAccounts(accounts: LedgerAccount[]): LedgerAccount[] {
  const existingSubtypes = new Set(accounts.map((a) => a.accountSubtype));
  const existingCodes = new Set(accounts.map((a) => a.code));
  const merged = [...accounts];
  for (const sysAcc of EXTENDED_SYSTEM_ACCOUNTS) {
    if (!existingSubtypes.has(sysAcc.accountSubtype) && !existingCodes.has(sysAcc.code)) {
      merged.push({ ...sysAcc });
    }
  }
  return merged.sort((a, b) => a.code.localeCompare(b.code));
}

export function normalizeWorkspaceExtended(ws: WorkspacePayload): WorkspacePayload {
  return {
    ...ws,
    accounts: ensureExtendedAccounts(ws.accounts),
    businessInvestments: ws.businessInvestments || [],
    businessInvestmentTxns: ws.businessInvestmentTxns || [],
    fxConversions: ws.fxConversions || [],
    fixedAssets: ws.fixedAssets || [],
    payrollRuns: ws.payrollRuns || [],
    businessLoans: ws.businessLoans || [],
  };
}

export function createInitialDemoWorkspace(): WorkspacePayload {
  const today = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();
  const soonDate = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

  return {
    me: {
      profile: {
        id: 'demo-owner-1',
        userUid: 'demo-owner-1',
        fullName: 'Alhaji Sadiq MBK (Demo)',
        email: 'owner@mbksadiq.ng',
        phone: '+234 803 000 0001',
        roleId: ROLE_OWNER_ID,
        branchId: DEMO_BRANCH_HQ,
        preferredLanguage: 'ha',
        employmentStatus: 'active',
        isActive: true,
      },
      role: {
        id: ROLE_OWNER_ID,
        code: 'owner',
        nameEn: 'Owner',
        nameHa: 'Mai Kasuwanci',
      },
      permissionCodes: [
        'pos.sell',
        'inventory.manage',
        'accounting.post',
        'expenses.record',
        'treasury.manage',
        'closing.submit',
        'settings.manage',
        'branches.manage',
        'audit.view',
      ],
    },
    branches: [
      {
        id: DEMO_BRANCH_HQ,
        code: 'KAN-HQ',
        name: 'Kano Main Head Office',
        city: 'Kano',
        state: 'Kano',
        phone: '+234 803 111 2200',
        isHeadOffice: true,
        isActive: true,
      },
      {
        id: DEMO_BRANCH_ABJ,
        code: 'ABJ-02',
        name: 'Abuja Wuse II Branch',
        city: 'Abuja',
        state: 'FCT',
        phone: '+234 809 222 3300',
        isHeadOffice: false,
        isActive: true,
      },
    ],
    roles: [
      { id: ROLE_OWNER_ID, code: 'owner', nameEn: 'Owner', nameHa: 'Mai Kasuwanci' },
      { id: ROLE_CASHIER_ID, code: 'cashier', nameEn: 'Cashier', nameHa: 'Mai Karɓar Kuɗi' },
    ],
    permissions: [
      { id: 'perm-1', code: 'pos.sell', nameEn: 'POS & Sales', nameHa: 'Ciniki da POS' },
      { id: 'perm-2', code: 'inventory.manage', nameEn: 'Inventory & Restock', nameHa: 'Kaya da Sito' },
      { id: 'perm-3', code: 'accounting.post', nameEn: 'Accounting & Ledger', nameHa: 'Littafin Kuɗi' },
      { id: 'perm-4', code: 'expenses.record', nameEn: 'Expenses', nameHa: 'Kashe-Kashe' },
      { id: 'perm-5', code: 'treasury.manage', nameEn: 'Treasury & Banks', nameHa: 'Asusu da Ajiya' },
      { id: 'perm-6', code: 'closing.submit', nameEn: 'Daily Closing', nameHa: 'Rufe Rana' },
      { id: 'perm-7', code: 'settings.manage', nameEn: 'Settings & Rules', nameHa: 'Saituna' },
      { id: 'perm-8', code: 'branches.manage', nameEn: 'Branch Management', nameHa: 'Rassa' },
      { id: 'perm-9', code: 'audit.view', nameEn: 'Audit Logs', nameHa: 'Tarihin Bincike' },
    ],
    rolePermissions: [
      { id: 'rp-1', roleId: ROLE_OWNER_ID, permissionId: 'perm-1' },
      { id: 'rp-2', roleId: ROLE_OWNER_ID, permissionId: 'perm-2' },
      { id: 'rp-3', roleId: ROLE_OWNER_ID, permissionId: 'perm-3' },
      { id: 'rp-4', roleId: ROLE_OWNER_ID, permissionId: 'perm-4' },
      { id: 'rp-5', roleId: ROLE_OWNER_ID, permissionId: 'perm-5' },
      { id: 'rp-6', roleId: ROLE_OWNER_ID, permissionId: 'perm-6' },
      { id: 'rp-7', roleId: ROLE_OWNER_ID, permissionId: 'perm-7' },
      { id: 'rp-8', roleId: ROLE_OWNER_ID, permissionId: 'perm-8' },
      { id: 'rp-9', roleId: ROLE_OWNER_ID, permissionId: 'perm-9' },
      { id: 'rp-10', roleId: ROLE_CASHIER_ID, permissionId: 'perm-1' },
    ],
    staff: [
      {
        id: 'demo-owner-1',
        userUid: 'demo-owner-1',
        fullName: 'Alhaji Sadiq MBK (Demo)',
        email: 'owner@mbksadiq.ng',
        roleId: ROLE_OWNER_ID,
        branchId: DEMO_BRANCH_HQ,
        preferredLanguage: 'ha',
        employmentStatus: 'active',
        isActive: true,
      },
      {
        id: 'demo-staff-2',
        userUid: 'demo-staff-2',
        fullName: 'Amina Musa',
        email: 'amina@mbksadiq.ng',
        roleId: ROLE_CASHIER_ID,
        branchId: DEMO_BRANCH_ABJ,
        preferredLanguage: 'ha',
        employmentStatus: 'active',
        isActive: true,
      },
    ],
    settings: {
      id: 'setting-1',
      businessName: 'MBKSADIQ BUSINESS PRO',
      ownerName: 'MBKSADIQ',
      currencyCode: 'NGN',
      currencySymbol: '₦',
      defaultLanguage: 'ha',
      taxEnabled: true,
      vatRate: '7.5',
      receiptHeader: 'MBKSADIQ BUSINESS PRO',
      receiptFooter: 'Mun gode da cinikinku · Thank you for your patronage',
      receiptPaperSize: '80mm',
      allowNegativeStock: false,
      autoDeductBankCharges: true,
    },
    accounts: ([
      { id: 'acc-1010', branchId: null, code: '1010', nameEn: 'Cash in Hand', nameHa: 'Kuɗi a Hannu', accountType: 'asset', accountSubtype: 'cash', normalBalance: 'debit', currentBalance: '485000.00', isSystem: true, isActive: true },
      { id: 'acc-1020', branchId: null, code: '1020', nameEn: 'Main Business Bank', nameHa: 'Asusun Banki', accountType: 'asset', accountSubtype: 'bank', bankName: 'Zenith Bank', accountNumber: '1012345678', normalBalance: 'debit', currentBalance: '2450000.00', isSystem: true, isActive: true },
      { id: 'acc-1030', branchId: null, code: '1030', nameEn: 'POS Settlement Account', nameHa: 'Asusun POS', accountType: 'asset', accountSubtype: 'pos', posProvider: 'Moniepoint', normalBalance: 'debit', currentBalance: '620000.00', isSystem: true, isActive: true },
      { id: 'acc-1040', branchId: null, code: '1040', nameEn: 'Business Savings Reserve', nameHa: 'Asusun Ajiya', accountType: 'asset', accountSubtype: 'savings', normalBalance: 'debit', currentBalance: '1200000.00', isSystem: true, isActive: true },
      { id: 'acc-1100', branchId: null, code: '1100', nameEn: 'Accounts Receivable', nameHa: 'Bashin Abokan Ciniki', accountType: 'asset', accountSubtype: 'receivables', normalBalance: 'debit', currentBalance: '145000.00', isSystem: true, isActive: true },
      { id: 'acc-1200', branchId: null, code: '1200', nameEn: 'Merchandise Inventory', nameHa: 'Darajar Kaya a Sito', accountType: 'asset', accountSubtype: 'inventory', normalBalance: 'debit', currentBalance: '3420000.00', isSystem: true, isActive: true },
      { id: 'acc-2010', branchId: null, code: '2010', nameEn: 'Accounts Payable', nameHa: 'Bashin Masu Kaya', accountType: 'liability', accountSubtype: 'payables', normalBalance: 'credit', currentBalance: '310000.00', isSystem: true, isActive: true },
      { id: 'acc-2100', branchId: null, code: '2100', nameEn: 'VAT Output Payable', nameHa: 'Harajin VAT', accountType: 'liability', accountSubtype: 'tax_payable', normalBalance: 'credit', currentBalance: '96250.00', isSystem: true, isActive: true },
      { id: 'acc-3010', branchId: null, code: '3010', nameEn: 'Owner Capital (MBKSADIQ)', nameHa: 'Jarin Mai Kasuwanci', accountType: 'equity', accountSubtype: 'owner_capital', normalBalance: 'credit', currentBalance: '7331000.00', isSystem: true, isActive: true },
      { id: 'acc-4010', branchId: null, code: '4010', nameEn: 'Sales Revenue', nameHa: 'Kuɗin Shiga na Ciniki', accountType: 'revenue', accountSubtype: 'sales_revenue', normalBalance: 'credit', currentBalance: '1980000.00', isSystem: true, isActive: true },
      { id: 'acc-4020', branchId: null, code: '4020', nameEn: 'Other Income', nameHa: 'Sauran Kuɗin Shiga', accountType: 'revenue', accountSubtype: 'other_income', normalBalance: 'credit', currentBalance: '25000.00', isSystem: true, isActive: true },
      { id: 'acc-5010', branchId: null, code: '5010', nameEn: 'Cost of Goods Sold', nameHa: 'Farashin Kayan da Aka Sayar', accountType: 'expense', accountSubtype: 'cogs', normalBalance: 'debit', currentBalance: '1290000.00', isSystem: true, isActive: true },
      { id: 'acc-5100', branchId: null, code: '5100', nameEn: 'Operating Expenses', nameHa: 'Kuɗin Gudanar da Aiki', accountType: 'expense', accountSubtype: 'operating_expenses', normalBalance: 'debit', currentBalance: '118000.00', isSystem: true, isActive: true },
      { id: 'acc-5200', branchId: null, code: '5200', nameEn: 'Bank & POS Charges', nameHa: 'Kuɗaɗen Banki da POS', accountType: 'expense', accountSubtype: 'bank_charges', normalBalance: 'debit', currentBalance: '14250.00', isSystem: true, isActive: true },
      ...EXTENDED_SYSTEM_ACCOUNTS.map((a) => ({ ...a })),
    ] as LedgerAccount[]).sort((a, b) => a.code.localeCompare(b.code)),
    bankChargeRules: [
      {
        id: 'rule-pos',
        branchId: null,
        ruleCode: 'POS_MERCHANT_05',
        ruleNameEn: 'POS Merchant Fee (0.5%)',
        ruleNameHa: 'Kuɗin POS (0.5%)',
        chargeCategory: 'pos',
        appliesToChannel: 'pos',
        appliesDirection: 'inflow',
        calculationType: 'percentage',
        flatAmount: '0',
        percentageRate: '0.50',
        applyVat: true,
        vatRate: '7.50',
        minAmount: '1',
        maxAmount: null,
        minCharge: '0',
        maxCharge: '1000',
        effectiveFrom: '2026-01-01',
        effectiveTo: null,
        isActive: true,
      },
      {
        id: 'rule-emtl',
        branchId: null,
        ruleCode: 'STAMP_DUTY_10K',
        ruleNameEn: 'Electronic Money Transfer Levy (₦10,000+)',
        ruleNameHa: 'Harajin Stamp Duty (₦10,000+)',
        chargeCategory: 'stamp_duty',
        appliesToChannel: 'all_bank',
        appliesDirection: 'inflow',
        calculationType: 'flat',
        flatAmount: '50',
        percentageRate: '0',
        applyVat: false,
        vatRate: '0',
        minAmount: '10000',
        maxAmount: null,
        minCharge: '0',
        maxCharge: null,
        effectiveFrom: '2026-01-01',
        effectiveTo: null,
        isActive: true,
      },
      {
        id: 'rule-sms',
        branchId: null,
        ruleCode: 'SMS_ALERT_FEE',
        ruleNameEn: 'Bank SMS Alert Fee',
        ruleNameHa: 'Kuɗin Saƙon SMS na Banki',
        chargeCategory: 'sms_alert',
        appliesToChannel: 'bank_transfer',
        appliesDirection: 'both',
        calculationType: 'flat',
        flatAmount: '4',
        percentageRate: '0',
        applyVat: true,
        vatRate: '7.50',
        minAmount: '1',
        maxAmount: null,
        minCharge: '0',
        maxCharge: null,
        effectiveFrom: '2026-01-01',
        effectiveTo: null,
        isActive: true,
      },
    ],
    bankCharges: [
      {
        id: 'chg-1',
        branchId: DEMO_BRANCH_HQ,
        transactionId: 'txn-1',
        ruleId: 'rule-pos',
        accountId: 'acc-1030',
        journalEntryId: 'je-1',
        chargeReference: 'TXN-DEMO-001::POS_MERCHANT_05',
        chargeCategory: 'pos',
        baseAmount: '165000.00',
        chargeAmount: '825.00',
        vatAmount: '61.88',
        totalCharge: '886.88',
        chargedAt: nowIso,
        notes: 'Auto-calculated POS Fee',
      },
    ],
    transactions: [
      {
        id: 'txn-1',
        branchId: DEMO_BRANCH_HQ,
        accountId: 'acc-1030',
        referenceNo: 'TXN-DEMO-001',
        transactionDate: nowIso,
        direction: 'inflow',
        paymentChannel: 'pos',
        amount: '165000.00',
        description: 'POS Wholesale Sale INV-DEMO-001',
        sourceModule: 'sales',
        status: 'posted',
      },
    ],
    journalEntries: [
      {
        id: 'je-1',
        branchId: DEMO_BRANCH_HQ,
        entryNumber: 'JE-DEMO-001',
        entryDate: today,
        description: 'POS Sales Invoice INV-DEMO-001',
        referenceType: 'sales',
        status: 'posted',
        createdAt: nowIso,
      },
    ],
    journalLines: [
      { id: 'jl-1', journalEntryId: 'je-1', accountId: 'acc-1030', lineNo: 1, description: 'POS Receipt', debit: '165000.00', credit: '0.00' },
      { id: 'jl-2', journalEntryId: 'je-1', accountId: 'acc-4010', lineNo: 2, description: 'Sales Revenue', debit: '0.00', credit: '153488.37' },
      { id: 'jl-3', journalEntryId: 'je-1', accountId: 'acc-2100', lineNo: 3, description: 'Output VAT', debit: '0.00', credit: '11511.63' },
    ],
    categories: [
      { id: 'cat-1', nameEn: 'Grains & Staples', nameHa: 'Hatsi da Abinci' },
      { id: 'cat-2', nameEn: 'Cooking Oils & Beverages', nameHa: 'Mai da Abin Sha' },
    ],
    products: [
      { id: 'prod-1', categoryId: 'cat-1', sku: 'MBK-RICE-50', barcode: '6150001001', nameEn: 'Premium Parboiled Rice (50kg)', nameHa: 'Shinkafar Gida Mai Kyau (50kg)', unit: 'bag', costPrice: '68000', sellingPrice: '76000', wholesalePrice: '74000', taxRate: '0', reorderLevel: '10', trackInventory: true, isActive: true },
      { id: 'prod-2', categoryId: 'cat-2', sku: 'MBK-OIL-25', barcode: '6150001002', nameEn: 'Pure Vegetable Oil (25L)', nameHa: 'Man Gyada Mai Tsabta (25L)', unit: 'keg', costPrice: '48000', sellingPrice: '54500', wholesalePrice: '53000', taxRate: '0', reorderLevel: '8', expiryDate: soonDate, trackInventory: true, isActive: true },
      { id: 'prod-3', categoryId: 'cat-1', sku: 'MBK-SUGAR-50', barcode: '6150001003', nameEn: 'Refined Cane Sugar (50kg)', nameHa: 'Suga Fari (50kg)', unit: 'bag', costPrice: '71000', sellingPrice: '79000', wholesalePrice: '77500', taxRate: '0', reorderLevel: '6', trackInventory: true, isActive: true },
      { id: 'prod-4', categoryId: 'cat-1', sku: 'MBK-FLOUR-50', barcode: '6150001004', nameEn: 'Golden Wheat Flour (50kg)', nameHa: 'Fulawa Mai Kyau (50kg)', unit: 'bag', costPrice: '52000', sellingPrice: '58500', wholesalePrice: '57000', taxRate: '0', reorderLevel: '5', trackInventory: true, isActive: true },
    ],
    inventory: [
      { id: 'inv-1', branchId: DEMO_BRANCH_HQ, productId: 'prod-1', quantityOnHand: '42', damagedQuantity: '0', averageCost: '68000' },
      { id: 'inv-2', branchId: DEMO_BRANCH_HQ, productId: 'prod-2', quantityOnHand: '28', damagedQuantity: '0', averageCost: '48000' },
      { id: 'inv-3', branchId: DEMO_BRANCH_HQ, productId: 'prod-3', quantityOnHand: '19', damagedQuantity: '0', averageCost: '71000' },
      { id: 'inv-4', branchId: DEMO_BRANCH_HQ, productId: 'prod-4', quantityOnHand: '4', damagedQuantity: '0', averageCost: '52000' },
      { id: 'inv-5', branchId: DEMO_BRANCH_ABJ, productId: 'prod-1', quantityOnHand: '18', damagedQuantity: '0', averageCost: '68000' },
      { id: 'inv-6', branchId: DEMO_BRANCH_ABJ, productId: 'prod-2', quantityOnHand: '14', damagedQuantity: '0', averageCost: '48000' },
    ],
    stockMovements: [
      {
        id: 'sm-1',
        branchId: DEMO_BRANCH_HQ,
        productId: 'prod-1',
        movementType: 'opening_stock',
        quantityChange: '42',
        previousQty: '0',
        newQty: '42',
        referenceNo: 'INIT-HQ-01',
        notes: 'Opening warehouse balance',
        createdAt: nowIso,
      },
    ],
    customers: [
      { id: 'cust-1', customerCode: 'CUS-001', fullName: 'Malam Ibrahim Danjuma Stores', phone: '+234 802 333 4411', address: 'Sabon Gari Market, Kano', creditLimit: '500000', currentDebt: '145000' },
      { id: 'cust-2', customerCode: 'CUS-002', fullName: 'Hajiya Zainab Supermart', phone: '+234 806 555 8899', address: 'Wuse II, Abuja', creditLimit: '750000', currentDebt: '0' },
    ],
    suppliers: [
      { id: 'sup-1', supplierCode: 'SUP-001', name: 'Arewa Agro Foods Ltd', phone: '+234 803 777 9900', address: 'Sharada Industrial Estate, Kano', currentBalance: '310000' },
      { id: 'sup-2', supplierCode: 'SUP-002', name: 'Northern Mills Distribution', phone: '+234 805 444 1200', address: 'Bompai, Kano', currentBalance: '0' },
    ],
    sales: [
      {
        id: 'sale-1',
        branchId: DEMO_BRANCH_HQ,
        customerId: 'cust-2',
        invoiceNo: 'INV-DEMO-001',
        saleDate: nowIso,
        saleType: 'retail',
        paymentChannel: 'pos',
        subtotal: '153488.37',
        discountAmount: '0.00',
        taxAmount: '11511.63',
        totalAmount: '165000.00',
        amountPaid: '165000.00',
        paymentStatus: 'paid',
        items: [
          { productId: 'prod-1', name: 'Shinkafar Gida Mai Kyau (50kg)', quantity: 1, unitPrice: 76000 },
          { productId: 'prod-2', name: 'Man Gyada Mai Tsabta (25L)', quantity: 1, unitPrice: 54500 },
        ],
      },
    ],
    purchases: [
      {
        id: 'pur-1',
        branchId: DEMO_BRANCH_HQ,
        supplierId: 'sup-1',
        purchaseNo: 'PUR-DEMO-001',
        purchaseDate: today,
        paymentChannel: 'credit',
        transportCost: '15000.00',
        otherCost: '0.00',
        totalAmount: '310000.00',
        amountPaid: '0.00',
        paymentStatus: 'unpaid',
      },
    ],
    refunds: [],
    receivables: [
      {
        id: 'ar-1',
        branchId: DEMO_BRANCH_HQ,
        customerId: 'cust-1',
        referenceNo: 'AR-DEMO-001',
        originalAmount: '145000.00',
        collectedAmount: '0.00',
        balanceDue: '145000.00',
        dueDate: soonDate,
        status: 'open',
      },
    ],
    payables: [
      {
        id: 'ap-1',
        branchId: DEMO_BRANCH_HQ,
        supplierId: 'sup-1',
        referenceNo: 'AP-DEMO-001',
        originalAmount: '310000.00',
        paidAmount: '0.00',
        balanceDue: '310000.00',
        dueDate: soonDate,
        status: 'open',
      },
    ],
    savingsAccounts: [
      {
        id: 'sav-1',
        branchId: DEMO_BRANCH_HQ,
        ledgerAccountId: 'acc-1040',
        accountCode: 'SAV-HQ-01',
        title: 'Asusun Ajiyar Riba (Profit Reserve)',
        bankName: 'Zenith Bank',
        purpose: 'Expansion & Inventory Buffer',
        targetAmount: '5000000',
        currentBalance: '1200000.00',
      },
    ],
    savingsTransactions: [],
    transfers: [],
    expenses: [
      {
        id: 'exp-1',
        branchId: DEMO_BRANCH_HQ,
        expenseNo: 'EXP-DEMO-001',
        category: 'Fuel',
        title: 'Generator Diesel & Power',
        amount: '28000.00',
        paymentChannel: 'cash',
        expenseDate: today,
        vendorName: 'AA Rano Station',
      },
    ],
    dailyClosings: [],
    staffShifts: [
      {
        id: 'shf-1',
        branchId: DEMO_BRANCH_HQ,
        staffId: 'demo-owner-1',
        clockInAt: nowIso,
        openingCash: '50000.00',
        status: 'open',
      },
    ],
    shareholders: [
      {
        id: 'shr-1',
        fullName: 'MBKSADIQ (Founder)',
        phone: '+234 803 000 0001',
        ownershipPct: '100',
        totalContributed: '7331000.00',
        totalWithdrawn: '0.00',
      },
    ],
    investments: [
      {
        id: 'invst-1',
        branchId: DEMO_BRANCH_HQ,
        shareholderId: 'shr-1',
        referenceNo: 'CAP-INIT-001',
        entryType: 'initial_capital',
        amount: '7331000.00',
        entryDate: '2026-01-01',
        notes: 'Initial Business Capital',
      },
    ],
    bankStatements: [],
    bankReconciliations: [],
    businessInvestments: [],
    businessInvestmentTxns: [],
    fxConversions: [],
    fixedAssets: [],
    payrollRuns: [],
    businessLoans: [],
    auditLogs: [
      {
        id: 'aud-1',
        userUid: 'demo-owner-1',
        tableName: 'sales',
        recordId: 'sale-1',
        action: 'INSERT',
        newData: { invoiceNo: 'INV-DEMO-001', totalAmount: 165000 },
        createdAt: nowIso,
      },
    ],
  };
}

export function applyJournalLinesToAccounts(
  accounts: WorkspacePayload['accounts'],
  lines: Array<{ accountId: string; debit: number; credit: number }>
): WorkspacePayload['accounts'] {
  const next = accounts.map((a) => ({ ...a }));
  for (const line of lines) {
    const acc = next.find((a) => a.id === line.accountId);
    if (!acc) continue;
    const delta = computeAccountBalanceDelta(acc.normalBalance, line.debit, line.credit);
    acc.currentBalance = roundMoney(Number(acc.currentBalance) + delta).toFixed(2);
  }
  return next;
}

export function appendDemoAuditLog(
  ws: WorkspacePayload,
  tableName: string,
  action: string,
  recordId: string,
  newData: Record<string, unknown>
): WorkspacePayload {
  return {
    ...ws,
    auditLogs: [
      {
        id: makeId('aud'),
        userUid: ws.me.profile.id,
        tableName,
        recordId,
        action,
        newData,
        createdAt: new Date().toISOString(),
      },
      ...ws.auditLogs,
    ],
  };
}

export function applyDemoSale(
  ws: WorkspacePayload,
  payload: {
    branchId: string;
    customerId: string | null;
    saleType: 'retail' | 'wholesale' | 'credit';
    paymentChannel: 'cash' | 'bank_transfer' | 'pos' | 'credit' | 'split';
    discountAmount: number;
    amountPaid: number;
    splitDetails?: {
      cashAmount: number;
      electronicChannel: 'pos' | 'bank_transfer';
      electronicAmount: number;
    };
    items: Array<{ productId: string; quantity: number; unitPrice: number }>;
  }
): { next: WorkspacePayload; invoiceNo: string; totalAmount: number } {
  const today = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();
  const vatRate = ws.settings?.taxEnabled ? Number(ws.settings.vatRate) : 0;

  let subtotal = 0;
  let taxAmount = 0;
  let totalCogs = 0;

  const nextInventory = ws.inventory.map((i) => ({ ...i }));
  const nextMovements = [...ws.stockMovements];
  const invoiceNo = `INV-${Date.now().toString(36).toUpperCase()}`;
  const saleItemsSummary: Array<{ productId: string; name: string; quantity: number; unitPrice: number }> = [];

  for (const item of payload.items) {
    const prod = ws.products.find((p) => p.id === item.productId);
    if (!prod) throw new Error('Product not found');
    const inv = nextInventory.find((i) => i.branchId === payload.branchId && i.productId === prod.id);
    const onHand = Number(inv?.quantityOnHand ?? 0);
    if (prod.trackInventory && !ws.settings?.allowNegativeStock && onHand < item.quantity) {
      throw new Error(`Insufficient stock for ${prod.nameEn} (${onHand} left)`);
    }
    const lineSub = roundMoney(item.unitPrice * item.quantity);
    const itemVat = Number(prod.taxRate) > 0 ? Number(prod.taxRate) : vatRate;
    const lineTax = roundMoney(lineSub * (itemVat / 100));
    subtotal = roundMoney(subtotal + lineSub);
    taxAmount = roundMoney(taxAmount + lineTax);
    totalCogs = roundMoney(totalCogs + Number(inv?.averageCost ?? prod.costPrice) * item.quantity);

    saleItemsSummary.push({
      productId: prod.id,
      name: prod.nameHa || prod.nameEn,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
    });

    const newQty = roundMoney(onHand - item.quantity);
    if (inv) {
      inv.quantityOnHand = String(newQty);
    } else {
      nextInventory.push({
        id: makeId('inv'),
        branchId: payload.branchId,
        productId: prod.id,
        quantityOnHand: String(newQty),
        damagedQuantity: '0',
        averageCost: prod.costPrice,
      });
    }
    nextMovements.unshift({
      id: makeId('sm'),
      branchId: payload.branchId,
      productId: prod.id,
      movementType: 'sale',
      quantityChange: String(-item.quantity),
      previousQty: String(onHand),
      newQty: String(newQty),
      referenceNo: invoiceNo,
      notes: 'POS Sale',
      createdAt: nowIso,
    });
  }

  const discount = Math.min(subtotal, Math.max(0, roundMoney(payload.discountAmount || 0)));
  const totalAmount = roundMoney(subtotal - discount + taxAmount);

  const cashAcc = ws.accounts.find((a) => a.accountSubtype === 'cash') || ws.accounts[0];
  const bankAcc = ws.accounts.find((a) => a.accountSubtype === 'bank') || ws.accounts[0];
  const posAcc = ws.accounts.find((a) => a.accountSubtype === 'pos') || ws.accounts[0];
  const arAcc = ws.accounts.find((a) => a.accountSubtype === 'receivables')!;
  const revAcc = ws.accounts.find((a) => a.accountSubtype === 'sales_revenue')!;
  const vatAcc = ws.accounts.find((a) => a.accountSubtype === 'tax_payable')!;
  const cogsAcc = ws.accounts.find((a) => a.accountSubtype === 'cogs')!;
  const invAcc = ws.accounts.find((a) => a.accountSubtype === 'inventory')!;
  const bankChargeAcc = ws.accounts.find((a) => a.accountSubtype === 'bank_charges')!;

  const paymentAcc =
    payload.paymentChannel === 'bank_transfer'
      ? bankAcc
      : payload.paymentChannel === 'pos'
      ? posAcc
      : cashAcc;

  let amountPaid = totalAmount;
  const paymentLegs: Array<{
    channel: 'cash' | 'pos' | 'bank_transfer';
    accountId: string;
    amount: number;
    label: string;
  }> = [];

  if (payload.paymentChannel === 'split' && payload.splitDetails) {
    const cAmt = Math.max(0, roundMoney(payload.splitDetails.cashAmount || 0));
    const eAmt = Math.max(0, roundMoney(payload.splitDetails.electronicAmount || 0));
    amountPaid = Math.min(totalAmount, roundMoney(cAmt + eAmt));
    const elecAcc = payload.splitDetails.electronicChannel === 'bank_transfer' ? bankAcc : posAcc;
    if (cAmt > 0) {
      paymentLegs.push({
        channel: 'cash',
        accountId: cashAcc.id,
        amount: Math.min(totalAmount, cAmt),
        label: 'Split Cash',
      });
    }
    const remainingCap = roundMoney(totalAmount - Math.min(totalAmount, cAmt));
    const appliedElec = Math.min(remainingCap, eAmt);
    if (appliedElec > 0) {
      paymentLegs.push({
        channel: payload.splitDetails.electronicChannel,
        accountId: elecAcc.id,
        amount: appliedElec,
        label: payload.splitDetails.electronicChannel === 'bank_transfer' ? 'Split Bank' : 'Split POS',
      });
    }
  } else if (payload.paymentChannel === 'credit') {
    amountPaid = Math.min(totalAmount, Math.max(0, roundMoney(payload.amountPaid || 0)));
    if (amountPaid > 0) {
      paymentLegs.push({
        channel: 'cash',
        accountId: cashAcc.id,
        amount: amountPaid,
        label: 'Credit Part Payment',
      });
    }
  } else {
    paymentLegs.push({
      channel: payload.paymentChannel === 'split' ? 'cash' : payload.paymentChannel,
      accountId: paymentAcc.id,
      amount: totalAmount,
      label: `Sale ${payload.paymentChannel}`,
    });
  }

  if (amountPaid < totalAmount && !payload.customerId) {
    throw new Error('Select a customer for credit or partial-payment sales.');
  }

  const saleId = makeId('sale');
  const jeId = makeId('je');

  const lines = buildSaleJournalLines({
    paymentAccountId: paymentAcc.id,
    receivableAccountId: arAcc.id,
    salesRevenueAccountId: revAcc.id,
    vatPayableAccountId: vatAcc.id,
    cogsAccountId: cogsAcc.id,
    inventoryAccountId: invAcc.id,
    totalAmount,
    amountPaid,
    taxAmount,
    totalCogs,
    invoiceNo,
    paymentSplits: paymentLegs.map((l) => ({
      accountId: l.accountId,
      amount: l.amount,
      label: l.label,
    })),
  });

  let nextAccounts = applyJournalLinesToAccounts(ws.accounts, lines);
  const newJournalLines = lines.map((l, idx) => ({
    id: makeId('jl'),
    journalEntryId: jeId,
    accountId: l.accountId,
    lineNo: idx + 1,
    description: l.description || invoiceNo,
    debit: l.debit.toFixed(2),
    credit: l.credit.toFixed(2),
  }));

  const newTransactions = [...ws.transactions];
  const newBankCharges = [...ws.bankCharges];

  for (const leg of paymentLegs) {
    if (leg.amount <= 0) continue;
    const txnRef = `TXN-${Date.now().toString(36).toUpperCase()}-${leg.channel.slice(0, 3).toUpperCase()}`;
    const txnId = makeId('txn');
    newTransactions.unshift({
      id: txnId,
      branchId: payload.branchId,
      accountId: leg.accountId,
      referenceNo: txnRef,
      transactionDate: nowIso,
      direction: 'inflow',
      paymentChannel: leg.channel,
      amount: leg.amount.toFixed(2),
      description: `Sale ${invoiceNo} (${leg.label})`,
      sourceModule: 'sales',
      staffName: ws.me.profile.fullName,
      status: 'posted',
    });

    if (leg.channel === 'pos' || leg.channel === 'bank_transfer') {
      const computed = evaluateBankChargeRules({
        rules: ws.bankChargeRules,
        branchId: payload.branchId,
        referenceNo: txnRef,
        paymentChannel: leg.channel,
        direction: 'inflow',
        amount: leg.amount,
        transactionDate: today,
        autoDeductEnabled: ws.settings?.autoDeductBankCharges ?? true,
        defaultVatRate: Number(ws.settings?.vatRate ?? 7.5),
      });
      for (const c of computed) {
        newBankCharges.unshift({
          id: makeId('chg'),
          branchId: payload.branchId,
          transactionId: txnId,
          ruleId: c.ruleId,
          accountId: leg.accountId,
          journalEntryId: jeId,
          chargeReference: c.chargeReference,
          chargeCategory: c.chargeCategory,
          baseAmount: c.baseAmount.toFixed(2),
          chargeAmount: c.chargeAmount.toFixed(2),
          vatAmount: c.vatAmount.toFixed(2),
          totalCharge: c.totalCharge.toFixed(2),
          chargedAt: nowIso,
          notes: c.ruleNameEn,
        });
        nextAccounts = applyJournalLinesToAccounts(nextAccounts, [
          { accountId: bankChargeAcc.id, debit: c.totalCharge, credit: 0 },
          { accountId: leg.accountId, debit: 0, credit: c.totalCharge },
        ]);
      }
    }
  }

  const unpaid = roundMoney(totalAmount - amountPaid);
  const nextReceivables = [...ws.receivables];
  if (unpaid > 0 && payload.customerId) {
    nextReceivables.unshift({
      id: makeId('ar'),
      branchId: payload.branchId,
      customerId: payload.customerId,
      referenceNo: `AR-${Date.now().toString(36).toUpperCase()}`,
      originalAmount: unpaid.toFixed(2),
      collectedAmount: '0.00',
      balanceDue: unpaid.toFixed(2),
      status: 'open',
    });
  }

  const next: WorkspacePayload = {
    ...ws,
    accounts: nextAccounts,
    inventory: nextInventory,
    stockMovements: nextMovements,
    transactions: newTransactions,
    bankCharges: newBankCharges,
    receivables: nextReceivables,
    sales: [
      {
        id: saleId,
        branchId: payload.branchId,
        customerId: payload.customerId,
        invoiceNo,
        saleDate: nowIso,
        saleType: payload.saleType,
        paymentChannel: payload.paymentChannel,
        subtotal: subtotal.toFixed(2),
        discountAmount: discount.toFixed(2),
        taxAmount: taxAmount.toFixed(2),
        totalAmount: totalAmount.toFixed(2),
        amountPaid: amountPaid.toFixed(2),
        paymentStatus: amountPaid >= totalAmount ? 'paid' : amountPaid > 0 ? 'partial' : 'unpaid',
        items: saleItemsSummary,
      },
      ...ws.sales,
    ],
    journalEntries: [
      {
        id: jeId,
        branchId: payload.branchId,
        entryNumber: `JE-${Date.now().toString(36).toUpperCase()}`,
        entryDate: today,
        description: `Sales Invoice ${invoiceNo}`,
        referenceType: 'sales',
        status: 'posted',
        createdAt: nowIso,
      },
      ...ws.journalEntries,
    ],
    journalLines: [...newJournalLines, ...ws.journalLines],
    auditLogs: [
      {
        id: makeId('aud'),
        userUid: ws.me.profile.id,
        tableName: 'sales',
        recordId: saleId,
        action: 'INSERT',
        newData: { invoiceNo, totalAmount, paymentChannel: payload.paymentChannel },
        createdAt: nowIso,
      },
      ...ws.auditLogs,
    ],
  };

  return { next, invoiceNo, totalAmount };
}

export function applyDemoPurchase(
  ws: WorkspacePayload,
  payload: {
    branchId: string;
    supplierId: string;
    paymentChannel: 'cash' | 'bank_transfer' | 'credit';
    transportCost?: number;
    otherCost?: number;
    amountPaid?: number;
    items: Array<{ productId: string; quantity: number; unitCost: number }>;
  }
): WorkspacePayload {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const purNo = `PUR-${Date.now().toString(36).toUpperCase()}`;
  const purId = makeId('pur');
  const jeId = makeId('je');

  const goodsTotal = roundMoney(payload.items.reduce((s, i) => s + i.quantity * i.unitCost, 0));
  const transport = Math.max(0, roundMoney(payload.transportCost || 0));
  const other = Math.max(0, roundMoney(payload.otherCost || 0));
  const landedTotal = roundMoney(goodsTotal + transport + other);
  const totalQty = Math.max(1, payload.items.reduce((s, i) => s + i.quantity, 0));
  const overheadPerUnit = roundMoney((transport + other) / totalQty);

  const paid =
    payload.paymentChannel === 'credit'
      ? Math.min(landedTotal, Math.max(0, roundMoney(payload.amountPaid ?? 0)))
      : landedTotal;
  const unpaid = roundMoney(landedTotal - paid);

  const nextInv = ws.inventory.map((i) => ({ ...i }));
  const nextMoves = [...ws.stockMovements];

  for (const item of payload.items) {
    const existing = nextInv.find(
      (i) => i.branchId === payload.branchId && i.productId === item.productId
    );
    const prevQty = Number(existing?.quantityOnHand ?? 0);
    const newQty = prevQty + item.quantity;
    const effectiveUnitCost = roundMoney(item.unitCost + overheadPerUnit);
    if (existing) {
      const prevVal = prevQty * Number(existing.averageCost || item.unitCost);
      const addedVal = item.quantity * effectiveUnitCost;
      existing.quantityOnHand = String(newQty);
      existing.averageCost = newQty > 0 ? roundMoney((prevVal + addedVal) / newQty).toFixed(2) : String(effectiveUnitCost);
    } else {
      nextInv.push({
        id: makeId('inv'),
        branchId: payload.branchId,
        productId: item.productId,
        quantityOnHand: String(newQty),
        damagedQuantity: '0',
        averageCost: String(effectiveUnitCost),
      });
    }
    nextMoves.unshift({
      id: makeId('sm'),
      branchId: payload.branchId,
      productId: item.productId,
      movementType: 'purchase',
      quantityChange: String(item.quantity),
      previousQty: String(prevQty),
      newQty: String(newQty),
      referenceNo: purNo,
      notes: 'Supplier restock',
      createdAt: nowIso,
    });
  }

  const invAcc = ws.accounts.find((a) => a.accountSubtype === 'inventory')!;
  const payableAcc = ws.accounts.find((a) => a.accountSubtype === 'payables')!;
  const paySub = payload.paymentChannel === 'bank_transfer' ? 'bank' : 'cash';
  const payAcc = ws.accounts.find((a) => a.accountSubtype === paySub)!;

  const lines = buildPurchaseJournalLines({
    inventoryAccountId: invAcc.id,
    paymentAccountId: payAcc.id,
    payableAccountId: payableAcc.id,
    totalAmount: landedTotal,
    amountPaid: paid,
    purchaseNo: purNo,
  });

  const nextAccounts = applyJournalLinesToAccounts(ws.accounts, lines);
  const newJournalLines = lines.map((l, idx) => ({
    id: makeId('jl'),
    journalEntryId: jeId,
    accountId: l.accountId,
    lineNo: idx + 1,
    description: l.description || purNo,
    debit: l.debit.toFixed(2),
    credit: l.credit.toFixed(2),
  }));

  const nextTransactions =
    paid > 0
      ? [
          {
            id: makeId('txn'),
            branchId: payload.branchId,
            accountId: payAcc.id,
            referenceNo: purNo,
            transactionDate: nowIso,
            direction: 'outflow',
            paymentChannel: payload.paymentChannel === 'bank_transfer' ? 'bank_transfer' : 'cash',
            amount: paid.toFixed(2),
            description: `Purchase ${purNo}`,
            sourceModule: 'purchases',
            staffName: ws.me.profile.fullName,
            status: 'posted',
          },
          ...ws.transactions,
        ]
      : ws.transactions;

  const nextPayables =
    unpaid > 0
      ? [
          {
            id: makeId('ap'),
            branchId: payload.branchId,
            supplierId: payload.supplierId,
            referenceNo: purNo,
            originalAmount: unpaid.toFixed(2),
            paidAmount: '0.00',
            balanceDue: unpaid.toFixed(2),
            status: 'open',
          },
          ...ws.payables,
        ]
      : ws.payables;

  return appendDemoAuditLog(
    {
      ...ws,
      accounts: nextAccounts,
      inventory: nextInv,
      stockMovements: nextMoves,
      transactions: nextTransactions,
      purchases: [
        {
          id: purId,
          branchId: payload.branchId,
          supplierId: payload.supplierId,
          purchaseNo: purNo,
          purchaseDate: today,
          paymentChannel: payload.paymentChannel,
          transportCost: transport.toFixed(2),
          otherCost: other.toFixed(2),
          totalAmount: landedTotal.toFixed(2),
          amountPaid: paid.toFixed(2),
          paymentStatus: paid >= landedTotal ? 'paid' : paid > 0 ? 'partial' : 'unpaid',
        },
        ...ws.purchases,
      ],
      payables: nextPayables,
      journalEntries: [
        {
          id: jeId,
          branchId: payload.branchId,
          entryNumber: `JE-${Date.now().toString(36).toUpperCase()}`,
          entryDate: today,
          description: `Purchase Restock ${purNo}`,
          referenceType: 'purchases',
          status: 'posted',
          createdAt: nowIso,
        },
        ...ws.journalEntries,
      ],
      journalLines: [...newJournalLines, ...ws.journalLines],
    },
    'purchases',
    'INSERT',
    purId,
    { purchaseNo: purNo, totalAmount: landedTotal, transportCost: transport }
  );
}

export function applyDemoProductUpdate(
  ws: WorkspacePayload,
  productId: string,
  updates: Partial<
    Pick<
      ProductRecord,
      'costPrice' | 'sellingPrice' | 'wholesalePrice' | 'reorderLevel' | 'expiryDate' | 'isActive'
    >
  >
): WorkspacePayload {
  const next = {
    ...ws,
    products: ws.products.map((p) => (p.id === productId ? { ...p, ...updates } : p)),
  };
  return appendDemoAuditLog(next, 'products', 'UPDATE', productId, updates as Record<string, unknown>);
}

export function applyDemoMissingBankCharge(
  ws: WorkspacePayload,
  statementId: string
): WorkspacePayload {
  const stmt = ws.bankStatements.find((s) => s.id === statementId);
  if (!stmt) return ws;
  const amount = roundMoney(Number(stmt.amount || 0));
  if (amount <= 0) return ws;

  const dupRef = `${stmt.referenceNo}::RECON_FEE`;
  if (ws.bankCharges.some((c) => c.chargeReference === dupRef)) {
    return {
      ...ws,
      bankStatements: ws.bankStatements.map((s) =>
        s.id === statementId ? { ...s, status: 'duplicate' } : s
      ),
    };
  }

  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const chargeAcc = ws.accounts.find((a) => a.accountSubtype === 'bank_charges')!;
  const txnId = makeId('txn');
  const jeId = makeId('je');
  const chgId = makeId('chg');

  const lines = [
    { accountId: chargeAcc.id, debit: amount, credit: 0 },
    { accountId: stmt.accountId, debit: 0, credit: amount },
  ];
  const nextAccounts = applyJournalLinesToAccounts(ws.accounts, lines);

  const next: WorkspacePayload = {
    ...ws,
    accounts: nextAccounts,
    transactions: [
      {
        id: txnId,
        branchId: stmt.branchId || ws.branches[0]?.id || '',
        accountId: stmt.accountId,
        referenceNo: stmt.referenceNo,
        transactionDate: stmt.statementDate,
        direction: 'outflow',
        paymentChannel: 'bank_transfer',
        amount: amount.toFixed(2),
        description: `Reconciled Bank Fee: ${stmt.description}`,
        sourceModule: 'bank_reconciliation',
        status: 'posted',
      },
      ...ws.transactions,
    ],
    bankCharges: [
      {
        id: chgId,
        branchId: stmt.branchId || ws.branches[0]?.id || '',
        transactionId: txnId,
        ruleId: ws.bankChargeRules[0]?.id || 'recon-manual',
        accountId: stmt.accountId,
        journalEntryId: jeId,
        chargeReference: dupRef,
        chargeCategory: 'reconciled_bank_fee',
        baseAmount: amount.toFixed(2),
        chargeAmount: amount.toFixed(2),
        vatAmount: '0.00',
        totalCharge: amount.toFixed(2),
        chargedAt: nowIso,
        notes: stmt.description,
      },
      ...ws.bankCharges,
    ],
    journalEntries: [
      {
        id: jeId,
        branchId: stmt.branchId || ws.branches[0]?.id || '',
        entryNumber: `JE-${Date.now().toString(36).toUpperCase()}`,
        entryDate: today,
        description: `Reconciled Bank Fee ${stmt.referenceNo}`,
        referenceType: 'bank_charges',
        status: 'posted',
        createdAt: nowIso,
      },
      ...ws.journalEntries,
    ],
    journalLines: [
      {
        id: makeId('jl'),
        journalEntryId: jeId,
        accountId: chargeAcc.id,
        lineNo: 1,
        description: stmt.description,
        debit: amount.toFixed(2),
        credit: '0.00',
      },
      {
        id: makeId('jl'),
        journalEntryId: jeId,
        accountId: stmt.accountId,
        lineNo: 2,
        description: stmt.description,
        debit: '0.00',
        credit: amount.toFixed(2),
      },
      ...ws.journalLines,
    ],
    bankStatements: ws.bankStatements.map((s) =>
      s.id === statementId ? { ...s, matchedTransactionId: txnId, status: 'matched' } : s
    ),
  };

  return appendDemoAuditLog(next, 'bank_charges', 'INSERT', chgId, {
    referenceNo: stmt.referenceNo,
    amount,
  });
}

export function applyDemoSaveReconciliation(
  ws: WorkspacePayload,
  payload: {
    branchId: string;
    accountId: string;
    statementBalance: number;
    bookBalance: number;
  }
): WorkspacePayload {
  const reconId = makeId('rec');
  const discrepancy = roundMoney(payload.statementBalance - payload.bookBalance);
  const next: WorkspacePayload = {
    ...ws,
    bankReconciliations: [
      {
        id: reconId,
        branchId: payload.branchId,
        accountId: payload.accountId,
        reconciledDate: new Date().toISOString().slice(0, 10),
        statementBalance: roundMoney(payload.statementBalance).toFixed(2),
        bookBalance: roundMoney(payload.bookBalance).toFixed(2),
        discrepancy: discrepancy.toFixed(2),
        status: Math.abs(discrepancy) < 1 ? 'reconciled' : 'variance',
      },
      ...ws.bankReconciliations,
    ],
  };
  return appendDemoAuditLog(next, 'bank_reconciliations', 'INSERT', reconId, {
    accountId: payload.accountId,
    discrepancy,
  });
}

export function applyDemoJournal(
  ws: WorkspacePayload,
  payload: {
    branchId: string;
    entryDate: string;
    description: string;
    lines: Array<{ accountId: string; description: string; debit: number; credit: number }>;
  }
): WorkspacePayload {
  const check = validateJournalLines(payload.lines);
  if (!check.valid) throw new Error(check.error || 'Unbalanced journal entry');

  const jeId = makeId('je');
  const nowIso = new Date().toISOString();
  const nextAccounts = applyJournalLinesToAccounts(ws.accounts, payload.lines);
  const newLines = payload.lines.map((l, idx) => ({
    id: makeId('jl'),
    journalEntryId: jeId,
    accountId: l.accountId,
    lineNo: idx + 1,
    description: l.description,
    debit: roundMoney(l.debit).toFixed(2),
    credit: roundMoney(l.credit).toFixed(2),
  }));

  return {
    ...ws,
    accounts: nextAccounts,
    journalEntries: [
      {
        id: jeId,
        branchId: payload.branchId,
        entryNumber: `JE-${Date.now().toString(36).toUpperCase()}`,
        entryDate: payload.entryDate,
        description: payload.description,
        referenceType: 'manual',
        status: 'posted',
        createdAt: nowIso,
      },
      ...ws.journalEntries,
    ],
    journalLines: [...newLines, ...ws.journalLines],
    auditLogs: [
      {
        id: makeId('aud'),
        userUid: ws.me.profile.id,
        tableName: 'journal_entries',
        recordId: jeId,
        action: 'INSERT',
        newData: { description: payload.description },
        createdAt: nowIso,
      },
      ...ws.auditLogs,
    ],
  };
}

export function applyDemoClosing(
  ws: WorkspacePayload,
  payload: {
    branchId: string;
    closingDate: string;
    openingCash: number;
    actualCashCounted: number;
  }
): WorkspacePayload {
  const cashAcc = ws.accounts.find((a) => a.accountSubtype === 'cash');
  const expected = Number(cashAcc?.currentBalance ?? payload.openingCash);
  const variance = computeClosingVariance(expected, payload.actualCashCounted);
  const totalSales = ws.sales.reduce((s, r) => s + Number(r.totalAmount), 0);
  const totalExpenses = ws.expenses.reduce((s, r) => s + Number(r.amount), 0);
  const totalCharges = ws.bankCharges.reduce((s, r) => s + Number(r.totalCharge), 0);
  const closingId = makeId('cls');

  return appendDemoAuditLog(
    {
      ...ws,
      dailyClosings: [
        {
          id: closingId,
          branchId: payload.branchId,
          closingDate: payload.closingDate,
          openingCash: payload.openingCash.toFixed(2),
          totalSales: totalSales.toFixed(2),
          cashSales: '0.00',
          posSales: '0.00',
          transferSales: '0.00',
          totalExpenses: totalExpenses.toFixed(2),
          totalBankCharges: totalCharges.toFixed(2),
          expectedCashInDrawer: expected.toFixed(2),
          actualCashCounted: payload.actualCashCounted.toFixed(2),
          cashVariance: variance.toFixed(2),
          status: 'submitted',
        },
        ...ws.dailyClosings,
      ],
    },
    'daily_closings',
    'INSERT',
    closingId,
    { closingDate: payload.closingDate, variance }
  );
}

function appendJournalEntry(
  ws: WorkspacePayload,
  params: {
    branchId: string;
    entryDate: string;
    description: string;
    referenceType: string;
    lines: Array<{ accountId: string; description: string; debit: number; credit: number }>;
  }
) {
  const check = validateJournalLines(params.lines);
  if (!check.valid) throw new Error(check.error || 'Unbalanced journal entry');
  const jeId = makeId('je');
  const nowIso = new Date().toISOString();
  const nextAccounts = applyJournalLinesToAccounts(ws.accounts, params.lines);
  const newLines = params.lines.map((l, idx) => ({
    id: makeId('jl'),
    journalEntryId: jeId,
    accountId: l.accountId,
    lineNo: idx + 1,
    description: l.description,
    debit: roundMoney(l.debit).toFixed(2),
    credit: roundMoney(l.credit).toFixed(2),
  }));
  const entry = {
    id: jeId,
    branchId: params.branchId,
    entryNumber: `JE-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 4).toUpperCase()}`,
    entryDate: params.entryDate,
    description: params.description,
    referenceType: params.referenceType,
    status: 'posted',
    createdAt: nowIso,
  };
  return { nextAccounts, entry, newLines };
}

export function applyDemoExpense(
  ws: WorkspacePayload,
  payload: {
    branchId: string;
    category: string;
    title: string;
    amount: number;
    paymentChannel: 'cash' | 'bank_transfer' | 'pos';
    expenseDate?: string;
    vendorName?: string;
    paidBy?: string;
    receiptRef?: string;
    renewalDate?: string;
  }
): WorkspacePayload {
  const base = normalizeWorkspaceExtended(ws);
  const amount = roundMoney(payload.amount);
  if (amount <= 0) throw new Error('Expense amount must be greater than zero.');
  const expAcc = base.accounts.find((a) => a.accountSubtype === 'operating_expenses');
  const paySub =
    payload.paymentChannel === 'pos'
      ? 'pos'
      : payload.paymentChannel === 'bank_transfer'
      ? 'bank'
      : 'cash';
  const payAcc = base.accounts.find((a) => a.accountSubtype === paySub);
  if (!expAcc || !payAcc) throw new Error('Missing operating expense or payment ledger account.');

  const expenseDate = payload.expenseDate || new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();
  const expId = makeId('exp');
  const expNo = `EXP-${Date.now().toString(36).toUpperCase()}`;
  const staffName = payload.paidBy || base.me.profile.fullName;

  const { nextAccounts, entry, newLines } = appendJournalEntry(base, {
    branchId: payload.branchId,
    entryDate: expenseDate,
    description: `${payload.category}: ${payload.title} (${expNo})`,
    referenceType: 'expenses',
    lines: [
      { accountId: expAcc.id, description: `${payload.category} - ${payload.title}`, debit: amount, credit: 0 },
      { accountId: payAcc.id, description: `Paid via ${payload.paymentChannel}`, debit: 0, credit: amount },
    ],
  });

  return appendDemoAuditLog(
    {
      ...base,
      accounts: nextAccounts,
      expenses: [
        {
          id: expId,
          branchId: payload.branchId,
          expenseNo: expNo,
          category: payload.category,
          title: payload.title,
          amount: amount.toFixed(2),
          paymentChannel: payload.paymentChannel,
          expenseDate,
          vendorName: payload.vendorName || null,
          paidBy: staffName,
          receiptRef: payload.receiptRef || null,
          renewalDate: payload.renewalDate || null,
        },
        ...base.expenses,
      ],
      transactions: [
        {
          id: makeId('txn'),
          branchId: payload.branchId,
          accountId: payAcc.id,
          referenceNo: expNo,
          transactionDate: `${expenseDate}T12:00:00.000Z`,
          direction: 'outflow',
          paymentChannel: payload.paymentChannel,
          amount: amount.toFixed(2),
          description: `${payload.category}: ${payload.title}`,
          sourceModule: 'expenses',
          staffName,
          status: 'posted',
        },
        ...base.transactions,
      ],
      journalEntries: [entry, ...base.journalEntries],
      journalLines: [...newLines, ...base.journalLines],
    },
    'expenses',
    'INSERT',
    expId,
    { expenseNo: expNo, category: payload.category, amount }
  );
}

export function applyDemoRefund(
  ws: WorkspacePayload,
  payload: {
    branchId: string;
    saleId: string;
    refundAmount: number;
    paymentChannel: 'cash' | 'bank_transfer' | 'pos';
    stockCondition: 'good' | 'damaged';
    reason: string;
  }
): WorkspacePayload {
  const base = normalizeWorkspaceExtended(ws);
  const sale = base.sales.find((s) => s.id === payload.saleId);
  if (!sale) throw new Error('Original sale not found.');
  if (sale.paymentStatus === 'refunded') {
    throw new Error('This sale has already been refunded. Duplicate refunds are blocked.');
  }
  const refundAmount = roundMoney(payload.refundAmount);
  if (refundAmount <= 0 || refundAmount > roundMoney(Number(sale.totalAmount) + 0.01)) {
    throw new Error('Refund amount must be between ₦1 and the original sale total.');
  }

  const accSub =
    payload.paymentChannel === 'pos'
      ? 'pos'
      : payload.paymentChannel === 'bank_transfer'
      ? 'bank'
      : 'cash';
  const payAcc = base.accounts.find((a) => a.accountSubtype === accSub);
  const returnsAcc =
    base.accounts.find((a) => a.accountSubtype === 'sales_returns') ||
    base.accounts.find((a) => a.accountSubtype === 'sales_revenue');
  const invAcc = base.accounts.find((a) => a.accountSubtype === 'inventory');
  const cogsAcc = base.accounts.find((a) => a.accountSubtype === 'cogs');
  if (!payAcc || !returnsAcc) throw new Error('Missing ledger accounts for refund.');

  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const refId = makeId('ref');
  const refNo = `REF-${Date.now().toString(36).toUpperCase()}`;

  const nextInventory = base.inventory.map((i) => ({ ...i }));
  const nextMovements = [...base.stockMovements];
  let cogsReversal = 0;

  if (sale.items && sale.items.length > 0) {
    const ratio = Math.min(1, refundAmount / Math.max(1, Number(sale.totalAmount)));
    for (const item of sale.items) {
      const inv = nextInventory.find(
        (i) => i.branchId === payload.branchId && i.productId === item.productId
      );
      const prod = base.products.find((p) => p.id === item.productId);
      const unitCost = Number(inv?.averageCost || prod?.costPrice || 0);
      const returnQty = roundMoney(item.quantity * ratio);

      if (payload.stockCondition === 'good') {
        const prevQty = Number(inv?.quantityOnHand || 0);
        const newQty = roundMoney(prevQty + returnQty);
        cogsReversal = roundMoney(cogsReversal + unitCost * returnQty);
        if (inv) {
          inv.quantityOnHand = String(newQty);
        } else {
          nextInventory.push({
            id: makeId('inv'),
            branchId: payload.branchId,
            productId: item.productId,
            quantityOnHand: String(newQty),
            damagedQuantity: '0',
            averageCost: String(unitCost),
          });
        }
        nextMovements.unshift({
          id: makeId('sm'),
          branchId: payload.branchId,
          productId: item.productId,
          movementType: 'return_good',
          quantityChange: String(returnQty),
          previousQty: String(prevQty),
          newQty: String(newQty),
          referenceNo: refNo,
          notes: `Good stock returned (${sale.invoiceNo})`,
          createdAt: nowIso,
        });
      } else {
        const prevDamaged = Number(inv?.damagedQuantity || 0);
        const newDamaged = roundMoney(prevDamaged + returnQty);
        if (inv) {
          inv.damagedQuantity = String(newDamaged);
        }
        nextMovements.unshift({
          id: makeId('sm'),
          branchId: payload.branchId,
          productId: item.productId,
          movementType: 'return_damaged',
          quantityChange: '0',
          previousQty: String(inv?.quantityOnHand || 0),
          newQty: String(inv?.quantityOnHand || 0),
          referenceNo: refNo,
          notes: `Damaged stock quarantined (${returnQty} units) from ${sale.invoiceNo}`,
          createdAt: nowIso,
        });
      }
    }
  }

  const lines: Array<{ accountId: string; description: string; debit: number; credit: number }> = [
    { accountId: returnsAcc.id, description: `Sales Return ${refNo} (${sale.invoiceNo})`, debit: refundAmount, credit: 0 },
    { accountId: payAcc.id, description: `Refund paid via ${payload.paymentChannel}`, debit: 0, credit: refundAmount },
  ];
  if (payload.stockCondition === 'good' && cogsReversal > 0 && invAcc && cogsAcc) {
    lines.push({ accountId: invAcc.id, description: `Good returned stock (${refNo})`, debit: cogsReversal, credit: 0 });
    lines.push({ accountId: cogsAcc.id, description: `COGS reversal (${refNo})`, debit: 0, credit: cogsReversal });
  }

  const { nextAccounts, entry, newLines } = appendJournalEntry(base, {
    branchId: payload.branchId,
    entryDate: today,
    description: `Customer Refund ${refNo} for ${sale.invoiceNo}`,
    referenceType: 'refunds',
    lines,
  });

  return appendDemoAuditLog(
    {
      ...base,
      accounts: nextAccounts,
      inventory: nextInventory,
      stockMovements: nextMovements,
      sales: base.sales.map((s) =>
        s.id === payload.saleId ? { ...s, paymentStatus: 'refunded' } : s
      ),
      refunds: [
        {
          id: refId,
          branchId: payload.branchId,
          saleId: payload.saleId,
          refundNo: refNo,
          refundDate: nowIso,
          refundAmount: refundAmount.toFixed(2),
          paymentChannel: payload.paymentChannel,
          stockCondition: payload.stockCondition,
          reason: payload.reason,
          status: 'completed',
        },
        ...base.refunds,
      ],
      transactions: [
        {
          id: makeId('txn'),
          branchId: payload.branchId,
          accountId: payAcc.id,
          referenceNo: refNo,
          transactionDate: nowIso,
          direction: 'outflow',
          paymentChannel: payload.paymentChannel,
          amount: refundAmount.toFixed(2),
          description: `Refund ${refNo} (${sale.invoiceNo})`,
          sourceModule: 'refunds',
          staffName: base.me.profile.fullName,
          status: 'posted',
        },
        ...base.transactions,
      ],
      journalEntries: [entry, ...base.journalEntries],
      journalLines: [...newLines, ...base.journalLines],
    },
    'refunds',
    'INSERT',
    refId,
    { refundNo: refNo, saleId: payload.saleId, refundAmount, stockCondition: payload.stockCondition }
  );
}

export function applyDemoCreateInvestment(
  ws: WorkspacePayload,
  payload: {
    branchId: string;
    title: string;
    counterParty?: string;
    currencyCode?: string;
    notes?: string;
  }
): WorkspacePayload {
  const base = normalizeWorkspaceExtended(ws);
  const invId = makeId('binv');
  const next = {
    ...base,
    businessInvestments: [
      {
        id: invId,
        branchId: payload.branchId,
        title: payload.title.trim(),
        counterParty: payload.counterParty?.trim() || null,
        currencyCode: payload.currencyCode || 'NGN',
        capitalAmount: '0.00',
        profitAmount: '0.00',
        lossAmount: '0.00',
        withdrawnAmount: '0.00',
        currentBalance: '0.00',
        status: 'active' as const,
        notes: payload.notes?.trim() || null,
        createdAt: new Date().toISOString(),
      },
      ...(base.businessInvestments || []),
    ],
  };
  return appendDemoAuditLog(next, 'business_investments', 'INSERT', invId, { title: payload.title });
}

export function applyDemoInvestmentTxn(
  ws: WorkspacePayload,
  payload: {
    branchId: string;
    investmentId: string;
    txnType: 'deposit' | 'withdrawal' | 'profit' | 'loss';
    amount: number;
    accountId?: string;
    txnDate?: string;
    notes?: string;
    staffName?: string;
  }
): WorkspacePayload {
  const base = normalizeWorkspaceExtended(ws);
  const amount = roundMoney(payload.amount);
  if (amount <= 0) throw new Error('Amount must be greater than zero.');
  const target = (base.businessInvestments || []).find((b) => b.id === payload.investmentId);
  if (!target) throw new Error('Investment portfolio not found.');

  const invLedger = base.accounts.find((a) => a.accountSubtype === 'investment')!;
  const incLedger = base.accounts.find((a) => a.accountSubtype === 'investment_income')!;
  const lossLedger = base.accounts.find((a) => a.accountSubtype === 'investment_loss')!;
  const cashOrBankAcc =
    base.accounts.find((a) => a.id === payload.accountId) ||
    base.accounts.find((a) => a.accountSubtype === 'bank') ||
    base.accounts.find((a) => a.accountSubtype === 'cash')!;

  const curBal = Number(target.currentBalance || 0);
  if ((payload.txnType === 'withdrawal' || payload.txnType === 'loss') && amount > curBal + 0.01) {
    throw new Error(`Amount exceeds investment balance (${curBal.toFixed(2)}).`);
  }

  const txnDate = payload.txnDate || new Date().toISOString().slice(0, 10);
  const refNo = `INVST-${Date.now().toString(36).toUpperCase()}`;
  const txnId = makeId('bit');
  const staffName = payload.staffName || base.me.profile.fullName;

  let lines: Array<{ accountId: string; description: string; debit: number; credit: number }> = [];
  let newCap = Number(target.capitalAmount || 0);
  let newProfit = Number(target.profitAmount || 0);
  let newLoss = Number(target.lossAmount || 0);
  let newWithdrawn = Number(target.withdrawnAmount || 0);
  let newBal = curBal;
  let cashTxn: WorkspacePayload['transactions'][number] | null = null;

  if (payload.txnType === 'deposit') {
    lines = [
      { accountId: invLedger.id, description: `Investment deposit: ${target.title}`, debit: amount, credit: 0 },
      { accountId: cashOrBankAcc.id, description: `Transfer to ${target.title}`, debit: 0, credit: amount },
    ];
    newCap = roundMoney(newCap + amount);
    newBal = roundMoney(newBal + amount);
    cashTxn = {
      id: makeId('txn'),
      branchId: payload.branchId,
      accountId: cashOrBankAcc.id,
      referenceNo: refNo,
      transactionDate: `${txnDate}T12:00:00.000Z`,
      direction: 'outflow',
      paymentChannel: cashOrBankAcc.accountSubtype === 'bank' ? 'bank_transfer' : cashOrBankAcc.accountSubtype,
      amount: amount.toFixed(2),
      description: `Investment Deposit: ${target.title}`,
      sourceModule: 'business_investment',
      staffName,
      status: 'posted',
    };
  } else if (payload.txnType === 'withdrawal') {
    lines = [
      { accountId: cashOrBankAcc.id, description: `Investment withdrawal: ${target.title}`, debit: amount, credit: 0 },
      { accountId: invLedger.id, description: `Withdrawn from ${target.title}`, debit: 0, credit: amount },
    ];
    newWithdrawn = roundMoney(newWithdrawn + amount);
    newBal = roundMoney(newBal - amount);
    cashTxn = {
      id: makeId('txn'),
      branchId: payload.branchId,
      accountId: cashOrBankAcc.id,
      referenceNo: refNo,
      transactionDate: `${txnDate}T12:00:00.000Z`,
      direction: 'inflow',
      paymentChannel: cashOrBankAcc.accountSubtype === 'bank' ? 'bank_transfer' : cashOrBankAcc.accountSubtype,
      amount: amount.toFixed(2),
      description: `Investment Withdrawal: ${target.title}`,
      sourceModule: 'business_investment',
      staffName,
      status: 'posted',
    };
  } else if (payload.txnType === 'profit') {
    lines = [
      { accountId: invLedger.id, description: `Investment profit accrued: ${target.title}`, debit: amount, credit: 0 },
      { accountId: incLedger.id, description: `Investment return earned: ${target.title}`, debit: 0, credit: amount },
    ];
    newProfit = roundMoney(newProfit + amount);
    newBal = roundMoney(newBal + amount);
  } else {
    lines = [
      { accountId: lossLedger.id, description: `Investment loss: ${target.title}`, debit: amount, credit: 0 },
      { accountId: invLedger.id, description: `Investment write-down: ${target.title}`, debit: 0, credit: amount },
    ];
    newLoss = roundMoney(newLoss + amount);
    newBal = roundMoney(newBal - amount);
  }

  const { nextAccounts, entry, newLines } = appendJournalEntry(base, {
    branchId: payload.branchId,
    entryDate: txnDate,
    description: `Investment ${payload.txnType}: ${target.title} (${refNo})`,
    referenceType: 'business_investment',
    lines,
  });

  return appendDemoAuditLog(
    {
      ...base,
      accounts: nextAccounts,
      businessInvestments: (base.businessInvestments || []).map((b) =>
        b.id === target.id
          ? {
              ...b,
              capitalAmount: newCap.toFixed(2),
              profitAmount: newProfit.toFixed(2),
              lossAmount: newLoss.toFixed(2),
              withdrawnAmount: newWithdrawn.toFixed(2),
              currentBalance: newBal.toFixed(2),
            }
          : b
      ),
      businessInvestmentTxns: [
        {
          id: txnId,
          investmentId: target.id,
          branchId: payload.branchId,
          referenceNo: refNo,
          txnType: payload.txnType,
          amount: amount.toFixed(2),
          accountId: cashOrBankAcc.id,
          txnDate,
          staffName,
          notes: payload.notes || null,
        },
        ...(base.businessInvestmentTxns || []),
      ],
      transactions: cashTxn ? [cashTxn, ...base.transactions] : base.transactions,
      journalEntries: [entry, ...base.journalEntries],
      journalLines: [...newLines, ...base.journalLines],
    },
    'business_investment_txns',
    'INSERT',
    txnId,
    { investmentId: target.id, txnType: payload.txnType, amount }
  );
}

export function applyDemoFxConversion(
  ws: WorkspacePayload,
  payload: {
    branchId: string;
    direction: 'ngn_to_fx' | 'fx_to_ngn';
    foreignCurrency: string;
    foreignAmount: number;
    exchangeRate: number;
    feeAmount?: number;
    sourceAccountId: string;
    destinationAccountId: string;
    feeAccountId?: string;
    conversionDate?: string;
    staffName?: string;
    notes?: string;
  }
): WorkspacePayload {
  const base = normalizeWorkspaceExtended(ws);
  const foreignAmount = roundMoney(payload.foreignAmount);
  const exchangeRate = roundMoney(payload.exchangeRate);
  if (foreignAmount <= 0 || exchangeRate <= 0) {
    throw new Error('Foreign amount and exchange rate must be greater than zero.');
  }
  const nairaAmount = roundMoney(foreignAmount * exchangeRate);
  const feeAmount = Math.max(0, roundMoney(payload.feeAmount || 0));
  const fxReserveAcc = base.accounts.find((a) => a.accountSubtype === 'fx_reserve')!;
  const fxFeeAcc = base.accounts.find((a) => a.accountSubtype === 'fx_charges')!;
  const srcAcc = base.accounts.find((a) => a.id === payload.sourceAccountId) || base.accounts.find((a) => a.accountSubtype === 'bank')!;
  const dstAcc = base.accounts.find((a) => a.id === payload.destinationAccountId) || fxReserveAcc;
  const feeAcc =
    base.accounts.find((a) => a.id === payload.feeAccountId) ||
    (payload.direction === 'ngn_to_fx' ? srcAcc : dstAcc);

  const convDate = payload.conversionDate || new Date().toISOString().slice(0, 10);
  const refNo = `FX-${Date.now().toString(36).toUpperCase()}`;
  const fxId = makeId('fx');
  const staffName = payload.staffName || base.me.profile.fullName;

  const lines: Array<{ accountId: string; description: string; debit: number; credit: number }> =
    payload.direction === 'ngn_to_fx'
      ? [
          { accountId: dstAcc.id, description: `Acquired ${foreignAmount} ${payload.foreignCurrency} @ ${exchangeRate}`, debit: nairaAmount, credit: 0 },
          { accountId: srcAcc.id, description: `NGN paid for ${payload.foreignCurrency}`, debit: 0, credit: nairaAmount },
        ]
      : [
          { accountId: dstAcc.id, description: `NGN proceeds from ${foreignAmount} ${payload.foreignCurrency} @ ${exchangeRate}`, debit: nairaAmount, credit: 0 },
          { accountId: srcAcc.id, description: `Sold ${payload.foreignCurrency}`, debit: 0, credit: nairaAmount },
        ];

  if (feeAmount > 0) {
    lines.push({
      accountId: fxFeeAcc.id,
      description: `FX conversion / bank charge (${refNo})`,
      debit: feeAmount,
      credit: 0,
    });
    lines.push({
      accountId: feeAcc.id,
      description: `FX fee paid (${refNo})`,
      debit: 0,
      credit: feeAmount,
    });
  }

  const { nextAccounts, entry, newLines } = appendJournalEntry(base, {
    branchId: payload.branchId,
    entryDate: convDate,
    description: `FX Conversion ${payload.direction === 'ngn_to_fx' ? 'NGN -> ' + payload.foreignCurrency : payload.foreignCurrency + ' -> NGN'} (${refNo})`,
    referenceType: 'fx',
    lines,
  });

  const newTxns = [...base.transactions];
  newTxns.unshift({
    id: makeId('txn'),
    branchId: payload.branchId,
    accountId: payload.direction === 'ngn_to_fx' ? srcAcc.id : dstAcc.id,
    referenceNo: refNo,
    transactionDate: `${convDate}T12:00:00.000Z`,
    direction: payload.direction === 'ngn_to_fx' ? 'outflow' : 'inflow',
    paymentChannel: 'bank_transfer',
    amount: nairaAmount.toFixed(2),
    description: `FX ${foreignAmount} ${payload.foreignCurrency} @ ₦${exchangeRate}`,
    sourceModule: 'fx',
    staffName,
    status: 'posted',
  });
  if (feeAmount > 0) {
    newTxns.unshift({
      id: makeId('txn'),
      branchId: payload.branchId,
      accountId: feeAcc.id,
      referenceNo: `${refNo}-FEE`,
      transactionDate: `${convDate}T12:00:00.000Z`,
      direction: 'outflow',
      paymentChannel: 'bank_transfer',
      amount: feeAmount.toFixed(2),
      description: `FX Conversion Fee (${payload.foreignCurrency})`,
      sourceModule: 'fx_charges',
      staffName,
      status: 'posted',
    });
  }

  return appendDemoAuditLog(
    {
      ...base,
      accounts: nextAccounts,
      fxConversions: [
        {
          id: fxId,
          branchId: payload.branchId,
          referenceNo: refNo,
          direction: payload.direction,
          foreignCurrency: payload.foreignCurrency.toUpperCase(),
          foreignAmount: foreignAmount.toFixed(2),
          exchangeRate: exchangeRate.toFixed(2),
          nairaAmount: nairaAmount.toFixed(2),
          feeAmount: feeAmount.toFixed(2),
          sourceAccountId: srcAcc.id,
          destinationAccountId: dstAcc.id,
          feeAccountId: feeAcc.id,
          conversionDate: convDate,
          staffName,
          notes: payload.notes || null,
        },
        ...(base.fxConversions || []),
      ],
      transactions: newTxns,
      journalEntries: [entry, ...base.journalEntries],
      journalLines: [...newLines, ...base.journalLines],
    },
    'fx_conversions',
    'INSERT',
    fxId,
    { referenceNo: refNo, nairaAmount, feeAmount, foreignCurrency: payload.foreignCurrency }
  );
}

export function applyDemoFixedAssetPurchase(
  ws: WorkspacePayload,
  payload: {
    branchId: string;
    assetCode: string;
    name: string;
    category?: string;
    purchaseCost: number;
    salvageValue?: number;
    usefulLifeYears: number;
    purchaseDate?: string;
    paymentAccountId?: string; // 'opening_equity' or ledger account id
  }
): WorkspacePayload {
  const base = normalizeWorkspaceExtended(ws);
  const purchaseCost = roundMoney(payload.purchaseCost);
  if (purchaseCost <= 0) throw new Error('Asset purchase cost must be greater than zero.');
  const salvageValue = Math.max(0, roundMoney(payload.salvageValue || 0));
  const sched = calculateStraightLineDepreciation(purchaseCost, salvageValue, payload.usefulLifeYears);

  const equipAcc = base.accounts.find((a) => a.accountSubtype === 'fixed_assets')!;
  const counterAcc =
    payload.paymentAccountId === 'opening_equity'
      ? base.accounts.find((a) => a.accountSubtype === 'owner_capital')!
      : base.accounts.find((a) => a.id === payload.paymentAccountId) ||
        base.accounts.find((a) => a.accountSubtype === 'bank')!;

  const purchaseDate = payload.purchaseDate || new Date().toISOString().slice(0, 10);
  const assetId = makeId('ast');
  const assetCode = payload.assetCode.trim().toUpperCase() || `AST-${Date.now().toString(36).toUpperCase()}`;

  const { nextAccounts, entry, newLines } = appendJournalEntry(base, {
    branchId: payload.branchId,
    entryDate: purchaseDate,
    description: `Fixed Asset Acquisition: ${payload.name} (${assetCode})`,
    referenceType: 'fixed_assets',
    lines: [
      { accountId: equipAcc.id, description: `Equipment ${payload.name}`, debit: purchaseCost, credit: 0 },
      { accountId: counterAcc.id, description: `Funded via ${counterAcc.nameEn}`, debit: 0, credit: purchaseCost },
    ],
  });

  const nextTxns =
    payload.paymentAccountId !== 'opening_equity'
      ? [
          {
            id: makeId('txn'),
            branchId: payload.branchId,
            accountId: counterAcc.id,
            referenceNo: assetCode,
            transactionDate: `${purchaseDate}T12:00:00.000Z`,
            direction: 'outflow',
            paymentChannel: counterAcc.accountSubtype === 'bank' ? 'bank_transfer' : counterAcc.accountSubtype,
            amount: purchaseCost.toFixed(2),
            description: `Equipment Purchase: ${payload.name}`,
            sourceModule: 'fixed_assets',
            staffName: base.me.profile.fullName,
            status: 'posted',
          },
          ...base.transactions,
        ]
      : base.transactions;

  return appendDemoAuditLog(
    {
      ...base,
      accounts: nextAccounts,
      fixedAssets: [
        {
          id: assetId,
          branchId: payload.branchId,
          assetCode,
          name: payload.name.trim(),
          category: payload.category?.trim() || 'Equipment',
          purchaseCost: purchaseCost.toFixed(2),
          salvageValue: salvageValue.toFixed(2),
          usefulLifeYears: String(payload.usefulLifeYears),
          annualDepreciation: sched.annualDepreciation.toFixed(2),
          monthlyDepreciation: sched.monthlyDepreciation.toFixed(2),
          accumulatedDepreciation: '0.00',
          currentBookValue: purchaseCost.toFixed(2),
          purchaseDate,
          lastDepreciatedDate: null,
          paymentAccountId: counterAcc.id,
          status: 'active',
        },
        ...(base.fixedAssets || []),
      ],
      transactions: nextTxns,
      journalEntries: [entry, ...base.journalEntries],
      journalLines: [...newLines, ...base.journalLines],
    },
    'fixed_assets',
    'INSERT',
    assetId,
    { assetCode, name: payload.name, purchaseCost }
  );
}

export function applyDemoDepreciateAsset(
  ws: WorkspacePayload,
  payload: {
    assetId: string;
    periodType: 'monthly' | 'annual' | 'custom';
    customAmount?: number;
    postingDate?: string;
  }
): WorkspacePayload {
  const base = normalizeWorkspaceExtended(ws);
  const asset = (base.fixedAssets || []).find((a) => a.id === payload.assetId);
  if (!asset) throw new Error('Fixed asset not found.');

  const cost = Number(asset.purchaseCost);
  const salvage = Number(asset.salvageValue);
  const accDepr = Number(asset.accumulatedDepreciation);
  const remainingDepreciable = roundMoney(Math.max(0, cost - salvage - accDepr));
  if (remainingDepreciable <= 0) {
    throw new Error('This asset is already fully depreciated down to its salvage value.');
  }

  const rawAmount =
    payload.periodType === 'annual'
      ? Number(asset.annualDepreciation)
      : payload.periodType === 'custom'
      ? Number(payload.customAmount || 0)
      : Number(asset.monthlyDepreciation);
  const deprAmount = roundMoney(Math.min(remainingDepreciable, Math.max(0, rawAmount)));
  if (deprAmount <= 0) throw new Error('Depreciation amount must be greater than zero.');

  const deprExpAcc = base.accounts.find((a) => a.accountSubtype === 'depreciation_expense')!;
  const accumDeprAcc = base.accounts.find((a) => a.accountSubtype === 'accumulated_depreciation')!;
  const postingDate = payload.postingDate || new Date().toISOString().slice(0, 10);

  // IMPORTANT: Depreciation is non-cash; never debit or credit Cash/Bank!
  const { nextAccounts, entry, newLines } = appendJournalEntry(base, {
    branchId: asset.branchId,
    entryDate: postingDate,
    description: `Depreciation (${payload.periodType}): ${asset.name} (${asset.assetCode})`,
    referenceType: 'depreciation',
    lines: [
      { accountId: deprExpAcc.id, description: `Depreciation expense on ${asset.name}`, debit: deprAmount, credit: 0 },
      { accountId: accumDeprAcc.id, description: `Accumulated depreciation on ${asset.name}`, debit: 0, credit: deprAmount },
    ],
  });

  const nextAccum = roundMoney(accDepr + deprAmount);
  const nextBook = roundMoney(Math.max(0, cost - nextAccum));
  const nextStatus: 'active' | 'fully_depreciated' =
    nextBook <= salvage + 0.01 ? 'fully_depreciated' : 'active';

  return appendDemoAuditLog(
    {
      ...base,
      accounts: nextAccounts,
      fixedAssets: (base.fixedAssets || []).map((a) =>
        a.id === asset.id
          ? {
              ...a,
              accumulatedDepreciation: nextAccum.toFixed(2),
              currentBookValue: nextBook.toFixed(2),
              lastDepreciatedDate: postingDate,
              status: nextStatus,
            }
          : a
      ),
      journalEntries: [entry, ...base.journalEntries],
      journalLines: [...newLines, ...base.journalLines],
    },
    'fixed_assets',
    'DEPRECIATE',
    asset.id,
    { deprAmount, nextAccum, nextBook }
  );
}

export function applyDemoPayrollRun(
  ws: WorkspacePayload,
  payload: {
    branchId: string;
    staffId?: string | null;
    staffName: string;
    payPeriod: string;
    grossSalary: number;
    employeePensionRate: number;
    employerPensionRate: number;
    payeRate?: number;
    payeAmountOverride?: number;
    paymentChannel: 'bank_transfer' | 'cash';
    payDate?: string;
  }
): WorkspacePayload {
  const base = normalizeWorkspaceExtended(ws);
  const breakdown = calculatePayrollBreakdown({
    grossSalary: payload.grossSalary,
    employeePensionRate: payload.employeePensionRate,
    employerPensionRate: payload.employerPensionRate,
    payeRate: payload.payeRate,
    payeAmountOverride: payload.payeAmountOverride,
  });
  if (breakdown.grossSalary <= 0) throw new Error('Gross salary must be greater than zero.');

  const payExpAcc = base.accounts.find((a) => a.accountSubtype === 'payroll_expense')!;
  const payeAcc = base.accounts.find((a) => a.accountSubtype === 'paye_payable')!;
  const pensionAcc = base.accounts.find((a) => a.accountSubtype === 'pension_payable')!;
  const payAcc = base.accounts.find(
    (a) => a.accountSubtype === (payload.paymentChannel === 'bank_transfer' ? 'bank' : 'cash')
  )!;

  const lines = buildPayrollJournalLines({
    payrollExpenseAccountId: payExpAcc.id,
    paymentAccountId: payAcc.id,
    payePayableAccountId: payeAcc.id,
    pensionPayableAccountId: pensionAcc.id,
    staffName: payload.staffName,
    payPeriod: payload.payPeriod,
    breakdown,
  });

  const payDate = payload.payDate || new Date().toISOString().slice(0, 10);
  const refNo = `PAY-${Date.now().toString(36).toUpperCase()}`;
  const runId = makeId('pay');

  const { nextAccounts, entry, newLines } = appendJournalEntry(base, {
    branchId: payload.branchId,
    entryDate: payDate,
    description: `Payroll ${payload.payPeriod}: ${payload.staffName} (${refNo})`,
    referenceType: 'payroll',
    lines: lines.map((l) => ({
      accountId: l.accountId,
      description: l.description || refNo,
      debit: l.debit,
      credit: l.credit,
    })),
  });

  const effectivePayeRate =
    breakdown.grossSalary > 0
      ? roundMoney((breakdown.payeAmount / breakdown.grossSalary) * 100)
      : 0;

  return appendDemoAuditLog(
    {
      ...base,
      accounts: nextAccounts,
      payrollRuns: [
        {
          id: runId,
          branchId: payload.branchId,
          referenceNo: refNo,
          staffId: payload.staffId || null,
          staffName: payload.staffName,
          payPeriod: payload.payPeriod,
          grossSalary: breakdown.grossSalary.toFixed(2),
          employeePensionRate: String(payload.employeePensionRate),
          employerPensionRate: String(payload.employerPensionRate),
          employeePension: breakdown.employeePension.toFixed(2),
          employerPension: breakdown.employerPension.toFixed(2),
          totalPension: breakdown.totalPension.toFixed(2),
          payeRate: effectivePayeRate.toFixed(2),
          payeAmount: breakdown.payeAmount.toFixed(2),
          netSalary: breakdown.netSalary.toFixed(2),
          paymentChannel: payload.paymentChannel,
          payDate,
          pensionStatus: breakdown.totalPension > 0 ? 'pending' : 'remitted',
          payeStatus: breakdown.payeAmount > 0 ? 'pending' : 'remitted',
          remittedAt: null,
        },
        ...(base.payrollRuns || []),
      ],
      transactions: [
        {
          id: makeId('txn'),
          branchId: payload.branchId,
          accountId: payAcc.id,
          referenceNo: refNo,
          transactionDate: `${payDate}T12:00:00.000Z`,
          direction: 'outflow',
          paymentChannel: payload.paymentChannel,
          amount: breakdown.netSalary.toFixed(2),
          description: `Net Salary: ${payload.staffName} (${payload.payPeriod})`,
          sourceModule: 'payroll',
          staffName: base.me.profile.fullName,
          status: 'posted',
        },
        ...base.transactions,
      ],
      journalEntries: [entry, ...base.journalEntries],
      journalLines: [...newLines, ...base.journalLines],
    },
    'payroll_runs',
    'INSERT',
    runId,
    { referenceNo: refNo, staffName: payload.staffName, netSalary: breakdown.netSalary }
  );
}

export function applyDemoRemitPayrollLiability(
  ws: WorkspacePayload,
  payload: {
    payrollId: string;
    liabilityType: 'paye' | 'pension';
    paymentChannel: 'bank_transfer' | 'cash';
    remitDate?: string;
  }
): WorkspacePayload {
  const base = normalizeWorkspaceExtended(ws);
  const run = (base.payrollRuns || []).find((p) => p.id === payload.payrollId);
  if (!run) throw new Error('Payroll record not found.');

  if (payload.liabilityType === 'paye' && run.payeStatus === 'remitted') {
    throw new Error('PAYE tax has already been remitted for this payroll run.');
  }
  if (payload.liabilityType === 'pension' && run.pensionStatus === 'remitted') {
    throw new Error('Pension contribution has already been remitted for this payroll run.');
  }

  const amount = roundMoney(
    payload.liabilityType === 'paye' ? Number(run.payeAmount) : Number(run.totalPension)
  );
  if (amount <= 0) throw new Error('No liability balance due to remit.');

  const liabilityAcc = base.accounts.find(
    (a) => a.accountSubtype === (payload.liabilityType === 'paye' ? 'paye_payable' : 'pension_payable')
  )!;
  const payAcc = base.accounts.find(
    (a) => a.accountSubtype === (payload.paymentChannel === 'bank_transfer' ? 'bank' : 'cash')
  )!;
  const remitDate = payload.remitDate || new Date().toISOString().slice(0, 10);
  const refNo = `REM-${Date.now().toString(36).toUpperCase()}`;

  const { nextAccounts, entry, newLines } = appendJournalEntry(base, {
    branchId: run.branchId,
    entryDate: remitDate,
    description: `${payload.liabilityType.toUpperCase()} Remittance (${run.staffName} · ${run.payPeriod})`,
    referenceType: 'payroll_remittance',
    lines: [
      { accountId: liabilityAcc.id, description: `Remit ${payload.liabilityType.toUpperCase()}`, debit: amount, credit: 0 },
      { accountId: payAcc.id, description: `Paid via ${payload.paymentChannel}`, debit: 0, credit: amount },
    ],
  });

  return appendDemoAuditLog(
    {
      ...base,
      accounts: nextAccounts,
      payrollRuns: (base.payrollRuns || []).map((r) =>
        r.id === run.id
          ? {
              ...r,
              payeStatus: payload.liabilityType === 'paye' ? 'remitted' : r.payeStatus,
              pensionStatus: payload.liabilityType === 'pension' ? 'remitted' : r.pensionStatus,
              remittedAt: remitDate,
            }
          : r
      ),
      transactions: [
        {
          id: makeId('txn'),
          branchId: run.branchId,
          accountId: payAcc.id,
          referenceNo: refNo,
          transactionDate: `${remitDate}T12:00:00.000Z`,
          direction: 'outflow',
          paymentChannel: payload.paymentChannel,
          amount: amount.toFixed(2),
          description: `${payload.liabilityType.toUpperCase()} Remittance (${run.staffName})`,
          sourceModule: 'payroll_remittance',
          staffName: base.me.profile.fullName,
          status: 'posted',
        },
        ...base.transactions,
      ],
      journalEntries: [entry, ...base.journalEntries],
      journalLines: [...newLines, ...base.journalLines],
    },
    'payroll_runs',
    'REMIT',
    run.id,
    { liabilityType: payload.liabilityType, amount, remitDate }
  );
}

export function applyDemoLoanEntry(
  ws: WorkspacePayload,
  payload: {
    branchId: string;
    action: 'borrow' | 'repay';
    loanId?: string;
    lenderName: string;
    amount: number;
    accountId: string;
    entryDate?: string;
    dueDate?: string;
    notes?: string;
  }
): WorkspacePayload {
  const base = normalizeWorkspaceExtended(ws);
  const amount = roundMoney(payload.amount);
  if (amount <= 0) throw new Error('Loan amount must be greater than zero.');

  const loanAcc = base.accounts.find((a) => a.accountSubtype === 'loans_payable')!;
  const cashBankAcc =
    base.accounts.find((a) => a.id === payload.accountId) ||
    base.accounts.find((a) => a.accountSubtype === 'bank')!;
  const entryDate = payload.entryDate || new Date().toISOString().slice(0, 10);
  const refNo = `LON-${Date.now().toString(36).toUpperCase()}`;

  if (payload.action === 'borrow') {
    const loanId = makeId('lon');
    const { nextAccounts, entry, newLines } = appendJournalEntry(base, {
      branchId: payload.branchId,
      entryDate,
      description: `Business Loan Received from ${payload.lenderName} (${refNo})`,
      referenceType: 'loans',
      lines: [
        { accountId: cashBankAcc.id, description: `Loan proceeds deposited`, debit: amount, credit: 0 },
        { accountId: loanAcc.id, description: `Loan payable to ${payload.lenderName}`, debit: 0, credit: amount },
      ],
    });
    return appendDemoAuditLog(
      {
        ...base,
        accounts: nextAccounts,
        businessLoans: [
          {
            id: loanId,
            branchId: payload.branchId,
            referenceNo: refNo,
            lenderName: payload.lenderName.trim(),
            principalAmount: amount.toFixed(2),
            repaidAmount: '0.00',
            balanceDue: amount.toFixed(2),
            accountId: cashBankAcc.id,
            loanDate: entryDate,
            dueDate: payload.dueDate || null,
            status: 'open',
            notes: payload.notes || null,
          },
          ...(base.businessLoans || []),
        ],
        transactions: [
          {
            id: makeId('txn'),
            branchId: payload.branchId,
            accountId: cashBankAcc.id,
            referenceNo: refNo,
            transactionDate: `${entryDate}T12:00:00.000Z`,
            direction: 'inflow',
            paymentChannel: cashBankAcc.accountSubtype === 'bank' ? 'bank_transfer' : 'cash',
            amount: amount.toFixed(2),
            description: `Loan Received: ${payload.lenderName}`,
            sourceModule: 'loans',
            staffName: base.me.profile.fullName,
            status: 'posted',
          },
          ...base.transactions,
        ],
        journalEntries: [entry, ...base.journalEntries],
        journalLines: [...newLines, ...base.journalLines],
      },
      'business_loans',
      'INSERT',
      loanId,
      { lenderName: payload.lenderName, amount }
    );
  }

  const target = (base.businessLoans || []).find((l) => l.id === payload.loanId);
  if (!target) throw new Error('Select an active loan to repay.');
  const due = Number(target.balanceDue);
  if (amount > due + 0.01) throw new Error(`Repayment exceeds balance due (${due.toFixed(2)}).`);

  const { nextAccounts, entry, newLines } = appendJournalEntry(base, {
    branchId: payload.branchId,
    entryDate,
    description: `Loan Repayment to ${target.lenderName} (${target.referenceNo})`,
    referenceType: 'loans',
    lines: [
      { accountId: loanAcc.id, description: `Loan principal repaid`, debit: amount, credit: 0 },
      { accountId: cashBankAcc.id, description: `Paid to ${target.lenderName}`, debit: 0, credit: amount },
    ],
  });

  const nextRepaid = roundMoney(Number(target.repaidAmount) + amount);
  const nextDue = roundMoney(Math.max(0, Number(target.principalAmount) - nextRepaid));

  return appendDemoAuditLog(
    {
      ...base,
      accounts: nextAccounts,
      businessLoans: (base.businessLoans || []).map((l) =>
        l.id === target.id
          ? {
              ...l,
              repaidAmount: nextRepaid.toFixed(2),
              balanceDue: nextDue.toFixed(2),
              status: nextDue <= 0.01 ? 'settled' : 'open',
            }
          : l
      ),
      transactions: [
        {
          id: makeId('txn'),
          branchId: payload.branchId,
          accountId: cashBankAcc.id,
          referenceNo: refNo,
          transactionDate: `${entryDate}T12:00:00.000Z`,
          direction: 'outflow',
          paymentChannel: cashBankAcc.accountSubtype === 'bank' ? 'bank_transfer' : 'cash',
          amount: amount.toFixed(2),
          description: `Loan Repayment: ${target.lenderName}`,
          sourceModule: 'loans',
          staffName: base.me.profile.fullName,
          status: 'posted',
        },
        ...base.transactions,
      ],
      journalEntries: [entry, ...base.journalEntries],
      journalLines: [...newLines, ...base.journalLines],
    },
    'business_loans',
    'REPAY',
    target.id,
    { repaid: amount, nextDue }
  );
}

export function applyDemoTransfer(
  ws: WorkspacePayload,
  payload: {
    branchId: string;
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    transferChannel: 'cash' | 'bank_transfer' | 'pos' | 'internal';
  }
): WorkspacePayload {
  const base = normalizeWorkspaceExtended(ws);
  const amount = roundMoney(payload.amount);
  if (amount <= 0) throw new Error('Transfer amount must be greater than zero.');
  if (payload.fromAccountId === payload.toAccountId) {
    throw new Error('Select two different accounts for transfer.');
  }
  const fromAcc = base.accounts.find((a) => a.id === payload.fromAccountId);
  const toAcc = base.accounts.find((a) => a.id === payload.toAccountId);
  if (!fromAcc || !toAcc) throw new Error('Account not found.');

  const refNo = `TRF-${Date.now().toString(36).toUpperCase()}`;
  const today = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();

  const { nextAccounts, entry, newLines } = appendJournalEntry(base, {
    branchId: payload.branchId,
    entryDate: today,
    description: `Internal Transfer: ${fromAcc.nameEn} -> ${toAcc.nameEn} (${refNo})`,
    referenceType: 'transfer',
    lines: [
      { accountId: toAcc.id, description: `Transfer in from ${fromAcc.nameEn}`, debit: amount, credit: 0 },
      { accountId: fromAcc.id, description: `Transfer out to ${toAcc.nameEn}`, debit: 0, credit: amount },
    ],
  });

  return appendDemoAuditLog(
    {
      ...base,
      accounts: nextAccounts,
      transfers: [
        {
          id: makeId('trf'),
          referenceNo: refNo,
          fromAccountId: fromAcc.id,
          toAccountId: toAcc.id,
          amount: amount.toFixed(2),
          transferChannel: payload.transferChannel,
          transferDate: nowIso,
        },
        ...base.transfers,
      ],
      transactions: [
        {
          id: makeId('txn'),
          branchId: payload.branchId,
          accountId: toAcc.id,
          referenceNo: `${refNo}-IN`,
          transactionDate: nowIso,
          direction: 'inflow',
          paymentChannel: payload.transferChannel,
          amount: amount.toFixed(2),
          description: `Transfer In from ${fromAcc.nameEn}`,
          sourceModule: 'transfer',
          staffName: base.me.profile.fullName,
          status: 'posted',
        },
        {
          id: makeId('txn'),
          branchId: payload.branchId,
          accountId: fromAcc.id,
          referenceNo: `${refNo}-OUT`,
          transactionDate: nowIso,
          direction: 'outflow',
          paymentChannel: payload.transferChannel,
          amount: amount.toFixed(2),
          description: `Transfer Out to ${toAcc.nameEn}`,
          sourceModule: 'transfer',
          staffName: base.me.profile.fullName,
          status: 'posted',
        },
        ...base.transactions,
      ],
      journalEntries: [entry, ...base.journalEntries],
      journalLines: [...newLines, ...base.journalLines],
    },
    'transfers',
    'INSERT',
    refNo,
    { from: fromAcc.code, to: toAcc.code, amount }
  );
}

export function applyDemoSavingsTxn(
  ws: WorkspacePayload,
  payload: {
    branchId: string;
    savingsAccountId: string;
    counterAccountId: string;
    txnType: 'deposit' | 'withdrawal';
    amount: number;
  }
): WorkspacePayload {
  const base = normalizeWorkspaceExtended(ws);
  const amount = roundMoney(payload.amount);
  if (amount <= 0) throw new Error('Savings amount must be greater than zero.');
  const savLedger = base.accounts.find((a) => a.accountSubtype === 'savings');
  const counterAcc = base.accounts.find((a) => a.id === payload.counterAccountId);
  if (!savLedger || !counterAcc) throw new Error('Missing savings or counter account.');

  const refNo = `SAV-${Date.now().toString(36).toUpperCase()}`;
  const today = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();
  const isDeposit = payload.txnType === 'deposit';

  const { nextAccounts, entry, newLines } = appendJournalEntry(base, {
    branchId: payload.branchId,
    entryDate: today,
    description: `Savings ${payload.txnType} (${refNo})`,
    referenceType: 'savings',
    lines: isDeposit
      ? [
          { accountId: savLedger.id, description: `Deposit to savings`, debit: amount, credit: 0 },
          { accountId: counterAcc.id, description: `Transfer from ${counterAcc.nameEn}`, debit: 0, credit: amount },
        ]
      : [
          { accountId: counterAcc.id, description: `Withdraw to ${counterAcc.nameEn}`, debit: amount, credit: 0 },
          { accountId: savLedger.id, description: `Withdraw from savings`, debit: 0, credit: amount },
        ],
  });

  return {
    ...base,
    accounts: nextAccounts,
    savingsAccounts: base.savingsAccounts.map((sa) =>
      sa.id === payload.savingsAccountId
        ? {
            ...sa,
            currentBalance: roundMoney(
              Number(sa.currentBalance) + (isDeposit ? amount : -amount)
            ).toFixed(2),
          }
        : sa
    ),
    savingsTransactions: [
      {
        id: makeId('stx'),
        savingsAccountId: payload.savingsAccountId,
        referenceNo: refNo,
        txnType: payload.txnType,
        amount: amount.toFixed(2),
        txnDate: today,
      },
      ...base.savingsTransactions,
    ],
    transactions: [
      {
        id: makeId('txn'),
        branchId: payload.branchId,
        accountId: counterAcc.id,
        referenceNo: refNo,
        transactionDate: nowIso,
        direction: isDeposit ? 'outflow' : 'inflow',
        paymentChannel: counterAcc.accountSubtype === 'bank' ? 'bank_transfer' : 'cash',
        amount: amount.toFixed(2),
        description: `Savings ${payload.txnType} (${refNo})`,
        sourceModule: 'savings',
        staffName: base.me.profile.fullName,
        status: 'posted',
      },
      ...base.transactions,
    ],
    journalEntries: [entry, ...base.journalEntries],
    journalLines: [...newLines, ...base.journalLines],
  };
}

export function applyDemoCapitalEntry(
  ws: WorkspacePayload,
  payload: {
    branchId: string;
    shareholderId?: string | null;
    entryType: 'initial_capital' | 'additional_capital' | 'owner_withdrawal' | 'profit_distribution';
    amount: number;
    notes: string;
    capitalAccId: string;
    cashOrBankAccId: string;
  }
): WorkspacePayload {
  const base = normalizeWorkspaceExtended(ws);
  const amount = roundMoney(payload.amount);
  if (amount <= 0) throw new Error('Capital amount must be greater than zero.');
  const isInflow =
    payload.entryType === 'initial_capital' || payload.entryType === 'additional_capital';
  const refNo = `CAP-${Date.now().toString(36).toUpperCase()}`;
  const today = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();

  const { nextAccounts, entry, newLines } = appendJournalEntry(base, {
    branchId: payload.branchId,
    entryDate: today,
    description: `Capital ${payload.entryType} (${refNo})`,
    referenceType: 'capital',
    lines: isInflow
      ? [
          { accountId: payload.cashOrBankAccId, description: `Capital received ${refNo}`, debit: amount, credit: 0 },
          { accountId: payload.capitalAccId, description: `${payload.entryType}`, debit: 0, credit: amount },
        ]
      : [
          { accountId: payload.capitalAccId, description: `${payload.entryType}`, debit: amount, credit: 0 },
          { accountId: payload.cashOrBankAccId, description: `Capital payout ${refNo}`, debit: 0, credit: amount },
        ],
  });

  return appendDemoAuditLog(
    {
      ...base,
      accounts: nextAccounts,
      investments: [
        {
          id: makeId('invst'),
          branchId: payload.branchId,
          shareholderId: payload.shareholderId || null,
          referenceNo: refNo,
          entryType: payload.entryType,
          amount: amount.toFixed(2),
          entryDate: today,
          notes: payload.notes || null,
        },
        ...base.investments,
      ],
      transactions: [
        {
          id: makeId('txn'),
          branchId: payload.branchId,
          accountId: payload.cashOrBankAccId,
          referenceNo: refNo,
          transactionDate: nowIso,
          direction: isInflow ? 'inflow' : 'outflow',
          paymentChannel: 'bank_transfer',
          amount: amount.toFixed(2),
          description: `Capital (${payload.entryType}): ${payload.notes || refNo}`,
          sourceModule: 'capital',
          staffName: base.me.profile.fullName,
          status: 'posted',
        },
        ...base.transactions,
      ],
      journalEntries: [entry, ...base.journalEntries],
      journalLines: [...newLines, ...base.journalLines],
    },
    'investments',
    'INSERT',
    refNo,
    { entryType: payload.entryType, amount }
  );
}

export function applyDemoCollectReceivable(
  ws: WorkspacePayload,
  payload: {
    branchId: string;
    receivableId: string;
    amount: number;
    paymentChannel: 'cash' | 'bank_transfer' | 'pos';
  }
): WorkspacePayload {
  const base = normalizeWorkspaceExtended(ws);
  const amount = roundMoney(payload.amount);
  const target = base.receivables.find((r) => r.id === payload.receivableId);
  if (!target || amount <= 0) return base;
  const sub =
    payload.paymentChannel === 'pos'
      ? 'pos'
      : payload.paymentChannel === 'bank_transfer'
      ? 'bank'
      : 'cash';
  const payAcc = base.accounts.find((a) => a.accountSubtype === sub);
  const arAcc = base.accounts.find((a) => a.accountSubtype === 'receivables');
  if (!payAcc || !arAcc) return base;

  const refNo = `RCV-${Date.now().toString(36).toUpperCase()}`;
  const today = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();

  const { nextAccounts, entry, newLines } = appendJournalEntry(base, {
    branchId: payload.branchId,
    entryDate: today,
    description: `Receivable Collection ${target.referenceNo} (${refNo})`,
    referenceType: 'receivables',
    lines: [
      { accountId: payAcc.id, description: `Customer debt collected`, debit: amount, credit: 0 },
      { accountId: arAcc.id, description: `AR settled (${target.referenceNo})`, debit: 0, credit: amount },
    ],
  });

  return {
    ...base,
    accounts: nextAccounts,
    receivables: base.receivables.map((r) =>
      r.id === payload.receivableId
        ? {
            ...r,
            collectedAmount: roundMoney(Number(r.collectedAmount) + amount).toFixed(2),
            balanceDue: Math.max(0, roundMoney(Number(r.balanceDue) - amount)).toFixed(2),
            status: Number(r.balanceDue) - amount <= 0 ? 'settled' : 'partial',
          }
        : r
    ),
    transactions: [
      {
        id: makeId('txn'),
        branchId: payload.branchId,
        accountId: payAcc.id,
        referenceNo: refNo,
        transactionDate: nowIso,
        direction: 'inflow',
        paymentChannel: payload.paymentChannel,
        amount: amount.toFixed(2),
        description: `Receivable Collected (${target.referenceNo})`,
        sourceModule: 'receivables',
        staffName: base.me.profile.fullName,
        status: 'posted',
      },
      ...base.transactions,
    ],
    journalEntries: [entry, ...base.journalEntries],
    journalLines: [...newLines, ...base.journalLines],
  };
}

export function applyDemoPayPayable(
  ws: WorkspacePayload,
  payload: {
    branchId: string;
    payableId: string;
    amount: number;
    paymentChannel: 'cash' | 'bank_transfer';
  }
): WorkspacePayload {
  const base = normalizeWorkspaceExtended(ws);
  const amount = roundMoney(payload.amount);
  const target = base.payables.find((p) => p.id === payload.payableId);
  if (!target || amount <= 0) return base;
  const payAcc = base.accounts.find(
    (a) => a.accountSubtype === (payload.paymentChannel === 'bank_transfer' ? 'bank' : 'cash')
  );
  const apAcc = base.accounts.find((a) => a.accountSubtype === 'payables');
  if (!payAcc || !apAcc) return base;

  const refNo = `PAYB-${Date.now().toString(36).toUpperCase()}`;
  const today = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();

  const { nextAccounts, entry, newLines } = appendJournalEntry(base, {
    branchId: payload.branchId,
    entryDate: today,
    description: `Supplier Payment ${target.referenceNo} (${refNo})`,
    referenceType: 'payables',
    lines: [
      { accountId: apAcc.id, description: `AP settled (${target.referenceNo})`, debit: amount, credit: 0 },
      { accountId: payAcc.id, description: `Paid via ${payload.paymentChannel}`, debit: 0, credit: amount },
    ],
  });

  return {
    ...base,
    accounts: nextAccounts,
    payables: base.payables.map((pay) =>
      pay.id === payload.payableId
        ? {
            ...pay,
            paidAmount: roundMoney(Number(pay.paidAmount) + amount).toFixed(2),
            balanceDue: Math.max(0, roundMoney(Number(pay.balanceDue) - amount)).toFixed(2),
            status: Number(pay.balanceDue) - amount <= 0 ? 'settled' : 'partial',
          }
        : pay
    ),
    transactions: [
      {
        id: makeId('txn'),
        branchId: payload.branchId,
        accountId: payAcc.id,
        referenceNo: refNo,
        transactionDate: nowIso,
        direction: 'outflow',
        paymentChannel: payload.paymentChannel,
        amount: amount.toFixed(2),
        description: `Supplier Paid (${target.referenceNo})`,
        sourceModule: 'payables',
        staffName: base.me.profile.fullName,
        status: 'posted',
      },
      ...base.transactions,
    ],
    journalEntries: [entry, ...base.journalEntries],
    journalLines: [...newLines, ...base.journalLines],
  };
}
