import { useState, type FormEvent } from 'react';
import { Award, BarChart3, CalendarCheck2, Download, MessageCircle, PlusCircle, TrendingUp } from 'lucide-react';
import type {
  AttendanceRecord,
  Batch,
  Enrollment,
  ExamResult,
  ExamTest,
  Institute,
  PerformanceAssessment,
  TestAttempt,
  UserProfile,
} from '../types/meridian';
import { resolveStudentAdmissionId } from '../utils/admissionId';
import {
  computeMonthlyProgressSeries,
  computePreviousExamComparison,
  computeSubjectPerformanceBreakdown,
} from '../utils/analyticsCharts';
import { computeStudentAttendanceStats } from '../utils/attendance';
import { downloadAcademicReportPdf } from '../utils/pdfReport';
import { computeStudentExamAverage } from '../utils/portalSelectors';
import { buildProgressReportWhatsAppMessage } from '../utils/progressReminders';
import type { DispatchModalPayload } from './MessageDispatchModal';
import {
  EmptyState,
  ExamComparisonChart,
  HorizontalProgressMetric,
  MonthlyProgressTrendChart,
  StatCard,
  ToastBanner,
} from './ui/DesignSystem';

interface PerformanceAnalyticsPanelProps {
  role: 'owner' | 'teacher' | 'student' | 'parent';
  institute: Institute;
  currentUser: UserProfile;
  batches: Batch[];
  users: UserProfile[];
  enrollments: Enrollment[];
  records: AttendanceRecord[];
  assessments: PerformanceAssessment[];
  testAttempts: TestAttempt[];
  tests?: ExamTest[];
  exams?: ExamResult[];
  targetStudentId?: string;
  onSaveAssessment?: (
    assessment: Omit<PerformanceAssessment, 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onSaveExamResult?: (exam: Omit<ExamResult, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onOpenDispatch?: (payload: DispatchModalPayload) => void;
  onLogIndividualWhatsApp?: (params: {
    recipient: UserProfile;
    student: UserProfile;
    subject: string;
    body: string;
    category: 'attendance' | 'fee_overdue' | 'fee_late' | 'general';
    channel?: 'whatsapp' | 'sms';
  }) => Promise<void>;
}

export function PerformanceAnalyticsPanel({
  role,
  institute,
  currentUser,
  batches,
  users,
  records,
  assessments,
  testAttempts,
  tests = [],
  exams = [],
  targetStudentId,
  onSaveAssessment,
  onSaveExamResult,
  onOpenDispatch,
  onLogIndividualWhatsApp,
}: PerformanceAnalyticsPanelProps) {
  const isStaff = role === 'owner' || role === 'teacher';
  const studentList = users.filter((u) => u.role === 'student');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    targetStudentId || (role === 'student' ? currentUser.uid : studentList[0]?.uid || currentUser.uid)
  );

  const activeStudentId =
    role === 'student'
      ? currentUser.uid
      : targetStudentId || selectedStudentId || currentUser.uid;
  const activeStudent =
    users.find((u) => u.uid === activeStudentId) ||
    ({
      ...currentUser,
      uid: activeStudentId,
      displayName: currentUser.displayName,
    } as UserProfile);

  const [batchId, setBatchId] = useState(batches[0]?.id || '');
  const [subject, setSubject] = useState(batches[0]?.subject || 'Physics');
  const [term, setTerm] = useState('Term 1 · 2026');
  const [conceptMastery, setConceptMastery] = useState(85);
  const [studyRegularity, setStudyRegularity] = useState(85);
  const [testAccuracy, setTestAccuracy] = useState(80);
  const [classParticipation, setClassParticipation] = useState(90);
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [examTitleInput, setExamTitleInput] = useState('Monthly Assessment');
  const [examSubjectInput, setExamSubjectInput] = useState(batches[0]?.subject || 'Physics');
  const [examDateInput, setExamDateInput] = useState(new Date().toISOString().slice(0, 10));
  const [examScoreInput, setExamScoreInput] = useState('82');
  const [examMaxInput, setExamMaxInput] = useState('100');
  const [examRemarksInput, setExamRemarksInput] = useState('');
  const [savingExam, setSavingExam] = useState(false);

  const activeBatchId =
    batchId && batches.some((b) => b.id === batchId) ? batchId : batches[0]?.id || '';

  const studentStats = computeStudentAttendanceStats(
    activeStudentId,
    activeStudent.displayName,
    records
  );
  const studentAssessments = assessments
    .filter((a) => a.studentId === activeStudentId)
    .sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));
  const studentAttempts = testAttempts.filter((a) => a.studentId === activeStudentId);
  const studentExams = exams.filter((e) => e.studentId === activeStudentId);
  const examStats = computeStudentExamAverage(exams, activeStudentId);

  const comparisonPoints = computePreviousExamComparison({
    exams,
    attempts: testAttempts,
    tests,
    studentId: activeStudentId,
  });
  const subjectBreakdown = computeSubjectPerformanceBreakdown(exams, activeStudentId);
  const monthlyProgress = computeMonthlyProgressSeries({
    exams,
    attendance: records,
    studentId: activeStudentId,
  });
  const latestPoint = comparisonPoints.length > 0 ? comparisonPoints[comparisonPoints.length - 1] : null;
  const deltaLabel =
    latestPoint && latestPoint.deltaPercent !== null
      ? `${latestPoint.deltaPercent >= 0 ? '+' : ''}${latestPoint.deltaPercent}%`
      : latestPoint
        ? `${latestPoint.percent}%`
        : '—';

  async function handleSaveEvaluation(e: FormEvent) {
    e.preventDefault();
    if (!onSaveAssessment || !activeStudentId) return;
    setSaving(true);
    try {
      const avg = Math.round(
        (conceptMastery + studyRegularity + testAccuracy + classParticipation) / 4
      );
      const overallGrade =
        avg >= 90 ? 'A+' : avg >= 80 ? 'A' : avg >= 70 ? 'B+' : avg >= 60 ? 'B' : 'C';
      await onSaveAssessment({
        id: `perf_${activeStudentId}_${Date.now()}`,
        instituteId: institute.id,
        studentId: activeStudentId,
        studentName: activeStudent.displayName,
        batchId: activeBatchId || 'general',
        subject: subject.trim() || 'General',
        term: term.trim() || 'Term 1',
        conceptMastery,
        studyRegularity,
        testAccuracy,
        classParticipation,
        overallGrade,
        remarks: remarks.trim() || 'Steady academic progress.',
        assessedBy: currentUser.uid,
        assessedByName: currentUser.displayName,
      });
      setRemarks('');
      setSavedNotice(`Progress report saved for ${activeStudent.displayName}.`);
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveSubjectMarks(e: FormEvent) {
    e.preventDefault();
    if (!onSaveExamResult || !activeStudentId) return;
    const score = Math.max(0, Number(examScoreInput) || 0);
    const maxScore = Math.max(1, Number(examMaxInput) || 100);
    const pct = Math.round((score / maxScore) * 100);
    const grade = pct >= 90 ? 'A+' : pct >= 80 ? 'A' : pct >= 70 ? 'B+' : pct >= 60 ? 'B' : pct >= 45 ? 'C' : 'D';
    setSavingExam(true);
    try {
      await onSaveExamResult({
        id: `exam_${activeStudentId}_${Date.now()}`,
        instituteId: institute.id,
        batchId: activeBatchId || 'general',
        studentId: activeStudentId,
        studentName: activeStudent.displayName,
        examTitle: examTitleInput.trim() || 'Monthly Assessment',
        subject: examSubjectInput.trim() || 'General',
        examDate: examDateInput || new Date().toISOString().slice(0, 10),
        score,
        maxScore,
        grade,
        remarks: examRemarksInput.trim() || 'Recorded by faculty.',
      });
      setExamRemarksInput('');
      setSavedNotice(`Subject marks saved for ${activeStudent.displayName} (${pct}%).`);
    } finally {
      setSavingExam(false);
    }
  }

  return (
    <div className="space-y-6">
      {savedNotice && (
        <ToastBanner
          variant="success"
          message={savedNotice}
          onDismiss={() => setSavedNotice(null)}
        />
      )}

      <div className="surface-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#1D4ED8]" />
            <span>Student Progress &amp; Exam Comparison</span>
          </h2>
          <p className="text-xs text-[#64748B]">
            Attendance consistency, exam averages, and previous test comparisons.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isStaff && studentList.length > 0 && (
            <select
              aria-label="Select student for analytics"
              value={activeStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="min-h-[40px] input-field px-3 py-1.5 text-xs"
            >
              {studentList.map((stu) => (
                <option key={stu.uid} value={stu.uid}>
                  {stu.displayName} ({stu.email})
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() =>
              downloadAcademicReportPdf({
                instituteName: institute.name,
                student: activeStudent,
                stats: studentStats,
                examStats,
                assessments: studentAssessments,
                exams: studentExams,
              })
            }
            className="min-h-[40px] px-4 py-2 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Report PDF</span>
          </button>

          {isStaff && onOpenDispatch && (
            <button
              type="button"
              onClick={() => {
                const linkedParent = users.find(
                  (u) =>
                    u.role === 'parent' &&
                    ((u.linkedStudentIds || []).includes(activeStudent.uid) ||
                      (activeStudent.linkedProfileUid &&
                        (u.linkedStudentIds || []).includes(activeStudent.linkedProfileUid)))
                );
                const recipientPhone =
                  linkedParent?.phone || activeStudent.parentPhone || activeStudent.phone || '';
                const recipientProfile: UserProfile = linkedParent || {
                  uid: `parent_${activeStudent.uid}`,
                  email: activeStudent.parentEmail || '',
                  displayName: `${activeStudent.displayName}'s Parent`,
                  phone: recipientPhone,
                  role: 'parent',
                  notifyOnAbsence: true,
                  notifyOnNotices: true,
                };
                const stuBatch = batches.find(
                  (b) =>
                    (activeStudent.enrolledBatchIds || []).includes(b.id) ||
                    b.subject === activeStudent.course
                );
                const reportMsg = buildProgressReportWhatsAppMessage({
                  instituteName: institute.name,
                  studentName: activeStudent.displayName,
                  studentCode: resolveStudentAdmissionId(activeStudent),
                  batchName: stuBatch?.name || activeStudent.course,
                  attendanceRate: studentStats.attendanceRate,
                  examAverage: examStats.averagePercent,
                  latestRemark: studentAssessments[0]?.remarks || studentExams[0]?.remarks,
                  recipientRole: 'parent',
                });
                onOpenDispatch({
                  categoryLabel: 'Progress Report · WhatsApp',
                  categoryTone: 'info',
                  studentName: activeStudent.displayName,
                  studentCode: resolveStudentAdmissionId(activeStudent),
                  batchName: stuBatch?.name || activeStudent.course,
                  parentName: linkedParent?.displayName || `${activeStudent.displayName}'s Parent`,
                  parentRelationship: linkedParent?.relationship || 'Parent',
                  recipientPhone,
                  defaultMessage: reportMsg,
                  defaultChannel: 'whatsapp',
                  isDemoData: Boolean(activeStudent.isTestData || activeStudent.isTestAccount),
                  onLogConfirmed: onLogIndividualWhatsApp
                    ? async (ch, finalMsg) => {
                        await onLogIndividualWhatsApp({
                          recipient: recipientProfile,
                          student: activeStudent,
                          subject: `Progress Report Shared: ${activeStudent.displayName}`,
                          body: finalMsg,
                          category: 'general',
                          channel: ch,
                        });
                      }
                    : undefined,
                });
              }}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[#16A34A] text-white text-xs font-semibold hover:bg-[#15803D] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Share Report via WhatsApp</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Attendance Rate"
          value={studentStats.totalSessions > 0 ? `${studentStats.attendanceRate}%` : '—'}
          sublabel={`${studentStats.totalSessions} total classes`}
          icon={CalendarCheck2}
          tone="brand"
        />
        <StatCard
          label="Exam Average"
          value={examStats.examCount > 0 ? `${examStats.averagePercent}%` : '—'}
          sublabel={`${studentAttempts.length} online · ${studentExams.length} subject exams`}
          icon={Award}
          tone="emerald"
        />
        <StatCard
          label="Vs Previous Exam"
          value={deltaLabel}
          sublabel={
            latestPoint && latestPoint.previousPercent !== null
              ? `Prev ${latestPoint.previousPercent}% → Now ${latestPoint.percent}%`
              : `${comparisonPoints.length} recorded exam(s)`
          }
          icon={TrendingUp}
          tone={
            latestPoint?.deltaPercent !== null && latestPoint?.deltaPercent !== undefined
              ? latestPoint.deltaPercent >= 0
                ? 'emerald'
                : 'rose'
              : 'neutral'
          }
        />
        <StatCard
          label="Teacher Reviews"
          value={studentAssessments.length}
          sublabel="Published evaluations"
          icon={BarChart3}
          tone="teal"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="surface-card p-6 space-y-4">
          <div className="border-b border-[#E2E8F0] pb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-bold text-[#0F172A]">
                Previous Examination Comparison ({activeStudent.displayName})
              </h3>
              <p className="text-xs text-[#64748B]">
                Compare recent exam marks against the previous exam.
              </p>
            </div>
            <span className="text-xs font-mono-tabular font-semibold text-[#1D4ED8]">
              {comparisonPoints.length} exam(s)
            </span>
          </div>
          <ExamComparisonChart points={comparisonPoints} />
        </section>

        <section className="surface-card p-6 space-y-4">
          <div className="border-b border-[#E2E8F0] pb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-bold text-[#0F172A]">
                Monthly Progress &amp; Subject Breakdown
              </h3>
              <p className="text-xs text-[#64748B]">
                Combined attendance and exam score trajectory across recent months.
              </p>
            </div>
            <span className="text-xs font-mono-tabular font-semibold text-[#0F766E]">
              {subjectBreakdown.length} subject(s)
            </span>
          </div>
          <MonthlyProgressTrendChart data={monthlyProgress} />
          {subjectBreakdown.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-[#E2E8F0]">
              {subjectBreakdown.map((subj) => (
                <HorizontalProgressMetric
                  key={subj.subject}
                  label={`${subj.subject} (${subj.examsCount} exam${subj.examsCount > 1 ? 's' : ''})`}
                  valueLabel={`${subj.averagePercent}%${
                    subj.deltaPercent !== null
                      ? ` (${subj.deltaPercent >= 0 ? '+' : ''}${subj.deltaPercent}%)`
                      : ''
                  }`}
                  percent={subj.averagePercent}
                  color={subj.averagePercent >= 75 ? 'emerald' : 'brand'}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Subject-wise Marks & Test Results */}
      <section className="surface-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base sm:text-lg font-bold text-[#0F172A]">
              Subject-Wise Marks &amp; Test Results ({activeStudent.displayName})
            </h3>
            <p className="text-xs text-[#64748B]">
              Examination scores, percentages, grades, and faculty remarks.
            </p>
          </div>
          <span className="text-xs font-mono-tabular font-semibold text-[#1D4ED8]">
            {studentExams.length} test record{studentExams.length === 1 ? '' : 's'}
          </span>
        </div>

        {studentExams.length === 0 ? (
          <EmptyState
            icon={Award}
            title="No test results recorded yet"
            description="Published test marks and subject scores for this student appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                  <th className="py-3 px-5 font-semibold">Subject</th>
                  <th className="py-3 px-4 font-semibold">Exam / Test Title</th>
                  <th className="py-3 px-3 font-semibold">Date</th>
                  <th className="py-3 px-3 font-semibold text-right">Marks</th>
                  <th className="py-3 px-3 font-semibold text-right">%</th>
                  <th className="py-3 px-3 font-semibold">Grade</th>
                  <th className="py-3 px-5 font-semibold">Teacher Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {studentExams
                  .slice()
                  .sort((a, b) => (b.examDate || '').localeCompare(a.examDate || ''))
                  .map((ex) => {
                    const pct = ex.maxScore > 0 ? Math.round((ex.score / ex.maxScore) * 100) : 0;
                    return (
                      <tr key={ex.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-3 px-5 font-bold text-[#0F172A]">{ex.subject}</td>
                        <td className="py-3 px-4 text-[#334155]">{ex.examTitle}</td>
                        <td className="py-3 px-3 font-mono-tabular text-[#64748B] whitespace-nowrap">
                          {ex.examDate}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-tabular font-semibold text-[#0F172A] whitespace-nowrap">
                          {ex.score} / {ex.maxScore}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-tabular font-bold text-[#1D4ED8]">
                          {pct}%
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 rounded bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] font-bold">
                            {ex.grade}
                          </span>
                        </td>
                        <td className="py-3 px-5 text-[#475569]">{ex.remarks}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}

        {isStaff && onSaveExamResult && (
          <form
            onSubmit={(e) => void handleSaveSubjectMarks(e)}
            className="p-5 border-t border-[#E2E8F0] bg-[#F8FAFC] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
          >
            <div className="space-y-1">
              <label htmlFor="prog-exam-title" className="block text-xs font-semibold text-[#334155]">
                Test / Exam Title
              </label>
              <input
                id="prog-exam-title"
                type="text"
                required
                value={examTitleInput}
                onChange={(e) => setExamTitleInput(e.target.value)}
                className="w-full min-h-[38px] input-field px-3 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="prog-exam-subj" className="block text-xs font-semibold text-[#334155]">
                Subject
              </label>
              <input
                id="prog-exam-subj"
                type="text"
                required
                value={examSubjectInput}
                onChange={(e) => setExamSubjectInput(e.target.value)}
                className="w-full min-h-[38px] input-field px-3 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="prog-exam-date" className="block text-xs font-semibold text-[#334155]">
                Date
              </label>
              <input
                id="prog-exam-date"
                type="date"
                required
                value={examDateInput}
                onChange={(e) => setExamDateInput(e.target.value)}
                className="w-full min-h-[38px] input-field px-3 text-xs font-mono-tabular"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label htmlFor="prog-exam-score" className="block text-xs font-semibold text-[#334155]">
                  Score
                </label>
                <input
                  id="prog-exam-score"
                  type="number"
                  min={0}
                  required
                  value={examScoreInput}
                  onChange={(e) => setExamScoreInput(e.target.value)}
                  className="w-full min-h-[38px] input-field px-2.5 text-xs font-mono-tabular"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="prog-exam-max" className="block text-xs font-semibold text-[#334155]">
                  Max
                </label>
                <input
                  id="prog-exam-max"
                  type="number"
                  min={1}
                  required
                  value={examMaxInput}
                  onChange={(e) => setExamMaxInput(e.target.value)}
                  className="w-full min-h-[38px] input-field px-2.5 text-xs font-mono-tabular"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label htmlFor="prog-exam-rem" className="block text-xs font-semibold text-[#334155]">
                Remarks
              </label>
              <input
                id="prog-exam-rem"
                type="text"
                placeholder="Teacher note..."
                value={examRemarksInput}
                onChange={(e) => setExamRemarksInput(e.target.value)}
                className="w-full min-h-[38px] input-field px-3 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={savingExam}
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] cursor-pointer disabled:opacity-50"
            >
              {savingExam ? 'Saving...' : 'Add / Update Marks'}
            </button>
          </form>
        )}
      </section>

      {isStaff && onSaveAssessment && (
        <section className="surface-card p-6 space-y-4">
          <h3 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
            <PlusCircle className="w-4 h-4 text-[#1D4ED8]" />
            <span>Add Progress Review ({activeStudent.displayName})</span>
          </h3>

          <form
            onSubmit={(e) => void handleSaveEvaluation(e)}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          >
            <div className="space-y-1.5">
              <label htmlFor="perf-batch" className="block text-xs font-semibold text-[#334155]">
                Batch
              </label>
              <select
                id="perf-batch"
                value={activeBatchId}
                onChange={(e) => setBatchId(e.target.value)}
                className="w-full min-h-[40px] input-field px-3 py-1.5 text-xs"
              >
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="perf-subj" className="block text-xs font-semibold text-[#334155]">
                Subject
              </label>
              <input
                id="perf-subj"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full min-h-[40px] input-field px-3 py-1.5 text-xs"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="perf-term" className="block text-xs font-semibold text-[#334155]">
                Term / Review Period
              </label>
              <input
                id="perf-term"
                type="text"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                className="w-full min-h-[40px] input-field px-3 py-1.5 text-xs"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="perf-cm" className="block text-xs text-[#334155]">
                Concept Clarity:{' '}
                <span className="text-[#1D4ED8] font-mono-tabular font-semibold">
                  {conceptMastery}%
                </span>
              </label>
              <input
                id="perf-cm"
                type="range"
                min={0}
                max={100}
                value={conceptMastery}
                onChange={(e) => setConceptMastery(Number(e.target.value))}
                className="w-full accent-[#1D4ED8]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="perf-reg" className="block text-xs text-[#334155]">
                Study Regularity:{' '}
                <span className="text-[#15803D] font-mono-tabular font-semibold">
                  {studyRegularity}%
                </span>
              </label>
              <input
                id="perf-reg"
                type="range"
                min={0}
                max={100}
                value={studyRegularity}
                onChange={(e) => setStudyRegularity(Number(e.target.value))}
                className="w-full accent-[#16A34A]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="perf-acc" className="block text-xs text-[#334155]">
                Test Accuracy:{' '}
                <span className="text-[#0F766E] font-mono-tabular font-semibold">
                  {testAccuracy}%
                </span>
              </label>
              <input
                id="perf-acc"
                type="range"
                min={0}
                max={100}
                value={testAccuracy}
                onChange={(e) => setTestAccuracy(Number(e.target.value))}
                className="w-full accent-[#0D9488]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="perf-part" className="block text-xs text-[#334155]">
                Class Participation:{' '}
                <span className="text-[#1D4ED8] font-mono-tabular font-semibold">
                  {classParticipation}%
                </span>
              </label>
              <input
                id="perf-part"
                type="range"
                min={0}
                max={100}
                value={classParticipation}
                onChange={(e) => setClassParticipation(Number(e.target.value))}
                className="w-full accent-[#1D4ED8]"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4 space-y-1.5">
              <label htmlFor="perf-rem" className="block text-xs font-semibold text-[#334155]">
                Teacher Remarks
              </label>
              <input
                id="perf-rem"
                type="text"
                placeholder="Strengths, chapters to revise, and next steps..."
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                className="w-full min-h-[40px] input-field px-3 py-1.5 text-xs"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <button
                type="submit"
                disabled={saving}
                className="min-h-[42px] px-5 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold hover:bg-[#1E40AF] cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Progress Review'}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="surface-card p-6 space-y-4">
        <h3 className="font-display text-lg font-bold text-[#0F172A] border-b border-[#E2E8F0] pb-3">
          Teacher Progress Reviews
        </h3>
        {studentAssessments.length === 0 ? (
          <EmptyState
            icon={BarChart3}
            title="No teacher reviews yet"
            description="Term reviews and subject progress evaluations recorded by teachers appear here."
          />
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {studentAssessments.map((ass) => (
              <div key={ass.id} className="py-4 first:pt-0 last:pb-0 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[#0F172A]">
                    {ass.subject} · {ass.term}
                  </p>
                  <span className="text-xs font-mono-tabular font-bold text-[#1D4ED8]">
                    Grade {ass.overallGrade || 'A'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <HorizontalProgressMetric
                    label="Concept Clarity"
                    valueLabel={`${ass.conceptMastery}%`}
                    percent={ass.conceptMastery}
                    color="brand"
                  />
                  <HorizontalProgressMetric
                    label="Study Regularity"
                    valueLabel={`${ass.studyRegularity}%`}
                    percent={ass.studyRegularity}
                    color="emerald"
                  />
                  <HorizontalProgressMetric
                    label="Test Accuracy"
                    valueLabel={`${ass.testAccuracy}%`}
                    percent={ass.testAccuracy}
                    color="teal"
                  />
                  <HorizontalProgressMetric
                    label="Participation"
                    valueLabel={`${ass.classParticipation}%`}
                    percent={ass.classParticipation}
                    color="brand"
                  />
                </div>
                <p className="text-xs text-[#475569]">{ass.remarks}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
