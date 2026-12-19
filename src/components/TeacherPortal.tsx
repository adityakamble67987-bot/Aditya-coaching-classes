import { useMemo, useState, type FormEvent } from 'react';
import {
  Award,
  BookOpen,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Eye,
  GraduationCap,
  IndianRupee,
  MessageCircle,
  MessageSquare,
  Search,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  AlertDispatchStatus,
  AppNotification,
  AttendanceRecord,
  AttendanceStatus,
  AuditLog,
  Batch,
  CommunicationMessage,
  Enrollment,
  ExamResult,
  ExamTest,
  FeeRecord,
  HomeworkItem,
  Institute,
  MessageCampaign,
  MessageLogEntry,
  MessageTemplate,
  MessagingConsent,
  Notice,
  OnlineClass,
  PerformanceAssessment,
  ProgressReminder,
  RoleInvite,
  SmartAlert,
  StudyMaterial,
  TeacherAttendanceRecord,
  TeacherAttendanceStatus,
  TestAnswerKey,
  TestAttempt,
  TimetableSlot,
  UserProfile,
} from '../types/meridian';
import type { ProviderStatusResponse } from '../services/messagingApi';
import type { OwnerInvitationStatusItem } from '../services/studentAuthApi';
import {
  buildRoleWhatsAppInvitationMessage,
  generateNextAdmissionId,
  generateNextParentId,
  resolveStudentAdmissionId,
  resolveUserMemberCode,
} from '../utils/admissionId';
import { computeAttendanceAnalytics } from '../utils/analyticsCharts';
import {
  computeAttendancePeriodReport,
  computeStudentAttendanceStats,
  computeTeacherAttendanceStats,
  type AttendanceReportPeriod,
} from '../utils/attendance';
import { formatCurrency, resolveInstituteCurrency } from '../utils/currency';
import { computeOwnerFeeDashboardMetrics, getTodayIso } from '../utils/feeManagement';
import { buildSmartAlerts } from '../utils/smartAlerts';
import { DEMO_INITIAL_DATE } from '../utils/testStudentDatabase';
import {
  buildAbsenceWhatsAppText,
  buildAttendanceWhatsAppMessage,
  buildSmsShareUrl,
  buildWhatsAppShareUrl,
  formatIndianPhoneDisplay,
  getWhatsAppShareModeSummary,
  launchNativeSmsApp,
  launchWhatsAppChat,
  sanitizePhoneForWhatsApp,
} from '../utils/whatsapp';
import { AccountSettingsPanel } from './AccountSettingsPanel';
import { AlertsWorkspacePanel } from './AlertsWorkspacePanel';
import { LiveClassesPanel } from './LiveClassesPanel';
import { MessageCenterPanel, type CustomCampaignDispatchRequest } from './MessageCenterPanel';
import { MessageDispatchModal, type DispatchModalPayload } from './MessageDispatchModal';
import { OwnerFeeManagement } from './OwnerFeeManagement';
import { PerformanceAnalyticsPanel } from './PerformanceAnalyticsPanel';
import { ProgressRemindersPanel } from './ProgressRemindersPanel';
import { RecentMessagesCard } from './RecentMessagesCard';
import { SmartAlertsFeed } from './SmartAlertsFeed';
import { StudentProfileModal } from './StudentProfileModal';
import { TestsExamPanel } from './TestsExamPanel';
import {
  ConfirmDialog,
  EmptyState,
  SectionHeader,
  StatCard,
  ToastBanner,
} from './ui/DesignSystem';
import { HomeworkPanel } from './HomeworkPanel';
import { UserAvatar } from './UserAvatar';
import { computeParentInviteDisplayStatus } from '../utils/avatars';
import type { UserGender } from '../types/meridian';

interface TeacherPortalProps {
  activeTab: string;
  institute: Institute;
  currentUser: UserProfile;
  users: UserProfile[];
  invites?: RoleInvite[];
  batches: Batch[];
  enrollments: Enrollment[];
  attendance: AttendanceRecord[];
  teacherAttendance?: TeacherAttendanceRecord[];
  materials: StudyMaterial[];
  homework?: HomeworkItem[];
  timetable: TimetableSlot[];
  onlineClasses: OnlineClass[];
  tests: ExamTest[];
  testAnswerKeys: TestAnswerKey[];
  testAttempts: TestAttempt[];
  examResults: ExamResult[];
  performanceAssessments: PerformanceAssessment[];
  fees?: FeeRecord[];
  notices?: Notice[];
  communications: CommunicationMessage[];
  notifications?: AppNotification[];
  progressReminders?: ProgressReminder[];
  auditLogs?: AuditLog[];
  messageTemplates?: MessageTemplate[];
  messagingConsents?: MessagingConsent[];
  messageCampaigns?: MessageCampaign[];
  messageLogs?: MessageLogEntry[];
  providerStatus?: ProviderStatusResponse;
  invitationStatuses?: Record<string, OwnerInvitationStatusItem>;
  onNavigateTab: (tabId: string) => void;
  onSaveProgressReminder?: (
    reminder: Omit<ProgressReminder, 'createdAt' | 'updatedAt'>,
    isExisting: boolean
  ) => Promise<void>;
  onDeleteProgressReminder?: (reminderId: string) => Promise<void>;
  onCreateHomework?: (input: Omit<HomeworkItem, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onDeleteHomework?: (id: string) => Promise<void>;
  onCreateStudentAdmission?: (params: {
    displayName: string;
    phone: string;
    studentEmail?: string;
    course?: string;
    className?: string;
    address?: string;
    gender?: UserGender;
    batchId?: string;
    parentName?: string;
    parentPhone?: string;
    parentEmail?: string;
  }) => Promise<{
    admissionId: string;
    studentProfile: UserProfile;
    linkedParentProfile?: UserProfile;
    inviteUrl?: string;
    tokenId?: string;
  }>;
  onCreateParentAccount?: (params: {
    displayName: string;
    phone: string;
    email?: string;
    linkedStudentIds: string[];
  }) => Promise<{
    parentId: string;
    parentProfile: UserProfile;
    inviteUrl?: string;
    tokenId?: string;
  }>;
  onUpdateParentChildren?: (params: {
    parent: UserProfile;
    linkedStudentIds: string[];
  }) => Promise<void>;
  onIssueRoleInvitation?: (member: UserProfile) => Promise<{
    inviteUrl: string;
    tokenId: string;
    expiresAt: string;
    memberCode: string;
  }>;
  onMarkInvitationSent?: (member: UserProfile, tokenId?: string) => Promise<void>;
  onDispatchCustomCampaign?: (
    req: CustomCampaignDispatchRequest
  ) => Promise<{ campaign: MessageCampaign; logs: MessageLogEntry[] } | void>;
  onRetryCampaign?: (campaignId: string) => Promise<void>;
  onSaveMessageTemplate?: (
    tpl: Omit<MessageTemplate, 'createdAt' | 'updatedAt'>,
    isExisting: boolean
  ) => Promise<void>;
  onUpsertMessagingConsent?: (
    consent: Omit<MessagingConsent, 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onMarkAttendanceBulk: (
    entries: Array<Omit<AttendanceRecord, 'createdAt' | 'updatedAt'>>,
    reason?: string
  ) => Promise<void>;
  onMarkTeacherAttendance?: (
    record: Omit<TeacherAttendanceRecord, 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onSaveAssessment: (
    assessment: Omit<PerformanceAssessment, 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onCreateOnlineClass: (cls: Omit<OnlineClass, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateClassStatus: (cls: OnlineClass, status: OnlineClass['status']) => Promise<void>;
  onCreateBatch?: (batch: Omit<Batch, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onCreateMaterial: (mat: Omit<StudyMaterial, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onCreateTimetableSlot: (slot: Omit<TimetableSlot, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onCreateTest: (test: Omit<ExamTest, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onEvaluateAttempt: (
    attempt: TestAttempt,
    score: number,
    maxScore: number,
    feedback: string
  ) => Promise<void>;
  onSaveExamResult?: (result: Omit<ExamResult, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onCreateFee?: (fee: Omit<FeeRecord, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateFee?: (fee: FeeRecord, patch: Partial<FeeRecord>) => Promise<void>;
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
    notifyOnAbsence: boolean;
    notifyOnNotices: boolean;
    notifyOnFees?: boolean;
    whatsappNotifications?: boolean;
    smsNotifications?: boolean;
    twoFactorEnabled?: boolean;
  }) => Promise<void>;
  onLogout: () => Promise<void>;
}

export function TeacherPortal(props: TeacherPortalProps) {
  const {
    activeTab,
    institute,
    currentUser,
    users,
    invites = [],
    batches,
    enrollments,
    attendance,
    teacherAttendance = [],
    materials,
    timetable,
    onlineClasses,
    tests,
    testAnswerKeys,
    testAttempts,
    examResults,
    performanceAssessments,
    fees = [],
    notices = [],
    communications = [],
    progressReminders = [],
    messageTemplates = [],
    messagingConsents = [],
    messageCampaigns = [],
    messageLogs = [],
    providerStatus = {
      whatsappCloudConfigured: false,
      smsProviderConfigured: false,
      rateLimitDelayMs: 100,
      maxAttempts: 3,
      reachable: false,
    },
    invitationStatuses = {},
    onNavigateTab,
    onSaveProgressReminder,
    onDeleteProgressReminder,
    onCreateStudentAdmission,
    onCreateParentAccount,
    onUpdateParentChildren,
    onIssueRoleInvitation,
    onMarkInvitationSent,
    onDispatchCustomCampaign,
    onRetryCampaign,
    onSaveMessageTemplate,
    onUpsertMessagingConsent,
    onMarkAttendanceBulk,
    onMarkTeacherAttendance,
    onSaveAssessment,
    onCreateOnlineClass,
    onUpdateClassStatus,
    onCreateMaterial,
    homework = [],
    onCreateHomework,
    onDeleteHomework,
    onCreateTimetableSlot,
    onCreateTest,
    onEvaluateAttempt,
    onSaveExamResult,
    onCreateFee,
    onUpdateFee,
    onLogIndividualWhatsApp,
    onUpdateProfile,
    onLogout,
  } = props;

  const currencyCode = resolveInstituteCurrency(institute).currencyCode;

  const hasSeededDemo =
    users.some((u) => u.isTestAccount) &&
    attendance.some((a) => a.sessionDate === DEMO_INITIAL_DATE);
  const todayIso = hasSeededDemo ? DEMO_INITIAL_DATE : getTodayIso();
  const assignedBatches = batches.filter((b) => b.teacherId === currentUser.uid);
  const effectiveBatches = currentUser.role === 'owner' ? batches : assignedBatches;
  const effectiveBatchIdSet = new Set(effectiveBatches.map((b) => b.id));
  const waMode = getWhatsAppShareModeSummary(institute);

  const knownUserIds = new Set(users.map((u) => u.uid));
  const enrollmentDerivedStudents: UserProfile[] = [];
  for (const enr of enrollments) {
    if (
      enr.status !== 'inactive' &&
      effectiveBatchIdSet.has(enr.batchId) &&
      !knownUserIds.has(enr.studentId)
    ) {
      knownUserIds.add(enr.studentId);
      enrollmentDerivedStudents.push({
        uid: enr.studentId,
        email: '',
        displayName: enr.studentName || enr.studentId,
        phone: '',
        role: 'student',
        notifyOnAbsence: true,
        notifyOnNotices: true,
      });
    }
  }
  const scopedUsers = [...users, ...enrollmentDerivedStudents];
  const students = scopedUsers.filter((u) => u.role === 'student');

  const parents = scopedUsers.filter((u) => u.role === 'parent');

  const [inspectedStudent, setInspectedStudent] = useState<UserProfile | null>(null);
  const [directorySearch, setDirectorySearch] = useState('');
  const [directoryBatchFilter, setDirectoryBatchFilter] = useState('all');
  const [directoryView, setDirectoryView] = useState<'students' | 'parents'>('students');

  // Teacher Add Student & Add Parent forms
  const [addMemberTab, setAddMemberTab] = useState<'student' | 'parent'>('student');
  const [admName, setAdmName] = useState('');
  const [admPhone, setAdmPhone] = useState('');
  const [admEmail, setAdmEmail] = useState('');
  const [admCourse, setAdmCourse] = useState('');
  const [admClassName, setAdmClassName] = useState('');
  const [admAddress, setAdmAddress] = useState('');
  const [admGender, setAdmGender] = useState<UserGender>('boy');
  const [admBatchId, setAdmBatchId] = useState(effectiveBatches[0]?.id || '');
  const [admParentName, setAdmParentName] = useState('');
  const [admParentPhone, setAdmParentPhone] = useState('');
  const [admParentEmail, setAdmParentEmail] = useState('');
  const [admitting, setAdmitting] = useState(false);

  const [parName, setParName] = useState('');
  const [parPhone, setParPhone] = useState('');
  const [parEmail, setParEmail] = useState('');
  const [parLinkedStudentIds, setParLinkedStudentIds] = useState<string[]>([]);
  const [creatingParent, setCreatingParent] = useState(false);
  const [linkingParent, setLinkingParent] = useState<UserProfile | null>(null);
  const [editingLinkedIds, setEditingLinkedIds] = useState<string[]>([]);
  const [savingParentLinks, setSavingParentLinks] = useState(false);
  const [issuingInviteUid, setIssuingInviteUid] = useState<string | null>(null);
  const [directoryToast, setDirectoryToast] = useState<{
    variant: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [lastCreatedRecord, setLastCreatedRecord] = useState<{
    role: 'student' | 'parent';
    memberCode: string;
    profile: UserProfile;
    linkedParentProfile?: UserProfile;
    inviteUrl?: string;
    tokenId?: string;
  } | null>(null);

  const [attBatchId, setAttBatchId] = useState(effectiveBatches[0]?.id || '');
  const [attDate, setAttDate] = useState(todayIso);
  const [attMap, setAttMap] = useState<Record<string, AttendanceStatus>>({});
  const [attReason, setAttReason] = useState('');
  const [attSaved, setAttSaved] = useState(false);
  const [attPeriod, setAttPeriod] = useState<AttendanceReportPeriod>('daily');
  const [selfAttNotice, setSelfAttNotice] = useState<string | null>(null);

  const [waConfirm, setWaConfirm] = useState<{
    student: UserProfile;
    recipient?: UserProfile;
    phone?: string;
    subject: string;
    message: string;
    url: string;
    channel: 'whatsapp' | 'sms';
    category: 'attendance' | 'general';
  } | null>(null);

  const [matBatchId, setMatBatchId] = useState(effectiveBatches[0]?.id || '');
  const [matTitle, setMatTitle] = useState('');
  const [matSubject, setMatSubject] = useState('Physics');
  const [matFormat, setMatFormat] = useState('PDF Notes');
  const [matSummary, setMatSummary] = useState('');
  const [matUrl, setMatUrl] = useState('');

  const [slotBatchId, setSlotBatchId] = useState(effectiveBatches[0]?.id || '');
  const [slotDay, setSlotDay] = useState('Monday');
  const [slotTime, setSlotTime] = useState('5:00 PM - 6:30 PM');
  const [slotRoom, setSlotRoom] = useState('Room 101');
  const [slotSubject, setSlotSubject] = useState('Physics');
  const [classNotice, setClassNotice] = useState<string | null>(null);

  const [dispatchPayload, setDispatchPayload] = useState<DispatchModalPayload | null>(null);
  const [absentQueue, setAbsentQueue] = useState<DispatchModalPayload[]>([]);
  const [absentQueueIdx, setAbsentQueueIdx] = useState(0);
  const [alertStatuses, setAlertStatuses] = useState<Record<string, AlertDispatchStatus>>(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem('acc_alert_statuses');
        return raw ? (JSON.parse(raw) as Record<string, AlertDispatchStatus>) : {};
      }
    } catch {
      // ignore storage failure
    }
    return {};
  });

  function updateAlertStatus(alertId: string, nextStatus: AlertDispatchStatus) {
    setAlertStatuses((prev) => {
      const updated = { ...prev, [alertId]: nextStatus };
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem('acc_alert_statuses', JSON.stringify(updated));
        }
      } catch {
        // ignore storage failure
      }
      return updated;
    });
  }

  async function handleAlertConfirmedLog(
    alert: SmartAlert,
    channel: 'whatsapp' | 'sms',
    finalMessage: string
  ) {
    if (!onLogIndividualWhatsApp) return;
    const stuUser =
      (alert.studentId ? scopedUsers.find((u) => u.uid === alert.studentId) : undefined) ||
      ({
        uid: alert.studentId || 'student_ref',
        email: '',
        displayName: alert.studentName || 'Student',
        phone: alert.parentPhone || '',
        role: 'student',
        notifyOnAbsence: true,
        notifyOnNotices: true,
      } as UserProfile);
    const parentUser =
      scopedUsers.find(
        (u) =>
          u.role === 'parent' &&
          ((u.linkedStudentIds || []).includes(stuUser.uid) ||
            (stuUser.linkedProfileUid && (u.linkedStudentIds || []).includes(stuUser.linkedProfileUid)))
      ) ||
      ({
        uid: `parent_${stuUser.uid}`,
        email: '',
        displayName: alert.parentName || `${stuUser.displayName}'s Parent`,
        phone: alert.parentPhone || stuUser.parentPhone || '',
        role: 'parent',
        notifyOnAbsence: true,
        notifyOnNotices: true,
      } as UserProfile);
    const msgCategory: 'attendance' | 'fee_overdue' | 'fee_late' | 'general' =
      alert.category === 'absence' || alert.category === 'late_arrival'
        ? 'attendance'
        : alert.category === 'late_fee'
          ? 'fee_late'
          : alert.category === 'overdue_fee' ||
              alert.category === 'pending_fee' ||
              alert.category === 'upcoming_due'
            ? 'fee_overdue'
            : 'general';
    await onLogIndividualWhatsApp({
      recipient: parentUser,
      student: stuUser,
      subject: alert.title,
      body: finalMessage,
      category: msgCategory,
      channel,
    });
  }

  const liveUpcomingCount = onlineClasses.filter(
    (c) =>
      (c.status === 'live' || c.status === 'scheduled') &&
      (currentUser.role === 'owner' ||
        effectiveBatchIdSet.has(c.batchId) ||
        c.teacherId === currentUser.uid)
  ).length;
  const activeExamsCount = tests.filter((t) => t.status !== 'closed').length;
  const attendanceAnalytics = useMemo(
    () => computeAttendanceAnalytics(attendance, batches, todayIso),
    [attendance, batches, todayIso]
  );
  const todayPresentCount = attendance.filter(
    (r) => r.sessionDate === todayIso && r.status === 'present'
  ).length;
  const todayAbsentCount = attendance.filter(
    (r) => r.sessionDate === todayIso && r.status === 'absent'
  ).length;
  const feeAnalytics = useMemo(
    () =>
      computeOwnerFeeDashboardMetrics({
        users: scopedUsers,
        fees,
        scope: 'all',
        todayIso,
      }),
    [scopedUsers, fees, todayIso]
  );

  const smartAlerts = useMemo(
    () =>
      buildSmartAlerts({
        role: 'teacher',
        user: currentUser,
        users: scopedUsers,
        batches: effectiveBatches,
        attendance,
        fees,
        exams: examResults,
        testAttempts,
        notices,
        progressReminders,
        currencyCode,
        dailyLateFee: institute.overdueDailyLateFee ?? 25,
        todayIso,
        instituteName: institute.name,
      }),
    [
      currentUser,
      scopedUsers,
      effectiveBatches,
      attendance,
      fees,
      examResults,
      testAttempts,
      notices,
      progressReminders,
      currencyCode,
      institute.overdueDailyLateFee,
      institute.name,
      todayIso,
    ]
  );

  const periodReportRows = useMemo(
    () =>
      computeAttendancePeriodReport(
        attendance.filter((r) => effectiveBatchIdSet.has(r.batchId)),
        attPeriod
      ),
    [attendance, effectiveBatchIdSet, attPeriod]
  );

  const myTeacherStats = useMemo(
    () => computeTeacherAttendanceStats(teacherAttendance, currentUser.uid),
    [teacherAttendance, currentUser.uid]
  );
  const myTodayCheckIn = teacherAttendance.find(
    (r) => r.teacherId === currentUser.uid && r.date === todayIso
  );

  async function handleTeacherSelfCheckIn(status: TeacherAttendanceStatus) {
    if (!onMarkTeacherAttendance) return;
    await onMarkTeacherAttendance({
      id: `tatt_${currentUser.uid}_${todayIso}`,
      instituteId: institute.id,
      teacherId: currentUser.uid,
      teacherName: currentUser.displayName,
      date: todayIso,
      status,
      checkInTime: new Date().toTimeString().slice(0, 5),
      markedBy: currentUser.uid,
      notes: 'Self check-in via Teacher Portal',
    });
    setSelfAttNotice(`Your faculty attendance for ${todayIso} is marked as ${status.replace('_', ' ')}.`);
  }

  async function handleSaveRollCall() {
    const bId = attBatchId || effectiveBatches[0]?.id;
    if (!bId) return;
    const batchEnrolled = enrollments.filter(
      (e) => e.batchId === bId && e.status === 'active'
    );
    const list =
      batchEnrolled.length > 0
        ? batchEnrolled.map((e) => ({
            uid: e.studentId,
            name:
              e.studentName ||
              scopedUsers.find((u) => u.uid === e.studentId)?.displayName ||
              e.studentId,
          }))
        : students.map((s) => ({ uid: s.uid, name: s.displayName }));

    if (list.length === 0) return;

    const entries: Array<Omit<AttendanceRecord, 'createdAt' | 'updatedAt'>> = list.map(
      (stu) => {
        const existingRec = attendance.find(
          (a) => a.batchId === bId && a.studentId === stu.uid && a.sessionDate === attDate
        );
        return {
          id: `att_${bId}_${attDate}_${stu.uid}`,
          instituteId: institute.id,
          batchId: bId,
          studentId: stu.uid,
          studentName: stu.name,
          sessionDate: attDate,
          status: attMap[stu.uid] ?? existingRec?.status ?? 'present',
          method: 'manual',
          markedBy: currentUser.uid,
          markedByName: currentUser.displayName,
        };
      }
    );
    await onMarkAttendanceBulk(entries, attReason.trim() || undefined);
    setAttReason('');
    setAttSaved(true);

    const absentEntries = entries.filter((e) => e.status === 'absent');
    if (absentEntries.length > 0) {
      const batchName = effectiveBatches.find((b) => b.id === bId)?.name || 'Batch';
      const queueItems: DispatchModalPayload[] = absentEntries.map((absentEntry) => {
        const stuUser = scopedUsers.find((u) => u.uid === absentEntry.studentId);
        const linkedParent = scopedUsers.find(
          (u) =>
            u.role === 'parent' &&
            ((u.linkedStudentIds || []).includes(absentEntry.studentId) ||
              (stuUser?.linkedProfileUid && (u.linkedStudentIds || []).includes(stuUser.linkedProfileUid)))
        );
        const msg = buildAbsenceWhatsAppText({
          instituteName: institute.name,
          studentName: absentEntry.studentName || absentEntry.studentId,
          batchName,
          sessionDate: attDate,
        });
        const alertId = `abs_${absentEntry.id}`;
        updateAlertStatus(alertId, 'message_prepared');
        return {
          alertId,
          categoryLabel: 'Absent Alert · Message Prepared',
          categoryTone: 'urgent',
          studentName: absentEntry.studentName || absentEntry.studentId,
          studentCode: stuUser ? resolveStudentAdmissionId(stuUser) : undefined,
          batchName,
          parentName: linkedParent?.displayName,
          parentRelationship: linkedParent?.relationship,
          recipientPhone: linkedParent?.phone || stuUser?.parentPhone || stuUser?.phone,
          defaultMessage: msg,
          isDemoData: Boolean(stuUser?.isTestAccount),
          onLogConfirmed: onLogIndividualWhatsApp
            ? async (ch, finalMsg) => {
                await onLogIndividualWhatsApp({
                  recipient: linkedParent || stuUser || currentUser,
                  student: stuUser || currentUser,
                  subject: `Absent Alert: ${absentEntry.studentName}`,
                  body: finalMsg,
                  category: 'attendance',
                  channel: ch,
                });
              }
            : undefined,
        };
      });
      setAbsentQueue(queueItems);
      setAbsentQueueIdx(0);
      setDispatchPayload(queueItems[0]);
    }

    setTimeout(() => setAttSaved(false), 3000);
  }

  async function handleAddMaterial(e: FormEvent) {
    e.preventDefault();
    const bId = matBatchId || effectiveBatches[0]?.id;
    if (!bId || !matTitle.trim()) return;
    const batch = effectiveBatches.find((b) => b.id === bId);
    await onCreateMaterial({
      id: `mat_${Date.now()}`,
      instituteId: institute.id,
      batchId: bId,
      batchName: batch?.name,
      title: matTitle.trim(),
      subject: matSubject.trim() || batch?.subject || 'General',
      format: matFormat,
      summary: matSummary.trim() || 'Study handout uploaded by teacher.',
      resourceUrl: matUrl.trim() || undefined,
      uploadedBy: currentUser.uid,
      uploadedByName: currentUser.displayName,
    });
    setMatTitle('');
    setMatSummary('');
    setMatUrl('');
    setClassNotice('Study material published to batch.');
  }

  async function handleAddTimetableSlot(e: FormEvent) {
    e.preventDefault();
    const bId = slotBatchId || effectiveBatches[0]?.id;
    if (!bId) return;
    await onCreateTimetableSlot({
      id: `slot_${Date.now()}`,
      instituteId: institute.id,
      batchId: bId,
      subject: slotSubject.trim(),
      dayOfWeek: slotDay,
      timeRange: slotTime.trim(),
      room: slotRoom.trim(),
      teacherId: currentUser.uid,
      teacherName: currentUser.displayName,
    });
    setClassNotice('Timetable slot saved.');
  }

  function resolveStudentParentPhone(studentId: string): string | undefined {
    const stu = scopedUsers.find((u) => u.uid === studentId);
    const linkedParent = scopedUsers.find(
      (u) => u.role === 'parent' && Boolean(u.phone) && (u.linkedStudentIds || []).includes(studentId)
    );
    return linkedParent?.phone || stu?.parentPhone || stu?.phone;
  }

  const activeRollBatch = effectiveBatches.find(
    (b) => b.id === (attBatchId || effectiveBatches[0]?.id)
  );
  const activeRollEnrolled = enrollments.filter(
    (e) => e.batchId === (attBatchId || effectiveBatches[0]?.id) && e.status === 'active'
  );
  const rollCallStudents =
    activeRollEnrolled.length > 0
      ? activeRollEnrolled.map((e) => ({
          uid: e.studentId,
          name:
            e.studentName ||
            scopedUsers.find((u) => u.uid === e.studentId)?.displayName ||
            e.studentId,
          profile: scopedUsers.find((u) => u.uid === e.studentId),
          phone: resolveStudentParentPhone(e.studentId),
          isTestAccount: Boolean(scopedUsers.find((u) => u.uid === e.studentId)?.isTestAccount),
        }))
      : students.map((s) => ({
          uid: s.uid,
          name: s.displayName,
          profile: s,
          phone: resolveStudentParentPhone(s.uid),
          isTestAccount: Boolean(s.isTestAccount),
        }));

  const nextAdmissionIdPreview = useMemo(
    () => generateNextAdmissionId({ existingUsers: users, existingInvites: invites }).admissionId,
    [users, invites]
  );
  const nextParentIdPreview = useMemo(
    () => generateNextParentId({ existingUsers: users, existingInvites: invites }).parentId,
    [users, invites]
  );

  function resolveMemberInviteStatus(member: UserProfile) {
    const backend =
      invitationStatuses[member.uid] ||
      (member.linkedProfileUid ? invitationStatuses[member.linkedProfileUid] : undefined);
    return backend?.invitationStatus || member.invitationStatus || (member.accountActivated ? 'activated' : 'pending');
  }

  async function handleTeacherAdmitStudent(e: FormEvent) {
    e.preventDefault();
    if (!onCreateStudentAdmission || !admName.trim() || !admPhone.trim()) return;
    setAdmitting(true);
    setDirectoryToast(null);
    try {
      const created = await onCreateStudentAdmission({
        displayName: admName.trim(),
        phone: admPhone.trim(),
        studentEmail: admEmail.trim() || undefined,
        course: admCourse.trim() || undefined,
        className: admClassName.trim() || undefined,
        address: admAddress.trim() || undefined,
        gender: admGender,
        batchId: admBatchId || undefined,
        parentName: admParentName.trim() || undefined,
        parentPhone: admParentPhone.trim() || undefined,
        parentEmail: admParentEmail.trim() || undefined,
      });
      setLastCreatedRecord({
        role: 'student',
        memberCode: created.admissionId,
        profile: created.studentProfile,
        linkedParentProfile: created.linkedParentProfile,
        inviteUrl: created.inviteUrl,
        tokenId: created.tokenId,
      });
      setAdmName('');
      setAdmPhone('');
      setAdmEmail('');
      setAdmCourse('');
      setAdmClassName('');
      setAdmAddress('');
      setAdmParentName('');
      setAdmParentPhone('');
      setAdmParentEmail('');
      setDirectoryToast({
        variant: 'success',
        message: `Student ${created.studentProfile.displayName} (${created.admissionId}) added${created.linkedParentProfile ? ` and linked with parent ${created.linkedParentProfile.displayName}` : ''}.`,
      });
    } catch (err) {
      setDirectoryToast({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Unable to add student right now.',
      });
    } finally {
      setAdmitting(false);
    }
  }

  async function handleTeacherCreateParent(e: FormEvent) {
    e.preventDefault();
    if (!onCreateParentAccount || !parName.trim() || !parPhone.trim() || parLinkedStudentIds.length === 0) return;
    setCreatingParent(true);
    setDirectoryToast(null);
    try {
      const created = await onCreateParentAccount({
        displayName: parName.trim(),
        phone: parPhone.trim(),
        email: parEmail.trim() || undefined,
        linkedStudentIds: parLinkedStudentIds,
      });
      setLastCreatedRecord({
        role: 'parent',
        memberCode: created.parentId,
        profile: created.parentProfile,
        inviteUrl: created.inviteUrl,
        tokenId: created.tokenId,
      });
      setParName('');
      setParPhone('');
      setParEmail('');
      setParLinkedStudentIds([]);
      setDirectoryToast({
        variant: 'success',
        message: `Parent ${created.parentProfile.displayName} (${created.parentId}) created and linked to selected student(s).`,
      });
    } catch (err) {
      setDirectoryToast({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Unable to create parent account.',
      });
    } finally {
      setCreatingParent(false);
    }
  }

  async function handleTeacherSendInvite(member: UserProfile, channel: 'whatsapp' | 'sms', preIssued?: { inviteUrl?: string; tokenId?: string; memberCode?: string }) {
    if (member.role !== 'student' && member.role !== 'parent') {
      return;
    }
    if (!member.phone || sanitizePhoneForWhatsApp(member.phone).length < 10) {
      setDirectoryToast({
        variant: 'error',
        message: `Add a valid 10-digit mobile number for ${member.displayName} before sending an invite.`,
      });
      return;
    }
    setIssuingInviteUid(member.uid);
    try {
      let inviteUrl = preIssued?.inviteUrl;
      let tokenId = preIssued?.tokenId;
      let memberCode = preIssued?.memberCode || resolveUserMemberCode(member) || member.uid;
      if (!inviteUrl && onIssueRoleInvitation) {
        const issued = await onIssueRoleInvitation(member);
        inviteUrl = issued.inviteUrl;
        tokenId = issued.tokenId;
        memberCode = issued.memberCode || memberCode;
      }
      const message = buildRoleWhatsAppInvitationMessage({
        instituteName: institute.name,
        recipientName: member.displayName,
        role: member.role,
        memberCode,
        registeredMobile: member.phone,
        inviteUrl: inviteUrl || window.location.origin,
      });
      const dispatchRes =
        channel === 'sms'
          ? launchNativeSmsApp(member.phone, message)
          : launchWhatsAppChat(member.phone, message);
      if (!dispatchRes.launched) {
        setDirectoryToast({
          variant: 'error',
          message: dispatchRes.error || `Unable to open ${channel === 'sms' ? 'Normal SMS' : 'WhatsApp'} for ${member.displayName}.`,
        });
        return;
      }
      if (onMarkInvitationSent) {
        await onMarkInvitationSent(member, tokenId);
      }
      if (onLogIndividualWhatsApp) {
        const linkedStudent =
          member.role === 'parent'
            ? students.find((s) => (member.linkedStudentIds || []).includes(s.uid)) || member
            : member;
        await onLogIndividualWhatsApp({
          recipient: member,
          student: linkedStudent,
          subject: `${member.role === 'parent' ? 'Parent' : 'Student'} Portal Invite · ${memberCode}`,
          body: message,
          category: 'general',
          channel,
        });
      }
      setDirectoryToast({
        variant: 'success',
        message: `Opened ${channel === 'sms' ? 'Normal SMS' : 'WhatsApp'} invite for ${member.displayName} (${memberCode}).`,
      });
    } catch (err) {
      setDirectoryToast({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Unable to send portal invite.',
      });
    } finally {
      setIssuingInviteUid(null);
    }
  }

  async function handleSaveParentChildLinks() {
    if (!linkingParent || !onUpdateParentChildren) return;
    setSavingParentLinks(true);
    try {
      await onUpdateParentChildren({
        parent: linkingParent,
        linkedStudentIds: editingLinkedIds,
      });
      setDirectoryToast({
        variant: 'success',
        message: `Updated linked children (${editingLinkedIds.length}) for ${linkingParent.displayName}.`,
      });
      setLinkingParent(null);
    } catch (err) {
      setDirectoryToast({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Failed to update parent-child links.',
      });
    } finally {
      setSavingParentLinks(false);
    }
  }

  const filteredDirectory = students.filter((stu) => {
    if (directoryBatchFilter !== 'all') {
      const inBatch = enrollments.some(
        (e) => e.studentId === stu.uid && e.batchId === directoryBatchFilter && e.status === 'active'
      );
      if (!inBatch) return false;
    }
    if (!directorySearch.trim()) return true;
    const q = directorySearch.trim().toLowerCase();
    return (
      stu.displayName.toLowerCase().includes(q) ||
      stu.email.toLowerCase().includes(q) ||
      (stu.phone || '').toLowerCase().includes(q) ||
      (resolveStudentAdmissionId(stu) || '').toLowerCase().includes(q)
    );
  });

  const filteredParents = parents.filter((par) => {
    if (!directorySearch.trim()) return true;
    const q = directorySearch.trim().toLowerCase();
    return (
      par.displayName.toLowerCase().includes(q) ||
      par.email.toLowerCase().includes(q) ||
      (par.phone || '').toLowerCase().includes(q) ||
      (resolveUserMemberCode(par) || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <ConfirmDialog
        open={Boolean(waConfirm)}
        title={`Confirm ${waConfirm?.channel === 'sms' ? 'Normal SMS' : 'WhatsApp'} to ${waConfirm?.student.displayName || 'Recipient'}`}
        description={
          waConfirm
            ? `Send individual ${waConfirm.channel === 'sms' ? 'Normal SMS' : 'WhatsApp message'} (${waConfirm.phone ? formatIndianPhoneDisplay(waConfirm.phone) : 'manual contact'}):\n\n"${waConfirm.message}"`
            : ''
        }
        confirmLabel={waConfirm?.channel === 'sms' ? 'Send SMS & Confirm' : 'Send WhatsApp & Confirm'}
        onCancel={() => setWaConfirm(null)}
        onConfirm={() => {
          const item = waConfirm;
          setWaConfirm(null);
          if (!item) return;
          if (onLogIndividualWhatsApp) {
            void onLogIndividualWhatsApp({
              recipient: item.recipient || item.student,
              student: item.student,
              subject: item.subject,
              body: item.message,
              category: item.category,
              channel: item.channel,
            });
          }
          if (item.channel === 'sms') {
            launchNativeSmsApp(item.phone, item.message);
          } else {
            launchWhatsAppChat(item.phone, item.message);
          }
        }}
      />

      <MessageDispatchModal
        open={Boolean(dispatchPayload)}
        payload={dispatchPayload}
        status={dispatchPayload?.alertId ? alertStatuses[dispatchPayload.alertId] : 'message_prepared'}
        onStatusChange={updateAlertStatus}
        queuePosition={
          absentQueue.length > 1
            ? { current: absentQueueIdx + 1, total: absentQueue.length }
            : null
        }
        onClose={() => {
          if (absentQueue.length > 0 && absentQueueIdx + 1 < absentQueue.length) {
            const nextIdx = absentQueueIdx + 1;
            setAbsentQueueIdx(nextIdx);
            setDispatchPayload(absentQueue[nextIdx]);
          } else {
            setAbsentQueue([]);
            setAbsentQueueIdx(0);
            setDispatchPayload(null);
          }
        }}
      />

      {linkingParent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={`Link children for ${linkingParent.displayName}`}
        >
          <div className="surface-card w-full max-w-lg p-6 space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div>
                <p className="text-xs uppercase tracking-wider font-semibold text-[#1D4ED8]">
                  Parent Child Linking
                </p>
                <h3 className="font-display text-lg font-bold text-[#0F172A]">
                  {linkingParent.displayName} ({resolveUserMemberCode(linkingParent) || 'Parent'})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLinkingParent(null)}
                className="p-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                aria-label="Close parent linking modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {students.map((s) => {
                const checked = editingLinkedIds.includes(s.uid) || (s.linkedProfileUid ? editingLinkedIds.includes(s.linkedProfileUid) : false);
                const aid = resolveStudentAdmissionId(s);
                return (
                  <label
                    key={s.uid}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs cursor-pointer ${
                      checked ? 'bg-[#EFF6FF] border-[#93C5FD] text-[#1E3A8A] font-semibold' : 'bg-white border-[#E2E8F0] text-[#334155]'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setEditingLinkedIds((prev) =>
                            e.target.checked
                              ? Array.from(new Set([...prev, s.uid]))
                              : prev.filter((id) => id !== s.uid && id !== s.linkedProfileUid)
                          );
                        }}
                        className="rounded border-[#CBD5E1] text-[#1D4ED8]"
                      />
                      <span>{s.displayName} {aid ? `(${aid})` : ''}</span>
                    </span>
                    <span className="text-[11px] text-[#64748B] font-mono-tabular">{s.phone || '—'}</span>
                  </label>
                );
              })}
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setLinkingParent(null)}
                className="min-h-[38px] px-4 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#475569] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingParentLinks}
                onClick={() => void handleSaveParentChildLinks()}
                className="min-h-[38px] px-4 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold hover:bg-[#1E40AF] disabled:opacity-60 cursor-pointer"
              >
                {savingParentLinks ? 'Saving Links...' : 'Save Linked Children'}
              </button>
            </div>
          </div>
        </div>
      )}

      <StudentProfileModal
        open={Boolean(inspectedStudent)}
        student={inspectedStudent}
        institute={institute}
        users={scopedUsers}
        batches={batches}
        enrollments={enrollments}
        attendance={attendance}
        fees={fees}
        exams={examResults}
        testAttempts={testAttempts}
        assessments={performanceAssessments}
        onClose={() => setInspectedStudent(null)}
        onLogIndividualWhatsApp={onLogIndividualWhatsApp}
      />

      <SectionHeader
        eyebrow={`Teacher Portal · ${institute.name}`}
        title={`Welcome, ${currentUser.displayName}`}
        description={`Teaching ${effectiveBatches.length} batch(es) with ${students.length} students.`}
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigateTab('exams')}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold hover:bg-[#1E40AF] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shadow-xs"
            >
              <Award className="w-3.5 h-3.5" />
              <span>Exams &amp; Marks</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('attendance')}
              className="min-h-[40px] px-4 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <CalendarCheck2 className="w-3.5 h-3.5 text-[#1D4ED8]" />
              <span>Mark Attendance</span>
            </button>
          </>
        }
      />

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
            portalLabel="Teacher Portal"
            greeting={`Welcome, ${currentUser.displayName}`}
            subtitle={`${effectiveBatches.length} assigned batch${effectiveBatches.length === 1 ? '' : 'es'} · ${students.length} students · AY ${institute.academicYear || '2026-2027'}`}
          />

          <SmartAlertsFeed
            alerts={smartAlerts}
            title="Class, Absent & Fee Alerts"
            compact
            onSelectTab={onNavigateTab}
            onOpenDispatch={(payload) => setDispatchPayload(payload)}
            onLogConfirmed={onLogIndividualWhatsApp ? handleAlertConfirmedLog : undefined}
            onInspectStudent={(sid) => {
              const stu = scopedUsers.find((u) => u.uid === sid);
              if (stu) setInspectedStudent(stu);
            }}
          />

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Total Students"
              value={students.length}
              sublabel={`${parents.length} linked parents`}
              icon={GraduationCap}
              tone="blue"
              onClick={() => onNavigateTab('directory')}
            />
            <StatCard
              label="My Batches"
              value={effectiveBatches.length}
              sublabel={`${liveUpcomingCount} live/scheduled classes`}
              icon={Users}
              tone="blue"
              onClick={() => onNavigateTab('classes')}
            />
            <StatCard
              label="Present / Absent Today"
              value={`${todayPresentCount} / ${todayAbsentCount}`}
              sublabel={`Today (${todayIso}) · Overall ${attendanceAnalytics.overallRate}% · My rate ${myTeacherStats.totalDays > 0 ? `${myTeacherStats.attendanceRate}%` : '—'}`}
              icon={CalendarCheck2}
              tone={todayAbsentCount > 0 ? 'amber' : 'emerald'}
              onClick={() => onNavigateTab('attendance')}
            />
            <StatCard
              label="Pending & Overdue Fee"
              value={formatCurrency(feeAnalytics.scoped.pendingFeeAmount + feeAnalytics.scoped.overdueFeeAmount, currencyCode)}
              sublabel={`${feeAnalytics.scoped.pendingStudentsCount} pending · ${feeAnalytics.scoped.overdueStudentsCount} overdue`}
              icon={IndianRupee}
              tone={feeAnalytics.scoped.overdueStudentsCount > 0 ? 'rose' : 'amber'}
              onClick={() => onNavigateTab('fees')}
            />
          </div>

          <AlertsWorkspacePanel
            title="Absent Alerts & Pending / Overdue Fee Alerts"
            institute={institute}
            alerts={smartAlerts}
            fees={fees}
            users={scopedUsers}
            alertStatuses={alertStatuses}
            onUpdateAlertStatus={updateAlertStatus}
            onOpenDispatch={(payload) => setDispatchPayload(payload)}
            onLogConfirmed={onLogIndividualWhatsApp ? handleAlertConfirmedLog : undefined}
            onInspectStudent={(sid) => {
              const stu = scopedUsers.find((u) => u.uid === sid);
              if (stu) setInspectedStudent(stu);
            }}
            onQuickRecordFeePayment={() => onNavigateTab('fees')}
            compact
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-6">
              <RecentMessagesCard
                title="Recent Messages"
                subtitle="Click any SMS or WhatsApp alert to view full details."
                maxItems={4}
                showFilterTabs={false}
                communications={communications}
                messageLogs={messageLogs}
                senderFallbackName={currentUser.displayName}
                senderFallbackRole="teacher"
              />
            </div>

            <section className="lg:col-span-6 surface-card p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#1D4ED8]" />
                  <span>Student Performance Summary ({activeExamsCount} Active Tests)</span>
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateTab('performance')}
                  className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                >
                  Open Progress →
                </button>
              </div>
              {examResults.length === 0 ? (
                <p className="text-xs text-[#64748B]">Publish exam marks in Exams &amp; Marks to view summary.</p>
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {examResults.slice(0, 4).map((ex) => {
                    const pct = Math.round((ex.score / Math.max(1, ex.maxScore)) * 100);
                    return (
                      <div key={ex.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-[#0F172A] truncate">
                            {ex.studentName || ex.studentId}
                          </p>
                          <p className="text-[#64748B] truncate">
                            {ex.subject} · {ex.examTitle}
                          </p>
                        </div>
                        <span className="font-mono-tabular font-bold text-[#1D4ED8] shrink-0">
                          {pct}% ({ex.grade})
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-5 surface-card p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-[#1D4ED8]" />
                  <span>Today&apos;s Teaching Schedule</span>
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateTab('live_classes')}
                  className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                >
                  Online Classes →
                </button>
              </div>
              {timetable.length === 0 ? (
                <EmptyState
                  icon={CalendarClock}
                  title="No timetable slots yet"
                  description="Add lecture time slots in Batches & Schedule to view your weekly timetable."
                  action={{ label: 'Add Schedule', onClick: () => onNavigateTab('classes') }}
                />
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {timetable.slice(0, 6).map((slot) => (
                    <div key={slot.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between text-xs">
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A]">{slot.subject}</p>
                        <p className="text-[#64748B]">
                          {slot.dayOfWeek} · {slot.room}
                        </p>
                      </div>
                      <span className="font-mono-tabular font-semibold text-[#1D4ED8] shrink-0">
                        {slot.timeRange}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="lg:col-span-7 surface-card p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#1D4ED8]" />
                  <span>My Assigned Batches</span>
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateTab('directory')}
                  className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                >
                  Student Directory →
                </button>
              </div>
              {effectiveBatches.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="No batches assigned yet"
                  description="Batches are created and assigned by the Institute Owner. Contact the Owner to assign a batch to your account."
                />
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {effectiveBatches.map((b) => {
                    const count = enrollments.filter(
                      (e) => e.batchId === b.id && e.status === 'active'
                    ).length;
                    return (
                      <div key={b.id} className="py-3.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-[#0F172A]">{b.name}</p>
                          <p className="text-xs text-[#64748B]">
                            {b.subject} · {b.schedule} · {b.room} · {count} students
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setAttBatchId(b.id);
                              onNavigateTab('attendance');
                            }}
                            className="min-h-[36px] px-3 py-1 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] cursor-pointer whitespace-nowrap"
                          >
                            Mark Attendance
                          </button>
                          <button
                            type="button"
                            onClick={() => onNavigateTab('exams')}
                            className="min-h-[36px] px-3 py-1 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap"
                          >
                            Exams &amp; Marks
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {activeTab === 'directory' && (
        <div className="space-y-6">
          {directoryToast && (
            <ToastBanner
              variant={directoryToast.variant}
              message={directoryToast.message}
              onDismiss={() => setDirectoryToast(null)}
            />
          )}

          {(onCreateStudentAdmission || onCreateParentAccount) && (
            <section className="surface-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-[#1D4ED8]" />
                    <span>Add Student &amp; Parent Accounts</span>
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Admit students with auto-linked parent accounts or create &amp; link separate parent logins.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-md bg-[#EFF6FF] border border-[#BFDBFE] font-mono-tabular text-xs font-bold text-[#1D4ED8]">
                  Next ID: {addMemberTab === 'parent' ? nextParentIdPreview : nextAdmissionIdPreview}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Add member role">
                {onCreateStudentAdmission && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={addMemberTab === 'student'}
                    onClick={() => setAddMemberTab('student')}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      addMemberTab === 'student'
                        ? 'bg-[#1D4ED8] text-white'
                        : 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    + Add Student
                  </button>
                )}
                {onCreateParentAccount && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={addMemberTab === 'parent'}
                    onClick={() => setAddMemberTab('parent')}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      addMemberTab === 'parent'
                        ? 'bg-[#1D4ED8] text-white'
                        : 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    + Add Parent
                  </button>
                )}
              </div>

              {lastCreatedRecord && (
                <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5 text-xs">
                    <p className="font-bold text-[#15803D] capitalize">
                      {lastCreatedRecord.role} Added · ID: {lastCreatedRecord.memberCode}
                    </p>
                    <p className="text-[#166534]">
                      {lastCreatedRecord.profile.displayName} ({lastCreatedRecord.profile.phone})
                      {lastCreatedRecord.linkedParentProfile
                        ? ` · Linked Parent: ${lastCreatedRecord.linkedParentProfile.displayName} (${resolveUserMemberCode(lastCreatedRecord.linkedParentProfile) || lastCreatedRecord.linkedParentProfile.phone})`
                        : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={issuingInviteUid === lastCreatedRecord.profile.uid}
                      onClick={() =>
                        void handleTeacherSendInvite(lastCreatedRecord.profile, 'whatsapp', {
                          inviteUrl: lastCreatedRecord.inviteUrl,
                          tokenId: lastCreatedRecord.tokenId,
                          memberCode: lastCreatedRecord.memberCode,
                        })
                      }
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#16A34A] text-white text-xs font-semibold hover:bg-[#15803D] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp Invite</span>
                    </button>
                    <button
                      type="button"
                      disabled={issuingInviteUid === lastCreatedRecord.profile.uid}
                      onClick={() =>
                        void handleTeacherSendInvite(lastCreatedRecord.profile, 'sms', {
                          inviteUrl: lastCreatedRecord.inviteUrl,
                          tokenId: lastCreatedRecord.tokenId,
                          memberCode: lastCreatedRecord.memberCode,
                        })
                      }
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#BFDBFE] bg-white text-[#1D4ED8] text-xs font-semibold hover:bg-[#EFF6FF] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Normal SMS Invite</span>
                    </button>
                    {lastCreatedRecord.linkedParentProfile && (
                      <>
                        <button
                          type="button"
                          disabled={issuingInviteUid === lastCreatedRecord.linkedParentProfile.uid}
                          onClick={() =>
                            void handleTeacherSendInvite(lastCreatedRecord.linkedParentProfile!, 'whatsapp')
                          }
                          className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#BBF7D0] bg-white text-[#15803D] text-xs font-semibold hover:bg-[#DCFCE7] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp Parent Invite</span>
                        </button>
                        <button
                          type="button"
                          disabled={issuingInviteUid === lastCreatedRecord.linkedParentProfile.uid}
                          onClick={() =>
                            void handleTeacherSendInvite(lastCreatedRecord.linkedParentProfile!, 'sms')
                          }
                          className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#BFDBFE] bg-white text-[#1D4ED8] text-xs font-semibold hover:bg-[#EFF6FF] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Normal SMS Parent Invite</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}

              {addMemberTab === 'student' && onCreateStudentAdmission && (
                <form onSubmit={(e) => void handleTeacherAdmitStudent(e)} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Student Full Name *"
                    value={admName}
                    onChange={(e) => setAdmName(e.target.value)}
                    className="min-h-[40px] input-field px-3 py-1.5 text-sm"
                  />
                  <input
                    type="tel"
                    required
                    placeholder="Student Mobile (10-digit) *"
                    value={admPhone}
                    onChange={(e) => setAdmPhone(e.target.value)}
                    className="min-h-[40px] input-field px-3 py-1.5 text-sm font-mono-tabular"
                  />
                  <input
                    type="email"
                    placeholder="Student Email (optional)"
                    value={admEmail}
                    onChange={(e) => setAdmEmail(e.target.value)}
                    className="min-h-[40px] input-field px-3 py-1.5 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Course / Class"
                    value={admCourse}
                    onChange={(e) => setAdmCourse(e.target.value)}
                    className="min-h-[40px] input-field px-3 py-1.5 text-sm"
                  />
                  <select
                    aria-label="Student gender"
                    value={admGender}
                    onChange={(e) => setAdmGender(e.target.value as UserGender)}
                    className="min-h-[40px] input-field px-3 py-1.5 text-sm"
                  >
                    <option value="boy">Gender: Boy</option>
                    <option value="girl">Gender: Girl</option>
                    <option value="other">Gender: Other</option>
                  </select>
                  <select
                    aria-label="Assign student to batch"
                    value={admBatchId}
                    onChange={(e) => setAdmBatchId(e.target.value)}
                    className="min-h-[40px] input-field px-3 py-1.5 text-sm"
                  >
                    <option value="">Assign Batch (Optional)</option>
                    {effectiveBatches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.subject})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Parent Name (auto-links Parent)"
                    value={admParentName}
                    onChange={(e) => setAdmParentName(e.target.value)}
                    className="min-h-[40px] input-field px-3 py-1.5 text-sm"
                  />
                  <input
                    type="tel"
                    placeholder="Parent Mobile (auto-links Parent)"
                    value={admParentPhone}
                    onChange={(e) => setAdmParentPhone(e.target.value)}
                    className="min-h-[40px] input-field px-3 py-1.5 text-sm font-mono-tabular"
                  />
                  <input
                    type="email"
                    placeholder="Parent Email (optional)"
                    value={admParentEmail}
                    onChange={(e) => setAdmParentEmail(e.target.value)}
                    className="min-h-[40px] input-field px-3 py-1.5 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Class / Standard (optional)"
                    value={admClassName}
                    onChange={(e) => setAdmClassName(e.target.value)}
                    className="min-h-[40px] input-field px-3 py-1.5 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Home Address (optional)"
                    value={admAddress}
                    onChange={(e) => setAdmAddress(e.target.value)}
                    className="min-h-[40px] input-field px-3 py-1.5 text-sm sm:col-span-2"
                  />
                  <button
                    type="submit"
                    disabled={admitting}
                    className="sm:col-span-2 lg:col-span-4 min-h-[40px] px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold hover:bg-[#1E40AF] disabled:opacity-60 cursor-pointer"
                  >
                    {admitting ? 'Saving Student & Parent Link...' : `Add Student & Save (${nextAdmissionIdPreview})`}
                  </button>
                </form>
              )}

              {addMemberTab === 'parent' && onCreateParentAccount && (
                <form onSubmit={(e) => void handleTeacherCreateParent(e)} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      required
                      placeholder="Parent Full Name *"
                      value={parName}
                      onChange={(e) => setParName(e.target.value)}
                      className="min-h-[40px] input-field px-3 py-1.5 text-sm"
                    />
                    <input
                      type="tel"
                      required
                      placeholder="Parent Mobile (10-digit) *"
                      value={parPhone}
                      onChange={(e) => setParPhone(e.target.value)}
                      className="min-h-[40px] input-field px-3 py-1.5 text-sm font-mono-tabular"
                    />
                    <input
                      type="email"
                      placeholder="Parent Email (optional)"
                      value={parEmail}
                      onChange={(e) => setParEmail(e.target.value)}
                      className="min-h-[40px] input-field px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div className="surface-inset p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#0F172A]">
                        Link Children ({parLinkedStudentIds.length} selected) *
                      </p>
                      <span className="text-[11px] text-[#64748B]">
                        Select registered student(s) to link in database
                      </span>
                    </div>
                    {students.length === 0 ? (
                      <p className="text-xs text-[#64748B]">Add a student first so you can link their parent account.</p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-40 overflow-y-auto pr-1">
                        {students.map((s) => {
                          const checked = parLinkedStudentIds.includes(s.uid);
                          const aid = resolveStudentAdmissionId(s);
                          return (
                            <label
                              key={s.uid}
                              className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer ${
                                checked
                                  ? 'bg-[#EFF6FF] border-[#93C5FD] text-[#1E3A8A] font-semibold'
                                  : 'bg-white border-[#E2E8F0] text-[#334155]'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  setParLinkedStudentIds((prev) =>
                                    e.target.checked
                                      ? [...prev, s.uid]
                                      : prev.filter((id) => id !== s.uid)
                                  );
                                }}
                                className="rounded border-[#CBD5E1] text-[#1D4ED8]"
                              />
                              <span className="truncate">
                                {s.displayName} {aid ? `(${aid})` : ''}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={creatingParent || parLinkedStudentIds.length === 0}
                    className="w-full min-h-[40px] px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold hover:bg-[#1E40AF] disabled:opacity-60 cursor-pointer"
                  >
                    {creatingParent ? 'Saving Parent & Linking...' : `Add Parent & Link Student (${nextParentIdPreview})`}
                  </button>
                </form>
              )}
            </section>
          )}

          <section className="surface-card overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#1D4ED8]" />
                  <span>
                    {directoryView === 'parents'
                      ? `Linked Parents (${filteredParents.length})`
                      : `My Students (${filteredDirectory.length})`}
                  </span>
                </h2>
                <p className="text-xs text-[#64748B]">
                  View student profiles, manage parent links, and send separate WhatsApp or Normal SMS messages.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5">
                  <button
                    type="button"
                    onClick={() => setDirectoryView('students')}
                    className={`min-h-[32px] px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                      directoryView === 'students' ? 'bg-[#1D4ED8] text-white' : 'text-[#475569]'
                    }`}
                  >
                    Students ({filteredDirectory.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDirectoryView('parents')}
                    className={`min-h-[32px] px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                      directoryView === 'parents' ? 'bg-[#1D4ED8] text-white' : 'text-[#475569]'
                    }`}
                  >
                    Parents ({filteredParents.length})
                  </button>
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    placeholder="Search name, ID, mobile..."
                    value={directorySearch}
                    onChange={(e) => setDirectorySearch(e.target.value)}
                    className="min-h-[38px] input-field pl-8 pr-3 text-xs w-48"
                  />
                </div>
                {directoryView === 'students' && (
                  <select
                    aria-label="Filter students by batch"
                    value={directoryBatchFilter}
                    onChange={(e) => setDirectoryBatchFilter(e.target.value)}
                    className="min-h-[38px] input-field px-3 text-xs"
                  >
                    <option value="all">All Assigned Batches</option>
                    {effectiveBatches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {directoryView === 'students' ? (
              filteredDirectory.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="No students found"
                  description="Add a student above or assign students to your batches."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                        <th className="py-3 px-6 font-semibold">Student</th>
                        <th className="py-3 px-4 font-semibold">Batches &amp; Linked Parent</th>
                        <th className="py-3 px-4 font-semibold">Attendance</th>
                        <th className="py-3 px-6 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {filteredDirectory.map((stu) => {
                        const stats = computeStudentAttendanceStats(stu.uid, stu.displayName, attendance);
                        const stuBatches = enrollments
                          .filter((e) => e.studentId === stu.uid && e.status === 'active')
                          .map((e) => batches.find((b) => b.id === e.batchId)?.name || e.batchId);
                        const linkedParent = parents.find(
                          (p) =>
                            (p.linkedStudentIds || []).includes(stu.uid) ||
                            (stu.linkedProfileUid && (p.linkedStudentIds || []).includes(stu.linkedProfileUid))
                        );
                        const contactPhone = linkedParent?.phone || stu.parentPhone || stu.phone;
                        const msgText = `Hello, this is ${currentUser.displayName} from ${institute.name} regarding ${stu.displayName}.`;
                        const stuCode = resolveStudentAdmissionId(stu);
                        const invSt = resolveMemberInviteStatus(stu);
                        const invExp =
                          invitationStatuses[stu.uid]?.invitationExpiresAt ||
                          stu.invitationExpiresAt;
                        const invLabel = computeParentInviteDisplayStatus(invSt, invExp);
                        return (
                          <tr key={stu.uid} className="hover:bg-[#F8FAFC]">
                            <td className="py-3 px-6">
                              <div className="flex flex-wrap items-center gap-2">
                                <UserAvatar user={stu} size="xs" />
                                <button
                                  type="button"
                                  onClick={() => setInspectedStudent(stu)}
                                  className="font-semibold text-[#0F172A] hover:text-[#1D4ED8] cursor-pointer text-left"
                                >
                                  {stu.displayName}
                                </button>
                                {stuCode && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] font-mono-tabular text-[10px] font-bold">
                                    {stuCode}
                                  </span>
                                )}
                              </div>
                              <p className="text-[#64748B]">
                                {stu.phone || stu.email || 'Enrolled Student'} · <span>{invLabel}</span>
                              </p>
                            </td>
                            <td className="py-3 px-4 text-[#475569]">
                              <p>{stuBatches.join(', ') || stu.course || 'Assigned Batch'}</p>
                              <p className="text-[11px] text-[#64748B]">
                                {linkedParent
                                  ? `${linkedParent.relationship || 'Parent'}: ${linkedParent.displayName} (${formatIndianPhoneDisplay(linkedParent.phone || stu.parentPhone || '')})`
                                  : stu.parentPhone
                                    ? `Parent Mobile: ${formatIndianPhoneDisplay(stu.parentPhone)}`
                                    : 'No parent linked yet'}
                              </p>
                            </td>
                            <td className="py-3 px-4 font-mono-tabular font-semibold text-[#1D4ED8]">
                              {stats.totalSessions > 0 ? `${stats.attendanceRate}% (${stats.totalSessions})` : '—'}
                            </td>
                            <td className="py-3 px-6 text-right space-x-1.5 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setInspectedStudent(stu)}
                                className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F8FAFC] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3 text-[#1D4ED8]" />
                                <span>Profile</span>
                              </button>
                              {contactPhone && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setWaConfirm({
                                        student: stu,
                                        recipient: linkedParent || stu,
                                        phone: contactPhone,
                                        subject: `Academic Note: ${stu.displayName}`,
                                        message: msgText,
                                        url: buildWhatsAppShareUrl(contactPhone, msgText),
                                        channel: 'whatsapp',
                                        category: 'general',
                                      })
                                    }
                                    className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] hover:bg-[#DCFCE7] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <MessageCircle className="w-3 h-3" />
                                    <span>WhatsApp</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setWaConfirm({
                                        student: stu,
                                        recipient: linkedParent || stu,
                                        phone: contactPhone,
                                        subject: `Academic Note: ${stu.displayName}`,
                                        message: msgText,
                                        url: buildSmsShareUrl(contactPhone, msgText),
                                        channel: 'sms',
                                        category: 'general',
                                      })
                                    }
                                    className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <MessageSquare className="w-3 h-3" />
                                    <span>SMS</span>
                                  </button>
                                </>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )
            ) : filteredParents.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No parents linked yet"
                description="Use '+ Add Parent' above or enter Parent details when admitting a student."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                      <th className="py-3 px-6 font-semibold">Parent &amp; ID</th>
                      <th className="py-3 px-4 font-semibold">Mobile</th>
                      <th className="py-3 px-4 font-semibold">Linked Children</th>
                      <th className="py-3 px-6 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredParents.map((par) => {
                      const parCode = resolveUserMemberCode(par);
                      const linkedKids = Array.from(
                        new Map(
                          (par.linkedStudentIds || [])
                            .map((sid) => students.find((s) => s.uid === sid || s.linkedProfileUid === sid))
                            .filter((s): s is UserProfile => Boolean(s))
                            .map((s) => [s.uid, s] as const)
                        ).values()
                      );
                      const hasPhone = par.phone && sanitizePhoneForWhatsApp(par.phone).length >= 10;
                      const invSt = resolveMemberInviteStatus(par);
                      const invExp =
                        invitationStatuses[par.uid]?.invitationExpiresAt ||
                        par.invitationExpiresAt;
                      const invLabel = computeParentInviteDisplayStatus(invSt, invExp);
                      return (
                        <tr key={par.uid} className="hover:bg-[#F8FAFC]">
                          <td className="py-3 px-6">
                            <div className="flex flex-wrap items-center gap-2">
                              <UserAvatar user={par} size="xs" />
                              <span className="font-semibold text-[#0F172A]">{par.displayName}</span>
                              {parCode && (
                                <span className="px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] font-mono-tabular text-[10px] font-bold">
                                  {parCode}
                                </span>
                              )}
                            </div>
                            <p className="text-[#64748B]">{invLabel}</p>
                          </td>
                          <td className="py-3 px-4 font-mono-tabular text-[#334155]">
                            {par.phone ? formatIndianPhoneDisplay(par.phone) : '—'}
                          </td>
                          <td className="py-3 px-4 text-[#475569]">
                            {linkedKids.length > 0
                              ? linkedKids.map((k) => k.displayName).join(', ')
                              : 'None linked'}
                          </td>
                          <td className="py-3 px-6 text-right space-x-1.5 whitespace-nowrap">
                            {onUpdateParentChildren && (
                              <button
                                type="button"
                                onClick={() => {
                                  setLinkingParent(par);
                                  setEditingLinkedIds(linkedKids.map((k) => k.uid));
                                }}
                                className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F8FAFC] font-semibold cursor-pointer"
                              >
                                Link Children
                              </button>
                            )}
                            {hasPhone && (
                              <>
                                <button
                                  type="button"
                                  disabled={issuingInviteUid === par.uid}
                                  onClick={() => void handleTeacherSendInvite(par, 'whatsapp')}
                                  className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] hover:bg-[#DCFCE7] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                                >
                                  <MessageCircle className="w-3 h-3" />
                                  <span>WhatsApp</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={issuingInviteUid === par.uid}
                                  onClick={() => void handleTeacherSendInvite(par, 'sms')}
                                  className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                                >
                                  <MessageSquare className="w-3 h-3" />
                                  <span>SMS</span>
                                </button>
                              </>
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
        </div>
      )}

      {activeTab === 'messaging' && (
        <div className="space-y-6">
          {onDispatchCustomCampaign && onRetryCampaign && onSaveMessageTemplate && onUpsertMessagingConsent ? (
            <MessageCenterPanel
              role="teacher"
              institute={institute}
              currentUser={currentUser}
              users={scopedUsers}
              batches={effectiveBatches}
              enrollments={enrollments}
              attendance={attendance}
              communications={communications}
              messageTemplates={messageTemplates}
              messagingConsents={messagingConsents}
              messageCampaigns={messageCampaigns}
              messageLogs={messageLogs}
              providerStatus={providerStatus}
              onDispatchCampaign={onDispatchCustomCampaign}
              onRetryCampaign={onRetryCampaign}
              onSaveTemplate={onSaveMessageTemplate}
              onUpsertConsent={onUpsertMessagingConsent}
            />
          ) : (
            <div className="surface-card p-4 text-xs text-[#475569]">
              <p className="font-semibold text-[#0F172A]">{waMode.title}</p>
              <p className="mt-0.5">{waMode.description}</p>
            </div>
          )}

          <RecentMessagesCard
            title="Recent Messages"
            subtitle="Complete SMS and WhatsApp message history. Click any record to inspect sender, receiver, mobile number, and delivery status."
            communications={communications}
            messageLogs={messageLogs}
            senderFallbackName={currentUser.displayName}
            senderFallbackRole="teacher"
          />
        </div>
      )}

      {activeTab === 'attendance' && (
        <div className="space-y-6">
          <section className="surface-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-[#1D4ED8]" />
                  <span>My Teacher Check-In ({todayIso})</span>
                </h2>
                <p className="text-xs text-[#64748B]">
                  Cumulative rate: {myTeacherStats.totalDays > 0 ? `${myTeacherStats.attendanceRate}%` : 'No logs yet'} ({myTeacherStats.presentDays}P · {myTeacherStats.lateDays}L)
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['present', 'late', 'half_day', 'leave'] as TeacherAttendanceStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    disabled={!onMarkTeacherAttendance}
                    onClick={() => void handleTeacherSelfCheckIn(st)}
                    className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold capitalize border cursor-pointer disabled:opacity-50 ${
                      myTodayCheckIn?.status === st
                        ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                        : 'bg-white border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {st.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>
            {selfAttNotice && (
              <ToastBanner
                variant="success"
                message={selfAttNotice}
                onDismiss={() => setSelfAttNotice(null)}
              />
            )}
          </section>

          <section className="surface-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-[#1D4ED8]" />
                  <span>Take Daily Batch Attendance</span>
                </h2>
                <p className="text-xs text-[#64748B]">
                  Mark Present, Late, or Absent and notify parents individually on WhatsApp if needed.
                </p>
              </div>
              {attSaved && (
                <span className="text-xs font-semibold text-[#15803D] inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  Attendance saved
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
              <select
                aria-label="Select batch"
                value={attBatchId || effectiveBatches[0]?.id || ''}
                onChange={(e) => setAttBatchId(e.target.value)}
                className="min-h-[42px] input-field px-3 text-xs"
              >
                {effectiveBatches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={attDate}
                onChange={(e) => setAttDate(e.target.value)}
                className="min-h-[42px] input-field px-3 text-xs font-mono-tabular"
              />
              <input
                type="text"
                value={attReason}
                onChange={(e) => setAttReason(e.target.value)}
                placeholder="Note / correction reason (optional)"
                className="min-h-[42px] input-field px-3 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const allPresent: Record<string, AttendanceStatus> = {};
                  for (const stu of rollCallStudents) {
                    allPresent[stu.uid] = 'present';
                  }
                  setAttMap(allPresent);
                }}
                className="min-h-[42px] px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
              >
                Mark All Present
              </button>
              <button
                type="button"
                onClick={() => void handleSaveRollCall()}
                className="min-h-[42px] px-5 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold hover:bg-[#1E40AF] cursor-pointer"
              >
                Save Attendance
              </button>
            </div>

            {rollCallStudents.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No students enrolled in this batch"
                description="Ask the Institute Director to enroll students into this batch first."
              />
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {rollCallStudents.map((stu) => {
                  const activeRollBatchId = attBatchId || effectiveBatches[0]?.id;
                  const existingTodayAtt = attendance.find(
                    (a) =>
                      a.batchId === activeRollBatchId &&
                      a.studentId === stu.uid &&
                      a.sessionDate === attDate
                  );
                  const status = attMap[stu.uid] ?? existingTodayAtt?.status ?? 'present';
                  const waAbsentMsg = buildAttendanceWhatsAppMessage({
                    instituteName: institute.name,
                    studentName: stu.name,
                    batchName: activeRollBatch?.name || 'Batch',
                    sessionDate: attDate,
                    status,
                  });
                  return (
                    <div key={stu.uid} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[#0F172A]">{stu.name}</span>
                        {stu.isTestAccount && (
                          <span className="px-1.5 py-0.5 rounded bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] text-[10px] font-bold uppercase">
                            TEST
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {(['present', 'late', 'absent', 'excused'] as AttendanceStatus[]).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setAttMap((prev) => ({ ...prev, [stu.uid]: st }))}
                            className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold capitalize border cursor-pointer ${
                              status === st
                                ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                                : 'bg-white border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                        {(status === 'absent' || status === 'late') && stu.phone && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                const linkedParent = scopedUsers.find(
                                  (u) =>
                                    u.role === 'parent' &&
                                    ((u.linkedStudentIds || []).includes(stu.uid) ||
                                      (stu.profile?.linkedProfileUid &&
                                        (u.linkedStudentIds || []).includes(stu.profile.linkedProfileUid)))
                                );
                                setWaConfirm({
                                  student: stu.profile || {
                                    uid: stu.uid,
                                    displayName: stu.name,
                                    email: '',
                                    phone: stu.phone || '',
                                    role: 'student',
                                    notifyOnAbsence: true,
                                    notifyOnNotices: true,
                                  },
                                  recipient: linkedParent || stu.profile,
                                  phone: stu.phone,
                                  subject: `${status === 'late' ? 'Late Arrival Notice' : 'Absence Notice'}: ${stu.name}`,
                                  message: waAbsentMsg,
                                  url: buildWhatsAppShareUrl(stu.phone, waAbsentMsg),
                                  channel: 'whatsapp',
                                  category: 'attendance',
                                });
                              }}
                              className="min-h-[36px] px-2.5 py-1 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] text-xs font-semibold text-[#15803D] hover:bg-[#DCFCE7] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <MessageCircle className="w-3 h-3" />
                              <span>WhatsApp Parent</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const linkedParent = scopedUsers.find(
                                  (u) =>
                                    u.role === 'parent' &&
                                    ((u.linkedStudentIds || []).includes(stu.uid) ||
                                      (stu.profile?.linkedProfileUid &&
                                        (u.linkedStudentIds || []).includes(stu.profile.linkedProfileUid)))
                                );
                                setWaConfirm({
                                  student: stu.profile || {
                                    uid: stu.uid,
                                    displayName: stu.name,
                                    email: '',
                                    phone: stu.phone || '',
                                    role: 'student',
                                    notifyOnAbsence: true,
                                    notifyOnNotices: true,
                                  },
                                  recipient: linkedParent || stu.profile,
                                  phone: stu.phone,
                                  subject: `${status === 'late' ? 'Late Arrival Notice' : 'Absence Notice'}: ${stu.name}`,
                                  message: waAbsentMsg,
                                  url: buildSmsShareUrl(stu.phone, waAbsentMsg),
                                  channel: 'sms',
                                  category: 'attendance',
                                });
                              }}
                              className="min-h-[36px] px-2.5 py-1 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <MessageSquare className="w-3 h-3" />
                              <span>SMS Parent</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="surface-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                Attendance History Summary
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
            {periodReportRows.length === 0 ? (
              <p className="text-xs text-[#64748B]">No attendance history recorded yet for your batches.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                      <th className="py-2.5 px-4 font-semibold capitalize">{attPeriod} Period</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Present</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Late</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Absent</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {periodReportRows.slice(0, 10).map((row) => (
                      <tr key={row.periodKey} className="hover:bg-[#F8FAFC]">
                        <td className="py-2.5 px-4 font-mono-tabular text-[#0F172A] font-medium">{row.label}</td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular text-[#15803D] font-semibold">{row.present}</td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular text-[#B45309] font-semibold">{row.late}</td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular text-[#DC2626] font-semibold">{row.absent}</td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular font-bold text-[#1D4ED8]">
                          {row.attendanceRate}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <AlertsWorkspacePanel
            title="Absent Alert Dashboard"
            institute={institute}
            alerts={smartAlerts}
            fees={fees}
            users={scopedUsers}
            alertStatuses={alertStatuses}
            onUpdateAlertStatus={updateAlertStatus}
            onOpenDispatch={(payload) => setDispatchPayload(payload)}
            onLogConfirmed={onLogIndividualWhatsApp ? handleAlertConfirmedLog : undefined}
            onInspectStudent={(sid) => {
              const stu = scopedUsers.find((u) => u.uid === sid);
              if (stu) setInspectedStudent(stu);
            }}
            defaultFilter="absent_alerts"
          />
        </div>
      )}

      {activeTab === 'fees' && (
        <div className="space-y-6">
          <AlertsWorkspacePanel
            title="Pending & Overdue Fee Alerts"
            institute={institute}
            alerts={smartAlerts}
            fees={fees}
            users={scopedUsers}
            alertStatuses={alertStatuses}
            onUpdateAlertStatus={updateAlertStatus}
            onOpenDispatch={(payload) => setDispatchPayload(payload)}
            onLogConfirmed={onLogIndividualWhatsApp ? handleAlertConfirmedLog : undefined}
            onInspectStudent={(sid) => {
              const stu = scopedUsers.find((u) => u.uid === sid);
              if (stu) setInspectedStudent(stu);
            }}
            defaultFilter="pending_fee_alerts"
          />
          {onCreateFee && onUpdateFee ? (
            <OwnerFeeManagement
              institute={institute}
              currencyCode={currencyCode}
              currentUser={currentUser}
              users={scopedUsers}
              batches={batches}
              fees={fees}
              onCreateFee={onCreateFee}
              onUpdateFee={onUpdateFee}
              onInspectStudent={(sid) => {
                const stu = scopedUsers.find((u) => u.uid === sid);
                if (stu) setInspectedStudent(stu);
              }}
              onLogIndividualWhatsApp={onLogIndividualWhatsApp}
            />
          ) : (
            <EmptyState
              icon={IndianRupee}
              title="Fee Ledger"
              description="Fee alerts and payment recording are enabled when fee handlers are connected."
            />
          )}
        </div>
      )}

      {activeTab === 'performance' && (
        <div className="space-y-6">
          <PerformanceAnalyticsPanel
            role="teacher"
            institute={institute}
            currentUser={currentUser}
            batches={effectiveBatches}
            users={scopedUsers}
            enrollments={enrollments}
            records={attendance}
            assessments={performanceAssessments}
            testAttempts={testAttempts}
            tests={tests}
            exams={examResults}
            onSaveAssessment={onSaveAssessment}
            onSaveExamResult={onSaveExamResult}
            onOpenDispatch={(payload) => setDispatchPayload(payload)}
            onLogIndividualWhatsApp={onLogIndividualWhatsApp}
          />
          {onSaveProgressReminder && (
            <ProgressRemindersPanel
              institute={institute}
              currentUser={currentUser}
              users={scopedUsers}
              batches={effectiveBatches}
              records={attendance}
              exams={examResults}
              assessments={performanceAssessments}
              reminders={progressReminders}
              onSaveReminder={onSaveProgressReminder}
              onDeleteReminder={onDeleteProgressReminder}
              onOpenShareModal={(payload) => setDispatchPayload(payload)}
              onLogConfirmedShare={
                onLogIndividualWhatsApp
                  ? async (params) => {
                      await onLogIndividualWhatsApp({
                        ...params,
                        category: 'general',
                      });
                    }
                  : undefined
              }
            />
          )}
        </div>
      )}

      {activeTab === 'live_classes' && (
        <LiveClassesPanel
          role="teacher"
          institute={institute}
          currentUser={currentUser}
          batches={effectiveBatches}
          enrollments={enrollments}
          onlineClasses={
            currentUser.role === 'owner'
              ? onlineClasses
              : onlineClasses.filter(
                  (c) => effectiveBatchIdSet.has(c.batchId) || c.teacherId === currentUser.uid
                )
          }
          onCreateOnlineClass={onCreateOnlineClass}
          onUpdateClassStatus={onUpdateClassStatus}
        />
      )}

      {activeTab === 'classes' && (
        <div className="space-y-6">
          {classNotice && (
            <ToastBanner
              variant="success"
              message={classNotice}
              onDismiss={() => setClassNotice(null)}
            />
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="surface-card p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
                <BookOpen className="w-4 h-4 text-[#1D4ED8]" />
                <span>Share Study Notes / PDF</span>
              </h2>
              <form onSubmit={(e) => void handleAddMaterial(e)} className="space-y-3">
                <select
                  aria-label="Material batch"
                  value={matBatchId || effectiveBatches[0]?.id || ''}
                  onChange={(e) => setMatBatchId(e.target.value)}
                  className="w-full min-h-[42px] input-field px-3 text-xs"
                >
                  {effectiveBatches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Note Title (e.g., Organic Chemistry Reactions)"
                  value={matTitle}
                  onChange={(e) => setMatTitle(e.target.value)}
                  className="w-full min-h-[42px] input-field px-3 text-xs"
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    placeholder="Subject"
                    value={matSubject}
                    onChange={(e) => setMatSubject(e.target.value)}
                    className="min-h-[42px] input-field px-3 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Format (PDF Notes)"
                    value={matFormat}
                    onChange={(e) => setMatFormat(e.target.value)}
                    className="min-h-[42px] input-field px-3 text-xs"
                  />
                </div>
                <input
                  type="url"
                  placeholder="Link to PDF / Drive File (optional)"
                  value={matUrl}
                  onChange={(e) => setMatUrl(e.target.value)}
                  className="w-full min-h-[42px] input-field px-3 text-xs"
                />
                <textarea
                  rows={2}
                  placeholder="Short description of topics covered..."
                  value={matSummary}
                  onChange={(e) => setMatSummary(e.target.value)}
                  className="w-full input-field px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="min-h-[42px] px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold hover:bg-[#1E40AF] cursor-pointer"
                >
                  Publish Study Material
                </button>
              </form>
            </section>

            <section className="surface-card p-6 space-y-5">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
                  <CalendarClock className="w-4 h-4 text-[#1D4ED8]" />
                  <span>Add Timetable Slot</span>
                </h2>
                <form onSubmit={(e) => void handleAddTimetableSlot(e)} className="grid grid-cols-2 gap-2.5 mt-3">
                  <select
                    aria-label="Timetable batch"
                    value={slotBatchId || effectiveBatches[0]?.id || ''}
                    onChange={(e) => setSlotBatchId(e.target.value)}
                    className="min-h-[40px] input-field px-3 text-xs"
                  >
                    {effectiveBatches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={slotSubject}
                    onChange={(e) => setSlotSubject(e.target.value)}
                    placeholder="Subject"
                    className="min-h-[40px] input-field px-3 text-xs"
                  />
                  <input
                    type="text"
                    value={slotDay}
                    onChange={(e) => setSlotDay(e.target.value)}
                    placeholder="Day (Monday)"
                    className="min-h-[40px] input-field px-3 text-xs"
                  />
                  <input
                    type="text"
                    value={slotTime}
                    onChange={(e) => setSlotTime(e.target.value)}
                    placeholder="Time Range"
                    className="min-h-[40px] input-field px-3 text-xs font-mono-tabular"
                  />
                  <input
                    type="text"
                    value={slotRoom}
                    onChange={(e) => setSlotRoom(e.target.value)}
                    placeholder="Room"
                    className="col-span-2 min-h-[40px] input-field px-3 text-xs"
                  />
                  <button
                    type="submit"
                    className="col-span-2 min-h-[40px] px-4 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] cursor-pointer"
                  >
                    Save Timetable Slot
                  </button>
                </form>
              </div>

              <div className="pt-4 border-t border-[#E2E8F0] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-[#0F172A]">
                    Assigned Batches (Owner-Managed)
                  </h3>
                  <span className="text-[11px] font-semibold text-[#64748B]">
                    {effectiveBatches.length} total
                  </span>
                </div>
                <p className="text-xs text-[#64748B]">
                  Batch creation, editing, deletion, and teacher assignment are managed exclusively by the Institute Owner.
                </p>
                {effectiveBatches.length === 0 ? (
                  <p className="text-xs text-[#64748B] inset-card p-3">
                    No batches are currently assigned to you. Contact the Institute Owner for assignment.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {effectiveBatches.map((b) => {
                      const enrolledCount = enrollments.filter(
                        (e) => e.batchId === b.id && e.status === 'active'
                      ).length;
                      return (
                        <div key={b.id} className="inset-card p-3 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#0F172A]">{b.name}</span>
                            <span
                              className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                                b.status === 'active'
                                  ? 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]'
                                  : 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]'
                              }`}
                            >
                              {b.status}
                            </span>
                          </div>
                          <p className="text-[#475569]">
                            {b.standard ? `${b.standard} · ` : ''}
                            {b.subject} · {b.schedule || 'Schedule TBD'} · {b.room || 'Room TBD'}
                          </p>
                          <p className="text-[#64748B] font-mono-tabular">
                            {enrolledCount}
                            {b.capacity ? ` / ${b.capacity}` : ''} students
                            {b.academicSession ? ` · Session ${b.academicSession}` : ''}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          </div>

          <section className="surface-card p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#0F172A]">
              Published Study Materials ({materials.filter((m) => effectiveBatchIdSet.has(m.batchId) || currentUser.role === 'owner').length})
            </h3>
            {materials.filter((m) => effectiveBatchIdSet.has(m.batchId) || currentUser.role === 'owner').length === 0 ? (
              <p className="text-xs text-[#64748B]">No study materials shared yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {materials
                  .filter((m) => effectiveBatchIdSet.has(m.batchId) || currentUser.role === 'owner')
                  .slice(0, 8)
                  .map((m) => (
                    <div key={m.id} className="inset-card p-3.5 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#0F172A]">{m.title}</span>
                        <span className="text-[#1D4ED8] font-semibold">{m.format}</span>
                      </div>
                      <p className="text-[#475569]">{m.subject} · {m.batchName || m.batchId}</p>
                      {m.summary && <p className="text-[#64748B]">{m.summary}</p>}
                    </div>
                  ))}
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'homework' && (
        <HomeworkPanel
          currentUser={currentUser}
          batches={effectiveBatches}
          homework={homework.filter((h) => effectiveBatchIdSet.has(h.batchId))}
          canManage={true}
          onCreateHomework={onCreateHomework}
          onDeleteHomework={onDeleteHomework}
        />
      )}

      {activeTab === 'exams' && (
        <TestsExamPanel
          role="teacher"
          institute={institute}
          currentUser={currentUser}
          batches={effectiveBatches}
          enrollments={enrollments}
          tests={tests}
          answerKeys={testAnswerKeys}
          publishedReviews={testAnswerKeys}
          attempts={testAttempts}
          examResults={examResults}
          users={scopedUsers}
          onCreateTest={onCreateTest}
          onEvaluateAttempt={onEvaluateAttempt}
          onSaveExamResult={onSaveExamResult}
        />
      )}
    </div>
  );
}
