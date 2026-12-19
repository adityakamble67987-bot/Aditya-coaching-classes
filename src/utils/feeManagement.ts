import type { FeePaymentEntry, FeeRecord, UserProfile } from '../types/meridian';
import { formatCurrency } from './currency';
import { computeNetFeeAmount } from './portalSelectors';
import {
  buildFeeReminderWhatsAppMessage,
  buildWhatsAppShareUrl,
  formatIndianPhoneDisplay,
  sanitizePhoneForWhatsApp,
} from './whatsapp';

export type CanonicalFeeStatus = 'paid' | 'pending' | 'overdue';
export type FeeFilterStatus = 'all' | CanonicalFeeStatus | 'late_fee';
export type FeeDataScope = 'all' | 'real' | 'test';

export function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isTestFeeRecord(
  fee: FeeRecord,
  userMap?: Map<string, UserProfile>
): boolean {
  if (
    fee.isTestData ||
    fee.testLabel === 'DEMO DATA' ||
    fee.testLabel === 'TEST DATA' ||
    fee.testLabel === 'TEST ACCOUNT' ||
    fee.testLabel === 'TEST / DUMMY'
  ) {
    return true;
  }
  const student = userMap?.get(fee.studentId);
  if (
    student &&
    (student.isTestData ||
      student.isTestAccount ||
      student.testLabel === 'DEMO DATA' ||
      student.testLabel === 'TEST / DUMMY')
  ) {
    return true;
  }
  return false;
}

export interface NormalizedFee {
  fee: FeeRecord;
  netAmount: number;
  paidAmount: number;
  remainingBalance: number;
  daysOverdue: number;
  lateFee: number;
  totalPayableWithLateFee: number;
  status: CanonicalFeeStatus;
  isTestData: boolean;
  paymentHistory: FeePaymentEntry[];
}

function diffDaysOverdue(dueDate: string, todayIso: string): number {
  const start = Date.parse(`${(dueDate || '').slice(0, 10)}T00:00:00Z`);
  const end = Date.parse(`${(todayIso || '').slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  return Math.max(0, Math.round((end - start) / 86400000));
}

export function deriveCanonicalFeeStatus(params: {
  amount: number;
  discountAmount?: number;
  paidAmount?: number;
  dueDate: string;
  explicitStatus?: FeeRecord['status'];
  todayIso?: string;
}): {
  netAmount: number;
  paidAmount: number;
  remainingBalance: number;
  status: CanonicalFeeStatus;
} {
  const {
    amount,
    discountAmount = 0,
    paidAmount: rawPaid,
    dueDate,
    explicitStatus,
    todayIso = getTodayIso(),
  } = params;

  const netAmount = computeNetFeeAmount(Number(amount) || 0, Number(discountAmount) || 0);
  const resolvedPaidRaw =
    rawPaid !== undefined
      ? Number(rawPaid) || 0
      : explicitStatus === 'paid'
        ? netAmount
        : 0;
  const paidAmount = Math.max(0, Math.min(netAmount, resolvedPaidRaw));
  const remainingBalance = Math.max(0, netAmount - paidAmount);

  if (remainingBalance === 0 && (netAmount > 0 || explicitStatus === 'paid')) {
    return { netAmount, paidAmount: netAmount, remainingBalance: 0, status: 'paid' };
  }

  const isPastDue = Boolean(dueDate && dueDate < todayIso);
  return {
    netAmount,
    paidAmount,
    remainingBalance,
    status: isPastDue ? 'overdue' : 'pending',
  };
}

export function normalizeFeeRecord(
  fee: FeeRecord,
  todayIso = getTodayIso(),
  userMap?: Map<string, UserProfile>,
  dailyLateFee = 25
): NormalizedFee {
  const derived = deriveCanonicalFeeStatus({
    amount: fee.amount,
    discountAmount: fee.discountAmount,
    paidAmount: fee.paidAmount,
    dueDate: fee.dueDate,
    explicitStatus: fee.status,
    todayIso,
  });

  const daysOverdue =
    derived.status === 'overdue' && derived.remainingBalance > 0
      ? diffDaysOverdue(fee.dueDate, todayIso)
      : 0;
  const lateFee =
    derived.status === 'paid' || derived.remainingBalance <= 0
      ? 0
      : typeof fee.lateFee === 'number' && fee.lateFee >= 0
        ? Math.round(fee.lateFee)
        : daysOverdue > 0
          ? Math.min(2000, daysOverdue * Math.max(0, dailyLateFee))
          : 0;
  const totalPayableWithLateFee = derived.remainingBalance + lateFee;

  const existingHistory = Array.isArray(fee.paymentHistory) ? fee.paymentHistory : [];
  const paymentHistory: FeePaymentEntry[] =
    existingHistory.length > 0
      ? existingHistory
      : derived.paidAmount > 0
        ? [
            {
              id: `${fee.id}_initial_pay`,
              amount: derived.paidAmount,
              paidDate: fee.paidDate || fee.dueDate || todayIso,
              paymentMethod: fee.paymentMethod || 'upi',
              receiptNo: fee.receiptNo || `ACC-${fee.id.slice(0, 6).toUpperCase()}`,
              isTestData: isTestFeeRecord(fee, userMap),
            },
          ]
        : [];

  return {
    fee: {
      ...fee,
      status: derived.status,
      paidAmount: derived.paidAmount,
      lateFee,
      paymentHistory,
    },
    netAmount: derived.netAmount,
    paidAmount: derived.paidAmount,
    remainingBalance: derived.remainingBalance,
    daysOverdue,
    lateFee,
    totalPayableWithLateFee,
    status: derived.status,
    isTestData: isTestFeeRecord(fee, userMap),
    paymentHistory,
  };
}

export interface RecordPaymentInput {
  amount: number;
  paymentMethod: FeePaymentEntry['paymentMethod'];
  paidDate?: string;
  recordedBy?: string;
  note?: string;
  receiptNo?: string;
}

export type RecordPaymentResult =
  | {
      ok: true;
      updatedFee: FeeRecord;
      patch: Partial<FeeRecord>;
      receiptEntry: FeePaymentEntry;
      remainingAfter: number;
    }
  | {
      ok: false;
      error: string;
    };

export function validateAndApplyFeePayment(
  fee: FeeRecord,
  input: RecordPaymentInput,
  todayIso = getTodayIso()
): RecordPaymentResult {
  const normalized = normalizeFeeRecord(fee, todayIso);
  if (normalized.remainingBalance <= 0) {
    return { ok: false, error: 'This student fee account is already fully paid.' };
  }

  const paymentAmount = Math.round(Number(input.amount) || 0);
  if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
    return { ok: false, error: 'Enter a valid INR payment amount greater than 0.' };
  }

  if (paymentAmount > normalized.remainingBalance) {
    return {
      ok: false,
      error: `Payment exceeds remaining balance (${formatCurrency(normalized.remainingBalance, fee.currencyCode || 'INR')}).`,
    };
  }

  const paidDate = input.paidDate || todayIso;
  const suffix = `${Date.now().toString().slice(-5)}${Math.floor(10 + Math.random() * 89)}`;
  const receiptNo =
    input.receiptNo?.trim() ||
    `ACC-${paidDate.slice(0, 4)}-${suffix}`;

  const receiptEntry: FeePaymentEntry = {
    id: `pay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    amount: paymentAmount,
    paidDate,
    paymentMethod: input.paymentMethod || 'upi',
    receiptNo,
    ...(input.recordedBy ? { recordedBy: input.recordedBy } : {}),
    ...(input.note?.trim() ? { note: input.note.trim() } : {}),
    ...(normalized.isTestData ? { isTestData: true } : {}),
  };

  const nextPaidAmount = normalized.paidAmount + paymentAmount;
  const nextDerived = deriveCanonicalFeeStatus({
    amount: fee.amount,
    discountAmount: fee.discountAmount,
    paidAmount: nextPaidAmount,
    dueDate: fee.dueDate,
    todayIso,
  });

  const nextHistory = [...normalized.paymentHistory, receiptEntry];
  const patch: Partial<FeeRecord> = {
    paidAmount: nextDerived.paidAmount,
    paidDate,
    paymentMethod: input.paymentMethod,
    receiptNo,
    status: nextDerived.status,
    paymentHistory: nextHistory,
  };

  return {
    ok: true,
    updatedFee: { ...fee, ...patch },
    patch,
    receiptEntry,
    remainingAfter: nextDerived.remainingBalance,
  };
}

export interface FeeMetricsSnapshot {
  totalStudents: number;
  billedStudents: number;
  totalFeesExpected: number;
  totalFeesCollected: number;
  pendingFeeAmount: number;
  overdueFeeAmount: number;
  lateFeeTotal: number;
  totalOutstandingAmount: number;
  totalPayableIncludingLateFees: number;
  paidStudentsCount: number;
  pendingStudentsCount: number;
  lateFeeStudentsCount: number;
  overdueStudentsCount: number;
  paidRecordsCount: number;
  pendingRecordsCount: number;
  lateFeeRecordsCount: number;
  overdueRecordsCount: number;
}

export interface OwnerFeeDashboardAnalytics {
  scoped: FeeMetricsSnapshot;
  real: FeeMetricsSnapshot;
  test: FeeMetricsSnapshot;
  collectionRatePercent: number;
}

function computeSnapshot(
  studentUsers: UserProfile[],
  normalizedFees: NormalizedFee[],
  canonicalStudentIdMap: Map<string, string>
): FeeMetricsSnapshot {
  let totalFeesExpected = 0;
  let totalFeesCollected = 0;
  let pendingFeeAmount = 0;
  let overdueFeeAmount = 0;
  let lateFeeTotal = 0;
  let paidRecordsCount = 0;
  let pendingRecordsCount = 0;
  let lateFeeRecordsCount = 0;
  let overdueRecordsCount = 0;

  const studentStatusPriority = new Map<string, CanonicalFeeStatus>();
  const lateFeeStudentIds = new Set<string>();

  for (const item of normalizedFees) {
    totalFeesExpected += item.netAmount;
    totalFeesCollected += item.paidAmount;
    lateFeeTotal += item.lateFee;

    const canonicalStudentId =
      canonicalStudentIdMap.get(item.fee.studentId) || item.fee.studentId;

    if (item.lateFee > 0) {
      lateFeeRecordsCount += 1;
      lateFeeStudentIds.add(canonicalStudentId);
    }

    if (item.status === 'paid') {
      paidRecordsCount += 1;
    } else if (item.status === 'overdue') {
      overdueFeeAmount += item.remainingBalance;
      overdueRecordsCount += 1;
    } else {
      pendingFeeAmount += item.remainingBalance;
      pendingRecordsCount += 1;
    }

    const prev = studentStatusPriority.get(canonicalStudentId);
    if (
      !prev ||
      item.status === 'overdue' ||
      (item.status === 'pending' && prev === 'paid')
    ) {
      studentStatusPriority.set(canonicalStudentId, item.status);
    }
  }

  let paidStudentsCount = 0;
  let pendingStudentsCount = 0;
  let overdueStudentsCount = 0;
  for (const status of studentStatusPriority.values()) {
    if (status === 'paid') paidStudentsCount += 1;
    else if (status === 'overdue') overdueStudentsCount += 1;
    else pendingStudentsCount += 1;
  }

  const allStudentIds = new Set<string>([
    ...studentUsers.map((u) => canonicalStudentIdMap.get(u.uid) || u.uid),
    ...studentStatusPriority.keys(),
  ]);

  return {
    totalStudents: allStudentIds.size,
    billedStudents: studentStatusPriority.size,
    totalFeesExpected,
    totalFeesCollected,
    pendingFeeAmount,
    overdueFeeAmount,
    lateFeeTotal,
    totalOutstandingAmount: pendingFeeAmount + overdueFeeAmount,
    totalPayableIncludingLateFees: pendingFeeAmount + overdueFeeAmount + lateFeeTotal,
    paidStudentsCount,
    pendingStudentsCount,
    lateFeeStudentsCount: lateFeeStudentIds.size,
    overdueStudentsCount,
    paidRecordsCount,
    pendingRecordsCount,
    lateFeeRecordsCount,
    overdueRecordsCount,
  };
}

export function computeOwnerFeeDashboardMetrics(params: {
  users: UserProfile[];
  fees: FeeRecord[];
  scope?: FeeDataScope;
  todayIso?: string;
}): OwnerFeeDashboardAnalytics {
  const { users, fees, scope = 'all', todayIso = getTodayIso() } = params;
  const userMap = new Map(users.map((u) => [u.uid, u]));
  const rawStudentUsers = users.filter((u) => u.role === 'student');

  // Map pre-created stub UID -> active claimed auth UID so student counts never double-count
  const canonicalStudentIdMap = new Map<string, string>();
  const supersededStubIds = new Set<string>();
  for (const stu of rawStudentUsers) {
    if (stu.linkedProfileUid) {
      canonicalStudentIdMap.set(stu.linkedProfileUid, stu.uid);
      supersededStubIds.add(stu.linkedProfileUid);
    }
  }
  const studentUsers = rawStudentUsers.filter((u) => !supersededStubIds.has(u.uid));

  const normalized = fees.map((f) => normalizeFeeRecord(f, todayIso, userMap));
  const realFees = normalized.filter((n) => !n.isTestData);
  const testFees = normalized.filter((n) => n.isTestData);

  const realStudents = studentUsers.filter((u) => !u.isTestAccount && !u.isTestData);
  const testStudents = studentUsers.filter((u) => Boolean(u.isTestAccount || u.isTestData));

  const real = computeSnapshot(realStudents, realFees, canonicalStudentIdMap);
  const test = computeSnapshot(testStudents, testFees, canonicalStudentIdMap);
  const all = computeSnapshot(studentUsers, normalized, canonicalStudentIdMap);

  const scoped = scope === 'real' ? real : scope === 'test' ? test : all;
  const collectionRatePercent =
    scoped.totalFeesExpected > 0
      ? Math.round((scoped.totalFeesCollected / scoped.totalFeesExpected) * 100)
      : 0;

  return {
    scoped,
    real,
    test,
    collectionRatePercent,
  };
}

export function filterFeeRecords(params: {
  fees: FeeRecord[];
  users: UserProfile[];
  statusFilter: FeeFilterStatus;
  searchQuery?: string;
  batchFilter?: string;
  scopeFilter?: FeeDataScope;
  todayIso?: string;
}): NormalizedFee[] {
  const {
    fees,
    users,
    statusFilter,
    searchQuery = '',
    batchFilter = 'all',
    scopeFilter = 'all',
    todayIso = getTodayIso(),
  } = params;

  const userMap = new Map(users.map((u) => [u.uid, u]));
  const queryLower = searchQuery.trim().toLowerCase();

  return fees
    .map((f) => normalizeFeeRecord(f, todayIso, userMap))
    .filter((item) => {
      if (scopeFilter === 'real' && item.isTestData) return false;
      if (scopeFilter === 'test' && !item.isTestData) return false;
      if (statusFilter === 'late_fee') {
        if (item.lateFee <= 0) return false;
      } else if (statusFilter !== 'all' && item.status !== statusFilter) {
        return false;
      }
      if (batchFilter !== 'all' && item.fee.batchId !== batchFilter) return false;

      if (queryLower) {
        const student = userMap.get(item.fee.studentId);
        const studentCode = (item.fee.studentCode || student?.rollNumber || '').toLowerCase();
        const studentName = (item.fee.studentName || student?.displayName || item.fee.studentId).toLowerCase();
        const studentPhone = (item.fee.studentPhone || student?.phone || '').toLowerCase();
        const batchName = (item.fee.batchName || '').toLowerCase();
        const course = (item.fee.course || student?.course || '').toLowerCase();
        const receiptNo = (item.fee.receiptNo || '').toLowerCase();
        const parentName = (item.fee.parentName || '').toLowerCase();
        const parentPhone = (item.fee.parentPhone || student?.parentPhone || '').toLowerCase();

        const matches =
          studentName.includes(queryLower) ||
          studentCode.includes(queryLower) ||
          studentPhone.includes(queryLower) ||
          item.fee.studentId.toLowerCase().includes(queryLower) ||
          batchName.includes(queryLower) ||
          course.includes(queryLower) ||
          receiptNo.includes(queryLower) ||
          parentName.includes(queryLower) ||
          parentPhone.includes(queryLower);

        if (!matches) return false;
      }

      return true;
    })
    .sort((a, b) => {
      const rank = { overdue: 0, pending: 1, paid: 2 } as const;
      if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
      return (a.fee.studentCode || a.fee.studentName || '').localeCompare(
        b.fee.studentCode || b.fee.studentName || ''
      );
    });
}

export interface WhatsAppFeeReminderInfo {
  allowed: boolean;
  rawPhone: string;
  formattedPhone: string;
  contactLabel: string;
  messagePreview: string;
  whatsappUrl: string | null;
  reason?: string;
}

export function getFeeParentWhatsAppEligibility(params: {
  instituteName: string;
  fee: FeeRecord;
  users: UserProfile[];
  todayIso?: string;
}): WhatsAppFeeReminderInfo {
  const { instituteName, fee, users, todayIso = getTodayIso() } = params;
  const userMap = new Map(users.map((u) => [u.uid, u]));
  const normalized = normalizeFeeRecord(fee, todayIso, userMap);

  const student = userMap.get(fee.studentId);
  const linkedParent = users.find(
    (u) =>
      u.role === 'parent' &&
      (u.uid === fee.parentId || (u.linkedStudentIds || []).includes(fee.studentId))
  );

  const candidatePhone =
    (fee.parentPhone && !/dummy|not set/i.test(fee.parentPhone) ? fee.parentPhone : '') ||
    (linkedParent?.phone && !/dummy|not set/i.test(linkedParent.phone) ? linkedParent.phone : '') ||
    (student?.parentPhone && !/dummy|not set/i.test(student.parentPhone) ? student.parentPhone : '');

  const sanitized = sanitizePhoneForWhatsApp(candidatePhone);
  const hasValidNumber = sanitized.length >= 10;

  const messagePreview = buildFeeReminderWhatsAppMessage({
    instituteName,
    studentName: fee.studentName || student?.displayName || fee.studentId,
    fee,
    title: fee.course ? `${fee.course} (${fee.title})` : fee.title,
    amount: normalized.remainingBalance,
    lateFee: normalized.lateFee,
    dueDate: fee.dueDate,
    currencyCode: fee.currencyCode || 'INR',
    isOverdue: normalized.status === 'overdue',
  });

  if (!hasValidNumber) {
    return {
      allowed: false,
      rawPhone: '',
      formattedPhone: 'Not set',
      contactLabel:
        fee.parentContactLabel || 'Parent mobile not on file',
      messagePreview,
      whatsappUrl: null,
      reason: 'Add a valid 10-digit parent mobile number in the Directory to enable WhatsApp and SMS reminders.',
    };
  }

  return {
    allowed: true,
    rawPhone: candidatePhone,
    formattedPhone: formatIndianPhoneDisplay(candidatePhone),
    contactLabel: fee.parentName || linkedParent?.displayName || 'Linked Parent',
    messagePreview,
    whatsappUrl: buildWhatsAppShareUrl(candidatePhone, messagePreview),
  };
}
