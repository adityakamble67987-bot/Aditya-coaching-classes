import test from 'node:test';
import assert from 'node:assert/strict';
import type { FeeRecord, UserProfile } from '../types/meridian';
import { computeMonthlyRevenueSeries } from '../utils/analyticsCharts';
import { buildFeeLedgerCsv } from '../utils/csvExport';
import {
  computeOwnerFeeDashboardMetrics,
  deriveCanonicalFeeStatus,
  filterFeeRecords,
  getFeeParentWhatsAppEligibility,
  normalizeFeeRecord,
  validateAndApplyFeePayment,
} from './feeManagement';
import { buildTestAccountsDataset, TEST_IDS } from './testAccounts';
import {
  buildDummyTestStudentsDataset,
  planDummyTestStudentsUpserts,
} from './testStudentDatabase';

const TODAY = '2026-12-15';

test('buildDummyTestStudentsDataset creates 12 realistic students (ACC2026001–ACC2026012) distributed 4 paid / 4 pending / 4 overdue with linked parents', () => {
  const dataset = buildDummyTestStudentsDataset({ instituteId: 'aditya_coaching' });

  assert.equal(dataset.students.length, 12);
  assert.equal(dataset.parents.length, 12);
  assert.equal(dataset.enrollments.length, 12);
  assert.equal(dataset.fees.length, 12);

  let paidCount = 0;
  let pendingCount = 0;
  let overdueCount = 0;

  dataset.fees.forEach((fee, idx) => {
    const norm = normalizeFeeRecord(fee, TODAY);
    if (norm.status === 'paid') paidCount += 1;
    if (norm.status === 'pending') pendingCount += 1;
    if (norm.status === 'overdue') overdueCount += 1;

    const expectedId = `ACC2026${String(idx + 1).padStart(3, '0')}`;
    assert.equal(fee.isTestData, false);
    assert.equal(fee.testLabel, undefined);
    assert.equal(fee.currencyCode, 'INR');
    assert.equal(fee.studentCode, expectedId);
    assert.ok(fee.course && fee.course.length > 5);
    assert.ok(fee.admissionDate && fee.admissionDate.startsWith('2026-'));
    assert.ok(fee.parentName && fee.parentName.length > 2);
    assert.ok(['Father', 'Mother', 'Guardian'].includes(fee.parentRelationship || ''));
    assert.equal(fee.parentPhone, '9579098734');
    assert.equal(fee.parentContactLabel, `${fee.parentName} (${fee.parentRelationship})`);
    assert.ok(!String(fee.notes || '').includes('DEMO DATA'));
  });

  dataset.students.forEach((stu, idx) => {
    const expectedId = `ACC2026${String(idx + 1).padStart(3, '0')}`;
    assert.equal(stu.admissionId, expectedId);
    assert.equal(stu.rollNumber, expectedId);
    assert.equal(stu.isTestAccount, false);
    assert.equal(stu.isTestData, false);
    assert.equal(stu.testLabel, undefined);
    assert.equal(stu.phone, '7840949945');
    assert.equal(stu.parentPhone, '9579098734');
    assert.equal(stu.otpVerified, false);
    assert.equal(stu.passwordSet, false);
    assert.equal(stu.accountActivated, false);
  });

  dataset.parents.forEach((par) => {
    assert.equal(par.isTestAccount, false);
    assert.equal(par.isTestData, false);
    assert.equal(par.testLabel, undefined);
    assert.equal(par.phone, '9579098734');
    assert.ok(['Father', 'Mother', 'Guardian'].includes(par.relationship || ''));
  });

  assert.equal(paidCount, 4);
  assert.equal(pendingCount, 4);
  assert.equal(overdueCount, 4);
});

test('planDummyTestStudentsUpserts is idempotent and never overwrites real non-test students', () => {
  const realStudent: UserProfile = {
    uid: 'real_stu_1',
    email: 'real.student@adityacoaching.in',
    displayName: 'Real Student',
    phone: '9800000001',
    role: 'student',
    admissionId: 'ACC2026001', // collides on purpose to test protection
    rollNumber: 'ACC2026001',
    notifyOnAbsence: true,
    notifyOnNotices: true,
    isTestAccount: false,
    isTestData: false,
  };

  const firstPlan = planDummyTestStudentsUpserts({
    existingUsers: [realStudent],
    existingEnrollments: [],
    existingFees: [],
    instituteId: 'aditya_coaching',
  });

  assert.equal(firstPlan.skippedExistingNonTest.length, 1);
  assert.equal(firstPlan.usersToCreate.length, 23); // 11 students + 12 parents
  assert.equal(firstPlan.feesToCreate.length, 12);

  // Second run with all created records present should produce zero duplicates
  const secondPlan = planDummyTestStudentsUpserts({
    existingUsers: [realStudent, ...firstPlan.usersToCreate],
    existingEnrollments: firstPlan.enrollmentsToCreate,
    existingFees: firstPlan.feesToCreate,
    instituteId: 'aditya_coaching',
  });

  assert.equal(secondPlan.usersToCreate.length, 0);
  assert.equal(secondPlan.usersToUpdate.length, 0);
  assert.equal(secondPlan.enrollmentsToCreate.length, 0);
  assert.equal(secondPlan.feesToCreate.length, 0);
  assert.equal(secondPlan.feesToUpdate.length, 0);
  assert.equal(secondPlan.alreadyExistingCount, 47);

  // If existing demo records have stale phone values, plan repairs them cleanly
  const staleUsers = firstPlan.usersToCreate.map((u) =>
    u.role === 'student' ? { ...u, phone: '9999999999' } : u
  );
  const updatePlan = planDummyTestStudentsUpserts({
    existingUsers: [realStudent, ...staleUsers],
    existingEnrollments: firstPlan.enrollmentsToCreate,
    existingFees: firstPlan.feesToCreate,
    instituteId: 'aditya_coaching',
  });
  assert.equal(updatePlan.usersToCreate.length, 0);
  assert.equal(updatePlan.usersToUpdate.length, 11);
});

test('deriveCanonicalFeeStatus enforces PAID / PENDING / OVERDUE invariants accurately', () => {
  assert.deepEqual(
    deriveCanonicalFeeStatus({
      amount: 30000,
      paidAmount: 30000,
      dueDate: '2026-11-01',
      todayIso: TODAY,
    }),
    { netAmount: 30000, paidAmount: 30000, remainingBalance: 0, status: 'paid' }
  );

  assert.deepEqual(
    deriveCanonicalFeeStatus({
      amount: 30000,
      paidAmount: 10000,
      dueDate: '2026-12-20',
      explicitStatus: 'partial',
      todayIso: TODAY,
    }),
    { netAmount: 30000, paidAmount: 10000, remainingBalance: 20000, status: 'pending' }
  );

  assert.deepEqual(
    deriveCanonicalFeeStatus({
      amount: 30000,
      paidAmount: 10000,
      dueDate: '2026-12-01',
      explicitStatus: 'partial',
      todayIso: TODAY,
    }),
    { netAmount: 30000, paidAmount: 10000, remainingBalance: 20000, status: 'overdue' }
  );
});

test('validateAndApplyFeePayment records partial and full payments, appends history, updates status, and generates receipts', () => {
  const overdueFee: FeeRecord = {
    id: 'test_fee_db_21',
    studentId: 'test_stu_db_21',
    studentName: 'Pranav Pawar',
    studentCode: 'ACC-2026-121',
    batchId: TEST_IDS.batchPhysics,
    batchName: 'Applied Physics - Cohort Alpha',
    title: 'Class 12 Applied Physics',
    amount: 32000,
    paidAmount: 16000,
    currencyCode: 'INR',
    dueDate: '2026-11-15',
    status: 'overdue',
    isTestData: true,
    testLabel: 'TEST DATA',
  };

  // Reject invalid amounts
  const zeroAttempt = validateAndApplyFeePayment(
    overdueFee,
    { amount: 0, paymentMethod: 'upi' },
    TODAY
  );
  assert.equal(zeroAttempt.ok, false);

  const overpayAttempt = validateAndApplyFeePayment(
    overdueFee,
    { amount: 20000, paymentMethod: 'upi' },
    TODAY
  );
  assert.equal(overpayAttempt.ok, false);

  // Partial payment ₹6,000 -> remaining ₹10,000 -> still overdue since dueDate < TODAY
  const partResult = validateAndApplyFeePayment(
    overdueFee,
    { amount: 6000, paymentMethod: 'upi', paidDate: TODAY, recordedBy: 'Aditya Kamble' },
    TODAY
  );
  assert.equal(partResult.ok, true);
  if (!partResult.ok) return;

  assert.equal(partResult.remainingAfter, 10000);
  assert.equal(partResult.patch.paidAmount, 22000);
  assert.equal(partResult.patch.status, 'overdue');
  assert.ok(partResult.receiptEntry.receiptNo.startsWith('ACC-2026-'));

  // Final settlement ₹10,000 -> remaining 0 -> PAID
  const finalResult = validateAndApplyFeePayment(
    partResult.updatedFee,
    { amount: 10000, paymentMethod: 'bank_transfer', paidDate: TODAY },
    TODAY
  );
  assert.equal(finalResult.ok, true);
  if (!finalResult.ok) return;

  assert.equal(finalResult.remainingAfter, 0);
  assert.equal(finalResult.patch.paidAmount, 32000);
  assert.equal(finalResult.patch.status, 'paid');
  assert.equal((finalResult.patch.paymentHistory || []).length, 3); // initial inferred + 2 new
});

test('computeOwnerFeeDashboardMetrics includes live 12 students in real institute metrics and deduplicates linked stub accounts', () => {
  const realStudentStub: UserProfile = {
    uid: 'stu_acc2026014',
    email: 'real@adityacoaching.in',
    displayName: 'Real Student',
    phone: '9800000001',
    role: 'student',
    admissionId: 'ACC2026014',
    notifyOnAbsence: true,
    notifyOnNotices: true,
  };
  const realStudentClaimed: UserProfile = {
    ...realStudentStub,
    uid: 'auth_uid_real_1',
    linkedProfileUid: 'stu_acc2026014',
    otpVerified: true,
    passwordSet: true,
    accountActivated: true,
  };
  const realFee: FeeRecord = {
    id: 'real_fee_1',
    studentId: 'stu_acc2026014',
    studentName: 'Real Student',
    batchId: 'b_real',
    batchName: 'Real Batch',
    title: 'Tuition',
    amount: 5000,
    paidAmount: 5000,
    currencyCode: 'INR',
    dueDate: '2026-12-01',
    status: 'paid',
    isTestData: false,
  };

  const dummy = buildDummyTestStudentsDataset({ instituteId: 'aditya_coaching' });
  const metrics = computeOwnerFeeDashboardMetrics({
    users: [realStudentStub, realStudentClaimed, ...dummy.students, ...dummy.parents],
    fees: [realFee, ...dummy.fees],
    scope: 'all',
    todayIso: TODAY,
  });

  // Linked stub+claimed docs deduplicate; all 12 seeded students + 1 extra student count as active institute students
  assert.equal(metrics.real.totalStudents, 13);
  assert.equal(metrics.real.paidStudentsCount, 5);
  assert.equal(metrics.real.pendingStudentsCount, 4);
  assert.equal(metrics.real.overdueStudentsCount, 4);
  assert.equal(metrics.test.totalStudents, 0);
  assert.equal(metrics.scoped.totalStudents, 13);
  assert.ok(metrics.scoped.totalFeesCollected > 5000);
  assert.ok(metrics.scoped.pendingFeeAmount > 0);
  assert.ok(metrics.scoped.overdueFeeAmount > 0);
});

test('filterFeeRecords and getFeeParentWhatsAppEligibility enforce search, batch, and safe parent number rules', () => {
  const accountSeed = buildTestAccountsDataset({
    ownerUid: 'owner_1',
    instituteId: 'aditya_coaching',
  });
  const dummy = buildDummyTestStudentsDataset({ instituteId: 'aditya_coaching' });
  const allUsers = [...accountSeed.users, ...dummy.students, ...dummy.parents];
  const allFees = [...accountSeed.fees, ...dummy.fees];

  // Search by Admission ID ACC2026009 (Pranav Pawar - overdue)
  const byId = filterFeeRecords({
    fees: allFees,
    users: allUsers,
    statusFilter: 'overdue',
    searchQuery: 'ACC2026009',
    todayIso: TODAY,
  });
  assert.equal(byId.length, 1);
  assert.equal(byId[0].fee.studentName, 'Pranav Pawar');

  // Batch filter on Physics paid students
  const physicsPaid = filterFeeRecords({
    fees: allFees,
    users: allUsers,
    statusFilter: 'paid',
    batchFilter: TEST_IDS.batchPhysics,
    todayIso: TODAY,
  });
  assert.ok(physicsPaid.every((item) => item.fee.batchId === TEST_IDS.batchPhysics && item.status === 'paid'));

  // WhatsApp check: Rohan Joshi Parent has verified 9579098734 (+919579098734)
  const rohanFee = accountSeed.fees[0];
  const rohanWa = getFeeParentWhatsAppEligibility({
    instituteName: 'Aditya Coaching Classes',
    fee: rohanFee,
    users: allUsers,
    todayIso: TODAY,
  });
  assert.equal(rohanWa.allowed, true);
  assert.ok(rohanWa.whatsappUrl?.includes('https://wa.me/919579098734'));

  // Demo student ACC2026009 has linked parent phone 9579098734 (+919579098734)
  const nishaWa = getFeeParentWhatsAppEligibility({
    instituteName: 'Aditya Coaching Classes',
    fee: byId[0].fee,
    users: allUsers,
    todayIso: TODAY,
  });
  assert.equal(nishaWa.allowed, true);
  assert.ok(nishaWa.whatsappUrl?.includes('https://wa.me/919579098734'));

  // Missing phone fee must still be safely blocked from WhatsApp send
  const blockedWa = getFeeParentWhatsAppEligibility({
    instituteName: 'Aditya Coaching Classes',
    fee: { ...byId[0].fee, id: 'no_phone_fee', studentId: 'no_phone_stu', parentId: undefined, parentPhone: '' },
    users: allUsers,
    todayIso: TODAY,
  });
  assert.equal(blockedWa.allowed, false);

  // Late Fee filter returns overdue accounts accruing ₹25/day late fee
  const lateFeeOnly = filterFeeRecords({
    fees: allFees,
    users: allUsers,
    statusFilter: 'late_fee',
    todayIso: TODAY,
  });
  assert.ok(lateFeeOnly.length >= 4);
  assert.ok(lateFeeOnly.every((item) => item.lateFee > 0));

  // CSV export and monthly chart include canonical fields + student mobile without demo tags
  const csv = buildFeeLedgerCsv(dummy.fees, 'INR', TODAY);
  assert.ok(csv.includes('ACC2026001'));
  assert.ok(!csv.includes('DEMO DATA'));
  assert.ok(csv.includes('ACTIVE'));
  assert.ok(csv.includes('OVERDUE'));
  assert.ok(csv.includes('7840949945'));
  assert.ok(csv.includes('9579098734'));

  const monthly = computeMonthlyRevenueSeries(dummy.fees);
  assert.ok(monthly.length > 0);
  assert.ok(monthly.some((m) => m.collected > 0));
});
