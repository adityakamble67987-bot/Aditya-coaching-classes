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

export interface StudentScopedData {
  batches: Batch[];
  enrollments: Enrollment[];
  records: AttendanceRecord[];
  fees: FeeRecord[];
  materials: StudyMaterial[];
  exams: ExamResult[];
  timetable: TimetableSlot[];
}

export function getStudentScopedData(params: {
  enrollments: Enrollment[];
  batches: Batch[];
  records: AttendanceRecord[];
  fees: FeeRecord[];
  materials: StudyMaterial[];
  exams: ExamResult[];
  timetable: TimetableSlot[];
  studentId: string;
  extraStudentIds?: string[];
}): StudentScopedData {
  const {
    enrollments,
    batches,
    records,
    fees,
    materials,
    exams,
    timetable,
    studentId,
    extraStudentIds = [],
  } = params;

  const studentIdSet = new Set([studentId, ...extraStudentIds].filter(Boolean));
  const studentEnrollments = enrollments.filter(
    (e) => studentIdSet.has(e.studentId) && e.status === 'active'
  );
  const enrolledBatchIds = new Set(studentEnrollments.map((e) => e.batchId));
  const studentBatches = batches.filter((b) => enrolledBatchIds.has(b.id));

  return {
    batches: studentBatches,
    enrollments: studentEnrollments,
    records: records.filter((r) => studentIdSet.has(r.studentId)),
    fees: fees.filter((f) => studentIdSet.has(f.studentId)),
    materials: materials.filter((m) => enrolledBatchIds.has(m.batchId)),
    exams: exams.filter((ex) => studentIdSet.has(ex.studentId)),
    timetable: timetable.filter((t) => enrolledBatchIds.has(t.batchId)),
  };
}

export interface StudentExamAverageStats {
  averagePercent: number;
  examCount: number;
  totalScore: number;
  totalMax: number;
}

export function computeStudentExamAverage(
  exams: ExamResult[],
  studentId: string,
  extraStudentIds: string[] = []
): StudentExamAverageStats {
  const studentIdSet = new Set([studentId, ...extraStudentIds].filter(Boolean));
  const scoped = exams.filter((e) => studentIdSet.has(e.studentId) && e.maxScore > 0);
  if (scoped.length === 0) {
    return { averagePercent: 0, examCount: 0, totalScore: 0, totalMax: 0 };
  }

  let totalScore = 0;
  let totalMax = 0;
  let percentSum = 0;

  for (const ex of scoped) {
    totalScore += ex.score;
    totalMax += ex.maxScore;
    percentSum += (ex.score / ex.maxScore) * 100;
  }

  return {
    averagePercent: Math.round(percentSum / scoped.length),
    examCount: scoped.length,
    totalScore,
    totalMax,
  };
}

export interface FeeSummary {
  totalBilled: number;
  totalCollected: number;
  totalPending: number;
  paidCount: number;
  overdueCount: number;
}

export function computeNetFeeAmount(grossAmount: number, discountAmount = 0): number {
  const safeGross = Number.isFinite(grossAmount) ? Math.max(0, grossAmount) : 0;
  const safeDiscount = Number.isFinite(discountAmount) ? Math.max(0, discountAmount) : 0;
  return Math.max(0, safeGross - Math.min(safeGross, safeDiscount));
}

export function computeFeeSummary(fees: FeeRecord[]): FeeSummary {
  let totalBilled = 0;
  let totalCollected = 0;
  let paidCount = 0;
  let overdueCount = 0;

  for (const fee of fees) {
    const amount = Number(fee.amount) || 0;
    const paid =
      fee.status === 'paid'
        ? amount
        : Math.min(amount, Number(fee.paidAmount) || 0);

    totalBilled += amount;
    totalCollected += paid;
    if (fee.status === 'paid') paidCount += 1;
    if (fee.status === 'overdue') overdueCount += 1;
  }

  return {
    totalBilled,
    totalCollected,
    totalPending: Math.max(0, totalBilled - totalCollected),
    paidCount,
    overdueCount,
  };
}

export interface RankedTestEntry {
  studentId: string;
  studentName: string;
  batchId: string;
  testId: string;
  testTitle: string;
  score: number;
  maxScore: number;
  percentage: number;
  rank: number;
}

export function computeTestRankings(
  attempts: TestAttempt[],
  tests: ExamTest[],
  users: UserProfile[],
  testIdFilter?: string
): RankedTestEntry[] {
  const testMap = new Map(tests.map((t) => [t.id, t]));
  const userMap = new Map(users.map((u) => [u.uid, u]));

  const evaluated = attempts.filter((a) => {
    if (a.status !== 'evaluated' && a.score === undefined) return false;
    if (testIdFilter && testIdFilter !== 'all' && a.testId !== testIdFilter) return false;
    return true;
  });

  const sorted = [...evaluated].sort((a, b) => {
    const pctA = a.percentage ?? (a.maxScore ? ((a.score ?? 0) / a.maxScore) * 100 : 0);
    const pctB = b.percentage ?? (b.maxScore ? ((b.score ?? 0) / b.maxScore) * 100 : 0);
    if (pctB !== pctA) return pctB - pctA;
    return (b.score ?? 0) - (a.score ?? 0);
  });

  return sorted.map((attempt, idx) => {
    const test = testMap.get(attempt.testId);
    const user = userMap.get(attempt.studentId);
    const maxScore = attempt.maxScore ?? test?.totalMarks ?? 100;
    const score = attempt.score ?? 0;
    const percentage =
      attempt.percentage ?? (maxScore > 0 ? Math.round((score / maxScore) * 100) : 0);

    return {
      studentId: attempt.studentId,
      studentName: attempt.studentName || user?.displayName || attempt.studentId,
      batchId: attempt.batchId,
      testId: attempt.testId,
      testTitle: test?.title || attempt.testId,
      score,
      maxScore,
      percentage,
      rank: idx + 1,
    };
  });
}

export function computeOverallLeaderboard(
  exams: ExamResult[],
  attempts: TestAttempt[],
  users: UserProfile[]
): Array<{
  studentId: string;
  studentName: string;
  assessmentsCount: number;
  averagePercent: number;
  totalPoints: number;
  rank: number;
}> {
  const userMap = new Map(users.map((u) => [u.uid, u]));
  const bucket = new Map<
    string,
    { studentName: string; sumPercent: number; count: number; totalPoints: number }
  >();

  for (const ex of exams) {
    if (ex.maxScore <= 0) continue;
    const pct = (ex.score / ex.maxScore) * 100;
    const prev = bucket.get(ex.studentId) ?? {
      studentName: ex.studentName || userMap.get(ex.studentId)?.displayName || ex.studentId,
      sumPercent: 0,
      count: 0,
      totalPoints: 0,
    };
    prev.sumPercent += pct;
    prev.count += 1;
    prev.totalPoints += ex.score;
    bucket.set(ex.studentId, prev);
  }

  for (const att of attempts) {
    if (att.status !== 'evaluated' || att.score === undefined) continue;
    const maxScore = att.maxScore ?? 100;
    const pct = att.percentage ?? (maxScore > 0 ? (att.score / maxScore) * 100 : 0);
    const prev = bucket.get(att.studentId) ?? {
      studentName: att.studentName || userMap.get(att.studentId)?.displayName || att.studentId,
      sumPercent: 0,
      count: 0,
      totalPoints: 0,
    };
    prev.sumPercent += pct;
    prev.count += 1;
    prev.totalPoints += att.score;
    bucket.set(att.studentId, prev);
  }

  return Array.from(bucket.entries())
    .map(([studentId, info]) => ({
      studentId,
      studentName: info.studentName,
      assessmentsCount: info.count,
      averagePercent: info.count > 0 ? Math.round(info.sumPercent / info.count) : 0,
      totalPoints: info.totalPoints,
      rank: 0,
    }))
    .sort((a, b) => b.averagePercent - a.averagePercent || b.totalPoints - a.totalPoints)
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

export function filterBatchesForUser(params: {
  role: UserProfile['role'];
  user: UserProfile;
  batches: Batch[];
  enrollments: Enrollment[];
}): Batch[] {
  const { role, user, batches, enrollments } = params;
  if (role === 'owner') return batches;
  if (role === 'teacher') {
    const assignedIds = new Set(user.assignedBatchIds || []);
    return batches.filter(
      (b) =>
        b.teacherId === user.uid ||
        (user.linkedProfileUid && b.teacherId === user.linkedProfileUid) ||
        assignedIds.has(b.id)
    );
  }
  const studentIds = new Set(
    [
      user.uid,
      user.linkedProfileUid || '',
      ...(role === 'parent' ? user.linkedStudentIds || [] : []),
    ].filter(Boolean)
  );
  const enrolledBatchIds = new Set([
    ...(user.enrolledBatchIds || []),
    ...enrollments
      .filter((e) => studentIds.has(e.studentId) && e.status !== 'inactive')
      .map((e) => e.batchId),
  ]);
  return batches.filter((b) => enrolledBatchIds.has(b.id));
}

export function filterByBatchAccess<T extends { batchId?: string; broadcastToAll?: boolean }>(params: {
  role: UserProfile['role'];
  user: UserProfile;
  batches: Batch[];
  enrollments: Enrollment[];
  items: T[];
}): T[] {
  const { role, user, batches, enrollments, items } = params;
  if (role === 'owner') return items;
  const accessibleBatchIds = new Set(
    filterBatchesForUser({ role, user, batches, enrollments }).map((b) => b.id)
  );
  return items.filter(
    (item) =>
      item.broadcastToAll === true ||
      (item.batchId ? accessibleBatchIds.has(item.batchId) : false)
  );
}

