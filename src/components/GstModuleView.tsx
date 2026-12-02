import React, { useMemo, useState } from 'react';
import { Download, Save } from 'lucide-react';
import { computeGstSummary, formatINR } from '../lib/accountingEngine';
import { downloadExcelXml } from '../lib/exportUtils';
import type { CompanyWorkspaceData, UserRole } from '../types/accounting';

interface GstModuleViewProps {
  workspace: CompanyWorkspaceData;
  financialYear: string;
  userRole: UserRole;
  onSaveGstSettings: (payload: Record<string, unknown>) => Promise<void>;
}

export const GstModuleView: React.FC<GstModuleViewProps> = ({
  workspace,
  financialYear,
  userRole,
  onSaveGstSettings,
}) => {
  const existing = workspace.gstSetting;
  const [gstin, setGstin] = useState(existing?.gstin || workspace.company.gstin || '');
  const [stateName, setStateName] = useState(existing?.stateName || workspace.company.state || 'Maharashtra');
  const [stateCode, setStateCode] = useState(existing?.stateCode || workspace.company.stateCode || '27');
  const [registrationType, setRegistrationType] = useState(existing?.registrationType || 'Regular');
  const [filingPeriodicity, setFilingPeriodicity] = useState(existing?.filingPeriodicity || 'Monthly');
  const [eWayBillEnabled, setEWayBillEnabled] = useState(existing?.eWayBillEnabled ?? true);
  const [eInvoicingEnabled, setEInvoicingEnabled] = useState(existing?.eInvoicingEnabled ?? false);
  const [defaultTaxRate, setDefaultTaxRate] = useState(String(existing?.defaultTaxRate ?? 18));
  const [registerTab, setRegisterTab] = useState<'gstr1' | 'gstr2' | 'settings'>('gstr1');
  const [feedback, setFeedback] = useState<string | null>(null);

  const canManage = userRole === 'Admin' || userRole === 'Accountant';
  const symbol = workspace.company.currencySymbol || '₹';
  const ledgerMap = useMemo(() => new Map(workspace.ledgers.map((l) => [l.id, l])), [workspace.ledgers]);

  const summary = useMemo(
    () => computeGstSummary(workspace.vouchers, financialYear),
    [workspace.vouchers, financialYear]
  );

  const salesVouchers = useMemo(
    () =>
      workspace.vouchers.filter(
        (v) =>
          v.status !== 'Cancelled' &&
          (v.voucherType === 'Sales' || v.voucherType === 'Credit Note') &&
          (financialYear === 'ALL' || v.financialYear === financialYear)
      ),
    [workspace.vouchers, financialYear]
  );

  const purchaseVouchers = useMemo(
    () =>
      workspace.vouchers.filter(
        (v) =>
          v.status !== 'Cancelled' &&
          (v.voucherType === 'Purchase' || v.voucherType === 'Debit Note') &&
          (financialYear === 'ALL' || v.financialYear === financialYear)
      ),
    [workspace.vouchers, financialYear]
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    await onSaveGstSettings({
      gstin,
      stateName,
      stateCode,
      registrationType,
      filingPeriodicity,
      eWayBillEnabled,
      eInvoicingEnabled,
      defaultTaxRate: Number(defaultTaxRate || 18),
    });
    setFeedback('GST registration and statutory filing settings saved.');
  };

  const handleExportGst = () => {
    const source = registerTab === 'gstr2' ? purchaseVouchers : salesVouchers;
    downloadExcelXml(
      `${workspace.company.name.replace(/\s+/g, '_')}_${registerTab.toUpperCase()}.xls`,
      registerTab.toUpperCase(),
      ['Date', 'Invoice No', 'Type', 'Party Name', 'Party GSTIN', 'Supply Type', 'Taxable Value', 'CGST', 'SGST', 'IGST', 'Invoice Total'],
      source.map((v) => {
        const party = v.partyLedgerId ? ledgerMap.get(v.partyLedgerId) : null;
        return [
          v.voucherDate,
          v.voucherNumber,
          v.voucherType,
          party?.name || 'Counter Party',
          party?.gstin || 'Unregistered',
          v.gstType,
          v.taxableAmount,
          v.cgstAmount,
          v.sgstAmount,
          v.igstAmount,
          v.totalAmount,
        ];
      })
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            GST Compliance &amp; Statutory Returns (F11)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            GSTIN <span className="font-mono font-semibold">{gstin || 'Not Configured'}</span> · {registrationType} · {filingPeriodicity} Return · FY {financialYear}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
            {(
              [
                ['gstr1', 'GSTR-1 (Sales GST)'],
                ['gstr2', 'GSTR-2 (Purchase ITC)'],
                ['settings', 'GST Registration'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setRegisterTab(id)}
                className={`px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap transition-colors ${
                  registerTab === id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleExportGst}
            className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Return</span>
          </button>
        </div>
      </div>

      {/* GST Liability & ITC Summary Row */}
      <section className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-1">
          <div className="text-xs text-slate-500">Output Tax Liability (Sales)</div>
          <div className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-white">
            {formatINR(summary.totalOutputGst, symbol)}
          </div>
          <div className="font-mono text-[11px] text-slate-500">
            C: {formatINR(summary.outputCgst, symbol)} · S: {formatINR(summary.outputSgst, symbol)} · I: {formatINR(summary.outputIgst, symbol)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-1">
          <div className="text-xs text-slate-500">Input Tax Credit (ITC)</div>
          <div className="font-mono tabular-nums text-lg font-bold text-emerald-700 dark:text-emerald-400">
            {formatINR(summary.totalInputItc, symbol)}
          </div>
          <div className="font-mono text-[11px] text-slate-500">
            C: {formatINR(summary.inputCgst, symbol)} · S: {formatINR(summary.inputSgst, symbol)} · I: {formatINR(summary.inputIgst, symbol)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-1">
          <div className="text-xs text-slate-500">Net GST Payable</div>
          <div className="font-mono tabular-nums text-lg font-bold text-teal-800 dark:text-teal-300">
            {formatINR(summary.netGstPayable, symbol)}
          </div>
          <div className="text-[11px] text-slate-500">
            {summary.netGstPayable >= 0 ? 'Cash challan due via PMT-06' : 'Excess ITC carry forward'}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-1">
          <div className="text-xs text-slate-500">Taxable Turnover</div>
          <div className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-white">
            {formatINR(summary.salesTaxable, symbol)}
          </div>
          <div className="text-[11px] text-slate-500">
            Inward Taxable: {formatINR(summary.purchaseTaxable, symbol)}
          </div>
        </div>
      </section>

      {feedback && (
        <div role="status" className="p-3 rounded-md border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-300">
          {feedback}
        </div>
      )}

      {registerTab !== 'settings' ? (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold">
              {registerTab === 'gstr1' ? 'GSTR-1 Outward Supplies (Sales & Credit Notes)' : 'GSTR-2 Inward Supplies (Purchases & ITC)'}
            </h2>
            <span className="font-mono text-xs text-slate-500">
              {(registerTab === 'gstr1' ? salesVouchers : purchaseVouchers).length} records
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Date</th>
                  <th className="py-2.5 px-4 font-semibold">Invoice No.</th>
                  <th className="py-2.5 px-4 font-semibold">Party &amp; GSTIN</th>
                  <th className="py-2.5 px-4 font-semibold">Supply</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Taxable</th>
                  <th className="py-2.5 px-4 font-semibold text-right">CGST</th>
                  <th className="py-2.5 px-4 font-semibold text-right">SGST</th>
                  <th className="py-2.5 px-4 font-semibold text-right">IGST</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(registerTab === 'gstr1' ? salesVouchers : purchaseVouchers).map((v) => {
                  const party = v.partyLedgerId ? ledgerMap.get(v.partyLedgerId) : null;
                  return (
                    <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-4 font-mono text-slate-500">{v.voucherDate}</td>
                      <td className="py-2.5 px-4 font-mono font-medium">{v.voucherNumber}</td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium">{party?.name || 'Counter Party'}</div>
                        <div className="font-mono text-[11px] text-slate-500">{party?.gstin || 'Unregistered / B2C'}</div>
                      </td>
                      <td className="py-2.5 px-4">{v.gstType}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatINR(v.taxableAmount, symbol)}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatINR(v.cgstAmount, symbol)}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatINR(v.sgstAmount, symbol)}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatINR(v.igstAmount, symbol)}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">{formatINR(v.totalAmount, symbol)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 max-w-2xl">
          <h2 className="font-display text-sm font-semibold mb-4">Company GST Registration Details</h2>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="gst-in" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  GSTIN / UIN
                </label>
                <input
                  id="gst-in"
                  type="text"
                  disabled={!canManage}
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="gst-reg" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Registration Type
                </label>
                <select
                  id="gst-reg"
                  disabled={!canManage}
                  value={registrationType}
                  onChange={(e) => setRegistrationType(e.target.value as 'Regular' | 'Composition' | 'Unregistered')}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="Regular">Regular</option>
                  <option value="Composition">Composition</option>
                  <option value="Unregistered">Unregistered</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="gst-state" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  State
                </label>
                <input
                  id="gst-state"
                  type="text"
                  disabled={!canManage}
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="gst-code" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  State Code
                </label>
                <input
                  id="gst-code"
                  type="text"
                  disabled={!canManage}
                  value={stateCode}
                  onChange={(e) => setStateCode(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="gst-period" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Filing Periodicity
                </label>
                <select
                  id="gst-period"
                  disabled={!canManage}
                  value={filingPeriodicity}
                  onChange={(e) => setFilingPeriodicity(e.target.value as 'Monthly' | 'Quarterly')}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="Monthly">Monthly (GSTR-1 / 3B)</option>
                  <option value="Quarterly">Quarterly (QRMP)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-6 pt-1 text-xs">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  disabled={!canManage}
                  checked={eWayBillEnabled}
                  onChange={(e) => setEWayBillEnabled(e.target.checked)}
                />
                <span>Enable e-Way Bill threshold tracking</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  disabled={!canManage}
                  checked={eInvoicingEnabled}
                  onChange={(e) => setEInvoicingEnabled(e.target.checked)}
                />
                <span>Enable B2B e-Invoicing (IRN)</span>
              </label>
            </div>

            <div className="w-40">
              <label htmlFor="gst-def-rate" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Default Tax Slab (%)
              </label>
              <select
                id="gst-def-rate"
                disabled={!canManage}
                value={defaultTaxRate}
                onChange={(e) => setDefaultTaxRate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {[5, 12, 18, 28].map((r) => (
                  <option key={r} value={r}>
                    {r}%
                  </option>
                ))}
              </select>
            </div>

            {canManage && (
              <button
                type="submit"
                className="px-4 py-2 rounded-md bg-teal-800 hover:bg-teal-700 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save GST Configuration</span>
              </button>
            )}
          </form>
        </section>
      )}
    </div>
  );
};
