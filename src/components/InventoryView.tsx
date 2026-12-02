import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeftRight, CalendarClock, Download, Pencil, Plus, Warehouse, X } from 'lucide-react';
import { formatINR, roundCurrency } from '../lib/accountingEngine';
import {
  computeBatchSummary,
  evaluateBatchExpiry,
  sortBatchesFefo,
  validateBatchDates,
} from '../lib/batchEngine';
import { downloadExcelXml } from '../lib/exportUtils';
import type { CompanyWorkspaceData, StockBatch, UserRole } from '../types/accounting';

interface InventoryViewProps {
  workspace: CompanyWorkspaceData;
  userRole: UserRole;
  onCreateStockItem: (payload: Record<string, unknown>) => Promise<void>;
  onCreateStockBatch: (payload: Record<string, unknown>) => Promise<void>;
  onUpdateStockBatch: (batchId: number, payload: Record<string, unknown>) => Promise<void>;
  onCreateStockMovement: (payload: Record<string, unknown>) => Promise<void>;
  onCreateStockGroup: (payload: { name: string; parentName: string; category: string }) => Promise<void>;
  onCreateUnit: (payload: { symbol: string; formalName: string; decimalPlaces: number }) => Promise<void>;
  onCreateGodown: (payload: { name: string; location: string; address: string; isPrimary: boolean }) => Promise<void>;
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  workspace,
  userRole,
  onCreateStockItem,
  onCreateStockBatch,
  onUpdateStockBatch,
  onCreateStockMovement,
  onCreateStockGroup,
  onCreateUnit,
  onCreateGodown,
}) => {
  const [tab, setTab] = useState<'items' | 'batches' | 'movements' | 'godowns' | 'masters'>('items');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // New Stock Item form
  const [itemName, setItemName] = useState('');
  const [itemSku, setItemSku] = useState('');
  const [itemGroupId, setItemGroupId] = useState<number>(workspace.stockGroups[0]?.id || 0);
  const [itemUnitId, setItemUnitId] = useState<number>(workspace.units[0]?.id || 0);
  const [itemGodownId, setItemGodownId] = useState<number>(workspace.godowns[0]?.id || 0);
  const [itemCategory, setItemCategory] = useState('Standard');
  const [itemHsn, setItemHsn] = useState('');
  const [itemGst, setItemGst] = useState('18');
  const [itemQty, setItemQty] = useState('10');
  const [itemCost, setItemCost] = useState('1000');
  const [itemSell, setItemSell] = useState('1450');
  const [itemBatch, setItemBatch] = useState('BT-2612-01');
  const [itemMfgDate, setItemMfgDate] = useState(new Date().toISOString().slice(0, 10));
  const [itemExpiry, setItemExpiry] = useState('');
  const [itemTrackBatches, setItemTrackBatches] = useState(true);
  const [itemReorder, setItemReorder] = useState('5');

  // Batch & Expiry Register state
  const [batchFilter, setBatchFilter] = useState<'all' | 'active' | 'expiring-soon' | 'expired'>('all');
  const [batchSearch, setBatchSearch] = useState('');
  const [editingBatchId, setEditingBatchId] = useState<number | null>(null);
  const [bStockItemId, setBStockItemId] = useState<number>(workspace.stockItems[0]?.id || 0);
  const [bGodownId, setBGodownId] = useState<number>(workspace.godowns[0]?.id || 0);
  const [bNumber, setBNumber] = useState('');
  const [bMfgDate, setBMfgDate] = useState(new Date().toISOString().slice(0, 10));
  const [bExpDate, setBExpDate] = useState('');
  const [bQty, setBQty] = useState('10');
  const [bCostRate, setBCostRate] = useState('');

  // Movement form
  const [movType, setMovType] = useState<'Transfer' | 'Adjustment-In' | 'Adjustment-Out'>('Transfer');
  const [movItemId, setMovItemId] = useState<number>(workspace.stockItems[0]?.id || 0);
  const [movBatchNo, setMovBatchNo] = useState<string>('');
  const [movFromGodown, setMovFromGodown] = useState<number>(workspace.godowns[0]?.id || 0);
  const [movToGodown, setMovToGodown] = useState<number>(workspace.godowns[1]?.id || workspace.godowns[0]?.id || 0);
  const [movQty, setMovQty] = useState('5');
  const [movNotes, setMovNotes] = useState('');

  // Godown / Group / Unit forms
  const [gName, setGName] = useState('');
  const [gLoc, setGLoc] = useState('');
  const [sgName, setSgName] = useState('');
  const [sgCategory, setSgCategory] = useState('Trading');
  const [uSymbol, setUSymbol] = useState('');
  const [uFormal, setUFormal] = useState('');

  const canManageMasters = userRole === 'Admin' || userRole === 'Accountant';
  const symbol = workspace.company.currencySymbol || '₹';

  const groupMap = useMemo(() => new Map(workspace.stockGroups.map((g) => [g.id, g])), [workspace.stockGroups]);
  const unitMap = useMemo(() => new Map(workspace.units.map((u) => [u.id, u])), [workspace.units]);
  const godownMap = useMemo(() => new Map(workspace.godowns.map((g) => [g.id, g])), [workspace.godowns]);
  const itemMap = useMemo(() => new Map(workspace.stockItems.map((s) => [s.id, s])), [workspace.stockItems]);

  const allBatches = workspace.stockBatches || [];

  const batchesByItem = useMemo(() => {
    const map = new Map<number, StockBatch[]>();
    for (const batch of allBatches) {
      const list = map.get(batch.stockItemId) || [];
      list.push(batch);
      map.set(batch.stockItemId, list);
    }
    for (const [key, list] of map.entries()) {
      map.set(key, sortBatchesFefo(list));
    }
    return map;
  }, [allBatches]);

  const batchSummary = useMemo(() => computeBatchSummary(allBatches), [allBatches]);

  const filteredBatches = useMemo(() => {
    const q = batchSearch.trim().toLowerCase();
    return sortBatchesFefo(allBatches).filter((b) => {
      const ev = evaluateBatchExpiry(b.expiryDate);
      if (batchFilter === 'expired' && ev.status !== 'expired') return false;
      if (batchFilter === 'expiring-soon' && ev.status !== 'expiring-soon') return false;
      if (batchFilter === 'active' && ev.status !== 'active' && ev.status !== 'no-expiry') return false;
      if (!q) return true;
      const itemNameMatch = (itemMap.get(b.stockItemId)?.name || '').toLowerCase().includes(q);
      const batchMatch = b.batchNumber.toLowerCase().includes(q);
      const godownMatch = (b.godownId ? godownMap.get(b.godownId)?.name || '' : '').toLowerCase().includes(q);
      return itemNameMatch || batchMatch || godownMatch;
    });
  }, [allBatches, batchFilter, batchSearch, itemMap, godownMap]);

  const selectedMovementBatches = useMemo(() => {
    const id = movItemId || workspace.stockItems[0]?.id || 0;
    return batchesByItem.get(id) || [];
  }, [batchesByItem, movItemId, workspace.stockItems]);

  const totalInventoryValue = useMemo(
    () =>
      roundCurrency(
        workspace.stockItems.reduce((sum, s) => sum + Math.max(0, s.currentQty) * s.openingRate, 0)
      ),
    [workspace.stockItems]
  );

  const handleAddStockItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const dateCheck = validateBatchDates(itemMfgDate, itemExpiry);
    if (!dateCheck.valid) {
      setFeedback({ type: 'err', text: dateCheck.error || 'Invalid manufacturing/expiry dates.' });
      return;
    }
    try {
      await onCreateStockItem({
        name: itemName,
        sku: itemSku,
        stockGroupId: itemGroupId || workspace.stockGroups[0]?.id,
        unitId: itemUnitId || workspace.units[0]?.id,
        godownId: itemGodownId || workspace.godowns[0]?.id || null,
        category: itemCategory,
        hsnCode: itemHsn,
        gstRate: Number(itemGst || 18),
        openingQty: Number(itemQty || 0),
        openingRate: Number(itemCost || 0),
        standardSellingRate: Number(itemSell || 0),
        batchNumber: itemBatch,
        manufacturingDate: itemMfgDate,
        expiryDate: itemExpiry,
        trackBatches: itemTrackBatches,
        reorderLevel: Number(itemReorder || 5),
      });
      setItemName('');
      setItemSku('');
      setItemHsn('');
      setItemExpiry('');
      setFeedback({ type: 'ok', text: `Stock item "${itemName}" added with batch ${itemBatch}.` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to create stock item.' });
    }
  };

  const resetBatchForm = () => {
    setEditingBatchId(null);
    setBNumber('');
    setBMfgDate(new Date().toISOString().slice(0, 10));
    setBExpDate('');
    setBQty('10');
    setBCostRate('');
  };

  const startEditBatch = (batch: StockBatch) => {
    setEditingBatchId(batch.id);
    setBStockItemId(batch.stockItemId);
    setBGodownId(batch.godownId || workspace.godowns[0]?.id || 0);
    setBNumber(batch.batchNumber);
    setBMfgDate(batch.manufacturingDate);
    setBExpDate(batch.expiryDate);
    setBQty(String(batch.currentQty));
    setBCostRate(String(batch.costRate));
    setFeedback(null);
  };

  const handleSaveBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const dateCheck = validateBatchDates(bMfgDate, bExpDate);
    if (!dateCheck.valid) {
      setFeedback({ type: 'err', text: dateCheck.error || 'Invalid batch date range.' });
      return;
    }

    const targetItemId = bStockItemId || workspace.stockItems[0]?.id;
    if (!targetItemId) {
      setFeedback({ type: 'err', text: 'Create a stock item first before adding batches.' });
      return;
    }

    try {
      if (editingBatchId) {
        await onUpdateStockBatch(editingBatchId, {
          batchNumber: bNumber.trim(),
          manufacturingDate: bMfgDate,
          expiryDate: bExpDate,
          godownId: bGodownId || null,
          costRate: bCostRate ? Number(bCostRate) : undefined,
        });
        setFeedback({ type: 'ok', text: `Updated batch "${bNumber.trim()}" manufacturing & expiry dates.` });
      } else {
        await onCreateStockBatch({
          stockItemId: targetItemId,
          godownId: bGodownId || workspace.godowns[0]?.id || null,
          batchNumber: bNumber.trim(),
          manufacturingDate: bMfgDate,
          expiryDate: bExpDate,
          openingQty: Number(bQty || 0),
          costRate: Number(bCostRate || itemMap.get(targetItemId)?.openingRate || 0),
        });
        setFeedback({ type: 'ok', text: `Added batch lot "${bNumber.trim()}" (${bQty} units) to inventory.` });
      }
      resetBatchForm();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save stock batch.' });
    }
  };

  const handleRecordMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const targetItemId = movItemId || workspace.stockItems[0]?.id;
    const itemBatches = batchesByItem.get(targetItemId || 0) || [];
    const matchedBatch = itemBatches.find((b) => b.batchNumber === movBatchNo) || itemBatches[0];
    try {
      await onCreateStockMovement({
        movementType: movType,
        stockItemId: targetItemId,
        fromGodownId: movFromGodown || null,
        toGodownId: movToGodown || null,
        batchNumber: matchedBatch?.batchNumber || itemMap.get(targetItemId || 0)?.batchNumber || '',
        manufacturingDate: matchedBatch?.manufacturingDate || '',
        expiryDate: matchedBatch?.expiryDate || '',
        quantity: Number(movQty || 0),
        notes: movNotes,
        movementDate: new Date().toISOString().slice(0, 10),
      });
      setMovNotes('');
      setFeedback({ type: 'ok', text: `Recorded ${movType} movement successfully.` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Stock movement failed.' });
    }
  };

  const handleExportInventory = () => {
    if (tab === 'batches') {
      downloadExcelXml(
        `${workspace.company.name.replace(/\s+/g, '_')}_BatchExpiryRegister.xls`,
        'Batch Expiry Register',
        ['Stock Item', 'SKU', 'Batch No', 'Godown', 'Mfg Date', 'Expiry Date', 'Status', 'Qty', 'Unit', 'Cost Rate', 'Valuation'],
        filteredBatches.map((b) => {
          const item = itemMap.get(b.stockItemId);
          const ev = evaluateBatchExpiry(b.expiryDate);
          return [
            item?.name || `#${b.stockItemId}`,
            item?.sku || '',
            b.batchNumber,
            b.godownId ? godownMap.get(b.godownId)?.name || '' : '',
            b.manufacturingDate || '—',
            b.expiryDate || 'No Expiry',
            ev.label,
            b.currentQty,
            item ? unitMap.get(item.unitId)?.symbol || '' : '',
            b.costRate,
            roundCurrency(b.currentQty * b.costRate),
          ];
        })
      );
      return;
    }

    downloadExcelXml(
      `${workspace.company.name.replace(/\s+/g, '_')}_StockSummary.xls`,
      'Stock Summary',
      ['SKU', 'Stock Item', 'Group', 'Category', 'HSN', 'GST %', 'Godown', 'Batch', 'Mfg Date', 'Expiry Date', 'Qty', 'Unit', 'Cost Rate', 'Stock Value'],
      workspace.stockItems.map((s) => [
        s.sku,
        s.name,
        groupMap.get(s.stockGroupId)?.name || '',
        s.category,
        s.hsnCode,
        s.gstRate,
        s.godownId ? godownMap.get(s.godownId)?.name || '' : '',
        s.batchNumber,
        s.manufacturingDate || '—',
        s.expiryDate || 'No Expiry',
        s.currentQty,
        unitMap.get(s.unitId)?.symbol || '',
        s.openingRate,
        roundCurrency(s.currentQty * s.openingRate),
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Inventory, Batches &amp; Godown Management
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {workspace.stockItems.length} stock items · {allBatches.length} batch lots · {workspace.godowns.length} godowns · Total Valuation{' '}
            <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
              {formatINR(totalInventoryValue, symbol)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
            {(
              [
                ['items', 'Stock Items'],
                ['batches', 'Batch & Expiry Register'],
                ['movements', 'Transfer & Adjust'],
                ['godowns', 'Godowns'],
                ['masters', 'Groups & Units'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap transition-colors ${
                  tab === id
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
            onClick={handleExportInventory}
            className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Excel</span>
          </button>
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

      {tab === 'items' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <section className="xl:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <h2 className="font-display text-sm font-semibold">Create Stock Item</h2>
            <form onSubmit={handleAddStockItem} className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label htmlFor="stk-name" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Item Name *
                  </label>
                  <input
                    id="stk-name"
                    type="text"
                    required
                    disabled={!canManageMasters}
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    placeholder="Pneumatic Actuator 25mm"
                    className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="stk-sku" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    SKU
                  </label>
                  <input
                    id="stk-sku"
                    type="text"
                    disabled={!canManageMasters}
                    value={itemSku}
                    onChange={(e) => setItemSku(e.target.value)}
                    placeholder="PNU-25"
                    className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="stk-group" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Stock Group
                  </label>
                  <select
                    id="stk-group"
                    disabled={!canManageMasters}
                    value={itemGroupId || workspace.stockGroups[0]?.id || ''}
                    onChange={(e) => setItemGroupId(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {workspace.stockGroups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="stk-cat" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Stock Category
                  </label>
                  <input
                    id="stk-cat"
                    type="text"
                    disabled={!canManageMasters}
                    value={itemCategory}
                    onChange={(e) => setItemCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="stk-unit" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Unit
                  </label>
                  <select
                    id="stk-unit"
                    disabled={!canManageMasters}
                    value={itemUnitId || workspace.units[0]?.id || ''}
                    onChange={(e) => setItemUnitId(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {workspace.units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.symbol} ({u.formalName})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="stk-godown" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Godown
                  </label>
                  <select
                    id="stk-godown"
                    disabled={!canManageMasters}
                    value={itemGodownId || workspace.godowns[0]?.id || ''}
                    onChange={(e) => setItemGodownId(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {workspace.godowns.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="stk-hsn" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    HSN Code
                  </label>
                  <input
                    id="stk-hsn"
                    type="text"
                    disabled={!canManageMasters}
                    value={itemHsn}
                    onChange={(e) => setItemHsn(e.target.value)}
                    placeholder="8481"
                    className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="stk-gst" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    GST %
                  </label>
                  <select
                    id="stk-gst"
                    disabled={!canManageMasters}
                    value={itemGst}
                    onChange={(e) => setItemGst(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {[0, 5, 12, 18, 28].map((r) => (
                      <option key={r} value={r}>
                        {r}%
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="stk-qty" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Opening Qty
                  </label>
                  <input
                    id="stk-qty"
                    type="number"
                    min="0"
                    step="0.01"
                    disabled={!canManageMasters}
                    value={itemQty}
                    onChange={(e) => setItemQty(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="stk-cost" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Cost Rate ({symbol})
                  </label>
                  <input
                    id="stk-cost"
                    type="number"
                    min="0"
                    step="0.01"
                    disabled={!canManageMasters}
                    value={itemCost}
                    onChange={(e) => setItemCost(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="stk-sell" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Selling Rate ({symbol})
                  </label>
                  <input
                    id="stk-sell"
                    type="number"
                    min="0"
                    step="0.01"
                    disabled={!canManageMasters}
                    value={itemSell}
                    onChange={(e) => setItemSell(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="stk-batch" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Initial Batch No.
                  </label>
                  <input
                    id="stk-batch"
                    type="text"
                    disabled={!canManageMasters}
                    value={itemBatch}
                    onChange={(e) => setItemBatch(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="stk-reorder" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Reorder Level
                  </label>
                  <input
                    id="stk-reorder"
                    type="number"
                    min="0"
                    disabled={!canManageMasters}
                    value={itemReorder}
                    onChange={(e) => setItemReorder(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="stk-mfg" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Mfg Date
                  </label>
                  <input
                    id="stk-mfg"
                    type="date"
                    disabled={!canManageMasters}
                    value={itemMfgDate}
                    onChange={(e) => setItemMfgDate(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="stk-exp" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Expiry Date
                  </label>
                  <input
                    id="stk-exp"
                    type="date"
                    disabled={!canManageMasters}
                    value={itemExpiry}
                    onChange={(e) => setItemExpiry(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canManageMasters}
                  checked={itemTrackBatches}
                  onChange={(e) => setItemTrackBatches(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-700 text-teal-800 focus:ring-teal-700"
                />
                <span>Maintain batch-wise manufacturing &amp; expiry dates</span>
              </label>

              {canManageMasters && (
                <button
                  type="submit"
                  className="w-full py-2 px-4 rounded-md bg-teal-800 hover:bg-teal-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Stock Item</span>
                </button>
              )}
            </form>
          </section>

          <section className="xl:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Item &amp; SKU</th>
                    <th className="py-2.5 px-3 font-semibold">Group</th>
                    <th className="py-2.5 px-3 font-semibold">Batches / Mfg &amp; Expiry</th>
                    <th className="py-2.5 px-3 font-semibold">HSN / GST</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Stock Qty</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Valuation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {workspace.stockItems.map((s) => {
                    const lowStock = s.currentQty <= s.reorderLevel;
                    const itemLots = batchesByItem.get(s.id) || [];
                    const primaryLot = itemLots[0];
                    const expEval = evaluateBatchExpiry(primaryLot?.expiryDate ?? s.expiryDate);
                    const hasExpiredLot = itemLots.some((lot) => evaluateBatchExpiry(lot.expiryDate).status === 'expired' && lot.currentQty > 0);
                    return (
                      <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-slate-900 dark:text-white">{s.name}</div>
                          <div className="font-mono text-slate-500 dark:text-slate-400">
                            {s.sku || 'No SKU'} · {s.godownId ? godownMap.get(s.godownId)?.name : 'Unassigned'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                          {groupMap.get(s.stockGroupId)?.name}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                              {primaryLot?.batchNumber || s.batchNumber}
                            </span>
                            {itemLots.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setBatchSearch(s.name);
                                  setTab('batches');
                                }}
                                className="text-[11px] text-teal-700 dark:text-teal-400 hover:underline font-medium whitespace-nowrap"
                              >
                                +{itemLots.length - 1} more lots
                              </button>
                            )}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            Mfg {primaryLot?.manufacturingDate || s.manufacturingDate || '—'} ·{' '}
                            {primaryLot?.expiryDate || s.expiryDate
                              ? `Exp ${primaryLot?.expiryDate || s.expiryDate}`
                              : 'No Expiry'}
                          </div>
                          {(hasExpiredLot || expEval.status === 'expiring-soon') && (
                            <div
                              className={`text-[11px] font-medium ${
                                hasExpiredLot
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {hasExpiredLot ? 'Contains expired lot' : expEval.label}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {s.hsnCode || '—'} · {s.gstRate}%
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <span className={lowStock ? 'text-amber-700 dark:text-amber-400 font-semibold' : 'font-semibold'}>
                            {s.currentQty} {unitMap.get(s.unitId)?.symbol}
                          </span>
                          {lowStock && <div className="text-[11px] text-amber-600">Low stock</div>}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                          {formatINR(s.currentQty * s.openingRate, symbol)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'batches' && (
        <div className="space-y-6">
          {/* Batch & Expiry Health Summary Strip */}
          <section
            aria-label="Batch Expiry Overview"
            className="grid grid-cols-2 lg:grid-cols-4 gap-4"
          >
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Total Tracked Lots</div>
              <div className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-white mt-1">
                {batchSummary.totalLots}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {batchSummary.totalUnits} units across godowns
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Active / Shelf-Valid</div>
              <div className="font-mono tabular-nums text-lg font-bold text-emerald-700 dark:text-emerald-400 mt-1">
                {batchSummary.activeLots + batchSummary.noExpiryLots}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Ready for FEFO dispatch</div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Expiring Soon (≤60d)</div>
              <div className="font-mono tabular-nums text-lg font-bold text-amber-700 dark:text-amber-400 mt-1">
                {batchSummary.expiringSoonLots}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Prioritize clearance</div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Expired Lots</div>
              <div className="font-mono tabular-nums text-lg font-bold text-red-600 dark:text-red-400 mt-1">
                {batchSummary.expiredLots}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {batchSummary.expiredUnits} units quarantined
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Add / Edit Batch Form */}
            <section className="xl:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  <h2 className="font-display text-sm font-semibold">
                    {editingBatchId ? 'Edit Batch Dates & Godown' : 'Add New Batch Lot'}
                  </h2>
                </div>
                {editingBatchId && (
                  <button
                    type="button"
                    onClick={resetBatchForm}
                    className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Cancel</span>
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveBatch} className="space-y-3">
                <div>
                  <label htmlFor="batch-item" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Stock Item *
                  </label>
                  <select
                    id="batch-item"
                    disabled={!canManageMasters || Boolean(editingBatchId)}
                    value={bStockItemId || workspace.stockItems[0]?.id || ''}
                    onChange={(e) => setBStockItemId(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
                  >
                    {workspace.stockItems.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.sku})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="batch-no" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Batch / Lot No. *
                    </label>
                    <input
                      id="batch-no"
                      type="text"
                      required
                      disabled={!canManageMasters}
                      value={bNumber}
                      onChange={(e) => setBNumber(e.target.value)}
                      placeholder="BT-2612-LOT1"
                      className="w-full px-3 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="batch-godown" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Godown
                    </label>
                    <select
                      id="batch-godown"
                      disabled={!canManageMasters}
                      value={bGodownId || workspace.godowns[0]?.id || ''}
                      onChange={(e) => setBGodownId(Number(e.target.value))}
                      className="w-full px-2.5 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {workspace.godowns.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="batch-mfg" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Manufacturing Date
                    </label>
                    <input
                      id="batch-mfg"
                      type="date"
                      disabled={!canManageMasters}
                      value={bMfgDate}
                      onChange={(e) => setBMfgDate(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="batch-exp" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Expiry Date
                    </label>
                    <input
                      id="batch-exp"
                      type="date"
                      disabled={!canManageMasters}
                      value={bExpDate}
                      onChange={(e) => setBExpDate(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {!editingBatchId && (
                    <div>
                      <label htmlFor="batch-qty" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Opening Qty *
                      </label>
                      <input
                        id="batch-qty"
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        disabled={!canManageMasters}
                        value={bQty}
                        onChange={(e) => setBQty(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                  )}
                  <div className={editingBatchId ? 'col-span-2' : ''}>
                    <label htmlFor="batch-cost" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Unit Cost ({symbol})
                    </label>
                    <input
                      id="batch-cost"
                      type="number"
                      min="0"
                      step="0.01"
                      disabled={!canManageMasters}
                      value={bCostRate}
                      onChange={(e) => setBCostRate(e.target.value)}
                      placeholder={String(itemMap.get(bStockItemId || workspace.stockItems[0]?.id || 0)?.openingRate || 0)}
                      className="w-full px-3 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>

                {canManageMasters && (
                  <button
                    type="submit"
                    className="w-full py-2 px-4 rounded-md bg-teal-800 hover:bg-teal-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{editingBatchId ? 'Save Batch Changes' : 'Add Batch Lot'}</span>
                  </button>
                )}
              </form>
            </section>

            {/* FEFO Batch & Expiry Table */}
            <section className="xl:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      ['all', `All (${allBatches.length})`],
                      ['active', 'Active'],
                      ['expiring-soon', `Expiring Soon (${batchSummary.expiringSoonLots})`],
                      ['expired', `Expired (${batchSummary.expiredLots})`],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setBatchFilter(id)}
                      className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap transition-colors ${
                        batchFilter === id
                          ? 'bg-teal-800 text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <input
                  type="search"
                  aria-label="Filter batches by item or batch number"
                  value={batchSearch}
                  onChange={(e) => setBatchSearch(e.target.value)}
                  placeholder="Filter item, batch, godown..."
                  className="w-56 px-2.5 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-2.5 px-2.5 font-semibold">Stock Item</th>
                      <th className="py-2.5 px-2.5 font-semibold">Batch No.</th>
                      <th className="py-2.5 px-2.5 font-semibold whitespace-nowrap">Mfg / Expiry</th>
                      <th className="py-2.5 px-2.5 font-semibold whitespace-nowrap">Shelf Status</th>
                      <th className="py-2.5 px-2.5 font-semibold text-right whitespace-nowrap">Qty</th>
                      <th className="py-2.5 px-2.5 font-semibold text-right whitespace-nowrap">Edit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredBatches.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-500">
                          No batches match the selected filter.
                        </td>
                      </tr>
                    ) : (
                      filteredBatches.map((batch) => {
                        const item = itemMap.get(batch.stockItemId);
                        const ev = evaluateBatchExpiry(batch.expiryDate);
                        const statusColor =
                          ev.status === 'expired'
                            ? 'text-red-600 dark:text-red-400 font-semibold'
                            : ev.status === 'expiring-soon'
                              ? 'text-amber-700 dark:text-amber-400 font-semibold'
                              : ev.status === 'active'
                                ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                : 'text-slate-500 dark:text-slate-400';

                        return (
                          <tr
                            key={batch.id}
                            className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                              editingBatchId === batch.id ? 'bg-teal-50/60 dark:bg-teal-950/30' : ''
                            }`}
                          >
                            <td className="py-2.5 px-2.5">
                              <div className="font-medium text-slate-900 dark:text-white max-w-[148px] truncate">
                                {item?.name || `Item #${batch.stockItemId}`}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 max-w-[148px] truncate">
                                {batch.godownId ? godownMap.get(batch.godownId)?.name : 'Main'}
                              </div>
                            </td>
                            <td className="py-2.5 px-2.5 font-mono font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                              {batch.batchNumber}
                            </td>
                            <td className="py-2.5 px-2.5 font-mono whitespace-nowrap">
                              <div className="text-slate-800 dark:text-slate-200">
                                Exp {batch.expiryDate || '—'}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                Mfg {batch.manufacturingDate || '—'}
                              </div>
                            </td>
                            <td className={`py-2.5 px-2.5 whitespace-nowrap ${statusColor}`}>
                              <span className="inline-flex items-center gap-1">
                                {(ev.status === 'expired' || ev.status === 'expiring-soon') && (
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                )}
                                <span>{ev.label}</span>
                              </span>
                            </td>
                            <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                              {batch.currentQty} {item ? unitMap.get(item.unitId)?.symbol : ''}
                            </td>
                            <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                              {canManageMasters ? (
                                <button
                                  type="button"
                                  onClick={() => startEditBatch(batch)}
                                  aria-label={`Edit batch ${batch.batchNumber}`}
                                  className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 hover:underline font-medium"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>Edit</span>
                                </button>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </div>
      )}

      {tab === 'movements' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <div className="flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <h2 className="font-display text-sm font-semibold">Stock Transfer / Adjustment</h2>
            </div>
            <form onSubmit={handleRecordMovement} className="space-y-3">
              <div>
                <label htmlFor="mov-type" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Movement Type
                </label>
                <select
                  id="mov-type"
                  value={movType}
                  onChange={(e) => setMovType(e.target.value as 'Transfer' | 'Adjustment-In' | 'Adjustment-Out')}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="Transfer">Godown-to-Godown Transfer</option>
                  <option value="Adjustment-In">Stock Adjustment (+ Inward)</option>
                  <option value="Adjustment-Out">Stock Adjustment (- Outward / Wastage)</option>
                </select>
              </div>
              <div>
                <label htmlFor="mov-item" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Stock Item
                </label>
                <select
                  id="mov-item"
                  value={movItemId || workspace.stockItems[0]?.id || ''}
                  onChange={(e) => {
                    const nextId = Number(e.target.value);
                    setMovItemId(nextId);
                    const lots = batchesByItem.get(nextId) || [];
                    setMovBatchNo(lots[0]?.batchNumber || '');
                  }}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {workspace.stockItems.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} (On Hand: {s.currentQty})
                    </option>
                  ))}
                </select>
              </div>

              {selectedMovementBatches.length > 0 && (
                <div>
                  <label htmlFor="mov-batch" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Batch Lot (FEFO Order)
                  </label>
                  <select
                    id="mov-batch"
                    value={movBatchNo || selectedMovementBatches[0]?.batchNumber || ''}
                    onChange={(e) => setMovBatchNo(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {selectedMovementBatches.map((b) => (
                      <option key={b.id} value={b.batchNumber}>
                        {b.batchNumber} · Qty {b.currentQty} · Mfg {b.manufacturingDate || '—'} · Exp {b.expiryDate || 'None'}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {movType === 'Transfer' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="mov-from" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      From Godown
                    </label>
                    <select
                      id="mov-from"
                      value={movFromGodown}
                      onChange={(e) => setMovFromGodown(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {workspace.godowns.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="mov-to" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      To Godown
                    </label>
                    <select
                      id="mov-to"
                      value={movToGodown}
                      onChange={(e) => setMovToGodown(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {workspace.godowns.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="mov-qty" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Quantity
                </label>
                <input
                  id="mov-qty"
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={movQty}
                  onChange={(e) => setMovQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div>
                <label htmlFor="mov-notes" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Reason / Transfer Note
                </label>
                <input
                  id="mov-notes"
                  type="text"
                  value={movNotes}
                  onChange={(e) => setMovNotes(e.target.value)}
                  placeholder="Branch dispatch / physical stock audit reconciliation"
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2 px-4 rounded-md bg-teal-800 hover:bg-teal-700 text-white text-xs font-semibold"
              >
                Post Stock Movement
              </button>
            </form>
          </section>

          <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 font-display text-sm font-semibold">
              Stock Movement Journal ({workspace.stockMovements.length})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Date</th>
                    <th className="py-2.5 px-3 font-semibold">Type</th>
                    <th className="py-2.5 px-3 font-semibold">Item &amp; Batch</th>
                    <th className="py-2.5 px-3 font-semibold">Route / Notes</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {workspace.stockMovements.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2.5 px-3 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">{m.movementDate}</td>
                      <td className="py-2.5 px-3 font-medium whitespace-nowrap">{m.movementType}</td>
                      <td className="py-2.5 px-3">
                        <div>{itemMap.get(m.stockItemId)?.name || `#${m.stockItemId}`}</div>
                        {m.batchNumber && (
                          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {m.batchNumber}
                            {m.expiryDate ? ` · Exp ${m.expiryDate}` : ''}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">
                        {m.movementType === 'Transfer'
                          ? `${godownMap.get(m.fromGodownId || 0)?.name || 'Main'} → ${godownMap.get(m.toGodownId || 0)?.name || 'Hub'}`
                          : m.notes || 'Physical adjustment'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap">{m.quantity}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'godowns' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Warehouse className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <h2 className="font-display text-sm font-semibold">Create Godown / Warehouse</h2>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onCreateGodown({ name: gName, location: gLoc, address: gLoc, isPrimary: false });
                setGName('');
                setGLoc('');
                setFeedback({ type: 'ok', text: `Created godown "${gName}".` });
              }}
              className="space-y-3"
            >
              <div>
                <label htmlFor="gdw-name" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Godown Name *
                </label>
                <input
                  id="gdw-name"
                  type="text"
                  required
                  disabled={!canManageMasters}
                  value={gName}
                  onChange={(e) => setGName(e.target.value)}
                  placeholder="Ahmedabad Regional Depot"
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="gdw-loc" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Location / Address
                </label>
                <input
                  id="gdw-loc"
                  type="text"
                  disabled={!canManageMasters}
                  value={gLoc}
                  onChange={(e) => setGLoc(e.target.value)}
                  placeholder="GIDC Vatva, Ahmedabad"
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              {canManageMasters && (
                <button type="submit" className="w-full py-2 px-4 rounded-md bg-teal-800 hover:bg-teal-700 text-white text-xs font-semibold">
                  Create Godown
                </button>
              )}
            </form>
          </section>

          <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Godown</th>
                  <th className="py-2.5 px-4 font-semibold">Location</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Assigned SKUs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {workspace.godowns.map((g) => (
                  <tr key={g.id}>
                    <td className="py-2.5 px-4 font-medium">
                      {g.name} {g.isPrimary && <span className="text-teal-700 dark:text-teal-400">· Primary</span>}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">{g.location}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {workspace.stockItems.filter((s) => s.godownId === g.id).length}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {tab === 'masters' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <h2 className="font-display text-sm font-semibold">Stock Groups &amp; Categories</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onCreateStockGroup({ name: sgName, parentName: 'Primary', category: sgCategory });
                setSgName('');
                setFeedback({ type: 'ok', text: `Created stock group "${sgName}".` });
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                required
                disabled={!canManageMasters}
                value={sgName}
                onChange={(e) => setSgName(e.target.value)}
                placeholder="New Stock Group"
                className="flex-1 px-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                disabled={!canManageMasters}
                value={sgCategory}
                onChange={(e) => setSgCategory(e.target.value)}
                placeholder="Category"
                className="w-32 px-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              {canManageMasters && (
                <button type="submit" className="px-3 py-1.5 rounded-md bg-teal-800 text-white text-xs font-semibold">
                  Add
                </button>
              )}
            </form>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {workspace.stockGroups.map((g) => (
                <li key={g.id} className="py-2 flex justify-between">
                  <span className="font-medium">{g.name}</span>
                  <span className="text-slate-500">{g.category}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <h2 className="font-display text-sm font-semibold">Units of Measure (UOM)</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onCreateUnit({ symbol: uSymbol, formalName: uFormal || uSymbol, decimalPlaces: 2 });
                setUSymbol('');
                setUFormal('');
                setFeedback({ type: 'ok', text: `Created unit "${uSymbol}".` });
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                required
                disabled={!canManageMasters}
                value={uSymbol}
                onChange={(e) => setUSymbol(e.target.value)}
                placeholder="Symbol (e.g. Mtr)"
                className="w-32 px-3 py-1.5 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                disabled={!canManageMasters}
                value={uFormal}
                onChange={(e) => setUFormal(e.target.value)}
                placeholder="Formal Name (Meters)"
                className="flex-1 px-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              {canManageMasters && (
                <button type="submit" className="px-3 py-1.5 rounded-md bg-teal-800 text-white text-xs font-semibold">
                  Add
                </button>
              )}
            </form>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {workspace.units.map((u) => (
                <li key={u.id} className="py-2 flex justify-between">
                  <span className="font-mono font-semibold">{u.symbol}</span>
                  <span className="text-slate-500">{u.formalName} · {u.decimalPlaces} decimals</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
};
