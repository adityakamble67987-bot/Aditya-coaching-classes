import test from 'node:test';
import assert from 'node:assert/strict';
import type { AttendanceRecord, Batch, ExamResult, FeeRecord, Notice, UserProfile } from '../types/meridian';
import { buildSmartAlerts } from './smartAlerts';

const OWNER: UserProfile = {
  uid: 'owner_1',
  email: '2018adityakamble@gmail.com',
  displayName: 'Aditya Kamble',
  phone: '9822000001',
  role: 'owner',
  notifyOnAbsence: true,
  notifyOnNotices: true,
};

const STUDENT: UserProfile = {
  uid: 'stu_1',
  email: 'rohan@test.local',
  displayName: 'Rohan Joshi',
  phone: '9579098734',
  role: 'student',
  notifyOnAbsence: true,
  notifyOnNotices: true,
};

const BATCHES: Batch[] = [
  {
    id: 'b1',
    name: 'Physics Alpha',
    subject: 'Physics',
    schedule: 'Mon/Wed',
    room: '101',
    teacherId: 't1',
    teacherName: 'Priya Patil',
  },
];

test('buildSmartAlerts covers all alert categories including late arrival, late fee, and progress reminders with pre-written messages', () => {
  const attendance: AttendanceRecord[] = [
    { id: 'a1', batchId: 'b1', studentId: 'stu_1', studentName: 'Rohan Joshi', sessionDate: '2026-12-18', status: 'absent', method: 'manual' },
    { id: 'a2', batchId: 'b1', studentId: 'stu_1', studentName: 'Rohan Joshi', sessionDate: '2026-12-18', status: 'late', method: 'manual' },
  ];
  const fees: FeeRecord[] = [
    { id: 'f_over', studentId: 'stu_1', studentName: 'Rohan Joshi', batchId: 'b1', batchName: 'Physics Alpha', title: 'Nov Fee', amount: 3000, paidAmount: 0, dueDate: '2026-12-05', status: 'overdue' },
    { id: 'f_due_soon', studentId: 'stu_1', studentName: 'Rohan Joshi', batchId: 'b1', batchName: 'Physics Alpha', title: 'Dec Fee', amount: 3000, paidAmount: 0, dueDate: '2026-12-18', status: 'pending' },
    { id: 'f_pend', studentId: 'stu_1', studentName: 'Rohan Joshi', batchId: 'b1', batchName: 'Physics Alpha', title: 'Jan Fee', amount: 3000, paidAmount: 0, dueDate: '2027-01-10', status: 'pending' },
  ];
  const exams: ExamResult[] = [
    { id: 'ex1', studentId: 'stu_1', studentName: 'Rohan Joshi', batchId: 'b1', subject: 'Physics', examTitle: 'Midterm', score: 92, maxScore: 100, grade: 'A+', examDate: '2026-12-14', remarks: 'Excellent' },
  ];
  const notices: Notice[] = [
    {
      id: 'n1',
      title: 'Exam Circular',
      body: 'Mock exam on Friday',
      audience: 'all',
      priority: 'urgent',
      authorName: 'Aditya Kamble',
      createdAt: '2026-12-16T08:00:00Z',
    },
  ];
  const progressReminders = [
    {
      id: 'rem_1',
      studentId: 'stu_1',
      studentName: 'Rohan Joshi',
      title: 'Rohan Joshi – Progress report ready',
      reminderDate: '2026-12-18',
      recurrence: 'monthly' as const,
      status: 'scheduled' as const,
      createdBy: OWNER.uid,
    },
  ];

  const alerts = buildSmartAlerts({
    role: 'owner',
    user: OWNER,
    users: [OWNER, STUDENT],
    batches: BATCHES,
    attendance,
    fees,
    exams,
    testAttempts: [],
    notices,
    progressReminders,
    dailyLateFee: 25,
    todayIso: '2026-12-18',
  });

  const categories = new Set(alerts.map((a) => a.category));
  assert.ok(categories.has('absence'));
  assert.ok(categories.has('late_arrival'));
  assert.ok(categories.has('overdue_fee'));
  assert.ok(categories.has('late_fee'));
  assert.ok(categories.has('upcoming_due'));
  assert.ok(categories.has('pending_fee'));
  assert.ok(categories.has('progress_reminder'));
  assert.ok(categories.has('exam_result'));
  assert.ok(categories.has('announcement'));
  assert.equal(categories.size, 9);

  const alertBuckets = new Set(alerts.map((a) => a.alertCategory));
  assert.ok(alertBuckets.has('absent_alerts'));
  assert.ok(alertBuckets.has('late_arrival_alerts'));
  assert.ok(alertBuckets.has('pending_fee_alerts'));
  assert.ok(alertBuckets.has('overdue_fee_alerts'));
  assert.ok(alertBuckets.has('late_fee_alerts'));
  assert.ok(alertBuckets.has('progress_reminders'));
  assert.ok(alertBuckets.has('general'));
  assert.ok(alerts.some((a) => a.category === 'absence' && a.preparedMessage?.includes('was absent today at Aditya Coaching Classes')));
  assert.ok(alerts.some((a) => a.category === 'late_arrival' && a.preparedMessage?.includes('arrived late to class today')));
  assert.ok(alerts.some((a) => a.category === 'pending_fee' && a.preparedMessage?.includes('is currently pending')));
  assert.ok(alerts.some((a) => a.category === 'overdue_fee' && a.preparedMessage?.includes('is overdue')));
  assert.ok(alerts.some((a) => a.category === 'late_fee' && a.preparedMessage?.includes('a late fee has been added')));
  assert.ok(alerts.some((a) => a.category === 'progress_reminder' && a.preparedMessage?.includes('progress report for Rohan Joshi is ready for review')));
});
