import test from 'node:test';
import assert from 'node:assert/strict';
import type { ProgressReminder } from '../types/meridian';
import {
  buildProgressReportWhatsAppMessage,
  computeNextReminderDate,
  enrichAndSortProgressReminders,
  getEndOfMonthIso,
} from './progressReminders';

test('getEndOfMonthIso and computeNextReminderDate handle month boundaries and leap years cleanly', () => {
  assert.equal(getEndOfMonthIso(2026, 1), '2026-02-28');
  assert.equal(getEndOfMonthIso(2028, 1), '2028-02-29');
  assert.equal(getEndOfMonthIso(2026, 11), '2026-12-31');

  assert.equal(computeNextReminderDate('2026-01-31', 'monthly'), '2026-02-28');
  assert.equal(computeNextReminderDate('2026-12-17', 'monthly'), '2027-01-17');
  assert.equal(computeNextReminderDate('2026-12-17', 'month_end'), '2027-01-31');
  assert.equal(computeNextReminderDate('2026-12-17', 'none'), '2026-12-17');
});

test('enrichAndSortProgressReminders flags due today, overdue, and upcoming correctly', () => {
  const reminders: ProgressReminder[] = [
    {
      id: 'rem_future',
      studentId: 's1',
      studentName: 'Aarav Deshmukh',
      title: 'Month-End Review',
      reminderDate: '2026-12-31',
      recurrence: 'month_end',
      status: 'scheduled',
      createdBy: 'owner_1',
    },
    {
      id: 'rem_today',
      studentId: 's2',
      studentName: 'Ananya Kulkarni',
      title: 'Monthly Progress Report',
      reminderDate: '2026-12-17',
      recurrence: 'monthly',
      status: 'scheduled',
      createdBy: 'owner_1',
    },
    {
      id: 'rem_done',
      studentId: 's3',
      studentName: 'Vivaan Joshi',
      title: 'Completed Review',
      reminderDate: '2026-12-10',
      recurrence: 'none',
      status: 'completed',
      createdBy: 'owner_1',
    },
  ];

  const sorted = enrichAndSortProgressReminders(reminders, '2026-12-17');
  assert.equal(sorted[0].id, 'rem_today');
  assert.equal(sorted[0].isDueToday, true);
  assert.equal(sorted[0].daysUntil, 0);

  assert.equal(sorted[1].id, 'rem_future');
  assert.equal(sorted[1].daysUntil, 14);
  assert.equal(sorted[1].recurrenceLabel, 'Month-End Recurring');

  assert.equal(sorted[2].id, 'rem_done');
});

test('buildProgressReportWhatsAppMessage creates tailored Parent and Student messages', () => {
  const parentMsg = buildProgressReportWhatsAppMessage({
    instituteName: 'Aditya Coaching Classes',
    studentName: 'Rohan Joshi',
    studentCode: 'ACC2026001',
    attendanceRate: 92,
    examAverage: 88,
    latestRemark: 'Strong in Mechanics',
    recipientRole: 'parent',
  });
  assert.ok(parentMsg.includes('Dear Parent,'));
  assert.ok(parentMsg.includes('Rohan Joshi'));
  assert.ok(parentMsg.includes('92%'));
  assert.ok(parentMsg.includes('88%'));
  assert.ok(parentMsg.includes('Strong in Mechanics'));

  const studentMsg = buildProgressReportWhatsAppMessage({
    instituteName: 'Aditya Coaching Classes',
    studentName: 'Rohan Joshi',
    attendanceRate: 92,
    examAverage: 88,
    recipientRole: 'student',
  });
  assert.ok(studentMsg.includes('Dear Rohan Joshi,'));
});

import {
  buildDemoProgressReminders,
  DEMO_INITIAL_DATE,
  DEMO_PARENT_PHONE,
  DEMO_STUDENT_PHONE,
} from './testStudentDatabase';

test('buildDemoProgressReminders populates all 13 demo students with consistent demo numbers on 2026-12-18', () => {
  assert.equal(DEMO_INITIAL_DATE, '2026-12-18');
  assert.equal(DEMO_STUDENT_PHONE, '7840949945');
  assert.equal(DEMO_PARENT_PHONE, '9579098734');
  const seeded = buildDemoProgressReminders({
    instituteId: 'aditya_coaching',
    ownerUid: 'owner_1',
    todayIso: DEMO_INITIAL_DATE,
  });
  assert.equal(seeded.length, 13);
  for (const rem of seeded) {
    assert.equal(rem.studentPhone, '7840949945');
    assert.equal(rem.parentPhone, '9579098734');
    assert.equal(rem.status, 'scheduled');
  }
  assert.ok(seeded.filter((r) => r.reminderDate === DEMO_INITIAL_DATE).length >= 5);
});
