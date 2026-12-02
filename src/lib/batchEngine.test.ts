import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBatchQuantityDelta,
  computeBatchSummary,
  evaluateBatchExpiry,
  sortBatchesFefo,
  validateBatchDates,
} from './batchEngine';
import type { StockBatch } from '../types/accounting';

test('validateBatchDates rejects expiry date earlier than manufacturing date', () => {
  assert.equal(validateBatchDates('2026-04-01', '2028-04-01').valid, true);
  assert.equal(validateBatchDates('2026-04-01', '2026-04-01').valid, true);
  assert.equal(validateBatchDates('2026-04-01', '').valid, true);
  assert.equal(validateBatchDates('', '2027-01-01').valid, true);

  const invalidOrder = validateBatchDates('2026-06-15', '2026-05-01');
  assert.equal(invalidOrder.valid, false);
  assert.match(invalidOrder.error || '', /earlier than/i);

  const invalidDate = validateBatchDates('2026-02-30', '2027-02-28');
  assert.equal(invalidDate.valid, false);
});

test('evaluateBatchExpiry classifies expired, expiring-soon, active, and no-expiry accurately', () => {
  const ref = '2026-12-01';

  const expired = evaluateBatchExpiry('2026-11-15', ref, 60);
  assert.equal(expired.status, 'expired');
  assert.equal(expired.daysRemaining, -16);

  const soon = evaluateBatchExpiry('2027-01-05', ref, 60);
  assert.equal(soon.status, 'expiring-soon');
  assert.equal(soon.daysRemaining, 35);

  const active = evaluateBatchExpiry('2028-06-30', ref, 60);
  assert.equal(active.status, 'active');
  assert.ok((active.daysRemaining || 0) > 500);

  const noExp = evaluateBatchExpiry('', ref, 60);
  assert.equal(noExp.status, 'no-expiry');
  assert.equal(noExp.daysRemaining, null);
});

test('sortBatchesFefo orders earliest expiry first and no-expiry last', () => {
  const sorted = sortBatchesFefo([
    { batchNumber: 'B-NONE', manufacturingDate: '2026-02-01', expiryDate: '' },
    { batchNumber: 'B-LATE', manufacturingDate: '2026-05-01', expiryDate: '2028-05-01' },
    { batchNumber: 'B-SOON', manufacturingDate: '2025-12-01', expiryDate: '2027-01-10' },
  ]);
  assert.deepEqual(
    sorted.map((b) => b.batchNumber),
    ['B-SOON', 'B-LATE', 'B-NONE']
  );
});

test('applyBatchQuantityDelta creates new batch on inward purchase and deducts existing batch on sale', () => {
  const initial: StockBatch[] = [
    {
      id: 1,
      companyId: 1,
      stockItemId: 10,
      godownId: 1,
      batchNumber: 'BT-01',
      manufacturingDate: '2026-01-10',
      expiryDate: '2027-01-10',
      openingQty: 20,
      currentQty: 20,
      costRate: 500,
    },
  ];

  const afterPurchase = applyBatchQuantityDelta(initial, {
    companyId: 1,
    stockItemId: 10,
    godownId: 1,
    batchNumber: 'BT-02',
    manufacturingDate: '2026-12-01',
    expiryDate: '2028-12-01',
    deltaQty: 15,
    costRate: 520,
  });
  assert.equal(afterPurchase.length, 2);
  assert.equal(afterPurchase[1].batchNumber, 'BT-02');
  assert.equal(afterPurchase[1].currentQty, 15);
  assert.equal(afterPurchase[1].manufacturingDate, '2026-12-01');

  const afterSale = applyBatchQuantityDelta(afterPurchase, {
    companyId: 1,
    stockItemId: 10,
    godownId: 1,
    batchNumber: 'BT-01',
    deltaQty: -7,
    costRate: 500,
  });
  assert.equal(afterSale.find((b) => b.batchNumber === 'BT-01')?.currentQty, 13);

  const summary = computeBatchSummary(afterSale, '2026-12-01', 60);
  assert.equal(summary.totalLots, 2);
  assert.equal(summary.expiringSoonLots, 1);
  assert.equal(summary.activeLots, 1);
  assert.equal(summary.totalUnits, 28);
});
