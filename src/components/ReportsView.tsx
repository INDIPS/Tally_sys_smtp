import React, { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import {
  computeBalanceSheet,
  computeClosingStockValue,
  computeLedgerBalances,
  computeProfitAndLoss,
  computeTrialBalance,
  formatINR,
  roundCurrency,
} from '../lib/accountingEngine';
import { downloadCsv, downloadExcelXml } from '../lib/exportUtils';
import type { CompanyWorkspaceData, Voucher } from '../types/accounting';

interface ReportsViewProps {
  workspace: CompanyWorkspaceData;
  financialYear: string;
  initialReportTab?: string;
  onPrintVoucher: (voucher: Voucher) => void;
}

const REPORT_TABS = [
  { id: 'trial-balance', label: 'Trial Balance' },
  { id: 'profit-loss', label: 'Profit & Loss' },
  { id: 'balance-sheet', label: 'Balance Sheet' },
  { id: 'day-book', label: 'Day Book' },
  { id: 'cash-book', label: 'Cash Book' },
  { id: 'bank-book', label: 'Bank Book' },
  { id: 'ledger', label: 'Ledger Report' },
  { id: 'stock-summary', label: 'Stock Summary' },
  { id: 'outstanding', label: 'Outstanding' },
] as const;

export const ReportsView: React.FC<ReportsViewProps> = ({
  workspace,
  financialYear,
  initialReportTab = 'trial-balance',
  onPrintVoucher,
}) => {
  const parsedInitial = initialReportTab.startsWith('ledger:') ? 'ledger' : initialReportTab;
  const parsedLedgerId = initialReportTab.startsWith('ledger:')
    ? Number(initialReportTab.split(':')[1])
    : workspace.ledgers[0]?.id || 0;

  const [activeTab, setActiveTab] = useState<string>(parsedInitial);
  const [selectedLedgerId, setSelectedLedgerId] = useState<number>(parsedLedgerId);

  const symbol = workspace.company.currencySymbol || '₹';
  const closingStock = useMemo(() => computeClosingStockValue(workspace.stockItems), [workspace.stockItems]);
  const groupMap = useMemo(() => new Map(workspace.groups.map((g) => [g.id, g])), [workspace.groups]);
  const ledgerMap = useMemo(() => new Map(workspace.ledgers.map((l) => [l.id, l])), [workspace.ledgers]);
  const voucherMap = useMemo(() => new Map(workspace.vouchers.map((v) => [v.id, v])), [workspace.vouchers]);
  const unitMap = useMemo(() => new Map(workspace.units.map((u) => [u.id, u.symbol])), [workspace.units]);
  const godownMap = useMemo(() => new Map(workspace.godowns.map((g) => [g.id, g.name])), [workspace.godowns]);

  const trialBalance = useMemo(
    () =>
      computeTrialBalance(
        workspace.ledgers,
        workspace.groups,
        workspace.vouchers,
        workspace.voucherEntries,
        financialYear
      ),
    [workspace, financialYear]
  );

  const pnl = useMemo(
    () =>
      computeProfitAndLoss(
        workspace.ledgers,
        workspace.groups,
        workspace.vouchers,
        workspace.voucherEntries,
        closingStock,
        financialYear
      ),
    [workspace, closingStock, financialYear]
  );

  const balanceSheet = useMemo(
    () =>
      computeBalanceSheet(
        workspace.ledgers,
        workspace.groups,
        workspace.vouchers,
        workspace.voucherEntries,
        closingStock,
        financialYear
      ),
    [workspace, closingStock, financialYear]
  );

  const ledgerBalances = useMemo(
    () =>
      computeLedgerBalances(
        workspace.ledgers,
        workspace.groups,
        workspace.vouchers,
        workspace.voucherEntries,
        financialYear
      ),
    [workspace, financialYear]
  );

  const dayBookVouchers = useMemo(
    () =>
      workspace.vouchers.filter(
        (v) => financialYear === 'ALL' || v.financialYear === financialYear
      ),
    [workspace.vouchers, financialYear]
  );

  const cashBookEntries = useMemo(() => {
    const cashIds = new Set(
      workspace.ledgers
        .filter((l) => groupMap.get(l.groupId)?.name.toLowerCase().includes('cash'))
        .map((l) => l.id)
    );
    return workspace.voucherEntries
      .filter((e) => cashIds.has(e.ledgerId))
      .map((e) => ({ entry: e, voucher: voucherMap.get(e.voucherId) }))
      .filter((x) => x.voucher && x.voucher.status !== 'Cancelled');
  }, [workspace, groupMap, voucherMap]);

  const bankBookEntries = useMemo(() => {
    const bankIds = new Set(
      workspace.ledgers
        .filter((l) => groupMap.get(l.groupId)?.name.toLowerCase().includes('bank'))
        .map((l) => l.id)
    );
    return workspace.voucherEntries
      .filter((e) => bankIds.has(e.ledgerId))
      .map((e) => ({ entry: e, voucher: voucherMap.get(e.voucherId) }))
      .filter((x) => x.voucher && x.voucher.status !== 'Cancelled');
  }, [workspace, groupMap, voucherMap]);

  const selectedLedgerEntries = useMemo(() => {
    const lId = selectedLedgerId || workspace.ledgers[0]?.id || 0;
    return workspace.voucherEntries
      .filter((e) => e.ledgerId === lId)
      .map((e) => ({ entry: e, voucher: voucherMap.get(e.voucherId) }))
      .filter((x) => x.voucher && x.voucher.status !== 'Cancelled');
  }, [workspace, selectedLedgerId, voucherMap]);

  const outstandingDebtors = useMemo(
    () => ledgerBalances.filter((r) => r.groupName.toLowerCase().includes('debtor') && r.netBalance > 0),
    [ledgerBalances]
  );
  const outstandingCreditors = useMemo(
    () => ledgerBalances.filter((r) => r.groupName.toLowerCase().includes('creditor') && r.netBalance < 0),
    [ledgerBalances]
  );

  const exportCurrentReport = (format: 'xls' | 'csv') => {
    const fn = format === 'xls' ? downloadExcelXml : (name: string, _sheet: string, h: string[], r: Array<Array<string | number>>) => downloadCsv(name, h, r);
    const ext = format === 'xls' ? 'xls' : 'csv';
    const prefix = `${workspace.company.name.replace(/\s+/g, '_')}_${activeTab}.${ext}`;

    if (activeTab === 'trial-balance') {
      fn(
        prefix,
        'Trial Balance',
        ['Ledger', 'Group', 'Opening Dr', 'Opening Cr', 'Period Dr', 'Period Cr', 'Closing Dr', 'Closing Cr'],
        trialBalance.rows.map((r) => [r.ledgerName, r.groupName, r.openingDr, r.openingCr, r.periodDr, r.periodCr, r.closingDr, r.closingCr])
      );
    } else if (activeTab === 'day-book') {
      fn(
        prefix,
        'Day Book',
        ['Date', 'Voucher No', 'Type', 'Party', 'Total Amount', 'Status'],
        dayBookVouchers.map((v) => [v.voucherDate, v.voucherNumber, v.voucherType, v.partyLedgerId ? ledgerMap.get(v.partyLedgerId)?.name || '' : v.narration, v.totalAmount, v.status])
      );
    } else if (activeTab === 'stock-summary') {
      fn(
        prefix,
        'Stock Summary',
        ['SKU', 'Item', 'Godown', 'Qty', 'Unit', 'Cost Rate', 'Value'],
        workspace.stockItems.map((s) => [s.sku, s.name, s.godownId ? godownMap.get(s.godownId) || '' : '', s.currentQty, unitMap.get(s.unitId) || '', s.openingRate, roundCurrency(s.currentQty * s.openingRate)])
      );
    } else {
      fn(
        prefix,
        'Financial Report',
        ['Ledger / Head', 'Group', 'Closing Dr', 'Closing Cr'],
        trialBalance.rows.map((r) => [r.ledgerName, r.groupName, r.closingDr, r.closingCr])
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Financial &amp; Management Reports (F12)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {workspace.company.name} · FY {financialYear} · Real-time reconciled books
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-1.5 rounded-md bg-teal-800 hover:bg-teal-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / PDF</span>
          </button>
          <button
            type="button"
            onClick={() => exportCurrentReport('xls')}
            className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Excel (.xls)</span>
          </button>
          <button
            type="button"
            onClick={() => exportCurrentReport('csv')}
            className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            CSV
          </button>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="no-print flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
        {REPORT_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap transition-colors ${
              activeTab === t.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. TRIAL BALANCE */}
      {activeTab === 'trial-balance' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold">Trial Balance</h2>
            <span
              className={`font-mono text-xs font-semibold ${
                trialBalance.isBalanced ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'
              }`}
            >
              {trialBalance.isBalanced
                ? 'Books Balanced (Dr = Cr)'
                : `Difference: ${formatINR(trialBalance.difference, symbol)}`}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Ledger Account</th>
                  <th className="py-2.5 px-4 font-semibold">Group</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Opening Bal.</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Period Dr</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Period Cr</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Closing Dr</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Closing Cr</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {trialBalance.rows.map((r) => (
                  <tr key={r.ledgerId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2 px-4 font-medium">{r.ledgerName}</td>
                    <td className="py-2 px-4 text-slate-500 dark:text-slate-400">{r.groupName}</td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {r.openingDr > 0
                        ? `${formatINR(r.openingDr, symbol)} Dr`
                        : r.openingCr > 0
                          ? `${formatINR(r.openingCr, symbol)} Cr`
                          : '—'}
                    </td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums whitespace-nowrap">{r.periodDr > 0 ? formatINR(r.periodDr, symbol) : '—'}</td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums whitespace-nowrap">{r.periodCr > 0 ? formatINR(r.periodCr, symbol) : '—'}</td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums font-medium whitespace-nowrap">{r.closingDr > 0 ? formatINR(r.closingDr, symbol) : '—'}</td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums font-medium whitespace-nowrap">{r.closingCr > 0 ? formatINR(r.closingCr, symbol) : '—'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50 dark:bg-slate-950 border-t-2 border-slate-300 dark:border-slate-700 font-semibold">
                <tr>
                  <td colSpan={3} className="py-3 px-4">Grand Total</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{formatINR(trialBalance.totalPeriodDr, symbol)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{formatINR(trialBalance.totalPeriodCr, symbol)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{formatINR(trialBalance.totalClosingDr, symbol)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{formatINR(trialBalance.totalClosingCr, symbol)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}

      {/* 2. PROFIT & LOSS A/C */}
      {activeTab === 'profit-loss' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-semibold">
              Expenditure (Debit)
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div>
                <div className="font-semibold text-slate-500 mb-2">Direct Expenses &amp; Purchases</div>
                {pnl.directExpenses.map((e) => (
                  <div key={e.name} className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                    <span>{e.name}</span>
                    <span className="font-mono tabular-nums">{formatINR(e.amount, symbol)}</span>
                  </div>
                ))}
                {pnl.grossProfit >= 0 && (
                  <div className="flex justify-between py-1.5 font-semibold text-teal-800 dark:text-teal-300">
                    <span>Gross Profit c/o</span>
                    <span className="font-mono tabular-nums">{formatINR(pnl.grossProfit, symbol)}</span>
                  </div>
                )}
              </div>

              <div>
                <div className="font-semibold text-slate-500 mb-2">Indirect Expenses</div>
                {pnl.indirectExpenses.map((e) => (
                  <div key={e.name} className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                    <span>{e.name}</span>
                    <span className="font-mono tabular-nums">{formatINR(e.amount, symbol)}</span>
                  </div>
                ))}
                {pnl.netProfit >= 0 && (
                  <div className="flex justify-between py-2 mt-2 border-t-2 border-slate-300 dark:border-slate-700 font-bold text-emerald-700 dark:text-emerald-400 text-sm">
                    <span>Net Profit Transferred to Capital</span>
                    <span className="font-mono tabular-nums">{formatINR(pnl.netProfit, symbol)}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-semibold">
              Income (Credit)
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div>
                <div className="font-semibold text-slate-500 mb-2">Sales Accounts &amp; Direct Income</div>
                {pnl.directIncome.map((i) => (
                  <div key={i.name} className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                    <span>{i.name}</span>
                    <span className="font-mono tabular-nums">{formatINR(i.amount, symbol)}</span>
                  </div>
                ))}
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span>Closing Stock Valuation</span>
                  <span className="font-mono tabular-nums">{formatINR(pnl.closingStock, symbol)}</span>
                </div>
              </div>

              <div>
                <div className="font-semibold text-slate-500 mb-2">Indirect Incomes</div>
                {pnl.indirectIncome.length === 0 ? (
                  <div className="text-slate-400 py-1">No indirect income recorded.</div>
                ) : (
                  pnl.indirectIncome.map((i) => (
                    <div key={i.name} className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                      <span>{i.name}</span>
                      <span className="font-mono tabular-nums">{formatINR(i.amount, symbol)}</span>
                    </div>
                  ))
                )}
                {pnl.netProfit < 0 && (
                  <div className="flex justify-between py-2 mt-2 border-t-2 border-slate-300 dark:border-slate-700 font-bold text-red-600 text-sm">
                    <span>Net Loss</span>
                    <span className="font-mono tabular-nums">{formatINR(Math.abs(pnl.netProfit), symbol)}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 3. BALANCE SHEET */}
      {activeTab === 'balance-sheet' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden flex flex-col justify-between">
            <div>
              <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-semibold">
                Liabilities &amp; Capital
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {balanceSheet.liabilities.map((l) => (
                  <div key={l.groupName} className="px-5 py-3 flex justify-between">
                    <span className="font-medium">{l.groupName}</span>
                    <span className="font-mono tabular-nums font-semibold">{formatINR(l.amount, symbol)}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950 border-t-2 border-slate-300 dark:border-slate-700 flex justify-between text-sm font-bold">
              <span>Total Liabilities</span>
              <span className="font-mono tabular-nums">{formatINR(balanceSheet.totalLiabilities, symbol)}</span>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden flex flex-col justify-between">
            <div>
              <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-semibold">
                Assets
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {balanceSheet.assets.map((a) => (
                  <div key={a.groupName} className="px-5 py-3 flex justify-between">
                    <span className="font-medium">{a.groupName}</span>
                    <span className="font-mono tabular-nums font-semibold">{formatINR(a.amount, symbol)}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950 border-t-2 border-slate-300 dark:border-slate-700 flex justify-between text-sm font-bold">
              <span>Total Assets</span>
              <span className="font-mono tabular-nums">{formatINR(balanceSheet.totalAssets, symbol)}</span>
            </div>
          </div>
        </section>
      )}

      {/* 4. DAY BOOK */}
      {activeTab === 'day-book' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Date</th>
                  <th className="py-2.5 px-4 font-semibold">Voucher No.</th>
                  <th className="py-2.5 px-4 font-semibold">Voucher Type</th>
                  <th className="py-2.5 px-4 font-semibold">Particulars</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Amount</th>
                  <th className="py-2.5 px-4 font-semibold text-right no-print">Print</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {dayBookVouchers.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-mono text-slate-500">{v.voucherDate}</td>
                    <td className="py-2.5 px-4 font-mono font-medium">{v.voucherNumber}</td>
                    <td className="py-2.5 px-4">{v.voucherType}</td>
                    <td className="py-2.5 px-4">
                      {v.partyLedgerId ? ledgerMap.get(v.partyLedgerId)?.name : v.narration || '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                      {formatINR(v.totalAmount, symbol)}
                    </td>
                    <td className="py-2.5 px-4 text-right no-print">
                      <button
                        type="button"
                        onClick={() => onPrintVoucher(v)}
                        className="text-teal-700 dark:text-teal-400 hover:underline font-medium"
                      >
                        Print
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 5 & 6. CASH BOOK / BANK BOOK */}
      {(activeTab === 'cash-book' || activeTab === 'bank-book') && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-semibold">
            {activeTab === 'cash-book' ? 'Cash Book Register' : 'Bank Book Register'}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Date</th>
                  <th className="py-2.5 px-4 font-semibold">Account</th>
                  <th className="py-2.5 px-4 font-semibold">Voucher</th>
                  <th className="py-2.5 px-4 font-semibold">Narration</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Receipt (Dr)</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Payment (Cr)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(activeTab === 'cash-book' ? cashBookEntries : bankBookEntries).map(({ entry, voucher }) => (
                  <tr key={entry.id}>
                    <td className="py-2.5 px-4 font-mono text-slate-500">{voucher?.voucherDate}</td>
                    <td className="py-2.5 px-4 font-medium">{ledgerMap.get(entry.ledgerId)?.name}</td>
                    <td className="py-2.5 px-4 font-mono">{voucher?.voucherNumber} ({voucher?.voucherType})</td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">{voucher?.narration || '—'}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {entry.entryType === 'Dr' ? formatINR(entry.amount, symbol) : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400">
                      {entry.entryType === 'Cr' ? formatINR(entry.amount, symbol) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 7. LEDGER STATEMENT */}
      {activeTab === 'ledger' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <label htmlFor="rep-ledger-select" className="text-xs font-semibold">
                Select Ledger:
              </label>
              <select
                id="rep-ledger-select"
                value={selectedLedgerId || workspace.ledgers[0]?.id || ''}
                onChange={(e) => setSelectedLedgerId(Number(e.target.value))}
                className="px-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {workspace.ledgers.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({groupMap.get(l.groupId)?.name})
                  </option>
                ))}
              </select>
            </div>
            {(() => {
              const bal = ledgerBalances.find((b) => b.ledgerId === (selectedLedgerId || workspace.ledgers[0]?.id));
              return bal ? (
                <div className="font-mono text-xs font-semibold">
                  Closing Balance: {formatINR(Math.abs(bal.netBalance), symbol)} {bal.closingSide}
                </div>
              ) : null;
            })()}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Date</th>
                  <th className="py-2.5 px-4 font-semibold">Voucher No.</th>
                  <th className="py-2.5 px-4 font-semibold">Type</th>
                  <th className="py-2.5 px-4 font-semibold">Narration</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Debit</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {selectedLedgerEntries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      No transactions posted for this ledger in FY {financialYear}.
                    </td>
                  </tr>
                ) : (
                  selectedLedgerEntries.map(({ entry, voucher }) => (
                    <tr key={entry.id}>
                      <td className="py-2.5 px-4 font-mono text-slate-500">{voucher?.voucherDate}</td>
                      <td className="py-2.5 px-4 font-mono font-medium">{voucher?.voucherNumber}</td>
                      <td className="py-2.5 px-4">{voucher?.voucherType}</td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">{voucher?.narration || '—'}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {entry.entryType === 'Dr' ? formatINR(entry.amount, symbol) : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {entry.entryType === 'Cr' ? formatINR(entry.amount, symbol) : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 8. STOCK SUMMARY */}
      {activeTab === 'stock-summary' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Stock Item</th>
                  <th className="py-2.5 px-4 font-semibold">HSN / Batch</th>
                  <th className="py-2.5 px-4 font-semibold">Godown</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Closing Qty</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Avg Cost</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Closing Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {workspace.stockItems.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 px-4 font-medium">{s.name}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-500">{s.hsnCode} · {s.batchNumber}</td>
                    <td className="py-2.5 px-4">{s.godownId ? godownMap.get(s.godownId) : 'Main'}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{s.currentQty} {unitMap.get(s.unitId)}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatINR(s.openingRate, symbol)}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                      {formatINR(s.currentQty * s.openingRate, symbol)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50 dark:bg-slate-950 border-t-2 border-slate-300 dark:border-slate-700 font-semibold">
                <tr>
                  <td colSpan={5} className="py-3 px-4">Total Inventory Valuation</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{formatINR(closingStock, symbol)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}

      {/* 9. OUTSTANDING RECEIVABLES & PAYABLES */}
      {activeTab === 'outstanding' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-semibold">
              Bills Receivable (Sundry Debtors)
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {outstandingDebtors.length === 0 ? (
                <div className="p-6 text-center text-slate-500">No pending receivables.</div>
              ) : (
                outstandingDebtors.map((d) => (
                  <div key={d.ledgerId} className="px-5 py-3 flex justify-between">
                    <span className="font-medium">{d.ledgerName}</span>
                    <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatINR(d.netBalance, symbol)} Dr
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-semibold">
              Bills Payable (Sundry Creditors)
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {outstandingCreditors.length === 0 ? (
                <div className="p-6 text-center text-slate-500">No pending payables.</div>
              ) : (
                outstandingCreditors.map((c) => (
                  <div key={c.ledgerId} className="px-5 py-3 flex justify-between">
                    <span className="font-medium">{c.ledgerName}</span>
                    <span className="font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400">
                      {formatINR(Math.abs(c.netBalance), symbol)} Cr
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
