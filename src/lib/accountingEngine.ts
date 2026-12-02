import type {
  AccountGroup,
  DrCr,
  Ledger,
  StockItem,
  Voucher,
  VoucherEntry,
  VoucherType,
} from '../types/accounting';

export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatINR(value: number, symbol = '₹'): string {
  const rounded = roundCurrency(value);
  const abs = Math.abs(rounded);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);
  return `${rounded < 0 ? '-' : ''}${symbol}${formatted}`;
}

export interface GstBreakdown {
  gstType: 'None' | 'Intra-State' | 'Inter-State';
  cgstRate: number;
  sgstRate: number;
  igstRate: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalTax: number;
  grandTotal: number;
}

export function calculateGstBreakdown(
  taxableAmount: number,
  gstRate: number,
  companyState: string,
  partyState: string
): GstBreakdown {
  const base = roundCurrency(Math.max(0, taxableAmount));
  const rate = Math.max(0, gstRate);

  if (base === 0 || rate === 0) {
    return {
      gstType: 'None',
      cgstRate: 0,
      sgstRate: 0,
      igstRate: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      totalTax: 0,
      grandTotal: base,
    };
  }

  const normalizedCompanyState = (companyState || '').trim().toLowerCase();
  const normalizedPartyState = (partyState || companyState || '').trim().toLowerCase();
  const isIntraState =
    normalizedCompanyState === '' ||
    normalizedPartyState === '' ||
    normalizedCompanyState === normalizedPartyState;

  if (isIntraState) {
    const halfRate = rate / 2;
    const cgstAmount = roundCurrency((base * halfRate) / 100);
    const sgstAmount = roundCurrency((base * halfRate) / 100);
    const totalTax = roundCurrency(cgstAmount + sgstAmount);
    return {
      gstType: 'Intra-State',
      cgstRate: halfRate,
      sgstRate: halfRate,
      igstRate: 0,
      cgstAmount,
      sgstAmount,
      igstAmount: 0,
      totalTax,
      grandTotal: roundCurrency(base + totalTax),
    };
  }

  const igstAmount = roundCurrency((base * rate) / 100);
  return {
    gstType: 'Inter-State',
    cgstRate: 0,
    sgstRate: 0,
    igstRate: rate,
    cgstAmount: 0,
    sgstAmount: 0,
    igstAmount,
    totalTax: igstAmount,
    grandTotal: roundCurrency(base + igstAmount),
  };
}

export interface VoucherValidationResult {
  valid: boolean;
  totalDr: number;
  totalCr: number;
  difference: number;
  error?: string;
}

export function validateVoucherBalance(
  entries: Array<{ ledgerId: number; entryType: DrCr; amount: number }>
): VoucherValidationResult {
  if (!entries || entries.length < 2) {
    return {
      valid: false,
      totalDr: 0,
      totalCr: 0,
      difference: 0,
      error: 'A voucher must contain at least one Debit and one Credit line.',
    };
  }

  let totalDr = 0;
  let totalCr = 0;

  for (const line of entries) {
    if (!line.ledgerId || line.ledgerId <= 0) {
      return {
        valid: false,
        totalDr,
        totalCr,
        difference: roundCurrency(totalDr - totalCr),
        error: 'Every voucher line must reference a valid ledger.',
      };
    }
    if (!Number.isFinite(line.amount) || line.amount <= 0) {
      return {
        valid: false,
        totalDr,
        totalCr,
        difference: roundCurrency(totalDr - totalCr),
        error: 'All voucher entry amounts must be greater than zero.',
      };
    }
    if (line.entryType === 'Dr') {
      totalDr = roundCurrency(totalDr + line.amount);
    } else {
      totalCr = roundCurrency(totalCr + line.amount);
    }
  }

  const difference = roundCurrency(Math.abs(totalDr - totalCr));
  if (difference > 0.01) {
    return {
      valid: false,
      totalDr,
      totalCr,
      difference,
      error: `Voucher is out of balance by ${formatINR(difference)} (Dr ${formatINR(totalDr)} vs Cr ${formatINR(totalCr)}).`,
    };
  }

  return {
    valid: true,
    totalDr,
    totalCr,
    difference: 0,
  };
}

const VOUCHER_PREFIX_MAP: Record<VoucherType, string> = {
  Sales: 'SL',
  Purchase: 'PU',
  Payment: 'PMT',
  Receipt: 'RCT',
  Contra: 'CNT',
  Journal: 'JRN',
  'Debit Note': 'DN',
  'Credit Note': 'CN',
};

export function generateNextVoucherNumber(
  voucherType: VoucherType,
  financialYear: string,
  existingNumbers: string[]
): string {
  const prefix = VOUCHER_PREFIX_MAP[voucherType] || 'VCH';
  const fyShort = financialYear.replace(/^20/, '').replace(/-20/, '-');
  const pattern = new RegExp(`^${prefix}/${fyShort.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/(\\d+)$`);

  let maxSeq = 0;
  for (const num of existingNumbers) {
    const match = pattern.exec(num.trim());
    if (match) {
      const seq = Number.parseInt(match[1], 10);
      if (seq > maxSeq) maxSeq = seq;
    }
  }

  return `${prefix}/${fyShort}/${String(maxSeq + 1).padStart(4, '0')}`;
}

export interface LedgerBalanceRow {
  ledgerId: number;
  ledgerName: string;
  ledgerCode: string;
  groupId: number;
  groupName: string;
  nature: AccountGroup['nature'];
  openingDr: number;
  openingCr: number;
  periodDr: number;
  periodCr: number;
  closingDr: number;
  closingCr: number;
  netBalance: number; // positive = Dr, negative = Cr
  closingSide: DrCr;
}

export function computeLedgerBalances(
  ledgers: Ledger[],
  groups: AccountGroup[],
  vouchers: Voucher[],
  entries: VoucherEntry[],
  financialYearFilter?: string
): LedgerBalanceRow[] {
  const groupMap = new Map<number, AccountGroup>();
  for (const g of groups) {
    groupMap.set(g.id, g);
  }

  const validVoucherIds = new Set<number>();
  for (const v of vouchers) {
    if (v.status === 'Cancelled') continue;
    if (financialYearFilter && financialYearFilter !== 'ALL' && v.financialYear !== financialYearFilter) {
      continue;
    }
    validVoucherIds.add(v.id);
  }

  const periodSums = new Map<number, { dr: number; cr: number }>();
  for (const e of entries) {
    if (!validVoucherIds.has(e.voucherId)) continue;
    const current = periodSums.get(e.ledgerId) || { dr: 0, cr: 0 };
    if (e.entryType === 'Dr') {
      current.dr = roundCurrency(current.dr + e.amount);
    } else {
      current.cr = roundCurrency(current.cr + e.amount);
    }
    periodSums.set(e.ledgerId, current);
  }

  return ledgers.map((l) => {
    const group = groupMap.get(l.groupId);
    const openingDr = l.openingType === 'Dr' ? roundCurrency(l.openingBalance) : 0;
    const openingCr = l.openingType === 'Cr' ? roundCurrency(l.openingBalance) : 0;
    const period = periodSums.get(l.id) || { dr: 0, cr: 0 };

    const net = roundCurrency(openingDr + period.dr - (openingCr + period.cr));
    const closingDr = net >= 0 ? net : 0;
    const closingCr = net < 0 ? Math.abs(net) : 0;

    return {
      ledgerId: l.id,
      ledgerName: l.name,
      ledgerCode: l.code,
      groupId: l.groupId,
      groupName: group?.name || 'Unclassified',
      nature: group?.nature || 'Assets',
      openingDr,
      openingCr,
      periodDr: period.dr,
      periodCr: period.cr,
      closingDr,
      closingCr,
      netBalance: net,
      closingSide: net >= 0 ? 'Dr' : 'Cr',
    };
  });
}

export interface TrialBalanceReport {
  rows: LedgerBalanceRow[];
  totalOpeningDr: number;
  totalOpeningCr: number;
  totalPeriodDr: number;
  totalPeriodCr: number;
  totalClosingDr: number;
  totalClosingCr: number;
  difference: number;
  isBalanced: boolean;
}

export function computeTrialBalance(
  ledgers: Ledger[],
  groups: AccountGroup[],
  vouchers: Voucher[],
  entries: VoucherEntry[],
  financialYearFilter?: string
): TrialBalanceReport {
  const rows = computeLedgerBalances(ledgers, groups, vouchers, entries, financialYearFilter);
  const totalOpeningDr = roundCurrency(rows.reduce((s, r) => s + r.openingDr, 0));
  const totalOpeningCr = roundCurrency(rows.reduce((s, r) => s + r.openingCr, 0));
  const totalPeriodDr = roundCurrency(rows.reduce((s, r) => s + r.periodDr, 0));
  const totalPeriodCr = roundCurrency(rows.reduce((s, r) => s + r.periodCr, 0));
  const totalClosingDr = roundCurrency(rows.reduce((s, r) => s + r.closingDr, 0));
  const totalClosingCr = roundCurrency(rows.reduce((s, r) => s + r.closingCr, 0));
  const difference = roundCurrency(Math.abs(totalClosingDr - totalClosingCr));

  return {
    rows,
    totalOpeningDr,
    totalOpeningCr,
    totalPeriodDr,
    totalPeriodCr,
    totalClosingDr,
    totalClosingCr,
    difference,
    isBalanced: difference <= 0.01,
  };
}

export function computeClosingStockValue(stockItems: StockItem[]): number {
  return roundCurrency(
    stockItems.reduce((sum, item) => sum + Math.max(0, item.currentQty) * Math.max(0, item.openingRate), 0)
  );
}

export interface ProfitAndLossReport {
  directIncome: Array<{ name: string; amount: number }>;
  indirectIncome: Array<{ name: string; amount: number }>;
  directExpenses: Array<{ name: string; amount: number }>;
  indirectExpenses: Array<{ name: string; amount: number }>;
  closingStock: number;
  totalSalesAndDirectIncome: number;
  totalDirectExpenses: number;
  grossProfit: number;
  totalIndirectIncome: number;
  totalIndirectExpenses: number;
  netProfit: number;
}

export function computeProfitAndLoss(
  ledgers: Ledger[],
  groups: AccountGroup[],
  vouchers: Voucher[],
  entries: VoucherEntry[],
  closingStockValue: number,
  financialYearFilter?: string
): ProfitAndLossReport {
  const balances = computeLedgerBalances(ledgers, groups, vouchers, entries, financialYearFilter);

  const directIncome: Array<{ name: string; amount: number }> = [];
  const indirectIncome: Array<{ name: string; amount: number }> = [];
  const directExpenses: Array<{ name: string; amount: number }> = [];
  const indirectExpenses: Array<{ name: string; amount: number }> = [];

  for (const row of balances) {
    if (row.nature === 'Income') {
      // Credit balances are positive income
      const amt = roundCurrency(row.closingCr - row.closingDr);
      if (amt === 0) continue;
      if (row.groupName.toLowerCase().includes('indirect')) {
        indirectIncome.push({ name: row.ledgerName, amount: amt });
      } else {
        directIncome.push({ name: row.ledgerName, amount: amt });
      }
    } else if (row.nature === 'Expenses') {
      // Debit balances are positive expense
      const amt = roundCurrency(row.closingDr - row.closingCr);
      if (amt === 0) continue;
      const gLower = row.groupName.toLowerCase();
      if (gLower.includes('indirect')) {
        indirectExpenses.push({ name: row.ledgerName, amount: amt });
      } else if (gLower.includes('purchase') || gLower.includes('direct')) {
        directExpenses.push({ name: row.ledgerName, amount: amt });
      } else {
        indirectExpenses.push({ name: row.ledgerName, amount: amt });
      }
    }
  }

  const totalSalesAndDirectIncome = roundCurrency(directIncome.reduce((s, x) => s + x.amount, 0));
  const totalDirectExpenses = roundCurrency(directExpenses.reduce((s, x) => s + x.amount, 0));
  const grossProfit = roundCurrency(totalSalesAndDirectIncome + closingStockValue - totalDirectExpenses);

  const totalIndirectIncome = roundCurrency(indirectIncome.reduce((s, x) => s + x.amount, 0));
  const totalIndirectExpenses = roundCurrency(indirectExpenses.reduce((s, x) => s + x.amount, 0));
  const netProfit = roundCurrency(grossProfit + totalIndirectIncome - totalIndirectExpenses);

  return {
    directIncome,
    indirectIncome,
    directExpenses,
    indirectExpenses,
    closingStock: roundCurrency(closingStockValue),
    totalSalesAndDirectIncome,
    totalDirectExpenses,
    grossProfit,
    totalIndirectIncome,
    totalIndirectExpenses,
    netProfit,
  };
}

export interface BalanceSheetReport {
  liabilities: Array<{ groupName: string; amount: number }>;
  assets: Array<{ groupName: string; amount: number }>;
  netProfit: number;
  closingStock: number;
  totalLiabilities: number;
  totalAssets: number;
  difference: number;
}

export function computeBalanceSheet(
  ledgers: Ledger[],
  groups: AccountGroup[],
  vouchers: Voucher[],
  entries: VoucherEntry[],
  closingStockValue: number,
  financialYearFilter?: string
): BalanceSheetReport {
  const balances = computeLedgerBalances(ledgers, groups, vouchers, entries, financialYearFilter);
  const pnl = computeProfitAndLoss(ledgers, groups, vouchers, entries, closingStockValue, financialYearFilter);

  const liabilityByGroup = new Map<string, number>();
  const assetByGroup = new Map<string, number>();

  for (const row of balances) {
    if (row.nature === 'Liabilities') {
      const amt = roundCurrency(row.closingCr - row.closingDr);
      if (amt !== 0) {
        liabilityByGroup.set(row.groupName, roundCurrency((liabilityByGroup.get(row.groupName) || 0) + amt));
      }
    } else if (row.nature === 'Assets') {
      const amt = roundCurrency(row.closingDr - row.closingCr);
      if (amt !== 0) {
        assetByGroup.set(row.groupName, roundCurrency((assetByGroup.get(row.groupName) || 0) + amt));
      }
    }
  }

  const liabilities: Array<{ groupName: string; amount: number }> = Array.from(liabilityByGroup.entries()).map(
    ([groupName, amount]) => ({ groupName, amount })
  );
  const assets: Array<{ groupName: string; amount: number }> = Array.from(assetByGroup.entries()).map(
    ([groupName, amount]) => ({ groupName, amount })
  );

  if (closingStockValue > 0) {
    assets.push({ groupName: 'Closing Stock (Inventory)', amount: roundCurrency(closingStockValue) });
  }

  if (pnl.netProfit >= 0) {
    liabilities.push({ groupName: 'Profit & Loss A/c (Net Profit)', amount: pnl.netProfit });
  } else {
    assets.push({ groupName: 'Profit & Loss A/c (Net Loss)', amount: Math.abs(pnl.netProfit) });
  }

  const totalLiabilities = roundCurrency(liabilities.reduce((s, r) => s + r.amount, 0));
  const totalAssets = roundCurrency(assets.reduce((s, r) => s + r.amount, 0));

  return {
    liabilities,
    assets,
    netProfit: pnl.netProfit,
    closingStock: roundCurrency(closingStockValue),
    totalLiabilities,
    totalAssets,
    difference: roundCurrency(Math.abs(totalAssets - totalLiabilities)),
  };
}

export interface GstSummaryReport {
  salesCount: number;
  salesTaxable: number;
  outputCgst: number;
  outputSgst: number;
  outputIgst: number;
  totalOutputGst: number;
  purchaseCount: number;
  purchaseTaxable: number;
  inputCgst: number;
  inputSgst: number;
  inputIgst: number;
  totalInputItc: number;
  netCgstPayable: number;
  netSgstPayable: number;
  netIgstPayable: number;
  netGstPayable: number;
}

export function computeGstSummary(vouchers: Voucher[], financialYearFilter?: string): GstSummaryReport {
  let salesCount = 0;
  let salesTaxable = 0;
  let outputCgst = 0;
  let outputSgst = 0;
  let outputIgst = 0;

  let purchaseCount = 0;
  let purchaseTaxable = 0;
  let inputCgst = 0;
  let inputSgst = 0;
  let inputIgst = 0;

  for (const v of vouchers) {
    if (v.status === 'Cancelled') continue;
    if (financialYearFilter && financialYearFilter !== 'ALL' && v.financialYear !== financialYearFilter) {
      continue;
    }

    if (v.voucherType === 'Sales') {
      salesCount += 1;
      salesTaxable = roundCurrency(salesTaxable + v.taxableAmount);
      outputCgst = roundCurrency(outputCgst + v.cgstAmount);
      outputSgst = roundCurrency(outputSgst + v.sgstAmount);
      outputIgst = roundCurrency(outputIgst + v.igstAmount);
    } else if (v.voucherType === 'Credit Note') {
      salesTaxable = roundCurrency(salesTaxable - v.taxableAmount);
      outputCgst = roundCurrency(outputCgst - v.cgstAmount);
      outputSgst = roundCurrency(outputSgst - v.sgstAmount);
      outputIgst = roundCurrency(outputIgst - v.igstAmount);
    } else if (v.voucherType === 'Purchase') {
      purchaseCount += 1;
      purchaseTaxable = roundCurrency(purchaseTaxable + v.taxableAmount);
      inputCgst = roundCurrency(inputCgst + v.cgstAmount);
      inputSgst = roundCurrency(inputSgst + v.sgstAmount);
      inputIgst = roundCurrency(inputIgst + v.igstAmount);
    } else if (v.voucherType === 'Debit Note') {
      purchaseTaxable = roundCurrency(purchaseTaxable - v.taxableAmount);
      inputCgst = roundCurrency(inputCgst - v.cgstAmount);
      inputSgst = roundCurrency(inputSgst - v.sgstAmount);
      inputIgst = roundCurrency(inputIgst - v.igstAmount);
    }
  }

  const totalOutputGst = roundCurrency(outputCgst + outputSgst + outputIgst);
  const totalInputItc = roundCurrency(inputCgst + inputSgst + inputIgst);

  return {
    salesCount,
    salesTaxable,
    outputCgst,
    outputSgst,
    outputIgst,
    totalOutputGst,
    purchaseCount,
    purchaseTaxable,
    inputCgst,
    inputSgst,
    inputIgst,
    totalInputItc,
    netCgstPayable: roundCurrency(outputCgst - inputCgst),
    netSgstPayable: roundCurrency(outputSgst - inputSgst),
    netIgstPayable: roundCurrency(outputIgst - inputIgst),
    netGstPayable: roundCurrency(totalOutputGst - totalInputItc),
  };
}

export interface DashboardKpis {
  totalSales: number;
  totalPurchase: number;
  cashBalance: number;
  bankBalance: number;
  stockValue: number;
  receivables: number;
  payables: number;
  voucherCount: number;
  dailyTransactions: Array<{ date: string; sales: number; purchase: number; count: number }>;
}

export function computeDashboardKpis(
  ledgers: Ledger[],
  groups: AccountGroup[],
  vouchers: Voucher[],
  entries: VoucherEntry[],
  stockItems: StockItem[],
  financialYearFilter?: string
): DashboardKpis {
  const balances = computeLedgerBalances(ledgers, groups, vouchers, entries, financialYearFilter);
  const activeVouchers = vouchers.filter(
    (v) =>
      v.status !== 'Cancelled' &&
      (!financialYearFilter || financialYearFilter === 'ALL' || v.financialYear === financialYearFilter)
  );

  const totalSales = roundCurrency(
    activeVouchers
      .filter((v) => v.voucherType === 'Sales')
      .reduce((s, v) => s + v.totalAmount, 0)
  );
  const totalPurchase = roundCurrency(
    activeVouchers
      .filter((v) => v.voucherType === 'Purchase')
      .reduce((s, v) => s + v.totalAmount, 0)
  );

  let cashBalance = 0;
  let bankBalance = 0;
  let receivables = 0;
  let payables = 0;

  for (const row of balances) {
    const g = row.groupName.toLowerCase();
    if (g.includes('cash')) {
      cashBalance = roundCurrency(cashBalance + row.netBalance);
    } else if (g.includes('bank')) {
      bankBalance = roundCurrency(bankBalance + row.netBalance);
    } else if (g.includes('debtor')) {
      receivables = roundCurrency(receivables + Math.max(0, row.netBalance));
    } else if (g.includes('creditor')) {
      payables = roundCurrency(payables + Math.max(0, -row.netBalance));
    }
  }

  const dailyMap = new Map<string, { date: string; sales: number; purchase: number; count: number }>();
  for (const v of activeVouchers) {
    const bucket = dailyMap.get(v.voucherDate) || {
      date: v.voucherDate,
      sales: 0,
      purchase: 0,
      count: 0,
    };
    bucket.count += 1;
    if (v.voucherType === 'Sales') bucket.sales = roundCurrency(bucket.sales + v.totalAmount);
    if (v.voucherType === 'Purchase') bucket.purchase = roundCurrency(bucket.purchase + v.totalAmount);
    dailyMap.set(v.voucherDate, bucket);
  }

  const dailyTransactions = Array.from(dailyMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-10);

  return {
    totalSales,
    totalPurchase,
    cashBalance,
    bankBalance,
    stockValue: computeClosingStockValue(stockItems),
    receivables,
    payables,
    voucherCount: activeVouchers.length,
    dailyTransactions,
  };
}
