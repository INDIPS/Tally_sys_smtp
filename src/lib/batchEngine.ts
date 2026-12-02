import type { StockBatch, StockItem, VoucherType } from '../types/accounting';
import { roundCurrency } from './accountingEngine';

export type BatchExpiryStatus = 'no-expiry' | 'expired' | 'expiring-soon' | 'active';

export interface BatchExpiryEvaluation {
  status: BatchExpiryStatus;
  daysRemaining: number | null;
  label: string;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseUtcMidnight(isoDate: string): number | null {
  if (!ISO_DATE_RE.test(isoDate.trim())) return null;
  const [y, m, d] = isoDate.trim().split('-').map(Number);
  const dt = Date.UTC(y, m - 1, d);
  const check = new Date(dt);
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return null;
  }
  return dt;
}

export function validateBatchDates(
  manufacturingDate: string,
  expiryDate: string
): { valid: boolean; error?: string } {
  const mfg = (manufacturingDate || '').trim();
  const exp = (expiryDate || '').trim();

  if (mfg && parseUtcMidnight(mfg) === null) {
    return { valid: false, error: 'Manufacturing date must be a valid YYYY-MM-DD date.' };
  }
  if (exp && parseUtcMidnight(exp) === null) {
    return { valid: false, error: 'Expiry date must be a valid YYYY-MM-DD date.' };
  }
  if (mfg && exp) {
    const mfgMs = parseUtcMidnight(mfg)!;
    const expMs = parseUtcMidnight(exp)!;
    if (expMs < mfgMs) {
      return { valid: false, error: 'Expiry date cannot be earlier than the manufacturing date.' };
    }
  }
  return { valid: true };
}

export function evaluateBatchExpiry(
  expiryDate: string,
  referenceDate?: string,
  nearExpiryDays = 60
): BatchExpiryEvaluation {
  const trimmed = (expiryDate || '').trim();
  if (!trimmed) {
    return { status: 'no-expiry', daysRemaining: null, label: 'No Expiry' };
  }

  const expMs = parseUtcMidnight(trimmed);
  if (expMs === null) {
    return { status: 'no-expiry', daysRemaining: null, label: 'Invalid Date' };
  }

  const refIso = (referenceDate || new Date().toISOString().slice(0, 10)).trim();
  const refMs = parseUtcMidnight(refIso) ?? Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate());
  const daysRemaining = Math.floor((expMs - refMs) / 86_400_000);

  if (daysRemaining < 0) {
    return {
      status: 'expired',
      daysRemaining,
      label: `Expired ${Math.abs(daysRemaining)}d ago`,
    };
  }
  if (daysRemaining === 0) {
    return {
      status: 'expiring-soon',
      daysRemaining: 0,
      label: 'Expires today',
    };
  }
  if (daysRemaining <= nearExpiryDays) {
    return {
      status: 'expiring-soon',
      daysRemaining,
      label: `Exp in ${daysRemaining}d`,
    };
  }
  return {
    status: 'active',
    daysRemaining,
    label: `Valid (${daysRemaining}d)`,
  };
}

/**
 * Sorts batches using First-Expired-First-Out (FEFO) order.
 * Batches with an expiry date come first (earliest expiry first),
 * followed by batches without an expiry date sorted by manufacturing date.
 */
export function sortBatchesFefo<T extends Pick<StockBatch, 'expiryDate' | 'manufacturingDate' | 'batchNumber'>>(
  batches: T[]
): T[] {
  return [...batches].sort((a, b) => {
    const aExp = (a.expiryDate || '').trim();
    const bExp = (b.expiryDate || '').trim();
    if (aExp && bExp && aExp !== bExp) return aExp.localeCompare(bExp);
    if (aExp && !bExp) return -1;
    if (!aExp && bExp) return 1;

    const aMfg = (a.manufacturingDate || '').trim();
    const bMfg = (b.manufacturingDate || '').trim();
    if (aMfg && bMfg && aMfg !== bMfg) return aMfg.localeCompare(bMfg);
    return a.batchNumber.localeCompare(b.batchNumber);
  });
}

export interface BatchHealthSummary {
  totalLots: number;
  activeLots: number;
  expiringSoonLots: number;
  expiredLots: number;
  noExpiryLots: number;
  totalUnits: number;
  expiredUnits: number;
}

export function computeBatchSummary(
  batches: StockBatch[],
  referenceDate?: string,
  nearExpiryDays = 60
): BatchHealthSummary {
  let activeLots = 0;
  let expiringSoonLots = 0;
  let expiredLots = 0;
  let noExpiryLots = 0;
  let totalUnits = 0;
  let expiredUnits = 0;

  for (const batch of batches) {
    const qty = Math.max(0, batch.currentQty);
    totalUnits = roundCurrency(totalUnits + qty);
    const ev = evaluateBatchExpiry(batch.expiryDate, referenceDate, nearExpiryDays);
    if (ev.status === 'expired') {
      expiredLots += 1;
      expiredUnits = roundCurrency(expiredUnits + qty);
    } else if (ev.status === 'expiring-soon') {
      expiringSoonLots += 1;
    } else if (ev.status === 'active') {
      activeLots += 1;
    } else {
      noExpiryLots += 1;
    }
  }

  return {
    totalLots: batches.length,
    activeLots,
    expiringSoonLots,
    expiredLots,
    noExpiryLots,
    totalUnits,
    expiredUnits,
  };
}

export interface BatchMutationInput {
  companyId: number;
  stockItemId: number;
  godownId: number | null;
  batchNumber: string;
  manufacturingDate?: string;
  expiryDate?: string;
  deltaQty: number;
  costRate: number;
}

export function applyBatchQuantityDelta(
  existingBatches: StockBatch[],
  input: BatchMutationInput
): StockBatch[] {
  const normalizedBatch = (input.batchNumber || '').trim();
  if (!normalizedBatch || input.deltaQty === 0) return existingBatches;

  const idx = existingBatches.findIndex(
    (b) =>
      b.stockItemId === input.stockItemId &&
      b.batchNumber.trim().toLowerCase() === normalizedBatch.toLowerCase()
  );

  if (idx >= 0) {
    return existingBatches.map((b, i) => {
      if (i !== idx) return b;
      return {
        ...b,
        currentQty: Math.max(0, roundCurrency(b.currentQty + input.deltaQty)),
        manufacturingDate: input.manufacturingDate?.trim() || b.manufacturingDate,
        expiryDate: input.expiryDate?.trim() || b.expiryDate,
        godownId: input.godownId ?? b.godownId,
        costRate: input.costRate > 0 ? roundCurrency(input.costRate) : b.costRate,
      };
    });
  }

  if (input.deltaQty > 0) {
    const nextId = Math.max(0, ...existingBatches.map((b) => b.id)) + 1;
    const newBatch: StockBatch = {
      id: nextId,
      companyId: input.companyId,
      stockItemId: input.stockItemId,
      godownId: input.godownId,
      batchNumber: normalizedBatch,
      manufacturingDate: (input.manufacturingDate || '').trim(),
      expiryDate: (input.expiryDate || '').trim(),
      openingQty: roundCurrency(input.deltaQty),
      currentQty: roundCurrency(input.deltaQty),
      costRate: roundCurrency(Math.max(0, input.costRate)),
    };
    return [...existingBatches, newBatch];
  }

  return existingBatches;
}

export function getVoucherStockDirection(voucherType: VoucherType): 1 | -1 | 0 {
  if (voucherType === 'Sales' || voucherType === 'Debit Note') return -1;
  if (voucherType === 'Purchase' || voucherType === 'Credit Note') return 1;
  return 0;
}

export function getEarliestExpiringBatchForItem(
  stockItem: StockItem,
  batches: StockBatch[]
): { batchNumber: string; manufacturingDate: string; expiryDate: string } {
  const itemBatches = sortBatchesFefo(
    batches.filter((b) => b.stockItemId === stockItem.id && b.currentQty > 0)
  );
  if (itemBatches.length > 0) {
    return {
      batchNumber: itemBatches[0].batchNumber,
      manufacturingDate: itemBatches[0].manufacturingDate,
      expiryDate: itemBatches[0].expiryDate,
    };
  }
  return {
    batchNumber: stockItem.batchNumber,
    manufacturingDate: stockItem.manufacturingDate,
    expiryDate: stockItem.expiryDate,
  };
}
