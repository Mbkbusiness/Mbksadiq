export interface Branch {
  id: string;
  code: string;
  name: string;
  city?: string | null;
  state?: string | null;
  phone?: string | null;
  isHeadOffice: boolean;
  isActive: boolean;
}

export interface Role {
  id: string;
  code: string;
  nameEn: string;
  nameHa: string;
}

export interface PermissionRecord {
  id: string;
  code: string;
  nameEn: string;
  nameHa: string;
}

export interface RolePermissionRecord {
  id: string;
  roleId: string;
  permissionId: string;
}

export interface StaffProfile {
  id: string;
  userUid: string;
  fullName: string;
  email?: string | null;
  phone?: string | null;
  pin?: string | null;
  salary?: string | null;
  roleId: string;
  branchId?: string | null;
  preferredLanguage: 'ha' | 'en' | 'ar';
  employmentStatus: string;
  isActive: boolean;
}

export interface BusinessSettings {
  id: string;
  businessName: string;
  ownerName: string;
  address?: string | null;
  phone?: string | null;
  currencyCode: string;
  currencySymbol: string;
  dateFormat?: string;
  defaultLanguage: 'ha' | 'en' | 'ar';
  taxEnabled: boolean;
  vatRate: string;
  receiptHeader?: string | null;
  receiptFooter?: string | null;
  receiptPaperSize: '58mm' | '80mm' | 'A4';
  allowNegativeStock: boolean;
  autoDeductBankCharges: boolean;
}

export interface LedgerAccount {
  id: string;
  branchId?: string | null;
  code: string;
  nameEn: string;
  nameHa: string;
  accountType: string;
  accountSubtype: string;
  bankName?: string | null;
  accountNumber?: string | null;
  posProvider?: string | null;
  normalBalance: 'debit' | 'credit';
  currentBalance: string;
  isSystem: boolean;
  isActive: boolean;
}

export interface BankChargeRule {
  id: string;
  branchId?: string | null;
  ruleCode: string;
  ruleNameEn: string;
  ruleNameHa: string;
  chargeCategory: string;
  appliesToChannel: string;
  appliesDirection: string;
  calculationType: 'flat' | 'percentage' | 'hybrid';
  flatAmount: string;
  percentageRate: string;
  applyVat: boolean;
  vatRate: string;
  minAmount: string;
  maxAmount?: string | null;
  minCharge: string;
  maxCharge?: string | null;
  effectiveFrom: string;
  effectiveTo?: string | null;
  isActive: boolean;
}

export interface BankCharge {
  id: string;
  branchId: string;
  transactionId: string;
  ruleId: string;
  accountId: string;
  journalEntryId?: string | null;
  chargeReference: string;
  chargeCategory: string;
  baseAmount: string;
  chargeAmount: string;
  vatAmount: string;
  totalCharge: string;
  chargedAt: string;
  notes?: string | null;
}

export interface TransactionRecord {
  id: string;
  branchId: string;
  accountId: string;
  referenceNo: string;
  transactionDate: string;
  direction: string;
  paymentChannel: string;
  amount: string;
  description: string;
  sourceModule?: string | null;
  staffName?: string | null;
  status: string;
}

export interface JournalEntryRecord {
  id: string;
  branchId: string;
  entryNumber: string;
  entryDate: string;
  description: string;
  referenceType: string;
  status: string;
  createdAt: string;
}

export interface JournalLineRecord {
  id: string;
  journalEntryId: string;
  accountId: string;
  lineNo: number;
  description?: string | null;
  debit: string;
  credit: string;
}

export interface ProductRecord {
  id: string;
  categoryId?: string | null;
  sku: string;
  barcode?: string | null;
  nameEn: string;
  nameHa?: string | null;
  description?: string | null;
  unit: string;
  costPrice: string;
  sellingPrice: string;
  wholesalePrice?: string | null;
  taxRate: string;
  reorderLevel: string;
  expiryDate?: string | null;
  trackInventory: boolean;
  isActive: boolean;
}

export interface InventoryRecord {
  id: string;
  branchId: string;
  productId: string;
  quantityOnHand: string;
  damagedQuantity?: string;
  averageCost: string;
}

export interface StockMovementRecord {
  id: string;
  branchId: string;
  productId: string;
  movementType: string;
  quantityChange: string;
  previousQty: string;
  newQty: string;
  referenceNo?: string | null;
  notes?: string | null;
  createdAt: string;
}

export interface CategoryRecord {
  id: string;
  nameEn: string;
  nameHa: string;
}

export interface CustomerRecord {
  id: string;
  customerCode: string;
  fullName: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  creditLimit: string;
  currentDebt: string;
}

export interface SupplierRecord {
  id: string;
  supplierCode: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  currentBalance: string;
}

export interface SaleItemSummary {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
}

export interface SaleRecord {
  id: string;
  branchId: string;
  customerId?: string | null;
  invoiceNo: string;
  saleDate: string;
  saleType: string;
  paymentChannel: string;
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  totalAmount: string;
  amountPaid: string;
  paymentStatus: string;
  items?: SaleItemSummary[];
}

export interface PurchaseRecord {
  id: string;
  branchId: string;
  supplierId: string;
  purchaseNo: string;
  purchaseDate: string;
  paymentChannel: string;
  transportCost?: string;
  otherCost?: string;
  totalAmount: string;
  amountPaid: string;
  paymentStatus: string;
}

export interface RefundRecord {
  id: string;
  branchId: string;
  saleId: string;
  refundNo: string;
  refundDate: string;
  refundAmount: string;
  paymentChannel: string;
  stockCondition: 'good' | 'damaged';
  reason: string;
  status: string;
}

export interface ReceivableRecord {
  id: string;
  branchId: string;
  customerId: string;
  referenceNo: string;
  originalAmount: string;
  collectedAmount: string;
  balanceDue: string;
  dueDate?: string | null;
  status: string;
}

export interface PayableRecord {
  id: string;
  branchId: string;
  supplierId: string;
  referenceNo: string;
  originalAmount: string;
  paidAmount: string;
  balanceDue: string;
  dueDate?: string | null;
  status: string;
}

export interface SavingsAccountRecord {
  id: string;
  branchId: string;
  ledgerAccountId: string;
  accountCode: string;
  title: string;
  bankName?: string | null;
  accountNumber?: string | null;
  purpose?: string | null;
  targetAmount?: string | null;
  currentBalance: string;
}

export interface SavingsTxnRecord {
  id: string;
  savingsAccountId?: string | null;
  referenceNo: string;
  txnType: string;
  amount: string;
  txnDate: string;
  notes?: string | null;
}

export interface TransferRecord {
  id: string;
  referenceNo: string;
  fromAccountId: string;
  toAccountId: string;
  amount: string;
  transferChannel: string;
  transferDate: string;
  notes?: string | null;
}

export interface ExpenseRecord {
  id: string;
  branchId?: string | null;
  expenseNo: string;
  category: string;
  title: string;
  amount: string;
  paymentChannel: string;
  expenseDate: string;
  vendorName?: string | null;
  paidBy?: string | null;
  receiptRef?: string | null;
  renewalDate?: string | null;
}

export interface DailyClosingRecord {
  id: string;
  branchId: string;
  closingDate: string;
  openingCash: string;
  totalSales: string;
  cashSales: string;
  posSales: string;
  transferSales: string;
  totalExpenses: string;
  totalBankCharges: string;
  expectedCashInDrawer: string;
  actualCashCounted: string;
  cashVariance: string;
  expectedBankBalance?: string;
  actualBankBalance?: string;
  status: string;
}

export interface StaffShiftRecord {
  id: string;
  branchId: string;
  staffId: string;
  clockInAt: string;
  clockOutAt?: string | null;
  openingCash: string;
  closingCash?: string | null;
  variance?: string | null;
  status: string;
}

export interface ShareholderRecord {
  id: string;
  fullName: string;
  phone?: string | null;
  ownershipPct: string;
  totalContributed: string;
  totalWithdrawn: string;
}

export interface InvestmentRecord {
  id: string;
  branchId?: string | null;
  shareholderId?: string | null;
  referenceNo: string;
  entryType: 'initial_capital' | 'additional_capital' | 'owner_withdrawal' | 'profit_distribution';
  amount: string;
  entryDate: string;
  notes?: string | null;
}

export interface BankStatementRecord {
  id: string;
  branchId?: string | null;
  accountId: string;
  statementDate: string;
  referenceNo: string;
  description: string;
  direction: 'inflow' | 'outflow';
  amount: string;
  matchedTransactionId?: string | null;
  status: 'unmatched' | 'matched' | 'duplicate' | 'missing_charge';
}

export interface BankReconciliationRecord {
  id: string;
  branchId?: string | null;
  accountId: string;
  reconciledDate: string;
  statementBalance: string;
  bookBalance: string;
  discrepancy: string;
  status: string;
}

export interface AuditLogRecord {
  id: string;
  userUid?: string | null;
  tableName: string;
  recordId?: string | null;
  action: string;
  oldData?: Record<string, unknown> | null;
  newData?: Record<string, unknown> | null;
  createdAt: string;
}

export interface BusinessInvestmentRecord {
  id: string;
  branchId: string;
  title: string;
  counterParty?: string | null;
  currencyCode: string;
  capitalAmount: string;
  profitAmount: string;
  lossAmount: string;
  withdrawnAmount: string;
  currentBalance: string;
  status: 'active' | 'closed';
  notes?: string | null;
  createdAt: string;
}

export interface BusinessInvestmentTxnRecord {
  id: string;
  investmentId: string;
  branchId: string;
  referenceNo: string;
  txnType: 'deposit' | 'withdrawal' | 'profit' | 'loss';
  amount: string;
  accountId?: string | null;
  txnDate: string;
  staffName?: string | null;
  notes?: string | null;
}

export interface FxConversionRecord {
  id: string;
  branchId: string;
  referenceNo: string;
  direction: 'ngn_to_fx' | 'fx_to_ngn';
  foreignCurrency: string;
  foreignAmount: string;
  exchangeRate: string;
  nairaAmount: string;
  feeAmount: string;
  sourceAccountId: string;
  destinationAccountId: string;
  feeAccountId?: string | null;
  conversionDate: string;
  staffName?: string | null;
  notes?: string | null;
}

export interface FixedAssetRecord {
  id: string;
  branchId: string;
  assetCode: string;
  name: string;
  category?: string | null;
  purchaseCost: string;
  salvageValue: string;
  usefulLifeYears: string;
  annualDepreciation: string;
  monthlyDepreciation: string;
  accumulatedDepreciation: string;
  currentBookValue: string;
  purchaseDate: string;
  lastDepreciatedDate?: string | null;
  paymentAccountId?: string | null;
  status: 'active' | 'fully_depreciated' | 'disposed';
}

export interface PayrollRunRecord {
  id: string;
  branchId: string;
  referenceNo: string;
  staffId?: string | null;
  staffName: string;
  payPeriod: string;
  grossSalary: string;
  employeePensionRate: string;
  employerPensionRate: string;
  employeePension: string;
  employerPension: string;
  totalPension: string;
  payeRate: string;
  payeAmount: string;
  netSalary: string;
  paymentChannel: 'bank_transfer' | 'cash';
  payDate: string;
  pensionStatus: 'pending' | 'remitted';
  payeStatus: 'pending' | 'remitted';
  remittedAt?: string | null;
}

export interface BusinessLoanRecord {
  id: string;
  branchId: string;
  referenceNo: string;
  lenderName: string;
  principalAmount: string;
  repaidAmount: string;
  balanceDue: string;
  accountId: string;
  loanDate: string;
  dueDate?: string | null;
  status: 'open' | 'settled';
  notes?: string | null;
}

export interface WorkspacePayload {
  me: {
    profile: StaffProfile;
    role: Role;
    permissionCodes: string[];
  };
  branches: Branch[];
  roles: Role[];
  permissions: PermissionRecord[];
  rolePermissions: RolePermissionRecord[];
  staff: StaffProfile[];
  settings: BusinessSettings | null;
  accounts: LedgerAccount[];
  bankChargeRules: BankChargeRule[];
  bankCharges: BankCharge[];
  transactions: TransactionRecord[];
  journalEntries: JournalEntryRecord[];
  journalLines: JournalLineRecord[];
  categories: CategoryRecord[];
  products: ProductRecord[];
  inventory: InventoryRecord[];
  stockMovements: StockMovementRecord[];
  customers: CustomerRecord[];
  suppliers: SupplierRecord[];
  sales: SaleRecord[];
  purchases: PurchaseRecord[];
  refunds: RefundRecord[];
  receivables: ReceivableRecord[];
  payables: PayableRecord[];
  savingsAccounts: SavingsAccountRecord[];
  savingsTransactions: SavingsTxnRecord[];
  transfers: TransferRecord[];
  expenses: ExpenseRecord[];
  dailyClosings: DailyClosingRecord[];
  staffShifts: StaffShiftRecord[];
  shareholders: ShareholderRecord[];
  investments: InvestmentRecord[];
  bankStatements: BankStatementRecord[];
  bankReconciliations: BankReconciliationRecord[];
  auditLogs: AuditLogRecord[];
  businessInvestments?: BusinessInvestmentRecord[];
  businessInvestmentTxns?: BusinessInvestmentTxnRecord[];
  fxConversions?: FxConversionRecord[];
  fixedAssets?: FixedAssetRecord[];
  payrollRuns?: PayrollRunRecord[];
  businessLoans?: BusinessLoanRecord[];
}
