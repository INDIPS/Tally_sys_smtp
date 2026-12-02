import React from 'react';
import { Printer, X } from 'lucide-react';
import { formatINR } from '../lib/accountingEngine';
import type { Company, Ledger, StockItem, Voucher, VoucherEntry } from '../types/accounting';

interface InvoicePrintModalProps {
  voucher: Voucher;
  entries: VoucherEntry[];
  company: Company;
  ledgers: Ledger[];
  stockItems: StockItem[];
  onClose: () => void;
}

export const InvoicePrintModal: React.FC<InvoicePrintModalProps> = ({
  voucher,
  entries,
  company,
  ledgers,
  stockItems,
  onClose,
}) => {
  const ledgerMap = new Map(ledgers.map((l) => [l.id, l]));
  const stockMap = new Map(stockItems.map((s) => [s.id, s]));
  const party = voucher.partyLedgerId ? ledgerMap.get(voucher.partyLedgerId) : null;
  const isTaxInvoice = voucher.voucherType === 'Sales' || voucher.voucherType === 'Purchase';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Print Preview ${voucher.voucherNumber}`}
      className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white text-slate-900 w-full max-w-3xl rounded-lg border border-slate-300 shadow-xl overflow-hidden">
        {/* Action Header (hidden when printing) */}
        <div className="no-print px-5 py-3 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
          <div className="text-sm font-display font-semibold text-slate-800">
            {isTaxInvoice ? 'GST Tax Invoice Preview' : `${voucher.voucherType} Voucher Preview`} ·{' '}
            <span className="font-mono">{voucher.voucherNumber}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-1.5 rounded-md bg-teal-800 hover:bg-teal-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close print preview"
              className="p-1.5 rounded-md hover:bg-slate-200 text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Sheet */}
        <div className="p-8 space-y-6 text-sm">
          <div className="flex justify-between items-start border-b-2 border-slate-900 pb-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold tracking-wider text-teal-800">
                {isTaxInvoice ? 'TAX INVOICE' : `${voucher.voucherType.toUpperCase()} VOUCHER`}
              </p>
              <h2 className="font-display text-xl font-bold text-slate-900">{company.name}</h2>
              <p className="text-xs text-slate-600 max-w-md">{company.address}</p>
              <p className="text-xs text-slate-600">
                {company.state} ({company.stateCode}), {company.country} - {company.pincode}
              </p>
              <p className="text-xs font-mono text-slate-700">
                GSTIN: {company.gstin || 'Unregistered'} · Phone: {company.phone || 'N/A'}
              </p>
            </div>
            <div className="text-right space-y-1 text-xs">
              <div className="font-mono text-base font-bold text-slate-900">{voucher.voucherNumber}</div>
              <div>
                <span className="text-slate-500">Date: </span>
                <span className="font-mono font-medium">{voucher.voucherDate}</span>
              </div>
              <div>
                <span className="text-slate-500">FY: </span>
                <span className="font-mono">{voucher.financialYear}</span>
              </div>
              {voucher.referenceNo && (
                <div>
                  <span className="text-slate-500">Ref No: </span>
                  <span className="font-mono">{voucher.referenceNo}</span>
                </div>
              )}
              <div>
                <span className="text-slate-500">Supply Type: </span>
                <span>{voucher.gstType}</span>
              </div>
            </div>
          </div>

          {party && (
            <div className="grid grid-cols-2 gap-4 bg-slate-50 border border-slate-200 rounded p-4 text-xs">
              <div>
                <div className="text-slate-500 font-medium mb-1">
                  {voucher.voucherType === 'Purchase' ? 'Supplier / Vendor' : 'Party / Buyer Details'}
                </div>
                <div className="font-semibold text-sm text-slate-900">{party.name}</div>
                <div className="text-slate-600">State: {party.state}</div>
                <div className="font-mono text-slate-700">GSTIN: {party.gstin || 'Unregistered'}</div>
              </div>
              <div className="text-right">
                <div className="text-slate-500 font-medium mb-1">Document Status</div>
                <div className="font-semibold text-slate-900">{voucher.status}</div>
                <div className="text-slate-600">Currency: {company.currencySymbol} (INR)</div>
              </div>
            </div>
          )}

          {/* Double-Entry Ledger / Itemized Table */}
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-y border-slate-300 bg-slate-50 text-slate-700">
                <th className="py-2 px-3 text-left font-semibold">Particulars (Ledger / Item)</th>
                <th className="py-2 px-3 text-left font-semibold whitespace-nowrap">HSN / Batch</th>
                <th className="py-2 px-3 text-right font-semibold whitespace-nowrap">Qty × Rate</th>
                <th className="py-2 px-3 text-right font-semibold whitespace-nowrap">Debit ({company.currencySymbol})</th>
                <th className="py-2 px-3 text-right font-semibold whitespace-nowrap">Credit ({company.currencySymbol})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {entries.map((line) => {
                const ledger = ledgerMap.get(line.ledgerId);
                const stock = line.stockItemId ? stockMap.get(line.stockItemId) : null;
                const batchNo = line.batchNumber || stock?.batchNumber || '';
                const sameAsItemDefault = !line.batchNumber || line.batchNumber === stock?.batchNumber;
                const mfgDate = line.manufacturingDate || (sameAsItemDefault ? stock?.manufacturingDate || '' : '');
                const expDate = line.expiryDate || (sameAsItemDefault ? stock?.expiryDate || '' : '');
                return (
                  <tr key={line.id}>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-900">{ledger?.name || `Ledger #${line.ledgerId}`}</div>
                      {stock && <div className="text-slate-500">{stock.name} ({stock.sku})</div>}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                      {stock ? (
                        <div>
                          <div>{`${stock.hsnCode || '-'} / ${batchNo || 'PRIMARY'}`}</div>
                          {(mfgDate || expDate) && (
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {mfgDate ? `Mfg ${mfgDate}` : 'Mfg —'} · {expDate ? `Exp ${expDate}` : 'No Exp'}
                            </div>
                          )}
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {line.quantity && line.quantity > 0
                        ? `${line.quantity} × ${formatINR(line.rate || 0, company.currencySymbol)}`
                        : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium whitespace-nowrap">
                      {line.entryType === 'Dr' ? formatINR(line.amount, company.currencySymbol) : ''}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium whitespace-nowrap">
                      {line.entryType === 'Cr' ? formatINR(line.amount, company.currencySymbol) : ''}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-900 font-semibold">
                <td colSpan={3} className="py-2.5 px-3 text-right">
                  Total Document Value
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                  {formatINR(voucher.totalAmount, company.currencySymbol)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                  {formatINR(voucher.totalAmount, company.currencySymbol)}
                </td>
              </tr>
            </tfoot>
          </table>

          {/* Tax Summary if applicable */}
          {(voucher.cgstAmount > 0 || voucher.sgstAmount > 0 || voucher.igstAmount > 0) && (
            <div className="flex justify-end">
              <div className="w-72 border border-slate-200 rounded p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-600">Taxable Value</span>
                  <span className="font-mono tabular-nums">{formatINR(voucher.taxableAmount, company.currencySymbol)}</span>
                </div>
                {voucher.cgstAmount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-600">CGST</span>
                    <span className="font-mono tabular-nums">{formatINR(voucher.cgstAmount, company.currencySymbol)}</span>
                  </div>
                )}
                {voucher.sgstAmount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-600">SGST</span>
                    <span className="font-mono tabular-nums">{formatINR(voucher.sgstAmount, company.currencySymbol)}</span>
                  </div>
                )}
                {voucher.igstAmount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-600">IGST</span>
                    <span className="font-mono tabular-nums">{formatINR(voucher.igstAmount, company.currencySymbol)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-200 pt-1.5 font-bold">
                  <span>Grand Total</span>
                  <span className="font-mono tabular-nums">{formatINR(voucher.totalAmount, company.currencySymbol)}</span>
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-between items-end pt-4 border-t border-slate-200 text-xs">
            <div className="max-w-md">
              <div className="text-slate-500 font-medium">Narration</div>
              <div className="text-slate-800 mt-0.5">{voucher.narration || 'No narration recorded.'}</div>
            </div>
            <div className="text-right">
              <div className="font-semibold text-slate-900">For {company.name}</div>
              <div className="mt-8 border-t border-slate-400 pt-1 text-slate-600">Authorized Signatory</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
