import test from 'node:test';
import assert from 'node:assert/strict';
import type { FeeRecord } from '../types/meridian';
import { buildCsvContent, buildFeeLedgerCsv, escapeCsvCell } from './csvExport';

test('escapeCsvCell handles commas, quotes, and newlines safely', () => {
  assert.equal(escapeCsvCell('Physics, Batch "A"'), '"Physics, Batch ""A"""');
  assert.equal(escapeCsvCell(2500), '2500');
});

test('buildFeeLedgerCsv generates Excel-compatible BOM CSV with INR amounts', () => {
  const fees: FeeRecord[] = [
    {
      id: 'fee1',
      studentId: 's1',
      studentName: 'Aarav Patil',
      batchId: 'b1',
      batchName: 'Class 12 Physics',
      title: 'December Fee',
      amount: 4500,
      paidAmount: 2000,
      currencyCode: 'INR',
      dueDate: '2026-12-10',
      status: 'partial',
      receiptNo: 'ACC-201',
    },
  ];
  const csv = buildFeeLedgerCsv(fees, 'INR', '2026-12-15');
  assert.ok(csv.startsWith('\uFEFFRecord Type,Student ID,Student Name,Student Mobile,Parent Name,Parent Mobile,Batch'));
  assert.ok(csv.includes('Aarav Patil'));
  assert.ok(csv.includes('4500,2000,2500,125,2625,OVERDUE'));
  assert.ok(csv.includes('ACC-201'));
});

test('buildCsvContent joins headers and rows cleanly', () => {
  const csv = buildCsvContent(['Col1', 'Col2'], [['Alpha', 10]]);
  assert.equal(csv, '\uFEFFCol1,Col2\r\nAlpha,10');
});
