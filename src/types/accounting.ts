export type UserRole = 'Admin' | 'Accountant' | 'Data Entry';

export type AccountNature = 'Assets' | 'Liabilities' | 'Income' | 'Expenses';

export type VoucherType =
  | 'Contra'
  | 'Payment'
  | 'Receipt'
  | 'Journal'
  | 'Sales'
  | 'Purchase'
  | 'Debit Note'
  | 'Credit Note';

export type DrCr = 'Dr' | 'Cr';

export interface UserProfile {
  id: number;
  uid: string;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  lastLoginAt?: string | null;
  createdAt?: string;
}

export interface Company {
  id: number;
  name: string;
  mailingName: string;
  address: string;
  state: string;
  stateCode: string;
  country: string;
  pincode: string;
  phone: string;
  email: string;
  financialYearStart: string;
  booksBeginningFrom: string;
  currencySymbol: string;
  gstin: string;
  gstRegistrationType: 'Regular' | 'Composition' | 'Unregistered';
  isActive: boolean;
  createdAt?: string;
}

export interface AccountGroup {
  id: number;
  companyId: number;
  name: string;
  parentGroup: string;
  nature: AccountNature;
  isPrimary: boolean;
}

export interface Ledger {
  id: number;
  companyId: number;
  groupId: number;
  name: string;
  code: string;
  openingBalance: number;
  openingType: DrCr;
  gstin: string;
  state: string;
  taxType: 'None' | 'CGST' | 'SGST' | 'IGST';
  taxRate: number;
  bankAccountNo: string;
  ifscCode: string;
  creditLimit: number;
}

export interface StockGroup {
  id: number;
  companyId: number;
  name: string;
  parentName: string;
  category: string;
}

export interface UnitOfMeasure {
  id: number;
  companyId: number;
  symbol: string;
  formalName: string;
  decimalPlaces: number;
}

export interface Godown {
  id: number;
  companyId: number;
  name: string;
  location: string;
  address: string;
  isPrimary: boolean;
}

export interface StockItem {
  id: number;
  companyId: number;
  stockGroupId: number;
  unitId: number;
  godownId: number | null;
  name: string;
  sku: string;
  category: string;
  hsnCode: string;
  gstRate: number;
  openingQty: number;
  currentQty: number;
  openingRate: number;
  standardSellingRate: number;
  batchNumber: string;
  manufacturingDate: string;
  expiryDate: string;
  trackBatches: boolean;
  reorderLevel: number;
}

export interface StockBatch {
  id: number;
  companyId: number;
  stockItemId: number;
  godownId: number | null;
  batchNumber: string;
  manufacturingDate: string;
  expiryDate: string;
  openingQty: number;
  currentQty: number;
  costRate: number;
  createdAt?: string;
}

export interface StockMovement {
  id: number;
  companyId: number;
  movementType: 'Transfer' | 'Adjustment-In' | 'Adjustment-Out';
  stockItemId: number;
  fromGodownId: number | null;
  toGodownId: number | null;
  batchNumber: string;
  manufacturingDate?: string;
  expiryDate?: string;
  quantity: number;
  rate: number;
  movementDate: string;
  referenceNo: string;
  notes: string;
  createdAt?: string;
}

export interface VoucherEntry {
  id: number;
  voucherId: number;
  companyId: number;
  ledgerId: number;
  entryType: DrCr;
  amount: number;
  stockItemId?: number | null;
  godownId?: number | null;
  batchNumber?: string;
  manufacturingDate?: string;
  expiryDate?: string;
  quantity?: number;
  rate?: number;
  gstRate?: number;
}

export interface Voucher {
  id: number;
  companyId: number;
  voucherType: VoucherType;
  voucherNumber: string;
  voucherDate: string;
  financialYear: string;
  partyLedgerId: number | null;
  referenceNo: string;
  narration: string;
  totalAmount: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  gstType: 'None' | 'Intra-State' | 'Inter-State';
  status: 'Posted' | 'Cancelled';
  createdAt?: string;
  entries?: VoucherEntry[];
}

export interface GstSetting {
  id: number;
  companyId: number;
  gstin: string;
  stateName: string;
  stateCode: string;
  registrationType: 'Regular' | 'Composition' | 'Unregistered';
  filingPeriodicity: 'Monthly' | 'Quarterly';
  eWayBillEnabled: boolean;
  eInvoicingEnabled: boolean;
  defaultTaxRate: number;
}

export interface AuditLog {
  id: number;
  companyId: number | null;
  userId: number | null;
  username: string;
  role: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  ipAddress: string;
  createdAt: string;
}

export interface ServerConfig {
  id: number;
  serverName: string;
  lanIp: string;
  port: number;
  autoBackupEnabled: boolean;
  backupSchedule: string;
  lastBackupAt: string | null;
  demoLicenseKey: string;
  maxUsers: number;
  maxCompanies: number;
}

export interface ConnectedClient {
  id: string;
  hostname: string;
  ipAddress: string;
  username: string;
  role: UserRole;
  connectedAt: string;
  lastSeenAt: string;
  activeCompany: string;
}

export interface CompanyWorkspaceData {
  company: Company;
  groups: AccountGroup[];
  ledgers: Ledger[];
  vouchers: Voucher[];
  voucherEntries: VoucherEntry[];
  stockGroups: StockGroup[];
  units: UnitOfMeasure[];
  godowns: Godown[];
  stockItems: StockItem[];
  stockBatches: StockBatch[];
  stockMovements: StockMovement[];
  gstSetting: GstSetting | null;
}

export type ActiveSection =
  | 'dashboard'
  | 'companies'
  | 'masters'
  | 'vouchers'
  | 'inventory'
  | 'gst'
  | 'reports'
  | 'server'
  | 'docs';
