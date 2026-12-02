import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateGstBreakdown,
  computeBalanceSheet,
  computeDashboardKpis,
  computeGstSummary,
  computeProfitAndLoss,
  computeTrialBalance,
  generateNextVoucherNumber,
  validateVoucherBalance,
} from './accountingEngine';
import type { AccountGroup, Ledger, StockItem, Voucher, VoucherEntry } from '../types/accounting';

test('calculateGstBreakdown splits intra-state into CGST + SGST equally', () => {
  const res = calculateGstBreakdown(10000, 18, 'Maharashtra', 'Maharashtra');
  assert.equal(res.gstType, 'Intra-State');
  assert.equal(res.cgstRate, 9);
  assert.equal(res.sgstRate, 9);
  assert.equal(res.cgstAmount, 900);
  assert.equal(res.sgstAmount, 900);
  assert.equal(res.igstAmount, 0);
  assert.equal(res.totalTax, 1800);
  assert.equal(res.grandTotal, 11800);
});

test('calculateGstBreakdown applies IGST for inter-state supply', () => {
  const res = calculateGstBreakdown(50000, 18, 'Maharashtra', 'Karnataka');
  assert.equal(res.gstType, 'Inter-State');
  assert.equal(res.cgstAmount, 0);
  assert.equal(res.sgstAmount, 0);
  assert.equal(res.igstAmount, 9000);
  assert.equal(res.grandTotal, 59000);
});

test('validateVoucherBalance enforces double-entry equality', () => {
  const balanced = validateVoucherBalance([
    { ledgerId: 1, entryType: 'Dr', amount: 11800 },
    { ledgerId: 2, entryType: 'Cr', amount: 10000 },
    { ledgerId: 3, entryType: 'Cr', amount: 900 },
    { ledgerId: 4, entryType: 'Cr', amount: 900 },
  ]);
  assert.equal(balanced.valid, true);
  assert.equal(balanced.totalDr, 11800);
  assert.equal(balanced.totalCr, 11800);

  const unbalanced = validateVoucherBalance([
    { ledgerId: 1, entryType: 'Dr', amount: 12000 },
    { ledgerId: 2, entryType: 'Cr', amount: 10000 },
  ]);
  assert.equal(unbalanced.valid, false);
  assert.equal(unbalanced.difference, 2000);
});

test('generateNextVoucherNumber increments sequential voucher numbers by FY', () => {
  const next = generateNextVoucherNumber('Sales', '2026-27', ['SL/26-27/0001', 'SL/26-27/0002', 'PU/26-27/0009']);
  assert.equal(next, 'SL/26-27/0003');
  const first = generateNextVoucherNumber('Receipt', '2026-27', []);
  assert.equal(first, 'RCT/26-27/0001');
});

test('Trial Balance, P&L, Balance Sheet, GST Summary, and Dashboard KPIs reconcile accurately', () => {
  const groups: AccountGroup[] = [
    { id: 1, companyId: 1, name: 'Capital Account', parentGroup: 'Primary', nature: 'Liabilities', isPrimary: true },
    { id: 2, companyId: 1, name: 'Bank Accounts', parentGroup: 'Current Assets', nature: 'Assets', isPrimary: true },
    { id: 3, companyId: 1, name: 'Sales Accounts', parentGroup: 'Primary', nature: 'Income', isPrimary: true },
    { id: 4, companyId: 1, name: 'Purchase Accounts', parentGroup: 'Primary', nature: 'Expenses', isPrimary: true },
    { id: 5, companyId: 1, name: 'Duties & Taxes', parentGroup: 'Current Liabilities', nature: 'Liabilities', isPrimary: true },
    { id: 6, companyId: 1, name: 'Sundry Debtors', parentGroup: 'Current Assets', nature: 'Assets', isPrimary: true },
    { id: 7, companyId: 1, name: 'Indirect Expenses', parentGroup: 'Primary', nature: 'Expenses', isPrimary: true },
  ];

  const ledgers: Ledger[] = [
    { id: 1, companyId: 1, groupId: 1, name: 'Owner Capital', code: 'CAP-01', openingBalance: 100000, openingType: 'Cr', gstin: '', state: 'Maharashtra', taxType: 'None', taxRate: 0, bankAccountNo: '', ifscCode: '', creditLimit: 0 },
    { id: 2, companyId: 1, groupId: 2, name: 'HDFC Current A/c', code: 'BNK-01', openingBalance: 100000, openingType: 'Dr', gstin: '', state: 'Maharashtra', taxType: 'None', taxRate: 0, bankAccountNo: '5020001122', ifscCode: 'HDFC0001', creditLimit: 0 },
    { id: 3, companyId: 1, groupId: 3, name: 'Sales - Local GST', code: 'SAL-01', openingBalance: 0, openingType: 'Cr', gstin: '', state: 'Maharashtra', taxType: 'None', taxRate: 0, bankAccountNo: '', ifscCode: '', creditLimit: 0 },
    { id: 4, companyId: 1, groupId: 4, name: 'Purchases - Local GST', code: 'PUR-01', openingBalance: 0, openingType: 'Dr', gstin: '', state: 'Maharashtra', taxType: 'None', taxRate: 0, bankAccountNo: '', ifscCode: '', creditLimit: 0 },
    { id: 5, companyId: 1, groupId: 5, name: 'CGST Output / Input', code: 'TAX-01', openingBalance: 0, openingType: 'Cr', gstin: '', state: 'Maharashtra', taxType: 'CGST', taxRate: 9, bankAccountNo: '', ifscCode: '', creditLimit: 0 },
    { id: 6, companyId: 1, groupId: 5, name: 'SGST Output / Input', code: 'TAX-02', openingBalance: 0, openingType: 'Cr', gstin: '', state: 'Maharashtra', taxType: 'SGST', taxRate: 9, bankAccountNo: '', ifscCode: '', creditLimit: 0 },
    { id: 7, companyId: 1, groupId: 6, name: 'Tata Engineering Ltd', code: 'DEB-01', openingBalance: 0, openingType: 'Dr', gstin: '27AAACT2727Q1ZW', state: 'Maharashtra', taxType: 'None', taxRate: 0, bankAccountNo: '', ifscCode: '', creditLimit: 500000 },
    { id: 8, companyId: 1, groupId: 7, name: 'Office Rent', code: 'EXP-01', openingBalance: 0, openingType: 'Dr', gstin: '', state: 'Maharashtra', taxType: 'None', taxRate: 0, bankAccountNo: '', ifscCode: '', creditLimit: 0 },
  ];

  const vouchers: Voucher[] = [
    {
      id: 101,
      companyId: 1,
      voucherType: 'Purchase',
      voucherNumber: 'PU/26-27/0001',
      voucherDate: '2026-04-05',
      financialYear: '2026-27',
      partyLedgerId: 2,
      referenceNo: 'SUP-901',
      narration: 'Purchased stock via bank',
      totalAmount: 23600,
      taxableAmount: 20000,
      cgstAmount: 1800,
      sgstAmount: 1800,
      igstAmount: 0,
      gstType: 'Intra-State',
      status: 'Posted',
    },
    {
      id: 102,
      companyId: 1,
      voucherType: 'Sales',
      voucherNumber: 'SL/26-27/0001',
      voucherDate: '2026-04-10',
      financialYear: '2026-27',
      partyLedgerId: 7,
      referenceNo: 'PO-55',
      narration: 'Sold industrial valves',
      totalAmount: 47200,
      taxableAmount: 40000,
      cgstAmount: 3600,
      sgstAmount: 3600,
      igstAmount: 0,
      gstType: 'Intra-State',
      status: 'Posted',
    },
    {
      id: 103,
      companyId: 1,
      voucherType: 'Payment',
      voucherNumber: 'PMT/26-27/0001',
      voucherDate: '2026-04-12',
      financialYear: '2026-27',
      partyLedgerId: 8,
      referenceNo: 'CHQ-101',
      narration: 'Paid April office rent',
      totalAmount: 5000,
      taxableAmount: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      gstType: 'None',
      status: 'Posted',
    },
  ];

  const entries: VoucherEntry[] = [
    // Purchase
    { id: 1, voucherId: 101, companyId: 1, ledgerId: 4, entryType: 'Dr', amount: 20000 },
    { id: 2, voucherId: 101, companyId: 1, ledgerId: 5, entryType: 'Dr', amount: 1800 },
    { id: 3, voucherId: 101, companyId: 1, ledgerId: 6, entryType: 'Dr', amount: 1800 },
    { id: 4, voucherId: 101, companyId: 1, ledgerId: 2, entryType: 'Cr', amount: 23600 },
    // Sales
    { id: 5, voucherId: 102, companyId: 1, ledgerId: 7, entryType: 'Dr', amount: 47200 },
    { id: 6, voucherId: 102, companyId: 1, ledgerId: 3, entryType: 'Cr', amount: 40000 },
    { id: 7, voucherId: 102, companyId: 1, ledgerId: 5, entryType: 'Cr', amount: 3600 },
    { id: 8, voucherId: 102, companyId: 1, ledgerId: 6, entryType: 'Cr', amount: 3600 },
    // Rent Payment
    { id: 9, voucherId: 103, companyId: 1, ledgerId: 8, entryType: 'Dr', amount: 5000 },
    { id: 10, voucherId: 103, companyId: 1, ledgerId: 2, entryType: 'Cr', amount: 5000 },
  ];

  const stockItems: StockItem[] = [
    {
      id: 1,
      companyId: 1,
      stockGroupId: 1,
      unitId: 1,
      godownId: 1,
      name: 'Precision Valve 2-inch',
      sku: 'PV-200',
      category: 'Hydraulics',
      hsnCode: '8481',
      gstRate: 18,
      openingQty: 10,
      currentQty: 10,
      openingRate: 1000,
      standardSellingRate: 1500,
      batchNumber: 'B-2026-01',
      manufacturingDate: '2026-04-01',
      expiryDate: '',
      trackBatches: true,
      reorderLevel: 3,
    },
  ];

  const tb = computeTrialBalance(ledgers, groups, vouchers, entries);
  assert.equal(tb.isBalanced, true);
  assert.equal(tb.totalClosingDr, tb.totalClosingCr);

  const pnl = computeProfitAndLoss(ledgers, groups, vouchers, entries, 10000);
  // Gross profit: Sales 40000 + Closing Stock 10000 - Purchases 20000 = 30000
  assert.equal(pnl.grossProfit, 30000);
  // Net profit: 30000 - Rent 5000 = 25000
  assert.equal(pnl.netProfit, 25000);

  const bs = computeBalanceSheet(ledgers, groups, vouchers, entries, 10000);
  // Assets: Bank (100000 - 23600 - 5000 = 71400) + Debtors (47200) + Closing Stock (10000) = 128600
  // Liabilities: Capital (100000) + Net GST payable (3600) + Net Profit (25000) = 128600
  assert.equal(bs.totalAssets, 128600);
  assert.equal(bs.totalLiabilities, 128600);
  assert.equal(bs.difference, 0);

  const gst = computeGstSummary(vouchers);
  assert.equal(gst.totalOutputGst, 7200);
  assert.equal(gst.totalInputItc, 3600);
  assert.equal(gst.netGstPayable, 3600);

  const kpis = computeDashboardKpis(ledgers, groups, vouchers, entries, stockItems);
  assert.equal(kpis.totalSales, 47200);
  assert.equal(kpis.totalPurchase, 23600);
  assert.equal(kpis.bankBalance, 71400);
  assert.equal(kpis.stockValue, 10000);
});
