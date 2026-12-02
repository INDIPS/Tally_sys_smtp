import { db } from './index.ts';
import {
  companies,
  godowns,
  groups,
  gstSettings,
  ledgers,
  serverConfig,
  stockBatches,
  stockGroups,
  stockItems,
  stockMovements,
  units,
  voucherEntries,
  vouchers,
} from './schema.ts';
import { count } from 'drizzle-orm';

export const DEFAULT_TALLY_GROUPS = [
  { name: 'Capital Account', parentGroup: 'Primary', nature: 'Liabilities', isPrimary: true },
  { name: 'Loans (Liability)', parentGroup: 'Primary', nature: 'Liabilities', isPrimary: true },
  { name: 'Current Liabilities', parentGroup: 'Primary', nature: 'Liabilities', isPrimary: true },
  { name: 'Sundry Creditors', parentGroup: 'Current Liabilities', nature: 'Liabilities', isPrimary: true },
  { name: 'Duties & Taxes', parentGroup: 'Current Liabilities', nature: 'Liabilities', isPrimary: true },
  { name: 'Fixed Assets', parentGroup: 'Primary', nature: 'Assets', isPrimary: true },
  { name: 'Current Assets', parentGroup: 'Primary', nature: 'Assets', isPrimary: true },
  { name: 'Sundry Debtors', parentGroup: 'Current Assets', nature: 'Assets', isPrimary: true },
  { name: 'Cash-in-Hand', parentGroup: 'Current Assets', nature: 'Assets', isPrimary: true },
  { name: 'Bank Accounts', parentGroup: 'Current Assets', nature: 'Assets', isPrimary: true },
  { name: 'Sales Accounts', parentGroup: 'Primary', nature: 'Income', isPrimary: true },
  { name: 'Indirect Incomes', parentGroup: 'Primary', nature: 'Income', isPrimary: true },
  { name: 'Purchase Accounts', parentGroup: 'Primary', nature: 'Expenses', isPrimary: true },
  { name: 'Direct Expenses', parentGroup: 'Primary', nature: 'Expenses', isPrimary: true },
  { name: 'Indirect Expenses', parentGroup: 'Primary', nature: 'Expenses', isPrimary: true },
] as const;

export async function seedDefaultMastersForCompany(companyId: number, state: string, gstin: string, stateCode: string) {
  const insertedGroups = await db
    .insert(groups)
    .values(
      DEFAULT_TALLY_GROUPS.map((g) => ({
        companyId,
        name: g.name,
        parentGroup: g.parentGroup,
        nature: g.nature,
        isPrimary: g.isPrimary,
      }))
    )
    .returning();

  const groupIdByName = new Map(insertedGroups.map((g) => [g.name, g.id]));

  await db.insert(gstSettings).values({
    companyId,
    gstin,
    stateName: state,
    stateCode,
    registrationType: 'Regular',
    filingPeriodicity: 'Monthly',
    eWayBillEnabled: true,
    eInvoicingEnabled: false,
    defaultTaxRate: 18,
  });

  await db.insert(units).values([
    { companyId, symbol: 'Nos', formalName: 'Numbers', decimalPlaces: 0 },
    { companyId, symbol: 'Box', formalName: 'Boxes', decimalPlaces: 0 },
    { companyId, symbol: 'Kg', formalName: 'Kilograms', decimalPlaces: 2 },
    { companyId, symbol: 'Set', formalName: 'Sets', decimalPlaces: 0 },
  ]);

  await db.insert(godowns).values([
    { companyId, name: 'Main Location', location: state, address: 'Primary Warehouse', isPrimary: true },
  ]);

  await db.insert(stockGroups).values([
    { companyId, name: 'Finished Goods', parentName: 'Primary', category: 'Trading' },
    { companyId, name: 'Raw Materials', parentName: 'Primary', category: 'Manufacturing' },
  ]);

  await db.insert(ledgers).values([
    {
      companyId,
      groupId: groupIdByName.get('Cash-in-Hand')!,
      name: 'Cash',
      code: 'CSH-001',
      openingBalance: 0,
      openingType: 'Dr',
      state,
    },
    {
      companyId,
      groupId: groupIdByName.get('Duties & Taxes')!,
      name: 'CGST',
      code: 'TAX-CGST',
      openingBalance: 0,
      openingType: 'Cr',
      state,
      taxType: 'CGST',
      taxRate: 9,
    },
    {
      companyId,
      groupId: groupIdByName.get('Duties & Taxes')!,
      name: 'SGST',
      code: 'TAX-SGST',
      openingBalance: 0,
      openingType: 'Cr',
      state,
      taxType: 'SGST',
      taxRate: 9,
    },
    {
      companyId,
      groupId: groupIdByName.get('Duties & Taxes')!,
      name: 'IGST',
      code: 'TAX-IGST',
      openingBalance: 0,
      openingType: 'Cr',
      state,
      taxType: 'IGST',
      taxRate: 18,
    },
  ]);

  return { groupIdByName };
}

export async function ensureDemoServerConfig() {
  const existing = await db.select({ total: count() }).from(serverConfig);
  if ((existing[0]?.total ?? 0) === 0) {
    await db.insert(serverConfig).values({
      serverName: 'DAP-LAN-SERVER-01',
      lanIp: '192.168.1.100',
      port: 3000,
      autoBackupEnabled: true,
      backupSchedule: 'Daily 23:00 IST',
      demoLicenseKey: 'DAP-EDU-DEMO-2026',
      maxUsers: 5,
      maxCompanies: 2,
    });
  }
}

export async function seedSampleDemoCompany(createdByUserId: number) {
  await ensureDemoServerConfig();

  const existingCompanies = await db.select({ total: count() }).from(companies);
  if ((existingCompanies[0]?.total ?? 0) > 0) {
    return null;
  }

  const [company] = await db
    .insert(companies)
    .values({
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
      createdBy: createdByUserId,
    })
    .returning();

  const insertedGroups = await db
    .insert(groups)
    .values(
      DEFAULT_TALLY_GROUPS.map((g) => ({
        companyId: company.id,
        name: g.name,
        parentGroup: g.parentGroup,
        nature: g.nature,
        isPrimary: g.isPrimary,
      }))
    )
    .returning();

  const gId = (name: string) => insertedGroups.find((g) => g.name === name)!.id;

  await db.insert(gstSettings).values({
    companyId: company.id,
    gstin: '27AABCA8421M1Z5',
    stateName: 'Maharashtra',
    stateCode: '27',
    registrationType: 'Regular',
    filingPeriodicity: 'Monthly',
    eWayBillEnabled: true,
    eInvoicingEnabled: true,
    defaultTaxRate: 18,
  });

  const insertedUnits = await db
    .insert(units)
    .values([
      { companyId: company.id, symbol: 'Nos', formalName: 'Numbers', decimalPlaces: 0 },
      { companyId: company.id, symbol: 'Box', formalName: 'Boxes (10 pcs)', decimalPlaces: 0 },
      { companyId: company.id, symbol: 'Kg', formalName: 'Kilograms', decimalPlaces: 2 },
      { companyId: company.id, symbol: 'Set', formalName: 'Industrial Sets', decimalPlaces: 0 },
    ])
    .returning();

  const insertedGodowns = await db
    .insert(godowns)
    .values([
      {
        companyId: company.id,
        name: 'Mumbai Main Warehouse',
        location: 'Andheri East, Mumbai',
        address: 'Plot 42, MIDC Phase II',
        isPrimary: true,
      },
      {
        companyId: company.id,
        name: 'Pune Distribution Hub',
        location: 'Chakan MIDC, Pune',
        address: 'Sector 7, Logistics Park',
        isPrimary: false,
      },
    ])
    .returning();

  const insertedStockGroups = await db
    .insert(stockGroups)
    .values([
      { companyId: company.id, name: 'Industrial Automation', parentName: 'Primary', category: 'Machinery' },
      { companyId: company.id, name: 'Precision Valves & Pumps', parentName: 'Primary', category: 'Hydraulics' },
      { companyId: company.id, name: 'Electrical Panels', parentName: 'Primary', category: 'Electrical' },
    ])
    .returning();

  // Opening Balances reconcile strictly:
  // Dr: Cash 1,45,000 + HDFC Bank 8,25,000 + Plant & Machinery 6,80,000 + ICICI Bank 3,50,000 = 20,00,000
  // Cr: Share Capital 16,50,000 + Term Loan 3,50,000 = 20,00,000
  const insertedLedgers = await db
    .insert(ledgers)
    .values([
      { companyId: company.id, groupId: gId('Capital Account'), name: 'Equity Share Capital', code: 'CAP-001', openingBalance: 1650000, openingType: 'Cr', state: 'Maharashtra' },
      { companyId: company.id, groupId: gId('Loans (Liability)'), name: 'SIDBI Equipment Term Loan', code: 'LON-001', openingBalance: 350000, openingType: 'Cr', state: 'Maharashtra' },
      { companyId: company.id, groupId: gId('Fixed Assets'), name: 'CNC Plant & Machinery', code: 'FA-001', openingBalance: 680000, openingType: 'Dr', state: 'Maharashtra' },
      { companyId: company.id, groupId: gId('Cash-in-Hand'), name: 'Cash', code: 'CSH-001', openingBalance: 145000, openingType: 'Dr', state: 'Maharashtra' },
      { companyId: company.id, groupId: gId('Bank Accounts'), name: 'HDFC Bank Current A/c', code: 'BNK-001', openingBalance: 825000, openingType: 'Dr', state: 'Maharashtra', bankAccountNo: '50200048291044', ifscCode: 'HDFC0000482' },
      { companyId: company.id, groupId: gId('Bank Accounts'), name: 'ICICI Bank OD A/c', code: 'BNK-002', openingBalance: 350000, openingType: 'Dr', state: 'Maharashtra', bankAccountNo: '001805009120', ifscCode: 'ICIC0000018' },
      { companyId: company.id, groupId: gId('Sales Accounts'), name: 'GST Sales - Local', code: 'SAL-001', openingBalance: 0, openingType: 'Cr', state: 'Maharashtra' },
      { companyId: company.id, groupId: gId('Sales Accounts'), name: 'GST Sales - Inter-State', code: 'SAL-002', openingBalance: 0, openingType: 'Cr', state: 'Maharashtra' },
      { companyId: company.id, groupId: gId('Purchase Accounts'), name: 'GST Purchases - Local', code: 'PUR-001', openingBalance: 0, openingType: 'Dr', state: 'Maharashtra' },
      { companyId: company.id, groupId: gId('Duties & Taxes'), name: 'CGST', code: 'TAX-CGST', openingBalance: 0, openingType: 'Cr', state: 'Maharashtra', taxType: 'CGST', taxRate: 9 },
      { companyId: company.id, groupId: gId('Duties & Taxes'), name: 'SGST', code: 'TAX-SGST', openingBalance: 0, openingType: 'Cr', state: 'Maharashtra', taxType: 'SGST', taxRate: 9 },
      { companyId: company.id, groupId: gId('Duties & Taxes'), name: 'IGST', code: 'TAX-IGST', openingBalance: 0, openingType: 'Cr', state: 'Maharashtra', taxType: 'IGST', taxRate: 18 },
      { companyId: company.id, groupId: gId('Sundry Debtors'), name: 'Mahindra Industrial Systems', code: 'DEB-001', openingBalance: 0, openingType: 'Dr', state: 'Maharashtra', gstin: '27AAACM3025E1ZZ', creditLimit: 1000000 },
      { companyId: company.id, groupId: gId('Sundry Debtors'), name: 'Bengaluru Aero Components', code: 'DEB-002', openingBalance: 0, openingType: 'Dr', state: 'Karnataka', gstin: '29AABCB9011K1Z8', creditLimit: 800000 },
      { companyId: company.id, groupId: gId('Sundry Creditors'), name: 'Kirloskar Hydraulic Supply', code: 'CRD-001', openingBalance: 0, openingType: 'Cr', state: 'Maharashtra', gstin: '27AAACK4410P1Z2', creditLimit: 1200000 },
      { companyId: company.id, groupId: gId('Indirect Expenses'), name: 'Factory Rent & Utilities', code: 'EXP-001', openingBalance: 0, openingType: 'Dr', state: 'Maharashtra' },
      { companyId: company.id, groupId: gId('Indirect Expenses'), name: 'Staff Salaries', code: 'EXP-002', openingBalance: 0, openingType: 'Dr', state: 'Maharashtra' },
    ])
    .returning();

  const lId = (name: string) => insertedLedgers.find((l) => l.name === name)!.id;

  const insertedItems = await db
    .insert(stockItems)
    .values([
      {
        companyId: company.id,
        stockGroupId: insertedStockGroups[0].id,
        unitId: insertedUnits[0].id,
        godownId: insertedGodowns[0].id,
        name: 'PLC Controller Unit S7-Pro',
        sku: 'PLC-S7-400',
        category: 'Automation',
        hsnCode: '85371000',
        gstRate: 18,
        openingQty: 24,
        currentQty: 22,
        openingRate: 18500,
        standardSellingRate: 24000,
        batchNumber: 'BT-2604-A',
        manufacturingDate: '2026-04-01',
        expiryDate: '2029-03-31',
        trackBatches: true,
        reorderLevel: 6,
      },
      {
        companyId: company.id,
        stockGroupId: insertedStockGroups[1].id,
        unitId: insertedUnits[0].id,
        godownId: insertedGodowns[0].id,
        name: 'High-Pressure Servo Valve 40mm',
        sku: 'SRV-40-HD',
        category: 'Hydraulics',
        hsnCode: '84812000',
        gstRate: 18,
        openingQty: 45,
        currentQty: 50,
        openingRate: 6200,
        standardSellingRate: 8500,
        batchNumber: 'BT-2604-B',
        manufacturingDate: '2026-01-15',
        expiryDate: '2027-01-10',
        trackBatches: true,
        reorderLevel: 10,
      },
      {
        companyId: company.id,
        stockGroupId: insertedStockGroups[2].id,
        unitId: insertedUnits[3].id,
        godownId: insertedGodowns[1].id,
        name: '3-Phase VFD Control Panel 15kW',
        sku: 'VFD-15KW',
        category: 'Electrical',
        hsnCode: '85044090',
        gstRate: 18,
        openingQty: 12,
        currentQty: 10,
        openingRate: 32000,
        standardSellingRate: 42500,
        batchNumber: 'BT-2605-C',
        manufacturingDate: '2026-05-10',
        expiryDate: '2029-06-30',
        trackBatches: true,
        reorderLevel: 4,
      },
      {
        companyId: company.id,
        stockGroupId: insertedStockGroups[1].id,
        unitId: insertedUnits[1].id,
        godownId: insertedGodowns[1].id,
        name: 'Precision Stainless Flange Kit',
        sku: 'FLG-SS316',
        category: 'Hydraulics',
        hsnCode: '73072100',
        gstRate: 12,
        openingQty: 60,
        currentQty: 55,
        openingRate: 1850,
        standardSellingRate: 2600,
        batchNumber: 'BT-2604-D',
        manufacturingDate: '2026-04-05',
        expiryDate: '',
        trackBatches: true,
        reorderLevel: 15,
      },
    ])
    .returning();

  await db.insert(stockBatches).values([
    { companyId: company.id, stockItemId: insertedItems[0].id, godownId: insertedGodowns[0].id, batchNumber: 'BT-2604-A', manufacturingDate: '2026-04-01', expiryDate: '2029-03-31', openingQty: 16, currentQty: 14, costRate: 18500 },
    { companyId: company.id, stockItemId: insertedItems[0].id, godownId: insertedGodowns[1].id, batchNumber: 'BT-2609-A2', manufacturingDate: '2026-09-12', expiryDate: '2029-09-12', openingQty: 8, currentQty: 8, costRate: 18750 },
    { companyId: company.id, stockItemId: insertedItems[1].id, godownId: insertedGodowns[0].id, batchNumber: 'BT-2511-OLD', manufacturingDate: '2025-11-15', expiryDate: '2026-11-15', openingQty: 5, currentQty: 5, costRate: 6000 },
    { companyId: company.id, stockItemId: insertedItems[1].id, godownId: insertedGodowns[0].id, batchNumber: 'BT-2604-B', manufacturingDate: '2026-01-15', expiryDate: '2027-01-10', openingQty: 20, currentQty: 20, costRate: 6200 },
    { companyId: company.id, stockItemId: insertedItems[1].id, godownId: insertedGodowns[0].id, batchNumber: 'BT-2611-B2', manufacturingDate: '2026-11-05', expiryDate: '2028-11-05', openingQty: 25, currentQty: 25, costRate: 6200 },
    { companyId: company.id, stockItemId: insertedItems[2].id, godownId: insertedGodowns[1].id, batchNumber: 'BT-2605-C', manufacturingDate: '2026-05-10', expiryDate: '2029-06-30', openingQty: 12, currentQty: 10, costRate: 32000 },
    { companyId: company.id, stockItemId: insertedItems[3].id, godownId: insertedGodowns[1].id, batchNumber: 'BT-2604-D', manufacturingDate: '2026-04-05', expiryDate: '', openingQty: 60, currentQty: 55, costRate: 1850 },
  ]);

  // Sample Vouchers (Balanced double-entry)
  const sampleVouchers = [
    {
      v: {
        companyId: company.id,
        voucherType: 'Purchase',
        voucherNumber: 'PU/26-27/0001',
        voucherDate: '2026-11-12',
        financialYear: '2026-27',
        partyLedgerId: lId('Kirloskar Hydraulic Supply'),
        referenceNo: 'KHS/INV/4481',
        narration: 'Purchased 15 High-Pressure Servo Valves (Intra-State 18% GST)',
        totalAmount: 109740,
        taxableAmount: 93000,
        cgstAmount: 8370,
        sgstAmount: 8370,
        igstAmount: 0,
        gstType: 'Intra-State',
        status: 'Posted',
        createdBy: createdByUserId,
      },
      lines: [
        { ledgerId: lId('GST Purchases - Local'), entryType: 'Dr', amount: 93000, stockItemId: insertedItems[1].id, godownId: insertedGodowns[0].id, batchNumber: 'BT-2611-B2', manufacturingDate: '2026-11-05', expiryDate: '2028-11-05', quantity: 15, rate: 6200, gstRate: 18 },
        { ledgerId: lId('CGST'), entryType: 'Dr', amount: 8370 },
        { ledgerId: lId('SGST'), entryType: 'Dr', amount: 8370 },
        { ledgerId: lId('Kirloskar Hydraulic Supply'), entryType: 'Cr', amount: 109740 },
      ],
    },
    {
      v: {
        companyId: company.id,
        voucherType: 'Sales',
        voucherNumber: 'SL/26-27/0001',
        voucherDate: '2026-11-18',
        financialYear: '2026-27',
        partyLedgerId: lId('Mahindra Industrial Systems'),
        referenceNo: 'MIS/PO/992',
        narration: 'Supply of 10 Servo Valves + 2 PLC Controllers (Intra-State 18% GST)',
        totalAmount: 156940,
        taxableAmount: 133000,
        cgstAmount: 11970,
        sgstAmount: 11970,
        igstAmount: 0,
        gstType: 'Intra-State',
        status: 'Posted',
        createdBy: createdByUserId,
      },
      lines: [
        { ledgerId: lId('Mahindra Industrial Systems'), entryType: 'Dr', amount: 156940 },
        { ledgerId: lId('GST Sales - Local'), entryType: 'Cr', amount: 133000, stockItemId: insertedItems[0].id, godownId: insertedGodowns[0].id, batchNumber: 'BT-2604-A', manufacturingDate: '2026-04-01', expiryDate: '2029-03-31', quantity: 2, rate: 24000, gstRate: 18 },
        { ledgerId: lId('CGST'), entryType: 'Cr', amount: 11970 },
        { ledgerId: lId('SGST'), entryType: 'Cr', amount: 11970 },
      ],
    },
    {
      v: {
        companyId: company.id,
        voucherType: 'Sales',
        voucherNumber: 'SL/26-27/0002',
        voucherDate: '2026-11-24',
        financialYear: '2026-27',
        partyLedgerId: lId('Bengaluru Aero Components'),
        referenceNo: 'BAC/PO/2026/18',
        narration: 'Inter-state dispatch of 2 VFD Control Panels 15kW (IGST 18%)',
        totalAmount: 100300,
        taxableAmount: 85000,
        cgstAmount: 0,
        sgstAmount: 0,
        igstAmount: 15300,
        gstType: 'Inter-State',
        status: 'Posted',
        createdBy: createdByUserId,
      },
      lines: [
        { ledgerId: lId('Bengaluru Aero Components'), entryType: 'Dr', amount: 100300 },
        { ledgerId: lId('GST Sales - Inter-State'), entryType: 'Cr', amount: 85000, stockItemId: insertedItems[2].id, godownId: insertedGodowns[1].id, batchNumber: 'BT-2605-C', manufacturingDate: '2026-05-10', expiryDate: '2029-06-30', quantity: 2, rate: 42500, gstRate: 18 },
        { ledgerId: lId('IGST'), entryType: 'Cr', amount: 15300 },
      ],
    },
    {
      v: {
        companyId: company.id,
        voucherType: 'Receipt',
        voucherNumber: 'RCT/26-27/0001',
        voucherDate: '2026-11-26',
        financialYear: '2026-27',
        partyLedgerId: lId('Mahindra Industrial Systems'),
        referenceNo: 'NEFT-8829104',
        narration: 'Part settlement received against SL/26-27/0001 via NEFT',
        totalAmount: 100000,
        taxableAmount: 0,
        cgstAmount: 0,
        sgstAmount: 0,
        igstAmount: 0,
        gstType: 'None',
        status: 'Posted',
        createdBy: createdByUserId,
      },
      lines: [
        { ledgerId: lId('HDFC Bank Current A/c'), entryType: 'Dr', amount: 100000 },
        { ledgerId: lId('Mahindra Industrial Systems'), entryType: 'Cr', amount: 100000 },
      ],
    },
    {
      v: {
        companyId: company.id,
        voucherType: 'Payment',
        voucherNumber: 'PMT/26-27/0001',
        voucherDate: '2026-11-27',
        financialYear: '2026-27',
        partyLedgerId: lId('Factory Rent & Utilities'),
        referenceNo: 'RTGS-449012',
        narration: 'November industrial shed lease & power tariff',
        totalAmount: 48500,
        taxableAmount: 0,
        cgstAmount: 0,
        sgstAmount: 0,
        igstAmount: 0,
        gstType: 'None',
        status: 'Posted',
        createdBy: createdByUserId,
      },
      lines: [
        { ledgerId: lId('Factory Rent & Utilities'), entryType: 'Dr', amount: 48500 },
        { ledgerId: lId('HDFC Bank Current A/c'), entryType: 'Cr', amount: 48500 },
      ],
    },
    {
      v: {
        companyId: company.id,
        voucherType: 'Contra',
        voucherNumber: 'CNT/26-27/0001',
        voucherDate: '2026-11-28',
        financialYear: '2026-27',
        partyLedgerId: lId('Cash'),
        referenceNo: 'CHQ-00921',
        narration: 'Cash withdrawn from HDFC Current A/c for petty cash float',
        totalAmount: 25000,
        taxableAmount: 0,
        cgstAmount: 0,
        sgstAmount: 0,
        igstAmount: 0,
        gstType: 'None',
        status: 'Posted',
        createdBy: createdByUserId,
      },
      lines: [
        { ledgerId: lId('Cash'), entryType: 'Dr', amount: 25000 },
        { ledgerId: lId('HDFC Bank Current A/c'), entryType: 'Cr', amount: 25000 },
      ],
    },
  ];

  for (const item of sampleVouchers) {
    const [createdV] = await db.insert(vouchers).values(item.v).returning();
    await db.insert(voucherEntries).values(
      item.lines.map((line) => ({
        voucherId: createdV.id,
        companyId: company.id,
        ledgerId: line.ledgerId,
        entryType: line.entryType,
        amount: line.amount,
        stockItemId: line.stockItemId ?? null,
        godownId: line.godownId ?? null,
        batchNumber: line.batchNumber ?? '',
        manufacturingDate: ('manufacturingDate' in line ? line.manufacturingDate : '') ?? '',
        expiryDate: ('expiryDate' in line ? line.expiryDate : '') ?? '',
        quantity: line.quantity ?? 0,
        rate: line.rate ?? 0,
        gstRate: line.gstRate ?? 0,
      }))
    );
  }

  await db.insert(stockMovements).values([
    {
      companyId: company.id,
      movementType: 'Transfer',
      stockItemId: insertedItems[1].id,
      fromGodownId: insertedGodowns[0].id,
      toGodownId: insertedGodowns[1].id,
      batchNumber: 'BT-2604-B',
      manufacturingDate: '2026-01-15',
      expiryDate: '2027-01-10',
      quantity: 10,
      rate: 6200,
      movementDate: '2026-11-20',
      referenceNo: 'ST/26-27/001',
      notes: 'Inter-godown replenishment to Pune Hub',
      createdBy: createdByUserId,
    },
  ]);

  return company;
}
