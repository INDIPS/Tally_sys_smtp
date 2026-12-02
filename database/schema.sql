-- Demo Accounts Prime — Production PostgreSQL Schema Script
-- Compatible with PostgreSQL 15+ (Windows Server / Linux / Cloud SQL)

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  password_hash TEXT,
  role TEXT NOT NULL DEFAULT 'Data Entry' CHECK (role IN ('Admin', 'Accountant', 'Data Entry')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS companies (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  mailing_name TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT 'Maharashtra',
  state_code TEXT NOT NULL DEFAULT '27',
  country TEXT NOT NULL DEFAULT 'India',
  pincode TEXT NOT NULL DEFAULT '400001',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  financial_year_start TEXT NOT NULL DEFAULT '2026-04-01',
  books_beginning_from TEXT NOT NULL DEFAULT '2026-04-01',
  currency_symbol TEXT NOT NULL DEFAULT '₹',
  gstin TEXT NOT NULL DEFAULT '',
  gst_registration_type TEXT NOT NULL DEFAULT 'Regular',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by INTEGER REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS groups (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  parent_group TEXT NOT NULL DEFAULT 'Primary',
  nature TEXT NOT NULL CHECK (nature IN ('Assets', 'Liabilities', 'Income', 'Expenses')),
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ledgers (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  code TEXT NOT NULL DEFAULT '',
  opening_balance DOUBLE PRECISION NOT NULL DEFAULT 0,
  opening_type TEXT NOT NULL DEFAULT 'Dr' CHECK (opening_type IN ('Dr', 'Cr')),
  gstin TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT 'Maharashtra',
  tax_type TEXT NOT NULL DEFAULT 'None',
  tax_rate DOUBLE PRECISION NOT NULL DEFAULT 0,
  bank_account_no TEXT NOT NULL DEFAULT '',
  ifsc_code TEXT NOT NULL DEFAULT '',
  credit_limit DOUBLE PRECISION NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stock_groups (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  parent_name TEXT NOT NULL DEFAULT 'Primary',
  category TEXT NOT NULL DEFAULT 'General',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS units (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL,
  formal_name TEXT NOT NULL,
  decimal_places INTEGER NOT NULL DEFAULT 2,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS godowns (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT 'Main Facility',
  address TEXT NOT NULL DEFAULT '',
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stock_items (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  stock_group_id INTEGER NOT NULL REFERENCES stock_groups(id) ON DELETE RESTRICT,
  unit_id INTEGER NOT NULL REFERENCES units(id) ON DELETE RESTRICT,
  godown_id INTEGER REFERENCES godowns(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  sku TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Standard',
  hsn_code TEXT NOT NULL DEFAULT '',
  gst_rate DOUBLE PRECISION NOT NULL DEFAULT 18,
  opening_qty DOUBLE PRECISION NOT NULL DEFAULT 0,
  current_qty DOUBLE PRECISION NOT NULL DEFAULT 0,
  opening_rate DOUBLE PRECISION NOT NULL DEFAULT 0,
  standard_selling_rate DOUBLE PRECISION NOT NULL DEFAULT 0,
  batch_number TEXT NOT NULL DEFAULT 'BATCH-001',
  manufacturing_date TEXT NOT NULL DEFAULT '',
  expiry_date TEXT NOT NULL DEFAULT '',
  track_batches BOOLEAN NOT NULL DEFAULT TRUE,
  reorder_level DOUBLE PRECISION NOT NULL DEFAULT 5,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stock_batches (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  stock_item_id INTEGER NOT NULL REFERENCES stock_items(id) ON DELETE CASCADE,
  godown_id INTEGER REFERENCES godowns(id) ON DELETE SET NULL,
  batch_number TEXT NOT NULL,
  manufacturing_date TEXT NOT NULL DEFAULT '',
  expiry_date TEXT NOT NULL DEFAULT '',
  opening_qty DOUBLE PRECISION NOT NULL DEFAULT 0,
  current_qty DOUBLE PRECISION NOT NULL DEFAULT 0,
  cost_rate DOUBLE PRECISION NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vouchers (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  voucher_type TEXT NOT NULL,
  voucher_number TEXT NOT NULL,
  voucher_date TEXT NOT NULL,
  financial_year TEXT NOT NULL DEFAULT '2026-27',
  party_ledger_id INTEGER REFERENCES ledgers(id) ON DELETE SET NULL,
  reference_no TEXT NOT NULL DEFAULT '',
  narration TEXT NOT NULL DEFAULT '',
  total_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
  taxable_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
  cgst_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
  sgst_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
  igst_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
  gst_type TEXT NOT NULL DEFAULT 'None',
  status TEXT NOT NULL DEFAULT 'Posted',
  created_by INTEGER REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS voucher_entries (
  id SERIAL PRIMARY KEY,
  voucher_id INTEGER NOT NULL REFERENCES vouchers(id) ON DELETE CASCADE,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  ledger_id INTEGER NOT NULL REFERENCES ledgers(id) ON DELETE RESTRICT,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('Dr', 'Cr')),
  amount DOUBLE PRECISION NOT NULL DEFAULT 0,
  stock_item_id INTEGER REFERENCES stock_items(id) ON DELETE SET NULL,
  godown_id INTEGER REFERENCES godowns(id) ON DELETE SET NULL,
  batch_number TEXT NOT NULL DEFAULT '',
  manufacturing_date TEXT NOT NULL DEFAULT '',
  expiry_date TEXT NOT NULL DEFAULT '',
  quantity DOUBLE PRECISION NOT NULL DEFAULT 0,
  rate DOUBLE PRECISION NOT NULL DEFAULT 0,
  gst_rate DOUBLE PRECISION NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS gst_settings (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL UNIQUE REFERENCES companies(id) ON DELETE CASCADE,
  gstin TEXT NOT NULL DEFAULT '',
  state_name TEXT NOT NULL DEFAULT 'Maharashtra',
  state_code TEXT NOT NULL DEFAULT '27',
  registration_type TEXT NOT NULL DEFAULT 'Regular',
  filing_periodicity TEXT NOT NULL DEFAULT 'Monthly',
  e_way_bill_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  e_invoicing_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  default_tax_rate DOUBLE PRECISION NOT NULL DEFAULT 18,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  username TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Admin',
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  ip_address TEXT NOT NULL DEFAULT '127.0.0.1',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stock_movements (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  movement_type TEXT NOT NULL,
  stock_item_id INTEGER NOT NULL REFERENCES stock_items(id) ON DELETE CASCADE,
  from_godown_id INTEGER REFERENCES godowns(id) ON DELETE SET NULL,
  to_godown_id INTEGER REFERENCES godowns(id) ON DELETE SET NULL,
  batch_number TEXT NOT NULL DEFAULT '',
  manufacturing_date TEXT NOT NULL DEFAULT '',
  expiry_date TEXT NOT NULL DEFAULT '',
  quantity DOUBLE PRECISION NOT NULL DEFAULT 0,
  rate DOUBLE PRECISION NOT NULL DEFAULT 0,
  movement_date TEXT NOT NULL,
  reference_no TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_by INTEGER REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS server_config (
  id SERIAL PRIMARY KEY,
  server_name TEXT NOT NULL DEFAULT 'DAP-LAN-SERVER-01',
  lan_ip TEXT NOT NULL DEFAULT '192.168.1.100',
  port INTEGER NOT NULL DEFAULT 3000,
  auto_backup_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  backup_schedule TEXT NOT NULL DEFAULT 'Daily 23:00 IST',
  last_backup_at TIMESTAMP,
  demo_license_key TEXT NOT NULL DEFAULT 'DAP-EDU-DEMO-2026',
  max_users INTEGER NOT NULL DEFAULT 5,
  max_companies INTEGER NOT NULL DEFAULT 2,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vouchers_company_date ON vouchers(company_id, voucher_date DESC);
CREATE INDEX IF NOT EXISTS idx_entries_voucher ON voucher_entries(voucher_id);
CREATE INDEX IF NOT EXISTS idx_entries_ledger ON voucher_entries(ledger_id);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
