import test from 'node:test';
import assert from 'node:assert/strict';
import type { AttendanceRecord, Batch, TeacherAttendanceRecord } from '../types/meridian';
import {
  computeAttendancePeriodReport,
  computeStudentAttendanceStats,
  computeTeacherAttendanceStats,
  filterAttendanceRecords,
} from './attendance';

const BATCHES: Batch[] = [
  {
    id: 'b_phy',
    name: 'Applied Physics Alpha',
    subject: 'Physics',
    schedule: 'Mon/Wed',
    room: 'A1',
    teacherId: 't1',
    teacherName: 'Priya Patil',
  },
  {
    id: 'b_math',
    name: 'Mathematics Beta',
    subject: 'Mathematics',
    schedule: 'Tue/Thu',
    room: 'B1',
    teacherId: 't2',
    teacherName: 'Amit Sharma',
  },
];

const RECORDS: AttendanceRecord[] = [
  { id: 'r1', batchId: 'b_phy', studentId: 's1', studentName: 'Rohan', sessionDate: '2026-12-15', status: 'present', method: 'manual' },
  { id: 'r2', batchId: 'b_phy', studentId: 's1', studentName: 'Rohan', sessionDate: '2026-12-13', status: 'absent', method: 'manual' },
  { id: 'r3', batchId: 'b_math', studentId: 's1', studentName: 'Rohan', sessionDate: '2026-12-10', status: 'late', method: 'manual' },
  { id: 'r4', batchId: 'b_math', studentId: 's2', studentName: 'Ananya', sessionDate: '2026-11-28', status: 'present', method: 'manual' },
];

test('filterAttendanceRecords filters accurately by batch, subject, and student', () => {
  assert.equal(filterAttendanceRecords({ records: RECORDS, batches: BATCHES, subject: 'Physics' }).length, 2);
  assert.equal(filterAttendanceRecords({ records: RECORDS, batches: BATCHES, batchId: 'b_math' }).length, 2);
  assert.equal(filterAttendanceRecords({ records: RECORDS, batches: BATCHES, studentId: 's1' }).length, 3);
  assert.equal(
    filterAttendanceRecords({ records: RECORDS, batches: BATCHES, subject: 'Mathematics', studentId: 's1' }).length,
    1
  );
});

test('computeAttendancePeriodReport computes daily, weekly, and monthly attendance breakdowns', () => {
  const daily = computeAttendancePeriodReport(RECORDS, 'daily');
  assert.equal(daily[0].total, 1);
  assert.equal(daily[0].present, 1);
  assert.equal(daily[0].attendanceRate, 100);

  const weekly = computeAttendancePeriodReport(RECORDS, 'weekly');
  assert.equal(weekly[0].total, 1); // 2026-12-15 starts new ISO week (Tue Dec 15)
  assert.equal(weekly[1].total, 2); // 2026-12-13 & 2026-12-10
  assert.equal(weekly[1].absent, 1);
  assert.equal(weekly[1].late, 1);

  const monthly = computeAttendancePeriodReport(RECORDS, 'monthly');
  assert.equal(monthly.length, 2);
  assert.equal(monthly[0].periodKey, '2026-12');
  assert.equal(monthly[0].total, 3);
});

test('computeStudentAttendanceStats & computeTeacherAttendanceStats compute percentages cleanly', () => {
  const stuStats = computeStudentAttendanceStats('s1', 'Rohan', RECORDS);
  assert.equal(stuStats.attendanceRate, 67);

  const teacherAtt: TeacherAttendanceRecord[] = [
    { id: 'ta1', teacherId: 't1', teacherName: 'Priya Patil', date: '2026-12-15', status: 'present' },
    { id: 'ta2', teacherId: 't1', teacherName: 'Priya Patil', date: '2026-12-14', status: 'half_day' },
    { id: 'ta3', teacherId: 't1', teacherName: 'Priya Patil', date: '2026-12-13', status: 'absent' },
  ];
  const tchStats = computeTeacherAttendanceStats(teacherAtt, 't1');
  assert.equal(tchStats.presentDays, 1);
  assert.equal(tchStats.halfDays, 1);
  assert.equal(tchStats.absentDays, 1);
  assert.equal(tchStats.attendanceRate, 50);
});
