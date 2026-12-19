import type {
  AttendanceRecord,
  Batch,
  Enrollment,
  ExamResult,
  ExamTest,
  FeeRecord,
  Notice,
  StudyMaterial,
  TestAttempt,
  TimetableSlot,
} from '../types/meridian';

export interface MonthlyRevenuePoint {
  monthKey: string;
  label: string;
  billed: number;
  collected: number;
  pending: number;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function computeMonthlyRevenueSeries(fees: FeeRecord[]): MonthlyRevenuePoint[] {
  const buckets = new Map<string, MonthlyRevenuePoint>();

  const ensureBucket = (rawDate: string) => {
    const match = /^(\d{4})-(\d{2})/.exec(rawDate || '');
    const monthKey = match ? `${match[1]}-${match[2]}` : 'Unspecified';
    const label = match
      ? `${MONTH_NAMES[Math.max(0, Math.min(11, Number(match[2]) - 1))]} '${match[1].slice(2)}`
      : 'Current';
    const existing = buckets.get(monthKey) ?? {
      monthKey,
      label,
      billed: 0,
      collected: 0,
      pending: 0,
    };
    buckets.set(monthKey, existing);
    return existing;
  };

  for (const fee of fees) {
    const netAmount = Math.max(0, (Number(fee.amount) || 0) - Math.max(0, Number(fee.discountAmount) || 0));
    const paid =
      fee.status === 'paid'
        ? netAmount
        : Math.min(netAmount, Number(fee.paidAmount) || 0);
    const remaining = Math.max(0, netAmount - paid);

    const history = Array.isArray(fee.paymentHistory) && fee.paymentHistory.length > 0
      ? fee.paymentHistory
      : null;

    if (history) {
      for (const entry of history) {
        const entryBucket = ensureBucket(entry.paidDate || fee.paidDate || fee.dueDate || fee.createdAt || '');
        const entryAmt = Math.max(0, Number(entry.amount) || 0);
        entryBucket.collected += entryAmt;
        entryBucket.billed += entryAmt;
      }
      if (remaining > 0) {
        const dueBucket = ensureBucket(fee.dueDate || fee.createdAt || '');
        dueBucket.pending += remaining;
        dueBucket.billed += remaining;
      }
    } else {
      const bucket = ensureBucket(fee.paidDate || fee.dueDate || fee.createdAt || '');
      bucket.billed += netAmount;
      bucket.collected += paid;
      bucket.pending += remaining;
    }
  }

  return Array.from(buckets.values())
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
    .slice(-8);
}

export interface AttendanceAnalyticsSummary {
  total: number;
  present: number;
  late: number;
  absent: number;
  excused: number;
  overallRate: number;
  todayRate: number;
  todayCount: number;
  latestDate: string;
  batchBreakdown: Array<{
    batchId: string;
    batchName: string;
    rate: number;
    total: number;
  }>;
}

export function computeAttendanceAnalytics(
  records: AttendanceRecord[],
  batches: Batch[],
  todayIso = new Date().toISOString().slice(0, 10)
): AttendanceAnalyticsSummary {
  let present = 0;
  let late = 0;
  let absent = 0;
  let excused = 0;

  const batchMap = new Map(batches.map((b) => [b.id, b.name]));
  const batchStats = new Map<string, { attended: number; total: number }>();

  let latestDate = '';
  for (const rec of records) {
    if (rec.sessionDate && rec.sessionDate > latestDate) {
      latestDate = rec.sessionDate;
    }
    if (rec.status === 'present') present += 1;
    else if (rec.status === 'late') late += 1;
    else if (rec.status === 'absent') absent += 1;
    else if (rec.status === 'excused') excused += 1;

    const prev = batchStats.get(rec.batchId) ?? { attended: 0, total: 0 };
    prev.total += 1;
    if (rec.status === 'present' || rec.status === 'late') {
      prev.attended += 1;
    }
    batchStats.set(rec.batchId, prev);
  }

  const targetDate = records.some((r) => r.sessionDate === todayIso) ? todayIso : latestDate;
  const todayRecords = targetDate ? records.filter((r) => r.sessionDate === targetDate) : [];
  const todayAttended = todayRecords.filter(
    (r) => r.status === 'present' || r.status === 'late'
  ).length;

  const total = records.length;
  const overallRate = total > 0 ? Math.round(((present + late) / total) * 100) : 0;
  const todayRate =
    todayRecords.length > 0 ? Math.round((todayAttended / todayRecords.length) * 100) : 0;

  const batchBreakdown = Array.from(batchStats.entries())
    .map(([batchId, st]) => ({
      batchId,
      batchName: batchMap.get(batchId) || batchId,
      rate: st.total > 0 ? Math.round((st.attended / st.total) * 100) : 0,
      total: st.total,
    }))
    .sort((a, b) => b.total - a.total);

  return {
    total,
    present,
    late,
    absent,
    excused,
    overallRate,
    todayRate,
    todayCount: todayRecords.length,
    latestDate: targetDate,
    batchBreakdown,
  };
}

export interface ActivityFeedItem {
  id: string;
  category: 'fee' | 'notice' | 'test';
  title: string;
  subtitle: string;
  dateLabel: string;
}

export function computeRecentActivities(params: {
  fees: FeeRecord[];
  notices: Notice[];
  tests: ExamTest[];
}): ActivityFeedItem[] {
  const items: ActivityFeedItem[] = [];

  for (const f of params.fees.slice(0, 4)) {
    items.push({
      id: `act_fee_${f.id}`,
      category: 'fee',
      title: `${f.studentName || f.studentId} · ${f.title}`,
      subtitle: `${f.status.toUpperCase()} · ${f.batchName}`,
      dateLabel: f.paidDate || f.dueDate,
    });
  }

  for (const n of params.notices.slice(0, 4)) {
    items.push({
      id: `act_not_${n.id}`,
      category: 'notice',
      title: n.title,
      subtitle: `Audience: ${n.audience} · By ${n.authorName}`,
      dateLabel: (n.createdAt || '').slice(0, 10),
    });
  }

  for (const t of params.tests.slice(0, 4)) {
    items.push({
      id: `act_tst_${t.id}`,
      category: 'test',
      title: `Assessment: ${t.title}`,
      subtitle: `${t.subject} · ${t.totalMarks} marks`,
      dateLabel: t.scheduledDate,
    });
  }

  return items
    .sort((a, b) => (b.dateLabel || '').localeCompare(a.dateLabel || ''))
    .slice(0, 8);
}

export interface ExamComparisonPoint {
  id: string;
  label: string;
  subject: string;
  date: string;
  score: number;
  maxScore: number;
  percent: number;
  previousPercent: number | null;
  deltaPercent: number | null;
}

export function computePreviousExamComparison(params: {
  exams: ExamResult[];
  attempts?: TestAttempt[];
  tests?: ExamTest[];
  studentId?: string;
}): ExamComparisonPoint[] {
  const { exams, attempts = [], tests = [], studentId } = params;
  const testMap = new Map(tests.map((t) => [t.id, t]));
  const rawPoints: Array<{
    id: string;
    label: string;
    subject: string;
    date: string;
    score: number;
    maxScore: number;
    percent: number;
  }> = [];

  for (const ex of exams) {
    if (studentId && ex.studentId !== studentId) continue;
    if (ex.maxScore <= 0) continue;
    rawPoints.push({
      id: ex.id,
      label: ex.examTitle,
      subject: ex.subject,
      date: (ex.examDate || '').slice(0, 10),
      score: ex.score,
      maxScore: ex.maxScore,
      percent: Math.round((ex.score / ex.maxScore) * 100),
    });
  }

  for (const att of attempts) {
    if (studentId && att.studentId !== studentId) continue;
    if (att.status !== 'evaluated' || att.score === undefined) continue;
    const test = testMap.get(att.testId);
    const maxScore = att.maxScore ?? test?.totalMarks ?? 100;
    if (maxScore <= 0) continue;
    const percent = att.percentage ?? Math.round((att.score / maxScore) * 100);
    rawPoints.push({
      id: att.id,
      label: test?.title || 'Online Test',
      subject: test?.subject || 'General',
      date: (att.submittedAt || test?.scheduledDate || att.createdAt || '').slice(0, 10),
      score: att.score,
      maxScore,
      percent,
    });
  }

  const sorted = rawPoints.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  return sorted.map((pt, idx) => {
    const prev = idx > 0 ? sorted[idx - 1].percent : null;
    return {
      ...pt,
      previousPercent: prev,
      deltaPercent: prev !== null ? pt.percent - prev : null,
    };
  });
}

export interface SubjectCourseSummary {
  subject: string;
  batches: Batch[];
  teacherNames: string[];
  materialsCount: number;
  timetableCount: number;
  averageExamPercent: number | null;
}

export function computeSubjectSummaries(params: {
  batches: Batch[];
  enrollments: Enrollment[];
  materials: StudyMaterial[];
  timetable: TimetableSlot[];
  exams: ExamResult[];
  studentId?: string;
}): SubjectCourseSummary[] {
  const enrolledBatchIds = params.studentId
    ? new Set(
        params.enrollments
          .filter((e) => e.studentId === params.studentId && e.status === 'active')
          .map((e) => e.batchId)
      )
    : null;

  const scopedBatches = enrolledBatchIds
    ? params.batches.filter((b) => enrolledBatchIds.has(b.id))
    : params.batches;

  const subjectMap = new Map<string, SubjectCourseSummary>();

  for (const batch of scopedBatches) {
    const key = batch.subject.trim() || 'General';
    const prev = subjectMap.get(key) ?? {
      subject: key,
      batches: [],
      teacherNames: [],
      materialsCount: 0,
      timetableCount: 0,
      averageExamPercent: null,
    };
    prev.batches.push(batch);
    if (batch.teacherName && !prev.teacherNames.includes(batch.teacherName)) {
      prev.teacherNames.push(batch.teacherName);
    }
    subjectMap.set(key, prev);
  }

  for (const [subj, summary] of subjectMap.entries()) {
    const batchIdSet = new Set(summary.batches.map((b) => b.id));
    summary.materialsCount = params.materials.filter(
      (m) => m.subject.toLowerCase() === subj.toLowerCase() || batchIdSet.has(m.batchId)
    ).length;
    summary.timetableCount = params.timetable.filter(
      (t) => t.subject.toLowerCase() === subj.toLowerCase() || batchIdSet.has(t.batchId)
    ).length;

    const subjectExams = params.exams.filter(
      (ex) =>
        ex.maxScore > 0 &&
        (ex.subject.toLowerCase() === subj.toLowerCase() || batchIdSet.has(ex.batchId))
    );
    if (subjectExams.length > 0) {
      const avg =
        subjectExams.reduce((acc, ex) => acc + (ex.score / ex.maxScore) * 100, 0) /
        subjectExams.length;
      summary.averageExamPercent = Math.round(avg);
    }
  }

  return Array.from(subjectMap.values());
}

export interface MonthlyAttendancePoint {
  monthKey: string;
  label: string;
  present: number;
  late: number;
  absent: number;
  total: number;
  rate: number;
}

export function computeMonthlyAttendanceSeries(
  records: AttendanceRecord[],
  limitMonths = 6
): MonthlyAttendancePoint[] {
  const buckets = new Map<
    string,
    { monthKey: string; label: string; present: number; late: number; absent: number; total: number }
  >();

  for (const rec of records) {
    const match = /^(\d{4})-(\d{2})/.exec(rec.sessionDate || '');
    if (!match) continue;
    const monthKey = `${match[1]}-${match[2]}`;
    const label = `${MONTH_NAMES[Math.max(0, Math.min(11, Number(match[2]) - 1))]} '${match[1].slice(2)}`;
    const bucket = buckets.get(monthKey) ?? {
      monthKey,
      label,
      present: 0,
      late: 0,
      absent: 0,
      total: 0,
    };
    bucket.total += 1;
    if (rec.status === 'present') bucket.present += 1;
    else if (rec.status === 'late') bucket.late += 1;
    else if (rec.status === 'absent') bucket.absent += 1;
    buckets.set(monthKey, bucket);
  }

  return Array.from(buckets.values())
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
    .slice(-limitMonths)
    .map((b) => ({
      ...b,
      rate: b.total > 0 ? Math.round(((b.present + b.late) / b.total) * 100) : 0,
    }));
}

export interface SubjectPerformanceItem {
  subject: string;
  examsCount: number;
  averagePercent: number;
  latestPercent: number | null;
  deltaPercent: number | null;
}

export function computeSubjectPerformanceBreakdown(
  exams: ExamResult[],
  studentId?: string
): SubjectPerformanceItem[] {
  const bySubject = new Map<string, ExamResult[]>();
  for (const ex of exams) {
    if (studentId && ex.studentId !== studentId) continue;
    if (ex.maxScore <= 0) continue;
    const subj = ex.subject?.trim() || 'General';
    const arr = bySubject.get(subj) ?? [];
    arr.push(ex);
    bySubject.set(subj, arr);
  }

  return Array.from(bySubject.entries())
    .map(([subject, list]) => {
      const sorted = [...list].sort((a, b) => (a.examDate || '').localeCompare(b.examDate || ''));
      const percents = sorted.map((ex) => Math.round((ex.score / ex.maxScore) * 100));
      const averagePercent =
        percents.length > 0
          ? Math.round(percents.reduce((acc, v) => acc + v, 0) / percents.length)
          : 0;
      const latestPercent = percents.length > 0 ? percents[percents.length - 1] : null;
      const prevPercent = percents.length > 1 ? percents[percents.length - 2] : null;
      return {
        subject,
        examsCount: sorted.length,
        averagePercent,
        latestPercent,
        deltaPercent:
          latestPercent !== null && prevPercent !== null ? latestPercent - prevPercent : null,
      };
    })
    .sort((a, b) => b.averagePercent - a.averagePercent);
}

export interface MonthlyProgressPoint {
  monthKey: string;
  label: string;
  examAverage: number | null;
  attendanceRate: number | null;
  overallScore: number;
}

export function computeMonthlyProgressSeries(params: {
  exams: ExamResult[];
  attendance: AttendanceRecord[];
  studentId?: string;
  limitMonths?: number;
}): MonthlyProgressPoint[] {
  const { exams, attendance, studentId, limitMonths = 6 } = params;
  const scopedExams = studentId ? exams.filter((e) => e.studentId === studentId) : exams;
  const scopedAttendance = studentId
    ? attendance.filter((a) => a.studentId === studentId)
    : attendance;

  const examBuckets = new Map<string, number[]>();
  for (const ex of scopedExams) {
    if (ex.maxScore <= 0) continue;
    const match = /^(\d{4})-(\d{2})/.exec(ex.examDate || '');
    if (!match) continue;
    const key = `${match[1]}-${match[2]}`;
    const arr = examBuckets.get(key) ?? [];
    arr.push(Math.round((ex.score / ex.maxScore) * 100));
    examBuckets.set(key, arr);
  }

  const attSeries = computeMonthlyAttendanceSeries(scopedAttendance, 12);
  const attMap = new Map(attSeries.map((pt) => [pt.monthKey, pt.rate]));
  const allKeys = Array.from(new Set([...examBuckets.keys(), ...attMap.keys()])).sort();

  return allKeys.slice(-limitMonths).map((monthKey) => {
    const [yr, mo] = monthKey.split('-');
    const label = `${MONTH_NAMES[Math.max(0, Math.min(11, Number(mo) - 1))]} '${yr.slice(2)}`;
    const exArr = examBuckets.get(monthKey);
    const examAverage =
      exArr && exArr.length > 0
        ? Math.round(exArr.reduce((acc, v) => acc + v, 0) / exArr.length)
        : null;
    const attendanceRate = attMap.get(monthKey) ?? null;
    const parts = [examAverage, attendanceRate].filter((v): v is number => v !== null);
    const overallScore =
      parts.length > 0 ? Math.round(parts.reduce((acc, v) => acc + v, 0) / parts.length) : 0;
    return {
      monthKey,
      label,
      examAverage,
      attendanceRate,
      overallScore,
    };
  });
}
