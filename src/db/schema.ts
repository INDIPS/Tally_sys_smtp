import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// 1. Users (RBAC: Admin, Accountant, Data Entry + Firebase Auth UID + Local LAN scrypt credentials)
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  username: text('username').notNull().unique(),
  email: text('email').notNull(),
  fullName: text('full_name').notNull(),
  passwordHash: text('password_hash'),
  role: text('role').notNull().default('Data Entry'), // 'Admin' | 'Accountant' | 'Data Entry'
  isActive: boolean('is_active').notNull().default(true),
  lastLoginAt: timestamp('last_login_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 2. Companies (Max 2 in Demo Mode)
export const companies = pgTable('companies', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  mailingName: text('mailing_name').notNull(),
  address: text('address').notNull().default(''),
  state: text('state').notNull().default('Maharashtra'),
  stateCode: text('state_code').notNull().default('27'),
  country: text('country').notNull().default('India'),
  pincode: text('pincode').notNull().default('400001'),
  phone: text('phone').notNull().default(''),
  email: text('email').notNull().default(''),
  financialYearStart: text('financial_year_start').notNull().default('2026-04-01'),
  booksBeginningFrom: text('books_beginning_from').notNull().default('2026-04-01'),
  currencySymbol: text('currency_symbol').notNull().default('₹'),
  gstin: text('gstin').notNull().default(''),
  gstRegistrationType: text('gst_registration_type').notNull().default('Regular'),
  isActive: boolean('is_active').notNull().default(true),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 3. Accounting Groups
export const groups = pgTable('groups', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  parentGroup: text('parent_group').notNull().default('Primary'),
  nature: text('nature').notNull(), // 'Assets' | 'Liabilities' | 'Income' | 'Expenses'
  isPrimary: boolean('is_primary').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 4. Ledgers
export const ledgers = pgTable('ledgers', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  groupId: integer('group_id')
    .references(() => groups.id, { onDelete: 'restrict' })
    .notNull(),
  name: text('name').notNull(),
  code: text('code').notNull().default(''),
  openingBalance: doublePrecision('opening_balance').notNull().default(0),
  openingType: text('opening_type').notNull().default('Dr'), // 'Dr' | 'Cr'
  gstin: text('gstin').notNull().default(''),
  state: text('state').notNull().default('Maharashtra'),
  taxType: text('tax_type').notNull().default('None'), // 'None' | 'CGST' | 'SGST' | 'IGST'
  taxRate: doublePrecision('tax_rate').notNull().default(0),
  bankAccountNo: text('bank_account_no').notNull().default(''),
  ifscCode: text('ifsc_code').notNull().default(''),
  creditLimit: doublePrecision('credit_limit').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 5. Stock Groups (with Stock Category metadata)
export const stockGroups = pgTable('stock_groups', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  parentName: text('parent_name').notNull().default('Primary'),
  category: text('category').notNull().default('General'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 6. Units of Measure
export const units = pgTable('units', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  symbol: text('symbol').notNull(),
  formalName: text('formal_name').notNull(),
  decimalPlaces: integer('decimal_places').notNull().default(2),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 7. Godowns (Warehouses)
export const godowns = pgTable('godowns', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  location: text('location').notNull().default('Main Facility'),
  address: text('address').notNull().default(''),
  isPrimary: boolean('is_primary').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 8. Stock Items
export const stockItems = pgTable('stock_items', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  stockGroupId: integer('stock_group_id')
    .references(() => stockGroups.id, { onDelete: 'restrict' })
    .notNull(),
  unitId: integer('unit_id')
    .references(() => units.id, { onDelete: 'restrict' })
    .notNull(),
  godownId: integer('godown_id').references(() => godowns.id, { onDelete: 'set null' }),
  name: text('name').notNull(),
  sku: text('sku').notNull().default(''),
  category: text('category').notNull().default('Standard'),
  hsnCode: text('hsn_code').notNull().default(''),
  gstRate: doublePrecision('gst_rate').notNull().default(18),
  openingQty: doublePrecision('opening_qty').notNull().default(0),
  currentQty: doublePrecision('current_qty').notNull().default(0),
  openingRate: doublePrecision('opening_rate').notNull().default(0),
  standardSellingRate: doublePrecision('standard_selling_rate').notNull().default(0),
  batchNumber: text('batch_number').notNull().default('BATCH-001'),
  manufacturingDate: text('manufacturing_date').notNull().default(''),
  expiryDate: text('expiry_date').notNull().default(''),
  trackBatches: boolean('track_batches').notNull().default(true),
  reorderLevel: doublePrecision('reorder_level').notNull().default(5),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 8b. Stock Batches (Detailed Per-Lot Batch, Manufacturing & Expiry Tracking)
export const stockBatches = pgTable('stock_batches', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  stockItemId: integer('stock_item_id')
    .references(() => stockItems.id, { onDelete: 'cascade' })
    .notNull(),
  godownId: integer('godown_id').references(() => godowns.id, { onDelete: 'set null' }),
  batchNumber: text('batch_number').notNull(),
  manufacturingDate: text('manufacturing_date').notNull().default(''),
  expiryDate: text('expiry_date').notNull().default(''),
  openingQty: doublePrecision('opening_qty').notNull().default(0),
  currentQty: doublePrecision('current_qty').notNull().default(0),
  costRate: doublePrecision('cost_rate').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 9. Vouchers (Contra, Payment, Receipt, Journal, Sales, Purchase, Debit Note, Credit Note)
export const vouchers = pgTable('vouchers', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  voucherType: text('voucher_type').notNull(),
  voucherNumber: text('voucher_number').notNull(),
  voucherDate: text('voucher_date').notNull(), // YYYY-MM-DD
  financialYear: text('financial_year').notNull().default('2026-27'),
  partyLedgerId: integer('party_ledger_id').references(() => ledgers.id, { onDelete: 'set null' }),
  referenceNo: text('reference_no').notNull().default(''),
  narration: text('narration').notNull().default(''),
  totalAmount: doublePrecision('total_amount').notNull().default(0),
  taxableAmount: doublePrecision('taxable_amount').notNull().default(0),
  cgstAmount: doublePrecision('cgst_amount').notNull().default(0),
  sgstAmount: doublePrecision('sgst_amount').notNull().default(0),
  igstAmount: doublePrecision('igst_amount').notNull().default(0),
  gstType: text('gst_type').notNull().default('None'), // 'None' | 'Intra-State' | 'Inter-State'
  status: text('status').notNull().default('Posted'), // 'Posted' | 'Cancelled'
  createdBy: integer('created_by').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 10. Voucher Entries (Double-Entry Dr/Cr lines + optional inventory line metadata)
export const voucherEntries = pgTable('voucher_entries', {
  id: serial('id').primaryKey(),
  voucherId: integer('voucher_id')
    .references(() => vouchers.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  ledgerId: integer('ledger_id')
    .references(() => ledgers.id, { onDelete: 'restrict' })
    .notNull(),
  entryType: text('entry_type').notNull(), // 'Dr' | 'Cr'
  amount: doublePrecision('amount').notNull().default(0),
  stockItemId: integer('stock_item_id').references(() => stockItems.id, { onDelete: 'set null' }),
  godownId: integer('godown_id').references(() => godowns.id, { onDelete: 'set null' }),
  batchNumber: text('batch_number').notNull().default(''),
  manufacturingDate: text('manufacturing_date').notNull().default(''),
  expiryDate: text('expiry_date').notNull().default(''),
  quantity: doublePrecision('quantity').notNull().default(0),
  rate: doublePrecision('rate').notNull().default(0),
  gstRate: doublePrecision('gst_rate').notNull().default(0),
});

// 11. GST Settings (Company-level GST Registration & Filing Configuration)
export const gstSettings = pgTable('gst_settings', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  gstin: text('gstin').notNull().default(''),
  stateName: text('state_name').notNull().default('Maharashtra'),
  stateCode: text('state_code').notNull().default('27'),
  registrationType: text('registration_type').notNull().default('Regular'),
  filingPeriodicity: text('filing_periodicity').notNull().default('Monthly'),
  eWayBillEnabled: boolean('e_way_bill_enabled').notNull().default(true),
  eInvoicingEnabled: boolean('e_invoicing_enabled').notNull().default(false),
  defaultTaxRate: doublePrecision('default_tax_rate').notNull().default(18),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 12. Audit Logs (Full immutable security & activity trail)
export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id').references(() => companies.id, { onDelete: 'set null' }),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  username: text('username').notNull(),
  role: text('role').notNull().default('Admin'),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull().default(''),
  details: text('details').notNull().default(''),
  ipAddress: text('ip_address').notNull().default('127.0.0.1'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 13. Stock Movements (Stock Transfers & Adjustments)
export const stockMovements = pgTable('stock_movements', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  movementType: text('movement_type').notNull(), // 'Transfer' | 'Adjustment-In' | 'Adjustment-Out'
  stockItemId: integer('stock_item_id')
    .references(() => stockItems.id, { onDelete: 'cascade' })
    .notNull(),
  fromGodownId: integer('from_godown_id').references(() => godowns.id, { onDelete: 'set null' }),
  toGodownId: integer('to_godown_id').references(() => godowns.id, { onDelete: 'set null' }),
  batchNumber: text('batch_number').notNull().default(''),
  manufacturingDate: text('manufacturing_date').notNull().default(''),
  expiryDate: text('expiry_date').notNull().default(''),
  quantity: doublePrecision('quantity').notNull().default(0),
  rate: doublePrecision('rate').notNull().default(0),
  movementDate: text('movement_date').notNull(),
  referenceNo: text('reference_no').notNull().default(''),
  notes: text('notes').notNull().default(''),
  createdBy: integer('created_by').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 14. Server Config (Central LAN Server Settings & Backup Metadata)
export const serverConfig = pgTable('server_config', {
  id: serial('id').primaryKey(),
  serverName: text('server_name').notNull().default('DAP-LAN-SERVER-01'),
  lanIp: text('lan_ip').notNull().default('192.168.1.100'),
  port: integer('port').notNull().default(3000),
  autoBackupEnabled: boolean('auto_backup_enabled').notNull().default(true),
  backupSchedule: text('backup_schedule').notNull().default('Daily 23:00 IST'),
  lastBackupAt: timestamp('last_backup_at'),
  demoLicenseKey: text('demo_license_key').notNull().default('DAP-EDU-DEMO-2026'),
  maxUsers: integer('max_users').notNull().default(5),
  maxCompanies: integer('max_companies').notNull().default(2),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Relations
export const companiesRelations = relations(companies, ({ many, one }) => ({
  groups: many(groups),
  ledgers: many(ledgers),
  vouchers: many(vouchers),
  stockGroups: many(stockGroups),
  stockItems: many(stockItems),
  stockBatches: many(stockBatches),
  units: many(units),
  godowns: many(godowns),
  gstSetting: one(gstSettings, {
    fields: [companies.id],
    references: [gstSettings.companyId],
  }),
}));

export const vouchersRelations = relations(vouchers, ({ many, one }) => ({
  company: one(companies, {
    fields: [vouchers.companyId],
    references: [companies.id],
  }),
  entries: many(voucherEntries),
}));

export const voucherEntriesRelations = relations(voucherEntries, ({ one }) => ({
  voucher: one(vouchers, {
    fields: [voucherEntries.voucherId],
    references: [vouchers.id],
  }),
  ledger: one(ledgers, {
    fields: [voucherEntries.ledgerId],
    references: [ledgers.id],
  }),
}));
