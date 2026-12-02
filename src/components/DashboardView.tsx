import React, { useMemo } from 'react';
import { ArrowRight, Printer } from 'lucide-react';
import { computeDashboardKpis, computeGstSummary, formatINR } from '../lib/accountingEngine';
import type {
  ActiveSection,
  CompanyWorkspaceData,
  Voucher,
  VoucherType,
} from '../types/accounting';

interface DashboardViewProps {
  workspace: CompanyWorkspaceData;
  financialYear: string;
  onNavigate: (section: ActiveSection) => void;
  onOpenVoucher: (voucherType: VoucherType) => void;
  onOpenReport: (reportTab: string) => void;
  onPrintVoucher: (voucher: Voucher) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  workspace,
  financialYear,
  onNavigate,
  onOpenVoucher,
  onOpenReport,
  onPrintVoucher,
}) => {
  const symbol = workspace.company.currencySymbol || '₹';

  const kpis = useMemo(
    () =>
      computeDashboardKpis(
        workspace.ledgers,
        workspace.groups,
        workspace.vouchers,
        workspace.voucherEntries,
        workspace.stockItems,
        financialYear
      ),
    [workspace, financialYear]
  );

  const gstSummary = useMemo(
    () => computeGstSummary(workspace.vouchers, financialYear),
    [workspace.vouchers, financialYear]
  );

  const ledgerMap = useMemo(
    () => new Map(workspace.ledgers.map((l) => [l.id, l.name])),
    [workspace.ledgers]
  );

  const recentVouchers = useMemo(
    () =>
      workspace.vouchers
        .filter((v) => financialYear === 'ALL' || v.financialYear === financialYear)
        .slice(0, 8),
    [workspace.vouchers, financialYear]
  );

  const maxDailyVolume = Math.max(
    1,
    ...kpis.dailyTransactions.map((d) => Math.max(d.sales, d.purchase))
  );

  const gatewaySections = [
    {
      heading: 'Masters',
      items: [
        { label: 'Chart of Accounts · Ledgers & Groups', keyHint: 'M', action: () => onNavigate('masters') },
        { label: 'Inventory · Stock Items, Batches & Godowns', keyHint: 'I', action: () => onNavigate('inventory') },
        { label: 'Company Configuration & GSTIN', keyHint: 'F3', action: () => onNavigate('companies') },
      ],
    },
    {
      heading: 'Transactions',
      items: [
        { label: 'Sales Voucher (GST Tax Invoice)', keyHint: 'F8', action: () => onOpenVoucher('Sales') },
        { label: 'Purchase Voucher (ITC Register)', keyHint: 'F9', action: () => onOpenVoucher('Purchase') },
        { label: 'Payment / Receipt / Contra / Journal', keyHint: 'F5', action: () => onOpenVoucher('Payment') },
      ],
    },
    {
      heading: 'Financial Reports & Compliance',
      items: [
        { label: 'Balance Sheet', keyHint: 'B', action: () => onOpenReport('balance-sheet') },
        { label: 'Profit & Loss A/c', keyHint: 'P', action: () => onOpenReport('profit-loss') },
        { label: 'Trial Balance', keyHint: 'T', action: () => onOpenReport('trial-balance') },
        { label: 'Day Book & Cash/Bank Books', keyHint: 'D', action: () => onOpenReport('day-book') },
        { label: 'GST Returns · GSTR-1 / GSTR-2 / ITC', keyHint: 'F11', action: () => onNavigate('gst') },
      ],
    },
    {
      heading: 'Server & Engineering Deliverables',
      items: [
        { label: 'LAN Server, Users, Backups & Audit Trail', keyHint: 'S', action: () => onNavigate('server') },
        { label: 'SQL Scripts, Electron Client & Guides', keyHint: 'H', action: () => onNavigate('docs') },
      ],
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top 5 Core Accounting KPIs — Single-Elevation Hairline Grid */}
      <section aria-label="Key Financial Metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Total Sales', value: formatINR(kpis.totalSales, symbol), meta: `${gstSummary.salesCount} invoices · FY ${financialYear}`, tone: 'text-teal-800 dark:text-teal-300' },
          { label: 'Total Purchase', value: formatINR(kpis.totalPurchase, symbol), meta: `${gstSummary.purchaseCount} bills · ITC ${formatINR(gstSummary.totalInputItc, symbol)}`, tone: 'text-slate-900 dark:text-white' },
          { label: 'Cash Balance', value: formatINR(kpis.cashBalance, symbol), meta: 'Cash-in-Hand closing', tone: 'text-slate-900 dark:text-white' },
          { label: 'Bank Balance', value: formatINR(kpis.bankBalance, symbol), meta: 'All bank accounts net', tone: 'text-slate-900 dark:text-white' },
          { label: 'Closing Stock Value', value: formatINR(kpis.stockValue, symbol), meta: `${workspace.stockItems.length} SKUs across ${workspace.godowns.length} godowns`, tone: 'text-slate-900 dark:text-white' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-1.5"
          >
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{kpi.label}</div>
            <div className={`font-mono tabular-nums text-lg font-bold tracking-tight ${kpi.tone}`}>
              {kpi.value}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{kpi.meta}</div>
          </div>
        ))}
      </section>

      {/* Main Split: Gateway of Tally Menu (Left) + Activity & Recent Vouchers (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Tally Prime-Style Gateway Menu */}
        <section
          aria-label="Gateway of Tally"
          className="xl:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden"
        >
          <div className="px-5 py-3.5 bg-teal-900 dark:bg-teal-950 text-white flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold tracking-tight">Gateway of Tally</h2>
            <span className="font-mono text-xs text-teal-200">Alt+G Search</span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {gatewaySections.map((group) => (
              <div key={group.heading} className="p-3">
                <div className="px-2 pb-1.5 text-xs font-semibold text-slate-400 dark:text-slate-500">
                  {group.heading}
                </div>
                <ul className="space-y-0.5">
                  {group.items.map((item) => (
                    <li key={item.label}>
                      <button
                        type="button"
                        onClick={item.action}
                        className="w-full px-2.5 py-2 rounded-md text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-teal-50 dark:hover:bg-teal-950/60 hover:text-teal-900 dark:hover:text-teal-200 flex items-center justify-between gap-2 transition-colors group"
                      >
                        <span className="truncate font-medium">{item.label}</span>
                        <span className="font-mono text-xs text-amber-700 dark:text-amber-400 shrink-0">
                          {item.keyHint}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* Right Workspace: Daily Transactions + Receivables/Payables + Recent Vouchers */}
        <div className="xl:col-span-8 space-y-6">
          {/* Daily Transactions & Outstanding Strip */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            <section className="md:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    Daily Transaction Volume
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Sales vs Purchase posting activity by date
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-500">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-teal-700 dark:bg-teal-400" />
                    Sales
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-slate-400 dark:bg-slate-600" />
                    Purchase
                  </span>
                </div>
              </div>

              {kpis.dailyTransactions.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  No vouchers posted yet in FY {financialYear}. Press F8 to record your first sale.
                </div>
              ) : (
                <div className="space-y-3">
                  {kpis.dailyTransactions.map((day) => (
                    <div key={day.date} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-mono text-slate-600 dark:text-slate-400">
                          {day.date} · {day.count} vch
                        </span>
                        <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          S: {formatINR(day.sales, symbol)} / P: {formatINR(day.purchase, symbol)}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 h-2">
                        <div className="bg-slate-100 dark:bg-slate-800 rounded-xs overflow-hidden">
                          <div
                            className="h-full bg-teal-700 dark:bg-teal-400 transition-all"
                            style={{ width: `${Math.min(100, (day.sales / maxDailyVolume) * 100)}%` }}
                          />
                        </div>
                        <div className="bg-slate-100 dark:bg-slate-800 rounded-xs overflow-hidden">
                          <div
                            className="h-full bg-slate-400 dark:bg-slate-500 transition-all"
                            style={{ width: `${Math.min(100, (day.purchase / maxDailyVolume) * 100)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Receivables, Payables & Net GST Position */}
            <section className="md:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-4">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Working Capital &amp; GST Position
                </h2>

                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-slate-600 dark:text-slate-400">Sundry Debtors</span>
                    <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      {formatINR(kpis.receivables, symbol)}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-slate-600 dark:text-slate-400">Sundry Creditors</span>
                    <span className="font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap">
                      {formatINR(kpis.payables, symbol)}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-slate-600 dark:text-slate-400">Output GST</span>
                    <span className="font-mono tabular-nums font-medium whitespace-nowrap">
                      {formatINR(gstSummary.totalOutputGst, symbol)}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-slate-600 dark:text-slate-400">Input Tax Credit (ITC)</span>
                    <span className="font-mono tabular-nums font-medium whitespace-nowrap">
                      {formatINR(gstSummary.totalInputItc, symbol)}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3 font-semibold">
                    <span className="text-slate-900 dark:text-white">Net GST Payable</span>
                    <span className="font-mono tabular-nums text-teal-800 dark:text-teal-300 whitespace-nowrap">
                      {formatINR(gstSummary.netGstPayable, symbol)}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenReport('outstanding')}
                className="w-full py-2 px-3 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2 whitespace-nowrap transition-colors"
              >
                <span className="truncate">Outstanding Ageing Report</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            </section>
          </div>

          {/* Recent Vouchers Register */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Recent Vouchers
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Latest double-entry postings · {kpis.voucherCount} total in FY {financialYear}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenVoucher('Sales')}
                className="px-3.5 py-1.5 rounded-md bg-teal-800 hover:bg-teal-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
              >
                New Voucher (F8)
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Date</th>
                    <th className="py-2.5 px-3 font-semibold">Voucher No.</th>
                    <th className="py-2.5 px-3 font-semibold">Type</th>
                    <th className="py-2.5 px-3 font-semibold">Particulars</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Amount</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Invoice</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {recentVouchers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        No vouchers recorded yet.
                      </td>
                    </tr>
                  ) : (
                    recentVouchers.map((v) => (
                      <tr
                        key={v.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {v.voucherDate}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-medium text-slate-900 dark:text-white whitespace-nowrap">
                          {v.voucherNumber}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {v.voucherType}
                          {v.status === 'Cancelled' && (
                            <span className="ml-1.5 text-red-600 dark:text-red-400">(Cancelled)</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 max-w-[170px] truncate">
                          {v.partyLedgerId ? ledgerMap.get(v.partyLedgerId) : v.narration || 'Journal Posting'}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums font-semibold text-right text-slate-900 dark:text-white whitespace-nowrap">
                          {formatINR(v.totalAmount, symbol)}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onPrintVoucher(v)}
                            aria-label={`Print ${v.voucherNumber}`}
                            className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 hover:underline font-medium"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Print</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
