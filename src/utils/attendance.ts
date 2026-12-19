import type { AttendanceRecord, Batch, TeacherAttendanceRecord } from '../types/meridian';

export interface StudentAttendanceStats {
  studentId: string;
  studentName: string;
  totalSessions: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  excusedCount: number;
  attendanceRate: number;
}

export function computeStudentAttendanceStats(
  studentId: string,
  studentName: string,
  records: AttendanceRecord[]
): StudentAttendanceStats {
  const scoped = records.filter((r) => r.studentId === studentId);
  let presentCount = 0;
  let lateCount = 0;
  let absentCount = 0;
  let excusedCount = 0;

  for (const rec of scoped) {
    if (rec.status === 'present') presentCount += 1;
    else if (rec.status === 'late') lateCount += 1;
    else if (rec.status === 'absent') absentCount += 1;
    else if (rec.status === 'excused') excusedCount += 1;
  }

  const totalSessions = scoped.length;
  const attended = presentCount + lateCount;
  const attendanceRate = totalSessions > 0 ? Math.round((attended / totalSessions) * 100) : 0;

  return {
    studentId,
    studentName,
    totalSessions,
    presentCount,
    lateCount,
    absentCount,
    excusedCount,
    attendanceRate,
  };
}

export function filterAttendanceRecords(params: {
  records: AttendanceRecord[];
  batches: Batch[];
  batchId?: string;
  subject?: string;
  studentId?: string;
  startDate?: string;
  endDate?: string;
}): AttendanceRecord[] {
  const { records, batches, batchId, subject, studentId, startDate, endDate } = params;
  const batchSubjectMap = new Map(batches.map((b) => [b.id, b.subject]));

  return records.filter((rec) => {
    if (batchId && batchId !== 'all' && rec.batchId !== batchId) return false;
    if (subject && subject !== 'all') {
      const batchSubj = (batchSubjectMap.get(rec.batchId) || '').toLowerCase();
      if (batchSubj !== subject.toLowerCase()) return false;
    }
    if (studentId && studentId !== 'all' && rec.studentId !== studentId) return false;
    if (startDate && rec.sessionDate < startDate) return false;
    if (endDate && rec.sessionDate > endDate) return false;
    return true;
  });
}

export type AttendanceReportPeriod = 'daily' | 'weekly' | 'monthly';

export interface AttendancePeriodReportRow {
  periodKey: string;
  label: string;
  present: number;
  late: number;
  absent: number;
  excused: number;
  total: number;
  attendanceRate: number;
}

function getIsoWeekBucket(isoDate: string): { key: string; label: string } {
  const parsed = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return { key: isoDate, label: isoDate };
  }
  const day = parsed.getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(parsed);
  monday.setUTCDate(parsed.getUTCDate() + diffToMonday);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  const startStr = monday.toISOString().slice(0, 10);
  const endStr = sunday.toISOString().slice(5, 10);
  return { key: startStr, label: `${startStr} -> ${endStr}` };
}

export function computeAttendancePeriodReport(
  records: AttendanceRecord[],
  period: AttendanceReportPeriod
): AttendancePeriodReportRow[] {
  const buckets = new Map<
    string,
    { label: string; present: number; late: number; absent: number; excused: number }
  >();

  for (const rec of records) {
    const rawDate = (rec.sessionDate || '').slice(0, 10);
    if (!rawDate) continue;

    let key = rawDate;
    let label = rawDate;
    if (period === 'weekly') {
      const wk = getIsoWeekBucket(rawDate);
      key = wk.key;
      label = wk.label;
    } else if (period === 'monthly') {
      key = rawDate.slice(0, 7);
      label = key;
    }

    const bucket = buckets.get(key) ?? {
      label,
      present: 0,
      late: 0,
      absent: 0,
      excused: 0,
    };

    if (rec.status === 'present') bucket.present += 1;
    else if (rec.status === 'late') bucket.late += 1;
    else if (rec.status === 'absent') bucket.absent += 1;
    else if (rec.status === 'excused') bucket.excused += 1;

    buckets.set(key, bucket);
  }

  return Array.from(buckets.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([periodKey, b]) => {
      const total = b.present + b.late + b.absent + b.excused;
      const attended = b.present + b.late;
      const attendanceRate = total > 0 ? Math.round((attended / total) * 100) : 0;
      return {
        periodKey,
        label: b.label,
        present: b.present,
        late: b.late,
        absent: b.absent,
        excused: b.excused,
        total,
        attendanceRate,
      };
    });
}

export interface TeacherAttendanceStats {
  totalDays: number;
  presentDays: number;
  lateDays: number;
  halfDays: number;
  leaveDays: number;
  absentDays: number;
  attendanceRate: number;
}

export function computeTeacherAttendanceStats(
  records: TeacherAttendanceRecord[],
  teacherId?: string
): TeacherAttendanceStats {
  const scoped = teacherId ? records.filter((r) => r.teacherId === teacherId) : records;
  let presentDays = 0;
  let lateDays = 0;
  let halfDays = 0;
  let leaveDays = 0;
  let absentDays = 0;

  for (const r of scoped) {
    if (r.status === 'present') presentDays += 1;
    else if (r.status === 'late') lateDays += 1;
    else if (r.status === 'half_day') halfDays += 1;
    else if (r.status === 'leave') leaveDays += 1;
    else if (r.status === 'absent') absentDays += 1;
  }

  const totalDays = scoped.length;
  const effectiveUnits = presentDays + lateDays + halfDays * 0.5;
  const attendanceRate = totalDays > 0 ? Math.round((effectiveUnits / totalDays) * 100) : 0;

  return {
    totalDays,
    presentDays,
    lateDays,
    halfDays,
    leaveDays,
    absentDays,
    attendanceRate,
  };
}

