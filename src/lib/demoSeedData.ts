import type {
  AuditLog,
  Company,
  CompanyWorkspaceData,
  ConnectedClient,
  ServerConfig,
  UserProfile,
} from '../types/accounting';

export function createEducationalDemoState(): {
  user: UserProfile;
  users: UserProfile[];
  companies: Company[];
  workspaces: Record<number, CompanyWorkspaceData>;
  auditLogs: AuditLog[];
  serverConfig: ServerConfig;
  connectedClients: ConnectedClient[];
} {
  const user: UserProfile = {
    id: 1,
    uid: 'demo:admin',
    username: 'demo_admin',
    email: 'admin@apexprecision.demo',
    fullName: 'Rajesh Kulkarni (Demo Admin)',
    role: 'Admin',
    isActive: true,
    lastLoginAt: new Date().toISOString(),
  };

  const users: UserProfile[] = [
    user,
    {
      id: 2,
      uid: 'demo:accountant',
      username: 'meera_ca',
      email: 'meera@apexprecision.demo',
      fullName: 'Meera Deshmukh',
      role: 'Accountant',
      isActive: true,
      lastLoginAt: new Date(Date.now() - 1800_000).toISOString(),
    },
    {
      id: 3,
      uid: 'demo:entry',
      username: 'rohan_ops',
      email: 'rohan@apexprecision.demo',
      fullName: 'Rohan Joshi',
      role: 'Data Entry',
      isActive: true,
      lastLoginAt: new Date(Date.now() - 4200_000).toISOString(),
    },
  ];

  const company: Company = {
    id: 1,
    name: 'Apex Precision Equipments Pvt. Ltd.',
    mailingName: 'Apex Precision Equipments Pvt. Ltd.',
    address: 'Plot 42, MIDC Industrial Estate, Andheri East, Mumbai',
    state: 'Maharashtra',
    stateCode: '27',
    country: 'India',
    pincode: '400093',
    phone: '+91 22 4890 3100',
    email: 'accounts@apexprecision.demo',
    financialYearStart: '2026-04-01',
    booksBeginningFrom: '2026-04-01',
    currencySymbol: '₹',
    gstin: '27AABCA8421M1Z5',
    gstRegistrationType: 'Regular',
    isActive: true,
  };

  const groups = [
    { id: 1, companyId: 1, name: 'Capital Account', parentGroup: 'Primary', nature: 'Liabilities' as const, isPrimary: true },
    { id: 2, companyId: 1, name: 'Loans (Liability)', parentGroup: 'Primary', nature: 'Liabilities' as const, isPrimary: true },
    { id: 3, companyId: 1, name: 'Current Liabilities', parentGroup: 'Primary', nature: 'Liabilities' as const, isPrimary: true },
    { id: 4, companyId: 1, name: 'Sundry Creditors', parentGroup: 'Current Liabilities', nature: 'Liabilities' as const, isPrimary: true },
    { id: 5, companyId: 1, name: 'Duties & Taxes', parentGroup: 'Current Liabilities', nature: 'Liabilities' as const, isPrimary: true },
    { id: 6, companyId: 1, name: 'Fixed Assets', parentGroup: 'Primary', nature: 'Assets' as const, isPrimary: true },
    { id: 7, companyId: 1, name: 'Current Assets', parentGroup: 'Primary', nature: 'Assets' as const, isPrimary: true },
    { id: 8, companyId: 1, name: 'Sundry Debtors', parentGroup: 'Current Assets', nature: 'Assets' as const, isPrimary: true },
    { id: 9, companyId: 1, name: 'Cash-in-Hand', parentGroup: 'Current Assets', nature: 'Assets' as const, isPrimary: true },
    { id: 10, companyId: 1, name: 'Bank Accounts', parentGroup: 'Current Assets', nature: 'Assets' as const, isPrimary: true },
    { id: 11, companyId: 1, name: 'Sales Accounts', parentGroup: 'Primary', nature: 'Income' as const, isPrimary: true },
    { id: 12, companyId: 1, name: 'Indirect Incomes', parentGroup: 'Primary', nature: 'Income' as const, isPrimary: true },
    { id: 13, companyId: 1, name: 'Purchase Accounts', parentGroup: 'Primary', nature: 'Expenses' as const, isPrimary: true },
    { id: 14, companyId: 1, name: 'Direct Expenses', parentGroup: 'Primary', nature: 'Expenses' as const, isPrimary: true },
    { id: 15, companyId: 1, name: 'Indirect Expenses', parentGroup: 'Primary', nature: 'Expenses' as const, isPrimary: true },
  ];

  const ledgers = [
    { id: 1, companyId: 1, groupId: 1, name: 'Equity Share Capital', code: 'CAP-001', openingBalance: 1650000, openingType: 'Cr' as const, gstin: '', state: 'Maharashtra', taxType: 'None' as const, taxRate: 0, bankAccountNo: '', ifscCode: '', creditLimit: 0 },
    { id: 2, companyId: 1, groupId: 2, name: 'SIDBI Equipment Term Loan', code: 'LON-001', openingBalance: 350000, openingType: 'Cr' as const, gstin: '', state: 'Maharashtra', taxType: 'None' as const, taxRate: 0, bankAccountNo: '', ifscCode: '', creditLimit: 0 },
    { id: 3, companyId: 1, groupId: 6, name: 'CNC Plant & Machinery', code: 'FA-001', openingBalance: 680000, openingType: 'Dr' as const, gstin: '', state: 'Maharashtra', taxType: 'None' as const, taxRate: 0, bankAccountNo: '', ifscCode: '', creditLimit: 0 },
    { id: 4, companyId: 1, groupId: 9, name: 'Cash', code: 'CSH-001', openingBalance: 145000, openingType: 'Dr' as const, gstin: '', state: 'Maharashtra', taxType: 'None' as const, taxRate: 0, bankAccountNo: '', ifscCode: '', creditLimit: 0 },
    { id: 5, companyId: 1, groupId: 10, name: 'HDFC Bank Current A/c', code: 'BNK-001', openingBalance: 825000, openingType: 'Dr' as const, gstin: '', state: 'Maharashtra', taxType: 'None' as const, taxRate: 0, bankAccountNo: '50200048291044', ifscCode: 'HDFC0000482', creditLimit: 0 },
    { id: 6, companyId: 1, groupId: 10, name: 'ICICI Bank OD A/c', code: 'BNK-002', openingBalance: 350000, openingType: 'Dr' as const, gstin: '', state: 'Maharashtra', taxType: 'None' as const, taxRate: 0, bankAccountNo: '001805009120', ifscCode: 'ICIC0000018', creditLimit: 0 },
    { id: 7, companyId: 1, groupId: 11, name: 'GST Sales - Local', code: 'SAL-001', openingBalance: 0, openingType: 'Cr' as const, gstin: '', state: 'Maharashtra', taxType: 'None' as const, taxRate: 0, bankAccountNo: '', ifscCode: '', creditLimit: 0 },
    { id: 8, companyId: 1, groupId: 11, name: 'GST Sales - Inter-State', code: 'SAL-002', openingBalance: 0, openingType: 'Cr' as const, gstin: '', state: 'Maharashtra', taxType: 'None' as const, taxRate: 0, bankAccountNo: '', ifscCode: '', creditLimit: 0 },
    { id: 9, companyId: 1, groupId: 13, name: 'GST Purchases - Local', code: 'PUR-001', openingBalance: 0, openingType: 'Dr' as const, gstin: '', state: 'Maharashtra', taxType: 'None' as const, taxRate: 0, bankAccountNo: '', ifscCode: '', creditLimit: 0 },
    { id: 10, companyId: 1, groupId: 5, name: 'CGST', code: 'TAX-CGST', openingBalance: 0, openingType: 'Cr' as const, gstin: '', state: 'Maharashtra', taxType: 'CGST' as const, taxRate: 9, bankAccountNo: '', ifscCode: '', creditLimit: 0 },
    { id: 11, companyId: 1, groupId: 5, name: 'SGST', code: 'TAX-SGST', openingBalance: 0, openingType: 'Cr' as const, gstin: '', state: 'Maharashtra', taxType: 'SGST' as const, taxRate: 9, bankAccountNo: '', ifscCode: '', creditLimit: 0 },
    { id: 12, companyId: 1, groupId: 5, name: 'IGST', code: 'TAX-IGST', openingBalance: 0, openingType: 'Cr' as const, gstin: '', state: 'Maharashtra', taxType: 'IGST' as const, taxRate: 18, bankAccountNo: '', ifscCode: '', creditLimit: 0 },
    { id: 13, companyId: 1, groupId: 8, name: 'Mahindra Industrial Systems', code: 'DEB-001', openingBalance: 0, openingType: 'Dr' as const, gstin: '27AAACM3025E1ZZ', state: 'Maharashtra', taxType: 'None' as const, taxRate: 0, bankAccountNo: '', ifscCode: '', creditLimit: 1000000 },
    { id: 14, companyId: 1, groupId: 8, name: 'Bengaluru Aero Components', code: 'DEB-002', openingBalance: 0, openingType: 'Dr' as const, gstin: '29AABCB9011K1Z8', state: 'Karnataka', taxType: 'None' as const, taxRate: 0, bankAccountNo: '', ifscCode: '', creditLimit: 800000 },
    { id: 15, companyId: 1, groupId: 4, name: 'Kirloskar Hydraulic Supply', code: 'CRD-001', openingBalance: 0, openingType: 'Cr' as const, gstin: '27AAACK4410P1Z2', state: 'Maharashtra', taxType: 'None' as const, taxRate: 0, bankAccountNo: '', ifscCode: '', creditLimit: 1200000 },
    { id: 16, companyId: 1, groupId: 15, name: 'Factory Rent & Utilities', code: 'EXP-001', openingBalance: 0, openingType: 'Dr' as const, gstin: '', state: 'Maharashtra', taxType: 'None' as const, taxRate: 0, bankAccountNo: '', ifscCode: '', creditLimit: 0 },
    { id: 17, companyId: 1, groupId: 15, name: 'Staff Salaries', code: 'EXP-002', openingBalance: 0, openingType: 'Dr' as const, gstin: '', state: 'Maharashtra', taxType: 'None' as const, taxRate: 0, bankAccountNo: '', ifscCode: '', creditLimit: 0 },
  ];

  const stockGroups = [
    { id: 1, companyId: 1, name: 'Industrial Automation', parentName: 'Primary', category: 'Machinery' },
    { id: 2, companyId: 1, name: 'Precision Valves & Pumps', parentName: 'Primary', category: 'Hydraulics' },
    { id: 3, companyId: 1, name: 'Electrical Panels', parentName: 'Primary', category: 'Electrical' },
  ];

  const units = [
    { id: 1, companyId: 1, symbol: 'Nos', formalName: 'Numbers', decimalPlaces: 0 },
    { id: 2, companyId: 1, symbol: 'Box', formalName: 'Boxes (10 pcs)', decimalPlaces: 0 },
    { id: 3, companyId: 1, symbol: 'Kg', formalName: 'Kilograms', decimalPlaces: 2 },
    { id: 4, companyId: 1, symbol: 'Set', formalName: 'Industrial Sets', decimalPlaces: 0 },
  ];

  const godowns = [
    { id: 1, companyId: 1, name: 'Mumbai Main Warehouse', location: 'Andheri East, Mumbai', address: 'Plot 42, MIDC Phase II', isPrimary: true },
    { id: 2, companyId: 1, name: 'Pune Distribution Hub', location: 'Chakan MIDC, Pune', address: 'Sector 7, Logistics Park', isPrimary: false },
  ];

  const stockItems = [
    { id: 1, companyId: 1, stockGroupId: 1, unitId: 1, godownId: 1, name: 'PLC Controller Unit S7-Pro', sku: 'PLC-S7-400', category: 'Automation', hsnCode: '85371000', gstRate: 18, openingQty: 24, currentQty: 22, openingRate: 18500, standardSellingRate: 24000, batchNumber: 'BT-2604-A', manufacturingDate: '2026-04-01', expiryDate: '2029-03-31', trackBatches: true, reorderLevel: 6 },
    { id: 2, companyId: 1, stockGroupId: 2, unitId: 1, godownId: 1, name: 'High-Pressure Servo Valve 40mm', sku: 'SRV-40-HD', category: 'Hydraulics', hsnCode: '84812000', gstRate: 18, openingQty: 45, currentQty: 50, openingRate: 6200, standardSellingRate: 8500, batchNumber: 'BT-2604-B', manufacturingDate: '2026-01-15', expiryDate: '2027-01-10', trackBatches: true, reorderLevel: 10 },
    { id: 3, companyId: 1, stockGroupId: 3, unitId: 4, godownId: 2, name: '3-Phase VFD Control Panel 15kW', sku: 'VFD-15KW', category: 'Electrical', hsnCode: '85044090', gstRate: 18, openingQty: 12, currentQty: 10, openingRate: 32000, standardSellingRate: 42500, batchNumber: 'BT-2605-C', manufacturingDate: '2026-05-10', expiryDate: '2029-06-30', trackBatches: true, reorderLevel: 4 },
    { id: 4, companyId: 1, stockGroupId: 2, unitId: 2, godownId: 2, name: 'Precision Stainless Flange Kit', sku: 'FLG-SS316', category: 'Hydraulics', hsnCode: '73072100', gstRate: 12, openingQty: 60, currentQty: 55, openingRate: 1850, standardSellingRate: 2600, batchNumber: 'BT-2604-D', manufacturingDate: '2026-04-05', expiryDate: '', trackBatches: true, reorderLevel: 15 },
  ];

  const stockBatches = [
    { id: 1, companyId: 1, stockItemId: 1, godownId: 1, batchNumber: 'BT-2604-A', manufacturingDate: '2026-04-01', expiryDate: '2029-03-31', openingQty: 16, currentQty: 14, costRate: 18500 },
    { id: 2, companyId: 1, stockItemId: 1, godownId: 2, batchNumber: 'BT-2609-A2', manufacturingDate: '2026-09-12', expiryDate: '2029-09-12', openingQty: 8, currentQty: 8, costRate: 18750 },
    { id: 3, companyId: 1, stockItemId: 2, godownId: 1, batchNumber: 'BT-2511-OLD', manufacturingDate: '2025-11-15', expiryDate: '2026-11-15', openingQty: 5, currentQty: 5, costRate: 6000 },
    { id: 4, companyId: 1, stockItemId: 2, godownId: 1, batchNumber: 'BT-2604-B', manufacturingDate: '2026-01-15', expiryDate: '2027-01-10', openingQty: 20, currentQty: 20, costRate: 6200 },
    { id: 5, companyId: 1, stockItemId: 2, godownId: 1, batchNumber: 'BT-2611-B2', manufacturingDate: '2026-11-05', expiryDate: '2028-11-05', openingQty: 25, currentQty: 25, costRate: 6200 },
    { id: 6, companyId: 1, stockItemId: 3, godownId: 2, batchNumber: 'BT-2605-C', manufacturingDate: '2026-05-10', expiryDate: '2029-06-30', openingQty: 12, currentQty: 10, costRate: 32000 },
    { id: 7, companyId: 1, stockItemId: 4, godownId: 2, batchNumber: 'BT-2604-D', manufacturingDate: '2026-04-05', expiryDate: '', openingQty: 60, currentQty: 55, costRate: 1850 },
  ];

  const vouchers = [
    { id: 1, companyId: 1, voucherType: 'Purchase' as const, voucherNumber: 'PU/26-27/0001', voucherDate: '2026-11-12', financialYear: '2026-27', partyLedgerId: 15, referenceNo: 'KHS/INV/4481', narration: 'Purchased 15 High-Pressure Servo Valves (Intra-State 18% GST)', totalAmount: 109740, taxableAmount: 93000, cgstAmount: 8370, sgstAmount: 8370, igstAmount: 0, gstType: 'Intra-State' as const, status: 'Posted' as const },
    { id: 2, companyId: 1, voucherType: 'Sales' as const, voucherNumber: 'SL/26-27/0001', voucherDate: '2026-11-18', financialYear: '2026-27', partyLedgerId: 13, referenceNo: 'MIS/PO/992', narration: 'Supply of 10 Servo Valves + 2 PLC Controllers (Intra-State 18% GST)', totalAmount: 156940, taxableAmount: 133000, cgstAmount: 11970, sgstAmount: 11970, igstAmount: 0, gstType: 'Intra-State' as const, status: 'Posted' as const },
    { id: 3, companyId: 1, voucherType: 'Sales' as const, voucherNumber: 'SL/26-27/0002', voucherDate: '2026-11-24', financialYear: '2026-27', partyLedgerId: 14, referenceNo: 'BAC/PO/2026/18', narration: 'Inter-state dispatch of 2 VFD Control Panels 15kW (IGST 18%)', totalAmount: 100300, taxableAmount: 85000, cgstAmount: 0, sgstAmount: 0, igstAmount: 15300, gstType: 'Inter-State' as const, status: 'Posted' as const },
    { id: 4, companyId: 1, voucherType: 'Receipt' as const, voucherNumber: 'RCT/26-27/0001', voucherDate: '2026-11-26', financialYear: '2026-27', partyLedgerId: 13, referenceNo: 'NEFT-8829104', narration: 'Part settlement received against SL/26-27/0001 via NEFT', totalAmount: 100000, taxableAmount: 0, cgstAmount: 0, sgstAmount: 0, igstAmount: 0, gstType: 'None' as const, status: 'Posted' as const },
    { id: 5, companyId: 1, voucherType: 'Payment' as const, voucherNumber: 'PMT/26-27/0001', voucherDate: '2026-11-27', financialYear: '2026-27', partyLedgerId: 16, referenceNo: 'RTGS-449012', narration: 'November industrial shed lease & power tariff', totalAmount: 48500, taxableAmount: 0, cgstAmount: 0, sgstAmount: 0, igstAmount: 0, gstType: 'None' as const, status: 'Posted' as const },
    { id: 6, companyId: 1, voucherType: 'Contra' as const, voucherNumber: 'CNT/26-27/0001', voucherDate: '2026-11-28', financialYear: '2026-27', partyLedgerId: 4, referenceNo: 'CHQ-00921', narration: 'Cash withdrawn from HDFC Current A/c for petty cash float', totalAmount: 25000, taxableAmount: 0, cgstAmount: 0, sgstAmount: 0, igstAmount: 0, gstType: 'None' as const, status: 'Posted' as const },
  ];

  const voucherEntries = [
    { id: 1, voucherId: 1, companyId: 1, ledgerId: 9, entryType: 'Dr' as const, amount: 93000, stockItemId: 2, godownId: 1, batchNumber: 'BT-2611-B2', manufacturingDate: '2026-11-05', expiryDate: '2028-11-05', quantity: 15, rate: 6200, gstRate: 18 },
    { id: 2, voucherId: 1, companyId: 1, ledgerId: 10, entryType: 'Dr' as const, amount: 8370 },
    { id: 3, voucherId: 1, companyId: 1, ledgerId: 11, entryType: 'Dr' as const, amount: 8370 },
    { id: 4, voucherId: 1, companyId: 1, ledgerId: 15, entryType: 'Cr' as const, amount: 109740 },
    { id: 5, voucherId: 2, companyId: 1, ledgerId: 13, entryType: 'Dr' as const, amount: 156940 },
    { id: 6, voucherId: 2, companyId: 1, ledgerId: 7, entryType: 'Cr' as const, amount: 133000, stockItemId: 1, godownId: 1, batchNumber: 'BT-2604-A', manufacturingDate: '2026-04-01', expiryDate: '2029-03-31', quantity: 2, rate: 24000, gstRate: 18 },
    { id: 7, voucherId: 2, companyId: 1, ledgerId: 10, entryType: 'Cr' as const, amount: 11970 },
    { id: 8, voucherId: 2, companyId: 1, ledgerId: 11, entryType: 'Cr' as const, amount: 11970 },
    { id: 9, voucherId: 3, companyId: 1, ledgerId: 14, entryType: 'Dr' as const, amount: 100300 },
    { id: 10, voucherId: 3, companyId: 1, ledgerId: 8, entryType: 'Cr' as const, amount: 85000, stockItemId: 3, godownId: 2, batchNumber: 'BT-2605-C', manufacturingDate: '2026-05-10', expiryDate: '2029-06-30', quantity: 2, rate: 42500, gstRate: 18 },
    { id: 11, voucherId: 3, companyId: 1, ledgerId: 12, entryType: 'Cr' as const, amount: 15300 },
    { id: 12, voucherId: 4, companyId: 1, ledgerId: 5, entryType: 'Dr' as const, amount: 100000 },
    { id: 13, voucherId: 4, companyId: 1, ledgerId: 13, entryType: 'Cr' as const, amount: 100000 },
    { id: 14, voucherId: 5, companyId: 1, ledgerId: 16, entryType: 'Dr' as const, amount: 48500 },
    { id: 15, voucherId: 5, companyId: 1, ledgerId: 5, entryType: 'Cr' as const, amount: 48500 },
    { id: 16, voucherId: 6, companyId: 1, ledgerId: 4, entryType: 'Dr' as const, amount: 25000 },
    { id: 17, voucherId: 6, companyId: 1, ledgerId: 5, entryType: 'Cr' as const, amount: 25000 },
  ];

  const stockMovements = [
    {
      id: 1,
      companyId: 1,
      movementType: 'Transfer' as const,
      stockItemId: 2,
      fromGodownId: 1,
      toGodownId: 2,
      batchNumber: 'BT-2604-B',
      manufacturingDate: '2026-01-15',
      expiryDate: '2027-01-10',
      quantity: 10,
      rate: 6200,
      movementDate: '2026-11-20',
      referenceNo: 'ST/26-27/001',
      notes: 'Inter-godown replenishment to Pune Hub',
    },
  ];

  const gstSetting = {
    id: 1,
    companyId: 1,
    gstin: '27AABCA8421M1Z5',
    stateName: 'Maharashtra',
    stateCode: '27',
    registrationType: 'Regular' as const,
    filingPeriodicity: 'Monthly' as const,
    eWayBillEnabled: true,
    eInvoicingEnabled: true,
    defaultTaxRate: 18,
  };

  const auditLogs: AuditLog[] = [
    { id: 1, companyId: 1, userId: 1, username: 'demo_admin', role: 'Admin', action: 'COMPANY_SEEDED', entityType: 'Company', entityId: '1', details: 'Initialized sample company Apex Precision Equipments Pvt. Ltd.', ipAddress: '192.168.1.100', createdAt: new Date(Date.now() - 7200_000).toISOString() },
    { id: 2, companyId: 1, userId: 2, username: 'meera_ca', role: 'Accountant', action: 'VOUCHER_CREATED', entityType: 'Voucher', entityId: 'SL/26-27/0002', details: 'Posted Inter-State Sales Voucher ₹1,00,300.00 (IGST 18%)', ipAddress: '192.168.1.104', createdAt: new Date(Date.now() - 3600_000).toISOString() },
    { id: 3, companyId: 1, userId: 3, username: 'rohan_ops', role: 'Data Entry', action: 'STOCK_TRANSFER', entityType: 'StockMovement', entityId: 'ST/26-27/001', details: 'Transferred 10 Nos High-Pressure Servo Valve to Pune Hub', ipAddress: '192.168.1.112', createdAt: new Date(Date.now() - 1200_000).toISOString() },
  ];

  const serverConfig: ServerConfig = {
    id: 1,
    serverName: 'DAP-LAN-SERVER-01',
    lanIp: '192.168.1.100',
    port: 3000,
    autoBackupEnabled: true,
    backupSchedule: 'Daily 23:00 IST',
    lastBackupAt: new Date(Date.now() - 86400_000).toISOString(),
    demoLicenseKey: 'DAP-EDU-DEMO-2026',
    maxUsers: 5,
    maxCompanies: 2,
  };

  const connectedClients: ConnectedClient[] = [
    { id: 'cli-1', hostname: 'ACCOUNTS-PC-01', ipAddress: '192.168.1.100', username: 'demo_admin', role: 'Admin', connectedAt: new Date(Date.now() - 5400_000).toISOString(), lastSeenAt: new Date().toISOString(), activeCompany: company.name },
    { id: 'cli-2', hostname: 'CA-DESK-WIN11', ipAddress: '192.168.1.104', username: 'meera_ca', role: 'Accountant', connectedAt: new Date(Date.now() - 2800_000).toISOString(), lastSeenAt: new Date(Date.now() - 90_000).toISOString(), activeCompany: company.name },
    { id: 'cli-3', hostname: 'DISPATCH-TERM-02', ipAddress: '192.168.1.112', username: 'rohan_ops', role: 'Data Entry', connectedAt: new Date(Date.now() - 1500_000).toISOString(), lastSeenAt: new Date(Date.now() - 180_000).toISOString(), activeCompany: company.name },
  ];

  return {
    user,
    users,
    companies: [company],
    workspaces: {
      1: {
        company,
        groups,
        ledgers,
        vouchers,
        voucherEntries,
        stockGroups,
        units,
        godowns,
        stockItems,
        stockBatches,
        stockMovements,
        gstSetting,
      },
    },
    auditLogs,
    serverConfig,
    connectedClients,
  };
}
