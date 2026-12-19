import { useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  ArrowRightLeft,
  Bell,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  GraduationCap,
  IndianRupee,
  KeyRound,
  Layers,
  Megaphone,
  MessageCircle,
  MessageSquare,
  Plus,
  Power,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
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
  StudyMaterial,
  TeacherAttendanceRecord,
  TeacherAttendanceStatus,
  TestAnswerKey,
  TestAttempt,
  TimetableSlot,
  UserProfile,
  UserRole,
} from '../types/meridian';
import type {
  AlertDispatchStatus,
  InvitationStatus,
  SmartAlert,
} from '../types/meridian';
import { DEMO_INITIAL_DATE } from '../utils/testStudentDatabase';
import type { ProviderStatusResponse } from '../services/messagingApi';
import type {
  OwnerInvitationStatusItem,
  PendingOwnerOtpItem,
} from '../services/studentAuthApi';
import {
  buildAdmissionWhatsAppInstructions,
  buildRoleWhatsAppInvitationMessage,
  generateNextAdmissionId,
  generateNextParentId,
  generateNextTeacherId,
  resolveStudentAdmissionId,
  resolveUserMemberCode,
} from '../utils/admissionId';
import {
  computeAttendanceAnalytics,
  computeMonthlyRevenueSeries,
  computeRecentActivities,
  computeSubjectSummaries,
} from '../utils/analyticsCharts';
import {
  computeAttendancePeriodReport,
  computeStudentAttendanceStats,
  computeTeacherAttendanceStats,
  filterAttendanceRecords,
  type AttendanceReportPeriod,
} from '../utils/attendance';
import {
  buildAttendanceCsv,
  buildStudentsCsv,
  downloadCsvFile,
} from '../utils/csvExport';
import { formatCurrency, resolveInstituteCurrency } from '../utils/currency';
import {
  computeOwnerFeeDashboardMetrics,
  getTodayIso,
  isTestFeeRecord,
  type FeeDataScope,
} from '../utils/feeManagement';
import {
  downloadAcademicReportPdf,
  downloadAttendanceReportPdf,
} from '../utils/pdfReport';
import { computeStudentExamAverage } from '../utils/portalSelectors';
import {
  buildProgressReportWhatsAppMessage,
  enrichAndSortProgressReminders,
} from '../utils/progressReminders';
import { buildSmartAlerts } from '../utils/smartAlerts';
import {
  buildAbsenceWhatsAppText,
  getWhatsAppShareModeSummary,
  launchNativeSmsApp,
  launchWhatsAppChat,
  sanitizePhoneForWhatsApp,
} from '../utils/whatsapp';
import { AccountSettingsPanel } from './AccountSettingsPanel';
import { AlertsWorkspacePanel } from './AlertsWorkspacePanel';
import { InstituteBrandBanner } from './InstituteBrandBanner';
import { LiveClassesPanel } from './LiveClassesPanel';
import { MessageCenterPanel, type CustomCampaignDispatchRequest } from './MessageCenterPanel';
import { MessageDispatchModal, type DispatchModalPayload } from './MessageDispatchModal';
import { OwnerFeeManagement } from './OwnerFeeManagement';
import { OwnerTestLab } from './OwnerTestLab';
import { PerformanceAnalyticsPanel } from './PerformanceAnalyticsPanel';
import { ProgressRemindersPanel } from './ProgressRemindersPanel';
import { RecentMessagesCard } from './RecentMessagesCard';
import { SmartAlertsFeed } from './SmartAlertsFeed';
import { StudentProfileModal } from './StudentProfileModal';
import { TestsExamPanel } from './TestsExamPanel';
import {
  AttendanceDonutChart,
  ConfirmDialog,
  EmptyState,
  RevenueBarChart,
  SectionHeader,
  StatCard,
  ToastBanner,
} from './ui/DesignSystem';
import { HomeworkPanel } from './HomeworkPanel';
import { UserAvatar } from './UserAvatar';
import { computeParentInviteDisplayStatus } from '../utils/avatars';
import type { UserGender } from '../types/meridian';

interface OwnerPortalProps {
  activeTab: string;
  institute: Institute;
  currentUser: UserProfile;
  users: UserProfile[];
  invites: RoleInvite[];
  batches: Batch[];
  enrollments: Enrollment[];
  attendance: AttendanceRecord[];
  teacherAttendance?: TeacherAttendanceRecord[];
  notices: Notice[];
  fees: FeeRecord[];
  materials: StudyMaterial[];
  homework?: HomeworkItem[];
  examResults: ExamResult[];
  timetable?: TimetableSlot[];
  onlineClasses: OnlineClass[];
  tests: ExamTest[];
  testAnswerKeys: TestAnswerKey[];
  testAttempts: TestAttempt[];
  performanceAssessments: PerformanceAssessment[];
  notifications: AppNotification[];
  communications?: CommunicationMessage[];
  progressReminders?: ProgressReminder[];
  auditLogs?: AuditLog[];
  onSaveProgressReminder?: (
    reminder: Omit<ProgressReminder, 'createdAt' | 'updatedAt'>,
    isExisting: boolean
  ) => Promise<void>;
  onDeleteProgressReminder?: (reminderId: string) => Promise<void>;
  onCreateHomework?: (input: Omit<HomeworkItem, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onDeleteHomework?: (id: string) => Promise<void>;
  onNavigateTab: (tabId: string) => void;
  onSaveInvite: (invite: Omit<RoleInvite, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateUser: (uid: string, patch: Partial<UserProfile>) => Promise<void>;
  onCreateBatch: (batch: Omit<Batch, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateBatch?: (batch: Batch, patch: Partial<Batch>) => Promise<void>;
  onDeleteBatch?: (batchId: string) => Promise<void>;
  onTransferStudentBatch?: (
    studentId: string,
    fromBatchId: string,
    toBatchId: string
  ) => Promise<void>;
  onEnrollStudent: (enrollment: Omit<Enrollment, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onCreateTimetableSlot?: (slot: Omit<TimetableSlot, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onCreateFee: (fee: Omit<FeeRecord, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateFee: (fee: FeeRecord, patch: Partial<FeeRecord>) => Promise<void>;
  onMarkAttendanceBulk: (
    entries: Array<Omit<AttendanceRecord, 'createdAt' | 'updatedAt'>>,
    reason?: string
  ) => Promise<void>;
  onMarkTeacherAttendance?: (
    record: Omit<TeacherAttendanceRecord, 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onCreateOnlineClass?: (cls: Omit<OnlineClass, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateClassStatus?: (cls: OnlineClass, status: OnlineClass['status']) => Promise<void>;
  onCreateTest: (test: Omit<ExamTest, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onEvaluateAttempt: (
    attempt: TestAttempt,
    score: number,
    maxScore: number,
    feedback: string
  ) => Promise<void>;
  onSaveExamResult?: (result: Omit<ExamResult, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onSaveAssessment: (
    assessment: Omit<PerformanceAssessment, 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onBroadcastNotice: (params: {
    title: string;
    body: string;
    audience: Notice['audience'];
    priority: Notice['priority'];
    whatsappDispatched: boolean;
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
  onUpdateInstitute: (patch: Partial<Institute>) => Promise<void>;
  onExportBackup?: () => string;
  onRestoreBackup?: (jsonText: string) => Promise<{ restoredCount: number; summary: string }>;
  onLogout: () => Promise<void>;
  onProvisionTestAccounts?: () => Promise<{
    createdCount: number;
    updatedCount: number;
    skippedExistingNonTest: string[];
    alreadySyncedCount: number;
  }>;
  onProvisionThirtyTestStudents?: () => Promise<{
    createdStudents: number;
    createdParents: number;
    createdFees: number;
    alreadySyncedCount: number;
    skippedExistingNonTest: string[];
  }>;
  onSendOwnerDirectMessage?: (params: {
    recipientId: string;
    recipientName: string;
    recipientRole: UserRole;
    recipientPhone?: string;
    studentId?: string;
    batchId?: string;
    subject: string;
    body: string;
    channel: CommunicationMessage['channel'];
    deliveryStatus: NonNullable<CommunicationMessage['deliveryStatus']>;
    isTestAccount?: boolean;
  }) => Promise<void>;
  onLogIndividualWhatsApp?: (params: {
    recipient: UserProfile;
    student: UserProfile;
    subject: string;
    body: string;
    category: 'attendance' | 'fee_overdue' | 'fee_late' | 'general';
    channel?: 'whatsapp' | 'sms';
  }) => Promise<void>;
  onSwitchToAccountPortal?: (role: UserRole, userId: string) => void;
  messageTemplates?: MessageTemplate[];
  messagingConsents?: MessagingConsent[];
  messageCampaigns?: MessageCampaign[];
  messageLogs?: MessageLogEntry[];
  providerStatus?: ProviderStatusResponse;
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
    inviteUrl?: string;
    tokenId?: string;
  }>;
  onCreateTeacherAccount?: (params: {
    displayName: string;
    phone: string;
    email?: string;
    subjects?: string[];
    batchIds?: string[];
  }) => Promise<{
    teacherId: string;
    teacherProfile: UserProfile;
    inviteUrl?: string;
    tokenId?: string;
    otpDelivery?: {
      sentViaSms: boolean;
      gatewayConfigured: boolean;
      message: string;
    };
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
  onRevokeRoleInvitation?: (member: UserProfile) => Promise<void>;
  onManageRoleAccount?: (params: {
    member: UserProfile;
    nextStatus?: 'active' | 'inactive' | 'suspended';
    resetAuthState?: boolean;
  }) => Promise<void>;
  onResetStudentAccount?: (params: {
    student: UserProfile;
    nextStatus?: 'active' | 'inactive' | 'suspended';
    resetAuthState?: boolean;
  }) => Promise<void>;
  pendingStudentOtps?: PendingOwnerOtpItem[];
  invitationStatuses?: Record<string, OwnerInvitationStatusItem>;
  onRefreshPendingOtps?: () => Promise<void>;
}

export function OwnerPortal(props: OwnerPortalProps) {
  const {
    activeTab,
    institute,
    currentUser,
    users,
    invites,
    batches,
    enrollments,
    attendance,
    teacherAttendance = [],
    notices,
    fees,
    materials,
    examResults,
    timetable = [],
    onlineClasses,
    tests,
    testAnswerKeys,
    testAttempts,
    performanceAssessments,
    notifications,
    communications = [],
    progressReminders = [],
    onSaveProgressReminder,
    onDeleteProgressReminder,
    onNavigateTab,
    onSaveInvite,
    onUpdateUser,
    onCreateBatch,
    onUpdateBatch,
    onDeleteBatch,
    onTransferStudentBatch,
    onEnrollStudent,
    onCreateTimetableSlot,
    onCreateFee,
    onUpdateFee,
    onMarkAttendanceBulk,
    onMarkTeacherAttendance,
    onCreateOnlineClass,
    onUpdateClassStatus,
    onCreateTest,
    onEvaluateAttempt,
    onSaveExamResult,
    onSaveAssessment,
    onBroadcastNotice,
    onUpdateProfile,
    onUpdateInstitute,
    onExportBackup,
    onRestoreBackup,
    onLogout,
    onProvisionTestAccounts,
    onProvisionThirtyTestStudents,
    onSendOwnerDirectMessage,
    onLogIndividualWhatsApp,
    onSwitchToAccountPortal,
    homework = [],
    onCreateHomework,
    onDeleteHomework,
    messageTemplates = [],
    messagingConsents = [],
    messageCampaigns = [],
    messageLogs = [],
    providerStatus = {
      whatsappCloudConfigured: false,
      rateLimitDelayMs: 100,
      maxAttempts: 3,
      reachable: false,
    },
    onDispatchCustomCampaign,
    onRetryCampaign,
    onSaveMessageTemplate,
    onUpsertMessagingConsent,
    onCreateStudentAdmission,
    onCreateTeacherAccount,
    onCreateParentAccount,
    onUpdateParentChildren,
    onIssueRoleInvitation,
    onMarkInvitationSent,
    onRevokeRoleInvitation,
    onManageRoleAccount,
    onResetStudentAccount,
    pendingStudentOtps = [],
    invitationStatuses = {},
    onRefreshPendingOtps,
  } = props;

  const currencyCode = resolveInstituteCurrency(institute).currencyCode;
  const hasSeededDemo =
    users.some((u) => u.isTestAccount) &&
    attendance.some((a) => a.sessionDate === DEMO_INITIAL_DATE);
  const todayIso = hasSeededDemo ? DEMO_INITIAL_DATE : getTodayIso();
  const [dashboardFeeScope, setDashboardFeeScope] = useState<FeeDataScope>('all');
  const userMap = new Map(users.map((u) => [u.uid, u]));
  const feeAnalytics = computeOwnerFeeDashboardMetrics({
    users,
    fees,
    scope: dashboardFeeScope,
    todayIso,
  });
  const scopedFeesForChart = fees.filter((fee) => {
    const isTest = isTestFeeRecord(fee, userMap);
    if (dashboardFeeScope === 'real') return !isTest;
    if (dashboardFeeScope === 'test') return isTest;
    return true;
  });
  const revenueSeries = computeMonthlyRevenueSeries(scopedFeesForChart);
  const attendanceAnalytics = computeAttendanceAnalytics(attendance, batches, todayIso);
  const todayPresentCount = attendance.filter(
    (r) => r.sessionDate === todayIso && r.status === 'present'
  ).length;
  const todayAbsentCount = attendance.filter(
    (r) => r.sessionDate === todayIso && r.status === 'absent'
  ).length;
  const recentActivities = computeRecentActivities({ fees, notices, tests });
  const subjectSummaries = computeSubjectSummaries({
    batches,
    enrollments,
    materials,
    timetable,
    exams: examResults,
  });
  const waMode = getWhatsAppShareModeSummary(institute);

  const supersededStubUids = new Set(
    users.map((u) => u.linkedProfileUid).filter((v): v is string => Boolean(v))
  );
  const canonicalUsers = users.filter((u) => !supersededStubUids.has(u.uid));
  const students = canonicalUsers.filter((u) => u.role === 'student');
  const realStudents = students.filter((u) => !u.isTestAccount);
  const testStudents = students.filter((u) => Boolean(u.isTestAccount));
  const teachers = canonicalUsers.filter((u) => u.role === 'teacher');
  const parents = canonicalUsers.filter((u) => u.role === 'parent');

  const smartAlerts = useMemo(
    () =>
      buildSmartAlerts({
        role: 'owner',
        user: currentUser,
        users,
        batches,
        attendance,
        fees,
        exams: examResults,
        testAttempts,
        notices,
        progressReminders,
        instituteName: institute.name,
        currencyCode,
        dailyLateFee: institute.overdueDailyLateFee ?? 25,
        todayIso,
      }),
    [
      currentUser,
      users,
      batches,
      attendance,
      fees,
      examResults,
      testAttempts,
      notices,
      progressReminders,
      institute.name,
      currencyCode,
      institute.overdueDailyLateFee,
      todayIso,
    ]
  );

  const [toast, setToast] = useState<{ variant: 'success' | 'error'; message: string } | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);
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
      (alert.studentId ? users.find((u) => u.uid === alert.studentId) : undefined) ||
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
      users.find(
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

  const [peopleRoleFilter, setPeopleRoleFilter] = useState<'all' | UserRole>('all');
  const [peopleScopeFilter, setPeopleScopeFilter] = useState<'all' | 'real' | 'test'>('all');
  const [peopleSearch, setPeopleSearch] = useState('');
  const [inspectedUser, setInspectedUser] = useState<UserProfile | null>(null);
  const [invName, setInvName] = useState('');
  const [invEmail, setInvEmail] = useState('');
  const [invPhone, setInvPhone] = useState('');
  const [invRole, setInvRole] = useState<UserRole>('teacher');
  const [invStudentId, setInvStudentId] = useState('');

  const [createAccountTab, setCreateAccountTab] = useState<'student' | 'teacher' | 'parent' | 'google'>('student');
  const [admName, setAdmName] = useState('');
  const [admPhone, setAdmPhone] = useState('');
  const [admEmail, setAdmEmail] = useState('');
  const [admCourse, setAdmCourse] = useState('');
  const [admClassName, setAdmClassName] = useState('');
  const [admAddress, setAdmAddress] = useState('');
  const [admGender, setAdmGender] = useState<UserGender>('boy');
  const [admBatchId, setAdmBatchId] = useState('');
  const [admParentName, setAdmParentName] = useState('');
  const [admParentPhone, setAdmParentPhone] = useState('');
  const [admParentEmail, setAdmParentEmail] = useState('');
  const [admitting, setAdmitting] = useState(false);
  const [admitError, setAdmitError] = useState<string | null>(null);
  const [lastCreatedAccount, setLastCreatedAccount] = useState<{
    role: 'student' | 'teacher' | 'parent';
    memberCode: string;
    profile: UserProfile;
    inviteUrl?: string;
    tokenId?: string;
  } | null>(null);

  const [tchName, setTchName] = useState('');
  const [tchPhone, setTchPhone] = useState('');
  const [tchEmail, setTchEmail] = useState('');
  const [tchSubjects, setTchSubjects] = useState('');
  const [creatingTeacher, setCreatingTeacher] = useState(false);
  const [teacherError, setTeacherError] = useState<string | null>(null);

  const [parName, setParName] = useState('');
  const [parPhone, setParPhone] = useState('');
  const [parEmail, setParEmail] = useState('');
  const [parLinkedStudentIds, setParLinkedStudentIds] = useState<string[]>([]);
  const [creatingParent, setCreatingParent] = useState(false);
  const [parentError, setParentError] = useState<string | null>(null);

  const [editingParentUid, setEditingParentUid] = useState<string | null>(null);
  const [editingParentChildIds, setEditingParentChildIds] = useState<string[]>([]);
  const [refreshingOtps, setRefreshingOtps] = useState(false);
  const [issuingInviteUid, setIssuingInviteUid] = useState<string | null>(null);

  const [batchName, setBatchName] = useState('');
  const [batchStandard, setBatchStandard] = useState('');
  const [batchSubject, setBatchSubject] = useState('');
  const [batchSchedule, setBatchSchedule] = useState('Mon / Wed / Fri · 5:00 PM');
  const [batchRoom, setBatchRoom] = useState('Hall A');
  const [batchTeacherId, setBatchTeacherId] = useState('');
  const [batchFee, setBatchFee] = useState('2500');
  const [batchCapacity, setBatchCapacity] = useState('40');
  const [batchSession, setBatchSession] = useState('2026-27');
  const [batchStatus, setBatchStatus] = useState<'active' | 'inactive'>('active');
  const [enrollBatchId, setEnrollBatchId] = useState('');
  const [enrollStudentId, setEnrollStudentId] = useState('');
  const [editingBatchId, setEditingBatchId] = useState<string | null>(null);
  const [editBatchForm, setEditBatchForm] = useState<{
    name: string;
    standard: string;
    subject: string;
    schedule: string;
    room: string;
    teacherId: string;
    capacity: string;
    academicSession: string;
    monthlyFee: string;
    status: Batch['status'];
  } | null>(null);
  const [transferStudentId, setTransferStudentId] = useState('');
  const [transferFromBatchId, setTransferFromBatchId] = useState('');
  const [transferToBatchId, setTransferToBatchId] = useState('');

  const [slotBatchId, setSlotBatchId] = useState(batches[0]?.id || '');
  const [slotDay, setSlotDay] = useState('Monday');
  const [slotTime, setSlotTime] = useState('5:00 PM - 6:30 PM');
  const [slotRoom, setSlotRoom] = useState('Hall A');
  const [slotSubject, setSlotSubject] = useState(batches[0]?.subject || 'Physics');

  const [attBatchId, setAttBatchId] = useState(batches[0]?.id || '');
  const [attDate, setAttDate] = useState(todayIso);
  const [attMap, setAttMap] = useState<Record<string, AttendanceStatus>>({});
  const [attReason, setAttReason] = useState('');
  const [reportBatchFilter, setReportBatchFilter] = useState('all');
  const [reportSubjectFilter, setReportSubjectFilter] = useState('all');
  const [reportStudentFilter, setReportStudentFilter] = useState('all');
  const [reportPeriod, setReportPeriod] = useState<AttendanceReportPeriod>('daily');
  const [teacherAttDate, setTeacherAttDate] = useState(todayIso);

  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeAudience, setNoticeAudience] = useState<Notice['audience']>('all');
  const [noticePriority, setNoticePriority] = useState<Notice['priority']>('important');

  const nextAdmissionIdPreview = useMemo(
    () => generateNextAdmissionId({ existingUsers: users, existingInvites: invites }).admissionId,
    [users, invites]
  );
  const nextTeacherIdPreview = useMemo(
    () => generateNextTeacherId({ existingUsers: users, existingInvites: invites }).teacherId,
    [users, invites]
  );
  const nextParentIdPreview = useMemo(
    () => generateNextParentId({ existingUsers: users, existingInvites: invites }).parentId,
    [users, invites]
  );

  const filteredUsers = canonicalUsers.filter((u) => {
    if (peopleScopeFilter === 'real' && u.isTestAccount) return false;
    if (peopleScopeFilter === 'test' && !u.isTestAccount) return false;
    if (peopleRoleFilter !== 'all' && u.role !== peopleRoleFilter) return false;
    if (!peopleSearch.trim()) return true;
    const q = peopleSearch.trim().toLowerCase();
    const memberId = resolveUserMemberCode(u).toLowerCase();
    return (
      u.displayName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.phone || '').toLowerCase().includes(q) ||
      (u.rollNumber || '').toLowerCase().includes(q) ||
      memberId.includes(q)
    );
  });

  const uniqueSubjects = Array.from(new Set(batches.map((b) => b.subject).filter(Boolean)));
  const filteredAttendance = useMemo(
    () =>
      filterAttendanceRecords({
        records: attendance,
        batches,
        batchId: reportBatchFilter,
        subject: reportSubjectFilter,
        studentId: reportStudentFilter,
      }),
    [attendance, batches, reportBatchFilter, reportSubjectFilter, reportStudentFilter]
  );
  const periodReportRows = useMemo(
    () => computeAttendancePeriodReport(filteredAttendance, reportPeriod),
    [filteredAttendance, reportPeriod]
  );

  async function handleAdmitStudent(e: FormEvent) {
    e.preventDefault();
    if (!onCreateStudentAdmission) return;
    setAdmitting(true);
    setAdmitError(null);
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
      setLastCreatedAccount({
        role: 'student',
        memberCode: created.admissionId,
        profile: created.studentProfile,
        inviteUrl: created.inviteUrl,
        tokenId: created.tokenId,
      });
      setAdmName('');
      setAdmPhone('');
      setAdmEmail('');
      setAdmCourse('');
      setAdmClassName('');
      setAdmAddress('');
      setAdmBatchId('');
      setAdmParentName('');
      setAdmParentPhone('');
      setAdmParentEmail('');
      setToast({
        variant: 'success',
        message: `Student admitted with Admission ID ${created.admissionId}. Send their exclusive WhatsApp invitation link so they can verify OTP and create their password.`,
      });
    } catch (err) {
      setAdmitError(err instanceof Error ? err.message : 'Unable to create student admission.');
    } finally {
      setAdmitting(false);
    }
  }

  async function handleCreateTeacher(e: FormEvent) {
    e.preventDefault();
    if (!onCreateTeacherAccount) return;
    setCreatingTeacher(true);
    setTeacherError(null);
    try {
      const subjectList = tchSubjects
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const created = await onCreateTeacherAccount({
        displayName: tchName.trim(),
        phone: tchPhone.trim(),
        email: tchEmail.trim() || undefined,
        subjects: subjectList.length > 0 ? subjectList : undefined,
      });
      setLastCreatedAccount({
        role: 'teacher',
        memberCode: created.teacherId,
        profile: created.teacherProfile,
        inviteUrl: created.inviteUrl,
        tokenId: created.tokenId,
      });
      setTchName('');
      setTchPhone('');
      setTchEmail('');
      setTchSubjects('');
      const otpSuffix = created.otpDelivery
        ? created.otpDelivery.sentViaSms
          ? ` OTP sent via SMS.`
          : ` ${created.otpDelivery.message}`
        : '';
      setToast({
        variant: 'success',
        message: `Teacher account created (${created.teacherId}) with status Pending Verification.${otpSuffix}`,
      });
    } catch (err) {
      setTeacherError(err instanceof Error ? err.message : 'Unable to create teacher account.');
    } finally {
      setCreatingTeacher(false);
    }
  }

  async function handleCreateParent(e: FormEvent) {
    e.preventDefault();
    if (!onCreateParentAccount) return;
    setCreatingParent(true);
    setParentError(null);
    try {
      const created = await onCreateParentAccount({
        displayName: parName.trim(),
        phone: parPhone.trim(),
        email: parEmail.trim() || undefined,
        linkedStudentIds: parLinkedStudentIds,
      });
      setLastCreatedAccount({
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
      setToast({
        variant: 'success',
        message: `Parent account created (${created.parentId}). Use Send WhatsApp to share their Parent Portal invitation link.`,
      });
    } catch (err) {
      setParentError(err instanceof Error ? err.message : 'Unable to create parent account.');
    } finally {
      setCreatingParent(false);
    }
  }

  function resolveMemberInvitationStatus(u: UserProfile): InvitationStatus {
    const serverStatus = invitationStatuses[u.uid]?.invitationStatus || (u.linkedProfileUid ? invitationStatuses[u.linkedProfileUid]?.invitationStatus : undefined);
    if (serverStatus) return serverStatus;
    if (u.invitationStatus) return u.invitationStatus;
    if (u.accountActivated || u.passwordSet) return 'activated';
    if (u.invitationSentAt) return 'sent';
    return 'pending';
  }

  async function handleOpenRoleInviteWhatsApp(
    member: UserProfile,
    preIssued?: { inviteUrl?: string; tokenId?: string; memberCode?: string },
    channel: 'whatsapp' | 'sms' = 'whatsapp'
  ) {
    if (member.role !== 'student' && member.role !== 'teacher' && member.role !== 'parent') {
      return;
    }
    const role = member.role;
    const targetPhone = sanitizePhoneForWhatsApp(member.phone || member.parentPhone || '');
    if (targetPhone.length < 10) {
      setToast({
        variant: 'error',
        message: `No valid 10-digit mobile number is set for ${member.displayName}.`,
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

      const linkedChildrenLabels =
        role === 'parent'
          ? Array.from(
              new Map(
                (member.linkedStudentIds || [])
                  .map((sid) => students.find((s) => s.uid === sid || s.linkedProfileUid === sid))
                  .filter((s): s is UserProfile => Boolean(s))
                  .map((s) => {
                    const code = resolveStudentAdmissionId(s);
                    return [s.uid, `${s.displayName}${code ? ` (${code})` : ''}`] as const;
                  })
              ).values()
            )
          : undefined;

      const batchName =
        role === 'student' && member.enrolledBatchIds?.[0]
          ? batches.find((b) => b.id === member.enrolledBatchIds?.[0])?.name
          : undefined;

      const text = inviteUrl
        ? buildRoleWhatsAppInvitationMessage({
            role,
            instituteName: institute.name,
            recipientName: member.displayName,
            memberCode,
            registeredMobile: member.phone || member.parentPhone || '',
            inviteUrl,
            batchName,
            linkedChildrenLabels,
          })
        : buildAdmissionWhatsAppInstructions({
            instituteName: institute.name,
            studentName: member.displayName,
            admissionId: memberCode,
            registeredMobile: member.phone || member.parentPhone || '',
            batchName,
          });

      const roleTitle = role === 'teacher' ? 'Teacher' : role === 'parent' ? 'Parent' : 'Student';
      const fallbackStudent =
        role === 'parent'
          ? students.find((s) => (member.linkedStudentIds || []).includes(s.uid)) || member
          : member;
      const channelLabel = channel === 'sms' ? 'Normal SMS' : 'WhatsApp';

      setConfirmState({
        title: `Send ${roleTitle} Invitation to ${member.displayName} via ${channelLabel}?`,
        description: `Shares Role ID (${memberCode}), registered mobile, exclusive ${roleTitle} Portal login link, and OTP activation steps. Passwords are never included.\n\n${text}`,
        confirmLabel: `Send via ${channelLabel}`,
        onConfirm: async () => {
          if (onMarkInvitationSent) {
            await onMarkInvitationSent(member, tokenId);
          }
          if (onLogIndividualWhatsApp) {
            await onLogIndividualWhatsApp({
              recipient: member,
              student: fallbackStudent,
              subject: `${roleTitle} Portal Invite · ${memberCode}`,
              body: text,
              category: 'general',
              channel,
            });
          }
          if (channel === 'sms') {
            launchNativeSmsApp(targetPhone, text);
          } else {
            launchWhatsAppChat(targetPhone, text);
          }
          setToast({
            variant: 'success',
            message: `${channelLabel} ${roleTitle} invitation prepared for ${member.displayName} (${memberCode}).`,
          });
        },
      });
    } catch (err) {
      setToast({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Unable to generate invitation link.',
      });
    } finally {
      setIssuingInviteUid(null);
    }
  }

  async function handleAddMember(e: FormEvent) {
    e.preventDefault();
    if (!invName.trim() || !invEmail.trim()) return;
    await onSaveInvite({
      id: invEmail.trim().toLowerCase().replace(/[^a-z0-9]/g, '_'),
      email: invEmail.trim().toLowerCase(),
      displayName: invName.trim(),
      phone: invPhone.trim(),
      role: invRole,
      instituteId: institute.id,
      linkedStudentIds: invRole === 'parent' && invStudentId ? [invStudentId] : undefined,
      claimed: false,
      createdBy: currentUser.uid,
    });
    setInvName('');
    setInvEmail('');
    setInvPhone('');
    setToast({
      variant: 'success',
      message: 'Member invite saved. Their portal opens on sign-in.',
    });
  }

  async function handleCreateNewBatch(e: FormEvent) {
    e.preventDefault();
    if (!batchName.trim() || !batchSubject.trim()) return;
    const teacher =
      teachers.find((t) => t.uid === batchTeacherId) ||
      teachers.find((t) => t.status !== 'inactive' && t.status !== 'suspended') ||
      teachers[0] ||
      currentUser;
    const parsedCap = Number(batchCapacity);
    await onCreateBatch({
      id: `batch_${Date.now()}`,
      instituteId: institute.id,
      name: batchName.trim(),
      ...(batchStandard.trim() ? { standard: batchStandard.trim() } : {}),
      subject: batchSubject.trim(),
      schedule: batchSchedule.trim(),
      room: batchRoom.trim(),
      teacherId: teacher.uid,
      teacherName: teacher.displayName,
      monthlyFee: Number(batchFee) || 0,
      ...(Number.isFinite(parsedCap) && parsedCap > 0 ? { capacity: Math.round(parsedCap) } : {}),
      ...(batchSession.trim() ? { academicSession: batchSession.trim() } : {}),
      status: batchStatus,
    });
    setBatchName('');
    setBatchStandard('');
    setBatchSubject('');
    setToast({ variant: 'success', message: 'New batch created and assigned.' });
  }

  function startEditBatch(b: Batch) {
    setEditingBatchId(b.id);
    setEditBatchForm({
      name: b.name,
      standard: b.standard || '',
      subject: b.subject,
      schedule: b.schedule || '',
      room: b.room || '',
      teacherId: b.teacherId,
      capacity: b.capacity ? String(b.capacity) : '',
      academicSession: b.academicSession || '2026-27',
      monthlyFee: b.monthlyFee !== undefined ? String(b.monthlyFee) : '0',
      status: b.status,
    });
  }

  async function handleSaveEditBatch(e: FormEvent, batch: Batch) {
    e.preventDefault();
    if (!onUpdateBatch || !editBatchForm || !editBatchForm.name.trim() || !editBatchForm.subject.trim()) {
      return;
    }
    const nextTeacher = teachers.find((t) => t.uid === editBatchForm.teacherId);
    const parsedCap = Number(editBatchForm.capacity);
    try {
      await onUpdateBatch(batch, {
        name: editBatchForm.name.trim(),
        standard: editBatchForm.standard.trim() || undefined,
        subject: editBatchForm.subject.trim(),
        schedule: editBatchForm.schedule.trim(),
        room: editBatchForm.room.trim(),
        teacherId: editBatchForm.teacherId || batch.teacherId,
        teacherName: nextTeacher?.displayName || batch.teacherName,
        capacity: Number.isFinite(parsedCap) && parsedCap > 0 ? Math.round(parsedCap) : undefined,
        academicSession: editBatchForm.academicSession.trim() || undefined,
        monthlyFee: Number(editBatchForm.monthlyFee) || 0,
        status: editBatchForm.status,
      });
      setEditingBatchId(null);
      setEditBatchForm(null);
      setToast({ variant: 'success', message: `Batch "${editBatchForm.name.trim()}" updated.` });
    } catch (err) {
      setToast({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Unable to update batch.',
      });
    }
  }

  async function handleTransferBatchSubmit(e: FormEvent) {
    e.preventDefault();
    if (!onTransferStudentBatch) return;
    const sId = transferStudentId || students[0]?.uid || '';
    const stu = students.find((s) => s.uid === sId);
    const fromId = transferFromBatchId || stu?.enrolledBatchIds?.[0] || batches[0]?.id || '';
    const toId = transferToBatchId || batches.find((b) => b.id !== fromId)?.id || '';
    if (!sId || !toId || fromId === toId) {
      setToast({ variant: 'error', message: 'Select a student and a different destination batch.' });
      return;
    }
    try {
      await onTransferStudentBatch(sId, fromId, toId);
      const destName = batches.find((b) => b.id === toId)?.name || toId;
      setToast({
        variant: 'success',
        message: `${stu?.displayName || 'Student'} transferred to ${destName}.`,
      });
    } catch (err) {
      setToast({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Unable to transfer student.',
      });
    }
  }

  async function handleEnroll(e: FormEvent) {
    e.preventDefault();
    const bId = enrollBatchId || batches[0]?.id;
    const sId = enrollStudentId || students[0]?.uid;
    if (!bId || !sId) return;
    const stu = students.find((s) => s.uid === sId);
    await onEnrollStudent({
      id: `enr_${bId}_${sId}`,
      instituteId: institute.id,
      batchId: bId,
      studentId: sId,
      studentName: stu?.displayName,
      status: 'active',
      enrolledAt: todayIso,
    });
    setToast({
      variant: 'success',
      message: `${stu?.displayName || 'Student'} added to batch.`,
    });
  }

  async function handleAddTimetable(e: FormEvent) {
    e.preventDefault();
    const bId = slotBatchId || batches[0]?.id;
    if (!onCreateTimetableSlot || !bId) return;
    const targetBatch = batches.find((b) => b.id === bId);
    await onCreateTimetableSlot({
      id: `slot_${Date.now()}`,
      instituteId: institute.id,
      batchId: bId,
      subject: slotSubject.trim() || targetBatch?.subject || 'General',
      dayOfWeek: slotDay,
      timeRange: slotTime.trim(),
      room: slotRoom.trim() || targetBatch?.room || 'Hall A',
      teacherId: targetBatch?.teacherId || currentUser.uid,
      teacherName: targetBatch?.teacherName || currentUser.displayName,
    });
    setToast({ variant: 'success', message: 'Timetable slot added.' });
  }

  async function handleSaveAttendanceRollCall() {
    const bId = attBatchId || batches[0]?.id;
    if (!bId) return;
    const batchStudents = enrollments
      .filter((e) => e.batchId === bId && e.status === 'active')
      .map((e) => ({
        uid: e.studentId,
        name: e.studentName || users.find((u) => u.uid === e.studentId)?.displayName || e.studentId,
      }));
    if (batchStudents.length === 0) return;

    const entries: Array<Omit<AttendanceRecord, 'createdAt' | 'updatedAt'>> = batchStudents.map(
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

    const absentEntries = entries.filter((e) => e.status === 'absent');
    if (absentEntries.length > 0) {
      const batchName = batches.find((b) => b.id === bId)?.name || 'Assigned Batch';
      const queueItems: DispatchModalPayload[] = absentEntries.map((absentEntry) => {
        const stuUser = users.find((u) => u.uid === absentEntry.studentId);
        const linkedParent = users.find(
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

    setToast({
      variant: 'success',
      message:
        absentEntries.length > 0
          ? `Attendance saved for ${batchStudents.length} student(s). ${absentEntries.length} Absent Alert message(s) auto-prepared for review.`
          : `Attendance saved for ${batchStudents.length} student(s).`,
    });
  }

  async function handleSaveTeacherAtt(teacher: UserProfile, status: TeacherAttendanceStatus) {
    if (!onMarkTeacherAttendance) return;
    await onMarkTeacherAttendance({
      id: `tatt_${teacher.uid}_${teacherAttDate}`,
      instituteId: institute.id,
      teacherId: teacher.uid,
      teacherName: teacher.displayName,
      date: teacherAttDate,
      status,
      checkInTime: status === 'present' || status === 'late' ? new Date().toTimeString().slice(0, 5) : undefined,
      markedBy: currentUser.uid,
      notes: `Marked by ${currentUser.displayName}`,
    });
    setToast({
      variant: 'success',
      message: `Marked ${teacher.displayName} as ${status.replace('_', ' ')} for ${teacherAttDate}.`,
    });
  }

  async function handleSendNotice(e: FormEvent) {
    e.preventDefault();
    if (!noticeTitle.trim() || !noticeBody.trim()) return;
    await onBroadcastNotice({
      title: noticeTitle.trim(),
      body: noticeBody.trim(),
      audience: noticeAudience,
      priority: noticePriority,
      whatsappDispatched: false,
    });
    setNoticeTitle('');
    setNoticeBody('');
    setToast({ variant: 'success', message: 'Notice published to selected portals.' });
  }

  const catalogSubjects = institute.subjectsCatalog || [
    'Physics',
    'Chemistry',
    'Mathematics',
    'Biology',
    'English',
  ];

  const inspectedStudent = inspectedUser?.role === 'student' ? inspectedUser : null;

  return (
    <div className="space-y-6">
      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        danger={confirmState?.danger}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => {
          const action = confirmState?.onConfirm;
          setConfirmState(null);
          if (action) void action();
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

      <StudentProfileModal
        open={Boolean(inspectedStudent)}
        student={inspectedStudent}
        institute={institute}
        users={users}
        batches={batches}
        enrollments={enrollments}
        attendance={attendance}
        fees={fees}
        exams={examResults}
        testAttempts={testAttempts}
        assessments={performanceAssessments}
        onClose={() => setInspectedUser(null)}
        onLogIndividualWhatsApp={onLogIndividualWhatsApp}
      />

      {inspectedUser && inspectedUser.role !== 'student' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={`Profile details for ${inspectedUser.displayName}`}
        >
          <div className="surface-card w-full max-w-lg p-6 space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div className="space-y-1">
                <p className="text-xs uppercase tracking-wider font-semibold text-[#1D4ED8]">
                  {inspectedUser.role} Profile
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-xl font-bold text-[#0F172A]">
                    {inspectedUser.displayName}
                  </h3>
                  {resolveUserMemberCode(inspectedUser) && (
                    <span className="px-2 py-0.5 rounded bg-[#EFF6FF] border border-[#BFDBFE] font-mono-tabular text-xs font-bold text-[#1D4ED8]">
                      {resolveUserMemberCode(inspectedUser)}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#64748B]">
                  {inspectedUser.email} {inspectedUser.phone ? `· ${inspectedUser.phone}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedUser(null)}
                aria-label="Close member details"
                className="p-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {inspectedUser.role === 'teacher' ? (
              (() => {
                const tStats = computeTeacherAttendanceStats(teacherAttendance, inspectedUser.uid);
                return (
                  <div className="space-y-3 text-xs">
                    <div className="surface-inset p-3 space-y-1">
                      <p className="font-semibold text-[#0F172A]">Assigned Batches</p>
                      <p className="text-[#475569]">
                        {batches
                          .filter((b) => b.teacherId === inspectedUser.uid || (inspectedUser.assignedBatchIds || []).includes(b.id))
                          .map((b) => `${b.name} (${b.subject})`)
                          .join(', ') || 'No batches assigned yet'}
                      </p>
                    </div>
                    <div className="surface-inset p-3 space-y-1">
                      <p className="font-semibold text-[#0F172A]">Teacher Attendance</p>
                      <p className="font-mono-tabular text-sm font-bold text-[#1D4ED8]">
                        {tStats.totalDays > 0
                          ? `${tStats.attendanceRate}% (${tStats.presentDays}P · ${tStats.lateDays}L · ${tStats.leaveDays} Leave)`
                          : 'No check-ins recorded'}
                      </p>
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="surface-inset p-3 text-xs text-[#475569]">
                Linked Students:{' '}
                {Array.from(
                  new Set(
                    (inspectedUser.linkedStudentIds || [])
                      .map((id) => users.find((u) => u.uid === id || u.linkedProfileUid === id)?.displayName || id)
                  )
                ).join(', ') || 'None linked yet'}
              </div>
            )}
          </div>
        </div>
      )}

      <SectionHeader
        eyebrow={`Institute Office · ${institute.name}`}
        title={`Welcome, ${currentUser.displayName}`}
        description={`Managing ${students.length} students, ${teachers.length} teachers, and ${batches.length} batches in ${currencyCode}.`}
        actions={
          <button
            type="button"
            onClick={() => onNavigateTab('people')}
            className="min-h-[40px] px-4 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Users className="w-4 h-4 text-[#1D4ED8]" />
            <span>Students &amp; Staff</span>
          </button>
        }
      />

      {toast && (
        <ToastBanner
          variant={toast.variant}
          message={toast.message}
          onDismiss={() => setToast(null)}
        />
      )}

      {activeTab === 'account' && (
        <AccountSettingsPanel
          currentUser={currentUser}
          institute={institute}
          onUpdateProfile={onUpdateProfile}
          onUpdateInstitute={onUpdateInstitute}
          onExportBackup={onExportBackup}
          onRestoreBackup={onRestoreBackup}
          onLogout={onLogout}
        />
      )}

      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          <InstituteBrandBanner
            logoUrl={institute.logoUrl}
            instituteName={institute.name}
            tagline={institute.tagline}
            portalLabel="Owner Portal"
            greeting={`Welcome, ${currentUser.displayName}`}
            subtitle={`${students.length} students · ${batches.length} batches · AY ${institute.academicYear || '2026-2027'}`}
          />

          <SmartAlertsFeed
            alerts={smartAlerts}
            title="Institute Priority Alerts"
            compact
            onSelectTab={onNavigateTab}
            onOpenDispatch={(payload) => setDispatchPayload(payload)}
            onLogConfirmed={onLogIndividualWhatsApp ? handleAlertConfirmedLog : undefined}
            onInspectStudent={(sid) => {
              const found = users.find((u) => u.uid === sid);
              if (found) setInspectedUser(found);
            }}
          />

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[#0F172A]">
                Key Overview
              </h2>
              {testStudents.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Dashboard financial scope">
                  {(
                    [
                      { id: 'all', label: `All (${students.length})` },
                      { id: 'real', label: `Active (${realStudents.length} · ${formatCurrency(feeAnalytics.real.totalFeesCollected, currencyCode)})` },
                      { id: 'test', label: `Other (${testStudents.length} · ${formatCurrency(feeAnalytics.test.totalFeesCollected, currencyCode)})` },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setDashboardFeeScope(item.id)}
                      className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                        dashboardFeeScope === item.id
                          ? 'bg-[#1D4ED8] text-white'
                          : 'bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <StatCard
                label="Total Students"
                value={
                  dashboardFeeScope === 'real'
                    ? realStudents.length
                    : dashboardFeeScope === 'test'
                      ? testStudents.length
                      : students.length
                }
                sublabel={
                  testStudents.length > 0
                    ? `${students.length} enrolled students`
                    : `${students.length} active students across ${batches.length} batches`
                }
                icon={GraduationCap}
                tone="blue"
                onClick={() => onNavigateTab('people')}
              />
              <StatCard
                label="Present Students"
                value={todayPresentCount}
                sublabel={`Today (${todayIso}) · ${attendanceAnalytics.overallRate}% overall`}
                icon={CalendarCheck2}
                tone="emerald"
                onClick={() => onNavigateTab('attendance')}
              />
              <StatCard
                label="Absent Students"
                value={todayAbsentCount}
                sublabel={`Today (${todayIso}) · Review parent alerts`}
                icon={Bell}
                tone={todayAbsentCount > 0 ? 'rose' : 'emerald'}
                onClick={() => onNavigateTab('attendance')}
              />
              <StatCard
                label="Fees Collected"
                value={formatCurrency(feeAnalytics.scoped.totalFeesCollected, currencyCode)}
                sublabel={`${feeAnalytics.collectionRatePercent}% collected`}
                icon={IndianRupee}
                tone="emerald"
                onClick={() => onNavigateTab('fees')}
              />
              <StatCard
                label="Pending Fees"
                value={formatCurrency(feeAnalytics.scoped.pendingFeeAmount, currencyCode)}
                sublabel={`${feeAnalytics.scoped.pendingStudentsCount} pending accounts`}
                icon={CalendarClock}
                tone="amber"
                onClick={() => onNavigateTab('fees')}
              />
              <StatCard
                label="Late Fees"
                value={formatCurrency(feeAnalytics.scoped.lateFeeTotal, currencyCode)}
                sublabel={`${feeAnalytics.scoped.overdueStudentsCount} overdue · ₹${institute.overdueDailyLateFee ?? 25}/day`}
                icon={IndianRupee}
                tone="rose"
                onClick={() => onNavigateTab('fees')}
              />
              <StatCard
                label="Total Parents"
                value={parents.length}
                sublabel="Linked family accounts"
                icon={UserCheck}
                tone="blue"
                onClick={() => onNavigateTab('people')}
              />
              <StatCard
                label="Total Teachers"
                value={teachers.length}
                sublabel={`${batches.length} total batches`}
                icon={Users}
                tone="emerald"
                onClick={() => onNavigateTab('people')}
              />
            </div>
          </div>

          <AlertsWorkspacePanel
            title="Absent Alerts & Fee Reminder Dashboard"
            institute={institute}
            alerts={smartAlerts}
            fees={fees}
            users={users}
            alertStatuses={alertStatuses}
            onUpdateAlertStatus={updateAlertStatus}
            onOpenDispatch={(payload) => setDispatchPayload(payload)}
            onLogConfirmed={onLogIndividualWhatsApp ? handleAlertConfirmedLog : undefined}
            onInspectStudent={(sid) => {
              const found = users.find((u) => u.uid === sid);
              if (found) setInspectedUser(found);
            }}
            onQuickRecordFeePayment={() => onNavigateTab('fees')}
            compact
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-7 surface-card p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0F172A]">
                    Monthly Fee Collection
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Collected vs unpaid {currencyCode} tuition by month.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('fees')}
                  className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Open Fees →
                </button>
              </div>
              <RevenueBarChart data={revenueSeries} currencyCode={currencyCode} />
            </section>

            <section className="lg:col-span-5 surface-card p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0F172A]">
                    Attendance Overview
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Across {attendanceAnalytics.total} recorded entries.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('attendance')}
                  className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Reports →
                </button>
              </div>
              <AttendanceDonutChart summary={attendanceAnalytics} />
            </section>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <RecentMessagesCard
              title="Recent Messages"
              subtitle="Click any SMS or WhatsApp record to view complete details."
              maxItems={5}
              showFilterTabs={false}
              communications={communications}
              messageLogs={messageLogs}
              senderFallbackName={`${institute.name} Desk`}
              senderFallbackRole="owner"
            />

            <section className="surface-card p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-[#1D4ED8]" />
                  <span>Upcoming Progress Reminders</span>
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateTab('performance')}
                  className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Manage Reminders →
                </button>
              </div>

              {(() => {
                const upcomingReminders = enrichAndSortProgressReminders(progressReminders, todayIso)
                  .filter((r) => r.status === 'scheduled')
                  .slice(0, 4);

                if (upcomingReminders.length === 0) {
                  return (
                    <EmptyState
                      icon={CalendarClock}
                      title="No upcoming progress reminders"
                      description="Schedule custom, monthly, or month-end student progress reminders in the Performance tab."
                    />
                  );
                }

                return (
                  <div className="divide-y divide-[#E2E8F0]">
                    {upcomingReminders.map((rem) => {
                      const stu = users.find((u) => u.uid === rem.studentId);
                      const parent = users.find(
                        (u) =>
                          u.role === 'parent' &&
                          (u.linkedStudentIds || []).includes(rem.studentId)
                      );
                      const stuStats = computeStudentAttendanceStats(
                        rem.studentId,
                        rem.studentName,
                        attendance
                      );
                      const stuExams = computeStudentExamAverage(examResults, rem.studentId);
                      const stuExamList = examResults.filter((e) => e.studentId === rem.studentId);
                      const stuAssessments = performanceAssessments.filter(
                        (a) => a.studentId === rem.studentId
                      );
                      const fallbackStudent: UserProfile = stu || {
                        uid: rem.studentId,
                        email: '',
                        displayName: rem.studentName,
                        phone: rem.studentPhone || '',
                        role: 'student',
                        notifyOnAbsence: true,
                        notifyOnNotices: true,
                      };
                      const badgeCls = rem.isOverdue
                        ? 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]'
                        : rem.isDueToday
                          ? 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
                          : 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]';
                      const badgeText = rem.isOverdue
                        ? 'Overdue'
                        : rem.isDueToday
                          ? 'Due Today'
                          : `In ${rem.daysUntil}d`;

                      return (
                        <div key={rem.id} className="py-3 first:pt-0 last:pb-0 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#0F172A] truncate">
                                {rem.title} · {rem.studentName}
                              </p>
                              <p className="text-[11px] text-[#64748B] font-mono-tabular">
                                {rem.reminderDate} ·{' '}
                                {rem.recurrence === 'month_end'
                                  ? 'Month-End'
                                  : rem.recurrence === 'monthly'
                                    ? 'Monthly'
                                    : 'One-Time'}
                              </p>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase shrink-0 ${badgeCls}`}
                            >
                              {badgeText}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                downloadAcademicReportPdf({
                                  instituteName: institute.name,
                                  student: fallbackStudent,
                                  stats: stuStats,
                                  examStats: stuExams,
                                  assessments: stuAssessments,
                                  exams: stuExamList,
                                })
                              }
                              className="min-h-[30px] px-2.5 py-1 rounded border border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#0F172A] hover:bg-[#EFF6FF] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Download className="w-3 h-3 text-[#1D4ED8]" />
                              <span>Download PDF</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const msg = buildProgressReportWhatsAppMessage({
                                  instituteName: institute.name,
                                  studentName: rem.studentName,
                                  studentCode: stu ? resolveStudentAdmissionId(stu) : rem.studentCode,
                                  batchName: stu?.course || rem.batchName,
                                  recipientRole: 'parent',
                                  attendanceRate: stuStats.attendanceRate,
                                  examAverage: stuExams.averagePercent,
                                  latestRemark: stuAssessments[0]?.remarks,
                                  reportPeriod: rem.reminderDate,
                                });
                                setDispatchPayload({
                                  categoryLabel: 'Progress Report · Share with Parent',
                                  categoryTone: 'info',
                                  studentName: rem.studentName,
                                  studentCode: stu ? resolveStudentAdmissionId(stu) : undefined,
                                  parentName: parent?.displayName || 'Parent',
                                  recipientPhone: parent?.phone || stu?.parentPhone || stu?.phone,
                                  defaultMessage: msg,
                                  isDemoData: Boolean(stu?.isTestAccount),
                                  onLogConfirmed: onLogIndividualWhatsApp
                                    ? async (ch, finalMsg) => {
                                        await onLogIndividualWhatsApp({
                                          recipient: parent || stu || currentUser,
                                          student: stu || currentUser,
                                          subject: `Progress Report: ${rem.studentName}`,
                                          body: finalMsg,
                                          category: 'general',
                                          channel: ch,
                                        });
                                      }
                                    : undefined,
                                });
                              }}
                              className="min-h-[30px] px-2.5 py-1 rounded bg-[#15803D] text-white text-[11px] font-semibold hover:bg-[#166534] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <MessageCircle className="w-3 h-3" />
                              <span>Share WhatsApp</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </section>

            <section className="surface-card p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-[#1D4ED8]" />
                  <span>Student Performance Summary</span>
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateTab('performance')}
                  className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                >
                  Analytics →
                </button>
              </div>
              {examResults.length === 0 ? (
                <p className="text-xs text-[#64748B]">No examination scores published yet.</p>
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {examResults.slice(0, 5).map((ex) => {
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

            <section className="surface-card p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#1D4ED8]" />
                  <span>Recent Activity</span>
                </h2>
              </div>
              {recentActivities.length === 0 ? (
                <EmptyState
                  icon={Activity}
                  title="No recent activity yet"
                  description="Invoices, announcements, and exams will appear here automatically."
                />
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {recentActivities.slice(0, 5).map((act) => (
                    <div key={act.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0F172A] truncate">{act.title}</p>
                        <p className="text-[#64748B] truncate">{act.subtitle}</p>
                      </div>
                      <span className="font-mono-tabular text-[#1D4ED8] font-medium shrink-0">
                        {act.dateLabel || '—'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {activeTab === 'people' && (
        <div className="space-y-6">
          {onProvisionTestAccounts && onSendOwnerDirectMessage && (
            <OwnerTestLab
              institute={institute}
              currentUser={currentUser}
              users={users}
              batches={batches}
              enrollments={enrollments}
              onProvisionTestAccounts={onProvisionTestAccounts}
              onSendDirectCommunication={onSendOwnerDirectMessage}
              onSwitchToAccountPortal={onSwitchToAccountPortal}
            />
          )}

          <section className="surface-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#1D4ED8]" />
                  <span>Create Accounts &amp; Role Invitations</span>
                </h2>
                <p className="text-xs text-[#64748B]">
                  Auto-generate unique role IDs and send individual role-locked WhatsApp portal links.
                </p>
              </div>
              {createAccountTab !== 'google' && (
                <span className="px-2.5 py-1 rounded-md bg-[#EFF6FF] border border-[#BFDBFE] font-mono-tabular text-xs font-bold text-[#1D4ED8]">
                  Next ID:{' '}
                  {createAccountTab === 'teacher'
                    ? nextTeacherIdPreview
                    : createAccountTab === 'parent'
                      ? nextParentIdPreview
                      : nextAdmissionIdPreview}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Account creation role">
              {(
                [
                  { id: 'student', label: 'Admit Student' },
                  { id: 'teacher', label: 'Add Teacher' },
                  { id: 'parent', label: 'Add Parent' },
                  { id: 'google', label: 'Google Email Invite' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={createAccountTab === tab.id}
                  onClick={() => setCreateAccountTab(tab.id)}
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    createAccountTab === tab.id
                      ? 'bg-[#1D4ED8] text-white'
                      : 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {lastCreatedAccount && (
              <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 text-xs">
                  <p className="font-bold text-[#15803D] capitalize">
                    {lastCreatedAccount.role} Created · ID: {lastCreatedAccount.memberCode}
                  </p>
                  <p className="text-[#166534]">
                    {lastCreatedAccount.profile.displayName} ({lastCreatedAccount.profile.phone}) can sign in via their exclusive WhatsApp portal link with OTP verification.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={issuingInviteUid === lastCreatedAccount.profile.uid}
                    onClick={() =>
                      void handleOpenRoleInviteWhatsApp(
                        lastCreatedAccount.profile,
                        {
                          inviteUrl: lastCreatedAccount.inviteUrl,
                          tokenId: lastCreatedAccount.tokenId,
                          memberCode: lastCreatedAccount.memberCode,
                        },
                        'whatsapp'
                      )
                    }
                    className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#16A34A] text-white text-xs font-semibold hover:bg-[#15803D] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Send WhatsApp Invite</span>
                  </button>
                  <button
                    type="button"
                    disabled={issuingInviteUid === lastCreatedAccount.profile.uid}
                    onClick={() =>
                      void handleOpenRoleInviteWhatsApp(
                        lastCreatedAccount.profile,
                        {
                          inviteUrl: lastCreatedAccount.inviteUrl,
                          tokenId: lastCreatedAccount.tokenId,
                          memberCode: lastCreatedAccount.memberCode,
                        },
                        'sms'
                      )
                    }
                    className="min-h-[36px] px-3.5 py-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Normal SMS Invite</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectedUser(lastCreatedAccount.profile)}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#BBF7D0] bg-white text-xs font-semibold text-[#15803D] hover:bg-[#DCFCE7] cursor-pointer"
                  >
                    Open Profile
                  </button>
                </div>
              </div>
            )}

            {createAccountTab === 'student' && onCreateStudentAdmission && (
              <div className="space-y-3">
                {admitError && (
                  <ToastBanner
                    variant="error"
                    message={admitError}
                    onDismiss={() => setAdmitError(null)}
                  />
                )}
                <form onSubmit={(e) => void handleAdmitStudent(e)} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <input
                    type="text"
                    required
                    placeholder="Student Full Name *"
                    value={admName}
                    onChange={(e) => setAdmName(e.target.value)}
                    className="min-h-[42px] input-field px-3 py-1.5 text-sm"
                  />
                  <input
                    type="tel"
                    required
                    placeholder="Student Mobile (+91 10-digit) *"
                    value={admPhone}
                    onChange={(e) => setAdmPhone(e.target.value)}
                    className="min-h-[42px] input-field px-3 py-1.5 text-sm font-mono-tabular"
                  />
                  <input
                    type="email"
                    placeholder="Student Email (optional)"
                    value={admEmail}
                    onChange={(e) => setAdmEmail(e.target.value)}
                    className="min-h-[42px] input-field px-3 py-1.5 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Course / Class (e.g. Class 12 JEE)"
                    value={admCourse}
                    onChange={(e) => setAdmCourse(e.target.value)}
                    className="min-h-[42px] input-field px-3 py-1.5 text-sm"
                  />
                  <select
                    aria-label="Student gender"
                    value={admGender}
                    onChange={(e) => setAdmGender(e.target.value as UserGender)}
                    className="min-h-[42px] input-field px-3 py-1.5 text-sm"
                  >
                    <option value="boy">Gender: Boy (Boy Avatar)</option>
                    <option value="girl">Gender: Girl (Girl Avatar)</option>
                    <option value="other">Gender: Other</option>
                  </select>
                  <select
                    aria-label="Assign initial batch"
                    value={admBatchId}
                    onChange={(e) => setAdmBatchId(e.target.value)}
                    className="min-h-[42px] input-field px-3 py-1.5 text-sm"
                  >
                    <option value="">Assign Batch (Optional)</option>
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.subject})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Parent Name (optional)"
                    value={admParentName}
                    onChange={(e) => setAdmParentName(e.target.value)}
                    className="min-h-[42px] input-field px-3 py-1.5 text-sm"
                  />
                  <input
                    type="tel"
                    placeholder="Parent Mobile (optional)"
                    value={admParentPhone}
                    onChange={(e) => setAdmParentPhone(e.target.value)}
                    className="min-h-[42px] input-field px-3 py-1.5 text-sm font-mono-tabular"
                  />
                  <input
                    type="email"
                    placeholder="Parent Email (optional)"
                    value={admParentEmail}
                    onChange={(e) => setAdmParentEmail(e.target.value)}
                    className="min-h-[42px] input-field px-3 py-1.5 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Class / Standard (optional)"
                    value={admClassName}
                    onChange={(e) => setAdmClassName(e.target.value)}
                    className="min-h-[42px] input-field px-3 py-1.5 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Home Address (optional)"
                    value={admAddress}
                    onChange={(e) => setAdmAddress(e.target.value)}
                    className="min-h-[42px] input-field px-3 py-1.5 text-sm sm:col-span-2"
                  />
                  <button
                    type="submit"
                    disabled={admitting}
                    className="sm:col-span-2 lg:col-span-4 min-h-[42px] px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold hover:bg-[#1E40AF] disabled:opacity-60 cursor-pointer"
                  >
                    {admitting ? 'Generating Admission ID...' : `Admit Student & Generate ${nextAdmissionIdPreview}`}
                  </button>
                </form>
              </div>
            )}

            {createAccountTab === 'teacher' && (
              <div className="space-y-3">
                {teacherError && (
                  <ToastBanner
                    variant="error"
                    message={teacherError}
                    onDismiss={() => setTeacherError(null)}
                  />
                )}
                <form onSubmit={(e) => void handleCreateTeacher(e)} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <input
                    type="text"
                    required
                    placeholder="Teacher Full Name *"
                    value={tchName}
                    onChange={(e) => setTchName(e.target.value)}
                    className="min-h-[42px] input-field px-3 py-1.5 text-sm"
                  />
                  <input
                    type="tel"
                    required
                    placeholder="Teacher Mobile (+91 10-digit) *"
                    value={tchPhone}
                    onChange={(e) => setTchPhone(e.target.value)}
                    className="min-h-[42px] input-field px-3 py-1.5 text-sm font-mono-tabular"
                  />
                  <input
                    type="email"
                    placeholder="Email (optional)"
                    value={tchEmail}
                    onChange={(e) => setTchEmail(e.target.value)}
                    className="min-h-[42px] input-field px-3 py-1.5 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Subjects (e.g. Physics, Math)"
                    value={tchSubjects}
                    onChange={(e) => setTchSubjects(e.target.value)}
                    className="min-h-[42px] input-field px-3 py-1.5 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={creatingTeacher || !onCreateTeacherAccount}
                    className="sm:col-span-2 lg:col-span-4 min-h-[42px] px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold hover:bg-[#1E40AF] disabled:opacity-60 cursor-pointer"
                  >
                    {creatingTeacher ? 'Creating Teacher Account...' : `Create Teacher & Generate ${nextTeacherIdPreview}`}
                  </button>
                </form>
              </div>
            )}

            {createAccountTab === 'parent' && (
              <div className="space-y-3">
                {parentError && (
                  <ToastBanner
                    variant="error"
                    message={parentError}
                    onDismiss={() => setParentError(null)}
                  />
                )}
                <form onSubmit={(e) => void handleCreateParent(e)} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <input
                      type="text"
                      required
                      placeholder="Parent Full Name *"
                      value={parName}
                      onChange={(e) => setParName(e.target.value)}
                      className="min-h-[42px] input-field px-3 py-1.5 text-sm"
                    />
                    <input
                      type="tel"
                      required
                      placeholder="Parent Mobile (+91 10-digit) *"
                      value={parPhone}
                      onChange={(e) => setParPhone(e.target.value)}
                      className="min-h-[42px] input-field px-3 py-1.5 text-sm font-mono-tabular"
                    />
                    <input
                      type="email"
                      placeholder="Parent Email (optional)"
                      value={parEmail}
                      onChange={(e) => setParEmail(e.target.value)}
                      className="min-h-[42px] input-field px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div className="surface-inset p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#0F172A]">
                        Link Children ({parLinkedStudentIds.length} selected) *
                      </p>
                      <span className="text-[11px] text-[#64748B]">
                        Select one or more registered students
                      </span>
                    </div>
                    {students.length === 0 ? (
                      <p className="text-xs text-[#64748B]">Admit a student first to link them to a parent account.</p>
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
                    disabled={creatingParent || !onCreateParentAccount || parLinkedStudentIds.length === 0}
                    className="w-full min-h-[42px] px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold hover:bg-[#1E40AF] disabled:opacity-60 cursor-pointer"
                  >
                    {creatingParent ? 'Creating Parent Account...' : `Create Parent & Generate ${nextParentIdPreview}`}
                  </button>
                </form>
              </div>
            )}

            {createAccountTab === 'google' && (
              <form onSubmit={(e) => void handleAddMember(e)} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                <input
                  type="text"
                  required
                  placeholder="Full Name"
                  value={invName}
                  onChange={(e) => setInvName(e.target.value)}
                  className="min-h-[42px] input-field px-3 py-1.5 text-sm"
                />
                <input
                  type="email"
                  required
                  placeholder="Google Email Address"
                  value={invEmail}
                  onChange={(e) => setInvEmail(e.target.value)}
                  className="min-h-[42px] input-field px-3 py-1.5 text-sm"
                />
                <input
                  type="tel"
                  placeholder="WhatsApp / Phone (+91...)"
                  value={invPhone}
                  onChange={(e) => setInvPhone(e.target.value)}
                  className="min-h-[42px] input-field px-3 py-1.5 text-sm"
                />
                <select
                  aria-label="Member role"
                  value={invRole}
                  onChange={(e) => setInvRole(e.target.value as UserRole)}
                  className="min-h-[42px] input-field px-3 py-1.5 text-sm"
                >
                  <option value="teacher">Teacher</option>
                  <option value="parent">Parent</option>
                  <option value="student">Student (Google Invite)</option>
                  <option value="owner">Co-Owner / Admin</option>
                </select>
                <button
                  type="submit"
                  className="min-h-[42px] px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold hover:bg-[#1E40AF] cursor-pointer whitespace-nowrap"
                >
                  Save Invite
                </button>
                {invRole === 'parent' && students.length > 0 && (
                  <select
                    aria-label="Link student to parent"
                    value={invStudentId}
                    onChange={(e) => setInvStudentId(e.target.value)}
                    className="sm:col-span-2 lg:col-span-5 min-h-[42px] input-field px-3 py-1.5 text-sm"
                  >
                    <option value="">Link Child Student (Optional)</option>
                    {students.map((s) => {
                      const aid = resolveStudentAdmissionId(s);
                      return (
                        <option key={s.uid} value={s.uid}>
                          {s.displayName} {aid ? `(${aid})` : ''} · {s.email}
                        </option>
                      );
                    })}
                  </select>
                )}
              </form>
            )}
          </section>

          {pendingStudentOtps.length > 0 && (
            <section className="surface-card p-6 space-y-4 border-[#BFDBFE] bg-[#F8FAFC]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
                <div>
                  <h2 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#1D4ED8]" />
                    <span>Pending Verification OTPs ({pendingStudentOtps.length})</span>
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Share temporary 6-digit OTPs on WhatsApp so students, teachers, or parents can verify and set their own password.
                  </p>
                </div>
                {onRefreshPendingOtps && (
                  <button
                    type="button"
                    disabled={refreshingOtps}
                    onClick={() => {
                      setRefreshingOtps(true);
                      void onRefreshPendingOtps().finally(() => setRefreshingOtps(false));
                    }}
                    className="min-h-[34px] px-3 py-1 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F1F5F9] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[#1D4ED8]" />
                    <span>{refreshingOtps ? 'Refreshing...' : 'Refresh OTPs'}</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {pendingStudentOtps.map((item) => {
                  const code = item.memberCode || item.admissionId;
                  const roleTitle = item.role === 'teacher' ? 'teacher' : item.role === 'parent' ? 'parent' : 'student';
                  const waText = `Hello ${item.displayName}, your ${institute.name} ${roleTitle} verification OTP (${item.purpose === 'forgot_password' ? 'Password Reset' : 'First-Time Login'}) is: ${item.otp}. It expires in 10 minutes. Use this OTP to set your own password. Never share your password with anyone.`;
                  return (
                    <div key={`${item.uid}_${item.expiresAt}`} className="bg-white rounded-xl border border-[#E2E8F0] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="space-y-0.5">
                        <p className="font-semibold text-[#0F172A]">
                          {item.displayName}{' '}
                          <span className="font-mono-tabular text-[#1D4ED8]">({code})</span>
                        </p>
                        <p className="text-[#64748B] font-mono-tabular capitalize">
                          {roleTitle} · {item.phone || 'Mobile'} · {item.purpose === 'forgot_password' ? 'Password Reset' : 'First-Time OTP'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-1 rounded-md bg-[#EFF6FF] border border-[#BFDBFE] font-mono-tabular text-sm font-bold text-[#1D4ED8] tracking-wider">
                          {item.otp}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (typeof navigator !== 'undefined' && navigator.clipboard) {
                              void navigator.clipboard.writeText(item.otp);
                              setToast({ variant: 'success', message: `Copied OTP for ${code}.` });
                            }
                          }}
                          aria-label={`Copy OTP for ${item.displayName}`}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {item.phone && sanitizePhoneForWhatsApp(item.phone).length >= 10 && (
                          <>
                            <button
                              type="button"
                              onClick={() => launchWhatsAppChat(item.phone, waText)}
                              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#16A34A] text-white font-semibold hover:bg-[#15803D] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>WhatsApp OTP</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => launchNativeSmsApp(item.phone, waText)}
                              className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] font-semibold hover:bg-[#DBEAFE] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>Normal SMS OTP</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <section className="surface-card overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#1D4ED8]" />
                  <span>Institute Directory ({filteredUsers.length})</span>
                </h2>
                <p className="text-xs text-[#64748B]">
                  {students.length} students · {teachers.length} teachers · {parents.length} parents
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    placeholder="Search name, ID, phone..."
                    value={peopleSearch}
                    onChange={(e) => setPeopleSearch(e.target.value)}
                    className="min-h-[38px] input-field pl-8 pr-3 text-xs w-56"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsvFile(
                      'Aditya_Coaching_Students.csv',
                      buildStudentsCsv(canonicalUsers, enrollments, batches)
                    )
                  }
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] text-xs font-semibold text-[#15803D] hover:bg-[#DCFCE7] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            <div className="px-6 py-3 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFC]">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: `All (${canonicalUsers.length})` },
                    { id: 'student', label: `Students (${students.length})` },
                    { id: 'teacher', label: `Teachers (${teachers.length})` },
                    { id: 'parent', label: `Parents (${parents.length})` },
                    { id: 'owner', label: `Admins (${canonicalUsers.filter((u) => u.role === 'owner').length})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPeopleRoleFilter(tab.id)}
                    className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                      peopleRoleFilter === tab.id
                        ? 'bg-[#1D4ED8] text-white'
                        : 'bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {testStudents.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter directory records">
                  {(
                    [
                      { id: 'all', label: 'All Records' },
                      { id: 'real', label: 'Primary Records' },
                      { id: 'test', label: 'Other Records' },
                    ] as const
                  ).map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => setPeopleScopeFilter(sc.id)}
                      className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                        peopleScopeFilter === sc.id
                          ? 'bg-[#0F172A] text-white'
                          : 'bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {filteredUsers.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No matching members"
                description="Try clearing the search box, switching scope, or adding a new member above."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                      <th className="py-3 px-6 font-semibold">Member &amp; Role ID</th>
                      <th className="py-3 px-4 font-semibold">Phone</th>
                      <th className="py-3 px-4 font-semibold">Portal Role</th>
                      <th className="py-3 px-4 font-semibold">Linked Children / Scope</th>
                      <th className="py-3 px-6 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredUsers.map((u) => {
                      const memberCode = resolveUserMemberCode(u);
                      const isPortalMember =
                        u.role === 'student' || u.role === 'teacher' || u.role === 'parent';
                      const hasWaPhone =
                        sanitizePhoneForWhatsApp(u.phone || u.parentPhone || '').length >= 10;
                      const isInactive = u.status === 'inactive' || u.status === 'suspended';
                      const isPendingVerification = u.status === 'pending_verification';
                      const invStatus = resolveMemberInvitationStatus(u);
                      const invExpires =
                        invitationStatuses[u.uid]?.invitationExpiresAt ||
                        u.invitationExpiresAt;
                      const statusLabel = isInactive
                        ? 'Inactive'
                        : isPendingVerification
                          ? 'Pending OTP'
                          : computeParentInviteDisplayStatus(invStatus, invExpires);

                      const linkedChildrenList =
                        u.role === 'parent'
                          ? Array.from(
                              new Map(
                                (u.linkedStudentIds || [])
                                  .map((sid) =>
                                    students.find((s) => s.uid === sid || s.linkedProfileUid === sid)
                                  )
                                  .filter((s): s is UserProfile => Boolean(s))
                                  .map((s) => [s.uid, s] as const)
                              ).values()
                            )
                          : [];

                      return (
                        <tr key={u.uid} className="hover:bg-[#F8FAFC]">
                          <td className="py-3 px-6">
                            <div className="flex flex-wrap items-center gap-2">
                              <UserAvatar user={u} size="xs" />
                              <button
                                type="button"
                                onClick={() => setInspectedUser(u)}
                                className="font-semibold text-[#0F172A] hover:text-[#1D4ED8] cursor-pointer text-left"
                              >
                                {u.displayName}
                              </button>
                              {memberCode && (
                                <span className="px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] font-mono-tabular text-[10px] font-bold">
                                  {memberCode}
                                </span>
                              )}
                              {u.relationship && (
                                <span className="px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1] text-[10px] font-semibold">
                                  {u.relationship}
                                </span>
                              )}
                              {isPortalMember && (
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                                    isInactive || invStatus === 'revoked'
                                      ? 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]'
                                      : invStatus === 'activated'
                                        ? 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]'
                                        : invStatus === 'sent'
                                          ? 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]'
                                          : 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
                                  }`}
                                >
                                  {statusLabel}
                                </span>
                              )}
                            </div>
                            <p className="text-[#64748B]">{u.email}</p>
                          </td>
                          <td className="py-3 px-4 font-mono-tabular text-[#475569]">
                            {u.phone || '—'}
                          </td>
                          <td className="py-3 px-4">
                            <select
                              aria-label={`Change role for ${u.displayName}`}
                              value={u.role}
                              onChange={(e) => {
                                const nextRole = e.target.value as UserRole;
                                setConfirmState({
                                  title: `Change portal role for ${u.displayName}?`,
                                  description: `This immediately updates ${u.displayName}'s portal access from ${u.role.toUpperCase()} to ${nextRole.toUpperCase()}.`,
                                  confirmLabel: 'Update Role',
                                  danger: nextRole === 'owner',
                                  onConfirm: async () => {
                                    await onUpdateUser(u.uid, { role: nextRole });
                                    setToast({
                                      variant: 'success',
                                      message: `Updated ${u.displayName}'s role to ${nextRole}.`,
                                    });
                                  },
                                });
                              }}
                              className="min-h-[36px] input-field px-2.5 py-1 text-xs font-semibold text-[#1D4ED8] capitalize"
                            >
                              <option value="owner">Owner / Admin</option>
                              <option value="teacher">Teacher</option>
                              <option value="student">Student</option>
                              <option value="parent">Parent</option>
                            </select>
                          </td>
                          <td className="py-3 px-4">
                            {u.role === 'parent' ? (
                              editingParentUid === u.uid ? (
                                <div className="space-y-2 min-w-[210px]">
                                  <div className="max-h-28 overflow-y-auto space-y-1 border border-[#E2E8F0] rounded-lg p-2 bg-white">
                                    {students.map((s) => {
                                      const isSelected = editingParentChildIds.includes(s.uid);
                                      const aid = resolveStudentAdmissionId(s);
                                      return (
                                        <label key={s.uid} className="flex items-center gap-1.5 text-[11px] text-[#334155] cursor-pointer">
                                          <input
                                            type="checkbox"
                                            checked={isSelected}
                                            onChange={(e) => {
                                              setEditingParentChildIds((prev) =>
                                                e.target.checked
                                                  ? [...prev, s.uid]
                                                  : prev.filter((id) => id !== s.uid)
                                              );
                                            }}
                                          />
                                          <span className="truncate">
                                            {s.displayName} {aid ? `(${aid})` : ''}
                                          </span>
                                        </label>
                                      );
                                    })}
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const saveAction = onUpdateParentChildren
                                          ? onUpdateParentChildren({ parent: u, linkedStudentIds: editingParentChildIds })
                                          : onUpdateUser(u.uid, { linkedStudentIds: editingParentChildIds });
                                        void saveAction.then(() => {
                                          setEditingParentUid(null);
                                          setToast({
                                            variant: 'success',
                                            message: `Updated linked children (${editingParentChildIds.length}) for ${u.displayName}.`,
                                          });
                                        });
                                      }}
                                      className="px-2.5 py-1 rounded bg-[#1D4ED8] text-white text-[11px] font-semibold cursor-pointer"
                                    >
                                      Save
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingParentUid(null)}
                                      className="px-2 py-1 rounded border border-[#E2E8F0] bg-white text-[11px] text-[#475569] cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex flex-wrap items-center gap-1.5 max-w-[230px]">
                                  {linkedChildrenList.length === 0 ? (
                                    <span className="text-[#94A3B8]">Not linked</span>
                                  ) : (
                                    linkedChildrenList.map((child) => (
                                      <span
                                        key={child.uid}
                                        className="px-1.5 py-0.5 rounded bg-[#F1F5F9] border border-[#E2E8F0] text-[11px] text-[#334155] font-medium"
                                      >
                                        {child.displayName}
                                      </span>
                                    ))
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingParentUid(u.uid);
                                      setEditingParentChildIds(linkedChildrenList.map((c) => c.uid));
                                    }}
                                    className="text-[11px] font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                                  >
                                    Edit Children
                                  </button>
                                </div>
                              )
                            ) : u.role === 'teacher' ? (
                              <span className="text-[#475569]">
                                {(u.subjects || []).join(', ') ||
                                  batches
                                    .filter((b) => b.teacherId === u.uid)
                                    .map((b) => b.subject)
                                    .join(', ') ||
                                  '—'}
                              </span>
                            ) : (
                              <span className="text-[#94A3B8]">—</span>
                            )}
                          </td>
                          <td className="py-3 px-6 text-right whitespace-nowrap">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              {isPortalMember && hasWaPhone && (
                                <>
                                  <button
                                    type="button"
                                    disabled={issuingInviteUid === u.uid}
                                    onClick={() => void handleOpenRoleInviteWhatsApp(u, undefined, 'whatsapp')}
                                    className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] text-xs font-semibold text-[#15803D] hover:bg-[#DCFCE7] inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                                  >
                                    <MessageCircle className="w-3 h-3" />
                                    <span>{invStatus === 'sent' ? 'Resend WhatsApp' : 'Send WhatsApp'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={issuingInviteUid === u.uid}
                                    onClick={() => void handleOpenRoleInviteWhatsApp(u, undefined, 'sms')}
                                    className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                                  >
                                    <MessageSquare className="w-3 h-3" />
                                    <span>Normal SMS</span>
                                  </button>
                                </>
                              )}
                              {isPortalMember &&
                                !u.isTestAccount &&
                                onRevokeRoleInvitation &&
                                invStatus !== 'revoked' &&
                                invStatus !== 'activated' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmState({
                                        title: `Revoke invitation link for ${u.displayName}?`,
                                        description: `The current invitation link for ${u.displayName} (${memberCode || u.uid}) will stop working immediately until you resend a new one.`,
                                        confirmLabel: 'Revoke Link',
                                        danger: true,
                                        onConfirm: async () => {
                                          await onRevokeRoleInvitation(u);
                                          setToast({
                                            variant: 'success',
                                            message: `Revoked invitation link for ${u.displayName}.`,
                                          });
                                        },
                                      });
                                    }}
                                    className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2] inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <span>Revoke</span>
                                  </button>
                                )}
                              {isPortalMember &&
                                !u.isTestAccount &&
                                (onManageRoleAccount || onResetStudentAccount) && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setConfirmState({
                                          title: `Reset OTP & password for ${u.displayName}?`,
                                          description: `${u.displayName} (${memberCode || u.uid}) will need to complete a fresh OTP verification on next login to create a new password.`,
                                          confirmLabel: 'Reset Account',
                                          danger: true,
                                          onConfirm: async () => {
                                            if (onManageRoleAccount) {
                                              await onManageRoleAccount({ member: u, resetAuthState: true });
                                            } else if (onResetStudentAccount) {
                                              await onResetStudentAccount({ student: u, resetAuthState: true });
                                            }
                                            setToast({
                                              variant: 'success',
                                              message: `Reset OTP & password state for ${u.displayName} (${memberCode || u.uid}).`,
                                            });
                                          },
                                        });
                                      }}
                                      className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] text-xs font-semibold text-[#B45309] hover:bg-[#FEF3C7] inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <KeyRound className="w-3 h-3" />
                                      <span>Reset OTP</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const nextStatus = isInactive ? 'active' : 'inactive';
                                        const action = onManageRoleAccount
                                          ? onManageRoleAccount({ member: u, nextStatus, resetAuthState: false })
                                          : onResetStudentAccount!({ student: u, nextStatus, resetAuthState: false });
                                        void action.then(() => {
                                          setToast({
                                            variant: 'success',
                                            message: `${u.displayName} marked as ${nextStatus}.`,
                                          });
                                        });
                                      }}
                                      className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <ShieldCheck className="w-3 h-3 text-[#1D4ED8]" />
                                      <span>{isInactive ? 'Activate' : 'Disable'}</span>
                                    </button>
                                  </>
                                )}
                              <button
                                type="button"
                                onClick={() => setInspectedUser(u)}
                                className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#1D4ED8]" />
                                <span>{u.role === 'student' ? 'View Profile' : 'View'}</span>
                              </button>
                            </div>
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

      {activeTab === 'batches' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="surface-card p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
                <Plus className="w-4 h-4 text-[#1D4ED8]" />
                <span>Create Course Batch</span>
              </h2>
              <form onSubmit={(e) => void handleCreateNewBatch(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <input
                  type="text"
                  required
                  placeholder="Batch Name (e.g. Class 12 JEE)"
                  value={batchName}
                  onChange={(e) => setBatchName(e.target.value)}
                  className="min-h-[42px] input-field px-3 py-1.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="Class / Standard (e.g. Class 12)"
                  value={batchStandard}
                  onChange={(e) => setBatchStandard(e.target.value)}
                  className="min-h-[42px] input-field px-3 py-1.5 text-sm"
                />
                <div>
                  <input
                    type="text"
                    required
                    list="institute-subjects-list"
                    placeholder="Subject (e.g. Physics)"
                    value={batchSubject}
                    onChange={(e) => setBatchSubject(e.target.value)}
                    className="w-full min-h-[42px] input-field px-3 py-1.5 text-sm"
                  />
                  <datalist id="institute-subjects-list">
                    {catalogSubjects.map((sub) => (
                      <option key={sub} value={sub} />
                    ))}
                  </datalist>
                </div>
                <input
                  type="text"
                  placeholder="Days & Time"
                  value={batchSchedule}
                  onChange={(e) => setBatchSchedule(e.target.value)}
                  className="min-h-[42px] input-field px-3 py-1.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="Classroom"
                  value={batchRoom}
                  onChange={(e) => setBatchRoom(e.target.value)}
                  className="min-h-[42px] input-field px-3 py-1.5 text-sm"
                />
                <select
                  aria-label="Assign teacher"
                  value={batchTeacherId}
                  onChange={(e) => setBatchTeacherId(e.target.value)}
                  className="min-h-[42px] input-field px-3 py-1.5 text-sm"
                >
                  <option value="">Assign Teacher (Default: Active)</option>
                  {teachers.map((t) => (
                    <option key={t.uid} value={t.uid}>
                      {t.displayName}
                      {t.status === 'inactive' || t.status === 'suspended'
                        ? ' (Deactivated)'
                        : t.status === 'pending_verification'
                          ? ' (Pending OTP)'
                          : ''}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  placeholder={`Monthly Fee (${currencyCode})`}
                  value={batchFee}
                  onChange={(e) => setBatchFee(e.target.value)}
                  className="min-h-[42px] input-field px-3 py-1.5 text-sm font-mono-tabular"
                />
                <input
                  type="number"
                  min={1}
                  placeholder="Max Capacity (e.g. 40)"
                  value={batchCapacity}
                  onChange={(e) => setBatchCapacity(e.target.value)}
                  className="min-h-[42px] input-field px-3 py-1.5 text-sm font-mono-tabular"
                />
                <input
                  type="text"
                  placeholder="Academic Session (e.g. 2026-27)"
                  value={batchSession}
                  onChange={(e) => setBatchSession(e.target.value)}
                  className="min-h-[42px] input-field px-3 py-1.5 text-sm"
                />
                <select
                  aria-label="Batch status"
                  value={batchStatus}
                  onChange={(e) => setBatchStatus(e.target.value as 'active' | 'inactive')}
                  className="min-h-[42px] input-field px-3 py-1.5 text-sm"
                >
                  <option value="active">Status: Active</option>
                  <option value="inactive">Status: Inactive</option>
                </select>
                <button
                  type="submit"
                  className="sm:col-span-2 min-h-[44px] px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold hover:bg-[#1E40AF] cursor-pointer"
                >
                  Create Batch
                </button>
              </form>
            </section>

            <div className="space-y-6">
              <section className="surface-card p-6 space-y-4">
                <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
                  <UserPlus className="w-4 h-4 text-[#1D4ED8]" />
                  <span>Add Student to Batch</span>
                </h2>
                {batches.length === 0 || students.length === 0 ? (
                  <EmptyState
                    icon={Users}
                    title="Batches & Students Needed"
                    description="Create at least one batch and add a student before enrolling."
                  />
                ) : (
                  <form onSubmit={(e) => void handleEnroll(e)} className="space-y-3.5">
                    <div className="space-y-1.5">
                      <label htmlFor="enr-batch" className="block text-xs font-semibold text-[#334155]">
                        Choose Batch
                      </label>
                      <select
                        id="enr-batch"
                        aria-label="Select batch to enroll"
                        value={enrollBatchId || batches[0]?.id}
                        onChange={(e) => setEnrollBatchId(e.target.value)}
                        className="w-full min-h-[42px] input-field px-3 text-sm"
                      >
                        {batches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name} ({b.subject})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="enr-student" className="block text-xs font-semibold text-[#334155]">
                        Choose Student
                      </label>
                      <select
                        id="enr-student"
                        aria-label="Select student to enroll"
                        value={enrollStudentId || students[0]?.uid}
                        onChange={(e) => setEnrollStudentId(e.target.value)}
                        className="w-full min-h-[42px] input-field px-3 text-sm"
                      >
                        {students.map((s) => (
                          <option key={s.uid} value={s.uid}>
                            {s.displayName} ({s.email})
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="submit"
                      className="min-h-[44px] px-5 py-2 rounded-lg border border-[#BFDBFE] text-xs font-semibold text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] cursor-pointer"
                    >
                      Enroll Student in Batch
                    </button>
                  </form>
                )}
              </section>

              {onTransferStudentBatch && batches.length >= 2 && students.length > 0 && (
                <section className="surface-card p-6 space-y-4">
                  <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
                    <ArrowRightLeft className="w-4 h-4 text-[#1D4ED8]" />
                    <span>Transfer Student Between Batches</span>
                  </h2>
                  <form onSubmit={(e) => void handleTransferBatchSubmit(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <select
                      aria-label="Student to transfer"
                      value={transferStudentId || students[0]?.uid || ''}
                      onChange={(e) => {
                        const nextSid = e.target.value;
                        setTransferStudentId(nextSid);
                        const stu = students.find((s) => s.uid === nextSid);
                        if (stu?.enrolledBatchIds?.[0]) {
                          setTransferFromBatchId(stu.enrolledBatchIds[0]);
                        }
                      }}
                      className="sm:col-span-2 min-h-[42px] input-field px-3 text-sm"
                    >
                      {students.map((s) => (
                        <option key={s.uid} value={s.uid}>
                          {s.displayName} ({resolveUserMemberCode(s) || s.email})
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="From batch"
                      value={
                        transferFromBatchId ||
                        students.find((s) => s.uid === (transferStudentId || students[0]?.uid))
                          ?.enrolledBatchIds?.[0] ||
                        batches[0]?.id ||
                        ''
                      }
                      onChange={(e) => setTransferFromBatchId(e.target.value)}
                      className="min-h-[42px] input-field px-3 text-sm"
                    >
                      {batches.map((b) => (
                        <option key={b.id} value={b.id}>
                          From: {b.name}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="To batch"
                      value={transferToBatchId || batches[1]?.id || ''}
                      onChange={(e) => setTransferToBatchId(e.target.value)}
                      className="min-h-[42px] input-field px-3 text-sm"
                    >
                      {batches.map((b) => (
                        <option key={b.id} value={b.id}>
                          To: {b.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      className="sm:col-span-2 min-h-[42px] px-4 py-2 rounded-lg bg-[#0F172A] text-white text-xs font-bold hover:bg-[#1E293B] cursor-pointer"
                    >
                      Transfer Student
                    </button>
                  </form>
                </section>
              )}
            </div>
          </div>

          <section className="surface-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                Manage All Batches ({batches.length})
              </h2>
              <span className="text-xs text-[#64748B]">
                Owner-only controls · Edit, reassign teacher, activate/deactivate, or delete
              </span>
            </div>
            {batches.length === 0 ? (
              <EmptyState
                icon={Layers}
                title="No batches created yet"
                description="Use the Create Course Batch form above to add your first batch."
              />
            ) : (
              <div className="space-y-3">
                {batches.map((b) => {
                  const enrolledCount = enrollments.filter(
                    (e) => e.batchId === b.id && e.status === 'active'
                  ).length;
                  const isEditing = editingBatchId === b.id && editBatchForm;
                  return (
                    <div key={b.id} className="surface-inset p-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 min-w-[200px]">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-bold text-[#0F172A]">{b.name}</h3>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase border ${
                                b.status === 'active'
                                  ? 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]'
                                  : 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]'
                              }`}
                            >
                              {b.status}
                            </span>
                            {b.academicSession && (
                              <span className="px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] text-[10px] font-semibold">
                                {b.academicSession}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#475569]">
                            {b.standard ? `${b.standard} · ` : ''}
                            {b.subject} · {b.schedule || 'Schedule TBD'} · {b.room || 'Room TBD'}
                          </p>
                          <p className="text-[11px] font-mono-tabular text-[#64748B]">
                            {enrolledCount}
                            {b.capacity ? ` / ${b.capacity}` : ''} enrolled
                            {b.monthlyFee ? ` · ${currencyCode} ${b.monthlyFee}/mo` : ''}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {onUpdateBatch && (
                            <select
                              aria-label={`Reassign teacher for ${b.name}`}
                              value={b.teacherId}
                              onChange={(e) => {
                                const nextT = teachers.find((t) => t.uid === e.target.value);
                                void onUpdateBatch(b, {
                                  teacherId: e.target.value,
                                  teacherName: nextT?.displayName || b.teacherName,
                                }).then(() =>
                                  setToast({
                                    variant: 'success',
                                    message: `Reassigned "${b.name}" to ${nextT?.displayName || 'teacher'}.`,
                                  })
                                );
                              }}
                              className="min-h-[34px] input-field px-2.5 text-xs"
                            >
                              {teachers.map((t) => (
                                <option key={t.uid} value={t.uid}>
                                  {t.displayName}
                                  {t.status === 'inactive' || t.status === 'suspended'
                                    ? ' (Deactivated)'
                                    : t.status === 'pending_verification'
                                      ? ' (Pending OTP)'
                                      : ''}
                                </option>
                              ))}
                              {!teachers.some((t) => t.uid === b.teacherId) && (
                                <option value={b.teacherId}>{b.teacherName || b.teacherId}</option>
                              )}
                            </select>
                          )}

                          {onUpdateBatch && (
                            <button
                              type="button"
                              onClick={() => (isEditing ? setEditingBatchId(null) : startEditBatch(b))}
                              className="min-h-[34px] px-3 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>{isEditing ? 'Close' : 'Edit'}</span>
                            </button>
                          )}

                          {onUpdateBatch && (
                            <button
                              type="button"
                              onClick={() => {
                                const nextStatus = b.status === 'active' ? 'inactive' : 'active';
                                void onUpdateBatch(b, { status: nextStatus }).then(() =>
                                  setToast({
                                    variant: 'success',
                                    message: `Batch "${b.name}" marked ${nextStatus}.`,
                                  })
                                );
                              }}
                              className={`min-h-[34px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                                b.status === 'active'
                                  ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] hover:bg-[#FEF3C7]'
                                  : 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] hover:bg-[#DCFCE7]'
                              }`}
                            >
                              <Power className="w-3.5 h-3.5" />
                              <span>{b.status === 'active' ? 'Deactivate' : 'Activate'}</span>
                            </button>
                          )}

                          {onDeleteBatch && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({
                                  title: `Delete "${b.name}"?`,
                                  description: `This permanently removes the batch record (${enrolledCount} active enrollments currently linked). Consider deactivating if you want to keep history.`,
                                  confirmLabel: 'Delete Batch',
                                  danger: true,
                                  onConfirm: async () => {
                                    await onDeleteBatch(b.id);
                                    setToast({
                                      variant: 'success',
                                      message: `Deleted batch "${b.name}".`,
                                    });
                                  },
                                })
                              }
                              className="min-h-[34px] px-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {isEditing && (
                        <form
                          onSubmit={(e) => void handleSaveEditBatch(e, b)}
                          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-3 border-t border-[#E2E8F0]"
                        >
                          <input
                            type="text"
                            required
                            placeholder="Batch Name"
                            value={editBatchForm.name}
                            onChange={(e) => setEditBatchForm({ ...editBatchForm, name: e.target.value })}
                            className="min-h-[38px] input-field px-3 text-xs"
                          />
                          <input
                            type="text"
                            placeholder="Class / Standard"
                            value={editBatchForm.standard}
                            onChange={(e) => setEditBatchForm({ ...editBatchForm, standard: e.target.value })}
                            className="min-h-[38px] input-field px-3 text-xs"
                          />
                          <input
                            type="text"
                            required
                            placeholder="Subject"
                            value={editBatchForm.subject}
                            onChange={(e) => setEditBatchForm({ ...editBatchForm, subject: e.target.value })}
                            className="min-h-[38px] input-field px-3 text-xs"
                          />
                          <input
                            type="text"
                            placeholder="Schedule"
                            value={editBatchForm.schedule}
                            onChange={(e) => setEditBatchForm({ ...editBatchForm, schedule: e.target.value })}
                            className="min-h-[38px] input-field px-3 text-xs"
                          />
                          <input
                            type="text"
                            placeholder="Room"
                            value={editBatchForm.room}
                            onChange={(e) => setEditBatchForm({ ...editBatchForm, room: e.target.value })}
                            className="min-h-[38px] input-field px-3 text-xs"
                          />
                          <input
                            type="number"
                            min={1}
                            placeholder="Capacity"
                            value={editBatchForm.capacity}
                            onChange={(e) => setEditBatchForm({ ...editBatchForm, capacity: e.target.value })}
                            className="min-h-[38px] input-field px-3 text-xs font-mono-tabular"
                          />
                          <input
                            type="text"
                            placeholder="Academic Session"
                            value={editBatchForm.academicSession}
                            onChange={(e) =>
                              setEditBatchForm({ ...editBatchForm, academicSession: e.target.value })
                            }
                            className="min-h-[38px] input-field px-3 text-xs"
                          />
                          <input
                            type="number"
                            placeholder={`Fee (${currencyCode})`}
                            value={editBatchForm.monthlyFee}
                            onChange={(e) => setEditBatchForm({ ...editBatchForm, monthlyFee: e.target.value })}
                            className="min-h-[38px] input-field px-3 text-xs font-mono-tabular"
                          />
                          <div className="sm:col-span-2 lg:col-span-4 flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingBatchId(null);
                                setEditBatchForm(null);
                              }}
                              className="min-h-[36px] px-3.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="min-h-[36px] px-4 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold hover:bg-[#1E40AF] cursor-pointer"
                            >
                              Save Changes
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="surface-card p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#0F172A] border-b border-[#E2E8F0] pb-3">
              Subjects &amp; Courses ({subjectSummaries.length})
            </h2>
            {subjectSummaries.length === 0 ? (
              <EmptyState
                icon={Layers}
                title="No courses created yet"
                description="Create your first subject batch above to organize students and teachers."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {subjectSummaries.map((sub) => (
                  <div key={sub.subject} className="surface-inset p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#0F172A]">{sub.subject}</h3>
                      <span className="font-mono-tabular text-xs font-semibold text-[#1D4ED8]">
                        {sub.batches.length} batch{sub.batches.length === 1 ? '' : 'es'}
                      </span>
                    </div>
                    <p className="text-xs text-[#475569] truncate">
                      Teachers: {sub.teacherNames.join(', ') || 'Unassigned'}
                    </p>
                    <div className="flex items-center gap-3 text-[11px] font-mono-tabular text-[#64748B] pt-1 border-t border-[#E2E8F0]">
                      <span>{sub.materialsCount} Notes</span>
                      <span>·</span>
                      <span>{sub.timetableCount} Slots</span>
                      {sub.averageExamPercent !== null && (
                        <>
                          <span>·</span>
                          <span className="text-[#15803D] font-semibold">{sub.averageExamPercent}% Avg</span>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'timetable' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-5 surface-card p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
              <CalendarClock className="w-4 h-4 text-[#1D4ED8]" />
              <span>Add Class Timetable Slot</span>
            </h2>
            <form onSubmit={(e) => void handleAddTimetable(e)} className="space-y-3.5">
              <select
                aria-label="Timetable batch"
                value={slotBatchId || batches[0]?.id || ''}
                onChange={(e) => {
                  setSlotBatchId(e.target.value);
                  const found = batches.find((b) => b.id === e.target.value);
                  if (found) setSlotSubject(found.subject);
                }}
                className="w-full min-h-[42px] input-field px-3 text-sm"
              >
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.teacherName})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Subject"
                  value={slotSubject}
                  onChange={(e) => setSlotSubject(e.target.value)}
                  className="min-h-[42px] input-field px-3 text-sm"
                />
                <select
                  aria-label="Day of week"
                  value={slotDay}
                  onChange={(e) => setSlotDay(e.target.value)}
                  className="min-h-[42px] input-field px-3 text-sm"
                >
                  {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(
                    (d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Time Range"
                  value={slotTime}
                  onChange={(e) => setSlotTime(e.target.value)}
                  className="min-h-[42px] input-field px-3 text-sm font-mono-tabular"
                />
                <input
                  type="text"
                  required
                  placeholder="Classroom"
                  value={slotRoom}
                  onChange={(e) => setSlotRoom(e.target.value)}
                  className="min-h-[42px] input-field px-3 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={batches.length === 0 || !onCreateTimetableSlot}
                className="min-h-[44px] px-5 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold hover:bg-[#1E40AF] disabled:opacity-50 cursor-pointer"
              >
                Save Timetable Slot
              </button>
            </form>
          </section>

          <section className="lg:col-span-7 surface-card p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#0F172A] border-b border-[#E2E8F0] pb-3">
              Master Class Schedule ({timetable.length})
            </h2>
            {timetable.length === 0 ? (
              <EmptyState
                icon={CalendarClock}
                title="No timetable slots published"
                description="Add class timings on the left to publish the institute schedule."
              />
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {timetable.map((slot) => (
                  <div key={slot.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="text-sm font-semibold text-[#0F172A]">
                        {slot.subject} · {batches.find((b) => b.id === slot.batchId)?.name || slot.batchId}
                      </p>
                      <p className="text-[#64748B]">
                        {slot.dayOfWeek} · {slot.room} · {slot.teacherName}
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
        </div>
      )}

      {activeTab === 'fees' && (
        <OwnerFeeManagement
          institute={institute}
          currentUser={currentUser}
          users={users}
          batches={batches}
          fees={fees}
          currencyCode={currencyCode}
          onCreateFee={onCreateFee}
          onUpdateFee={onUpdateFee}
          onInspectStudent={(studentId) => {
            const found = users.find((u) => u.uid === studentId);
            if (found) setInspectedUser(found);
          }}
          onLogIndividualWhatsApp={onLogIndividualWhatsApp}
          onProvisionThirtyTestStudents={onProvisionThirtyTestStudents}
        />
      )}

      {activeTab === 'attendance' && (
        <div className="space-y-6">
          <section className="surface-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
                  <CalendarCheck2 className="w-4 h-4 text-[#1D4ED8]" />
                  <span>Daily Batch Attendance Roll Call</span>
                </h2>
                <p className="text-xs text-[#64748B]">
                  Mark daily batch attendance and export CSV or PDF reports.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadCsvFile(
                      'Aditya_Coaching_Attendance.csv',
                      buildAttendanceCsv(filteredAttendance, batches)
                    )
                  }
                  className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] text-xs font-semibold text-[#15803D] hover:bg-[#DCFCE7] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Attendance CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadAttendanceReportPdf({
                      instituteName: institute.name,
                      records: filteredAttendance,
                      batches,
                    })
                  }
                  className="min-h-[38px] px-4 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  <span>Attendance PDF</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <select
                aria-label="Select batch for roll call"
                value={attBatchId || batches[0]?.id || ''}
                onChange={(e) => setAttBatchId(e.target.value)}
                className="min-h-[42px] input-field px-3 text-xs"
              >
                {batches.map((b) => (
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
                placeholder="Reason (optional)"
                className="min-h-[42px] input-field px-3 text-xs"
              />
              <button
                type="button"
                onClick={() => void handleSaveAttendanceRollCall()}
                className="min-h-[42px] px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold hover:bg-[#1E40AF] cursor-pointer"
              >
                Save Attendance
              </button>
            </div>

            <div className="divide-y divide-[#E2E8F0]">
              {enrollments
                .filter((e) => e.batchId === (attBatchId || batches[0]?.id) && e.status === 'active')
                .map((enr) => {
                  const activeRollBatchId = attBatchId || batches[0]?.id;
                  const existingTodayAtt = attendance.find(
                    (a) =>
                      a.batchId === activeRollBatchId &&
                      a.studentId === enr.studentId &&
                      a.sessionDate === attDate
                  );
                  const stu = users.find((u) => u.uid === enr.studentId);
                  const currentStatus = attMap[enr.studentId] ?? existingTodayAtt?.status ?? 'present';
                  const stuDisplayName = stu?.displayName || enr.studentName || enr.studentId;
                  const activeBatch = batches.find((b) => b.id === activeRollBatchId);
                  const linkedParent = users.find(
                    (u) =>
                      u.role === 'parent' &&
                      ((u.linkedStudentIds || []).includes(enr.studentId) ||
                        (stu?.linkedProfileUid &&
                          (u.linkedStudentIds || []).includes(stu.linkedProfileUid)))
                  );
                  const targetPhone = linkedParent?.phone || stu?.parentPhone || stu?.phone || '';
                  const preparedAttMsg = buildAbsenceWhatsAppText({
                    instituteName: institute.name,
                    studentName: stuDisplayName,
                    batchName: activeBatch?.name || 'Batch',
                    sessionDate: attDate,
                    status: currentStatus,
                    parentName: linkedParent?.displayName,
                  });
                  const openAttDispatch = (ch: 'whatsapp' | 'sms') => {
                    setDispatchPayload({
                      categoryLabel:
                        currentStatus === 'late'
                          ? 'Student Late Arrival Alert'
                          : 'Student Absent Alert',
                      categoryTone: currentStatus === 'late' ? 'warning' : 'urgent',
                      studentName: stuDisplayName,
                      studentCode: stu ? resolveStudentAdmissionId(stu) : undefined,
                      batchName: activeBatch?.name,
                      parentName: linkedParent?.displayName || `${stuDisplayName}'s Parent`,
                      parentRelationship: linkedParent?.relationship || 'Parent',
                      recipientPhone: targetPhone,
                      defaultMessage: preparedAttMsg,
                      defaultChannel: ch,
                      isDemoData: Boolean(stu?.isTestAccount || stu?.isTestData),
                      onLogConfirmed: onLogIndividualWhatsApp
                        ? async (confirmedCh, finalMsg) => {
                            await onLogIndividualWhatsApp({
                              recipient: linkedParent || stu || currentUser,
                              student: stu || currentUser,
                              subject: `${currentStatus === 'late' ? 'Late Arrival Alert' : 'Absent Alert'}: ${stuDisplayName}`,
                              body: finalMsg,
                              category: 'attendance',
                              channel: confirmedCh,
                            });
                          }
                        : undefined,
                    });
                  };
                  return (
                    <div key={enr.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          if (stu) setInspectedUser(stu);
                        }}
                        className="text-sm font-semibold text-[#0F172A] hover:text-[#1D4ED8] cursor-pointer text-left"
                      >
                        {stuDisplayName}
                      </button>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(['present', 'late', 'absent', 'excused'] as AttendanceStatus[]).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() =>
                              setAttMap((prev) => ({ ...prev, [enr.studentId]: st }))
                            }
                            className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold capitalize border cursor-pointer ${
                              currentStatus === st
                                ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                                : 'bg-white border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                        {(currentStatus === 'absent' || currentStatus === 'late') &&
                          sanitizePhoneForWhatsApp(targetPhone).length >= 10 && (
                            <>
                              <button
                                type="button"
                                onClick={() => openAttDispatch('whatsapp')}
                                className="min-h-[36px] px-2.5 py-1 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] text-xs font-semibold text-[#15803D] hover:bg-[#DCFCE7] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <MessageCircle className="w-3 h-3" />
                                <span>WhatsApp Parent</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openAttDispatch('sms')}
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
          </section>

          <section className="surface-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F172A]">
                  Attendance Reports by Batch, Subject &amp; Student
                </h2>
                <p className="text-xs text-[#64748B]">
                  Filter attendance by batch, subject, or student with daily, weekly, and monthly views.
                </p>
              </div>
              <div className="flex items-center gap-1.5" role="group" aria-label="Attendance report period">
                {(['daily', 'weekly', 'monthly'] as AttendanceReportPeriod[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setReportPeriod(p)}
                    className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                      reportPeriod === p
                        ? 'bg-[#1D4ED8] text-white'
                        : 'bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <select
                aria-label="Filter report by batch"
                value={reportBatchFilter}
                onChange={(e) => setReportBatchFilter(e.target.value)}
                className="min-h-[40px] input-field px-3 text-xs"
              >
                <option value="all">All Batches</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter report by subject"
                value={reportSubjectFilter}
                onChange={(e) => setReportSubjectFilter(e.target.value)}
                className="min-h-[40px] input-field px-3 text-xs"
              >
                <option value="all">All Subjects</option>
                {uniqueSubjects.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter report by student"
                value={reportStudentFilter}
                onChange={(e) => setReportStudentFilter(e.target.value)}
                className="min-h-[40px] input-field px-3 text-xs"
              >
                <option value="all">All Students</option>
                {students.map((s) => (
                  <option key={s.uid} value={s.uid}>
                    {s.displayName}
                  </option>
                ))}
              </select>
            </div>

            {periodReportRows.length === 0 ? (
              <EmptyState
                icon={CalendarCheck2}
                title="No attendance entries match filter"
                description="Mark roll call above or adjust batch, subject, and student filters."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                      <th className="py-3 px-4 font-semibold capitalize">{reportPeriod} Period</th>
                      <th className="py-3 px-4 font-semibold text-right">Present</th>
                      <th className="py-3 px-4 font-semibold text-right">Late</th>
                      <th className="py-3 px-4 font-semibold text-right">Absent</th>
                      <th className="py-3 px-4 font-semibold text-right">Excused</th>
                      <th className="py-3 px-4 font-semibold text-right">Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {periodReportRows.slice(0, 14).map((row) => (
                      <tr key={row.periodKey} className="hover:bg-[#F8FAFC]">
                        <td className="py-3 px-4 font-mono-tabular font-semibold text-[#0F172A]">
                          {row.label}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-[#15803D] font-semibold">
                          {row.present}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-[#B45309] font-semibold">
                          {row.late}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-[#DC2626] font-semibold">
                          {row.absent}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-[#1D4ED8] font-semibold">
                          {row.excused}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular font-bold text-[#0F172A]">
                          {row.attendanceRate}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="surface-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-[#1D4ED8]" />
                  <span>Faculty / Teacher Attendance ({teachers.length})</span>
                </h2>
                <p className="text-xs text-[#64748B]">
                  Track daily teacher check-in, late arrival, half-day, and leave records.
                </p>
              </div>
              <input
                type="date"
                aria-label="Teacher attendance date"
                value={teacherAttDate}
                onChange={(e) => setTeacherAttDate(e.target.value)}
                className="min-h-[38px] input-field px-3 text-xs font-mono-tabular"
              />
            </div>

            {teachers.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No faculty accounts yet"
                description="Invite teachers in People & Roles to log faculty attendance."
              />
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {teachers.map((tch) => {
                  const todayRec = teacherAttendance.find(
                    (r) => r.teacherId === tch.uid && r.date === teacherAttDate
                  );
                  const stats = computeTeacherAttendanceStats(teacherAttendance, tch.uid);
                  return (
                    <div key={tch.uid} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A]">{tch.displayName}</p>
                        <p className="text-xs text-[#64748B] font-mono-tabular">
                          {stats.totalDays > 0
                            ? `${stats.attendanceRate}% rate · ${stats.presentDays}P / ${stats.lateDays}L / ${stats.leaveDays} Leave`
                            : 'No records yet'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(['present', 'late', 'half_day', 'leave', 'absent'] as TeacherAttendanceStatus[]).map(
                          (st) => (
                            <button
                              key={st}
                              type="button"
                              disabled={!onMarkTeacherAttendance}
                              onClick={() => void handleSaveTeacherAtt(tch, st)}
                              className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold capitalize border cursor-pointer disabled:opacity-50 ${
                                todayRec?.status === st
                                  ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                                  : 'bg-white border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                              }`}
                            >
                              {st.replace('_', ' ')}
                            </button>
                          )
                        )}
                        {todayRec && (
                          <CheckCircle2 className="w-4 h-4 text-[#16A34A] ml-1 shrink-0" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'homework' && (
        <HomeworkPanel
          currentUser={currentUser}
          batches={batches}
          homework={homework}
          canManage={true}
          onCreateHomework={onCreateHomework}
          onDeleteHomework={onDeleteHomework}
        />
      )}

      {activeTab === 'tests' && (
        <TestsExamPanel
          role="owner"
          institute={institute}
          currentUser={currentUser}
          batches={batches}
          enrollments={enrollments}
          tests={tests}
          answerKeys={testAnswerKeys}
          publishedReviews={testAnswerKeys}
          attempts={testAttempts}
          examResults={examResults}
          users={users}
          onCreateTest={onCreateTest}
          onEvaluateAttempt={onEvaluateAttempt}
          onSaveExamResult={onSaveExamResult}
        />
      )}

      {activeTab === 'performance' && (
        <div className="space-y-6">
          <PerformanceAnalyticsPanel
            role="owner"
            institute={institute}
            currentUser={currentUser}
            batches={batches}
            users={users}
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
              users={users}
              batches={batches}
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
          role="owner"
          institute={institute}
          currentUser={currentUser}
          batches={batches}
          enrollments={enrollments}
          onlineClasses={onlineClasses}
          onCreateOnlineClass={onCreateOnlineClass}
          onUpdateClassStatus={onUpdateClassStatus}
        />
      )}

      {activeTab === 'notifications' && (
        <div className="space-y-6">
          <SmartAlertsFeed
            alerts={smartAlerts}
            title={`Smart In-App Alerts (${smartAlerts.length})`}
            compact
            onSelectTab={onNavigateTab}
            onOpenDispatch={(payload) => setDispatchPayload(payload)}
            onLogConfirmed={onLogIndividualWhatsApp ? handleAlertConfirmedLog : undefined}
            onInspectStudent={(sid) => {
              const found = users.find((u) => u.uid === sid);
              if (found) setInspectedUser(found);
            }}
          />

          <AlertsWorkspacePanel
            title="Absent & Fee Alerts Dispatch Center"
            institute={institute}
            alerts={smartAlerts}
            fees={fees}
            users={users}
            alertStatuses={alertStatuses}
            onUpdateAlertStatus={updateAlertStatus}
            onOpenDispatch={(payload) => setDispatchPayload(payload)}
            onLogConfirmed={onLogIndividualWhatsApp ? handleAlertConfirmedLog : undefined}
            onInspectStudent={(sid) => {
              const found = users.find((u) => u.uid === sid);
              if (found) setInspectedUser(found);
            }}
            onQuickRecordFeePayment={() => onNavigateTab('fees')}
          />

          {onDispatchCustomCampaign && onRetryCampaign && onSaveMessageTemplate && onUpsertMessagingConsent ? (
            <MessageCenterPanel
              role="owner"
              institute={institute}
              currentUser={currentUser}
              users={users}
              batches={batches}
              enrollments={enrollments}
              fees={fees}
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
            <div className="space-y-4">
              <div className="surface-card p-4 text-xs text-[#475569]">
                <p className="font-semibold text-[#0F172A]">{waMode.title}</p>
                <p className="mt-0.5">{waMode.description}</p>
              </div>
              <RecentMessagesCard
                title="Recent Messages"
                communications={communications}
                messageLogs={messageLogs}
                senderFallbackName={`${institute.name} Desk`}
                senderFallbackRole="owner"
              />
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-5 surface-card p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
                <Megaphone className="w-4 h-4 text-[#1D4ED8]" />
                <span>Publish In-App Institute Notice</span>
              </h2>
              <form onSubmit={(e) => void handleSendNotice(e)} className="space-y-3.5">
                <input
                  type="text"
                  required
                  placeholder="Notice Title"
                  value={noticeTitle}
                  onChange={(e) => setNoticeTitle(e.target.value)}
                  className="w-full min-h-[42px] input-field px-3.5 text-sm"
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <select
                    aria-label="Target audience"
                    value={noticeAudience}
                    onChange={(e) => setNoticeAudience(e.target.value as Notice['audience'])}
                    className="min-h-[42px] input-field px-3 text-xs"
                  >
                    <option value="all">All Portals</option>
                    <option value="students">Students Only</option>
                    <option value="parents">Parents Only</option>
                    <option value="teachers">Teachers Only</option>
                  </select>
                  <select
                    aria-label="Priority"
                    value={noticePriority}
                    onChange={(e) => setNoticePriority(e.target.value as Notice['priority'])}
                    className="min-h-[42px] input-field px-3 text-xs"
                  >
                    <option value="normal">Normal</option>
                    <option value="important">Important</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <textarea
                  rows={4}
                  required
                  placeholder="Write announcement for students, parents, or teachers..."
                  value={noticeBody}
                  onChange={(e) => setNoticeBody(e.target.value)}
                  className="w-full input-field px-3.5 py-2.5 text-sm"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold hover:bg-[#1E40AF] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Publish Notice</span>
                </button>
              </form>
            </section>

            <section className="lg:col-span-7 surface-card p-6 space-y-5">
              <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
                <Bell className="w-4 h-4 text-[#1D4ED8]" />
                <span>In-App Institute Notices &amp; Activity ({notices.length + notifications.length})</span>
              </h2>

              {notices.length === 0 && notifications.length === 0 ? (
                <EmptyState
                  icon={Bell}
                  title="No announcements sent yet"
                  description="Published notices and in-app activity updates will display here."
                />
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {notices.map((n) => (
                    <article key={n.id} className="py-3 first:pt-0 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[#0F172A]">{n.title}</h3>
                        <span className="text-[11px] font-semibold uppercase text-[#1D4ED8]">{n.audience}</span>
                      </div>
                      <p className="text-xs text-[#475569]">{n.body}</p>
                    </article>
                  ))}
                  {notifications.slice(0, 10).map((notif) => (
                    <article key={notif.id} className="py-3 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[#0F172A]">{notif.title}</h3>
                        <span className="text-[11px] font-semibold uppercase text-[#1D4ED8]">{notif.category}</span>
                      </div>
                      <p className="text-xs text-[#475569]">{notif.message}</p>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>

          <RecentMessagesCard
            title="Recent Messages"
            subtitle="Complete SMS and WhatsApp message history. Click any record to view sender, receiver, mobile number, timestamp, and delivery status."
            communications={communications}
            messageLogs={messageLogs}
            senderFallbackName={`${institute.name} Desk`}
            senderFallbackRole="owner"
          />
        </div>
      )}
    </div>
  );
}
