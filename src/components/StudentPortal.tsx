import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Bell,
  CalendarCheck2,
  CalendarClock,
  CreditCard,
  Download,
  FileText,
  GraduationCap,
  Layers,
  Megaphone,
  Receipt,
  Search,
  Video,
} from 'lucide-react';
import type {
  AppNotification,
  AttendanceRecord,
  AttendanceStatus,
  Batch,
  CommunicationMessage,
  Enrollment,
  ExamResult,
  ExamTest,
  FeeRecord,
  HomeworkItem,
  Institute,
  MessageLogEntry,
  MessagingConsent,
  Notice,
  OnlineClass,
  PerformanceAssessment,
  StudyMaterial,
  TestAnswerKey,
  TestAttempt,
  TimetableSlot,
  UserProfile,
} from '../types/meridian';
import { computeAttendanceAnalytics, computeSubjectSummaries } from '../utils/analyticsCharts';
import {
  computeAttendancePeriodReport,
  computeStudentAttendanceStats,
  type AttendanceReportPeriod,
} from '../utils/attendance';
import { resolveStudentAdmissionId } from '../utils/admissionId';
import { formatCurrency, resolveInstituteCurrency } from '../utils/currency';
import { getTodayIso, normalizeFeeRecord } from '../utils/feeManagement';
import { downloadFeeReceiptPdf } from '../utils/pdfReport';
import {
  computeFeeSummary,
  computeStudentExamAverage,
  getStudentScopedData,
} from '../utils/portalSelectors';
import { buildSmartAlerts } from '../utils/smartAlerts';
import { AccountSettingsPanel } from './AccountSettingsPanel';
import { InstituteBrandBanner } from './InstituteBrandBanner';
import { LiveClassesPanel } from './LiveClassesPanel';
import { FeeStatusBadge } from './OwnerFeeManagement';
import { PerformanceAnalyticsPanel } from './PerformanceAnalyticsPanel';
import { RecentMessagesCard } from './RecentMessagesCard';
import { SmartAlertsFeed } from './SmartAlertsFeed';
import { TestsExamPanel } from './TestsExamPanel';
import {
  AttendanceDonutChart,
  EmptyState,
  HorizontalProgressMetric,
  SectionHeader,
  StatCard,
} from './ui/DesignSystem';
import { HomeworkPanel } from './HomeworkPanel';
import { UserAvatar } from './UserAvatar';

interface StudentPortalProps {
  activeTab: string;
  institute: Institute;
  currentUser: UserProfile;
  batches: Batch[];
  enrollments: Enrollment[];
  records: AttendanceRecord[];
  notices: Notice[];
  fees: FeeRecord[];
  materials: StudyMaterial[];
  homework?: HomeworkItem[];
  exams: ExamResult[];
  timetable: TimetableSlot[];
  onlineClasses: OnlineClass[];
  tests: ExamTest[];
  publishedReviews: TestAnswerKey[];
  testAttempts: TestAttempt[];
  performanceAssessments: PerformanceAssessment[];
  notifications?: AppNotification[];
  communications?: CommunicationMessage[];
  messageLogs?: MessageLogEntry[];
  messagingConsents?: MessagingConsent[];
  onNavigateTab?: (tabId: string) => void;
  onSaveAttemptDraft?: (
    attempt: Omit<TestAttempt, 'createdAt' | 'updatedAt'>,
    isExisting: boolean
  ) => Promise<void>;
  onSubmitAttempt?: (
    attempt: Omit<TestAttempt, 'createdAt' | 'updatedAt'>,
    isExisting: boolean
  ) => Promise<void>;
  onUpdateProfile?: (patch: {
    displayName: string;
    phone: string;
    gender?: UserProfile['gender'];
    avatarType?: UserProfile['avatarType'];
    photoURL?: string;
    notifyOnAbsence: boolean;
    notifyOnNotices: boolean;
    notifyOnFees?: boolean;
    whatsappNotifications?: boolean;
    smsNotifications?: boolean;
    twoFactorEnabled?: boolean;
  }) => Promise<void>;
  onUpsertConsent?: (consent: Omit<MessagingConsent, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onLogout?: () => Promise<void>;
}

const STATUS_FILTERS: Array<{ value: 'all' | AttendanceStatus; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'present', label: 'Present' },
  { value: 'late', label: 'Late' },
  { value: 'absent', label: 'Absent' },
  { value: 'excused', label: 'Excused' },
];

function getStatusColorClass(status: AttendanceStatus): string {
  switch (status) {
    case 'present':
      return 'text-[#15803D]';
    case 'late':
      return 'text-[#B45309]';
    case 'excused':
      return 'text-[#1D4ED8]';
    case 'absent':
      return 'text-[#DC2626]';
  }
}

export function StudentPortal({
  activeTab,
  institute,
  currentUser,
  batches,
  enrollments,
  records,
  notices,
  fees,
  materials,
  homework = [],
  exams,
  timetable,
  onlineClasses,
  tests,
  publishedReviews,
  testAttempts,
  performanceAssessments,
  notifications = [],
  communications = [],
  messageLogs = [],
  onNavigateTab,
  onSaveAttemptDraft,
  onSubmitAttempt,
  onUpdateProfile,
  onLogout,
}: StudentPortalProps) {
  const [batchFilter, setBatchFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AttendanceStatus>('all');
  const [attPeriod, setAttPeriod] = useState<AttendanceReportPeriod>('daily');
  const [materialQuery, setMaterialQuery] = useState('');

  const todayIso = getTodayIso();
  const dailyLateFee = institute.overdueDailyLateFee ?? 25;
  const currencyCode = resolveInstituteCurrency(institute).currencyCode;

  const extraStudentIds = currentUser.linkedProfileUid ? [currentUser.linkedProfileUid] : [];
  const studentIdSet = new Set([currentUser.uid, ...extraStudentIds]);
  const admissionId = resolveStudentAdmissionId(currentUser);

  const scoped = getStudentScopedData({
    enrollments,
    batches,
    records,
    fees,
    materials,
    exams,
    timetable,
    studentId: currentUser.uid,
    extraStudentIds,
  });

  const normalizedScopedRecords = scoped.records.map((rec) =>
    studentIdSet.has(rec.studentId) ? { ...rec, studentId: currentUser.uid } : rec
  );
  const stats = computeStudentAttendanceStats(
    currentUser.uid,
    currentUser.displayName,
    normalizedScopedRecords
  );
  const attendanceRingSummary = useMemo(
    () => computeAttendanceAnalytics(scoped.records, scoped.batches, todayIso),
    [scoped.records, scoped.batches, todayIso]
  );
  const periodReportRows = useMemo(
    () => computeAttendancePeriodReport(scoped.records, attPeriod),
    [scoped.records, attPeriod]
  );

  const examStats = computeStudentExamAverage(scoped.exams, currentUser.uid, extraStudentIds);
  const feeSummary = computeFeeSummary(scoped.fees);
  const totalLateFees = useMemo(
    () =>
      scoped.fees.reduce(
        (acc, f) => acc + normalizeFeeRecord(f, todayIso, undefined, dailyLateFee).lateFee,
        0
      ),
    [scoped.fees, todayIso, dailyLateFee]
  );
  const totalPayable = feeSummary.totalPending + totalLateFees;

  const subjectSummaries = useMemo(
    () =>
      computeSubjectSummaries({
        batches,
        enrollments,
        materials: scoped.materials,
        timetable: scoped.timetable,
        exams: scoped.exams,
        studentId: currentUser.uid,
      }),
    [batches, enrollments, scoped.materials, scoped.timetable, scoped.exams, currentUser.uid]
  );

  const smartAlerts = useMemo(
    () =>
      buildSmartAlerts({
        role: 'student',
        user: currentUser,
        users: [currentUser],
        batches: scoped.batches,
        attendance: scoped.records,
        fees: scoped.fees,
        exams: scoped.exams,
        testAttempts,
        notices,
        currencyCode,
        dailyLateFee,
        todayIso,
      }),
    [
      currentUser,
      scoped.batches,
      scoped.records,
      scoped.fees,
      scoped.exams,
      testAttempts,
      notices,
      currencyCode,
      dailyLateFee,
      todayIso,
    ]
  );

  const filteredRecords = scoped.records.filter((rec) => {
    if (batchFilter !== 'all' && rec.batchId !== batchFilter) return false;
    if (statusFilter !== 'all' && rec.status !== statusFilter) return false;
    return true;
  });

  const visibleNotices = notices.filter(
    (n) => n.audience === 'all' || n.audience === 'students'
  );

  const enrolledBatchIds = new Set(scoped.batches.map((b) => b.id));
  const studentNotifications = notifications.filter((n) => {
    if (n.recipientUid) {
      return n.recipientUid === currentUser.uid;
    }
    const roleMatch = n.recipientRole === 'all' || n.recipientRole === 'student';
    if (!roleMatch) return false;
    if (!n.batchId || n.batchId === 'all' || n.batchId === 'all_batches') return true;
    return enrolledBatchIds.has(n.batchId);
  });

  const upcomingLiveClasses = onlineClasses.filter(
    (c) =>
      (c.status === 'live' || c.status === 'scheduled') &&
      enrolledBatchIds.has(c.batchId)
  );
  const activeTests = tests.filter(
    (t) =>
      (t.status === 'published' || t.status === 'scheduled') &&
      enrolledBatchIds.has(t.batchId)
  );

  const filteredMaterials = scoped.materials.filter((m) => {
    const q = materialQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      m.title.toLowerCase().includes(q) ||
      m.subject.toLowerCase().includes(q) ||
      m.summary.toLowerCase().includes(q)
    );
  });

  const studentMessageLogs = messageLogs.filter(
    (l) => studentIdSet.has(l.recipientId) || studentIdSet.has(l.studentId || '')
  );
  const studentCommunications = communications.filter(
    (c) =>
      (c.channel === 'whatsapp' || c.channel === 'sms') &&
      (studentIdSet.has(c.recipientId) || studentIdSet.has(c.studentId || ''))
  );

  return (
    <div className="space-y-6 animate-panel-in">
      <div className="flex items-center gap-3.5">
        <UserAvatar user={currentUser} size="lg" />
        <div className="flex-1 min-w-0">
          <SectionHeader
            eyebrow={`Student Portal · ${institute.name}${admissionId ? ` · Admission ID: ${admissionId}` : ''}`}
            title={`Welcome, ${currentUser.displayName}`}
            description={`${admissionId ? `Admission ID: ${admissionId} · ` : ''}Track your attendance, homework, online classes, exam scores, notes, and fee receipts.`}
            actions={
          onNavigateTab && activeTab === 'dashboard' ? (
            <>
              <button
                type="button"
                onClick={() => onNavigateTab('live_classes')}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold hover:bg-[#1E40AF] inline-flex items-center gap-2 whitespace-nowrap cursor-pointer shadow-xs"
              >
                <Video className="w-3.5 h-3.5" />
                <span>Online Classes</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('performance')}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <span>My Progress</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#1D4ED8]" />
              </button>
            </>
          ) : undefined
        }
      />
        </div>
      </div>

      {activeTab === 'account' ? (
        <AccountSettingsPanel
          currentUser={currentUser}
          institute={institute}
          onUpdateProfile={onUpdateProfile}
          onLogout={onLogout}
        />
      ) : (
        <>
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              <InstituteBrandBanner
                logoUrl={institute.logoUrl}
                instituteName={institute.name}
                tagline={institute.tagline}
                portalLabel="Student Portal"
                greeting={`Welcome, ${currentUser.displayName}`}
                subtitle={
                  resolveStudentAdmissionId(currentUser)
                    ? `Admission ID: ${resolveStudentAdmissionId(currentUser)} · AY ${institute.academicYear || '2026-2027'}`
                    : `AY ${institute.academicYear || '2026-2027'}`
                }
              />

              <SmartAlertsFeed
                alerts={smartAlerts}
                title="My Priority Alerts"
                compact
                onSelectTab={onNavigateTab}
              />

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
                <StatCard
                  label="My Attendance"
                  value={stats.totalSessions > 0 ? `${stats.attendanceRate}%` : '—'}
                  sublabel={`${stats.presentCount}P · ${stats.lateCount}L · ${stats.absentCount}A`}
                  icon={CalendarCheck2}
                  tone="blue"
                  onClick={onNavigateTab ? () => onNavigateTab('history') : undefined}
                />
                <StatCard
                  label="Exam Average"
                  value={examStats.examCount > 0 ? `${examStats.averagePercent}%` : '—'}
                  sublabel={`${examStats.examCount} checked exams`}
                  icon={Award}
                  tone="emerald"
                  onClick={onNavigateTab ? () => onNavigateTab('exams') : undefined}
                />
                <StatCard
                  label="Online Classes"
                  value={upcomingLiveClasses.length}
                  sublabel={`${scoped.materials.length} study notes shared`}
                  icon={Video}
                  tone="blue"
                  onClick={onNavigateTab ? () => onNavigateTab('live_classes') : undefined}
                />
                <StatCard
                  label="Fee Balance + Late"
                  value={formatCurrency(totalPayable, currencyCode)}
                  sublabel={
                    totalLateFees > 0
                      ? `Includes ${formatCurrency(totalLateFees, currencyCode)} late fee`
                      : `${formatCurrency(feeSummary.totalCollected, currencyCode)} paid`
                  }
                  icon={CreditCard}
                  tone="amber"
                  onClick={onNavigateTab ? () => onNavigateTab('fees') : undefined}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <section className="lg:col-span-7 surface-card p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                    <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
                      <CalendarClock className="w-4 h-4 text-[#1D4ED8]" />
                      <span>Class Timetable</span>
                    </h2>
                    {onNavigateTab && (
                      <button
                        type="button"
                        onClick={() => onNavigateTab('subjects')}
                        className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                      >
                        My Subjects →
                      </button>
                    )}
                  </div>
                  {scoped.timetable.length === 0 ? (
                    <EmptyState
                      icon={CalendarClock}
                      title="No timetable slots published"
                      description="Your teacher or institute director will add weekly class timings here."
                    />
                  ) : (
                    <div className="divide-y divide-[#E2E8F0]">
                      {scoped.timetable.map((slot) => (
                        <div
                          key={slot.id}
                          className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#0F172A] truncate">{slot.subject}</p>
                            <p className="text-xs text-[#64748B]">
                              {slot.dayOfWeek} · {slot.room} · {slot.teacherName}
                            </p>
                          </div>
                          <span className="font-mono-tabular text-xs font-semibold text-[#1D4ED8] shrink-0">
                            {slot.timeRange}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="lg:col-span-5 surface-card p-5 sm:p-6 space-y-4">
                  <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
                    <Video className="w-4 h-4 text-[#1D4ED8]" />
                    <span>Live Classes &amp; Tests</span>
                  </h2>

                  {upcomingLiveClasses.length === 0 && activeTests.length === 0 ? (
                    <p className="text-xs text-[#64748B]">
                      No live classes or tests scheduled right now.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {upcomingLiveClasses.slice(0, 3).map((cls) => (
                        <div
                          key={cls.id}
                          className="surface-inset px-3.5 py-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#0F172A] truncate">{cls.title}</p>
                            <p className="text-[11px] text-[#64748B] font-mono-tabular">
                              {cls.scheduledDate} · {cls.startTime}
                            </p>
                          </div>
                          {onNavigateTab && (
                            <button
                              type="button"
                              onClick={() => onNavigateTab('live_classes')}
                              className="text-xs font-semibold text-[#1D4ED8] hover:underline shrink-0 cursor-pointer"
                            >
                              Join →
                            </button>
                          )}
                        </div>
                      ))}
                      {activeTests.slice(0, 2).map((tst) => (
                        <div
                          key={tst.id}
                          className="surface-inset px-3.5 py-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#0F172A] truncate">
                              Test: {tst.title}
                            </p>
                            <p className="text-[11px] text-[#64748B] font-mono-tabular">
                              {tst.scheduledDate} · {tst.durationMinutes}m · {tst.totalMarks} marks
                            </p>
                          </div>
                          {onNavigateTab && (
                            <button
                              type="button"
                              onClick={() => onNavigateTab('exams')}
                              className="text-xs font-semibold text-[#1D4ED8] hover:underline shrink-0 cursor-pointer"
                            >
                              Open →
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <section className="lg:col-span-6 surface-card overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <GraduationCap className="w-4 h-4 text-[#1D4ED8]" />
                      <h2 className="font-display text-lg font-bold text-[#0F172A]">
                        My Enrolled Batches
                      </h2>
                    </div>
                    <span className="font-mono-tabular text-xs font-semibold text-[#64748B]">
                      {scoped.batches.length} active
                    </span>
                  </div>

                  {scoped.batches.length === 0 ? (
                    <EmptyState
                      icon={GraduationCap}
                      title="No batch enrollments yet"
                      description="Ask your institute director or teacher to add you to your batch."
                    />
                  ) : (
                    <div className="divide-y divide-[#E2E8F0]">
                      {scoped.batches.map((batch) => (
                        <div
                          key={batch.id}
                          className="p-5 sm:px-6 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <p className="font-semibold text-[#0F172A]">{batch.name}</p>
                            <p className="text-xs text-[#64748B]">
                              {batch.subject} · {batch.schedule} · {batch.room}
                            </p>
                          </div>
                          <p className="text-xs font-semibold text-[#1D4ED8]">Teacher: {batch.teacherName}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="lg:col-span-6 surface-card p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                    <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
                      <Megaphone className="w-4 h-4 text-[#1D4ED8]" />
                      <span>Latest Notices</span>
                    </h2>
                    {onNavigateTab && (
                      <button
                        type="button"
                        onClick={() => onNavigateTab('notices')}
                        className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                      >
                        All Notices →
                      </button>
                    )}
                  </div>

                  {studentNotifications.length === 0 && visibleNotices.length === 0 ? (
                    <p className="text-xs text-[#64748B]">No recent notices or alerts right now.</p>
                  ) : (
                    <div className="divide-y divide-[#E2E8F0]">
                      {studentNotifications.slice(0, 3).map((notif) => (
                        <article key={notif.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-sm font-semibold text-[#0F172A]">{notif.title}</h3>
                            <span className="text-[10px] font-bold uppercase text-[#1D4ED8] shrink-0">
                              {notif.category}
                            </span>
                          </div>
                          <p className="text-xs text-[#475569] line-clamp-2">{notif.message}</p>
                        </article>
                      ))}
                      {visibleNotices.slice(0, 3).map((n) => (
                        <article key={n.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                          <h3 className="text-sm font-semibold text-[#0F172A]">{n.title}</h3>
                          <p className="text-xs text-[#475569] line-clamp-2">{n.body}</p>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {activeTab === 'subjects' && (
            <section className="space-y-4">
              {subjectSummaries.length === 0 ? (
                <div className="surface-card">
                  <EmptyState
                    icon={Layers}
                    title="No subjects added yet"
                    description="Once you join a batch, your subject notes, online classes, and teacher info appear here."
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {subjectSummaries.map((sub) => {
                    const subjBatchIds = new Set(sub.batches.map((b) => b.id));
                    const subjectLiveCount = onlineClasses.filter((c) =>
                      subjBatchIds.has(c.batchId)
                    ).length;
                    return (
                      <article key={sub.subject} className="surface-card p-5 sm:p-6 space-y-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <h2 className="font-display text-lg font-bold text-[#0F172A] truncate">
                              {sub.subject}
                            </h2>
                            <p className="text-xs font-semibold text-[#1D4ED8] truncate">
                              Teacher: {sub.teacherNames.join(', ') || 'Assigned Teacher'}
                            </p>
                          </div>
                          <span className="font-mono-tabular text-xs text-[#64748B] shrink-0">
                            {sub.batches.length} batch{sub.batches.length === 1 ? '' : 'es'}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2.5 text-center surface-inset p-3">
                          <div>
                            <p className="font-mono-tabular text-base font-bold text-[#0F172A]">
                              {subjectLiveCount}
                            </p>
                            <p className="text-[11px] text-[#64748B]">Online Classes</p>
                          </div>
                          <div>
                            <p className="font-mono-tabular text-base font-bold text-[#0F172A]">
                              {sub.materialsCount}
                            </p>
                            <p className="text-[11px] text-[#64748B]">Study Notes</p>
                          </div>
                          <div>
                            <p className="font-mono-tabular text-base font-bold text-[#0F172A]">
                              {sub.timetableCount}
                            </p>
                            <p className="text-[11px] text-[#64748B]">Weekly Classes</p>
                          </div>
                        </div>

                        {sub.averageExamPercent !== null && (
                          <HorizontalProgressMetric
                            label="Subject Exam Average"
                            valueLabel={`${sub.averageExamPercent}%`}
                            percent={sub.averageExamPercent}
                            color="emerald"
                          />
                        )}

                        {onNavigateTab && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => onNavigateTab('live_classes')}
                              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] cursor-pointer whitespace-nowrap"
                            >
                              Online Classes
                            </button>
                            <button
                              type="button"
                              onClick={() => onNavigateTab('academics')}
                              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap"
                            >
                              Study Notes
                            </button>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {activeTab === 'live_classes' && (
            <LiveClassesPanel
              role="student"
              institute={institute}
              currentUser={currentUser}
              batches={batches}
              enrollments={enrollments}
              onlineClasses={onlineClasses}
            />
          )}

          {activeTab === 'performance' && (
            <PerformanceAnalyticsPanel
              role="student"
              institute={institute}
              currentUser={currentUser}
              batches={batches}
              users={[currentUser]}
              enrollments={enrollments}
              records={records}
              assessments={performanceAssessments}
              testAttempts={testAttempts}
              tests={tests}
              exams={scoped.exams}
            />
          )}

          {activeTab === 'exams' && (
            <TestsExamPanel
              role="student"
              institute={institute}
              currentUser={currentUser}
              batches={batches}
              enrollments={enrollments}
              tests={tests}
              answerKeys={[]}
              publishedReviews={publishedReviews}
              attempts={testAttempts}
              examResults={scoped.exams}
              onSaveAttemptDraft={onSaveAttemptDraft}
              onSubmitAttempt={onSubmitAttempt}
            />
          )}

          {activeTab === 'history' && (
            <div className="space-y-6">
              <section className="surface-card p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display text-lg font-bold text-[#0F172A]">
                    Attendance Percentage &amp; Period Summary
                  </h2>
                  <div className="flex items-center gap-1.5">
                    {(['daily', 'weekly', 'monthly'] as AttendanceReportPeriod[]).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setAttPeriod(p)}
                        className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                          attPeriod === p
                            ? 'bg-[#1D4ED8] text-white'
                            : 'bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
                <AttendanceDonutChart summary={attendanceRingSummary} />
                {periodReportRows.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#E2E8F0]">
                    {periodReportRows.slice(0, 3).map((row) => (
                      <div key={row.periodKey} className="surface-inset p-3 text-xs space-y-1">
                        <p className="font-mono-tabular font-semibold text-[#1D4ED8]">{row.label}</p>
                        <p className="text-[#0F172A] font-mono-tabular font-bold">
                          {row.attendanceRate}% ({row.present + row.late}/{row.total})
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="surface-card overflow-hidden">
                <div className="px-6 py-5 border-b border-[#E2E8F0] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <CalendarCheck2 className="w-5 h-5 text-[#1D4ED8] shrink-0" />
                    <div>
                      <h2 className="font-display text-xl font-bold text-[#0F172A]">
                        My Attendance History
                      </h2>
                      <p className="text-xs text-[#64748B]">
                        Daily attendance marked by your teachers across enrolled batches.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <div>
                      <label htmlFor="student-history-batch-filter" className="sr-only">
                        Filter by batch
                      </label>
                      <select
                        id="student-history-batch-filter"
                        value={batchFilter}
                        onChange={(e) => setBatchFilter(e.target.value)}
                        className="input-field w-full sm:w-52 px-3 py-1.5 text-xs"
                      >
                        <option value="all">All Enrolled Batches</option>
                        {scoped.batches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by status">
                      {STATUS_FILTERS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setStatusFilter(opt.value)}
                          className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                            statusFilter === opt.value
                              ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                              : 'bg-white border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {filteredRecords.length === 0 ? (
                  <EmptyState
                    icon={CalendarCheck2}
                    title={
                      scoped.records.length === 0
                        ? 'No attendance marked yet'
                        : 'No matching entries'
                    }
                    description="Attendance entries appear here once your teacher marks daily class attendance."
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs text-[#475569]">
                          <th className="py-3 px-6 font-semibold">Date</th>
                          <th className="py-3 px-4 font-semibold">Batch</th>
                          <th className="py-3 px-4 font-semibold">Marked By</th>
                          <th className="py-3 px-6 font-semibold text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] text-sm">
                        {filteredRecords.map((rec) => {
                          const batch = batches.find((b) => b.id === rec.batchId);
                          return (
                            <tr key={rec.id} className="hover:bg-[#F8FAFC] transition-colors">
                              <td className="py-3.5 px-6 font-mono-tabular text-xs text-[#64748B] whitespace-nowrap">
                                {rec.sessionDate}
                              </td>
                              <td className="py-3.5 px-4">
                                <p className="font-semibold text-[#0F172A]">{batch?.name || rec.batchId}</p>
                                {batch?.subject && (
                                  <p className="text-xs text-[#64748B]">{batch.subject}</p>
                                )}
                              </td>
                              <td className="py-3.5 px-4 text-xs text-[#475569]">
                                {rec.markedByName || 'Faculty Roll Call'}
                              </td>
                              <td className="py-3.5 px-6 text-right">
                                <span
                                  className={`text-xs font-bold capitalize ${getStatusColorClass(
                                    rec.status
                                  )}`}
                                >
                                  {rec.status}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {activeTab === 'homework' && (
            <HomeworkPanel
              currentUser={currentUser}
              batches={scoped.batches}
              homework={homework.filter((h) => scoped.batches.some((b) => b.id === h.batchId))}
              canManage={false}
            />
          )}

          {activeTab === 'academics' && (
            <div className="space-y-6">
              <section className="surface-card p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#1D4ED8]" />
                    <span>Study Notes &amp; Material ({filteredMaterials.length})</span>
                  </h2>
                  <div className="relative w-full sm:w-52">
                    <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={materialQuery}
                      onChange={(e) => setMaterialQuery(e.target.value)}
                      placeholder="Search notes..."
                      className="input-field w-full pl-8 pr-3 py-1.5 text-xs"
                    />
                  </div>
                </div>
                {filteredMaterials.length === 0 ? (
                  <EmptyState
                    icon={FileText}
                    title="No study materials found"
                    description="Teacher notes, formula sheets, and revision files appear here."
                  />
                ) : (
                  <div className="divide-y divide-[#E2E8F0]">
                    {filteredMaterials.map((mat) => (
                      <article key={mat.id} className="py-4 first:pt-0 last:pb-0 space-y-1">
                        <div className="flex items-center justify-between gap-3">
                          <h3 className="text-sm font-semibold text-[#0F172A]">{mat.title}</h3>
                          <span className="text-xs font-semibold text-[#1D4ED8] shrink-0">{mat.subject}</span>
                        </div>
                        <p className="text-xs font-mono-tabular text-[#64748B]">{mat.format}</p>
                        <p className="text-xs text-[#475569] leading-relaxed">{mat.summary}</p>
                        {mat.resourceUrl && (
                          <a
                            href={mat.resourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline pt-1"
                          >
                            Open Resource →
                          </a>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </section>

              {onNavigateTab && (
                <div className="surface-card p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">Exam Marks &amp; Scorecards</p>
                    <p className="text-xs text-[#64748B]">View subject-wise scores, test papers, and PDF report cards.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('exams')}
                    className="min-h-[40px] px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold hover:bg-[#1E40AF] cursor-pointer whitespace-nowrap"
                  >
                    Open Exams &amp; Results →
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === 'fees' && (
            <section className="surface-card overflow-hidden">
              <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <CreditCard className="w-4 h-4 text-[#1D4ED8]" />
                  <h2 className="font-display text-lg font-bold text-[#0F172A]">
                    Fee Status, Late Fees &amp; Receipts
                  </h2>
                </div>
                <span className="font-mono-tabular text-xs font-semibold text-[#1D4ED8]">
                  Paid {formatCurrency(feeSummary.totalCollected, currencyCode)} · Total Due{' '}
                  {formatCurrency(totalPayable, currencyCode)}
                </span>
              </div>
              {scoped.fees.length === 0 ? (
                <EmptyState
                  icon={CreditCard}
                  title="No fee invoices yet"
                  description="Your tuition fee records and downloadable PDF receipts appear here."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs text-[#475569]">
                        <th className="py-3 px-6 font-semibold">Student / Fee Item</th>
                        <th className="py-3 px-4 font-semibold">Due Date</th>
                        <th className="py-3 px-4 font-semibold text-right">Total / Paid</th>
                        <th className="py-3 px-4 font-semibold text-right">Pending</th>
                        <th className="py-3 px-4 font-semibold text-right">Late Fee</th>
                        <th className="py-3 px-4 font-semibold">Status</th>
                        <th className="py-3 px-6 font-semibold text-right">Receipt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] text-sm">
                      {scoped.fees.map((fee) => {
                        const norm = normalizeFeeRecord(fee, todayIso, undefined, dailyLateFee);
                        const curr = fee.currencyCode || currencyCode;
                        const installments = fee.paymentHistory?.length || (norm.paidAmount > 0 ? 1 : 0);
                        return (
                          <tr key={fee.id} className="hover:bg-[#F8FAFC]">
                            <td className="py-3.5 px-6">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="font-semibold text-[#0F172A]">
                                  {currentUser.displayName} · {fee.title}
                                </p>
                              </div>
                              <p className="text-xs text-[#64748B]">
                                {fee.batchName} · {installments} payment(s) recorded
                              </p>
                            </td>
                            <td className="py-3.5 px-4 font-mono-tabular text-xs text-[#475569]">
                              {fee.dueDate}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono-tabular text-xs">
                              <p className="font-semibold text-[#0F172A]">
                                {formatCurrency(norm.netAmount, curr)}
                              </p>
                              <p className="text-[#15803D] font-semibold">
                                Paid: {formatCurrency(norm.paidAmount, curr)}
                              </p>
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono-tabular font-bold text-[#B45309]">
                              {formatCurrency(norm.remainingBalance, curr)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono-tabular text-xs font-semibold text-[#DC2626]">
                              {norm.lateFee > 0 ? formatCurrency(norm.lateFee, curr) : '—'}
                            </td>
                            <td className="py-3.5 px-4">
                              <FeeStatusBadge status={norm.status} />
                            </td>
                            <td className="py-3.5 px-6 text-right font-mono-tabular text-xs text-[#64748B]">
                              {norm.fee.receiptNo || norm.status === 'paid' || norm.paidAmount > 0 ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    downloadFeeReceiptPdf({
                                      instituteName: institute.name,
                                      fee: norm.fee,
                                      fallbackCurrencyCode: currencyCode,
                                    })
                                  }
                                  className="min-h-[36px] px-3 py-1 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>{norm.fee.receiptNo || 'Receipt PDF'}</span>
                                </button>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[#64748B]">
                                  <Receipt className="w-3.5 h-3.5" />
                                  Awaiting payment
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {activeTab === 'notices' && (
            <div className="space-y-6">
              <SmartAlertsFeed
                alerts={smartAlerts}
                title={`All My Alerts (${smartAlerts.length})`}
                onSelectTab={onNavigateTab}
              />

              <RecentMessagesCard
                title="Recent Messages"
                subtitle="SMS and WhatsApp messages sent to you. Click any record for complete details."
                communications={studentCommunications}
                messageLogs={studentMessageLogs}
                senderFallbackName={`${institute.name} Desk`}
                senderFallbackRole="owner"
                emptyDescription="Absence alerts, fee reminders, and WhatsApp/SMS updates appear here."
              />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <section className="lg:col-span-6 surface-card p-6 space-y-4">
                  <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
                    <Megaphone className="w-4 h-4 text-[#1D4ED8]" />
                    <span>Institute Announcements ({visibleNotices.length})</span>
                  </h2>
                  {visibleNotices.length === 0 ? (
                    <EmptyState
                      icon={Megaphone}
                      title="No notices yet"
                      description="Important announcements from teachers and management appear here."
                    />
                  ) : (
                    <div className="divide-y divide-[#E2E8F0]">
                      {visibleNotices.map((n) => (
                        <article key={n.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                          <h3 className="text-sm font-semibold text-[#0F172A]">{n.title}</h3>
                          <p className="text-xs sm:text-sm text-[#475569]">{n.body}</p>
                          <p className="text-xs text-[#64748B]">
                            {n.authorName} · {n.createdAt.slice(0, 10)}
                          </p>
                        </article>
                      ))}
                    </div>
                  )}
                </section>

                <section className="lg:col-span-6 surface-card p-6 space-y-4">
                  <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
                    <Bell className="w-4 h-4 text-[#1D4ED8]" />
                    <span>Notifications &amp; Alerts ({studentNotifications.length})</span>
                  </h2>
                  {studentNotifications.length === 0 ? (
                    <EmptyState
                      icon={Bell}
                      title="All caught up"
                      description="Exam results, fee updates, and attendance notifications appear here."
                    />
                  ) : (
                    <div className="divide-y divide-[#E2E8F0]">
                      {studentNotifications.map((notif) => (
                        <div key={notif.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-[#0F172A]">{notif.title}</span>
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#1D4ED8]">
                              {notif.category}
                            </span>
                          </div>
                          <p className="text-xs text-[#475569] leading-relaxed">{notif.message}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
