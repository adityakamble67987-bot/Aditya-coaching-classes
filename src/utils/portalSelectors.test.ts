import test from 'node:test';
import assert from 'node:assert/strict';
import { computeStudentAttendanceStats } from './attendance';
import { formatCurrency, resolveInstituteCurrency } from './currency';
import {
  computeFeeSummary,
  computeNetFeeAmount,
  computeOverallLeaderboard,
  computeStudentExamAverage,
  computeTestRankings,
  getStudentScopedData,
} from './portalSelectors';
import type {
  AttendanceRecord,
  Batch,
  Enrollment,
  ExamResult,
  ExamTest,
  FeeRecord,
  StudyMaterial,
  TestAttempt,
  TimetableSlot,
  UserProfile,
} from '../types/meridian';

test('resolveInstituteCurrency defaults to INR without fake USD fallback', () => {
  const resolved = resolveInstituteCurrency({ id: 'inst1', name: 'Aditya Coaching Classes' });
  assert.equal(resolved.currencyCode, 'INR');
  assert.equal(resolved.symbol, '₹');
  assert.ok(formatCurrency(12500, resolved.currencyCode).includes('₹'));
});

test('computeStudentAttendanceStats calculates accurate attendance rate', () => {
  const records: AttendanceRecord[] = [
    { id: '1', batchId: 'b1', studentId: 's1', sessionDate: '2026-12-01', status: 'present', method: 'manual' },
    { id: '2', batchId: 'b1', studentId: 's1', sessionDate: '2026-12-02', status: 'late', method: 'manual' },
    { id: '3', batchId: 'b1', studentId: 's1', sessionDate: '2026-12-03', status: 'absent', method: 'manual' },
    { id: '4', batchId: 'b1', studentId: 's1', sessionDate: '2026-12-04', status: 'present', method: 'qr' },
    { id: '5', batchId: 'b1', studentId: 's2', sessionDate: '2026-12-04', status: 'absent', method: 'manual' },
  ];
  const stats = computeStudentAttendanceStats('s1', 'Aarav', records);
  assert.equal(stats.totalSessions, 4);
  assert.equal(stats.presentCount, 2);
  assert.equal(stats.lateCount, 1);
  assert.equal(stats.absentCount, 1);
  assert.equal(stats.attendanceRate, 75);
});

test('getStudentScopedData scopes batches, fees, and study materials cleanly', () => {
  const batches: Batch[] = [
    { id: 'b1', name: 'JEE Physics A', subject: 'Physics', schedule: 'Mon/Wed', room: '101', teacherId: 't1', teacherName: 'Prof. Sharma' },
    { id: 'b2', name: 'NEET Bio', subject: 'Biology', schedule: 'Tue/Thu', room: '102', teacherId: 't2', teacherName: 'Dr. Nair' },
  ];
  const enrollments: Enrollment[] = [
    { id: 'e1', batchId: 'b1', studentId: 's1', status: 'active' },
  ];
  const materials: StudyMaterial[] = [
    { id: 'm1', batchId: 'b1', batchName: 'JEE Physics A', title: 'Kinematics Notes', subject: 'Physics', format: 'PDF', summary: 'Ch 1' },
    { id: 'm2', batchId: 'b2', batchName: 'NEET Bio', title: 'Cell Biology', subject: 'Biology', format: 'PDF', summary: 'Ch 2' },
  ];
  const fees: FeeRecord[] = [
    { id: 'f1', studentId: 's1', batchId: 'b1', batchName: 'JEE Physics A', title: 'Term 1', amount: 15000, dueDate: '2026-12-10', status: 'paid' },
    { id: 'f2', studentId: 's2', batchId: 'b2', batchName: 'NEET Bio', title: 'Term 1', amount: 15000, dueDate: '2026-12-10', status: 'pending' },
  ];

  const scoped = getStudentScopedData({
    enrollments,
    batches,
    records: [],
    fees,
    materials,
    exams: [] as ExamResult[],
    timetable: [] as TimetableSlot[],
    studentId: 's1',
  });

  assert.equal(scoped.batches.length, 1);
  assert.equal(scoped.fees.length, 1);
  assert.equal(scoped.materials.length, 1);
});

test('computeFeeSummary and computeTestRankings compute accurate totals and ranks', () => {
  const fees: FeeRecord[] = [
    { id: 'f1', studentId: 's1', batchId: 'b1', batchName: 'B1', title: 'Q1', amount: 10000, dueDate: '2026-12-01', status: 'paid' },
    { id: 'f2', studentId: 's1', batchId: 'b1', batchName: 'B1', title: 'Q2', amount: 10000, paidAmount: 4000, dueDate: '2026-12-15', status: 'partial' },
    { id: 'f3', studentId: 's2', batchId: 'b1', batchName: 'B1', title: 'Q2', amount: 5000, dueDate: '2026-12-05', status: 'overdue' },
  ];
  const summary = computeFeeSummary(fees);
  assert.equal(summary.totalBilled, 25000);
  assert.equal(summary.totalCollected, 14000);
  assert.equal(summary.totalPending, 11000);
  assert.equal(summary.overdueCount, 1);

  const tests: ExamTest[] = [
    { id: 't1', batchId: 'b1', title: 'Unit Test 1', subject: 'Physics', scheduledDate: '2026-12-10', durationMinutes: 60, totalMarks: 100, status: 'completed' },
  ];
  const users: UserProfile[] = [
    { uid: 's1', email: 's1@test.com', displayName: 'Riya', phone: '9999999999', role: 'student', notifyOnAbsence: true, notifyOnNotices: true },
    { uid: 's2', email: 's2@test.com', displayName: 'Kabir', phone: '8888888888', role: 'student', notifyOnAbsence: true, notifyOnNotices: true },
  ];
  const attempts: TestAttempt[] = [
    { id: 'a1', testId: 't1', batchId: 'b1', studentId: 's1', status: 'evaluated', score: 82, maxScore: 100, percentage: 82 },
    { id: 'a2', testId: 't1', batchId: 'b1', studentId: 's2', status: 'evaluated', score: 94, maxScore: 100, percentage: 94 },
  ];

  const rankings = computeTestRankings(attempts, tests, users);
  assert.equal(rankings[0].studentName, 'Kabir');
  assert.equal(rankings[0].rank, 1);
  assert.equal(rankings[1].studentName, 'Riya');
  assert.equal(rankings[1].rank, 2);

  const examAvg = computeStudentExamAverage(
    [{ id: 'ex1', batchId: 'b1', studentId: 's1', examTitle: 'Midterm', subject: 'Math', examDate: '2026-12-01', score: 45, maxScore: 50, grade: 'A+', remarks: 'Good' }],
    's1'
  );
  assert.equal(examAvg.averagePercent, 90);

  const overall = computeOverallLeaderboard([], attempts, users);
  assert.equal(overall[0].studentId, 's2');
});

test('computeNetFeeAmount clamps discounts safely without negative totals', () => {
  assert.equal(computeNetFeeAmount(5000, 1200), 3800);
  assert.equal(computeNetFeeAmount(5000, 7500), 0);
  assert.equal(computeNetFeeAmount(5000, -300), 5000);
  assert.equal(computeNetFeeAmount(5000), 5000);
});

