import { useMemo, useState } from 'react';
import {
  Award,
  Bell,
  CalendarCheck2,
  CreditCard,
  Download,
  Eye,
  GraduationCap,
  MessageCircle,
  MessageSquare,
  UserCheck,
  Video,
} from 'lucide-react';
import type {
  AppNotification,
  AttendanceRecord,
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
  TestAttempt,
  UserProfile,
} from '../types/meridian';
import { computeAttendanceAnalytics } from '../utils/analyticsCharts';
import { computeStudentAttendanceStats } from '../utils/attendance';
import { resolveStudentAdmissionId } from '../utils/admissionId';
import { formatCurrency, resolveInstituteCurrency } from '../utils/currency';
import { getTodayIso, normalizeFeeRecord } from '../utils/feeManagement';
import { downloadExamResultPdf, downloadFeeReceiptPdf } from '../utils/pdfReport';
import {
  computeFeeSummary,
  computeStudentExamAverage,
  getStudentScopedData,
} from '../utils/portalSelectors';
import { buildSmartAlerts } from '../utils/smartAlerts';
import {
  buildSmsShareUrl,
  buildWhatsAppShareUrl,
  formatIndianPhoneDisplay,
  launchNativeSmsApp,
  launchWhatsAppChat,
} from '../utils/whatsapp';
import { AccountSettingsPanel } from './AccountSettingsPanel';
import { InstituteBrandBanner } from './InstituteBrandBanner';
import { LiveClassesPanel } from './LiveClassesPanel';
import { FeeStatusBadge } from './OwnerFeeManagement';
import { PerformanceAnalyticsPanel } from './PerformanceAnalyticsPanel';
import { RecentMessagesCard } from './RecentMessagesCard';
import { SmartAlertsFeed } from './SmartAlertsFeed';
import { StudentProfileModal } from './StudentProfileModal';
import {
  AttendanceDonutChart,
  ConfirmDialog,
  EmptyState,
  SectionHeader,
  StatCard,
  ToastBanner,
} from './ui/DesignSystem';
import { HomeworkPanel } from './HomeworkPanel';
import { UserAvatar } from './UserAvatar';

interface ParentPortalProps {
  activeTab: string;
  institute: Institute;
  currentUser: UserProfile;
  users: UserProfile[];
  batches: Batch[];
  enrollments: Enrollment[];
  attendance: AttendanceRecord[];
  notices: Notice[];
  fees: FeeRecord[];
  materials?: StudyMaterial[];
  homework?: HomeworkItem[];
  examResults: ExamResult[];
  tests?: ExamTest[];
  testAttempts: TestAttempt[];
  onlineClasses?: OnlineClass[];
  performanceAssessments: PerformanceAssessment[];
  notifications: AppNotification[];
  communications: CommunicationMessage[];
  messageLogs?: MessageLogEntry[];
  messagingConsents?: MessagingConsent[];
  onNavigateTab: (tabId: string) => void;
  onLogIndividualWhatsApp?: (params: {
    recipient: UserProfile;
    student: UserProfile;
    subject: string;
    body: string;
    category: 'attendance' | 'fee_overdue' | 'fee_late' | 'general';
    channel?: 'whatsapp' | 'sms';
  }) => Promise<void>;
  onUpdateProfile: (patch: {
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
  onLogout: () => Promise<void>;
}

export function ParentPortal(props: ParentPortalProps) {
  const {
    activeTab,
    institute,
    currentUser,
    users,
    batches,
    enrollments,
    attendance,
    notices,
    fees,
    materials = [],
    homework = [],
    examResults,
    tests = [],
    testAttempts,
    onlineClasses = [],
    performanceAssessments,
    notifications,
    communications,
    messageLogs = [],
    onNavigateTab,
    onLogIndividualWhatsApp,
    onUpdateProfile,
    onLogout,
  } = props;

  const todayIso = getTodayIso();
  const dailyLateFee = institute.overdueDailyLateFee ?? 25;

  const linkedIds = currentUser.linkedStudentIds || [];
  const supersededStubUids = new Set(
    users.map((u) => u.linkedProfileUid).filter((v): v is string => Boolean(v))
  );
  const childCandidates = users.filter((u) => {
    if (supersededStubUids.has(u.uid)) return false;
    if (u.role === 'student' && currentUser.role === 'owner') return true;
    return (
      linkedIds.includes(u.uid) ||
      Boolean(u.linkedProfileUid && linkedIds.includes(u.linkedProfileUid))
    );
  });

  const [selectedChildId, setSelectedChildId] = useState<string>(
    childCandidates[0]?.uid || linkedIds[0] || ''
  );
  const [profileOpen, setProfileOpen] = useState(false);
  const [deskConfirmChannel, setDeskConfirmChannel] = useState<'whatsapp' | 'sms' | null>(null);

  const activeChildId =
    (selectedChildId && childCandidates.some((c) => c.uid === selectedChildId)
      ? selectedChildId
      : childCandidates[0]?.uid) ||
    linkedIds[0] ||
    '';
  const activeChild =
    users.find((u) => u.uid === activeChildId || u.linkedProfileUid === activeChildId) ||
    ({
      uid: activeChildId || currentUser.uid,
      displayName: activeChildId ? `Student (${activeChildId.slice(0, 6)})` : 'Linked Child',
      email: '',
      phone: '',
      role: 'student',
      notifyOnAbsence: true,
      notifyOnNotices: true,
    } as UserProfile);

  const activeChildExtraIds = activeChild.linkedProfileUid ? [activeChild.linkedProfileUid] : [];
  const activeChildIdSet = new Set([activeChild.uid, ...activeChildExtraIds]);
  const childAdmissionId = resolveStudentAdmissionId(activeChild);

  const scoped = getStudentScopedData({
    enrollments,
    batches,
    records: attendance,
    fees,
    materials,
    exams: examResults,
    timetable: [],
    studentId: activeChild.uid,
    extraStudentIds: activeChildExtraIds,
  });

  const normalizedChildRecords = scoped.records.map((rec) =>
    activeChildIdSet.has(rec.studentId) ? { ...rec, studentId: activeChild.uid } : rec
  );
  const stats = computeStudentAttendanceStats(
    activeChild.uid,
    activeChild.displayName,
    normalizedChildRecords
  );
  const attendanceRing = useMemo(
    () => computeAttendanceAnalytics(scoped.records, scoped.batches, todayIso),
    [scoped.records, scoped.batches, todayIso]
  );
  const examStats = computeStudentExamAverage(scoped.exams, activeChild.uid, activeChildExtraIds);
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

  const currencyCode = resolveInstituteCurrency(institute).currencyCode;

  const enrolledBatchIds = new Set(scoped.batches.map((b) => b.id));
  const upcomingLiveCount = onlineClasses.filter(
    (c) =>
      (c.status === 'live' || c.status === 'scheduled') &&
      enrolledBatchIds.has(c.batchId)
  ).length;

  const smartAlerts = useMemo(
    () =>
      buildSmartAlerts({
        role: 'parent',
        user: currentUser,
        users: users.length > 0 ? users : [currentUser, activeChild],
        batches,
        attendance,
        fees,
        exams: examResults,
        testAttempts,
        notices,
        currencyCode,
        dailyLateFee,
        todayIso,
      }),
    [
      currentUser,
      users,
      activeChild,
      batches,
      attendance,
      fees,
      examResults,
      testAttempts,
      notices,
      currencyCode,
      dailyLateFee,
      todayIso,
    ]
  );

  const parentNotifications = notifications.filter((n) => {
    if (n.recipientUid) {
      return n.recipientUid === currentUser.uid || activeChildIdSet.has(n.recipientUid);
    }
    const roleMatch = n.recipientRole === 'all' || n.recipientRole === 'parent';
    if (!roleMatch) return false;
    if (!n.batchId || n.batchId === 'all' || n.batchId === 'all_batches') return true;
    return enrolledBatchIds.has(n.batchId);
  });

  const parentCommunications = communications.filter(
    (c) =>
      (c.channel === 'whatsapp' || c.channel === 'sms') &&
      (c.recipientId === currentUser.uid ||
        c.senderId === currentUser.uid ||
        (Boolean(c.studentId) && activeChildIdSet.has(c.studentId as string)))
  );

  const absenceRecords = scoped.records.filter((r) => r.status === 'absent');
  const childEvaluatedAttempts = testAttempts.filter(
    (a) => activeChildIdSet.has(a.studentId) && a.status === 'evaluated'
  );
  const absentAlerts = parentNotifications.filter((n) => n.category === 'attendance');

  const ownerUser = users.find((u) => u.role === 'owner');
  const deskPhone = institute.phone || ownerUser?.phone || '';
  const [commToast, setCommToast] = useState<{
    variant: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  const batchTeachers = Array.from(
    new Map(
      scoped.batches.map((b) => {
        const matchedTeacher = users.find(
          (u) => u.uid === b.teacherId || u.linkedProfileUid === b.teacherId
        );
        return [
          b.teacherId,
          {
            uid: b.teacherId,
            name: b.teacherName,
            batch: b.name,
            phone: matchedTeacher?.phone || deskPhone,
            user: matchedTeacher,
          },
        ];
      })
    ).values()
  );
  const [waNoteText, setWaNoteText] = useState('');
  const [waTeacherConfirm, setWaTeacherConfirm] = useState<{
    teacherUid: string;
    teacherName: string;
    teacherUser?: UserProfile;
    phone: string;
    message: string;
    url: string;
    channel: 'whatsapp' | 'sms';
  } | null>(null);

  const parentMessageLogs = messageLogs.filter(
    (l) =>
      l.recipientId === currentUser.uid ||
      (Boolean(l.studentId) && activeChildIdSet.has(l.studentId as string))
  );

  const instituteContactBody = `Hello ${institute.name}, I am ${currentUser.displayName} (Parent of ${activeChild.displayName}).${waNoteText.trim() ? `\n${waNoteText.trim()}` : ''}`;

  return (
    <div className="space-y-6 animate-panel-in">
      {commToast && (
        <ToastBanner
          variant={commToast.variant}
          message={commToast.message}
          onDismiss={() => setCommToast(null)}
        />
      )}

      <ConfirmDialog
        open={Boolean(deskConfirmChannel)}
        title={`Confirm ${deskConfirmChannel === 'sms' ? 'Normal SMS' : 'WhatsApp'} to Institute Desk`}
        description={`Send ${deskConfirmChannel === 'sms' ? 'Normal SMS' : 'WhatsApp message'} to ${institute.name} (${deskPhone ? formatIndianPhoneDisplay(deskPhone) : 'Institute Desk'}) regarding ${activeChild.displayName}:\n\n"${instituteContactBody}"`}
        confirmLabel={deskConfirmChannel === 'sms' ? 'Send SMS & Confirm' : 'Send WhatsApp & Confirm'}
        onCancel={() => setDeskConfirmChannel(null)}
        onConfirm={() => {
          const ch = deskConfirmChannel;
          setDeskConfirmChannel(null);
          if (!ch) return;
          const res =
            ch === 'sms'
              ? launchNativeSmsApp(deskPhone, instituteContactBody)
              : launchWhatsAppChat(deskPhone, instituteContactBody);
          if (!res.launched) {
            setCommToast({
              variant: 'error',
              message: res.error || 'No valid institute phone number found.',
            });
            return;
          }
          if (onLogIndividualWhatsApp) {
            const deskRecipient = ownerUser || {
              uid: institute.ownerId || 'owner_desk',
              email: '',
              displayName: `${institute.name} Desk`,
              phone: deskPhone,
              role: 'owner' as const,
              notifyOnAbsence: true,
              notifyOnNotices: true,
            };
            void onLogIndividualWhatsApp({
              recipient: deskRecipient,
              student: activeChild,
              subject: `Parent ${ch === 'sms' ? 'Normal SMS' : 'WhatsApp'} to Desk: ${activeChild.displayName}`,
              body: instituteContactBody,
              category: 'general',
              channel: ch,
            });
          }
          setCommToast({
            variant: 'success',
            message: `${ch === 'sms' ? 'Normal SMS' : 'WhatsApp'} prepared for ${institute.name} (${res.formattedPhone}). Click Send manually.`,
          });
        }}
      />

      <ConfirmDialog
        open={Boolean(waTeacherConfirm)}
        title={`Confirm ${waTeacherConfirm?.channel === 'sms' ? 'Normal SMS' : 'WhatsApp'} to ${waTeacherConfirm?.teacherName || 'Teacher'}`}
        description={
          waTeacherConfirm
            ? `Send ${waTeacherConfirm.channel === 'sms' ? 'Normal SMS' : 'WhatsApp message'} (${waTeacherConfirm.phone ? formatIndianPhoneDisplay(waTeacherConfirm.phone) : 'institute contact'}):\n\n"${waTeacherConfirm.message}"`
            : ''
        }
        confirmLabel={waTeacherConfirm?.channel === 'sms' ? 'Send SMS & Confirm' : 'Send WhatsApp & Confirm'}
        onCancel={() => setWaTeacherConfirm(null)}
        onConfirm={() => {
          const item = waTeacherConfirm;
          setWaTeacherConfirm(null);
          if (!item) return;
          const res =
            item.channel === 'sms'
              ? launchNativeSmsApp(item.phone, item.message)
              : launchWhatsAppChat(item.phone, item.message);
          if (!res.launched) {
            setCommToast({
              variant: 'error',
              message: res.error || 'No valid phone number found for this teacher.',
            });
            return;
          }
          if (onLogIndividualWhatsApp && item.teacherUser) {
            void onLogIndividualWhatsApp({
              recipient: item.teacherUser,
              student: activeChild,
              subject: `Parent ${item.channel === 'sms' ? 'Normal SMS' : 'WhatsApp'}: ${activeChild.displayName}`,
              body: item.message,
              category: 'general',
              channel: item.channel,
            });
          }
          setCommToast({
            variant: 'success',
            message: `${item.channel === 'sms' ? 'Normal SMS' : 'WhatsApp'} prepared for ${item.teacherName} (${res.formattedPhone}). Click Send manually.`,
          });
        }}
      />

      <StudentProfileModal
        open={profileOpen}
        student={activeChild}
        institute={institute}
        users={users.length > 0 ? users : [currentUser, activeChild]}
        batches={batches}
        enrollments={enrollments}
        attendance={attendance}
        fees={fees}
        exams={examResults}
        testAttempts={testAttempts}
        assessments={performanceAssessments}
        onClose={() => setProfileOpen(false)}
      />

      <div className="flex items-center gap-3.5">
        <UserAvatar user={currentUser} size="lg" />
        <div className="flex-1 min-w-0">
          <SectionHeader
            eyebrow={`Parent Portal · ${institute.name}${childAdmissionId ? ` · Admission ID: ${childAdmissionId}` : ''}`}
            title={`Welcome, ${currentUser.displayName}`}
            description={`Monitoring ${activeChild.displayName}${childAdmissionId ? ` (${childAdmissionId})` : ''}: attendance, homework, fees, exam progress, and institute notices.`}
            actions={
          <div className="flex flex-wrap items-center gap-2">
            {activeChildId && (
              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold hover:bg-[#1E40AF] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>View Student Profile</span>
              </button>
            )}
            {childCandidates.length > 0 && (
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#1D4ED8]" />
                <select
                  aria-label="Select child student"
                  value={activeChildId}
                  onChange={(e) => setSelectedChildId(e.target.value)}
                  className="input-field px-3 py-1.5 text-xs font-semibold"
                >
                  {childCandidates.map((c) => {
                    const aid = resolveStudentAdmissionId(c);
                    return (
                      <option key={c.uid} value={c.uid}>
                        {c.displayName}
                        {aid ? ` (${aid})` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
            )}
          </div>
        }
      />
        </div>
      </div>

      {childCandidates.length > 1 && (
        <div
          className="surface-card px-4 py-3 flex flex-wrap items-center gap-2 bg-[#F8FAFC]"
          role="group"
          aria-label="Linked children switcher"
        >
          <span className="text-xs font-semibold text-[#475569] mr-1">
            Linked Children ({childCandidates.length}):
          </span>
          {childCandidates.map((c) => {
            const aid = resolveStudentAdmissionId(c);
            const isSelected = c.uid === activeChildId;
            return (
              <button
                key={c.uid}
                type="button"
                onClick={() => setSelectedChildId(c.uid)}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                    : 'bg-white border-[#E2E8F0] text-[#334155] hover:bg-[#EFF6FF]'
                }`}
              >
                {c.displayName}
                {aid ? ` · ${aid}` : ''}
              </button>
            );
          })}
        </div>
      )}

      {activeTab === 'account' && (
        <AccountSettingsPanel
          currentUser={currentUser}
          institute={institute}
          onUpdateProfile={onUpdateProfile}
          onLogout={onLogout}
        />
      )}

      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          <InstituteBrandBanner
            logoUrl={institute.logoUrl}
            instituteName={institute.name}
            tagline={institute.tagline}
            portalLabel="Parent Portal"
            greeting={`Welcome, ${currentUser.displayName}`}
            subtitle={
              activeChild
                ? `Monitoring: ${activeChild.displayName} · AY ${institute.academicYear || '2026-2027'}`
                : `AY ${institute.academicYear || '2026-2027'}`
            }
          />

          {!activeChildId && (
            <ToastBanner
              variant="info"
              message="Your parent account is not linked to a student yet. Please ask the Institute Director to link your child in People & Roles."
            />
          )}

          <SmartAlertsFeed
            alerts={smartAlerts}
            title="Child Priority Alerts"
            compact
            onSelectTab={onNavigateTab}
          />

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
            <StatCard
              label="Child Attendance"
              value={stats.totalSessions > 0 ? `${stats.attendanceRate}%` : '—'}
              sublabel={`${stats.presentCount}P · ${stats.absentCount}A of ${stats.totalSessions}`}
              icon={CalendarCheck2}
              tone="blue"
              onClick={() => onNavigateTab('attendance')}
            />
            <StatCard
              label="Exam Average"
              value={examStats.examCount > 0 ? `${examStats.averagePercent}%` : '—'}
              sublabel={`${examStats.examCount} checked exams`}
              icon={Award}
              tone="emerald"
              onClick={() => onNavigateTab('exams')}
            />
            <StatCard
              label="Online Classes"
              value={upcomingLiveCount}
              sublabel="Scheduled & live links"
              icon={Video}
              tone="blue"
              onClick={() => onNavigateTab('live_classes')}
            />
            <StatCard
              label="Pending + Late Fees"
              value={formatCurrency(totalPayable, currencyCode)}
              sublabel={
                totalLateFees > 0
                  ? `Late fee: ${formatCurrency(totalLateFees, currencyCode)}`
                  : `${formatCurrency(feeSummary.totalCollected, currencyCode)} paid`
              }
              icon={CreditCard}
              tone="amber"
              onClick={() => onNavigateTab('fees')}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-6 surface-card p-6 space-y-5">
              <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2 min-w-0">
                  <CalendarCheck2 className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                  <span>Attendance Summary ({activeChild.displayName})</span>
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateTab('attendance')}
                  className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  Full Log →
                </button>
              </div>

              <AttendanceDonutChart summary={attendanceRing} />

              {scoped.records.length > 0 && (
                <div className="divide-y divide-[#E2E8F0] pt-2 border-t border-[#E2E8F0]">
                  {scoped.records.slice(0, 4).map((rec) => (
                    <div key={rec.id} className="py-2.5 flex items-center justify-between text-xs">
                      <span className="font-mono-tabular text-[#64748B]">{rec.sessionDate}</span>
                      <span className="font-medium text-[#0F172A]">
                        {batches.find((b) => b.id === rec.batchId)?.name || rec.batchId}
                      </span>
                      <span
                        className={`capitalize font-bold ${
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
              )}
            </section>

            <section className="lg:col-span-6 surface-card p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-[#1D4ED8]" />
                  <span>Child Batches &amp; Notices</span>
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateTab('communication')}
                  className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                >
                  WhatsApp Teacher →
                </button>
              </div>

              <div className="surface-inset p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-[#0F172A]">
                    {activeChild.displayName}
                    {childAdmissionId && (
                      <span className="ml-2 font-mono-tabular text-xs font-semibold text-[#1D4ED8]">
                        ({childAdmissionId})
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {scoped.batches.map((b) => b.name).join(' · ') || 'No batches assigned yet'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDeskConfirmChannel('whatsapp')}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] text-xs font-semibold text-[#15803D] hover:bg-[#DCFCE7] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp Office</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeskConfirmChannel('sms')}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>SMS Office</span>
                  </button>
                </div>
              </div>

              {notices.length === 0 && parentNotifications.length === 0 && parentCommunications.length === 0 ? (
                <p className="text-xs text-[#64748B]">No notices or parent alerts yet.</p>
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {parentNotifications.slice(0, 4).map((notif) => (
                    <div key={notif.id} className="py-2.5 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[#0F172A]">{notif.title}</p>
                        <span className="text-[10px] font-bold uppercase text-[#1D4ED8] shrink-0">
                          {notif.category}
                        </span>
                      </div>
                      <p className="text-xs text-[#475569] line-clamp-2">{notif.message}</p>
                    </div>
                  ))}
                  {parentCommunications.slice(0, 2).map((msg) => (
                    <div key={msg.id} className="py-2.5 space-y-0.5">
                      <p className="text-sm font-semibold text-[#0F172A]">
                        {msg.senderName} ({msg.senderRole})
                      </p>
                      <p className="text-xs text-[#475569] line-clamp-2">{msg.body}</p>
                    </div>
                  ))}
                  {notices.slice(0, 2).map((n) => (
                    <div key={n.id} className="py-2.5 space-y-0.5">
                      <p className="text-sm font-semibold text-[#0F172A]">{n.title}</p>
                      <p className="text-xs text-[#475569] line-clamp-2">{n.body}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {activeTab === 'attendance' && (
        <div className="space-y-6">
          {(absenceRecords.length > 0 || absentAlerts.length > 0) && (
            <section className="surface-card p-5 space-y-3 border-[#FECACA] bg-[#FEF2F2]">
              <h2 className="font-display text-base font-bold text-[#991B1B] flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#DC2626]" />
                <span>Absent Dates ({Math.max(absenceRecords.length, absentAlerts.length)})</span>
              </h2>
              <div className="divide-y divide-[#FECACA] text-xs">
                {absenceRecords.slice(0, 5).map((rec) => (
                  <div key={rec.id} className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-[#0F172A] font-medium">
                      Marked absent in {batches.find((b) => b.id === rec.batchId)?.name || rec.batchId}
                    </span>
                    <span className="font-mono-tabular font-semibold text-[#DC2626]">
                      {rec.sessionDate}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="surface-card overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                Child Attendance History ({activeChild.displayName})
              </h2>
              <span className="font-mono-tabular text-xs font-semibold text-[#1D4ED8]">
                {stats.totalSessions > 0 ? `${stats.attendanceRate}% Overall` : '—'}
              </span>
            </div>
            {scoped.records.length === 0 ? (
              <EmptyState
                icon={CalendarCheck2}
                title="No attendance logs yet"
                description="Daily classroom attendance records for your child appear here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                      <th className="py-3 px-6 font-semibold">Date</th>
                      <th className="py-3 px-4 font-semibold">Batch</th>
                      <th className="py-3 px-6 font-semibold text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {scoped.records.map((rec) => (
                      <tr key={rec.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-3 px-6 font-mono-tabular text-[#475569]">
                          {rec.sessionDate}
                        </td>
                        <td className="py-3 px-4 font-medium text-[#0F172A]">
                          {batches.find((b) => b.id === rec.batchId)?.name || rec.batchId}
                        </td>
                        <td className="py-3 px-6 text-right capitalize font-bold">
                          <span
                            className={
                              rec.status === 'present'
                                ? 'text-[#15803D]'
                                : rec.status === 'absent'
                                  ? 'text-[#DC2626]'
                                  : 'text-[#B45309]'
                            }
                          >
                            {rec.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'live_classes' && (
        <LiveClassesPanel
          role="parent"
          institute={institute}
          currentUser={currentUser}
          batches={scoped.batches}
          enrollments={enrollments}
          onlineClasses={onlineClasses}
        />
      )}

      {activeTab === 'homework' && (
        <div className="space-y-6">
          <HomeworkPanel
            currentUser={currentUser}
            batches={scoped.batches}
            homework={homework.filter((h) => scoped.batches.some((b) => b.id === h.batchId))}
            canManage={false}
          />
          {scoped.materials.length > 0 && (
            <section className="surface-card p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                Shared Study Materials ({scoped.materials.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {scoped.materials.map((m) => (
                  <div key={m.id} className="surface-inset p-4 space-y-1.5">
                    <p className="text-[11px] uppercase tracking-wider font-bold text-[#1D4ED8]">
                      {m.subject}
                    </p>
                    <h3 className="text-sm font-bold text-[#0F172A]">{m.title}</h3>
                    <p className="text-xs text-[#64748B]">{m.summary}</p>
                    {m.resourceUrl && /^https:\/\//i.test(m.resourceUrl) && (
                      <a
                        href={m.resourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block text-xs font-semibold text-[#1D4ED8] hover:underline pt-1"
                      >
                        Open Resource →
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {activeTab === 'exams' && (
        <section className="surface-card overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
              <Award className="w-4 h-4 text-[#1D4ED8]" />
              <span>Exam Results ({activeChild.displayName})</span>
            </h2>
            <span className="font-mono-tabular text-xs font-semibold text-[#15803D]">
              {examStats.examCount > 0 ? `Avg ${examStats.averagePercent}%` : 'Awaiting Scores'}
            </span>
          </div>
          {scoped.exams.length === 0 && childEvaluatedAttempts.length === 0 ? (
            <EmptyState
              icon={Award}
              title="No exam results yet"
              description="Checked tests and exam scorecards for your child will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                    <th className="py-3 px-6 font-semibold">Exam</th>
                    <th className="py-3 px-4 font-semibold">Subject</th>
                    <th className="py-3 px-4 font-semibold">Date</th>
                    <th className="py-3 px-4 font-semibold text-right">Score</th>
                    <th className="py-3 px-4 font-semibold text-right">Grade / %</th>
                    <th className="py-3 px-6 font-semibold text-right">Result PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {scoped.exams.map((ex) => (
                    <tr key={ex.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3.5 px-6 font-semibold text-[#0F172A]">{ex.examTitle}</td>
                      <td className="py-3.5 px-4 text-[#475569]">{ex.subject}</td>
                      <td className="py-3.5 px-4 font-mono-tabular text-[#64748B]">{ex.examDate}</td>
                      <td className="py-3.5 px-4 text-right font-mono-tabular font-semibold text-[#0F172A]">
                        {ex.score}/{ex.maxScore}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-tabular font-bold text-[#1D4ED8]">
                        {ex.grade}
                      </td>
                      <td className="py-3.5 px-6 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            downloadExamResultPdf({
                              instituteName: institute.name,
                              studentName: activeChild.displayName,
                              testTitle: ex.examTitle,
                              subject: ex.subject,
                              score: ex.score,
                              maxScore: ex.maxScore,
                              percentage:
                                ex.maxScore > 0
                                  ? Math.round((ex.score / ex.maxScore) * 100)
                                  : 0,
                              feedback: ex.remarks,
                            })
                          }
                          className="min-h-[32px] px-3 py-1 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Download className="w-3 h-3" />
                          <span>Result PDF</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                  {childEvaluatedAttempts.map((att) => {
                    const linkedTest = tests.find((t) => t.id === att.testId);
                    const testTitle =
                      linkedTest?.title ||
                      batches.find((b) => b.id === att.batchId)?.name ||
                      'Online Test';
                    const subject = linkedTest?.subject || 'Test';
                    return (
                      <tr key={att.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-3.5 px-6 font-semibold text-[#0F172A]">{testTitle}</td>
                        <td className="py-3.5 px-4 text-[#475569]">{subject}</td>
                        <td className="py-3.5 px-4 font-mono-tabular text-[#64748B]">
                          {(att.submittedAt || '').slice(0, 10) || 'Evaluated'}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-tabular font-semibold text-[#0F172A]">
                          {att.score ?? 0}/{att.maxScore ?? 100}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono-tabular font-bold text-[#15803D]">
                          {att.percentage ?? 0}%
                        </td>
                        <td className="py-3.5 px-6 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              downloadExamResultPdf({
                                instituteName: institute.name,
                                studentName: activeChild.displayName,
                                testTitle,
                                subject,
                                score: att.score ?? 0,
                                maxScore: att.maxScore ?? 100,
                                percentage: att.percentage ?? 0,
                                feedback: att.feedback,
                              })
                            }
                            className="min-h-[32px] px-3 py-1 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Download className="w-3 h-3" />
                            <span>Result PDF</span>
                          </button>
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

      {activeTab === 'performance' && (
        <PerformanceAnalyticsPanel
          role="parent"
          institute={institute}
          currentUser={currentUser}
          batches={batches}
          users={users.length > 0 ? users : [activeChild]}
          enrollments={enrollments}
          records={attendance}
          assessments={performanceAssessments}
          testAttempts={testAttempts}
          tests={tests}
          exams={examResults}
          targetStudentId={activeChild.uid}
        />
      )}

      {activeTab === 'fees' && (
        <section className="surface-card overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#1D4ED8]" />
              <span>Fee Status, Late Fees &amp; Receipts</span>
            </h2>
            <span className="font-mono-tabular text-xs font-semibold text-[#1D4ED8]">
              Paid {formatCurrency(feeSummary.totalCollected, currencyCode)} · Total Due{' '}
              {formatCurrency(totalPayable, currencyCode)}
            </span>
          </div>
          {scoped.fees.length === 0 ? (
            <EmptyState
              icon={CreditCard}
              title="No fee invoices yet"
              description="Tuition statements and official PDF receipts for your child will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                    <th className="py-3 px-6 font-semibold">Student / Fee Item</th>
                    <th className="py-3 px-4 font-semibold">Due Date</th>
                    <th className="py-3 px-4 font-semibold text-right">Total / Paid</th>
                    <th className="py-3 px-4 font-semibold text-right">Pending</th>
                    <th className="py-3 px-4 font-semibold text-right">Late Fee</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-6 font-semibold text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {scoped.fees.map((fee) => {
                    const norm = normalizeFeeRecord(fee, todayIso, undefined, dailyLateFee);
                    const curr = fee.currencyCode || currencyCode;
                    const installments = fee.paymentHistory?.length || (norm.paidAmount > 0 ? 1 : 0);
                    return (
                      <tr key={fee.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-3 px-6">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-semibold text-[#0F172A]">
                              {activeChild.displayName} · {fee.title}
                            </p>
                          </div>
                          <p className="text-[#64748B]">
                            {fee.batchName} · {installments} payment(s) recorded
                          </p>
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-[#475569]">{fee.dueDate}</td>
                        <td className="py-3 px-4 text-right font-mono-tabular">
                          <p className="font-semibold text-[#0F172A]">
                            {formatCurrency(norm.netAmount, curr)}
                          </p>
                          <p className="text-[#15803D] font-semibold">
                            Paid: {formatCurrency(norm.paidAmount, curr)}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular font-bold text-[#B45309]">
                          {formatCurrency(norm.remainingBalance, curr)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-[#DC2626]">
                          {norm.lateFee > 0 ? formatCurrency(norm.lateFee, curr) : '—'}
                        </td>
                        <td className="py-3 px-4">
                          <FeeStatusBadge status={norm.status} />
                        </td>
                        <td className="py-3 px-6 text-right">
                          {norm.status === 'paid' || norm.fee.receiptNo || norm.paidAmount > 0 ? (
                            <button
                              type="button"
                              onClick={() =>
                                downloadFeeReceiptPdf({
                                  instituteName: institute.name,
                                  fee: norm.fee,
                                  fallbackCurrencyCode: currencyCode,
                                })
                              }
                              className="min-h-[34px] px-3 py-1 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <Download className="w-3 h-3" />
                              <span>Receipt PDF</span>
                            </button>
                          ) : (
                            <span className="text-[#64748B]">Pending</span>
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

      {activeTab === 'communication' && (
        <div className="space-y-6">
          <SmartAlertsFeed
            alerts={smartAlerts}
            title={`Child Alerts & Notifications (${smartAlerts.length})`}
            compact
            onSelectTab={onNavigateTab}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-5 surface-card p-6 space-y-4">
              <div className="border-b border-[#E2E8F0] pb-3">
                <h2 className="font-display text-lg font-bold text-[#0F172A]">
                  WhatsApp &amp; Normal SMS with Teacher or Institute
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Send a WhatsApp message or Normal SMS to your child&apos;s batch teacher or the institute office after confirming.
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="parent-wa-note" className="block text-xs font-semibold text-[#334155]">
                  Optional Short Note (pre-filled before confirmation)
                </label>
                <textarea
                  id="parent-wa-note"
                  rows={3}
                  value={waNoteText}
                  onChange={(e) => setWaNoteText(e.target.value)}
                  placeholder="Write a question about attendance, fees, or exam progress..."
                  className="w-full input-field px-3 py-2 text-xs"
                />
              </div>

              <div className="space-y-2.5">
                {batchTeachers.map((t) => {
                  const contactPhone = t.phone || institute.phone || '';
                  const waBody = `Hello ${t.name}, I am ${currentUser.displayName} (Parent of ${activeChild.displayName} in ${t.batch}).${waNoteText.trim() ? `\n${waNoteText.trim()}` : ''}`;
                  return (
                    <div
                      key={t.uid}
                      className="surface-inset p-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A]">{t.name}</p>
                        <p className="text-xs text-[#64748B]">
                          {t.batch} ·{' '}
                          <span className="font-mono-tabular">
                            {contactPhone ? formatIndianPhoneDisplay(contactPhone) : 'Office Contact'}
                          </span>
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setWaTeacherConfirm({
                              teacherUid: t.uid,
                              teacherName: t.name,
                              teacherUser: t.user,
                              phone: contactPhone,
                              message: waBody,
                              url: buildWhatsAppShareUrl(contactPhone, waBody),
                              channel: 'whatsapp',
                            })
                          }
                          className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] text-xs font-semibold text-[#15803D] hover:bg-[#DCFCE7] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp {t.name}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setWaTeacherConfirm({
                              teacherUid: t.uid,
                              teacherName: t.name,
                              teacherUser: t.user,
                              phone: contactPhone,
                              message: waBody,
                              url: buildSmsShareUrl(contactPhone, waBody),
                              channel: 'sms',
                            })
                          }
                          className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Normal SMS {t.name}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}

                <div className="surface-inset p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">{institute.name} Desk</p>
                    <p className="text-xs text-[#64748B] font-mono-tabular">
                      {deskPhone ? formatIndianPhoneDisplay(deskPhone) : 'Institute Desk'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDeskConfirmChannel('whatsapp')}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#16A34A] text-white text-xs font-semibold hover:bg-[#15803D] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp Institute</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeskConfirmChannel('sms')}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Normal SMS Institute</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>

            <div className="lg:col-span-7 space-y-6">
              <RecentMessagesCard
                title="Recent Messages"
                subtitle="All SMS and WhatsApp records for your child. Click any message to read the complete text, receiver, date, time, and delivery status."
                communications={parentCommunications}
                messageLogs={parentMessageLogs}
                senderFallbackName={`${institute.name} Desk`}
                senderFallbackRole="owner"
                emptyDescription="WhatsApp and Normal SMS updates from teachers and the institute office appear here."
              />

              <section className="surface-card p-6 space-y-4">
                <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
                  <Bell className="w-4 h-4 text-[#1D4ED8]" />
                  <span>Institute Notices &amp; Activity Alerts ({notices.length + parentNotifications.length})</span>
                </h2>
                {notices.length === 0 && parentNotifications.length === 0 ? (
                  <EmptyState
                    icon={Bell}
                    title="No announcements yet"
                    description="Institute announcements and academic updates appear here."
                  />
                ) : (
                  <div className="divide-y divide-[#E2E8F0]">
                    {notices.slice(0, 6).map((n) => (
                      <div key={n.id} className="py-3 first:pt-0 space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#0F172A]">{n.title}</span>
                          <span className="uppercase font-semibold text-[#1D4ED8]">NOTICE</span>
                        </div>
                        <p className="text-[#475569]">{n.body}</p>
                      </div>
                    ))}
                    {parentNotifications.slice(0, 8).map((n) => (
                      <div key={n.id} className="py-3 last:pb-0 space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#0F172A]">{n.title}</span>
                          <span className="uppercase font-semibold text-[#1D4ED8]">{n.category}</span>
                        </div>
                        <p className="text-[#475569]">{n.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
