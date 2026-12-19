import test from 'node:test';
import assert from 'node:assert/strict';
import type { AttendanceRecord, Batch, ExamResult, ExamTest, FeeRecord, Notice, StudyMaterial, TimetableSlot } from '../types/meridian';
import {
  computeAttendanceAnalytics,
  computeMonthlyRevenueSeries,
  computePreviousExamComparison,
  computeRecentActivities,
  computeSubjectSummaries,
} from './analyticsCharts';

test('computeMonthlyRevenueSeries aggregates collected and pending amounts chronologically', () => {
  const fees: FeeRecord[] = [
    {
      id: 'f1',
      studentId: 's1',
      batchId: 'b1',
      batchName: 'Batch A',
      title: 'Nov Fee',
      amount: 3000,
      paidAmount: 3000,
      dueDate: '2026-11-05',
      paidDate: '2026-11-04',
      status: 'paid',
    },
    {
      id: 'f2',
      studentId: 's2',
      batchId: 'b1',
      batchName: 'Batch A',
      title: 'Dec Fee',
      amount: 4000,
      paidAmount: 1500,
      dueDate: '2026-12-10',
      status: 'partial',
    },
  ];

  const series = computeMonthlyRevenueSeries(fees);
  assert.equal(series.length, 2);
  assert.equal(series[0].monthKey, '2026-11');
  assert.equal(series[0].collected, 3000);
  assert.equal(series[0].pending, 0);
  assert.equal(series[1].monthKey, '2026-12');
  assert.equal(series[1].collected, 1500);
  assert.equal(series[1].pending, 2500);
});

test('computeAttendanceAnalytics calculates status counts, today rate, and batch breakdown', () => {
  const batches: Batch[] = [
    { id: 'b1', name: 'Class 12 Physics', subject: 'Physics', schedule: '5 PM', room: 'A', teacherId: 't1', teacherName: 'Prof' },
  ];
  const records: AttendanceRecord[] = [
    { id: 'a1', batchId: 'b1', studentId: 's1', sessionDate: '2026-12-15', status: 'present', method: 'manual' },
    { id: 'a2', batchId: 'b1', studentId: 's2', sessionDate: '2026-12-15', status: 'absent', method: 'manual' },
    { id: 'a3', batchId: 'b1', studentId: 's1', sessionDate: '2026-12-14', status: 'late', method: 'manual' },
  ];

  const summary = computeAttendanceAnalytics(records, batches, '2026-12-15');
  assert.equal(summary.total, 3);
  assert.equal(summary.present, 1);
  assert.equal(summary.absent, 1);
  assert.equal(summary.late, 1);
  assert.equal(summary.overallRate, 67);
  assert.equal(summary.todayRate, 50);
  assert.equal(summary.batchBreakdown[0].batchName, 'Class 12 Physics');
});

test('computeRecentActivities, computeSubjectSummaries, and computePreviousExamComparison produce sorted summaries', () => {
  const batches: Batch[] = [
    { id: 'b1', name: 'JEE Physics', subject: 'Physics', schedule: '5 PM', room: 'A', teacherId: 't1', teacherName: 'Prof. Rao' },
  ];
  const notices: Notice[] = [
    { id: 'n1', title: 'Exam Notice', body: 'Sunday test', audience: 'all', authorName: 'Director', createdAt: '2026-12-15T10:00:00Z' },
  ];
  const tests: ExamTest[] = [
    {
      id: 't1',
      batchId: 'b1',
      batchName: 'JEE Physics',
      subject: 'Physics',
      title: 'Electrostatics Mock',
      scheduledDate: '2026-12-20',
      durationMinutes: 60,
      totalMarks: 100,
      questions: [],
      status: 'published',
    },
  ];
  const materials: StudyMaterial[] = [
    { id: 'm1', batchId: 'b1', title: 'Optics Notes', subject: 'Physics', format: 'PDF', summary: 'Summary' },
  ];
  const timetable: TimetableSlot[] = [
    { id: 'tt1', batchId: 'b1', subject: 'Physics', dayOfWeek: 'Monday', timeRange: '5:00 PM', room: 'A', teacherName: 'Prof. Rao' },
  ];
  const exams: ExamResult[] = [
    { id: 'ex1', batchId: 'b1', studentId: 's1', examTitle: 'Unit 1', subject: 'Physics', examDate: '2026-12-10', score: 40, maxScore: 50, grade: 'A', remarks: 'Good' },
    { id: 'ex2', batchId: 'b1', studentId: 's1', examTitle: 'Unit 2', subject: 'Physics', examDate: '2026-12-16', score: 45, maxScore: 50, grade: 'A+', remarks: 'Great' },
  ];

  const activities = computeRecentActivities({ fees: [], notices, tests });
  assert.equal(activities.length, 2);
  assert.equal(activities[0].dateLabel, '2026-12-20');
  assert.equal(activities[0].category, 'test');

  const subjects = computeSubjectSummaries({
    batches,
    enrollments: [{ id: 'e1', batchId: 'b1', studentId: 's1', status: 'active' }],
    materials,
    timetable,
    exams,
    studentId: 's1',
  });
  assert.equal(subjects.length, 1);
  assert.equal(subjects[0].subject, 'Physics');
  assert.equal(subjects[0].averageExamPercent, 85);

  const comparison = computePreviousExamComparison({ exams, studentId: 's1' });
  assert.equal(comparison.length, 2);
  assert.equal(comparison[0].percent, 80);
  assert.equal(comparison[1].percent, 90);
  assert.equal(comparison[1].deltaPercent, 10);
});
