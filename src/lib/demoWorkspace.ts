import {
  buildPurchaseJournalLines,
  buildSaleJournalLines,
  computeAccountBalanceDelta,
  computeClosingVariance,
  roundMoney,
  validateJournalLines,
} from './accounting';
import { evaluateBankChargeRules } from './bankCharges';
import type { ProductRecord, WorkspacePayload } from '../types/erp';

const DEMO_BRANCH_HQ = '11111111-1111-4111-8111-111111111101';
const DEMO_BRANCH_ABJ = '11111111-1111-4111-8111-111111111102';
const ROLE_OWNER_ID = '22222222-2222-4222-8222-222222222201';
const ROLE_CASHIER_ID = '22222222-2222-4222-8222-222222222202';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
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
    accounts: [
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
    ],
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
