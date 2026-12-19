import type {
  AttendanceRecord,
  Batch,
  Enrollment,
  FeeRecord,
  TeacherAttendanceRecord,
  UserProfile,
} from '../types/meridian';
import { getTodayIso, normalizeFeeRecord } from './feeManagement';

export function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvContent(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  // UTF-8 BOM ensures Excel opens INR symbols and international characters cleanly
  return `\uFEFF${lines.join('\r\n')}`;
}

export function buildFeeLedgerCsv(
  fees: FeeRecord[],
  fallbackCurrency = 'INR',
  todayIso = getTodayIso()
): string {
  const headers = [
    'Record Type',
    'Student ID',
    'Student Name',
    'Student Mobile',
    'Parent Name',
    'Parent Mobile',
    'Batch',
    'Course',
    'Admission Date',
    'Fee Description',
    'Currency',
    'Total Course Fee',
    'Amount Paid',
    'Remaining Balance',
    'Late Fee (₹25/day)',
    'Total Payable (Incl. Late Fee)',
    'Status',
    'Due Date',
    'Last Payment Date',
    'Latest Receipt No',
    'Payment Mode',
  ];

  const rows = fees.map((raw) => {
    const norm = normalizeFeeRecord(raw, todayIso);
    const f = norm.fee;
    return [
      'ACTIVE',
      f.studentCode || f.studentId,
      f.studentName || f.studentId,
      f.studentPhone || '',
      f.parentName || '',
      f.parentPhone || '',
      f.batchName,
      f.course || '',
      f.admissionDate || '',
      f.title,
      f.currencyCode || fallbackCurrency,
      norm.netAmount,
      norm.paidAmount,
      norm.remainingBalance,
      norm.lateFee,
      norm.totalPayableWithLateFee,
      norm.status.toUpperCase(),
      f.dueDate,
      f.paidDate || '',
      f.receiptNo || '',
      (f.paymentMethod || '').toUpperCase(),
    ];
  });

  return buildCsvContent(headers, rows);
}

export function buildAttendanceCsv(records: AttendanceRecord[], batches: Batch[]): string {
  const batchMap = new Map(batches.map((b) => [b.id, b.name]));
  const headers = ['Date', 'Batch', 'Subject', 'Student', 'Status', 'Method', 'Marked By'];
  const rows = records.map((r) => {
    const batch = batches.find((b) => b.id === r.batchId);
    return [
      r.sessionDate,
      batchMap.get(r.batchId) || r.batchId,
      batch?.subject || '',
      r.studentName || r.studentId,
      r.status.toUpperCase(),
      r.method.toUpperCase(),
      r.markedByName || r.markedBy || '',
    ];
  });
  return buildCsvContent(headers, rows);
}

export function buildTeacherAttendanceCsv(records: TeacherAttendanceRecord[]): string {
  const headers = ['Date', 'Teacher Name', 'Status', 'Check In', 'Check Out', 'Notes'];
  const rows = records.map((r) => [
    r.date,
    r.teacherName,
    r.status.toUpperCase(),
    r.checkInTime || '',
    r.checkOutTime || '',
    r.notes || '',
  ]);
  return buildCsvContent(headers, rows);
}

export function buildStudentsCsv(
  users: UserProfile[],
  enrollments: Enrollment[],
  batches: Batch[]
): string {
  const batchMap = new Map(batches.map((b) => [b.id, b.name]));
  const students = users.filter((u) => u.role === 'student');
  const headers = ['Name', 'Email', 'Phone', 'Roll No', 'Enrolled Batches', 'Status'];
  const rows = students.map((s) => {
    const batchNames = enrollments
      .filter((e) => e.studentId === s.uid && e.status === 'active')
      .map((e) => batchMap.get(e.batchId) || e.batchId)
      .join(' | ');
    return [
      s.displayName,
      s.email,
      s.phone || '',
      s.rollNumber || '',
      batchNames || 'Unassigned',
      (s.status || 'active').toUpperCase(),
    ];
  });
  return buildCsvContent(headers, rows);
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
