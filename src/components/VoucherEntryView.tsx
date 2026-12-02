import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Ban, CheckCircle2, Layers, Plus, Printer, Trash2 } from 'lucide-react';
import {
  calculateGstBreakdown,
  formatINR,
  generateNextVoucherNumber,
  roundCurrency,
  validateVoucherBalance,
} from '../lib/accountingEngine';
import {
  evaluateBatchExpiry,
  sortBatchesFefo,
  validateBatchDates,
} from '../lib/batchEngine';
import type {
  CompanyWorkspaceData,
  DrCr,
  StockBatch,
  UserRole,
  Voucher,
  VoucherType,
} from '../types/accounting';

const VOUCHER_TYPES: Array<{ type: VoucherType; key: string }> = [
  { type: 'Contra', key: 'F4' },
  { type: 'Payment', key: 'F5' },
  { type: 'Receipt', key: 'F6' },
  { type: 'Journal', key: 'F7' },
  { type: 'Sales', key: 'F8' },
  { type: 'Purchase', key: 'F9' },
  { type: 'Debit Note', key: 'Alt+F5' },
  { type: 'Credit Note', key: 'Alt+F6' },
];

interface VoucherEntryViewProps {
  workspace: CompanyWorkspaceData;
  selectedVoucherType: VoucherType;
  financialYear: string;
  userRole: UserRole;
  onChangeVoucherType: (vt: VoucherType) => void;
  onPostVoucher: (payload: Record<string, unknown>) => Promise<void>;
  onCancelVoucher: (id: number) => Promise<void>;
  onPrintVoucher: (voucher: Voucher) => void;
}

interface AccountingLine {
  id: string;
  ledgerId: number;
  entryType: DrCr;
  amount: string;
}

interface InvoiceItemLine {
  id: string;
  stockItemId: number;
  quantity: string;
  rate: string;
  gstRate: number;
  batchMode: 'existing' | 'new';
  batchNumber: string;
  manufacturingDate: string;
  expiryDate: string;
  godownId: number | null;
}

export const VoucherEntryView: React.FC<VoucherEntryViewProps> = ({
  workspace,
  selectedVoucherType,
  financialYear,
  userRole,
  onChangeVoucherType,
  onPostVoucher,
  onCancelVoucher,
  onPrintVoucher,
}) => {
  const isTradeVoucher =
    selectedVoucherType === 'Sales' ||
    selectedVoucherType === 'Purchase' ||
    selectedVoucherType === 'Debit Note' ||
    selectedVoucherType === 'Credit Note';

  const isInwardTrade = selectedVoucherType === 'Purchase' || selectedVoucherType === 'Credit Note';

  const [entryMode, setEntryMode] = useState<'invoice' | 'accounting'>(
    isTradeVoucher ? 'invoice' : 'accounting'
  );
  const [voucherDate, setVoucherDate] = useState(new Date().toISOString().slice(0, 10));
  const [voucherNumber, setVoucherNumber] = useState('');
  const [referenceNo, setReferenceNo] = useState('');
  const [narration, setNarration] = useState('');
  const [partyLedgerId, setPartyLedgerId] = useState<number>(0);
  const [tradeLedgerId, setTradeLedgerId] = useState<number>(0);
  const [invoiceLines, setInvoiceLines] = useState<InvoiceItemLine[]>([]);
  const [accountingLines, setAccountingLines] = useState<AccountingLine[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const symbol = workspace.company.currencySymbol || '₹';
  const groupMap = useMemo(() => new Map(workspace.groups.map((g) => [g.id, g])), [workspace.groups]);
  const ledgerMap = useMemo(() => new Map(workspace.ledgers.map((l) => [l.id, l])), [workspace.ledgers]);
  const godownMap = useMemo(() => new Map(workspace.godowns.map((g) => [g.id, g])), [workspace.godowns]);

  // Group stock batches by stockItemId, sorted FEFO (earliest expiry first)
  const batchesByStockItem = useMemo(() => {
    const grouped = new Map<number, StockBatch[]>();
    for (const batch of workspace.stockBatches || []) {
      const list = grouped.get(batch.stockItemId) || [];
      list.push(batch);
      grouped.set(batch.stockItemId, list);
    }
    const sortedMap = new Map<number, StockBatch[]>();
    for (const [stockId, list] of grouped.entries()) {
      sortedMap.set(stockId, sortBatchesFefo(list));
    }
    return sortedMap;
  }, [workspace.stockBatches]);

  // Pre-compute batch badges for voucher register rows
  const batchesByVoucherId = useMemo(() => {
    const map = new Map<number, Array<{ batchNumber: string; expiryDate: string }>>();
    for (const entry of workspace.voucherEntries || []) {
      if (!entry.stockItemId || !entry.batchNumber) continue;
      const list = map.get(entry.voucherId) || [];
      if (!list.some((x) => x.batchNumber === entry.batchNumber)) {
        list.push({
          batchNumber: entry.batchNumber,
          expiryDate: entry.expiryDate || '',
        });
      }
      map.set(entry.voucherId, list);
    }
    return map;
  }, [workspace.voucherEntries]);

  const buildDefaultBatchForItem = (
    stockItemId: number,
    inward: boolean
  ): Pick<InvoiceItemLine, 'batchMode' | 'batchNumber' | 'manufacturingDate' | 'expiryDate' | 'godownId'> => {
    const item = workspace.stockItems.find((s) => s.id === stockItemId);
    if (!item) {
      return {
        batchMode: 'existing',
        batchNumber: '',
        manufacturingDate: '',
        expiryDate: '',
        godownId: null,
      };
    }

    const itemBatches = batchesByStockItem.get(stockItemId) || [];
    const preferredBatch =
      itemBatches.find((b) => b.currentQty > 0 && evaluateBatchExpiry(b.expiryDate).status !== 'expired') ||
      itemBatches.find((b) => b.currentQty > 0) ||
      itemBatches[0];

    if (preferredBatch) {
      return {
        batchMode: 'existing',
        batchNumber: preferredBatch.batchNumber,
        manufacturingDate: preferredBatch.manufacturingDate || '',
        expiryDate: preferredBatch.expiryDate || '',
        godownId: preferredBatch.godownId ?? item.godownId ?? workspace.godowns[0]?.id ?? null,
      };
    }

    return {
      batchMode: inward ? 'new' : 'existing',
      batchNumber: item.batchNumber || 'PRIMARY',
      manufacturingDate: item.manufacturingDate || '',
      expiryDate: item.expiryDate || '',
      godownId: item.godownId ?? workspace.godowns[0]?.id ?? null,
    };
  };

  const buildInvoiceLine = (id: string, stockItemId: number, vType: VoucherType): InvoiceItemLine => {
    const item = workspace.stockItems.find((s) => s.id === stockItemId);
    const inward = vType === 'Purchase' || vType === 'Credit Note';
    const batchDefaults = buildDefaultBatchForItem(stockItemId, inward);
    return {
      id,
      stockItemId,
      quantity: '1',
      rate: String(
        vType === 'Purchase' || vType === 'Debit Note'
          ? item?.openingRate || 1000
          : item?.standardSellingRate || 1500
      ),
      gstRate: item?.gstRate ?? 18,
      ...batchDefaults,
    };
  };

  const cgstLedger = useMemo(
    () => workspace.ledgers.find((l) => l.taxType === 'CGST' || l.name.toUpperCase().includes('CGST')),
    [workspace.ledgers]
  );
  const sgstLedger = useMemo(
    () => workspace.ledgers.find((l) => l.taxType === 'SGST' || l.name.toUpperCase().includes('SGST')),
    [workspace.ledgers]
  );
  const igstLedger = useMemo(
    () => workspace.ledgers.find((l) => l.taxType === 'IGST' || l.name.toUpperCase().includes('IGST')),
    [workspace.ledgers]
  );

  // Sync defaults when voucher type or workspace changes
  useEffect(() => {
    const nextNum = generateNextVoucherNumber(
      selectedVoucherType,
      financialYear === 'ALL' ? '2026-27' : financialYear,
      workspace.vouchers.filter((v) => v.voucherType === selectedVoucherType).map((v) => v.voucherNumber)
    );
    setVoucherNumber(nextNum);
    setEntryMode(isTradeVoucher ? 'invoice' : 'accounting');
    setFeedback(null);

    const debtors = workspace.ledgers.filter((l) => groupMap.get(l.groupId)?.name.toLowerCase().includes('debtor'));
    const creditors = workspace.ledgers.filter((l) => groupMap.get(l.groupId)?.name.toLowerCase().includes('creditor'));
    const salesLedgers = workspace.ledgers.filter((l) => groupMap.get(l.groupId)?.name.toLowerCase().includes('sales'));
    const purchaseLedgers = workspace.ledgers.filter((l) => groupMap.get(l.groupId)?.name.toLowerCase().includes('purchase'));
    const cashOrBank = workspace.ledgers.filter((l) => {
      const gn = groupMap.get(l.groupId)?.name.toLowerCase() || '';
      return gn.includes('cash') || gn.includes('bank');
    });

    if (selectedVoucherType === 'Sales' || selectedVoucherType === 'Credit Note') {
      setPartyLedgerId(debtors[0]?.id || workspace.ledgers[0]?.id || 0);
      setTradeLedgerId(salesLedgers[0]?.id || workspace.ledgers[0]?.id || 0);
    } else if (selectedVoucherType === 'Purchase' || selectedVoucherType === 'Debit Note') {
      setPartyLedgerId(creditors[0]?.id || workspace.ledgers[0]?.id || 0);
      setTradeLedgerId(purchaseLedgers[0]?.id || workspace.ledgers[0]?.id || 0);
    }

    const firstStock = workspace.stockItems[0];
    setInvoiceLines([buildInvoiceLine('item-1', firstStock?.id || 0, selectedVoucherType)]);

    const defaultDrLedger =
      selectedVoucherType === 'Receipt'
        ? cashOrBank[0]?.id || workspace.ledgers[0]?.id || 0
        : workspace.ledgers.find((l) => groupMap.get(l.groupId)?.nature === 'Expenses')?.id ||
          workspace.ledgers[0]?.id ||
          0;
    const defaultCrLedger =
      selectedVoucherType === 'Receipt'
        ? debtors[0]?.id || workspace.ledgers[1]?.id || 0
        : cashOrBank[0]?.id || workspace.ledgers[1]?.id || 0;

    setAccountingLines([
      { id: 'line-1', ledgerId: defaultDrLedger, entryType: 'Dr', amount: '' },
      { id: 'line-2', ledgerId: defaultCrLedger, entryType: 'Cr', amount: '' },
    ]);
  }, [selectedVoucherType, workspace.company.id, workspace.vouchers.length, financialYear]);

  // Compute live GST Invoice breakdown
  const invoiceComputation = useMemo(() => {
    const party = ledgerMap.get(partyLedgerId);
    let taxable = 0;
    let cgst = 0;
    let sgst = 0;
    let igst = 0;
    let gstType: 'None' | 'Intra-State' | 'Inter-State' = 'None';

    for (const line of invoiceLines) {
      const qty = Math.max(0, Number(line.quantity || 0));
      const rate = Math.max(0, Number(line.rate || 0));
      const lineBase = roundCurrency(qty * rate);
      const breakdown = calculateGstBreakdown(
        lineBase,
        line.gstRate,
        workspace.company.state,
        party?.state || workspace.company.state
      );
      taxable = roundCurrency(taxable + lineBase);
      cgst = roundCurrency(cgst + breakdown.cgstAmount);
      sgst = roundCurrency(sgst + breakdown.sgstAmount);
      igst = roundCurrency(igst + breakdown.igstAmount);
      if (breakdown.gstType !== 'None') gstType = breakdown.gstType;
    }

    const totalTax = roundCurrency(cgst + sgst + igst);
    const grandTotal = roundCurrency(taxable + totalTax);
    return { taxable, cgst, sgst, igst, totalTax, grandTotal, gstType };
  }, [invoiceLines, partyLedgerId, ledgerMap, workspace.company.state]);

  const accountingValidation = useMemo(() => {
    return validateVoucherBalance(
      accountingLines.map((l) => ({
        ledgerId: l.ledgerId,
        entryType: l.entryType,
        amount: Number(l.amount || 0),
      }))
    );
  }, [accountingLines]);

  const handleStockSelect = (lineId: string, stockItemId: number) => {
    const item = workspace.stockItems.find((s) => s.id === stockItemId);
    const batchDefaults = buildDefaultBatchForItem(stockItemId, isInwardTrade);
    setInvoiceLines((prev) =>
      prev.map((l) =>
        l.id === lineId
          ? {
              ...l,
              stockItemId,
              rate: String(
                selectedVoucherType === 'Purchase' || selectedVoucherType === 'Debit Note'
                  ? item?.openingRate || 0
                  : item?.standardSellingRate || 0
              ),
              gstRate: item?.gstRate ?? 18,
              ...batchDefaults,
            }
          : l
      )
    );
  };

  const handleBatchSelect = (lineId: string, stockItemId: number, selectedValue: string) => {
    if (selectedValue === '__NEW__') {
      const item = workspace.stockItems.find((s) => s.id === stockItemId);
      setInvoiceLines((prev) =>
        prev.map((l) =>
          l.id === lineId
            ? {
                ...l,
                batchMode: 'new',
                batchNumber: '',
                manufacturingDate: voucherDate,
                expiryDate: '',
                godownId: l.godownId ?? item?.godownId ?? workspace.godowns[0]?.id ?? null,
              }
            : l
        )
      );
      return;
    }

    const itemBatches = batchesByStockItem.get(stockItemId) || [];
    const found = itemBatches.find((b) => b.batchNumber === selectedValue);
    setInvoiceLines((prev) =>
      prev.map((l) =>
        l.id === lineId
          ? {
              ...l,
              batchMode: 'existing',
              batchNumber: selectedValue,
              manufacturingDate: found?.manufacturingDate || '',
              expiryDate: found?.expiryDate || '',
              godownId: found?.godownId ?? l.godownId,
            }
          : l
      )
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);

    try {
      let payloadEntries: Array<Record<string, unknown>> = [];
      let taxableAmount = 0;
      let cgstAmount = 0;
      let sgstAmount = 0;
      let igstAmount = 0;
      let gstType: 'None' | 'Intra-State' | 'Inter-State' = 'None';
      let resolvedPartyId: number | null = partyLedgerId || null;

      if (entryMode === 'invoice' && isTradeVoucher) {
        if (invoiceComputation.grandTotal <= 0) {
          throw new Error('Invoice amount must be greater than zero.');
        }
        if (!partyLedgerId || !tradeLedgerId) {
          throw new Error('Select both Party Ledger and Sales/Purchase Account.');
        }

        const isSalesSide = selectedVoucherType === 'Sales' || selectedVoucherType === 'Debit Note';
        const partySide: DrCr = isSalesSide ? 'Dr' : 'Cr';
        const tradeSide: DrCr = isSalesSide ? 'Cr' : 'Dr';

        payloadEntries.push({
          ledgerId: partyLedgerId,
          entryType: partySide,
          amount: invoiceComputation.grandTotal,
        });

        for (const line of invoiceLines) {
          const qty = Number(line.quantity || 0);
          const rate = Number(line.rate || 0);
          const lineAmt = roundCurrency(qty * rate);
          if (lineAmt <= 0) continue;
          const stock = workspace.stockItems.find((s) => s.id === line.stockItemId);

          if (stock) {
            if (line.batchMode === 'new' && !line.batchNumber.trim()) {
              throw new Error(`Enter a Batch Number for new batch of ${stock.name}.`);
            }
            const dateCheck = validateBatchDates(line.manufacturingDate, line.expiryDate);
            if (!dateCheck.valid) {
              throw new Error(`${stock.name}: ${dateCheck.error}`);
            }
          }

          payloadEntries.push({
            ledgerId: tradeLedgerId,
            entryType: tradeSide,
            amount: lineAmt,
            stockItemId: stock?.id ?? null,
            godownId: stock ? (line.godownId ?? stock.godownId ?? null) : null,
            batchNumber: stock ? (line.batchNumber.trim() || stock.batchNumber || 'PRIMARY') : '',
            manufacturingDate: stock ? line.manufacturingDate : '',
            expiryDate: stock ? line.expiryDate : '',
            quantity: qty,
            rate,
            gstRate: line.gstRate,
          });
        }

        if (invoiceComputation.cgst > 0 && cgstLedger) {
          payloadEntries.push({
            ledgerId: cgstLedger.id,
            entryType: tradeSide,
            amount: invoiceComputation.cgst,
          });
        }
        if (invoiceComputation.sgst > 0 && sgstLedger) {
          payloadEntries.push({
            ledgerId: sgstLedger.id,
            entryType: tradeSide,
            amount: invoiceComputation.sgst,
          });
        }
        if (invoiceComputation.igst > 0 && igstLedger) {
          payloadEntries.push({
            ledgerId: igstLedger.id,
            entryType: tradeSide,
            amount: invoiceComputation.igst,
          });
        }

        taxableAmount = invoiceComputation.taxable;
        cgstAmount = invoiceComputation.cgst;
        sgstAmount = invoiceComputation.sgst;
        igstAmount = invoiceComputation.igst;
        gstType = invoiceComputation.gstType;
      } else {
        if (!accountingValidation.valid) {
          throw new Error(accountingValidation.error || 'Debit and Credit totals must match.');
        }
        payloadEntries = accountingLines.map((l) => ({
          ledgerId: l.ledgerId,
          entryType: l.entryType,
          amount: roundCurrency(Number(l.amount)),
        }));
        resolvedPartyId = accountingLines[0]?.ledgerId || null;
      }

      await onPostVoucher({
        voucherType: selectedVoucherType,
        voucherNumber: voucherNumber.trim(),
        voucherDate,
        financialYear: financialYear === 'ALL' ? '2026-27' : financialYear,
        partyLedgerId: resolvedPartyId,
        referenceNo,
        narration,
        taxableAmount,
        cgstAmount,
        sgstAmount,
        igstAmount,
        gstType,
        entries: payloadEntries,
      });

      setNarration('');
      setReferenceNo('');
      setFeedback({
        type: 'ok',
        text: `Posted ${selectedVoucherType} voucher ${voucherNumber} successfully.`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to post voucher.' });
    } finally {
      setSubmitting(false);
    }
  };

  // Ctrl+A keyboard shortcut inside Voucher Entry to save quickly (classic Tally Prime)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        const formEl = document.getElementById('voucher-entry-form') as HTMLFormElement | null;
        formEl?.requestSubmit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const canCancel = userRole === 'Admin' || userRole === 'Accountant';

  return (
    <div className="space-y-6">
      {/* Voucher Type Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Accounting &amp; GST Voucher Entry
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Strict double-entry validation · Automatic invoice numbering &amp; GST split · Ctrl+S to Post
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
          {VOUCHER_TYPES.map((vt) => (
            <button
              key={vt.type}
              type="button"
              onClick={() => onChangeVoucherType(vt.type)}
              className={`px-2.5 py-1.5 rounded text-xs font-medium whitespace-nowrap transition-colors ${
                selectedVoucherType === vt.type
                  ? 'bg-teal-800 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900'
              }`}
            >
              <span className="font-mono opacity-75 mr-1">{vt.key}</span>
              {vt.type}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`p-3 rounded-md border text-xs ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Voucher Entry Form Card */}
      <form
        id="voucher-entry-form"
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden"
      >
        <div className="px-5 py-3 bg-teal-900 dark:bg-teal-950 text-white flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="font-display text-sm font-bold">{selectedVoucherType} Voucher</span>
            <span className="font-mono text-xs text-teal-200">No. {voucherNumber}</span>
          </div>

          {isTradeVoucher && (
            <div className="flex items-center gap-1 bg-teal-950/60 p-0.5 rounded text-xs">
              <button
                type="button"
                onClick={() => setEntryMode('invoice')}
                className={`px-2.5 py-1 rounded transition-colors ${
                  entryMode === 'invoice' ? 'bg-white text-teal-950 font-semibold' : 'text-teal-200'
                }`}
              >
                Item Invoice (Auto GST)
              </button>
              <button
                type="button"
                onClick={() => setEntryMode('accounting')}
                className={`px-2.5 py-1 rounded transition-colors ${
                  entryMode === 'accounting' ? 'bg-white text-teal-950 font-semibold' : 'text-teal-200'
                }`}
              >
                As Accounting Dr/Cr
              </button>
            </div>
          )}
        </div>

        <div className="p-5 space-y-5">
          {/* Metadata Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="vch-no" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Voucher / Invoice Number
              </label>
              <input
                id="vch-no"
                type="text"
                value={voucherNumber}
                onChange={(e) => setVoucherNumber(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="vch-date" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Voucher Date
              </label>
              <input
                id="vch-date"
                type="date"
                required
                value={voucherDate}
                onChange={(e) => setVoucherDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="vch-ref" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Supplier / PO Reference No.
              </label>
              <input
                id="vch-ref"
                type="text"
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                placeholder="PO-2026-104 / NEFT Ref"
                className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          {entryMode === 'invoice' && isTradeVoucher ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="party-ledger" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Party A/c Name *
                  </label>
                  <select
                    id="party-ledger"
                    value={partyLedgerId}
                    onChange={(e) => setPartyLedgerId(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {workspace.ledgers.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name} ({l.state})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="trade-ledger" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {selectedVoucherType === 'Purchase' || selectedVoucherType === 'Debit Note'
                      ? 'Purchase Ledger *'
                      : 'Sales Ledger *'}
                  </label>
                  <select
                    id="trade-ledger"
                    value={tradeLedgerId}
                    onChange={(e) => setTradeLedgerId(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {workspace.ledgers.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Item Lines */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Stock Item &amp; Batch Allocation (FEFO)</th>
                      <th className="py-2 px-3 font-semibold w-24">Qty</th>
                      <th className="py-2 px-3 font-semibold w-32">Rate ({symbol})</th>
                      <th className="py-2 px-3 font-semibold w-24">GST %</th>
                      <th className="py-2 px-3 font-semibold text-right w-36">Taxable Amt</th>
                      <th className="py-2 px-3 w-10" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {invoiceLines.map((line) => {
                      const amt = roundCurrency(Number(line.quantity || 0) * Number(line.rate || 0));
                      const itemBatches = line.stockItemId ? batchesByStockItem.get(line.stockItemId) || [] : [];
                      const selectedBatch =
                        line.batchMode === 'existing'
                          ? itemBatches.find((b) => b.batchNumber === line.batchNumber) || null
                          : null;
                      const expiryInfo = evaluateBatchExpiry(line.expiryDate);
                      const dateValidation = validateBatchDates(line.manufacturingDate, line.expiryDate);
                      const requestedQty = Number(line.quantity || 0);
                      const exceedsLotStock =
                        !isInwardTrade && selectedBatch !== null && requestedQty > selectedBatch.currentQty;
                      const resolvedGodownName =
                        (line.godownId ? godownMap.get(line.godownId)?.name : null) || 'Main Warehouse';

                      return (
                        <tr key={line.id} className="align-top">
                          <td className="p-2.5">
                            <select
                              aria-label="Stock item"
                              value={line.stockItemId}
                              onChange={(e) => handleStockSelect(line.id, Number(e.target.value))}
                              className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                            >
                              <option value={0}>General Service / Non-Inventory</option>
                              {workspace.stockItems.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.name} (Stock: {s.currentQty} · HSN {s.hsnCode})
                                </option>
                              ))}
                            </select>

                            {line.stockItemId > 0 && (
                              <div className="mt-2 p-2.5 rounded bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                    <Layers className="w-3 h-3 text-teal-700 dark:text-teal-400" />
                                    Batch Lot
                                  </span>
                                  <select
                                    aria-label="Batch lot"
                                    value={line.batchMode === 'new' ? '__NEW__' : line.batchNumber}
                                    onChange={(e) => handleBatchSelect(line.id, line.stockItemId, e.target.value)}
                                    className="flex-1 min-w-[200px] px-2 py-1 text-[11px] font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                                  >
                                    {itemBatches.map((b) => {
                                      const st = evaluateBatchExpiry(b.expiryDate);
                                      const tag =
                                        st.status === 'expired'
                                          ? ' [EXPIRED]'
                                          : st.status === 'expiring-soon'
                                            ? ` [${st.label}]`
                                            : '';
                                      return (
                                        <option key={b.id} value={b.batchNumber}>
                                          {b.batchNumber} · Qty {b.currentQty} · Mfg {b.manufacturingDate || '—'} · Exp{' '}
                                          {b.expiryDate || 'No Exp'}
                                          {tag}
                                        </option>
                                      );
                                    })}
                                    {itemBatches.length === 0 && line.batchMode === 'existing' && (
                                      <option value={line.batchNumber || 'PRIMARY'}>
                                        {line.batchNumber || 'PRIMARY'} (Default Lot)
                                      </option>
                                    )}
                                    {isInwardTrade && (
                                      <option value="__NEW__">+ Create New Batch Lot...</option>
                                    )}
                                  </select>

                                  {isInwardTrade && (
                                    <select
                                      aria-label="Batch godown"
                                      value={line.godownId ?? ''}
                                      onChange={(e) =>
                                        setInvoiceLines((prev) =>
                                          prev.map((x) =>
                                            x.id === line.id
                                              ? { ...x, godownId: e.target.value ? Number(e.target.value) : null }
                                              : x
                                          )
                                        )
                                      }
                                      className="px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                                    >
                                      {workspace.godowns.map((g) => (
                                        <option key={g.id} value={g.id}>
                                          {g.name}
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                </div>

                                {isInwardTrade ? (
                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                    <div>
                                      <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                                        {line.batchMode === 'new' ? 'New Batch No. *' : 'Batch No.'}
                                      </label>
                                      <input
                                        type="text"
                                        aria-label="Batch number"
                                        placeholder="e.g. BT-2612-NEW"
                                        value={line.batchNumber}
                                        readOnly={line.batchMode !== 'new'}
                                        onChange={(e) =>
                                          setInvoiceLines((prev) =>
                                            prev.map((x) =>
                                              x.id === line.id ? { ...x, batchNumber: e.target.value } : x
                                            )
                                          )
                                        }
                                        className={`w-full px-2 py-1 text-[11px] font-mono rounded border border-slate-300 dark:border-slate-700 ${
                                          line.batchMode === 'new'
                                            ? 'bg-white dark:bg-slate-950'
                                            : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                                        }`}
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                                        Mfg Date
                                      </label>
                                      <input
                                        type="date"
                                        aria-label="Batch manufacturing date"
                                        value={line.manufacturingDate}
                                        onChange={(e) =>
                                          setInvoiceLines((prev) =>
                                            prev.map((x) =>
                                              x.id === line.id ? { ...x, manufacturingDate: e.target.value } : x
                                            )
                                          )
                                        }
                                        className="w-full px-2 py-1 text-[11px] font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                                        Expiry Date
                                      </label>
                                      <input
                                        type="date"
                                        aria-label="Batch expiry date"
                                        value={line.expiryDate}
                                        onChange={(e) =>
                                          setInvoiceLines((prev) =>
                                            prev.map((x) =>
                                              x.id === line.id ? { ...x, expiryDate: e.target.value } : x
                                            )
                                          )
                                        }
                                        className="w-full px-2 py-1 text-[11px] font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                                      />
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                    <span>Mfg: {line.manufacturingDate || '—'}</span>
                                    <span>Exp: {line.expiryDate || 'No Expiry'}</span>
                                    <span>Godown: {resolvedGodownName}</span>
                                    {selectedBatch && (
                                      <span className="text-slate-700 dark:text-slate-300 font-medium">
                                        Lot Stock: {selectedBatch.currentQty}
                                      </span>
                                    )}
                                  </div>
                                )}

                                {!dateValidation.valid && (
                                  <div className="flex items-center gap-1.5 text-[11px] text-red-600 dark:text-red-400 font-medium">
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    <span>{dateValidation.error}</span>
                                  </div>
                                )}

                                {!isInwardTrade && expiryInfo.status === 'expired' && (
                                  <div className="flex items-center gap-1.5 text-[11px] text-red-600 dark:text-red-400 font-medium">
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    <span>Expired batch ({expiryInfo.label}) — verify before dispatch</span>
                                  </div>
                                )}

                                {!isInwardTrade && expiryInfo.status === 'expiring-soon' && (
                                  <div className="flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    <span>Expiring soon ({expiryInfo.label}) — FEFO priority lot</span>
                                  </div>
                                )}

                                {exceedsLotStock && selectedBatch && (
                                  <div className="flex items-center gap-1.5 text-[11px] text-red-600 dark:text-red-400 font-medium">
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    <span>
                                      Requested qty ({requestedQty}) exceeds available batch stock ({selectedBatch.currentQty})
                                    </span>
                                  </div>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="p-2.5">
                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              aria-label="Quantity"
                              value={line.quantity}
                              onChange={(e) =>
                                setInvoiceLines((prev) =>
                                  prev.map((x) => (x.id === line.id ? { ...x, quantity: e.target.value } : x))
                                )
                              }
                              className="w-full px-2 py-1.5 text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                            />
                          </td>
                          <td className="p-2.5">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              aria-label="Unit rate"
                              value={line.rate}
                              onChange={(e) =>
                                setInvoiceLines((prev) =>
                                  prev.map((x) => (x.id === line.id ? { ...x, rate: e.target.value } : x))
                                )
                              }
                              className="w-full px-2 py-1.5 text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                            />
                          </td>
                          <td className="p-2.5">
                            <select
                              aria-label="GST rate"
                              value={line.gstRate}
                              onChange={(e) =>
                                setInvoiceLines((prev) =>
                                  prev.map((x) => (x.id === line.id ? { ...x, gstRate: Number(e.target.value) } : x))
                                )
                              }
                              className="w-full px-2 py-1.5 text-xs font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                            >
                              {[0, 5, 12, 18, 28].map((r) => (
                                <option key={r} value={r}>
                                  {r}%
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="p-2.5 text-right font-mono tabular-nums font-medium whitespace-nowrap">
                            {formatINR(amt, symbol)}
                          </td>
                          <td className="p-2.5 text-center">
                            {invoiceLines.length > 1 && (
                              <button
                                type="button"
                                aria-label="Remove item line"
                                onClick={() => setInvoiceLines((prev) => prev.filter((x) => x.id !== line.id))}
                                className="text-slate-400 hover:text-red-600 mt-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                <div className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() =>
                      setInvoiceLines((prev) => [
                        ...prev,
                        buildInvoiceLine(
                          `item-${Date.now()}`,
                          workspace.stockItems[0]?.id || 0,
                          selectedVoucherType
                        ),
                      ])
                    }
                    className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item Row</span>
                  </button>

                  <div className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums flex flex-wrap gap-4">
                    <span>Supply: {invoiceComputation.gstType}</span>
                    <span>Taxable: {formatINR(invoiceComputation.taxable, symbol)}</span>
                    {invoiceComputation.cgst > 0 && (
                      <span>
                        CGST: {formatINR(invoiceComputation.cgst, symbol)} · SGST: {formatINR(invoiceComputation.sgst, symbol)}
                      </span>
                    )}
                    {invoiceComputation.igst > 0 && <span>IGST: {formatINR(invoiceComputation.igst, symbol)}</span>}
                    <span className="font-bold text-slate-900 dark:text-white">
                      Grand Total: {formatINR(invoiceComputation.grandTotal, symbol)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Double-Entry Dr/Cr Accounting Lines */
            <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="py-2 px-3 font-semibold w-24">Dr / Cr</th>
                    <th className="py-2 px-3 font-semibold">Particulars (Ledger)</th>
                    <th className="py-2 px-3 font-semibold text-right w-44">Amount ({symbol})</th>
                    <th className="py-2 px-3 w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {accountingLines.map((line) => (
                    <tr key={line.id}>
                      <td className="p-2">
                        <select
                          aria-label="Debit or Credit"
                          value={line.entryType}
                          onChange={(e) =>
                            setAccountingLines((prev) =>
                              prev.map((x) => (x.id === line.id ? { ...x, entryType: e.target.value as DrCr } : x))
                            )
                          }
                          className="w-full px-2 py-1.5 text-xs font-mono font-semibold rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          <option value="Dr">Dr</option>
                          <option value="Cr">Cr</option>
                        </select>
                      </td>
                      <td className="p-2">
                        <select
                          aria-label="Ledger account"
                          value={line.ledgerId}
                          onChange={(e) =>
                            setAccountingLines((prev) =>
                              prev.map((x) => (x.id === line.id ? { ...x, ledgerId: Number(e.target.value) } : x))
                            )
                          }
                          className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          {workspace.ledgers.map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.name} ({groupMap.get(l.groupId)?.name})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          required
                          aria-label="Entry amount"
                          placeholder="0.00"
                          value={line.amount}
                          onChange={(e) =>
                            setAccountingLines((prev) =>
                              prev.map((x) => (x.id === line.id ? { ...x, amount: e.target.value } : x))
                            )
                          }
                          className="w-full px-2.5 py-1.5 text-xs text-right font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      </td>
                      <td className="p-2 text-center">
                        {accountingLines.length > 2 && (
                          <button
                            type="button"
                            aria-label="Remove entry row"
                            onClick={() => setAccountingLines((prev) => prev.filter((x) => x.id !== line.id))}
                            className="text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setAccountingLines((prev) => [
                      ...prev,
                      {
                        id: `line-${Date.now()}`,
                        ledgerId: workspace.ledgers[0]?.id || 0,
                        entryType: 'Cr',
                        amount: '',
                      },
                    ])
                  }
                  className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Dr/Cr Line</span>
                </button>

                <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
                  <span>Dr: {formatINR(accountingValidation.totalDr, symbol)}</span>
                  <span>Cr: {formatINR(accountingValidation.totalCr, symbol)}</span>
                  <span
                    className={
                      accountingValidation.valid
                        ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                        : 'text-amber-700 dark:text-amber-400 font-semibold'
                    }
                  >
                    {accountingValidation.valid
                      ? 'Balanced'
                      : `Diff: ${formatINR(accountingValidation.difference, symbol)}`}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Narration + Submit */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-4">
            <div className="flex-1">
              <label htmlFor="vch-narration" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Narration
              </label>
              <input
                id="vch-narration"
                type="text"
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
                placeholder="Being goods sold / payment made against invoice..."
                className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-md bg-teal-800 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? 'Posting...' : `Accept & Post ${selectedVoucherType} (Ctrl+S)`}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Register of Vouchers for Current Type */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold">
            {selectedVoucherType} Register ({workspace.vouchers.filter((v) => v.voucherType === selectedVoucherType).length})
          </h2>
          <span className="text-xs text-slate-500">Click Print for formatted GST Invoice / Voucher PDF</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Date</th>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Voucher No.</th>
                <th className="py-2.5 px-3 font-semibold">Party / Batch</th>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">GST Split</th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Total</th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {workspace.vouchers
                .filter((v) => v.voucherType === selectedVoucherType)
                .map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-3 font-mono text-slate-500 whitespace-nowrap">{v.voucherDate}</td>
                    <td className="py-2.5 px-3 font-mono font-semibold whitespace-nowrap">
                      {v.voucherNumber}
                      {v.status === 'Cancelled' && (
                        <span className="ml-2 text-red-600 dark:text-red-400 font-normal">Cancelled</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 max-w-[230px]">
                      <div className="truncate font-medium text-slate-900 dark:text-white">
                        {v.partyLedgerId ? ledgerMap.get(v.partyLedgerId)?.name : v.narration || '—'}
                      </div>
                      {(batchesByVoucherId.get(v.id)?.length || 0) > 0 && (
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          Batch:{' '}
                          {batchesByVoucherId
                            .get(v.id)!
                            .map((b) => (b.expiryDate ? `${b.batchNumber} (Exp ${b.expiryDate})` : b.batchNumber))
                            .join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {v.gstType === 'Intra-State' ? (
                        <div>
                          <div>CGST {formatINR(v.cgstAmount, symbol)}</div>
                          <div>SGST {formatINR(v.sgstAmount, symbol)}</div>
                        </div>
                      ) : v.gstType === 'Inter-State' ? (
                        `IGST ${formatINR(v.igstAmount, symbol)}`
                      ) : (
                        'Non-GST'
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                      {formatINR(v.totalAmount, symbol)}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-2.5">
                      <button
                        type="button"
                        onClick={() => onPrintVoucher(v)}
                        className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 hover:underline font-medium"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Print</span>
                      </button>
                      {canCancel && v.status !== 'Cancelled' && (
                        <button
                          type="button"
                          onClick={() => onCancelVoucher(v.id)}
                          className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 hover:underline font-medium"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>Cancel</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
