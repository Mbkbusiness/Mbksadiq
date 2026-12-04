import type { SupabaseClient, User } from '@supabase/supabase-js';
import type {
  AuditLogRecord,
  BankCharge,
  BankChargeRule,
  BankReconciliationRecord,
  BankStatementRecord,
  Branch,
  BusinessInvestmentRecord,
  BusinessInvestmentTxnRecord,
  BusinessLoanRecord,
  BusinessSettings,
  CategoryRecord,
  CustomerRecord,
  DailyClosingRecord,
  ExpenseRecord,
  FixedAssetRecord,
  FxConversionRecord,
  InventoryRecord,
  InvestmentRecord,
  JournalEntryRecord,
  JournalLineRecord,
  LedgerAccount,
  PayableRecord,
  PayrollRunRecord,
  PermissionRecord,
  ProductRecord,
  PurchaseRecord,
  ReceivableRecord,
  RefundRecord,
  Role,
  RolePermissionRecord,
  SaleRecord,
  SavingsAccountRecord,
  SavingsTxnRecord,
  ShareholderRecord,
  StaffProfile,
  StaffShiftRecord,
  StockMovementRecord,
  SupplierRecord,
  TransactionRecord,
  TransferRecord,
  WorkspacePayload,
} from '../types/erp';
import { roundMoney, validateJournalLines } from './accounting';
import { EXTENDED_SYSTEM_ACCOUNTS, ensureExtendedAccounts } from './demoWorkspace';

const EXTENDED_SUBLEDGER_KEY = 'mbksadiq_extended_subledgers_v1';

export interface ExtendedSubledgers {
  businessInvestments: BusinessInvestmentRecord[];
  businessInvestmentTxns: BusinessInvestmentTxnRecord[];
  fxConversions: FxConversionRecord[];
  fixedAssets: FixedAssetRecord[];
  payrollRuns: PayrollRunRecord[];
  businessLoans: BusinessLoanRecord[];
}

export function loadExtendedSubledgers(scopeKey = 'default'): ExtendedSubledgers {
  const empty: ExtendedSubledgers = {
    businessInvestments: [],
    businessInvestmentTxns: [],
    fxConversions: [],
    fixedAssets: [],
    payrollRuns: [],
    businessLoans: [],
  };
  try {
    const raw = localStorage.getItem(`${EXTENDED_SUBLEDGER_KEY}_${scopeKey}`);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    return {
      businessInvestments: parsed.businessInvestments || [],
      businessInvestmentTxns: parsed.businessInvestmentTxns || [],
      fxConversions: parsed.fxConversions || [],
      fixedAssets: parsed.fixedAssets || [],
      payrollRuns: parsed.payrollRuns || [],
      businessLoans: parsed.businessLoans || [],
    };
  } catch {
    return empty;
  }
}

export function saveExtendedSubledgers(scopeKey: string, data: ExtendedSubledgers): void {
  try {
    localStorage.setItem(`${EXTENDED_SUBLEDGER_KEY}_${scopeKey}`, JSON.stringify(data));
  } catch {
    // ignore
  }
}

export function extractExtendedSubledgers(ws: WorkspacePayload): ExtendedSubledgers {
  return {
    businessInvestments: ws.businessInvestments || [],
    businessInvestmentTxns: ws.businessInvestmentTxns || [],
    fxConversions: ws.fxConversions || [],
    fixedAssets: ws.fixedAssets || [],
    payrollRuns: ws.payrollRuns || [],
    businessLoans: ws.businessLoans || [],
  };
}

export async function resolveSupabaseAccountMap(
  client: SupabaseClient,
  accounts: LedgerAccount[]
): Promise<Map<string, string>> {
  const idMap = new Map<string, string>();
  for (const acc of accounts) {
    if (!acc.id.startsWith('acc-')) {
      idMap.set(acc.id, acc.id);
      continue;
    }
    const sys = EXTENDED_SYSTEM_ACCOUNTS.find((s) => s.id === acc.id || s.code === acc.code);
    if (!sys) continue;
    const { data: existing } = await client
      .from('accounts')
      .select('id')
      .eq('code', sys.code)
      .maybeSingle();
    if (existing?.id) {
      idMap.set(acc.id, existing.id);
      continue;
    }
    const { data: inserted } = await client
      .from('accounts')
      .insert({
        code: sys.code,
        name_en: sys.nameEn,
        name_ha: sys.nameHa,
        account_type: sys.accountType,
        account_subtype: sys.accountSubtype,
        normal_balance: sys.normalBalance,
        current_balance: 0,
        is_system: true,
        is_active: true,
      })
      .select('id')
      .maybeSingle();
    if (inserted?.id) {
      idMap.set(acc.id, inserted.id);
    }
  }
  return idMap;
}

function genRef(prefix: string): string {
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}-${stamp}-${rand}`;
}

function mapBranch(r: Record<string, any>): Branch {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    city: r.city ?? null,
    state: r.state ?? null,
    phone: r.phone ?? null,
    isHeadOffice: Boolean(r.is_head_office),
    isActive: r.is_active !== false,
  };
}

function mapRole(r: Record<string, any>): Role {
  return {
    id: r.id,
    code: r.code,
    nameEn: r.name_en,
    nameHa: r.name_ha,
  };
}

function mapProfile(r: Record<string, any>): StaffProfile {
  return {
    id: r.id,
    userUid: r.id,
    fullName: r.full_name || r.email || 'Staff',
    email: r.email ?? null,
    phone: r.phone ?? null,
    pin: r.pin ?? null,
    salary: r.salary !== undefined && r.salary !== null ? String(r.salary) : null,
    roleId: r.role_id,
    branchId: r.branch_id ?? null,
    preferredLanguage:
      r.preferred_language === 'en' ? 'en' : r.preferred_language === 'ar' ? 'ar' : 'ha',
    employmentStatus: r.employment_status || 'active',
    isActive: r.is_active !== false,
  };
}

function mapSettings(r: Record<string, any>): BusinessSettings {
  return {
    id: r.id,
    businessName: r.business_name || 'MBKSADIQ BUSINESS PRO',
    ownerName: r.owner_name || 'MBKSADIQ',
    address: r.address ?? null,
    phone: r.phone ?? null,
    currencyCode: r.currency_code || 'NGN',
    currencySymbol: r.currency_symbol || '₦',
    dateFormat: r.date_format || 'YYYY-MM-DD',
    defaultLanguage:
      r.default_language === 'en' ? 'en' : r.default_language === 'ar' ? 'ar' : 'ha',
    taxEnabled: r.tax_enabled !== false,
    vatRate: String(r.vat_rate ?? '7.5'),
    receiptHeader: r.receipt_header ?? null,
    receiptFooter: r.receipt_footer ?? null,
    receiptPaperSize: (r.receipt_paper_size || '80mm') as '58mm' | '80mm' | 'A4',
    allowNegativeStock: Boolean(r.allow_negative_stock),
    autoDeductBankCharges: r.auto_deduct_bank_charges !== false,
  };
}

function mapAccount(r: Record<string, any>): LedgerAccount {
  return {
    id: r.id,
    branchId: r.branch_id ?? null,
    code: r.code,
    nameEn: r.name_en,
    nameHa: r.name_ha,
    accountType: r.account_type,
    accountSubtype: r.account_subtype,
    bankName: r.bank_name ?? null,
    accountNumber: r.account_number ?? null,
    posProvider: r.pos_provider ?? null,
    normalBalance: r.normal_balance === 'credit' ? 'credit' : 'debit',
    currentBalance: String(r.current_balance ?? '0'),
    isSystem: Boolean(r.is_system),
    isActive: r.is_active !== false,
  };
}

function mapRule(r: Record<string, any>): BankChargeRule {
  return {
    id: r.id,
    branchId: r.branch_id ?? null,
    ruleCode: r.rule_code,
    ruleNameEn: r.rule_name_en,
    ruleNameHa: r.rule_name_ha,
    chargeCategory: r.charge_category,
    appliesToChannel: r.applies_to_channel,
    appliesDirection: r.applies_direction || 'both',
    calculationType: (r.calculation_type || 'flat') as 'flat' | 'percentage' | 'hybrid',
    flatAmount: String(r.flat_amount ?? '0'),
    percentageRate: String(r.percentage_rate ?? '0'),
    applyVat: Boolean(r.apply_vat),
    vatRate: String(r.vat_rate ?? '7.5'),
    minAmount: String(r.min_amount ?? '0'),
    maxAmount: r.max_amount !== null && r.max_amount !== undefined ? String(r.max_amount) : null,
    minCharge: String(r.min_charge ?? '0'),
    maxCharge: r.max_charge !== null && r.max_charge !== undefined ? String(r.max_charge) : null,
    effectiveFrom: r.effective_from,
    effectiveTo: r.effective_to ?? null,
    isActive: r.is_active !== false,
  };
}

function mapBankCharge(r: Record<string, any>): BankCharge {
  return {
    id: r.id,
    branchId: r.branch_id,
    transactionId: r.transaction_id,
    ruleId: r.rule_id,
    accountId: r.account_id,
    journalEntryId: r.journal_entry_id ?? null,
    chargeReference: r.charge_reference,
    chargeCategory: r.charge_category,
    baseAmount: String(r.base_amount ?? '0'),
    chargeAmount: String(r.charge_amount ?? '0'),
    vatAmount: String(r.vat_amount ?? '0'),
    totalCharge: String(r.total_charge ?? '0'),
    chargedAt: r.charged_at,
    notes: r.notes ?? null,
  };
}

function mapTransaction(r: Record<string, any>): TransactionRecord {
  return {
    id: r.id,
    branchId: r.branch_id,
    accountId: r.account_id,
    referenceNo: r.reference_no,
    transactionDate: r.transaction_date,
    direction: r.direction,
    paymentChannel: r.payment_channel,
    amount: String(r.amount ?? '0'),
    description: r.description,
    sourceModule: r.source_module ?? null,
    status: r.status,
  };
}

function mapJournalEntry(r: Record<string, any>): JournalEntryRecord {
  return {
    id: r.id,
    branchId: r.branch_id,
    entryNumber: r.entry_number,
    entryDate: r.entry_date,
    description: r.description,
    referenceType: r.reference_type,
    status: r.status,
    createdAt: r.created_at,
  };
}

function mapJournalLine(r: Record<string, any>): JournalLineRecord {
  return {
    id: r.id,
    journalEntryId: r.journal_entry_id,
    accountId: r.account_id,
    lineNo: Number(r.line_no ?? 1),
    description: r.description ?? null,
    debit: String(r.debit ?? '0'),
    credit: String(r.credit ?? '0'),
  };
}

function mapCategory(r: Record<string, any>): CategoryRecord {
  return { id: r.id, nameEn: r.name_en, nameHa: r.name_ha };
}

function mapProduct(r: Record<string, any>): ProductRecord {
  return {
    id: r.id,
    categoryId: r.category_id ?? null,
    sku: r.sku,
    barcode: r.barcode ?? null,
    nameEn: r.name_en,
    nameHa: r.name_ha ?? null,
    description: r.description ?? null,
    unit: r.unit || 'pcs',
    costPrice: String(r.cost_price ?? '0'),
    sellingPrice: String(r.selling_price ?? '0'),
    wholesalePrice:
      r.wholesale_price !== null && r.wholesale_price !== undefined
        ? String(r.wholesale_price)
        : null,
    taxRate: String(r.tax_rate ?? '0'),
    reorderLevel: String(r.reorder_level ?? '5'),
    expiryDate: r.expiry_date ?? null,
    trackInventory: r.track_inventory !== false,
    isActive: r.is_active !== false,
  };
}

function mapInventory(r: Record<string, any>): InventoryRecord {
  return {
    id: r.id,
    branchId: r.branch_id,
    productId: r.product_id,
    quantityOnHand: String(r.quantity_on_hand ?? '0'),
    damagedQuantity: String(r.damaged_quantity ?? '0'),
    averageCost: String(r.average_cost ?? '0'),
  };
}

function mapStockMovement(r: Record<string, any>): StockMovementRecord {
  return {
    id: r.id,
    branchId: r.branch_id,
    productId: r.product_id,
    movementType: r.movement_type || 'adjustment',
    quantityChange: String(r.quantity_change ?? r.quantity ?? '0'),
    previousQty: String(r.previous_qty ?? '0'),
    newQty: String(r.new_qty ?? '0'),
    referenceNo: r.reference_no ?? null,
    notes: r.notes ?? null,
    createdAt: r.created_at || new Date().toISOString(),
  };
}

function mapCustomer(r: Record<string, any>): CustomerRecord {
  return {
    id: r.id,
    customerCode: r.customer_code,
    fullName: r.full_name,
    phone: r.phone ?? null,
    email: r.email ?? null,
    address: r.address ?? null,
    creditLimit: String(r.credit_limit ?? '0'),
    currentDebt: String(r.current_debt ?? '0'),
  };
}

function mapSupplier(r: Record<string, any>): SupplierRecord {
  return {
    id: r.id,
    supplierCode: r.supplier_code,
    name: r.name,
    phone: r.phone ?? null,
    email: r.email ?? null,
    address: r.address ?? null,
    currentBalance: String(r.current_balance ?? '0'),
  };
}

function mapSale(r: Record<string, any>, paymentChannelBySaleId: Map<string, string>): SaleRecord {
  return {
    id: r.id,
    branchId: r.branch_id,
    customerId: r.customer_id ?? null,
    invoiceNo: r.invoice_no,
    saleDate: r.sale_date,
    saleType: r.sale_type || 'retail',
    paymentChannel:
      r.payment_channel ||
      paymentChannelBySaleId.get(r.id) ||
      (r.sale_type === 'credit' ? 'credit' : 'cash'),
    subtotal: String(r.subtotal ?? '0'),
    discountAmount: String(r.discount_amount ?? '0'),
    taxAmount: String(r.tax_amount ?? '0'),
    totalAmount: String(r.total_amount ?? '0'),
    amountPaid: String(r.amount_paid ?? '0'),
    paymentStatus: r.payment_status || 'paid',
  };
}

function mapPurchase(r: Record<string, any>): PurchaseRecord {
  return {
    id: r.id,
    branchId: r.branch_id,
    supplierId: r.supplier_id,
    purchaseNo: r.purchase_no || r.invoice_no || genRef('PUR'),
    purchaseDate: r.purchase_date || r.created_at,
    paymentChannel: r.payment_channel || 'cash',
    transportCost: String(r.transport_cost ?? '0'),
    otherCost: String(r.other_cost ?? '0'),
    totalAmount: String(r.total_amount ?? '0'),
    amountPaid: String(r.amount_paid ?? '0'),
    paymentStatus: r.payment_status || 'paid',
  };
}

function mapRefund(r: Record<string, any>): RefundRecord {
  return {
    id: r.id,
    branchId: r.branch_id,
    saleId: r.sale_id,
    refundNo: r.refund_no || genRef('REF'),
    refundDate: r.refund_date || r.created_at,
    refundAmount: String(r.refund_amount ?? '0'),
    paymentChannel: r.payment_channel || 'cash',
    stockCondition: r.stock_condition === 'damaged' ? 'damaged' : 'good',
    reason: r.reason || '-',
    status: r.status || 'completed',
  };
}

function mapReceivable(r: Record<string, any>): ReceivableRecord {
  return {
    id: r.id,
    branchId: r.branch_id,
    customerId: r.customer_id,
    referenceNo: r.reference_no,
    originalAmount: String(r.original_amount ?? '0'),
    collectedAmount: String(r.collected_amount ?? '0'),
    balanceDue: String(r.balance_due ?? '0'),
    dueDate: r.due_date ?? null,
    status: r.status || 'open',
  };
}

function mapPayable(r: Record<string, any>): PayableRecord {
  return {
    id: r.id,
    branchId: r.branch_id,
    supplierId: r.supplier_id,
    referenceNo: r.reference_no,
    originalAmount: String(r.original_amount ?? '0'),
    paidAmount: String(r.paid_amount ?? '0'),
    balanceDue: String(r.balance_due ?? '0'),
    dueDate: r.due_date ?? null,
    status: r.status || 'open',
  };
}

function mapSavingsAccount(r: Record<string, any>): SavingsAccountRecord {
  return {
    id: r.id,
    branchId: r.branch_id,
    ledgerAccountId: r.ledger_account_id,
    accountCode: r.account_code,
    title: r.title,
    bankName: r.bank_name ?? null,
    accountNumber: r.account_number ?? null,
    purpose: r.purpose ?? null,
    targetAmount:
      r.target_amount !== null && r.target_amount !== undefined ? String(r.target_amount) : null,
    currentBalance: String(r.current_balance ?? '0'),
  };
}

function mapSavingsTxn(r: Record<string, any>): SavingsTxnRecord {
  return {
    id: r.id,
    savingsAccountId: r.savings_account_id ?? null,
    referenceNo: r.reference_no,
    txnType: r.txn_type,
    amount: String(r.amount ?? '0'),
    txnDate: r.txn_date,
    notes: r.notes ?? null,
  };
}

function mapTransfer(r: Record<string, any>): TransferRecord {
  return {
    id: r.id,
    referenceNo: r.reference_no,
    fromAccountId: r.from_account_id,
    toAccountId: r.to_account_id,
    amount: String(r.amount ?? '0'),
    transferChannel: r.transfer_channel || 'internal',
    transferDate: r.transfer_date,
    notes: r.notes ?? null,
  };
}

function mapExpense(r: Record<string, any>): ExpenseRecord {
  const notes = String(r.notes || '');
  const paidByMatch = notes.match(/PaidBy:\s*([^|\]]+)/);
  const receiptMatch = notes.match(/Ref:\s*([^|\]]+)/);
  const renewalMatch = notes.match(/Renewal:\s*([^|\]]+)/);
  return {
    id: r.id,
    branchId: r.branch_id ?? null,
    expenseNo: r.expense_no,
    category: r.category,
    title: r.title,
    amount: String(r.amount ?? '0'),
    paymentChannel: r.payment_channel,
    expenseDate: r.expense_date,
    vendorName: r.vendor_name ?? null,
    paidBy: paidByMatch ? paidByMatch[1].trim() : null,
    receiptRef: receiptMatch ? receiptMatch[1].trim() : null,
    renewalDate: renewalMatch ? renewalMatch[1].trim() : null,
  };
}

function mapDailyClosing(r: Record<string, any>): DailyClosingRecord {
  return {
    id: r.id,
    branchId: r.branch_id,
    closingDate: r.closing_date,
    openingCash: String(r.opening_cash ?? '0'),
    totalSales: String(r.total_sales ?? '0'),
    cashSales: String(r.cash_sales ?? '0'),
    posSales: String(r.pos_sales ?? '0'),
    transferSales: String(r.transfer_sales ?? '0'),
    totalExpenses: String(r.total_expenses ?? '0'),
    totalBankCharges: String(r.total_bank_charges ?? '0'),
    expectedCashInDrawer: String(r.expected_cash_in_drawer ?? '0'),
    actualCashCounted: String(r.actual_cash_counted ?? '0'),
    cashVariance: String(r.cash_variance ?? '0'),
    expectedBankBalance: String(r.expected_bank_balance ?? '0'),
    actualBankBalance: String(r.actual_bank_balance ?? '0'),
    status: r.status || 'submitted',
  };
}

function mapStaffShift(r: Record<string, any>): StaffShiftRecord {
  return {
    id: r.id,
    branchId: r.branch_id,
    staffId: r.staff_id || r.user_id,
    clockInAt: r.clock_in_at || r.created_at,
    clockOutAt: r.clock_out_at ?? null,
    openingCash: String(r.opening_cash ?? '0'),
    closingCash: r.closing_cash !== null && r.closing_cash !== undefined ? String(r.closing_cash) : null,
    variance: r.variance !== null && r.variance !== undefined ? String(r.variance) : null,
    status: r.status || (r.clock_out_at ? 'closed' : 'open'),
  };
}

function mapShareholder(r: Record<string, any>): ShareholderRecord {
  return {
    id: r.id,
    fullName: r.full_name,
    phone: r.phone ?? null,
    ownershipPct: String(r.ownership_pct ?? r.ownership_percentage ?? '0'),
    totalContributed: String(r.total_contributed ?? '0'),
    totalWithdrawn: String(r.total_withdrawn ?? '0'),
  };
}

function mapInvestment(r: Record<string, any>): InvestmentRecord {
  return {
    id: r.id,
    branchId: r.branch_id ?? null,
    shareholderId: r.shareholder_id ?? null,
    referenceNo: r.reference_no || genRef('CAP'),
    entryType: r.entry_type || 'additional_capital',
    amount: String(r.amount ?? '0'),
    entryDate: r.entry_date || r.created_at?.slice(0, 10) || new Date().toISOString().slice(0, 10),
    notes: r.notes ?? null,
  };
}

function mapBankStatement(r: Record<string, any>): BankStatementRecord {
  return {
    id: r.id,
    branchId: r.branch_id ?? null,
    accountId: r.account_id,
    statementDate: r.statement_date,
    referenceNo: r.reference_no || genRef('STMT'),
    description: r.description || '',
    direction: r.direction === 'outflow' ? 'outflow' : 'inflow',
    amount: String(r.amount ?? '0'),
    matchedTransactionId: r.matched_transaction_id ?? null,
    status: r.status || 'unmatched',
  };
}

function mapBankRecon(r: Record<string, any>): BankReconciliationRecord {
  return {
    id: r.id,
    branchId: r.branch_id ?? null,
    accountId: r.account_id,
    reconciledDate: r.reconciled_date || r.created_at?.slice(0, 10) || '',
    statementBalance: String(r.statement_balance ?? '0'),
    bookBalance: String(r.book_balance ?? '0'),
    discrepancy: String(r.discrepancy ?? '0'),
    status: r.status || 'reconciled',
  };
}

function mapAuditLog(r: Record<string, any>): AuditLogRecord {
  return {
    id: r.id,
    userUid: r.user_id ?? r.user_uid ?? null,
    tableName: r.table_name,
    recordId: r.record_id ?? null,
    action: r.action,
    oldData: r.old_data ?? null,
    newData: r.new_data ?? null,
    createdAt: r.created_at,
  };
}

async function safeSelect(
  query: PromiseLike<{ data: any[] | null; error: any }>
): Promise<any[]> {
  try {
    const { data, error } = await query;
    if (error) return [];
    return data ?? [];
  } catch {
    return [];
  }
}

export async function fetchSupabaseWorkspace(
  client: SupabaseClient,
  authUser: User,
  branchFilter?: string
): Promise<WorkspacePayload> {
  const branchId = branchFilter && branchFilter !== 'all' ? branchFilter : null;

  const [profileRes, rolesRows, permissionsRows, allRolePermRows, branchRows, settingsRows] =
    await Promise.all([
      client.from('profiles').select('*').eq('id', authUser.id).maybeSingle(),
      safeSelect(client.from('roles').select('*').order('code', { ascending: true })),
      safeSelect(client.from('permissions').select('*').order('code', { ascending: true })),
      safeSelect(client.from('role_permissions').select('*')),
      safeSelect(client.from('branches').select('*').order('created_at', { ascending: true })),
      safeSelect(client.from('settings').select('*').limit(1)),
    ]);

  if (profileRes.error) {
    throw new Error(profileRes.error.message);
  }

  let profileRow = profileRes.data;
  if (!profileRow) {
    const fallbackRole = rolesRows.find((r) => r.code === 'cashier') || rolesRows[0];
    if (fallbackRole) {
      const { data: inserted } = await client
        .from('profiles')
        .upsert({
          id: authUser.id,
          full_name:
            (authUser.user_metadata?.full_name as string) ||
            authUser.email?.split('@')[0] ||
            'Staff',
          email: authUser.email,
          role_id: fallbackRole.id,
          branch_id: branchRows[0]?.id ?? null,
          preferred_language: 'ha',
          is_active: true,
        })
        .select('*')
        .maybeSingle();
      profileRow = inserted;
    }
  }

  const mappedRoles = rolesRows.map(mapRole);
  const myProfile: StaffProfile = profileRow
    ? mapProfile(profileRow)
    : {
        id: authUser.id,
        userUid: authUser.id,
        fullName: authUser.email || 'User',
        email: authUser.email ?? null,
        roleId: mappedRoles[0]?.id || '',
        branchId: branchRows[0]?.id ?? null,
        preferredLanguage: 'ha',
        employmentStatus: 'active',
        isActive: true,
      };

  if (!myProfile.isActive) {
    throw new Error('Asusun ma’aikaci yana rufe (Account is inactive).');
  }

  const myRole: Role =
    mappedRoles.find((r) => r.id === myProfile.roleId) || {
      id: myProfile.roleId,
      code: 'staff',
      nameEn: 'Staff',
      nameHa: 'Ma’aikaci',
    };

  const mappedPermissions: PermissionRecord[] = permissionsRows.map((p: any) => ({
    id: p.id,
    code: p.code,
    nameEn: p.name_en || p.code,
    nameHa: p.name_ha || p.code,
  }));
  const mappedRolePerms: RolePermissionRecord[] = allRolePermRows.map((rp: any) => ({
    id: rp.id,
    roleId: rp.role_id,
    permissionId: rp.permission_id,
  }));

  const permIdToCode = new Map(mappedPermissions.map((p) => [p.id, p.code]));
  const permissionCodes = mappedRolePerms
    .filter((rp) => rp.roleId === myRole.id)
    .map((rp) => permIdToCode.get(rp.permissionId))
    .filter((c): c is string => Boolean(c));

  const qBranch = (table: string, orderCol?: string, asc = false, limit?: number) => {
    let q: any = client.from(table).select('*');
    if (branchId) q = q.eq('branch_id', branchId);
    if (orderCol) q = q.order(orderCol, { ascending: asc });
    if (limit) q = q.limit(limit);
    return safeSelect(q);
  };

  const [
    staffRows,
    accountRows,
    ruleRows,
    chargeRows,
    txnRows,
    jeRows,
    jlRows,
    categoryRows,
    productRows,
    inventoryRows,
    stockMoveRows,
    customerRows,
    supplierRows,
    saleRows,
    purchaseRows,
    refundRows,
    paymentRows,
    receivableRows,
    payableRows,
    savingsAccRows,
    savingsTxnRows,
    transferRows,
    expenseRows,
    closingRows,
    shiftRows,
    shareholderRows,
    investmentRows,
    stmtRows,
    reconRows,
    auditRows,
  ] = await Promise.all([
    safeSelect(client.from('profiles').select('*').order('full_name', { ascending: true })),
    safeSelect(client.from('accounts').select('*').order('code', { ascending: true })),
    safeSelect(
      client.from('bank_charge_rules').select('*').order('effective_from', { ascending: false })
    ),
    qBranch('bank_charges', 'charged_at', false, 150),
    qBranch('transactions', 'transaction_date', false, 200),
    qBranch('journal_entries', 'created_at', false, 120),
    safeSelect(
      client.from('journal_lines').select('*').order('line_no', { ascending: true }).limit(500)
    ),
    safeSelect(client.from('categories').select('*').order('name_en', { ascending: true })),
    safeSelect(client.from('products').select('*').order('name_en', { ascending: true })),
    qBranch('inventory'),
    qBranch('stock_movements', 'created_at', false, 150),
    safeSelect(client.from('customers').select('*').order('full_name', { ascending: true })),
    safeSelect(client.from('suppliers').select('*').order('name', { ascending: true })),
    qBranch('sales', 'sale_date', false, 150),
    qBranch('purchases', 'created_at', false, 100),
    qBranch('refunds', 'created_at', false, 80),
    qBranch('payments', 'payment_date', false, 150),
    qBranch('receivables', 'created_at', false),
    qBranch('payables', 'created_at', false),
    qBranch('savings_accounts'),
    qBranch('savings_transactions', 'txn_date', false, 80),
    qBranch('transfers', 'transfer_date', false, 80),
    qBranch('expenses', 'created_at', false, 150),
    qBranch('daily_closings', 'closing_date', false, 40),
    qBranch('staff_shifts', 'clock_in_at', false, 80),
    safeSelect(client.from('shareholders').select('*').order('full_name', { ascending: true })),
    safeSelect(client.from('investments').select('*').order('created_at', { ascending: false })),
    qBranch('bank_statements', 'statement_date', false, 120),
    qBranch('bank_reconciliations', 'created_at', false, 50),
    safeSelect(
      client.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(120)
    ),
  ]);

  const paymentChannelBySaleId = new Map<string, string>();
  for (const p of paymentRows) {
    if (p.sale_id && p.payment_channel) {
      paymentChannelBySaleId.set(p.sale_id, p.payment_channel);
    }
  }

  const extended = loadExtendedSubledgers(authUser.id);
  const accounts = ensureExtendedAccounts(accountRows.map(mapAccount));

  return {
    me: {
      profile: myProfile,
      role: myRole,
      permissionCodes,
    },
    branches: branchRows.map(mapBranch),
    roles: mappedRoles,
    permissions: mappedPermissions,
    rolePermissions: mappedRolePerms,
    staff: staffRows.map(mapProfile),
    settings: settingsRows[0] ? mapSettings(settingsRows[0]) : null,
    accounts,
    bankChargeRules: ruleRows.map(mapRule),
    bankCharges: chargeRows.map(mapBankCharge),
    transactions: txnRows.map(mapTransaction),
    journalEntries: jeRows.map(mapJournalEntry),
    journalLines: jlRows.map(mapJournalLine),
    categories: categoryRows.map(mapCategory),
    products: productRows.map(mapProduct),
    inventory: inventoryRows.map(mapInventory),
    stockMovements: stockMoveRows.map(mapStockMovement),
    customers: customerRows.map(mapCustomer),
    suppliers: supplierRows.map(mapSupplier),
    sales: saleRows.map((s) => mapSale(s, paymentChannelBySaleId)),
    purchases: purchaseRows.map(mapPurchase),
    refunds: refundRows.map(mapRefund),
    receivables: receivableRows.map(mapReceivable),
    payables: payableRows.map(mapPayable),
    savingsAccounts: savingsAccRows.map(mapSavingsAccount),
    savingsTransactions: savingsTxnRows.map(mapSavingsTxn),
    transfers: transferRows.map(mapTransfer),
    expenses: expenseRows.map(mapExpense),
    dailyClosings: closingRows.map(mapDailyClosing),
    staffShifts: shiftRows.map(mapStaffShift),
    shareholders: shareholderRows.map(mapShareholder),
    investments: investmentRows.map(mapInvestment),
    bankStatements: stmtRows.map(mapBankStatement),
    bankReconciliations: reconRows.map(mapBankRecon),
    auditLogs: auditRows.map(mapAuditLog),
    businessInvestments: extended.businessInvestments,
    businessInvestmentTxns: extended.businessInvestmentTxns,
    fxConversions: extended.fxConversions,
    fixedAssets: extended.fixedAssets,
    payrollRuns: extended.payrollRuns,
    businessLoans: extended.businessLoans,
  };
}

function isMissingRpcError(err: any): boolean {
  const msg = String(err?.message || '').toLowerCase();
  return (
    err?.code === 'PGRST202' ||
    err?.code === '42883' ||
    msg.includes('could not find the function')
  );
}

export async function rpcCreateSale(
  client: SupabaseClient,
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
    clientIdempotencyKey: string;
    deviceId: string;
    items: Array<{ productId: string; quantity: number; unitPrice: number }>;
  }
): Promise<{ invoiceNo: string; totalAmount: number }> {
  const effectiveChannel =
    payload.paymentChannel === 'split' && payload.splitDetails
      ? payload.splitDetails.electronicAmount >= payload.splitDetails.cashAmount
        ? payload.splitDetails.electronicChannel
        : 'cash'
      : payload.paymentChannel;

  const { data, error } = await client.rpc('rpc_create_sale', {
    p_branch_id: payload.branchId,
    p_customer_id: payload.customerId,
    p_sale_type: payload.saleType,
    p_payment_channel: effectiveChannel,
    p_discount_amount: payload.discountAmount,
    p_amount_paid: payload.amountPaid,
    p_items: payload.items.map((i) => ({
      product_id: i.productId,
      quantity: i.quantity,
      unit_price: i.unitPrice,
    })),
    p_notes:
      payload.paymentChannel === 'split' && payload.splitDetails
        ? `Split Payment: Cash=${payload.splitDetails.cashAmount}, ${payload.splitDetails.electronicChannel}=${payload.splitDetails.electronicAmount}`
        : null,
    p_device_id: payload.deviceId,
    p_client_idempotency_key: payload.clientIdempotencyKey,
  });

  if (error) {
    if (isMissingRpcError(error)) {
      throw new Error(
        'Ba a saka aikin rpc_create_sale a Supabase SQL Editor ba tukuna. Da fatan a gudanar da Phase 2 SQL RPCs a Supabase.'
      );
    }
    throw new Error(error.message);
  }

  const row = Array.isArray(data) ? data[0] : data;
  return {
    invoiceNo: row?.invoice_no || genRef('INV'),
    totalAmount: Number(row?.total_amount ?? payload.amountPaid),
  };
}

export async function rpcProcessRefund(
  client: SupabaseClient,
  payload: {
    branchId: string;
    saleId: string;
    refundAmount: number;
    paymentChannel: 'cash' | 'bank_transfer' | 'pos';
    stockCondition: 'good' | 'damaged';
    reason: string;
  }
): Promise<void> {
  const { error } = await client.rpc('rpc_process_refund', {
    p_branch_id: payload.branchId,
    p_sale_id: payload.saleId,
    p_refund_amount: roundMoney(payload.refundAmount),
    p_payment_channel: payload.paymentChannel,
    p_stock_condition: payload.stockCondition,
    p_reason: payload.reason,
    p_device_id: 'web-client',
    p_client_idempotency_key: genRef('REF'),
  });
  if (error) {
    if (isMissingRpcError(error)) {
      const { error: insErr } = await client.from('refunds').insert({
        branch_id: payload.branchId,
        sale_id: payload.saleId,
        refund_no: genRef('REF'),
        refund_amount: roundMoney(payload.refundAmount),
        payment_channel: payload.paymentChannel,
        stock_condition: payload.stockCondition,
        reason: payload.reason,
        status: 'completed',
      });
      if (insErr) throw new Error(insErr.message);
      return;
    }
    throw new Error(error.message);
  }
}

export async function createSupabaseProduct(
  client: SupabaseClient,
  payload: {
    branchId: string;
    categoryId?: string | null;
    sku: string;
    barcode?: string;
    nameEn: string;
    nameHa: string;
    unit?: string;
    costPrice: number;
    sellingPrice: number;
    wholesalePrice?: number;
    reorderLevel?: number;
    expiryDate?: string;
    initialStock: number;
  }
): Promise<void> {
  const { data: prod, error } = await client
    .from('products')
    .insert({
      category_id: payload.categoryId || null,
      sku: payload.sku.trim().toUpperCase(),
      barcode: payload.barcode?.trim() || null,
      name_en: payload.nameEn.trim(),
      name_ha: payload.nameHa.trim() || payload.nameEn.trim(),
      unit: payload.unit || 'pcs',
      cost_price: roundMoney(payload.costPrice),
      selling_price: roundMoney(payload.sellingPrice),
      wholesale_price: payload.wholesalePrice ? roundMoney(payload.wholesalePrice) : null,
      reorder_level: payload.reorderLevel ?? 5,
      expiry_date: payload.expiryDate || null,
      track_inventory: true,
      is_active: true,
    })
    .select('id')
    .single();

  if (error) throw new Error(error.message);

  if (prod?.id && payload.branchId) {
    const { error: invErr } = await client.from('inventory').upsert(
      {
        branch_id: payload.branchId,
        product_id: prod.id,
        quantity_on_hand: payload.initialStock,
        average_cost: roundMoney(payload.costPrice),
      },
      { onConflict: 'branch_id,product_id' }
    );
    if (invErr) throw new Error(invErr.message);
  }
}

export async function updateSupabaseProduct(
  client: SupabaseClient,
  productId: string,
  updates: {
    costPrice?: number;
    sellingPrice?: number;
    wholesalePrice?: number | null;
    reorderLevel?: number;
    expiryDate?: string | null;
    isActive?: boolean;
  }
): Promise<void> {
  const patch: Record<string, any> = {};
  if (updates.costPrice !== undefined) patch.cost_price = roundMoney(updates.costPrice);
  if (updates.sellingPrice !== undefined) patch.selling_price = roundMoney(updates.sellingPrice);
  if (updates.wholesalePrice !== undefined) {
    patch.wholesale_price = updates.wholesalePrice ? roundMoney(updates.wholesalePrice) : null;
  }
  if (updates.reorderLevel !== undefined) patch.reorder_level = updates.reorderLevel;
  if (updates.expiryDate !== undefined) patch.expiry_date = updates.expiryDate || null;
  if (updates.isActive !== undefined) patch.is_active = updates.isActive;
  const { error } = await client.from('products').update(patch).eq('id', productId);
  if (error) throw new Error(error.message);
}

export async function createSupabaseCategory(
  client: SupabaseClient,
  payload: { nameEn: string; nameHa: string }
): Promise<void> {
  const { error } = await client.from('categories').insert({
    name_en: payload.nameEn.trim(),
    name_ha: payload.nameHa.trim() || payload.nameEn.trim(),
  });
  if (error) throw new Error(error.message);
}

export async function adjustSupabaseStockCount(
  client: SupabaseClient,
  payload: {
    branchId: string;
    productId: string;
    countedQty: number;
    reason: string;
    currentQty: number;
    averageCost: number;
  }
): Promise<void> {
  const { error: invErr } = await client.from('inventory').upsert(
    {
      branch_id: payload.branchId,
      product_id: payload.productId,
      quantity_on_hand: payload.countedQty,
      average_cost: payload.averageCost,
    },
    { onConflict: 'branch_id,product_id' }
  );
  if (invErr) throw new Error(invErr.message);

  await client.from('stock_movements').insert({
    branch_id: payload.branchId,
    product_id: payload.productId,
    movement_type: 'stock_count',
    quantity_change: payload.countedQty - payload.currentQty,
    previous_qty: payload.currentQty,
    new_qty: payload.countedQty,
    reference_no: genRef('CNT'),
    notes: payload.reason,
  });
}

export async function transferSupabaseStock(
  client: SupabaseClient,
  payload: {
    fromBranchId: string;
    toBranchId: string;
    productId: string;
    quantity: number;
    fromQty: number;
    toQty: number;
    averageCost: number;
  }
): Promise<void> {
  if (payload.fromBranchId === payload.toBranchId) {
    throw new Error('Select two different branches for stock transfer.');
  }
  const ref = genRef('STR');
  const nextFrom = Math.max(0, payload.fromQty - payload.quantity);
  const nextTo = payload.toQty + payload.quantity;

  const { error: e1 } = await client.from('inventory').upsert(
    {
      branch_id: payload.fromBranchId,
      product_id: payload.productId,
      quantity_on_hand: nextFrom,
      average_cost: payload.averageCost,
    },
    { onConflict: 'branch_id,product_id' }
  );
  if (e1) throw new Error(e1.message);

  const { error: e2 } = await client.from('inventory').upsert(
    {
      branch_id: payload.toBranchId,
      product_id: payload.productId,
      quantity_on_hand: nextTo,
      average_cost: payload.averageCost,
    },
    { onConflict: 'branch_id,product_id' }
  );
  if (e2) throw new Error(e2.message);

  await client.from('stock_movements').insert([
    {
      branch_id: payload.fromBranchId,
      product_id: payload.productId,
      movement_type: 'transfer_out',
      quantity_change: -payload.quantity,
      previous_qty: payload.fromQty,
      new_qty: nextFrom,
      reference_no: ref,
      notes: 'Branch transfer out',
    },
    {
      branch_id: payload.toBranchId,
      product_id: payload.productId,
      movement_type: 'transfer_in',
      quantity_change: payload.quantity,
      previous_qty: payload.toQty,
      new_qty: nextTo,
      reference_no: ref,
      notes: 'Branch transfer in',
    },
  ]);
}

export async function rpcCreatePurchase(
  client: SupabaseClient,
  payload: {
    branchId: string;
    supplierId: string;
    paymentChannel: 'cash' | 'bank_transfer' | 'credit';
    transportCost?: number;
    otherCost?: number;
    amountPaid?: number;
    items: Array<{ productId: string; quantity: number; unitCost: number }>;
  }
): Promise<void> {
  const goods = roundMoney(payload.items.reduce((s, i) => s + i.quantity * i.unitCost, 0));
  const transport = Math.max(0, roundMoney(payload.transportCost || 0));
  const other = Math.max(0, roundMoney(payload.otherCost || 0));
  const landedTotal = roundMoney(goods + transport + other);
  const amountPaid =
    payload.paymentChannel === 'credit'
      ? Math.min(landedTotal, Math.max(0, roundMoney(payload.amountPaid ?? 0)))
      : landedTotal;

  const { error } = await client.rpc('rpc_create_purchase', {
    p_branch_id: payload.branchId,
    p_supplier_id: payload.supplierId,
    p_payment_channel: payload.paymentChannel,
    p_amount_paid: amountPaid,
    p_items: payload.items.map((i) => ({
      product_id: i.productId,
      quantity: i.quantity,
      unit_cost: i.unitCost,
    })),
    p_notes:
      transport > 0 || other > 0
        ? `Transport: ${transport}, Other Costs: ${other}`
        : null,
    p_device_id: 'web-client',
    p_client_idempotency_key: genRef('PUR'),
  });
  if (error) {
    if (isMissingRpcError(error)) {
      throw new Error('Ba a saka rpc_create_purchase a Supabase SQL Editor ba tukuna.');
    }
    throw new Error(error.message);
  }
}

export async function postSupabaseJournal(
  client: SupabaseClient,
  payload: {
    branchId: string;
    entryDate: string;
    description: string;
    lines: Array<{ accountId: string; description: string; debit: number; credit: number }>;
  }
): Promise<void> {
  const check = validateJournalLines(payload.lines);
  if (!check.valid) throw new Error(check.error || 'Unbalanced journal entry');

  const { data: je, error: jeErr } = await client
    .from('journal_entries')
    .insert({
      branch_id: payload.branchId,
      entry_number: genRef('JE'),
      entry_date: payload.entryDate,
      description: payload.description,
      reference_type: 'manual',
      status: 'draft',
    })
    .select('id')
    .single();

  if (jeErr) throw new Error(jeErr.message);

  const linePayload = payload.lines.map((l, idx) => ({
    journal_entry_id: je.id,
    branch_id: payload.branchId,
    account_id: l.accountId,
    line_no: idx + 1,
    description: l.description || payload.description,
    debit: roundMoney(l.debit),
    credit: roundMoney(l.credit),
  }));

  const { error: linesErr } = await client.from('journal_lines').insert(linePayload);
  if (linesErr) throw new Error(linesErr.message);

  const { error: postErr } = await client
    .from('journal_entries')
    .update({ status: 'posted' })
    .eq('id', je.id);
  if (postErr) throw new Error(postErr.message);
}

export async function rpcRecordExpense(
  client: SupabaseClient,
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
): Promise<void> {
  const metaParts: string[] = [];
  if (payload.paidBy) metaParts.push(`PaidBy: ${payload.paidBy}`);
  if (payload.receiptRef) metaParts.push(`Ref: ${payload.receiptRef}`);
  if (payload.renewalDate) metaParts.push(`Renewal: ${payload.renewalDate}`);
  const { error } = await client.rpc('rpc_record_expense', {
    p_branch_id: payload.branchId,
    p_category: payload.category,
    p_title: payload.title,
    p_amount: roundMoney(payload.amount),
    p_payment_channel: payload.paymentChannel,
    p_expense_date: payload.expenseDate || new Date().toISOString().slice(0, 10),
    p_vendor_name: payload.vendorName || null,
    p_notes: metaParts.length > 0 ? `[${metaParts.join(' | ')}]` : null,
    p_device_id: 'web-client',
    p_client_idempotency_key: genRef('EXP'),
  });
  if (error) {
    if (isMissingRpcError(error)) {
      throw new Error('Ba a saka rpc_record_expense a Supabase SQL Editor ba tukuna.');
    }
    throw new Error(error.message);
  }
}

export async function rpcTransferFunds(
  client: SupabaseClient,
  payload: {
    branchId: string;
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    transferChannel: 'cash' | 'bank_transfer' | 'pos' | 'internal';
  }
): Promise<void> {
  const { error } = await client.rpc('rpc_transfer_funds', {
    p_branch_id: payload.branchId,
    p_from_account_id: payload.fromAccountId,
    p_to_account_id: payload.toAccountId,
    p_amount: roundMoney(payload.amount),
    p_transfer_channel: payload.transferChannel,
    p_notes: null,
    p_device_id: 'web-client',
    p_client_idempotency_key: genRef('TRF'),
  });
  if (error) {
    if (isMissingRpcError(error)) {
      throw new Error('Ba a saka rpc_transfer_funds a Supabase SQL Editor ba tukuna.');
    }
    throw new Error(error.message);
  }
}

export async function rpcSavingsTxn(
  client: SupabaseClient,
  payload: {
    branchId: string;
    savingsAccountId: string;
    counterAccountId: string;
    txnType: 'deposit' | 'withdrawal';
    amount: number;
  }
): Promise<void> {
  const { error } = await client.rpc('rpc_savings_transaction', {
    p_branch_id: payload.branchId,
    p_savings_account_id: payload.savingsAccountId,
    p_counter_account_id: payload.counterAccountId,
    p_txn_type: payload.txnType,
    p_amount: roundMoney(payload.amount),
    p_notes: null,
    p_device_id: 'web-client',
    p_client_idempotency_key: genRef('SAV'),
  });
  if (error) {
    if (isMissingRpcError(error)) {
      throw new Error('Ba a saka rpc_savings_transaction a Supabase SQL Editor ba tukuna.');
    }
    throw new Error(error.message);
  }
}

export async function createSupabaseSavingsAccount(
  client: SupabaseClient,
  payload: {
    branchId: string;
    ledgerAccountId: string;
    accountCode: string;
    title: string;
    purpose: string;
    targetAmount: number;
  }
): Promise<void> {
  const { error } = await client.from('savings_accounts').insert({
    branch_id: payload.branchId,
    ledger_account_id: payload.ledgerAccountId,
    account_code: payload.accountCode.trim().toUpperCase(),
    title: payload.title.trim(),
    purpose: payload.purpose.trim(),
    target_amount: roundMoney(payload.targetAmount),
    current_balance: 0,
  });
  if (error) throw new Error(error.message);
}

export async function createSupabaseBankOrPosAccount(
  client: SupabaseClient,
  payload: {
    code: string;
    nameEn: string;
    nameHa: string;
    subtype: 'bank' | 'pos';
    bankName?: string;
    accountNumber?: string;
    posProvider?: string;
  }
): Promise<void> {
  const { error } = await client.from('accounts').insert({
    code: payload.code.trim(),
    name_en: payload.nameEn.trim(),
    name_ha: payload.nameHa.trim() || payload.nameEn.trim(),
    account_type: 'asset',
    account_subtype: payload.subtype,
    bank_name: payload.bankName || null,
    account_number: payload.accountNumber || null,
    pos_provider: payload.posProvider || null,
    normal_balance: 'debit',
    current_balance: 0,
    is_system: false,
    is_active: true,
  });
  if (error) throw new Error(error.message);
}

export async function createSupabaseCustomer(
  client: SupabaseClient,
  payload: { fullName: string; phone: string; address: string; creditLimit: number }
): Promise<void> {
  const { error } = await client.from('customers').insert({
    customer_code: genRef('CUS'),
    full_name: payload.fullName.trim(),
    phone: payload.phone.trim() || null,
    address: payload.address.trim() || null,
    credit_limit: roundMoney(payload.creditLimit),
    current_debt: 0,
  });
  if (error) throw new Error(error.message);
}

export async function createSupabaseSupplier(
  client: SupabaseClient,
  payload: { name: string; phone: string; address: string }
): Promise<void> {
  const { error } = await client.from('suppliers').insert({
    supplier_code: genRef('SUP'),
    name: payload.name.trim(),
    phone: payload.phone.trim() || null,
    address: payload.address.trim() || null,
    current_balance: 0,
  });
  if (error) throw new Error(error.message);
}

export async function rpcCollectReceivable(
  client: SupabaseClient,
  payload: {
    receivableId: string;
    amount: number;
    paymentChannel: 'cash' | 'bank_transfer' | 'pos';
  }
): Promise<void> {
  const { error } = await client.rpc('rpc_collect_receivable', {
    p_receivable_id: payload.receivableId,
    p_amount: roundMoney(payload.amount),
    p_payment_channel: payload.paymentChannel,
    p_notes: null,
    p_device_id: 'web-client',
    p_client_idempotency_key: genRef('RCV'),
  });
  if (error) {
    if (isMissingRpcError(error)) {
      throw new Error('Ba a saka rpc_collect_receivable a Supabase SQL Editor ba tukuna.');
    }
    throw new Error(error.message);
  }
}

export async function paySupabasePayable(
  client: SupabaseClient,
  payload: {
    payableId: string;
    currentPaid: number;
    originalAmount: number;
    amount: number;
    branchId: string;
    payableAccId: string;
    paymentAccId: string;
  }
): Promise<void> {
  const nextPaid = roundMoney(payload.currentPaid + payload.amount);
  const status = nextPaid >= payload.originalAmount ? 'settled' : 'partial';
  const { error } = await client
    .from('payables')
    .update({ paid_amount: nextPaid, status })
    .eq('id', payload.payableId);
  if (error) throw new Error(error.message);

  if (payload.payableAccId && payload.paymentAccId) {
    await postSupabaseJournal(client, {
      branchId: payload.branchId,
      entryDate: new Date().toISOString().slice(0, 10),
      description: `Supplier Payable Settlement (${payload.payableId.slice(0, 8)})`,
      lines: [
        { accountId: payload.payableAccId, description: 'Payable settled', debit: payload.amount, credit: 0 },
        { accountId: payload.paymentAccId, description: 'Cash/Bank paid to supplier', debit: 0, credit: payload.amount },
      ],
    });
  }
}

export async function rpcSubmitDailyClosing(
  client: SupabaseClient,
  payload: {
    branchId: string;
    closingDate: string;
    openingCash: number;
    actualCashCounted: number;
  }
): Promise<void> {
  const { error } = await client.rpc('rpc_submit_daily_closing', {
    p_branch_id: payload.branchId,
    p_closing_date: payload.closingDate,
    p_opening_cash: roundMoney(payload.openingCash),
    p_actual_cash_counted: roundMoney(payload.actualCashCounted),
    p_notes: null,
  });
  if (error) {
    if (isMissingRpcError(error)) {
      throw new Error('Ba a saka rpc_submit_daily_closing a Supabase SQL Editor ba tukuna.');
    }
    throw new Error(error.message);
  }
}

export async function approveSupabaseClosing(
  client: SupabaseClient,
  closingId: string
): Promise<void> {
  const { error } = await client
    .from('daily_closings')
    .update({ status: 'approved' })
    .eq('id', closingId);
  if (error) throw new Error(error.message);
}

export async function recordSupabaseShareholder(
  client: SupabaseClient,
  payload: { fullName: string; phone: string; ownershipPct: number }
): Promise<void> {
  const { error } = await client.from('shareholders').insert({
    full_name: payload.fullName.trim(),
    phone: payload.phone.trim() || null,
    ownership_pct: payload.ownershipPct,
    total_contributed: 0,
    total_withdrawn: 0,
  });
  if (error) throw new Error(error.message);
}

export async function recordSupabaseInvestment(
  client: SupabaseClient,
  payload: {
    branchId: string;
    shareholderId?: string | null;
    entryType: 'initial_capital' | 'additional_capital' | 'owner_withdrawal' | 'profit_distribution';
    amount: number;
    notes: string;
    capitalAccId: string;
    cashOrBankAccId: string;
  }
): Promise<void> {
  const ref = genRef('CAP');
  const { error } = await client.from('investments').insert({
    branch_id: payload.branchId,
    shareholder_id: payload.shareholderId || null,
    reference_no: ref,
    entry_type: payload.entryType,
    amount: roundMoney(payload.amount),
    entry_date: new Date().toISOString().slice(0, 10),
    notes: payload.notes || null,
  });
  if (error) throw new Error(error.message);

  if (payload.capitalAccId && payload.cashOrBankAccId) {
    const isInflow =
      payload.entryType === 'initial_capital' || payload.entryType === 'additional_capital';
    await postSupabaseJournal(client, {
      branchId: payload.branchId,
      entryDate: new Date().toISOString().slice(0, 10),
      description: `${payload.entryType} ${ref}`,
      lines: isInflow
        ? [
            { accountId: payload.cashOrBankAccId, description: ref, debit: payload.amount, credit: 0 },
            { accountId: payload.capitalAccId, description: ref, debit: 0, credit: payload.amount },
          ]
        : [
            { accountId: payload.capitalAccId, description: ref, debit: payload.amount, credit: 0 },
            { accountId: payload.cashOrBankAccId, description: ref, debit: 0, credit: payload.amount },
          ],
    });
  }
}

export async function importSupabaseBankStatement(
  client: SupabaseClient,
  payload: {
    branchId: string;
    accountId: string;
    statementDate: string;
    referenceNo: string;
    description: string;
    direction: 'inflow' | 'outflow';
    amount: number;
    matchedTxnId?: string | null;
    status: 'unmatched' | 'matched' | 'duplicate' | 'missing_charge';
  }
): Promise<void> {
  const { error } = await client.from('bank_statements').insert({
    branch_id: payload.branchId,
    account_id: payload.accountId,
    statement_date: payload.statementDate,
    reference_no: payload.referenceNo.trim(),
    description: payload.description.trim(),
    direction: payload.direction,
    amount: roundMoney(payload.amount),
    matched_transaction_id: payload.matchedTxnId || null,
    status: payload.status,
  });
  if (error) throw new Error(error.message);
}

export async function recordSupabaseMissingBankCharge(
  client: SupabaseClient,
  payload: {
    statementId: string;
    branchId: string;
    accountId: string;
    referenceNo: string;
    description: string;
    amount: number;
    bankChargeAccId: string;
  }
): Promise<void> {
  const { error: stmtErr } = await client
    .from('bank_statements')
    .update({ status: 'matched' })
    .eq('id', payload.statementId);
  if (stmtErr) throw new Error(stmtErr.message);

  if (payload.bankChargeAccId && payload.accountId) {
    await postSupabaseJournal(client, {
      branchId: payload.branchId,
      entryDate: new Date().toISOString().slice(0, 10),
      description: `Reconciled Bank Fee ${payload.referenceNo}: ${payload.description}`,
      lines: [
        {
          accountId: payload.bankChargeAccId,
          description: payload.description,
          debit: payload.amount,
          credit: 0,
        },
        {
          accountId: payload.accountId,
          description: payload.description,
          debit: 0,
          credit: payload.amount,
        },
      ],
    });
  }
}

export async function saveSupabaseReconciliation(
  client: SupabaseClient,
  payload: {
    branchId: string;
    accountId: string;
    statementBalance: number;
    bookBalance: number;
  }
): Promise<void> {
  const discrepancy = roundMoney(payload.statementBalance - payload.bookBalance);
  const { error } = await client.from('bank_reconciliations').insert({
    branch_id: payload.branchId,
    account_id: payload.accountId,
    reconciled_date: new Date().toISOString().slice(0, 10),
    statement_balance: roundMoney(payload.statementBalance),
    book_balance: roundMoney(payload.bookBalance),
    discrepancy,
    status: Math.abs(discrepancy) < 1 ? 'reconciled' : 'variance',
  });
  if (error) throw new Error(error.message);
}

export async function clockInSupabaseShift(
  client: SupabaseClient,
  payload: { branchId: string; staffId: string; openingCash: number }
): Promise<void> {
  const { error } = await client.from('staff_shifts').insert({
    branch_id: payload.branchId,
    staff_id: payload.staffId,
    clock_in_at: new Date().toISOString(),
    opening_cash: roundMoney(payload.openingCash),
    status: 'open',
  });
  if (error) throw new Error(error.message);
}

export async function clockOutSupabaseShift(
  client: SupabaseClient,
  payload: { shiftId: string; closingCash: number }
): Promise<void> {
  const { error } = await client
    .from('staff_shifts')
    .update({
      clock_out_at: new Date().toISOString(),
      closing_cash: roundMoney(payload.closingCash),
      status: 'closed',
    })
    .eq('id', payload.shiftId);
  if (error) throw new Error(error.message);
}

export async function updateSupabaseSettings(
  client: SupabaseClient,
  settingId: string | undefined,
  payload: {
    businessName: string;
    defaultLanguage: 'ha' | 'en' | 'ar';
    vatRate: number;
    taxEnabled: boolean;
    autoDeductBankCharges: boolean;
    allowNegativeStock: boolean;
    receiptHeader: string;
    receiptFooter: string;
    receiptPaperSize: '58mm' | '80mm' | 'A4';
  }
): Promise<void> {
  const values = {
    business_name: payload.businessName,
    default_language: payload.defaultLanguage,
    vat_rate: payload.vatRate,
    tax_enabled: payload.taxEnabled,
    auto_deduct_bank_charges: payload.autoDeductBankCharges,
    allow_negative_stock: payload.allowNegativeStock,
    receipt_header: payload.receiptHeader,
    receipt_footer: payload.receiptFooter,
    receipt_paper_size: payload.receiptPaperSize,
  };

  if (settingId) {
    const { error } = await client.from('settings').update(values).eq('id', settingId);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await client.from('settings').insert(values);
    if (error) throw new Error(error.message);
  }
}

export async function saveSupabaseChargeRule(
  client: SupabaseClient,
  payload: {
    ruleCode: string;
    ruleNameEn: string;
    ruleNameHa: string;
    chargeCategory: string;
    appliesToChannel: string;
    appliesDirection: string;
    calculationType: 'flat' | 'percentage' | 'hybrid';
    flatAmount: number;
    percentageRate: number;
    applyVat: boolean;
    vatRate: number;
    minAmount: number;
    effectiveFrom: string;
  }
): Promise<void> {
  const { error } = await client.rpc('rpc_update_bank_charge_rule', {
    p_rule_code: payload.ruleCode,
    p_rule_name_en: payload.ruleNameEn,
    p_rule_name_ha: payload.ruleNameHa,
    p_charge_category: payload.chargeCategory,
    p_applies_to_channel: payload.appliesToChannel,
    p_applies_direction: payload.appliesDirection,
    p_calculation_type: payload.calculationType,
    p_flat_amount: payload.flatAmount,
    p_percentage_rate: payload.percentageRate,
    p_apply_vat: payload.applyVat,
    p_vat_rate: payload.vatRate,
    p_min_amount: payload.minAmount,
    p_effective_from: payload.effectiveFrom,
  });

  if (error) {
    if (isMissingRpcError(error)) {
      const { error: insErr } = await client.from('bank_charge_rules').insert({
        rule_code: payload.ruleCode,
        rule_name_en: payload.ruleNameEn,
        rule_name_ha: payload.ruleNameHa,
        charge_category: payload.chargeCategory,
        applies_to_channel: payload.appliesToChannel,
        applies_direction: payload.appliesDirection,
        calculation_type: payload.calculationType,
        flat_amount: payload.flatAmount,
        percentage_rate: payload.percentageRate,
        apply_vat: payload.applyVat,
        vat_rate: payload.vatRate,
        min_amount: payload.minAmount,
        effective_from: payload.effectiveFrom,
        is_active: true,
      });
      if (insErr) throw new Error(insErr.message);
      return;
    }
    throw new Error(error.message);
  }
}

export async function createSupabaseBranch(
  client: SupabaseClient,
  payload: { code: string; name: string; city: string; state: string }
): Promise<void> {
  const { error } = await client.from('branches').insert({
    code: payload.code.trim().toUpperCase(),
    name: payload.name.trim(),
    city: payload.city.trim(),
    state: payload.state.trim(),
    is_head_office: false,
    is_active: true,
  });
  if (error) throw new Error(error.message);
}

export async function updateSupabaseStaff(
  client: SupabaseClient,
  staffId: string,
  updates: { roleId?: string; branchId?: string | null; isActive?: boolean }
): Promise<void> {
  const patch: Record<string, any> = {};
  if (updates.roleId !== undefined) patch.role_id = updates.roleId;
  if (updates.branchId !== undefined) patch.branch_id = updates.branchId;
  if (updates.isActive !== undefined) patch.is_active = updates.isActive;
  const { error } = await client.from('profiles').update(patch).eq('id', staffId);
  if (error) throw new Error(error.message);
}
