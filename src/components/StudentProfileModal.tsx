import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Download, MessageCircle, MessageSquare, X } from 'lucide-react';
import type {
  AttendanceRecord,
  Batch,
  Enrollment,
  ExamResult,
  FeeRecord,
  Institute,
  PerformanceAssessment,
  TestAttempt,
  UserProfile,
} from '../types/meridian';
import { computeStudentAttendanceStats } from '../utils/attendance';
import {
  computeMonthlyAttendanceSeries,
  computeMonthlyProgressSeries,
  computePreviousExamComparison,
  computeSubjectPerformanceBreakdown,
} from '../utils/analyticsCharts';
import { resolveStudentAdmissionId } from '../utils/admissionId';
import { formatCurrency } from '../utils/currency';
import { getTodayIso, normalizeFeeRecord } from '../utils/feeManagement';
import { downloadAcademicReportPdf, downloadFeeReceiptPdf } from '../utils/pdfReport';
import { computeStudentExamAverage } from '../utils/portalSelectors';
import {
  formatReadablePhone,
  launchNativeSmsApp,
  launchWhatsAppChat,
} from '../utils/whatsapp';
import {
  MonthlyAttendanceBarChart,
  MonthlyProgressTrendChart,
} from './ui/DesignSystem';
import { UserAvatar } from './UserAvatar';

interface StudentProfileModalProps {
  open: boolean;
  student: UserProfile | null;
  institute: Institute;
  users: UserProfile[];
  batches: Batch[];
  enrollments: Enrollment[];
  attendance: AttendanceRecord[];
  fees: FeeRecord[];
  exams: ExamResult[];
  testAttempts: TestAttempt[];
  assessments: PerformanceAssessment[];
  onClose: () => void;
  onLogIndividualWhatsApp?: (params: {
    recipient: UserProfile;
    student: UserProfile;
    subject: string;
    body: string;
    category: 'attendance' | 'fee_overdue' | 'fee_late' | 'general';
    channel?: 'whatsapp' | 'sms';
  }) => Promise<void>;
}


export function StudentProfileModal({
  open,
  student,
  institute,
  users,
  batches,
  enrollments,
  attendance,
  fees,
  exams,
  testAttempts,
  assessments,
  onClose,
  onLogIndividualWhatsApp,
}: StudentProfileModalProps) {
  const [expandedSections, setExpandedSections] = useState<Record<number, boolean>>({});
  const [dispatchNotice, setDispatchNotice] = useState<string | null>(null);

  const todayIso = getTodayIso();
  const currencyCode = institute.currencyCode || 'INR';
  const dailyLateFee = institute.overdueDailyLateFee ?? 25;

  const data = useMemo(() => {
    if (!student) return null;
    const userMap = new Map(users.map((u) => [u.uid, u]));
    const batchMap = new Map(batches.map((b) => [b.id, b]));
    const studentIdSet = new Set([
      student.uid,
      ...(student.linkedProfileUid ? [student.linkedProfileUid] : []),
    ]);

    const studentEnrollments = enrollments.filter(
      (e) => studentIdSet.has(e.studentId) && e.status !== 'inactive'
    );
    const enrolledBatches = studentEnrollments
      .map((e) => batchMap.get(e.batchId))
      .filter((b): b is Batch => Boolean(b));

    const studentFees = fees
      .filter((f) => studentIdSet.has(f.studentId))
      .map((f) => normalizeFeeRecord(f, todayIso, userMap, dailyLateFee));

    const totalFeeAmount = studentFees.reduce((sum, f) => sum + f.netAmount, 0);
    const totalPaidAmount = studentFees.reduce((sum, f) => sum + f.paidAmount, 0);
    const overdueFees = studentFees.filter((f) => f.status === 'overdue');
    const overdueAmount = overdueFees.reduce((sum, f) => sum + f.remainingBalance, 0);
    const pendingAmount = studentFees
      .filter((f) => f.status === 'pending')
      .reduce((sum, f) => sum + f.remainingBalance, 0);
    const lateFeeAmount = studentFees.reduce((sum, f) => sum + f.lateFee, 0);

    const paymentHistory = studentFees
      .flatMap((nf) => nf.paymentHistory.map((p) => ({ ...p, feeTitle: nf.fee.title })))
      .sort((a, b) => (b.paidDate || '').localeCompare(a.paidDate || ''));

    const normalizedAttendance = attendance.map((rec) =>
      studentIdSet.has(rec.studentId) ? { ...rec, studentId: student.uid } : rec
    );
    const attStats = computeStudentAttendanceStats(
      student.uid,
      student.displayName,
      normalizedAttendance
    );
    const monthlyAttendance = computeMonthlyAttendanceSeries(
      normalizedAttendance.filter((a) => a.studentId === student.uid),
      6
    );
    const recentAttendance = normalizedAttendance
      .filter((a) => a.studentId === student.uid)
      .sort((a, b) => (b.sessionDate || '').localeCompare(a.sessionDate || ''))
      .slice(0, 10);

    const normalizedExams = exams.map((ex) =>
      studentIdSet.has(ex.studentId) ? { ...ex, studentId: student.uid } : ex
    );
    const studentExams = normalizedExams
      .filter((ex) => ex.studentId === student.uid)
      .sort((a, b) => (b.examDate || '').localeCompare(a.examDate || ''));
    const examStats = computeStudentExamAverage(normalizedExams, student.uid);
    const comparison = computePreviousExamComparison({
      exams: normalizedExams,
      attempts: testAttempts.map((t) =>
        studentIdSet.has(t.studentId) ? { ...t, studentId: student.uid } : t
      ),
      studentId: student.uid,
    });
    const subjectBreakdown = computeSubjectPerformanceBreakdown(normalizedExams, student.uid);
    const monthlyProgress = computeMonthlyProgressSeries({
      exams: normalizedExams,
      attendance: normalizedAttendance,
      studentId: student.uid,
      limitMonths: 6,
    });
    const latestPoint = comparison.length > 0 ? comparison[comparison.length - 1] : null;

    const studentAssessments = assessments.filter((a) => studentIdSet.has(a.studentId));

    const linkedParent = users.find(
      (u) =>
        u.role === 'parent' &&
        (u.linkedStudentIds || []).some((sid) => studentIdSet.has(sid))
    );
    const rawParentPhone =
      (linkedParent?.phone && !/dummy|not set/i.test(linkedParent.phone) ? linkedParent.phone : '') ||
      (student.parentPhone && !/dummy|not set/i.test(student.parentPhone) ? student.parentPhone : '');
    const cleanDigits = rawParentPhone.replace(/[^\d]/g, '');
    const hasParentPhone = cleanDigits.length >= 10;

    return {
      enrolledBatches,
      studentFees,
      totalFeeAmount,
      totalPaidAmount,
      overdueFees,
      overdueAmount,
      pendingAmount,
      lateFeeAmount,
      paymentHistory,
      attStats,
      monthlyAttendance,
      recentAttendance,
      studentExams,
      examStats,
      subjectBreakdown,
      monthlyProgress,
      latestPoint,
      studentAssessments,
      linkedParent,
      rawParentPhone,
      hasParentPhone,
      batchMap,
    };
  }, [
    student,
    users,
    batches,
    enrollments,
    attendance,
    fees,
    exams,
    testAttempts,
    assessments,
    todayIso,
    dailyLateFee,
  ]);

  if (!open || !student || !data) return null;

  function toggleSection(num: number) {
    setExpandedSections((prev) => ({ ...prev, [num]: !prev[num] }));
  }

  const formattedParentPhone = data.rawParentPhone
    ? formatReadablePhone(data.rawParentPhone)
    : 'Not set on file';

  const primaryReceiptFee = data.studentFees.find((f) => f.paidAmount > 0)?.fee;
  const subjectsList =
    student.subjects && student.subjects.length > 0
      ? student.subjects
      : Array.from(new Set(data.enrolledBatches.map((b) => b.subject))).filter(Boolean);
  const parentRelationship = data.linkedParent?.relationship || 'Parent';
  const admissionDateLabel =
    student.admissionDate ||
    data.studentFees[0]?.fee.admissionDate ||
    (student.createdAt ? student.createdAt.slice(0, 10) : '—');
  const primaryBatchLabel =
    data.enrolledBatches.map((b) => b.name).join(', ') || 'Unassigned';

  const rows: Array<{
    num: number;
    title: string;
    summary: string;
    tone: string;
    details: React.ReactNode;
  }> = [
    {
      num: 1,
      title: '1. Overdue Fee',
      summary:
        data.overdueAmount > 0
          ? `${formatCurrency(data.overdueAmount, currencyCode)} (${data.overdueFees.length} invoice${data.overdueFees.length > 1 ? 's' : ''})`
          : 'No overdue balance',
      tone: data.overdueAmount > 0 ? 'text-[#DC2626]' : 'text-[#15803D]',
      details:
        data.overdueFees.length === 0 ? (
          <p className="text-xs text-[#64748B]">All overdue invoices are settled.</p>
        ) : (
          <div className="space-y-1.5 text-xs">
            {data.overdueFees.map((nf) => (
              <div key={nf.fee.id} className="flex items-center justify-between gap-2">
                <span className="text-[#334155]">
                  {nf.fee.title} (Due {nf.fee.dueDate} · {nf.daysOverdue}d overdue)
                </span>
                <span className="font-mono-tabular font-bold text-[#DC2626]">
                  {formatCurrency(nf.remainingBalance, currencyCode)}
                </span>
              </div>
            ))}
          </div>
        ),
    },
    {
      num: 2,
      title: '2. Attendance Percentage',
      summary:
        data.attStats.totalSessions > 0
          ? `${data.attStats.attendanceRate}% (${data.attStats.presentCount + data.attStats.lateCount}/${data.attStats.totalSessions} working days)`
          : 'No sessions recorded',
      tone:
        data.attStats.attendanceRate >= 75
          ? 'text-[#15803D]'
          : data.attStats.totalSessions === 0
            ? 'text-[#64748B]'
            : 'text-[#B45309]',
      details: (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
            <div className="bg-white rounded-lg p-2 border border-[#E2E8F0]">
              <p className="text-[11px] text-[#64748B]">Present</p>
              <p className="font-mono-tabular font-bold text-[#15803D]">{data.attStats.presentCount}</p>
            </div>
            <div className="bg-white rounded-lg p-2 border border-[#E2E8F0]">
              <p className="text-[11px] text-[#64748B]">Late</p>
              <p className="font-mono-tabular font-bold text-[#B45309]">{data.attStats.lateCount}</p>
            </div>
            <div className="bg-white rounded-lg p-2 border border-[#E2E8F0]">
              <p className="text-[11px] text-[#64748B]">Absent</p>
              <p className="font-mono-tabular font-bold text-[#DC2626]">{data.attStats.absentCount}</p>
            </div>
            <div className="bg-white rounded-lg p-2 border border-[#E2E8F0]">
              <p className="text-[11px] text-[#64748B]">Working Days</p>
              <p className="font-mono-tabular font-bold text-[#1D4ED8]">{data.attStats.totalSessions}</p>
            </div>
          </div>
          <MonthlyAttendanceBarChart data={data.monthlyAttendance} />
        </div>
      ),
    },
    {
      num: 3,
      title: '3. Pending Fees',
      summary:
        data.pendingAmount > 0
          ? formatCurrency(data.pendingAmount, currencyCode)
          : data.overdueAmount > 0
            ? 'See overdue above'
            : 'Cleared',
      tone: data.pendingAmount > 0 ? 'text-[#B45309]' : 'text-[#15803D]',
      details: (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            <div className="bg-[#F8FAFC] rounded-lg p-2 border border-[#E2E8F0]">
              <p className="text-[11px] text-[#64748B]">Total Fee</p>
              <p className="font-mono-tabular font-bold text-[#0F172A]">
                {formatCurrency(data.totalFeeAmount, currencyCode)}
              </p>
            </div>
            <div className="bg-[#F0FDF4] rounded-lg p-2 border border-[#BBF7D0]">
              <p className="text-[11px] text-[#15803D]">Paid</p>
              <p className="font-mono-tabular font-bold text-[#15803D]">
                {formatCurrency(data.totalPaidAmount, currencyCode)}
              </p>
            </div>
            <div className="bg-[#FFFBEB] rounded-lg p-2 border border-[#FDE68A]">
              <p className="text-[11px] text-[#B45309]">Pending</p>
              <p className="font-mono-tabular font-bold text-[#B45309]">
                {formatCurrency(data.pendingAmount, currencyCode)}
              </p>
            </div>
            <div className="bg-[#FEF2F2] rounded-lg p-2 border border-[#FECACA]">
              <p className="text-[11px] text-[#DC2626]">Overdue</p>
              <p className="font-mono-tabular font-bold text-[#DC2626]">
                {formatCurrency(data.overdueAmount, currencyCode)}
              </p>
            </div>
          </div>
          {data.studentFees.length === 0 ? (
            <p className="text-[#64748B]">No fee invoices created yet.</p>
          ) : (
            data.studentFees.map((nf) => (
              <div key={nf.fee.id} className="flex items-center justify-between gap-2">
                <span className="text-[#334155]">
                  {nf.fee.title} · {nf.status.toUpperCase()} (Due {nf.fee.dueDate})
                </span>
                <span className="font-mono-tabular font-semibold text-[#0F172A]">
                  Bal {formatCurrency(nf.remainingBalance, currencyCode)}
                </span>
              </div>
            ))
          )}
        </div>
      ),
    },
    {
      num: 4,
      title: '4. Batch and Subjects',
      summary:
        data.enrolledBatches.length > 0
          ? `${data.enrolledBatches.map((b) => b.name).join(', ')}`
          : subjectsList.join(', ') || 'Not enrolled',
      tone: 'text-[#0F172A]',
      details: (
        <div className="space-y-1.5 text-xs">
          <p className="text-[#334155]">
            <span className="text-[#64748B]">Admission Date:</span> {admissionDateLabel} ·{' '}
            <span className="text-[#64748B]">Subjects:</span> {subjectsList.join(', ') || '—'}
          </p>
          {data.enrolledBatches.map((b) => (
            <div key={b.id} className="flex items-center justify-between text-[#0F172A]">
              <span>
                {b.name} ({b.subject})
              </span>
              <span className="text-[#64748B]">
                {b.schedule} · {b.teacherName}
              </span>
            </div>
          ))}
        </div>
      ),
    },
    {
      num: 5,
      title: '5. Examination Results',
      summary:
        data.studentExams.length > 0
          ? `${data.examStats.averagePercent}% avg · Latest ${data.studentExams[0].score}/${data.studentExams[0].maxScore} (${data.studentExams[0].grade})`
          : 'No exam results yet',
      tone: 'text-[#1D4ED8]',
      details: (
        <div className="space-y-3 text-xs">
          {data.latestPoint && data.latestPoint.deltaPercent !== null && (
            <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2 flex items-center justify-between">
              <span className="font-semibold text-[#1E40AF]">Comparison vs Previous Exam</span>
              <span className="font-mono-tabular font-bold text-[#1D4ED8]">
                {data.latestPoint.previousPercent}% → {data.latestPoint.percent}% (
                {data.latestPoint.deltaPercent >= 0 ? '+' : ''}
                {data.latestPoint.deltaPercent}%)
              </span>
            </div>
          )}
          {data.subjectBreakdown.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {data.subjectBreakdown.map((sub) => (
                <div key={sub.subject} className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 flex items-center justify-between">
                  <span className="font-semibold text-[#0F172A]">{sub.subject}</span>
                  <span className="font-mono-tabular font-bold text-[#1D4ED8]">
                    {sub.averagePercent}% avg
                  </span>
                </div>
              ))}
            </div>
          )}
          {data.studentExams.length === 0 ? (
            <p className="text-xs text-[#64748B]">No exam marks published yet.</p>
          ) : (
            <div className="space-y-1.5">
              {data.studentExams.map((ex) => (
                <div key={ex.id} className="flex items-center justify-between gap-2">
                  <span className="text-[#334155]">
                    {ex.examDate} · {ex.examTitle} ({ex.subject})
                  </span>
                  <span className="font-mono-tabular font-semibold text-[#1D4ED8]">
                    {ex.score}/{ex.maxScore} ({ex.grade})
                  </span>
                </div>
              ))}
            </div>
          )}
          <MonthlyProgressTrendChart data={data.monthlyProgress} />
        </div>
      ),
    },
    {
      num: 6,
      title: '6. Late Fee',
      summary:
        data.lateFeeAmount > 0
          ? `${formatCurrency(data.lateFeeAmount, currencyCode)} accrued`
          : formatCurrency(0, currencyCode),
      tone: data.lateFeeAmount > 0 ? 'text-[#DC2626]' : 'text-[#64748B]',
      details: (
        <div className="space-y-1 text-xs text-[#334155]">
          <p>
            Overdue daily late fee:{' '}
            <span className="font-mono-tabular font-semibold text-[#1D4ED8]">
              {formatCurrency(dailyLateFee, currencyCode)}/day
            </span>
          </p>
          {data.studentFees
            .filter((nf) => nf.lateFee > 0)
            .map((nf) => (
              <div key={nf.fee.id} className="flex items-center justify-between">
                <span>
                  {nf.fee.title} ({nf.daysOverdue} days overdue)
                </span>
                <span className="font-mono-tabular font-bold text-[#DC2626]">
                  +{formatCurrency(nf.lateFee, currencyCode)} (Total{' '}
                  {formatCurrency(nf.totalPayableWithLateFee, currencyCode)})
                </span>
              </div>
            ))}
        </div>
      ),
    },
    {
      num: 7,
      title: '7. Parent Contact',
      summary: data.linkedParent
        ? `${data.linkedParent.displayName} (${parentRelationship}) · ${formattedParentPhone}`
        : formattedParentPhone,
      tone: data.hasParentPhone ? 'text-[#15803D]' : 'text-[#B45309]',
      details: (
        <div className="space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[#334155]">
            <span>
              Guardian: {data.linkedParent?.displayName || 'Linked Parent'} ({parentRelationship})
            </span>
            <span className="font-mono-tabular font-semibold">{formattedParentPhone}</span>
          </div>
          {data.linkedParent?.email && (
            <p className="text-[#64748B]">Email: {data.linkedParent.email}</p>
          )}
        </div>
      ),
    },
    {
      num: 8,
      title: '8. Recent Attendance',
      summary:
        data.recentAttendance.length > 0
          ? `${data.recentAttendance[0].sessionDate} · ${data.recentAttendance[0].status.toUpperCase()}`
          : 'No logs yet',
      tone: 'text-[#334155]',
      details:
        data.recentAttendance.length === 0 ? (
          <p className="text-xs text-[#64748B]">No attendance records found.</p>
        ) : (
          <div className="space-y-1 text-xs">
            {data.recentAttendance.map((rec) => (
              <div key={rec.id} className="flex items-center justify-between gap-2">
                <span className="text-[#334155]">
                  {rec.sessionDate} · {data.batchMap.get(rec.batchId)?.name || rec.batchId}
                </span>
                <span
                  className={`font-bold uppercase ${
                    rec.status === 'present'
                      ? 'text-[#15803D]'
                      : rec.status === 'absent'
                        ? 'text-[#DC2626]'
                        : 'text-[#B45309]'
                  }`}
                >
                  {rec.status}
                </span>
              </div>
            ))}
          </div>
        ),
    },
    {
      num: 9,
      title: '9. Payment History',
      summary:
        data.paymentHistory.length > 0
          ? `${data.paymentHistory.length} receipt(s) · Last ${data.paymentHistory[0].paidDate}`
          : 'No payments recorded',
      tone: 'text-[#15803D]',
      details:
        data.paymentHistory.length === 0 ? (
          <p className="text-xs text-[#64748B]">No fee payments recorded yet.</p>
        ) : (
          <div className="space-y-1.5 text-xs">
            {data.paymentHistory.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-2">
                <span className="text-[#334155]">
                  {p.paidDate} · {p.receiptNo} ({p.paymentMethod.toUpperCase()})
                </span>
                <span className="font-mono-tabular font-bold text-[#15803D]">
                  {formatCurrency(p.amount, currencyCode)}
                </span>
              </div>
            ))}
          </div>
        ),
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#0F172A]/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Student Profile: ${student.displayName}`}
    >
      <div className="surface-card w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden border-[#CBD5E1] shadow-2xl">
        <div className="px-5 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <UserAvatar user={student} size="md" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[11px] uppercase tracking-wider text-[#1D4ED8] font-bold">
                  Admission ID: {resolveStudentAdmissionId(student) || student.uid}
                </p>
                {student.gender && (
                  <span className="text-[11px] font-semibold text-[#64748B] capitalize">
                    · {student.gender}
                  </span>
                )}
              </div>
              <h2 className="font-display text-xl font-bold text-[#0F172A] truncate">
                {student.displayName}
              </h2>
              <p className="text-xs text-[#64748B] truncate">
                Batch: {primaryBatchLabel} · Admitted: {admissionDateLabel}
                {student.phone ? ` · Student: ${formatReadablePhone(student.phone)}` : ''}
              </p>
              <p className="text-xs text-[#475569] truncate">
                Parent: {data.linkedParent?.displayName || 'Linked Parent'} ({parentRelationship}) · {formattedParentPhone}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close student profile"
            onClick={onClose}
            className="min-w-[38px] min-h-[38px] rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-[#E2E8F0] bg-white grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs shrink-0">
          <div className="rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] p-2">
            <p className="text-[10px] uppercase text-[#1E40AF] font-semibold">Attendance</p>
            <p className="font-mono-tabular text-sm font-bold text-[#1D4ED8]">
              {data.attStats.totalSessions > 0 ? `${data.attStats.attendanceRate}%` : '—'}
            </p>
          </div>
          <div className="rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] p-2">
            <p className="text-[10px] uppercase text-[#15803D] font-semibold">Exam Avg</p>
            <p className="font-mono-tabular text-sm font-bold text-[#15803D]">
              {data.examStats.examCount > 0 ? `${data.examStats.averagePercent}%` : '—'}
            </p>
          </div>
          <div className="rounded-lg bg-[#FFFBEB] border border-[#FDE68A] p-2">
            <p className="text-[10px] uppercase text-[#B45309] font-semibold">Fee Paid</p>
            <p className="font-mono-tabular text-sm font-bold text-[#B45309]">
              {formatCurrency(data.totalPaidAmount, currencyCode)}
            </p>
          </div>
          <div className="rounded-lg bg-[#FEF2F2] border border-[#FECACA] p-2">
            <p className="text-[10px] uppercase text-[#DC2626] font-semibold">Pending / Overdue</p>
            <p className="font-mono-tabular text-sm font-bold text-[#DC2626]">
              {formatCurrency(data.pendingAmount + data.overdueAmount, currencyCode)}
            </p>
          </div>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-2 flex-1 bg-white">
          {dispatchNotice && (
            <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2 text-xs text-[#1E40AF]">
              {dispatchNotice}
            </div>
          )}

          {rows.map((row) => {
            const isExpanded = Boolean(expandedSections[row.num]);
            return (
              <div
                key={row.num}
                className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleSection(row.num)}
                  aria-expanded={isExpanded}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#F1F5F9] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-[#64748B] shrink-0" />
                    )}
                    <span className="text-xs sm:text-sm font-semibold text-[#0F172A] whitespace-nowrap">
                      {row.title}
                    </span>
                  </div>
                  <span className={`text-xs font-mono-tabular font-semibold truncate ${row.tone}`}>
                    {row.summary}
                  </span>
                </button>
                {isExpanded && (
                  <div className="px-4 py-3 border-t border-[#E2E8F0] bg-white">
                    {row.details}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                downloadAcademicReportPdf({
                  instituteName: institute.name,
                  student,
                  stats: data.attStats,
                  examStats: data.examStats,
                  assessments: data.studentAssessments,
                  exams: data.studentExams,
                })
              }
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Academic Report PDF</span>
            </button>

            {primaryReceiptFee && (
              <button
                type="button"
                onClick={() =>
                  downloadFeeReceiptPdf({
                    instituteName: institute.name,
                    fee: primaryReceiptFee,
                    fallbackCurrencyCode: currencyCode,
                  })
                }
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] text-xs font-semibold text-[#15803D] hover:bg-[#DCFCE7] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Fee Receipt PDF</span>
              </button>
            )}
          </div>

          {(() => {
            const summaryMsg = [
              'Dear Parent,',
              `Academic & Fee Summary from ${institute.name} for ${student.displayName}:`,
              `Attendance: ${data.attStats.attendanceRate}% · Exam Average: ${data.examStats.averagePercent}%`,
              `Overdue Fee: ${formatCurrency(data.overdueAmount, currencyCode)} · Pending Fee: ${formatCurrency(data.pendingAmount, currencyCode)}`,
              'Regards,',
              `${institute.name}.`,
            ].join('\n');
            const targetPhone = data.rawParentPhone || student.phone || '';
            const recipient: UserProfile = data.linkedParent || {
              uid: `parent_${student.uid}`,
              email: student.parentEmail || '',
              displayName: `${student.displayName}'s Parent`,
              phone: targetPhone,
              role: 'parent',
              notifyOnAbsence: true,
              notifyOnNotices: true,
            };
            return (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const res = launchWhatsAppChat(targetPhone, summaryMsg);
                    if (!res.launched) {
                      setDispatchNotice(res.error || 'No valid +91 mobile number on file for WhatsApp.');
                      return;
                    }
                    setDispatchNotice(`WhatsApp chat opened for ${res.formattedPhone}. Review and press Send manually.`);
                    if (onLogIndividualWhatsApp) {
                      void onLogIndividualWhatsApp({
                        recipient,
                        student,
                        subject: `Student Progress Summary · ${student.displayName}`,
                        body: summaryMsg,
                        category: 'general',
                        channel: 'whatsapp',
                      });
                    }
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#16A34A] text-white text-xs font-semibold hover:bg-[#15803D] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp Parent</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const res = launchNativeSmsApp(targetPhone, summaryMsg);
                    if (!res.launched) {
                      setDispatchNotice(res.error || 'No valid +91 mobile number on file for SMS.');
                      return;
                    }
                    setDispatchNotice(`Native SMS app opened for ${res.formattedPhone}. Review and press Send on your device.`);
                    if (onLogIndividualWhatsApp) {
                      void onLogIndividualWhatsApp({
                        recipient,
                        student,
                        subject: `Normal SMS Summary · ${student.displayName}`,
                        body: summaryMsg,
                        category: 'general',
                        channel: 'sms',
                      });
                    }
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Normal SMS Parent</span>
                </button>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
