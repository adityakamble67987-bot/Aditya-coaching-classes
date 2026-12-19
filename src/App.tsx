import { useEffect, useRef, useState } from 'react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import { BrandLogo, BRAND_SLOGAN } from './components/BrandLogo';
import {
  batchMarkAttendance,
  createAuditLogRecord,
  createCommunicationRecord,
  createNotificationRecord,
  createOrUpdateInvite,
  createParentAccountInFirestore,
  createStudentAdmissionInFirestore,
  createTeacherAccountInFirestore,
  DEFAULT_INSTITUTE,
  DEFAULT_INSTITUTE_ID,
  deleteProgressReminderRecord,
  emailToInviteId,
  ensureUserAndInstitute,
  generateSafeId,
  isBootstrapOwnerEmail,
  isOwnerPhoneNumber,
  markTeacherAttendanceRecord,
  buildInstituteBackupJson,
  removeDocument,
  resetOrManageMemberAccountInFirestore,
  restoreInstituteBackupSnapshot,
  saveInstituteSettings,
  saveMessageCampaignWithLogs,
  saveMessageTemplateRecord,
  saveProgressReminderRecord,
  seedCompleteInstituteToFirestore,
  subscribePortalCollections,
  syncBatchTeacherScope,
  syncDummyTestStudentsToFirestore,
  syncEnrollmentScope,
  syncInvitationMetadataInFirestore,
  syncTestAccountsToFirestore,
  updateMessageCampaignAndLogs,
  updateParentLinkedChildrenInFirestore,
  updateUserProfileRecord,
  upsertDocument,
  upsertMessagingConsentRecord,
  type PortalCollectionsState,
} from './services/firestoreService';
import {
  dispatchCampaignViaBackend,
  fetchMessagingProviderStatus,
  pollCampaignFromBackend,
  retryCampaignViaBackend,
  type ProviderStatusResponse,
} from './services/messagingApi';
import {
  fetchOwnerInvitationStatuses,
  fetchPendingStudentOtpsForOwner,
  issueRoleInvitationViaBackend,
  markInvitationSentViaBackend,
  ownerResetStudentAuthBackend,
  requestRoleOtp,
  resolveInvitationToken,
  revokeInvitationViaBackend,
  syncRoleAccountsRegistryWithBackend,
  verifyRoleLoginViaBackend,
  verifyRoleOtpAndSetPassword,
  type InvitedPortalRole,
  type OwnerInvitationStatusItem,
  type PendingOwnerOtpItem,
  type ResolvedInvitationState,
} from './services/studentAuthApi';
import {
  buildInvitationPortalUrl,
  buildParentInternalEmail,
  buildStudentInternalEmail,
  buildTeacherInternalEmail,
  findDuplicateMemberConflict,
  generateNextAdmissionId,
  generateNextParentId,
  generateNextTeacherId,
  normalizeIndianPhone,
  resolveUserMemberCode,
} from './utils/admissionId';
import { resolveLiveOrSandboxActor } from './utils/communicationPayload';
import type {
  AppNotification,
  AttendanceRecord,
  AuditLog,
  AvatarType,
  Batch,
  BulkMessagingChannel,
  CommunicationMessage,
  Enrollment,
  ExamResult,
  ExamTest,
  FeeRecord,
  HomeworkItem,
  Institute,
  MessageCampaign,
  MessageCategory,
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
  TestAttempt,
  TimetableSlot,
  UserGender,
  UserProfile,
  UserRole,
} from './types/meridian';
import { resolveDefaultAvatarType } from './utils/avatars';
import {
  processQueueWithRateLimitAndRetries,
  summarizeCampaignLogs,
  type PlannedBulkDispatchItem,
} from './utils/bulkMessaging';
import { buildCompleteDemoModulesDataset } from './utils/completeDemoData';
import {
  parseHashRoute,
  resolveValidPortalAndTab,
  type SettingsSection,
} from './utils/navigation';
import {
  buildSandboxOwnerProfile,
  buildTestAccountsDataset,
  planTestAccountUpserts,
  TEST_IDS,
} from './utils/testAccounts';
import {
  buildDemoAcademicAndAttendanceSeed,
  buildThirtyTestStudentsDataset,
  DEMO_INITIAL_DATE,
  planThirtyTestStudentsUpserts,
} from './utils/testStudentDatabase';
import { getTodayIso, normalizeFeeRecord } from './utils/feeManagement';
import { AccountSettingsPanel } from './components/AccountSettingsPanel';
import {
  AuthGateScreen,
  type PasswordSignInOutcome,
} from './components/AuthGateScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GlobalShell } from './components/GlobalShell';
import type { CustomCampaignDispatchRequest } from './components/MessageCenterPanel';
import { OwnerPortal } from './components/OwnerPortal';
import { ParentPortal } from './components/ParentPortal';
import { StudentPortal } from './components/StudentPortal';
import { TeacherPortal } from './components/TeacherPortal';

const EMPTY_COLLECTIONS: PortalCollectionsState = {
  institute: DEFAULT_INSTITUTE,
  users: [],
  invites: [],
  batches: [],
  enrollments: [],
  attendance: [],
  teacherAttendance: [],
  notices: [],
  fees: [],
  materials: [],
  homework: [],
  examResults: [],
  timetable: [],
  onlineClasses: [],
  tests: [],
  testAnswerKeys: [],
  testAttempts: [],
  performanceAssessments: [],
  notifications: [],
  communications: [],
  progressReminders: [],
  auditLogs: [],
  messageTemplates: [],
  messagingConsents: [],
  messageCampaigns: [],
  messageLogs: [],
};

function shiftIsoDate(daysOffset: number, baseIso = DEMO_INITIAL_DATE): string {
  const baseMs = Date.parse(`${(baseIso || DEMO_INITIAL_DATE).slice(0, 10)}T00:00:00Z`);
  const d = new Date((Number.isFinite(baseMs) ? baseMs : Date.now()) + daysOffset * 86400000);
  return d.toISOString().slice(0, 10);
}

function createInitialSandboxCollections(ownerUid: string): PortalCollectionsState {
  const nowIso = new Date().toISOString();
  const today = DEMO_INITIAL_DATE;
  const seed = buildTestAccountsDataset({
    ownerUid,
    instituteId: DEFAULT_INSTITUTE_ID,
  });
  const dummySeed = buildThirtyTestStudentsDataset({
    instituteId: DEFAULT_INSTITUTE_ID,
  });
  const demoAcademicSeed = buildDemoAcademicAndAttendanceSeed({
    instituteId: DEFAULT_INSTITUTE_ID,
    todayIso: today,
  });
  const completeModules = buildCompleteDemoModulesDataset({
    ownerUid,
    ownerName: 'Aditya Kamble (Owner)',
    instituteId: DEFAULT_INSTITUTE_ID,
    todayIso: today,
    nowIso,
  });

  const dummyInvites: Array<Omit<RoleInvite, 'createdAt' | 'updatedAt'>> = [
    ...dummySeed.students.map((stu) => ({
      id: emailToInviteId(stu.email),
      email: stu.email.toLowerCase(),
      displayName: stu.displayName,
      phone: stu.phone,
      role: 'student' as const,
      instituteId: DEFAULT_INSTITUTE_ID,
      batchIds: stu.enrolledBatchIds || [],
      admissionId: stu.admissionId,
      admissionSeq: stu.admissionSeq,
      memberCode: stu.memberCode || stu.admissionId,
      memberSeq: stu.memberSeq || stu.admissionSeq,
      preCreatedUserId: stu.uid,
      claimed: false,
      invitationStatus: 'pending' as const,
      isTestAccount: false,
      createdBy: ownerUid,
    })),
    ...dummySeed.parents.map((par) => ({
      id: emailToInviteId(par.email),
      email: par.email.toLowerCase(),
      displayName: par.displayName,
      phone: par.phone,
      role: 'parent' as const,
      instituteId: DEFAULT_INSTITUTE_ID,
      batchIds: par.enrolledBatchIds || [],
      linkedStudentIds: par.linkedStudentIds || [],
      memberCode: par.memberCode,
      memberSeq: par.memberSeq,
      preCreatedUserId: par.uid,
      claimed: false,
      invitationStatus: 'pending' as const,
      isTestAccount: false,
      createdBy: ownerUid,
    })),
  ];

  function dedupByKey<T>(items: T[], getId: (item: T) => string): T[] {
    const map = new Map<string, T>();
    for (const item of items) {
      map.set(getId(item), item);
    }
    return Array.from(map.values());
  }

  return {
    ...EMPTY_COLLECTIONS,
    institute: { ...DEFAULT_INSTITUTE, ownerId: ownerUid },
    users: dedupByKey(
      [buildSandboxOwnerProfile(DEFAULT_INSTITUTE), ...seed.users, ...dummySeed.students, ...dummySeed.parents],
      (u) => u.uid
    ),
    invites: dedupByKey(
      [...seed.invites, ...dummyInvites].map((i) => ({ ...i, createdAt: nowIso })),
      (i) => i.id
    ),
    batches: seed.batches.map((b) => ({ ...b, createdAt: nowIso })),
    enrollments: dedupByKey(
      [
        ...seed.enrollments.map((e) => ({ ...e, createdAt: nowIso })),
        ...dummySeed.enrollments.map((e) => ({ ...e, createdAt: nowIso })),
      ],
      (e) => e.id
    ),
    attendance: dedupByKey(
      [
        ...completeModules.rohanAttendance,
        ...demoAcademicSeed.attendance.map((a) => ({ ...a, createdAt: nowIso })),
      ],
      (a) => a.id
    ),
    teacherAttendance: completeModules.teacherAttendance,
    timetable: dedupByKey(
      [...seed.timetable.map((t) => ({ ...t, createdAt: nowIso })), ...completeModules.timetable],
      (t) => t.id
    ),
    materials: completeModules.materials,
    examResults: dedupByKey(
      [
        ...completeModules.rohanExams,
        ...demoAcademicSeed.exams.map((e) => ({ ...e, createdAt: nowIso })),
      ],
      (e) => e.id
    ),
    performanceAssessments: dedupByKey(
      [
        ...completeModules.rohanAssessments,
        ...demoAcademicSeed.assessments.map((p) => ({ ...p, createdAt: nowIso })),
      ],
      (p) => p.id
    ),
    onlineClasses: completeModules.onlineClasses,
    tests: completeModules.tests,
    testAnswerKeys: completeModules.testAnswerKeys,
    testAttempts: completeModules.testAttempts,
    notices: completeModules.notices,
    notifications: completeModules.notifications,
    communications: completeModules.communications,
    progressReminders: completeModules.progressReminders,
    fees: dedupByKey(
      [
        completeModules.rohanOverdueFee,
        ...seed.fees.map((f) => ({
          ...f,
          dueDate: shiftIsoDate(3),
          createdAt: nowIso,
        })),
        ...dummySeed.fees.map((f) => ({ ...f, createdAt: nowIso })),
      ],
      (f) => f.id
    ),
    messageTemplates: completeModules.messageTemplates,
    messagingConsents: completeModules.messagingConsents,
    messageCampaigns: completeModules.messageCampaigns,
    messageLogs: completeModules.messageLogs,
    auditLogs: completeModules.auditLogs,
    homework: [
      {
        id: 'hw_physics_electrostatics_01',
        instituteId: DEFAULT_INSTITUTE_ID,
        batchId: TEST_IDS.batchPhysics,
        batchName: 'Applied Physics - Cohort Alpha',
        subject: 'Physics',
        title: "Gauss's Law & Flux Numericals",
        description:
          'Solve Exercise 1.15 to 1.24 from NCERT Part 1 in your fair notebook. Show complete vector diagrams and units for each step.',
        assignedDate: shiftIsoDate(-1),
        dueDate: shiftIsoDate(2),
        assignedBy: TEST_IDS.teacherPriya,
        assignedByName: 'Priya Patil',
        createdAt: nowIso,
      },
      {
        id: 'hw_math_calculus_02',
        instituteId: DEFAULT_INSTITUTE_ID,
        batchId: TEST_IDS.batchMath,
        batchName: 'Mathematics - Cohort Beta',
        subject: 'Mathematics',
        title: 'Definite Integration Practice Set 4',
        description:
          'Attempt all 12 problems covering King property and symmetric limits. Bring doubts to tomorrow morning revision class.',
        assignedDate: today,
        dueDate: shiftIsoDate(3),
        assignedBy: TEST_IDS.teacherAmit,
        assignedByName: 'Amit Sharma',
        createdAt: nowIso,
      },
      {
        id: 'hw_chemistry_kinetics_03',
        instituteId: DEFAULT_INSTITUTE_ID,
        batchId: TEST_IDS.batchChemistry,
        batchName: 'Chemistry - Cohort Gamma',
        subject: 'Chemistry',
        title: 'First-Order Reaction Half-Life Worksheet',
        description:
          'Complete worksheet questions 1–10 and memorize the Arrhenius equation derivation for the weekly quiz.',
        assignedDate: today,
        dueDate: shiftIsoDate(4),
        assignedBy: TEST_IDS.teacherRahul,
        assignedByName: 'Rahul Deshmukh',
        createdAt: nowIso,
      },
    ],
  };
}

const REMEMBER_ME_KEY = 'acc_remember_me';
const SAVED_IDENTIFIER_KEY = 'acc_saved_identifier';
const KNOWN_ALIASES_KEY = 'acc_known_login_aliases';

interface RememberedLoginAlias {
  email: string;
  phone?: string;
  rollNumber?: string;
  uid?: string;
}

function getInitialRememberMe(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(REMEMBER_ME_KEY) !== '0';
  } catch {
    return true;
  }
}

function getSavedIdentifier(): string {
  if (typeof window === 'undefined') return '';
  try {
    if (!getInitialRememberMe()) return '';
    return window.localStorage.getItem(SAVED_IDENTIFIER_KEY) || '';
  } catch {
    return '';
  }
}

function loadRememberedAliases(): RememberedLoginAlias[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(KNOWN_ALIASES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as RememberedLoginAlias[]) : [];
  } catch {
    return [];
  }
}

function saveRememberedLogin(profile: UserProfile, explicitIdentifier?: string) {
  if (typeof window === 'undefined' || !profile.email) return;
  try {
    window.localStorage.setItem(REMEMBER_ME_KEY, '1');
    const savedId = (explicitIdentifier || profile.phone || profile.rollNumber || profile.email).trim();
    if (savedId) {
      window.localStorage.setItem(SAVED_IDENTIFIER_KEY, savedId);
    }
    const existing = loadRememberedAliases().filter(
      (item) => item.email.toLowerCase() !== profile.email.toLowerCase()
    );
    const next: RememberedLoginAlias[] = [
      {
        email: profile.email.trim().toLowerCase(),
        phone: profile.phone?.trim() || undefined,
        rollNumber: profile.rollNumber?.trim() || undefined,
        uid: profile.uid,
      },
      ...existing,
    ].slice(0, 15);
    window.localStorage.setItem(KNOWN_ALIASES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota restrictions
  }
}

function clearRememberedLogin() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(REMEMBER_ME_KEY, '0');
    window.localStorage.removeItem(SAVED_IDENTIFIER_KEY);
    window.localStorage.removeItem(KNOWN_ALIASES_KEY);
  } catch {
    // Ignore storage restrictions
  }
}

function resolveIdentifierToEmail(rawIdentifier: string): string | null {
  const trimmed = rawIdentifier.trim();
  if (!trimmed) return null;
  if (trimmed.includes('@')) {
    return trimmed.toLowerCase();
  }
  const normalizedPhone = trimmed.replace(/\D/g, '').slice(-10);
  const lower = trimmed.toLowerCase();
  const aliases = loadRememberedAliases();
  for (const item of aliases) {
    const itemPhone = (item.phone || '').replace(/\D/g, '').slice(-10);
    if (normalizedPhone.length === 10 && itemPhone === normalizedPhone) {
      return item.email;
    }
    if (item.rollNumber && item.rollNumber.toLowerCase() === lower) {
      return item.email;
    }
    if (item.uid && item.uid.toLowerCase() === lower) {
      return item.email;
    }
  }
  return null;
}

function formatFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code || '')
      : '';
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Invalid Mobile Number / User ID or password. Please check your credentials and try again.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid registered email address, Mobile Number, or User ID.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many failed sign-in attempts. Please wait a few minutes or use Forgot Password.';
  }
  if (code === 'auth/user-disabled') {
    return 'This account has been disabled. Please contact the institute owner.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Google sign-in was cancelled before completing.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Email & Password sign-in is not enabled in Firebase Authentication yet.';
  }
  return err instanceof Error ? err.message : 'Unable to sign in. Please try again.';
}

function formatSyncErrorNotice(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (parsed.error) {
        const ctx = parsed.path ? ` (${parsed.operationType || 'sync'} on ${parsed.path})` : '';
        return `${parsed.error}${ctx}`;
      }
    } catch {
      // Fallback to raw message
    }
  }
  return trimmed;
}

export function App() {
  const initialInviteToken =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('invite')?.trim() || null
      : null;

  const initialSandboxRequested =
    !initialInviteToken &&
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('testSandbox') === '1';

  const [inviteToken] = useState<string | null>(initialInviteToken);
  const [inviteResolving, setInviteResolving] = useState<boolean>(Boolean(initialInviteToken));
  const [inviteState, setInviteState] = useState<ResolvedInvitationState | null>(null);

  const [authReady, setAuthReady] = useState(initialSandboxRequested);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [sandboxMode, setSandboxMode] = useState(initialSandboxRequested);
  const [profile, setProfile] = useState<UserProfile | null>(
    initialSandboxRequested ? buildSandboxOwnerProfile(DEFAULT_INSTITUTE) : null
  );
  const [instituteId, setInstituteId] = useState<string>(DEFAULT_INSTITUTE_ID);
  const [data, setData] = useState<PortalCollectionsState>(() =>
    initialSandboxRequested
      ? createInitialSandboxCollections('test_owner_director')
      : EMPTY_COLLECTIONS
  );

  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [savedIdentifier, setSavedIdentifier] = useState<string>(() => getSavedIdentifier());
  const [pendingStudentOtps, setPendingStudentOtps] = useState<PendingOwnerOtpItem[]>([]);
  const [invitationStatuses, setInvitationStatuses] = useState<
    Record<string, OwnerInvitationStatusItem>
  >({});

  type LoginRoleOption = UserRole | 'auto';
  const sandboxModeRef = useRef<boolean>(initialSandboxRequested);
  const pendingExpectedRoleRef = useRef<LoginRoleOption>('auto');
  const pendingStudentAdmissionIdRef = useRef<string>('');
  const pendingVerifiedActivationRef = useRef<boolean>(false);
  const rememberMeRef = useRef<boolean>(getInitialRememberMe());
  const pendingIdentifierRef = useRef<string>('');
  const lastStudentSyncDigestRef = useRef<string>('');
  const liveSeedTriggeredRef = useRef<string | null>(null);

  const [activePortal, setActivePortal] = useState<UserRole>(
    initialSandboxRequested ? 'owner' : 'student'
  );
  const [activeTab, setActiveTab] = useState<string>(
    initialSandboxRequested ? 'dashboard' : 'dashboard'
  );
  const [settingsRoute, setSettingsRoute] = useState<SettingsSection | null>(null);
  const [previewUserIds, setPreviewUserIds] = useState<Partial<Record<UserRole, string>>>({
    teacher: TEST_IDS.teacherPriya,
    student: TEST_IDS.studentRohan,
    parent: TEST_IDS.parentRohan,
  });
  const [providerStatus, setProviderStatus] = useState<ProviderStatusResponse>({
    whatsappCloudConfigured: false,
    rateLimitDelayMs: 100,
    maxAttempts: 3,
    reachable: false,
  });

  useEffect(() => {
    if (!inviteToken) {
      setInviteResolving(false);
      setInviteState(null);
      return;
    }
    let active = true;
    setInviteResolving(true);
    void resolveInvitationToken(inviteToken)
      .then((resolved) => {
        if (active) setInviteState(resolved);
      })
      .finally(() => {
        if (active) setInviteResolving(false);
      });
    return () => {
      active = false;
    };
  }, [inviteToken]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setSyncError(null);

      if (!user) {
        if (!sandboxModeRef.current) {
          setProfile(null);
          setData(EMPTY_COLLECTIONS);
        }
        setAuthReady(true);
        return;
      }
      sandboxModeRef.current = false;
      setSandboxMode(false);
      setAuthError(null);

      try {
        const expectedRole = pendingExpectedRoleRef.current;
        const verifiedActivation = pendingVerifiedActivationRef.current;
        if (expectedRole === 'teacher' && isBootstrapOwnerEmail(user.email)) {
          pendingExpectedRoleRef.current = 'auto';
          pendingStudentAdmissionIdRef.current = '';
          pendingVerifiedActivationRef.current = false;
          await signOut(auth);
          setProfile(null);
          setData(EMPTY_COLLECTIONS);
          setAuthError(
            'Owner credentials cannot be used to access the Teacher Portal. Please select the Owner tab.'
          );
          return;
        }

        const { profile: resolvedProfile, institute } = await ensureUserAndInstitute(user, {
          verifiedActivation,
          expectedRole,
        });
        pendingVerifiedActivationRef.current = false;
        if (resolvedProfile.status === 'pending_verification') {
          pendingExpectedRoleRef.current = 'auto';
          pendingStudentAdmissionIdRef.current = '';
          await signOut(auth);
          setProfile(null);
          setData(EMPTY_COLLECTIONS);
          setAuthError(
            'Your account is pending verification. Please complete First-Time Activation using the OTP sent to your registered mobile.'
          );
          return;
        }
        if (resolvedProfile.status === 'inactive' || resolvedProfile.status === 'suspended') {
          pendingExpectedRoleRef.current = 'auto';
          pendingStudentAdmissionIdRef.current = '';
          await signOut(auth);
          setProfile(null);
          setData(EMPTY_COLLECTIONS);
          setAuthError('Your account is currently inactive. Please contact the institute owner.');
          return;
        }

        if (expectedRole !== 'auto' && resolvedProfile.role !== expectedRole) {
          pendingExpectedRoleRef.current = 'auto';
          pendingStudentAdmissionIdRef.current = '';
          await signOut(auth);
          setProfile(null);
          setData(EMPTY_COLLECTIONS);
          setAuthError(
            `This account is registered as ${resolvedProfile.role}, not ${expectedRole}. Please choose the matching portal tab.`
          );
          return;
        }
        const expectedAdmissionId = pendingStudentAdmissionIdRef.current;
        if (expectedRole === 'student') {
          const actualAdmissionId = (
            resolvedProfile.admissionId ||
            resolvedProfile.memberCode ||
            resolvedProfile.rollNumber ||
            ''
          )
            .trim()
            .toUpperCase();
          if (!expectedAdmissionId || !actualAdmissionId || actualAdmissionId !== expectedAdmissionId) {
            pendingExpectedRoleRef.current = 'auto';
            pendingStudentAdmissionIdRef.current = '';
            await signOut(auth);
            setProfile(null);
            setData(EMPTY_COLLECTIONS);
            setAuthError(
              !expectedAdmissionId
                ? 'Admission ID is compulsory for Student Portal login. Please enter your Admission ID.'
                : 'The entered Admission ID does not match this Google account. Please verify your Admission ID and try again.'
            );
            return;
          }
        }
        pendingExpectedRoleRef.current = 'auto';
        pendingStudentAdmissionIdRef.current = '';

        if (rememberMeRef.current) {
          saveRememberedLogin(resolvedProfile, pendingIdentifierRef.current);
          setSavedIdentifier(getSavedIdentifier());
        } else {
          clearRememberedLogin();
          setSavedIdentifier('');
        }
        pendingIdentifierRef.current = '';

        setProfile(resolvedProfile);
        setInstituteId(institute.id || DEFAULT_INSTITUTE_ID);
        setData((prev) => ({ ...prev, institute }));

        const parsed = parseHashRoute(window.location.hash);
        if (parsed.settingsSection) {
          setActivePortal(resolvedProfile.role);
          setActiveTab('account');
          setSettingsRoute(parsed.settingsSection);
        } else {
          const valid = resolveValidPortalAndTab(
            resolvedProfile.role,
            parsed.portal,
            parsed.tab
          );
          setActivePortal(valid.portal);
          setActiveTab(valid.tab);
          setSettingsRoute(null);
        }
      } catch (err) {
        pendingExpectedRoleRef.current = 'auto';
        pendingStudentAdmissionIdRef.current = '';
        pendingVerifiedActivationRef.current = false;
        const msg = err instanceof Error ? err.message : 'Unable to load institute profile.';
        try {
          await signOut(auth);
        } catch {
          // Non-blocking sign-out cleanup
        }
        setProfile(null);
        setData(EMPTY_COLLECTIONS);
        setAuthError(msg);
      } finally {
        setAuthReady(true);
      }
    });

    return unsub;
  }, [initialSandboxRequested]);

  useEffect(() => {
    if (!authReady || sandboxMode || !firebaseUser || !profile) return;

    const unsubscribe = subscribePortalCollections({
      profile,
      instituteId,
      onUpdate: (patch) => {
        setSyncError(null);
        setData((prev) => ({ ...prev, ...patch }));
      },
      onProfileChange: (updatedProfile) => {
        setProfile((cur) => {
          if (!cur || cur.uid !== updatedProfile.uid) return cur;
          const sameRole = cur.role === updatedProfile.role;
          const sameStatus = (cur.status || 'active') === (updatedProfile.status || 'active');
          const sameEnrolled =
            JSON.stringify([...(cur.enrolledBatchIds || [])].sort()) ===
            JSON.stringify([...(updatedProfile.enrolledBatchIds || [])].sort());
          const sameAssigned =
            JSON.stringify([...(cur.assignedBatchIds || [])].sort()) ===
            JSON.stringify([...(updatedProfile.assignedBatchIds || [])].sort());
          const sameLinked =
            JSON.stringify([...(cur.linkedStudentIds || [])].sort()) ===
            JSON.stringify([...(updatedProfile.linkedStudentIds || [])].sort());
          const sameAvatar =
            (cur.photoURL || '') === (updatedProfile.photoURL || '') &&
            (cur.gender || '') === (updatedProfile.gender || '') &&
            (cur.avatarType || '') === (updatedProfile.avatarType || '');
          if (sameRole && sameStatus && sameEnrolled && sameAssigned && sameLinked && sameAvatar) {
            return cur;
          }
          return updatedProfile;
        });
      },
      onError: (err) => {
        setSyncError(formatSyncErrorNotice(err.message));
      },
    });

    return unsubscribe;
  }, [authReady, sandboxMode, firebaseUser, profile, instituteId]);

  useEffect(() => {
    if (!authReady || sandboxMode || !firebaseUser || profile?.role !== 'owner') {
      return;
    }
    const seedKey = `${firebaseUser.uid}:${instituteId}`;
    if (liveSeedTriggeredRef.current === seedKey) return;
    liveSeedTriggeredRef.current = seedKey;

    void seedCompleteInstituteToFirestore({
      ownerUid: firebaseUser.uid,
      ownerName: profile.displayName || 'Aditya Kamble (Owner)',
      instituteId,
    }).catch((err) => {
      console.warn('Institute auto-seed check skipped:', err instanceof Error ? err.message : err);
    });
  }, [authReady, sandboxMode, firebaseUser, profile?.role, profile?.displayName, instituteId]);

  useEffect(() => {
    if (
      !authReady ||
      sandboxMode ||
      !firebaseUser ||
      (profile?.role !== 'owner' && profile?.role !== 'teacher')
    ) {
      return;
    }
    const allowedRoles = profile.role === 'owner' ? ['student', 'teacher', 'parent'] : ['student', 'parent'];
    const roleUsers = data.users.filter(
      (u) =>
        allowedRoles.includes(u.role) &&
        Boolean(resolveUserMemberCode(u))
    );
    if (roleUsers.length === 0) return;

    const digest = roleUsers
      .map(
        (u) =>
          `${u.uid}:${u.role}:${resolveUserMemberCode(u)}:${u.phone || ''}:${u.status || 'active'}:${u.otpVerified ? 1 : 0}:${u.passwordSet ? 1 : 0}:${u.invitationStatus || ''}:${u.isTestData ? 1 : 0}:${(u.linkedStudentIds || []).join(',')}`
      )
      .sort()
      .join('|');

    if (digest === lastStudentSyncDigestRef.current) return;
    lastStudentSyncDigestRef.current = digest;
    void syncRoleAccountsRegistryWithBackend(firebaseUser, roleUsers).then(() => {
      if (profile.role === 'owner') {
        void fetchPendingStudentOtpsForOwner(firebaseUser).then(setPendingStudentOtps);
      }
      void fetchOwnerInvitationStatuses(firebaseUser).then(setInvitationStatuses);
    });
  }, [authReady, sandboxMode, firebaseUser, profile?.role, data.users]);

  useEffect(() => {
    let active = true;
    void fetchMessagingProviderStatus({
      firebaseUser: sandboxMode ? null : firebaseUser,
      whatsappPhoneNumberId: data.institute.whatsappPhoneNumberId,
    }).then((status) => {
      if (active) setProviderStatus(status);
    });
    return () => {
      active = false;
    };
  }, [authReady, sandboxMode, firebaseUser, data.institute.whatsappPhoneNumberId]);

  useEffect(() => {
    function handleHashChange() {
      if (!profile) return;
      const parsed = parseHashRoute(window.location.hash);
      if (parsed.settingsSection) {
        setSettingsRoute(parsed.settingsSection);
        setActiveTab('account');
        return;
      }
      setSettingsRoute(null);
      const valid = resolveValidPortalAndTab(profile.role, parsed.portal, parsed.tab);
      setActivePortal(valid.portal);
      setActiveTab(valid.tab);
    }

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [profile]);

  function navigatePortalTab(portal: UserRole, tab: string) {
    if (!profile) return;
    const valid = resolveValidPortalAndTab(profile.role, portal, tab);
    setSettingsRoute(null);
    setActivePortal(valid.portal);
    setActiveTab(valid.tab);
    window.location.hash = `#/${valid.portal}/${valid.tab}`;
  }

  function openGlobalSettings(section: SettingsSection) {
    setSettingsRoute(section);
    setActiveTab('account');
    window.location.hash = `#/settings/${section}`;
  }

  function enterClientPreview() {
    sandboxModeRef.current = true;
    setSandboxMode(true);
    setAuthError(null);
    setProfile(buildSandboxOwnerProfile(DEFAULT_INSTITUTE));
    setData(createInitialSandboxCollections('test_owner_director'));
    setActivePortal('owner');
    setActiveTab('dashboard');
    setSettingsRoute(null);
    window.location.hash = '#/owner/dashboard';
  }

  function exitTestSandbox() {
    sandboxModeRef.current = false;
    setSandboxMode(false);
    setProfile(null);
    setData(EMPTY_COLLECTIONS);
    setSettingsRoute(null);
    window.location.hash = '';
  }

  function switchToAccountPortal(role: UserRole, userId: string) {
    setPreviewUserIds((prev) => ({ ...prev, [role]: userId }));
    navigatePortalTab(role, 'dashboard');
  }

  async function handlePasswordSignIn(params: {
    identifier: string;
    password: string;
    rememberMe: boolean;
    expectedRole: UserRole | 'auto';
    inviteToken?: string | null;
  }): Promise<PasswordSignInOutcome | void> {
    setSigningIn(true);
    setAuthError(null);
    rememberMeRef.current = params.rememberMe;

    const activeToken = params.inviteToken ?? inviteToken;
    if (activeToken) {
      if (!inviteState || !inviteState.valid || !inviteState.role) {
        pendingExpectedRoleRef.current = 'auto';
        pendingIdentifierRef.current = '';
        setSigningIn(false);
        setAuthError(
          inviteState?.error ||
            'This invitation link is invalid, expired, or revoked. Please request a fresh WhatsApp link from the institute owner.'
        );
        return;
      }
    }

    const effectiveExpectedRole: UserRole | 'auto' =
      activeToken && inviteState?.valid && inviteState.role
        ? inviteState.role
        : params.expectedRole;

    pendingExpectedRoleRef.current = effectiveExpectedRole;
    pendingIdentifierRef.current = params.identifier.trim();

    if (!params.rememberMe) {
      clearRememberedLogin();
      setSavedIdentifier('');
    }

    try {
      const isRolePortalMode =
        effectiveExpectedRole === 'student' ||
        effectiveExpectedRole === 'teacher' ||
        effectiveExpectedRole === 'parent';

      if (
        effectiveExpectedRole === 'teacher' &&
        (isBootstrapOwnerEmail(params.identifier) || isOwnerPhoneNumber(params.identifier))
      ) {
        pendingExpectedRoleRef.current = 'auto';
        pendingIdentifierRef.current = '';
        setAuthError(
          'Owner credentials cannot be used to sign in to the Teacher Portal. Please select the Owner tab.'
        );
        return;
      }

      // Verify Student / Teacher / Parent mobile or ID login against server RoleAuthEngine
      if (isRolePortalMode || effectiveExpectedRole === 'auto' || Boolean(activeToken)) {
        const roleCheck = await verifyRoleLoginViaBackend({
          identifier: params.identifier,
          password: params.password,
          expectedRole: isRolePortalMode
            ? (effectiveExpectedRole as InvitedPortalRole)
            : undefined,
          inviteToken: activeToken || undefined,
        });

        if (roleCheck) {
          if (roleCheck.status === 'otp_required') {
            pendingExpectedRoleRef.current = 'auto';
            pendingIdentifierRef.current = '';
            return {
              otpRequired: true,
              role: roleCheck.role,
              memberCode: roleCheck.memberCode || roleCheck.admissionId,
              admissionId: roleCheck.admissionId || roleCheck.memberCode,
              maskedPhone: roleCheck.maskedPhone,
              displayName: roleCheck.displayName,
            };
          }
          if (
            roleCheck.status === 'invalid_password' ||
            roleCheck.status === 'blocked' ||
            roleCheck.status === 'error'
          ) {
            pendingExpectedRoleRef.current = 'auto';
            pendingIdentifierRef.current = '';
            setAuthError(roleCheck.error || 'Unable to sign in with those credentials.');
            return;
          }
          if (roleCheck.status === 'ok' && roleCheck.email) {
            pendingExpectedRoleRef.current = roleCheck.role || effectiveExpectedRole;
            await setPersistence(
              auth,
              params.rememberMe ? browserLocalPersistence : browserSessionPersistence
            );
            try {
              await signInWithEmailAndPassword(auth, roleCheck.email, params.password);
            } catch (fbErr) {
              const code =
                typeof fbErr === 'object' && fbErr !== null && 'code' in fbErr
                  ? String((fbErr as { code?: string }).code || '')
                  : '';
              if (code === 'auth/user-not-found') {
                await createUserWithEmailAndPassword(auth, roleCheck.email, params.password);
              } else {
                throw fbErr;
              }
            }
            return;
          }
        } else if (activeToken || isRolePortalMode) {
          pendingExpectedRoleRef.current = 'auto';
          pendingIdentifierRef.current = '';
          const roleLabel =
            effectiveExpectedRole === 'teacher'
              ? 'Teacher'
              : effectiveExpectedRole === 'parent'
                ? 'Parent'
                : 'Student';
          setAuthError(
            `No ${roleLabel} account matched that mobile number or ID. Verify your registered details or contact the institute owner.`
          );
          return;
        }
      }

      const resolvedEmail = resolveIdentifierToEmail(params.identifier);
      if (!resolvedEmail) {
        pendingExpectedRoleRef.current = 'auto';
        pendingIdentifierRef.current = '';
        setAuthError(
          'Enter your registered Email address, Mobile Number, or User ID (ACC/TCH/PAR2026...) to sign in.'
        );
        return;
      }

      await setPersistence(
        auth,
        params.rememberMe ? browserLocalPersistence : browserSessionPersistence
      );
      await signInWithEmailAndPassword(auth, resolvedEmail, params.password);
    } catch (err) {
      pendingExpectedRoleRef.current = 'auto';
      pendingIdentifierRef.current = '';
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setSigningIn(false);
    }
  }

  async function handleCompleteStudentOtpSetup(params: {
    identifier: string;
    otp: string;
    newPassword: string;
    rememberMe: boolean;
    expectedRole?: InvitedPortalRole;
    inviteToken?: string | null;
  }) {
    setSigningIn(true);
    setAuthError(null);
    rememberMeRef.current = params.rememberMe;
    const activeToken = params.inviteToken ?? inviteToken;
    const resolvedExpectedRole =
      activeToken && inviteState?.valid && inviteState.role
        ? inviteState.role
        : params.expectedRole || 'student';

    pendingExpectedRoleRef.current = resolvedExpectedRole;
    pendingIdentifierRef.current = params.identifier.trim();

    if (!params.rememberMe) {
      clearRememberedLogin();
      setSavedIdentifier('');
    }

    try {
      const verified = await verifyRoleOtpAndSetPassword({
        identifier: params.identifier,
        otp: params.otp,
        newPassword: params.newPassword,
        expectedRole: resolvedExpectedRole,
        inviteToken: activeToken || undefined,
      });

      pendingExpectedRoleRef.current = verified.role || resolvedExpectedRole;
      pendingVerifiedActivationRef.current = true;

      await setPersistence(
        auth,
        params.rememberMe ? browserLocalPersistence : browserSessionPersistence
      );

      try {
        await createUserWithEmailAndPassword(auth, verified.email, params.newPassword);
      } catch (fbErr) {
        const code =
          typeof fbErr === 'object' && fbErr !== null && 'code' in fbErr
            ? String((fbErr as { code?: string }).code || '')
            : '';
        if (code === 'auth/email-already-in-use') {
          await signInWithEmailAndPassword(auth, verified.email, params.newPassword);
        } else {
          throw fbErr;
        }
      }

      if (activeToken) {
        void resolveInvitationToken(activeToken).then(setInviteState);
      }
    } catch (err) {
      pendingExpectedRoleRef.current = 'auto';
      pendingIdentifierRef.current = '';
      pendingVerifiedActivationRef.current = false;
      const msg = formatFirebaseAuthError(err);
      setAuthError(msg);
      throw new Error(msg);
    } finally {
      setSigningIn(false);
    }
  }

  async function handleForgotPassword(identifier: string) {
    const resolvedEmail = resolveIdentifierToEmail(identifier);
    if (!resolvedEmail) {
      throw new Error(
        'Please enter your registered Email address (or Student Mobile / Admission ID for OTP reset).'
      );
    }
    try {
      await sendPasswordResetEmail(auth, resolvedEmail);
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err));
    }
  }

  async function handleGoogleSignIn(
    rememberMe = rememberMeRef.current,
    expectedRole: UserRole | 'auto' = 'auto',
    studentAdmissionId?: string
  ) {
    const cleanAdmissionId = (studentAdmissionId || '').trim().toUpperCase();
    if (expectedRole === 'student' && !cleanAdmissionId) {
      setAuthError('Admission ID is compulsory for Student Portal login. Please enter your Admission ID.');
      return;
    }
    setSigningIn(true);
    setAuthError(null);
    rememberMeRef.current = rememberMe;
    pendingExpectedRoleRef.current = expectedRole;
    pendingStudentAdmissionIdRef.current = expectedRole === 'student' ? cleanAdmissionId : '';
    pendingIdentifierRef.current = expectedRole === 'student' ? cleanAdmissionId : '';

    if (!rememberMe) {
      clearRememberedLogin();
      setSavedIdentifier('');
    }

    try {
      await setPersistence(
        auth,
        rememberMe ? browserLocalPersistence : browserSessionPersistence
      );
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      pendingExpectedRoleRef.current = 'auto';
      pendingStudentAdmissionIdRef.current = '';
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setSigningIn(false);
    }
  }

  async function handleLogout() {
    if (sandboxMode) {
      exitTestSandbox();
      return;
    }
    pendingExpectedRoleRef.current = 'auto';
    await signOut(auth);
    setProfile(null);
    setData(EMPTY_COLLECTIONS);
    setSettingsRoute(null);
    window.location.hash = '';
  }

  function upsertSandboxArrayItem<T extends { id?: string; uid?: string }>(
    list: T[],
    item: T,
    key: 'id' | 'uid' = 'id'
  ): T[] {
    const targetKey = key === 'uid' ? item.uid : item.id;
    const idx = list.findIndex((existing) => (key === 'uid' ? existing.uid : existing.id) === targetKey);
    if (idx >= 0) {
      const next = [...list];
      next[idx] = { ...next[idx], ...item };
      return next;
    }
    return [item, ...list];
  }

  async function saveDocSafe(
    collectionName: keyof PortalCollectionsState,
    id: string,
    payload: Record<string, unknown>,
    isExisting = false
  ) {
    if (sandboxMode) {
      const nowIso = new Date().toISOString();
      const record = { ...payload, id, createdAt: payload.createdAt || nowIso, updatedAt: nowIso };
      setData((prev) => {
        const cur = prev[collectionName];
        if (!Array.isArray(cur)) return prev;
        return {
          ...prev,
          [collectionName]: upsertSandboxArrayItem(
            cur as Array<{ id?: string }>,
            record as { id?: string },
            'id'
          ),
        };
      });
      return;
    }
    await upsertDocument(collectionName, id, payload, isExisting);
  }

  async function handleUpdateProfile(patch: {
    displayName: string;
    phone: string;
    notifyOnAbsence: boolean;
    notifyOnNotices: boolean;
    notifyOnFees?: boolean;
    whatsappNotifications?: boolean;
    smsNotifications?: boolean;
    twoFactorEnabled?: boolean;
    gender?: UserGender;
    avatarType?: AvatarType;
    photoURL?: string;
  }) {
    if (!profile) return;
    if (sandboxMode) {
      setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
      setData((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.uid === profile.uid ? { ...u, ...patch } : u)),
      }));
      return;
    }
    await updateUserProfileRecord(profile.uid, patch);
    setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
  }

  async function logAudit(
    params: Omit<AuditLog, 'id' | 'instituteId' | 'actorId' | 'actorName' | 'actorRole' | 'createdAt'>
  ) {
    if (!profile || (profile.role !== 'owner' && profile.role !== 'teacher')) return;
    const entry: AuditLog = {
      id: generateSafeId('audit'),
      instituteId: data.institute.id || DEFAULT_INSTITUTE_ID,
      actorId: profile.uid,
      actorName: profile.displayName,
      actorRole: profile.role,
      createdAt: new Date().toISOString(),
      ...params,
    };
    if (sandboxMode) {
      setData((prev) => ({ ...prev, auditLogs: [entry, ...prev.auditLogs] }));
      return;
    }
    await createAuditLogRecord(entry);
  }

  async function handleUpdateInstitute(patch: Partial<Institute>) {
    const merged: Institute = { ...data.institute, ...patch };
    if (!sandboxMode) {
      await saveInstituteSettings(merged);
    }
    setData((prev) => ({ ...prev, institute: merged }));
    await logAudit({
      action: 'institute_settings',
      entityType: 'institute',
      entityId: merged.id,
      summary: `Updated institute settings (${Object.keys(patch).join(', ') || 'profile'})`,
    });
  }

  async function handleCreateBatch(batch: Omit<Batch, 'createdAt' | 'updatedAt'>) {
    if (!profile || profile.role !== 'owner') {
      throw new Error('Only the Institute Owner can create batches.');
    }
    await saveDocSafe('batches', batch.id, batch as unknown as Record<string, unknown>, false);
    if (!sandboxMode) {
      await syncBatchTeacherScope(batch.teacherId, batch.id, true);
    } else {
      setData((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.uid === batch.teacherId
            ? {
                ...u,
                assignedBatchIds: Array.from(new Set([...(u.assignedBatchIds || []), batch.id])),
              }
            : u
        ),
      }));
    }
    await logAudit({
      action: 'institute_settings',
      entityType: 'batch',
      entityId: batch.id,
      summary: `Created batch "${batch.name}" (${batch.subject}) assigned to ${batch.teacherName || batch.teacherId}`,
      newValue: `status=${batch.status}, teacher=${batch.teacherId}`,
    });
  }

  async function handleUpdateBatch(batch: Batch, patch: Partial<Batch>) {
    if (!profile || profile.role !== 'owner') {
      throw new Error('Only the Institute Owner can edit, reassign, or deactivate batches.');
    }
    const nextBatch: Batch = {
      ...batch,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    await saveDocSafe('batches', batch.id, nextBatch as unknown as Record<string, unknown>, true);
    const teacherChanged = Boolean(patch.teacherId && patch.teacherId !== batch.teacherId);
    if (!sandboxMode) {
      if (teacherChanged && nextBatch.teacherId) {
        await syncBatchTeacherScope(nextBatch.teacherId, batch.id, true);
      }
    } else if (teacherChanged) {
      setData((prev) => ({
        ...prev,
        users: prev.users.map((u) => {
          if (u.uid === batch.teacherId) {
            return {
              ...u,
              assignedBatchIds: (u.assignedBatchIds || []).filter((id) => id !== batch.id),
            };
          }
          if (u.uid === nextBatch.teacherId) {
            return {
              ...u,
              assignedBatchIds: Array.from(new Set([...(u.assignedBatchIds || []), batch.id])),
            };
          }
          return u;
        }),
      }));
    }
    await logAudit({
      action: 'institute_settings',
      entityType: 'batch',
      entityId: batch.id,
      summary: `Updated batch "${nextBatch.name}" (${Object.keys(patch).join(', ') || 'details'})`,
      previousValue: `name=${batch.name}, teacher=${batch.teacherId}, status=${batch.status}`,
      newValue: `name=${nextBatch.name}, teacher=${nextBatch.teacherId}, status=${nextBatch.status}`,
    });
  }

  async function handleDeleteBatch(batchId: string) {
    if (!profile || profile.role !== 'owner') {
      throw new Error('Only the Institute Owner can delete batches.');
    }
    const target = data.batches.find((b) => b.id === batchId);
    if (sandboxMode) {
      setData((prev) => ({
        ...prev,
        batches: prev.batches.filter((b) => b.id !== batchId),
        users: prev.users.map((u) => ({
          ...u,
          ...(u.assignedBatchIds ? { assignedBatchIds: u.assignedBatchIds.filter((id) => id !== batchId) } : {}),
          ...(u.enrolledBatchIds ? { enrolledBatchIds: u.enrolledBatchIds.filter((id) => id !== batchId) } : {}),
        })),
        enrollments: prev.enrollments.filter((e) => e.batchId !== batchId),
      }));
    } else {
      await removeDocument('batches', batchId);
    }
    await logAudit({
      action: 'institute_settings',
      entityType: 'batch',
      entityId: batchId,
      summary: `Deleted batch "${target?.name || batchId}"`,
      previousValue: target ? `${target.name} (${target.subject})` : batchId,
    });
  }

  async function handleTransferStudentBatch(
    studentId: string,
    fromBatchId: string,
    toBatchId: string
  ) {
    if (!profile || profile.role !== 'owner') {
      throw new Error('Only the Institute Owner can transfer students between batches.');
    }
    if (!studentId || !toBatchId || fromBatchId === toBatchId) {
      throw new Error('Choose a different destination batch for transfer.');
    }
    const student = data.users.find((u) => u.uid === studentId);
    const fromBatch = data.batches.find((b) => b.id === fromBatchId);
    const toBatch = data.batches.find((b) => b.id === toBatchId);
    if (!toBatch) {
      throw new Error('Selected destination batch was not found.');
    }

    const oldEnrollments = data.enrollments.filter(
      (e) => e.studentId === studentId && e.batchId === fromBatchId && e.status !== 'inactive'
    );
    const newEnrId = `enr_${toBatchId}_${studentId}`.slice(0, 120);
    const linkedParent = data.users.find(
      (u) => u.role === 'parent' && (u.linkedStudentIds || []).includes(studentId)
    );
    const newEnr: Omit<Enrollment, 'createdAt' | 'updatedAt'> = {
      id: newEnrId,
      instituteId: data.institute.id || DEFAULT_INSTITUTE_ID,
      batchId: toBatchId,
      studentId,
      studentName: student?.displayName || studentId,
      parentId: linkedParent?.uid,
      status: 'active',
      enrolledAt: getTodayIso(),
    };

    if (sandboxMode) {
      const nowIso = new Date().toISOString();
      setData((prev) => ({
        ...prev,
        enrollments: [
          { ...newEnr, createdAt: nowIso },
          ...prev.enrollments
            .filter((e) => e.id !== newEnrId)
            .map((e) =>
              e.studentId === studentId && e.batchId === fromBatchId
                ? { ...e, status: 'inactive' as const, updatedAt: nowIso }
                : e
            ),
        ],
        users: prev.users.map((u) => {
          if (u.uid === studentId) {
            const nextBatches = Array.from(
              new Set([...(u.enrolledBatchIds || []).filter((id) => id !== fromBatchId), toBatchId])
            );
            const nextTeachers = toBatch.teacherId
              ? Array.from(new Set([...(u.authorizedTeacherIds || []), toBatch.teacherId]))
              : u.authorizedTeacherIds;
            return { ...u, enrolledBatchIds: nextBatches, authorizedTeacherIds: nextTeachers };
          }
          if (u.role === 'parent' && (u.linkedStudentIds || []).includes(studentId)) {
            const nextBatches = Array.from(
              new Set([...(u.enrolledBatchIds || []).filter((id) => id !== fromBatchId), toBatchId])
            );
            return { ...u, enrolledBatchIds: nextBatches };
          }
          return u;
        }),
      }));
    } else {
      for (const oldEnr of oldEnrollments) {
        await saveDocSafe(
          'enrollments',
          oldEnr.id,
          { ...oldEnr, status: 'inactive' } as unknown as Record<string, unknown>,
          true
        );
      }
      await saveDocSafe('enrollments', newEnrId, newEnr as unknown as Record<string, unknown>, false);
      const nextStudentBatches = Array.from(
        new Set([
          ...(student?.enrolledBatchIds || []).filter((id) => id !== fromBatchId),
          toBatchId,
        ])
      ).slice(0, 50);
      const nextStudentTeachers = toBatch.teacherId
        ? Array.from(new Set([...(student?.authorizedTeacherIds || []), toBatch.teacherId])).slice(0, 50)
        : student?.authorizedTeacherIds;
      await updateUserProfileRecord(studentId, {
        enrolledBatchIds: nextStudentBatches,
        ...(nextStudentTeachers ? { authorizedTeacherIds: nextStudentTeachers } : {}),
      });
      if (linkedParent) {
        const nextParentBatches = Array.from(
          new Set([
            ...(linkedParent.enrolledBatchIds || []).filter((id) => id !== fromBatchId),
            toBatchId,
          ])
        ).slice(0, 50);
        await updateUserProfileRecord(linkedParent.uid, {
          enrolledBatchIds: nextParentBatches,
        });
      }
    }

    await logAudit({
      action: 'role_change',
      entityType: 'enrollment',
      entityId: newEnrId,
      summary: `Transferred ${student?.displayName || studentId} from "${fromBatch?.name || fromBatchId || 'Unassigned'}" to "${toBatch.name}"`,
      previousValue: fromBatchId || 'none',
      newValue: toBatchId,
    });
  }

  async function handleEnrollStudent(enr: Omit<Enrollment, 'createdAt' | 'updatedAt'>) {
    await saveDocSafe('enrollments', enr.id, enr as unknown as Record<string, unknown>, false);
    const batch = data.batches.find((b) => b.id === enr.batchId);
    if (!sandboxMode) {
      await syncEnrollmentScope({
        studentId: enr.studentId,
        batchId: enr.batchId,
        teacherId: batch?.teacherId,
      });
    } else {
      setData((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.uid === enr.studentId
            ? {
                ...u,
                enrolledBatchIds: Array.from(new Set([...(u.enrolledBatchIds || []), enr.batchId])),
                authorizedTeacherIds: batch?.teacherId
                  ? Array.from(new Set([...(u.authorizedTeacherIds || []), batch.teacherId]))
                  : u.authorizedTeacherIds,
              }
            : u
        ),
      }));
    }
  }

  async function handleOwnerUpdateUser(uid: string, patch: Partial<UserProfile>) {
    const targetUser = data.users.find((u) => u.uid === uid);
    const nextPatch: Partial<UserProfile> = { ...patch };
    if (patch.linkedStudentIds && !patch.enrolledBatchIds) {
      const linkedSet = new Set(patch.linkedStudentIds);
      const childBatchIds = Array.from(
        new Set(
          data.enrollments
            .filter((e) => linkedSet.has(e.studentId) && e.status !== 'inactive')
            .map((e) => e.batchId)
        )
      );
      if (childBatchIds.length > 0) {
        nextPatch.enrolledBatchIds = childBatchIds;
      }
    }
    if (sandboxMode) {
      setData((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.uid === uid ? { ...u, ...nextPatch } : u)),
      }));
    } else {
      await updateUserProfileRecord(uid, nextPatch);
    }
    if (patch.role || patch.linkedStudentIds || patch.status) {
      await logAudit({
        action: 'role_change',
        entityType: 'user',
        entityId: uid,
        summary: `Updated account access for ${targetUser?.displayName || uid}`,
        previousValue: targetUser
          ? `role=${targetUser.role}${targetUser.status ? `, status=${targetUser.status}` : ''}`
          : undefined,
        newValue: `role=${patch.role || targetUser?.role || 'unchanged'}${patch.status ? `, status=${patch.status}` : ''}`,
      });
    }
  }

  async function createNotifSafe(notif: Omit<AppNotification, 'createdAt'>) {
    if (sandboxMode) {
      const record: AppNotification = { ...notif, createdAt: new Date().toISOString() };
      setData((prev) => ({ ...prev, notifications: [record, ...prev.notifications] }));
      return;
    }
    await createNotificationRecord(notif);
  }

  async function createCommSafe(msg: Omit<CommunicationMessage, 'createdAt'>) {
    if (sandboxMode) {
      const record: CommunicationMessage = { ...msg, createdAt: new Date().toISOString() };
      setData((prev) => ({ ...prev, communications: [record, ...prev.communications] }));
      return;
    }
    await createCommunicationRecord(msg);
  }

  async function handleSaveAttemptDraft(
    attempt: Omit<TestAttempt, 'createdAt' | 'updatedAt'>,
    isExisting: boolean
  ) {
    await saveDocSafe('testAttempts', attempt.id, attempt as unknown as Record<string, unknown>, isExisting);
  }

  async function handleSubmitAttempt(
    attempt: Omit<TestAttempt, 'createdAt' | 'updatedAt'>,
    isExisting: boolean
  ) {
    await saveDocSafe('testAttempts', attempt.id, attempt as unknown as Record<string, unknown>, isExisting);
  }

  async function handleEvaluateAttempt(
    attempt: TestAttempt,
    score: number,
    maxScore: number,
    feedback: string
  ) {
    const percentage = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
    await saveDocSafe(
      'testAttempts',
      attempt.id,
      {
        ...attempt,
        status: 'evaluated',
        score,
        maxScore,
        percentage,
        feedback,
      } as unknown as Record<string, unknown>,
      true
    );
    await logAudit({
      action: 'exam_evaluation',
      entityType: 'testAttempt',
      entityId: attempt.id,
      summary: `Evaluated ${attempt.studentName || attempt.studentId} test attempt (${score}/${maxScore})`,
      previousValue: attempt.score !== undefined ? `${attempt.score}/${attempt.maxScore || maxScore}` : 'ungraded',
      newValue: `${score}/${maxScore} (${percentage}%)`,
    });
  }

  async function handleSaveExamResult(result: Omit<ExamResult, 'createdAt' | 'updatedAt'>) {
    const isExisting = data.examResults.some((ex) => ex.id === result.id);
    await saveDocSafe('examResults', result.id, result as unknown as Record<string, unknown>, isExisting);

    if (profile) {
      const pct = result.maxScore > 0 ? Math.round((result.score / result.maxScore) * 100) : 0;
      await createNotifSafe({
        id: generateSafeId('notif_exam'),
        instituteId: data.institute.id,
        recipientUid: result.studentId,
        recipientRole: 'student',
        batchId: result.batchId,
        category: 'exam',
        title: `New Exam Result: ${result.examTitle}`,
        message: `${result.studentName || result.studentId} scored ${result.score}/${result.maxScore} (${pct}% · Grade ${result.grade}) in ${result.subject}.`,
        senderId: profile.uid,
        senderName: profile.displayName,
        readBy: [],
      });
    }

    await logAudit({
      action: 'exam_evaluation',
      entityType: 'examResult',
      entityId: result.id,
      summary: `Saved ${result.subject} marks for ${result.studentName || result.studentId}: ${result.score}/${result.maxScore} (${result.grade})`,
      newValue: `${result.score}/${result.maxScore} (${result.grade})`,
    });
  }

  async function handleMarkAttendanceBulk(
    entries: Array<Omit<AttendanceRecord, 'createdAt' | 'updatedAt'>>,
    reason?: string
  ) {
    const existingById = new Map(data.attendance.map((r) => [r.id, r]));
    const changed = entries.filter((e) => {
      const prev = existingById.get(e.id);
      return prev && prev.status !== e.status;
    });

    if (sandboxMode) {
      const nowIso = new Date().toISOString();
      setData((prev) => {
        let nextAttendance = [...prev.attendance];
        for (const rec of entries) {
          nextAttendance = upsertSandboxArrayItem(
            nextAttendance,
            { ...rec, createdAt: nowIso, updatedAt: nowIso },
            'id'
          );
        }
        return { ...prev, attendance: nextAttendance };
      });
    } else {
      await batchMarkAttendance(entries);
    }

    if (entries.length > 0) {
      const sample = entries[0];
      const presentCount = entries.filter((e) => e.status === 'present').length;
      const absentCount = entries.filter((e) => e.status === 'absent').length;
      await logAudit({
        action: 'attendance_update',
        entityType: 'attendance',
        entityId: `${sample.batchId}_${sample.sessionDate}`,
        summary:
          changed.length > 0
            ? `Updated attendance for ${changed.length} student(s) on ${sample.sessionDate}`
            : `Saved attendance roll for ${entries.length} student(s) on ${sample.sessionDate} (${presentCount} present, ${absentCount} absent)`,
        reason: reason?.trim() || (changed.length > 0 ? 'Staff roll correction' : undefined),
        previousValue:
          changed.length > 0
            ? changed.slice(0, 4).map((c) => `${c.studentName || c.studentId}:${existingById.get(c.id)?.status}`).join(', ')
            : undefined,
        newValue:
          changed.length > 0
            ? changed.slice(0, 4).map((c) => `${c.studentName || c.studentId}:${c.status}`).join(', ')
            : `${presentCount} present / ${absentCount} absent`,
      });
    }

    if (profile && data.institute.autoAbsenceAlert !== false) {
      const absentEntries = entries.filter((e) => e.status === 'absent');
      for (const abs of absentEntries.slice(0, 15)) {
        const batchObj = data.batches.find((b) => b.id === abs.batchId);
        await createNotifSafe({
          id: generateSafeId('notif_abs'),
          instituteId: data.institute.id,
          recipientUid: abs.studentId,
          recipientRole: 'parent',
          batchId: abs.batchId,
          category: 'attendance',
          title: `Absence Alert: ${abs.studentName || abs.studentId}`,
          message: `Marked ABSENT on ${abs.sessionDate} for ${batchObj?.name || abs.batchId}.`,
          senderId: sandboxMode ? abs.markedBy || profile.uid : profile.uid,
          senderName: sandboxMode ? abs.markedByName || profile.displayName : profile.displayName,
          whatsappReady: true,
          readBy: [],
          isTestAccount: Boolean(batchObj?.isTestAccount),
        });
      }
    }
  }

  async function handleMarkTeacherAttendance(
    record: Omit<TeacherAttendanceRecord, 'createdAt' | 'updatedAt'>
  ) {
    if (sandboxMode) {
      const nowIso = new Date().toISOString();
      setData((prev) => ({
        ...prev,
        teacherAttendance: upsertSandboxArrayItem(
          prev.teacherAttendance,
          { ...record, createdAt: nowIso, updatedAt: nowIso },
          'id'
        ),
      }));
    } else {
      await markTeacherAttendanceRecord(record);
    }
    await logAudit({
      action: 'teacher_attendance',
      entityType: 'teacherAttendance',
      entityId: record.id,
      summary: `Faculty attendance: ${record.teacherName} marked ${record.status.toUpperCase()} on ${record.date}`,
      newValue: `${record.status}${record.checkInTime ? ` (${record.checkInTime})` : ''}`,
    });
  }

  async function handleBroadcastNotice(params: {
    title: string;
    body: string;
    audience: Notice['audience'];
    priority: Notice['priority'];
    whatsappDispatched: boolean;
  }) {
    if (!profile) return;
    const noticeId = generateSafeId('notice');
    await saveDocSafe(
      'notices',
      noticeId,
      {
        id: noticeId,
        instituteId: data.institute.id,
        title: params.title,
        body: params.body,
        audience: params.audience,
        priority: params.priority || 'normal',
        authorId: profile.uid,
        authorName: profile.displayName,
        whatsappDispatched: params.whatsappDispatched,
      },
      false
    );

    const roleTarget: 'all' | UserRole =
      params.audience === 'students'
        ? 'student'
        : params.audience === 'parents'
          ? 'parent'
          : params.audience === 'teachers'
            ? 'teacher'
            : 'all';

    await createNotifSafe({
      id: generateSafeId('notif'),
      instituteId: data.institute.id,
      recipientRole: roleTarget,
      category: 'notice',
      title: params.title,
      message: params.body,
      senderId: profile.uid,
      senderName: profile.displayName,
      whatsappReady: params.whatsappDispatched,
      readBy: [],
    });
  }

  async function handleLogIndividualWhatsApp(params: {
    recipient: UserProfile;
    student: UserProfile;
    subject: string;
    body: string;
    category: 'attendance' | 'fee_overdue' | 'fee_late' | 'general';
    channel?: 'whatsapp' | 'sms';
  }) {
    if (!profile) return;
    const effectiveActor = resolveLiveOrSandboxActor({
      sandboxMode,
      profile,
      activePortal,
      previewTeacherId: previewUserIds.teacher,
      users: data.users,
    });
    const resolvedChannel: 'whatsapp' | 'sms' = params.channel === 'sms' ? 'sms' : 'whatsapp';

    await createCommSafe({
      id: generateSafeId(resolvedChannel === 'sms' ? 'msg_sms' : 'msg_wa'),
      instituteId: data.institute.id,
      senderId: effectiveActor.uid,
      senderName: effectiveActor.displayName,
      senderRole: effectiveActor.role,
      recipientId: params.recipient.uid,
      recipientName: params.recipient.displayName,
      recipientPhone: params.recipient.phone,
      studentId: params.student.uid,
      channel: resolvedChannel,
      subject: params.subject,
      body: params.body,
      read: false,
      deliveryStatus: 'confirmed',
      isTestAccount: Boolean(params.recipient.isTestAccount || params.student.isTestAccount),
    });

    await logAudit({
      action: 'bulk_messaging',
      entityType: 'communication',
      entityId: params.recipient.uid,
      summary: `Confirmed ${resolvedChannel === 'sms' ? 'Normal SMS' : 'WhatsApp'} (${params.category}) to ${params.recipient.displayName} for ${params.student.displayName}`,
    });
  }

  async function handleProvisionTestAccounts() {
    if (!profile) {
      return { createdCount: 0, updatedCount: 0, skippedExistingNonTest: [], alreadySyncedCount: 0 };
    }
    if (sandboxMode) {
      const plan = planTestAccountUpserts({
        existingUsers: data.users,
        existingInvites: data.invites,
        existingBatches: data.batches,
        existingEnrollments: data.enrollments,
        existingTimetable: data.timetable,
        ownerUid: profile.uid,
        instituteId: data.institute.id || DEFAULT_INSTITUTE_ID,
      });
      const nowIso = new Date().toISOString();
      setData((prev) => ({
        ...prev,
        users: [
          ...prev.users.map((u) => plan.usersToUpdate.find((up) => up.uid === u.uid) || u),
          ...plan.usersToCreate,
        ],
        invites: [
          ...prev.invites,
          ...plan.invitesToCreate.map((i) => ({ ...i, createdAt: nowIso })),
        ],
        batches: [
          ...prev.batches,
          ...plan.batchesToCreate.map((b) => ({ ...b, createdAt: nowIso })),
        ],
        enrollments: [
          ...prev.enrollments,
          ...plan.enrollmentsToCreate.map((e) => ({ ...e, createdAt: nowIso })),
        ],
        timetable: [
          ...prev.timetable,
          ...plan.timetableToCreate.map((t) => ({ ...t, createdAt: nowIso })),
        ],
      }));
      return {
        createdCount:
          plan.usersToCreate.length +
          plan.invitesToCreate.length +
          plan.batchesToCreate.length +
          plan.enrollmentsToCreate.length +
          plan.timetableToCreate.length,
        updatedCount: plan.usersToUpdate.length,
        skippedExistingNonTest: plan.skippedExistingNonTest,
        alreadySyncedCount: plan.alreadySyncedIds.length,
      };
    }

    const res = await syncTestAccountsToFirestore({
      existingUsers: data.users,
      existingInvites: data.invites,
      existingBatches: data.batches,
      existingEnrollments: data.enrollments,
      existingTimetable: data.timetable,
      ownerUid: profile.uid,
      instituteId: data.institute.id || DEFAULT_INSTITUTE_ID,
    });
    if (profile.role === 'owner') {
      await seedCompleteInstituteToFirestore({
        ownerUid: profile.uid,
        ownerName: profile.displayName,
        instituteId: data.institute.id || DEFAULT_INSTITUTE_ID,
        forceUpgrade: true,
      });
    }
    return res;
  }

  async function handleProvisionThirtyTestStudents() {
    if (!profile) {
      return {
        createdStudents: 0,
        createdParents: 0,
        createdFees: 0,
        alreadySyncedCount: 0,
        skippedExistingNonTest: [],
      };
    }

    if (sandboxMode) {
      const accountPlan = planTestAccountUpserts({
        existingUsers: data.users,
        existingInvites: data.invites,
        existingBatches: data.batches,
        existingEnrollments: data.enrollments,
        existingTimetable: data.timetable,
        ownerUid: profile.uid,
        instituteId: data.institute.id || DEFAULT_INSTITUTE_ID,
      });

      const plan = planThirtyTestStudentsUpserts({
        existingUsers: data.users,
        existingEnrollments: data.enrollments,
        existingFees: data.fees,
        instituteId: data.institute.id || DEFAULT_INSTITUTE_ID,
      });

      const demoAcademicSeed = buildDemoAcademicAndAttendanceSeed({
        instituteId: data.institute.id || DEFAULT_INSTITUTE_ID,
        todayIso: DEMO_INITIAL_DATE,
      });

      const nowIso = new Date().toISOString();
      setData((prev) => {
        const existingAttIds = new Set(prev.attendance.map((a) => a.id));
        const existingExamIds = new Set(prev.examResults.map((e) => e.id));
        const existingAssessIds = new Set(prev.performanceAssessments.map((p) => p.id));
        return {
          ...prev,
          users: [
            ...prev.users.map(
              (u) =>
                plan.usersToUpdate.find((up) => up.uid === u.uid) ||
                accountPlan.usersToUpdate.find((up) => up.uid === u.uid) ||
                u
            ),
            ...accountPlan.usersToCreate,
            ...plan.usersToCreate,
          ],
          batches: [
            ...prev.batches,
            ...accountPlan.batchesToCreate.map((b) => ({ ...b, createdAt: nowIso })),
          ],
          enrollments: [
            ...prev.enrollments,
            ...accountPlan.enrollmentsToCreate.map((e) => ({ ...e, createdAt: nowIso })),
            ...plan.enrollmentsToCreate.map((e) => ({ ...e, createdAt: nowIso })),
          ],
          fees: [
            ...prev.fees.map((f) => {
              const up = plan.feesToUpdate.find((fu) => fu.id === f.id);
              return up ? { ...f, ...up } : f;
            }),
            ...plan.feesToCreate.map((f) => ({ ...f, createdAt: nowIso })),
          ],
          attendance: [
            ...prev.attendance,
            ...demoAcademicSeed.attendance
              .filter((a) => !existingAttIds.has(a.id))
              .map((a) => ({ ...a, createdAt: nowIso })),
          ],
          examResults: [
            ...prev.examResults,
            ...demoAcademicSeed.exams
              .filter((e) => !existingExamIds.has(e.id))
              .map((e) => ({ ...e, createdAt: nowIso })),
          ],
          performanceAssessments: [
            ...prev.performanceAssessments,
            ...demoAcademicSeed.assessments
              .filter((p) => !existingAssessIds.has(p.id))
              .map((p) => ({ ...p, createdAt: nowIso })),
          ],
        };
      });

      return {
        createdStudents: plan.usersToCreate.filter((u) => u.role === 'student').length,
        createdParents: plan.usersToCreate.filter((u) => u.role === 'parent').length,
        createdFees: plan.feesToCreate.length,
        alreadySyncedCount: plan.alreadyExistingCount,
        skippedExistingNonTest: plan.skippedExistingNonTest,
      };
    }

    await syncTestAccountsToFirestore({
      existingUsers: data.users,
      existingInvites: data.invites,
      existingBatches: data.batches,
      existingEnrollments: data.enrollments,
      existingTimetable: data.timetable,
      ownerUid: profile.uid,
      instituteId: data.institute.id || DEFAULT_INSTITUTE_ID,
    });

    const dummyRes = await syncDummyTestStudentsToFirestore({
      existingUsers: data.users,
      existingBatches: data.batches,
      existingEnrollments: data.enrollments,
      existingFees: data.fees,
      existingAttendance: data.attendance,
      existingExamResults: data.examResults,
      existingAssessments: data.performanceAssessments,
      ownerUid: profile.uid,
      instituteId: data.institute.id || DEFAULT_INSTITUTE_ID,
    });

    if (profile.role === 'owner') {
      await seedCompleteInstituteToFirestore({
        ownerUid: profile.uid,
        ownerName: profile.displayName,
        instituteId: data.institute.id || DEFAULT_INSTITUTE_ID,
        forceUpgrade: true,
      });
    }

    return dummyRes;
  }

  async function handleIssueRoleInvitation(member: UserProfile): Promise<{
    inviteUrl: string;
    tokenId: string;
    expiresAt: string;
    memberCode: string;
  }> {
    if (!profile || (profile.role !== 'owner' && profile.role !== 'teacher')) {
      throw new Error('Staff authentication required to issue invitations.');
    }
    if (profile.role === 'teacher' && member.role !== 'student' && member.role !== 'parent') {
      throw new Error('Teachers can issue portal invitations for Student and Parent accounts.');
    }
    if (member.role !== 'student' && member.role !== 'teacher' && member.role !== 'parent') {
      throw new Error('Invitations are supported for Student, Teacher, and Parent accounts.');
    }
    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://adityacoaching.in';

    let targetMember = member;
    let memberCode = resolveUserMemberCode(member);

    if (!memberCode) {
      if (member.role === 'teacher') {
        const gen = generateNextTeacherId({ existingUsers: data.users, existingInvites: data.invites });
        memberCode = gen.teacherId;
        targetMember = { ...member, memberCode: gen.teacherId, memberSeq: gen.seq };
        if (!sandboxMode) {
          await updateUserProfileRecord(member.uid, { memberCode: gen.teacherId, memberSeq: gen.seq });
        } else {
          setData((prev) => ({
            ...prev,
            users: prev.users.map((u) =>
              u.uid === member.uid ? { ...u, memberCode: gen.teacherId, memberSeq: gen.seq } : u
            ),
          }));
        }
      } else if (member.role === 'parent') {
        const gen = generateNextParentId({ existingUsers: data.users, existingInvites: data.invites });
        memberCode = gen.parentId;
        targetMember = { ...member, memberCode: gen.parentId, memberSeq: gen.seq };
        if (!sandboxMode) {
          await updateUserProfileRecord(member.uid, { memberCode: gen.parentId, memberSeq: gen.seq });
        } else {
          setData((prev) => ({
            ...prev,
            users: prev.users.map((u) =>
              u.uid === member.uid ? { ...u, memberCode: gen.parentId, memberSeq: gen.seq } : u
            ),
          }));
        }
      } else {
        const gen = generateNextAdmissionId({ existingUsers: data.users, existingInvites: data.invites });
        memberCode = gen.admissionId;
        targetMember = {
          ...member,
          admissionId: gen.admissionId,
          admissionSeq: gen.seq,
          rollNumber: gen.admissionId,
        };
        if (!sandboxMode) {
          await updateUserProfileRecord(member.uid, {
            admissionId: gen.admissionId,
            admissionSeq: gen.seq,
            rollNumber: gen.admissionId,
          });
        }
      }
    }

    if (sandboxMode || !firebaseUser) {
      const token = `sandbox_${member.role}_${memberCode.toLowerCase()}_${Date.now().toString(36)}`;
      const tokenId = `tid_${Date.now().toString(36)}`;
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      setData((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.uid === targetMember.uid
            ? {
                ...u,
                memberCode,
                invitationStatus: 'pending',
                invitationTokenId: tokenId,
                invitationExpiresAt: expiresAt,
              }
            : u
        ),
      }));
      return {
        inviteUrl: buildInvitationPortalUrl(origin, token),
        tokenId,
        expiresAt,
        memberCode,
      };
    }

    const issued = await issueRoleInvitationViaBackend({
      firebaseUser,
      targetUser: targetMember,
      allUsers: data.users,
    });

    await syncInvitationMetadataInFirestore({
      member: targetMember,
      allUsers: data.users,
      patch: {
        invitationStatus: issued.invitationStatus,
        invitationTokenId: issued.tokenId,
        invitationExpiresAt: issued.expiresAt,
      },
    });

    const refreshedStatuses = await fetchOwnerInvitationStatuses(firebaseUser);
    setInvitationStatuses(refreshedStatuses);

    return {
      inviteUrl: buildInvitationPortalUrl(origin, issued.token),
      tokenId: issued.tokenId,
      expiresAt: issued.expiresAt,
      memberCode: issued.memberCode || memberCode,
    };
  }

  async function handleMarkInvitationSent(member: UserProfile, tokenId?: string) {
    const sentAt = new Date().toISOString();
    if (sandboxMode || !firebaseUser) {
      setData((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.uid === member.uid
            ? {
                ...u,
                invitationStatus: 'sent',
                invitationTokenId: tokenId || u.invitationTokenId,
                invitationSentAt: sentAt,
              }
            : u
        ),
      }));
      return;
    }

    await markInvitationSentViaBackend({
      firebaseUser,
      uid: member.linkedProfileUid || member.uid,
      tokenId: tokenId || member.invitationTokenId,
    });
    await syncInvitationMetadataInFirestore({
      member,
      allUsers: data.users,
      patch: {
        invitationStatus: 'sent',
        invitationTokenId: tokenId || member.invitationTokenId,
        invitationSentAt: sentAt,
      },
    });
    const refreshedStatuses = await fetchOwnerInvitationStatuses(firebaseUser);
    setInvitationStatuses(refreshedStatuses);
  }

  async function handleRevokeRoleInvitation(member: UserProfile) {
    const revokedAt = new Date().toISOString();
    if (sandboxMode || !firebaseUser) {
      setData((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.uid === member.uid
            ? { ...u, invitationStatus: 'revoked', revokedAt }
            : u
        ),
      }));
      return;
    }

    await revokeInvitationViaBackend({
      firebaseUser,
      uid: member.linkedProfileUid || member.uid,
    });
    await syncInvitationMetadataInFirestore({
      member,
      allUsers: data.users,
      patch: {
        invitationStatus: 'revoked',
        revokedAt,
      },
    });
    const refreshedStatuses = await fetchOwnerInvitationStatuses(firebaseUser);
    setInvitationStatuses(refreshedStatuses);
    await logAudit({
      action: 'role_change',
      entityType: 'user',
      entityId: member.uid,
      summary: `Revoked invitation link for ${member.displayName} (${resolveUserMemberCode(member) || member.uid})`,
    });
  }

  async function handleCreateStudentAdmission(params: {
    displayName: string;
    phone: string;
    gender?: UserGender;
    studentEmail?: string;
    course?: string;
    className?: string;
    address?: string;
    batchId?: string;
    parentName?: string;
    parentPhone?: string;
    parentEmail?: string;
  }): Promise<{
    admissionId: string;
    studentProfile: UserProfile;
    linkedParentProfile?: UserProfile;
    inviteUrl?: string;
    tokenId?: string;
  }> {
    if (!profile || (profile.role !== 'owner' && profile.role !== 'teacher')) {
      throw new Error('Owner or teacher authentication required to add a student.');
    }

    const activeActor =
      sandboxMode && profile.role === 'owner' && activePortal === 'teacher' && previewUserIds.teacher
        ? data.users.find((u) => u.uid === previewUserIds.teacher) || profile
        : profile;

    if (sandboxMode) {
      const cleanPhone = normalizeIndianPhone(params.phone) || params.phone.trim();
      const conflict = findDuplicateMemberConflict({
        phone: cleanPhone,
        email: params.studentEmail,
        existingUsers: data.users,
        existingInvites: data.invites,
      });
      if (conflict) {
        throw new Error(conflict);
      }

      const { admissionId, seq } = generateNextAdmissionId({
        existingUsers: data.users,
        existingInvites: data.invites,
      });
      const preUid = `stu_${admissionId.toLowerCase()}`;
      const cleanParentPhone = normalizeIndianPhone(params.parentPhone) || (params.parentPhone || '').trim();
      const trimmedParentEmail = params.parentEmail?.trim().toLowerCase() || '';
      const trimmedParentName = params.parentName?.trim() || '';
      const finalEmail =
        params.studentEmail && params.studentEmail.trim().includes('@')
          ? params.studentEmail.trim().toLowerCase()
          : buildStudentInternalEmail(admissionId);
      const selectedBatch = params.batchId
        ? data.batches.find((b) => b.id === params.batchId)
        : undefined;
      const todayIso = getTodayIso();
      const nowIso = new Date().toISOString();
      const authorizedTeacherIds = Array.from(
        new Set(
          [
            selectedBatch?.teacherId,
            activeActor.role === 'teacher' ? activeActor.uid : undefined,
            activeActor.role === 'teacher' ? activeActor.linkedProfileUid : undefined,
          ].filter((id): id is string => Boolean(id))
        )
      );

      const studentProfile: UserProfile = {
        uid: preUid,
        email: finalEmail,
        displayName: params.displayName.trim(),
        phone: cleanPhone,
        role: 'student',
        instituteId: data.institute.id || DEFAULT_INSTITUTE_ID,
        status: 'active',
        ...(params.gender ? { gender: params.gender } : {}),
        avatarType: resolveDefaultAvatarType('student', params.gender, params.displayName),
        admissionId,
        admissionSeq: seq,
        memberCode: admissionId,
        memberSeq: seq,
        rollNumber: admissionId,
        course: params.course?.trim() || selectedBatch?.subject || 'Coaching Program',
        ...(params.className?.trim() ? { className: params.className.trim() } : {}),
        ...(params.address?.trim() ? { address: params.address.trim() } : {}),
        admissionDate: todayIso,
        parentPhone: cleanParentPhone || undefined,
        parentEmail: trimmedParentEmail || undefined,
        enrolledBatchIds: selectedBatch ? [selectedBatch.id] : [],
        authorizedTeacherIds,
        otpVerified: false,
        passwordSet: false,
        accountActivated: false,
        invitationStatus: 'pending',
        notifyOnAbsence: true,
        notifyOnNotices: true,
        notifyOnFees: true,
        whatsappNotifications: true,
        smsNotifications: true,
        isTestAccount: false,
        isTestData: false,
        createdAt: nowIso,
      };

      const studentInvite: RoleInvite = {
        id: emailToInviteId(finalEmail),
        email: finalEmail,
        displayName: studentProfile.displayName,
        phone: cleanPhone,
        role: 'student',
        instituteId: studentProfile.instituteId,
        batchIds: selectedBatch ? [selectedBatch.id] : undefined,
        rollNumber: admissionId,
        admissionId,
        memberCode: admissionId,
        memberSeq: seq,
        preCreatedUserId: preUid,
        course: studentProfile.course,
        claimed: false,
        invitationStatus: 'pending',
        isTestAccount: false,
        createdBy: activeActor.uid,
        createdAt: nowIso,
      };

      const hasValidParentPhone = cleanParentPhone.replace(/[^\d]/g, '').length >= 10;
      const matchedParent = data.users.find(
        (u) =>
          u.role === 'parent' &&
          ((trimmedParentEmail && u.email.toLowerCase() === trimmedParentEmail) ||
            (hasValidParentPhone && normalizeIndianPhone(u.phone) === cleanParentPhone))
      );

      let resolvedParentId: string | undefined = matchedParent?.uid;
      let linkedParentProfile: UserProfile | undefined = matchedParent;
      let newParentInvite: RoleInvite | undefined;

      if (matchedParent) {
        const nextLinked = Array.from(new Set([...(matchedParent.linkedStudentIds || []), preUid]));
        const nextBatches = selectedBatch
          ? Array.from(new Set([...(matchedParent.enrolledBatchIds || []), selectedBatch.id]))
          : matchedParent.enrolledBatchIds || [];
        const nextTeachers = Array.from(
          new Set([...(matchedParent.authorizedTeacherIds || []), ...authorizedTeacherIds])
        );
        linkedParentProfile = {
          ...matchedParent,
          linkedStudentIds: nextLinked,
          enrolledBatchIds: nextBatches,
          authorizedTeacherIds: nextTeachers,
        };
      } else if (hasValidParentPhone || trimmedParentName || trimmedParentEmail.includes('@')) {
        const { parentId, seq: parentSeq } = generateNextParentId({
          existingUsers: [...data.users, studentProfile],
          existingInvites: [...data.invites, studentInvite],
        });
        const parentPreUid = `par_${parentId.toLowerCase()}`;
        const finalParentEmail =
          trimmedParentEmail && trimmedParentEmail.includes('@')
            ? trimmedParentEmail
            : buildParentInternalEmail(parentId);
        const parentBatches = selectedBatch ? [selectedBatch.id] : [];

        linkedParentProfile = {
          uid: parentPreUid,
          email: finalParentEmail,
          displayName: trimmedParentName || `${studentProfile.displayName}'s Parent`,
          phone: cleanParentPhone || '',
          role: 'parent',
          instituteId: studentProfile.instituteId,
          status: 'active',
          avatarType: resolveDefaultAvatarType('parent'),
          memberCode: parentId,
          memberSeq: parentSeq,
          linkedStudentIds: [preUid],
          enrolledBatchIds: parentBatches,
          authorizedTeacherIds,
          otpVerified: false,
          passwordSet: false,
          accountActivated: false,
          invitationStatus: 'pending',
          notifyOnAbsence: true,
          notifyOnNotices: true,
          notifyOnFees: true,
          whatsappNotifications: true,
          smsNotifications: true,
          isTestAccount: false,
          isTestData: false,
          createdAt: nowIso,
        };
        newParentInvite = {
          id: emailToInviteId(finalParentEmail),
          email: finalParentEmail,
          displayName: linkedParentProfile.displayName,
          phone: cleanParentPhone || undefined,
          role: 'parent',
          instituteId: studentProfile.instituteId,
          linkedStudentIds: [preUid],
          batchIds: parentBatches.length > 0 ? parentBatches : undefined,
          memberCode: parentId,
          memberSeq: parentSeq,
          preCreatedUserId: parentPreUid,
          claimed: false,
          invitationStatus: 'pending',
          isTestAccount: false,
          createdBy: activeActor.uid,
          createdAt: nowIso,
        };
        resolvedParentId = parentPreUid;
      }

      setData((prev) => ({
        ...prev,
        users: [
          studentProfile,
          ...(!matchedParent && linkedParentProfile ? [linkedParentProfile] : []),
          ...prev.users.map((u) =>
            matchedParent && u.uid === matchedParent.uid && linkedParentProfile
              ? linkedParentProfile
              : u
          ),
        ],
        invites: [
          studentInvite,
          ...(newParentInvite ? [newParentInvite] : []),
          ...prev.invites,
        ],
        enrollments: selectedBatch
          ? [
              {
                id: `enr_${admissionId.toLowerCase()}_${selectedBatch.id}`,
                instituteId: studentProfile.instituteId || DEFAULT_INSTITUTE_ID,
                batchId: selectedBatch.id,
                studentId: preUid,
                studentName: studentProfile.displayName,
                parentId: resolvedParentId,
                status: 'active',
                enrolledAt: todayIso,
                createdAt: nowIso,
              },
              ...prev.enrollments,
            ]
          : prev.enrollments,
      }));

      await logAudit({
        action: 'role_change',
        entityType: 'user',
        entityId: preUid,
        summary: `Admitted student ${studentProfile.displayName} (${admissionId})${linkedParentProfile ? ` & linked parent ${linkedParentProfile.displayName}` : ''}`,
        newValue: admissionId,
      });

      const issued = await handleIssueRoleInvitation(studentProfile);
      return {
        admissionId,
        studentProfile,
        linkedParentProfile,
        inviteUrl: issued.inviteUrl,
        tokenId: issued.tokenId,
      };
    }

    const created = await createStudentAdmissionInFirestore({
      ownerUid: profile.uid,
      creatorRole: profile.role,
      creatorLinkedProfileUid: profile.linkedProfileUid,
      instituteId: data.institute.id || DEFAULT_INSTITUTE_ID,
      existingUsers: data.users,
      existingInvites: data.invites,
      existingBatches: data.batches,
      ...params,
    });

    let inviteUrl: string | undefined;
    let tokenId: string | undefined;
    if (firebaseUser) {
      const nextUsersForSync = [
        ...data.users,
        created.studentProfile,
        ...(created.linkedParentProfile &&
        !data.users.some((u) => u.uid === created.linkedParentProfile?.uid)
          ? [created.linkedParentProfile]
          : []),
      ];
      await syncRoleAccountsRegistryWithBackend(firebaseUser, nextUsersForSync);
      try {
        const issued = await handleIssueRoleInvitation(created.studentProfile);
        inviteUrl = issued.inviteUrl;
        tokenId = issued.tokenId;
      } catch {
        // Non-blocking initial token generation
      }
    }

    await logAudit({
      action: 'role_change',
      entityType: 'user',
      entityId: created.studentProfile.uid,
      summary: `Admitted student ${created.studentProfile.displayName} (${created.admissionId})${created.linkedParentProfile ? ` & linked parent ${created.linkedParentProfile.displayName}` : ''}`,
      newValue: created.admissionId,
    });

    return {
      admissionId: created.admissionId,
      studentProfile: created.studentProfile,
      linkedParentProfile: created.linkedParentProfile,
      inviteUrl,
      tokenId,
    };
  }

  async function handleCreateTeacherAccount(params: {
    displayName: string;
    phone: string;
    email?: string;
    subjects?: string[];
    batchIds?: string[];
  }): Promise<{
    teacherId: string;
    teacherProfile: UserProfile;
    inviteUrl?: string;
    tokenId?: string;
    otpDelivery?: {
      sentViaSms: boolean;
      gatewayConfigured: boolean;
      message: string;
    };
  }> {
    if (!profile) {
      throw new Error('Owner authentication required to create a teacher account.');
    }

    if (sandboxMode) {
      const cleanPhone = normalizeIndianPhone(params.phone);
      if (cleanPhone.length !== 10) {
        throw new Error('Please enter a valid 10-digit registered mobile number for the teacher.');
      }
      const trimmedEmail = params.email?.trim().toLowerCase() || '';
      if (isOwnerPhoneNumber(cleanPhone) || (trimmedEmail && isBootstrapOwnerEmail(trimmedEmail))) {
        throw new Error('Owner email or mobile number cannot be registered for a Teacher account.');
      }
      const conflict = findDuplicateMemberConflict({
        phone: cleanPhone,
        email: trimmedEmail || undefined,
        existingUsers: data.users,
        existingInvites: data.invites,
      });
      if (conflict) {
        throw new Error(conflict);
      }

      const { teacherId, seq } = generateNextTeacherId({
        existingUsers: data.users,
        existingInvites: data.invites,
      });
      const preUid = `tch_${teacherId.toLowerCase()}`;
      const finalEmail =
        trimmedEmail && trimmedEmail.includes('@')
          ? trimmedEmail
          : buildTeacherInternalEmail(teacherId);
      const nowIso = new Date().toISOString();

      const teacherProfile: UserProfile = {
        uid: preUid,
        email: finalEmail,
        displayName: params.displayName.trim(),
        phone: cleanPhone,
        role: 'teacher',
        instituteId: data.institute.id || DEFAULT_INSTITUTE_ID,
        status: 'pending_verification',
        avatarType: resolveDefaultAvatarType('teacher'),
        memberCode: teacherId,
        memberSeq: seq,
        subjects: params.subjects?.length ? params.subjects : undefined,
        assignedBatchIds: params.batchIds?.length ? params.batchIds : [],
        otpVerified: false,
        passwordSet: false,
        accountActivated: false,
        invitationStatus: 'pending',
        notifyOnAbsence: true,
        notifyOnNotices: true,
        notifyOnFees: true,
        whatsappNotifications: true,
        isTestAccount: false,
        isTestData: false,
        createdAt: nowIso,
      };

      const teacherInvite: RoleInvite = {
        id: emailToInviteId(finalEmail),
        email: finalEmail,
        displayName: teacherProfile.displayName,
        phone: cleanPhone,
        role: 'teacher',
        instituteId: teacherProfile.instituteId,
        batchIds: params.batchIds?.length ? params.batchIds : undefined,
        memberCode: teacherId,
        memberSeq: seq,
        preCreatedUserId: preUid,
        claimed: false,
        invitationStatus: 'pending',
        isTestAccount: false,
        createdBy: profile.uid,
        createdAt: nowIso,
      };

      setData((prev) => ({
        ...prev,
        users: [teacherProfile, ...prev.users],
        invites: [teacherInvite, ...prev.invites],
      }));

      const issued = await handleIssueRoleInvitation(teacherProfile);
      await logAudit({
        action: 'role_change',
        entityType: 'user',
        entityId: preUid,
        summary: `Created teacher account ${teacherProfile.displayName} (${teacherId})`,
        newValue: teacherId,
      });

      return {
        teacherId,
        teacherProfile,
        inviteUrl: issued.inviteUrl,
        tokenId: issued.tokenId,
        otpDelivery: {
          sentViaSms: false,
          gatewayConfigured: false,
          message: 'Preview mode — no live SMS OTP was sent.',
        },
      };
    }

    const created = await createTeacherAccountInFirestore({
      ownerUid: profile.uid,
      instituteId: data.institute.id || DEFAULT_INSTITUTE_ID,
      existingUsers: data.users,
      existingInvites: data.invites,
      existingBatches: data.batches,
      ...params,
    });

    let inviteUrl: string | undefined;
    let tokenId: string | undefined;
    let otpDelivery:
      | {
          sentViaSms: boolean;
          gatewayConfigured: boolean;
          message: string;
        }
      | undefined;

    if (firebaseUser) {
      await syncRoleAccountsRegistryWithBackend(firebaseUser, [...data.users, created.teacherProfile]);
      try {
        const issued = await handleIssueRoleInvitation(created.teacherProfile);
        inviteUrl = issued.inviteUrl;
        tokenId = issued.tokenId;
      } catch {
        // Non-blocking initial token generation
      }
      try {
        const otpRes = await requestRoleOtp({
          identifier: created.teacherId,
          channel: 'sms',
          purpose: 'first_login',
          expectedRole: 'teacher',
        });
        otpDelivery = {
          sentViaSms: Boolean(otpRes.sentViaSms),
          gatewayConfigured: Boolean(otpRes.gatewayConfigured),
          message: otpRes.message,
        };
      } catch (otpErr) {
        otpDelivery = {
          sentViaSms: false,
          gatewayConfigured: false,
          message:
            otpErr instanceof Error
              ? otpErr.message
              : 'Initial OTP could not be sent right now. Teacher can request OTP during First-Time Teacher Activation.',
        };
      }
    }

    await logAudit({
      action: 'role_change',
      entityType: 'user',
      entityId: created.teacherProfile.uid,
      summary: `Created teacher account ${created.teacherProfile.displayName} (${created.teacherId})`,
      newValue: created.teacherId,
    });

    return {
      teacherId: created.teacherId,
      teacherProfile: created.teacherProfile,
      inviteUrl,
      tokenId,
      otpDelivery,
    };
  }

  async function handleCreateParentAccount(params: {
    displayName: string;
    phone: string;
    email?: string;
    linkedStudentIds: string[];
  }): Promise<{
    parentId: string;
    parentProfile: UserProfile;
    inviteUrl?: string;
    tokenId?: string;
  }> {
    if (!profile || (profile.role !== 'owner' && profile.role !== 'teacher')) {
      throw new Error('Owner or teacher authentication required to create a parent account.');
    }

    const activeActor =
      sandboxMode && profile.role === 'owner' && activePortal === 'teacher' && previewUserIds.teacher
        ? data.users.find((u) => u.uid === previewUserIds.teacher) || profile
        : profile;

    if (sandboxMode) {
      const cleanPhone = normalizeIndianPhone(params.phone);
      if (cleanPhone.length !== 10) {
        throw new Error('Please enter a valid 10-digit registered mobile number for the parent.');
      }
      if (!params.linkedStudentIds.length) {
        throw new Error('Select at least one registered child student to link.');
      }
      const trimmedEmail = params.email?.trim().toLowerCase() || '';
      const conflict = findDuplicateMemberConflict({
        phone: cleanPhone,
        email: trimmedEmail || undefined,
        existingUsers: data.users,
        existingInvites: data.invites,
      });
      if (conflict) {
        throw new Error(conflict);
      }

      const { parentId, seq } = generateNextParentId({
        existingUsers: data.users,
        existingInvites: data.invites,
      });
      const preUid = `par_${parentId.toLowerCase()}`;
      const finalEmail =
        trimmedEmail && trimmedEmail.includes('@')
          ? trimmedEmail
          : buildParentInternalEmail(parentId);
      const nowIso = new Date().toISOString();

      const expandedLinked = Array.from(new Set(params.linkedStudentIds));
      const matchedStudents = data.users.filter(
        (u) => u.role === 'student' && expandedLinked.includes(u.uid)
      );
      const childBatchIds = Array.from(
        new Set(
          data.enrollments
            .filter((e) => expandedLinked.includes(e.studentId) && e.status !== 'inactive')
            .map((e) => e.batchId)
        )
      );
      const authorizedTeacherIds = Array.from(
        new Set(
          [
            ...matchedStudents.flatMap((s) => s.authorizedTeacherIds || []),
            activeActor.role === 'teacher' ? activeActor.uid : undefined,
            activeActor.role === 'teacher' ? activeActor.linkedProfileUid : undefined,
          ].filter((id): id is string => Boolean(id))
        )
      );

      const parentProfile: UserProfile = {
        uid: preUid,
        email: finalEmail,
        displayName: params.displayName.trim(),
        phone: cleanPhone,
        role: 'parent',
        instituteId: data.institute.id || DEFAULT_INSTITUTE_ID,
        status: 'active',
        avatarType: resolveDefaultAvatarType('parent'),
        memberCode: parentId,
        memberSeq: seq,
        linkedStudentIds: expandedLinked,
        enrolledBatchIds: childBatchIds,
        authorizedTeacherIds,
        otpVerified: false,
        passwordSet: false,
        accountActivated: false,
        invitationStatus: 'pending',
        notifyOnAbsence: true,
        notifyOnNotices: true,
        notifyOnFees: true,
        whatsappNotifications: true,
        smsNotifications: true,
        isTestAccount: false,
        isTestData: false,
        createdAt: nowIso,
      };

      const parentInvite: RoleInvite = {
        id: emailToInviteId(finalEmail),
        email: finalEmail,
        displayName: parentProfile.displayName,
        phone: cleanPhone,
        role: 'parent',
        instituteId: parentProfile.instituteId,
        linkedStudentIds: expandedLinked,
        batchIds: childBatchIds.length > 0 ? childBatchIds : undefined,
        memberCode: parentId,
        memberSeq: seq,
        preCreatedUserId: preUid,
        claimed: false,
        invitationStatus: 'pending',
        isTestAccount: false,
        createdBy: activeActor.uid,
        createdAt: nowIso,
      };

      setData((prev) => ({
        ...prev,
        users: [
          parentProfile,
          ...prev.users.map((u) => {
            if (u.role === 'student' && expandedLinked.includes(u.uid)) {
              return {
                ...u,
                parentPhone: u.parentPhone || cleanPhone,
                parentEmail: u.parentEmail || (trimmedEmail.includes('@') ? trimmedEmail : undefined),
                authorizedTeacherIds: Array.from(
                  new Set([...(u.authorizedTeacherIds || []), ...authorizedTeacherIds])
                ),
              };
            }
            return u;
          }),
        ],
        invites: [parentInvite, ...prev.invites],
        enrollments: prev.enrollments.map((e) =>
          e.status !== 'inactive' && expandedLinked.includes(e.studentId) && !e.parentId
            ? { ...e, parentId: preUid }
            : e
        ),
      }));

      const issued = await handleIssueRoleInvitation(parentProfile);
      await logAudit({
        action: 'role_change',
        entityType: 'user',
        entityId: preUid,
        summary: `Created parent account ${parentProfile.displayName} (${parentId}) linked to ${expandedLinked.length} child(ren)`,
        newValue: parentId,
      });

      return {
        parentId,
        parentProfile,
        inviteUrl: issued.inviteUrl,
        tokenId: issued.tokenId,
      };
    }

    const created = await createParentAccountInFirestore({
      ownerUid: profile.uid,
      creatorRole: profile.role,
      creatorLinkedProfileUid: profile.linkedProfileUid,
      instituteId: data.institute.id || DEFAULT_INSTITUTE_ID,
      existingUsers: data.users,
      existingInvites: data.invites,
      existingEnrollments: data.enrollments,
      ...params,
    });

    let inviteUrl: string | undefined;
    let tokenId: string | undefined;
    if (firebaseUser) {
      await syncRoleAccountsRegistryWithBackend(firebaseUser, [...data.users, created.parentProfile]);
      try {
        const issued = await handleIssueRoleInvitation(created.parentProfile);
        inviteUrl = issued.inviteUrl;
        tokenId = issued.tokenId;
      } catch {
        // Non-blocking initial token generation
      }
    }

    await logAudit({
      action: 'role_change',
      entityType: 'user',
      entityId: created.parentProfile.uid,
      summary: `Created parent account ${created.parentProfile.displayName} (${created.parentId})`,
      newValue: created.parentId,
    });

    return {
      parentId: created.parentId,
      parentProfile: created.parentProfile,
      inviteUrl,
      tokenId,
    };
  }

  async function handleUpdateParentChildren(params: {
    parent: UserProfile;
    linkedStudentIds: string[];
  }) {
    const { parent, linkedStudentIds } = params;
    if (sandboxMode) {
      const expanded = new Set(linkedStudentIds);
      const teacherIds = new Set(parent.authorizedTeacherIds || []);
      for (const s of data.users) {
        if (s.role === 'student' && (expanded.has(s.uid) || (s.linkedProfileUid && expanded.has(s.linkedProfileUid)))) {
          expanded.add(s.uid);
          if (s.linkedProfileUid) expanded.add(s.linkedProfileUid);
          for (const tId of s.authorizedTeacherIds || []) teacherIds.add(tId);
        }
      }
      const nextLinked = Array.from(expanded);
      const nextBatches = Array.from(
        new Set(
          data.enrollments
            .filter((e) => nextLinked.includes(e.studentId) && e.status !== 'inactive')
            .map((e) => e.batchId)
        )
      );
      const nextTeachers = Array.from(teacherIds);
      setData((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.uid === parent.uid
            ? {
                ...u,
                linkedStudentIds: nextLinked,
                enrolledBatchIds: nextBatches,
                authorizedTeacherIds: nextTeachers,
              }
            : u
        ),
        enrollments: prev.enrollments.map((e) =>
          e.status !== 'inactive' && nextLinked.includes(e.studentId) && !e.parentId
            ? { ...e, parentId: parent.linkedProfileUid || parent.uid }
            : e
        ),
      }));
      return;
    }

    await updateParentLinkedChildrenInFirestore({
      parent,
      allUsers: data.users,
      existingEnrollments: data.enrollments,
      linkedStudentIds,
    });

    if (firebaseUser) {
      const nextUsers = data.users.map((u) =>
        u.uid === parent.uid ? { ...u, linkedStudentIds } : u
      );
      await syncRoleAccountsRegistryWithBackend(firebaseUser, nextUsers);
    }

    await logAudit({
      action: 'role_change',
      entityType: 'user',
      entityId: parent.uid,
      summary: `Updated linked children (${linkedStudentIds.length}) for parent ${parent.displayName}`,
    });
  }

  async function handleManageRoleAccount(params: {
    member: UserProfile;
    nextStatus?: 'active' | 'inactive' | 'suspended';
    resetAuthState?: boolean;
  }) {
    const { member, nextStatus, resetAuthState = true } = params;
    const memberCode = resolveUserMemberCode(member) || member.uid;
    if (sandboxMode) {
      setData((prev) => ({
        ...prev,
        users: prev.users.map((u) => {
          if (
            u.uid !== member.uid &&
            u.linkedProfileUid !== member.uid &&
            u.uid !== member.linkedProfileUid
          ) {
            return u;
          }
          return {
            ...u,
            ...(nextStatus ? { status: nextStatus } : {}),
            ...(resetAuthState
              ? {
                  otpVerified: false,
                  passwordSet: false,
                  accountActivated: false,
                  invitationStatus: 'pending',
                  passwordResetRequestedAt: new Date().toISOString(),
                }
              : {}),
          };
        }),
      }));
      return;
    }

    await resetOrManageMemberAccountInFirestore({
      member,
      allUsers: data.users,
      nextStatus,
      resetAuthState,
    });

    if (firebaseUser) {
      await ownerResetStudentAuthBackend({
        firebaseUser,
        uid: member.linkedProfileUid || member.uid,
        memberCode,
        admissionId: member.admissionId || member.rollNumber,
        status: nextStatus,
        resetCredentials: resetAuthState,
      });
      const updatedPending = await fetchPendingStudentOtpsForOwner(firebaseUser);
      setPendingStudentOtps(updatedPending);
      const updatedStatuses = await fetchOwnerInvitationStatuses(firebaseUser);
      setInvitationStatuses(updatedStatuses);
    }

    await logAudit({
      action: 'role_change',
      entityType: 'user',
      entityId: member.uid,
      summary: resetAuthState
        ? `Reset OTP & password activation for ${member.displayName} (${memberCode})`
        : `Updated account status to ${nextStatus} for ${member.displayName} (${memberCode})`,
    });
  }

  async function handleResetStudentAccount(params: {
    student: UserProfile;
    nextStatus?: 'active' | 'inactive' | 'suspended';
    resetAuthState?: boolean;
  }) {
    return handleManageRoleAccount({
      member: params.student,
      nextStatus: params.nextStatus,
      resetAuthState: params.resetAuthState,
    });
  }

  async function handleRefreshPendingStudentOtps() {
    if (!firebaseUser || sandboxMode) return;
    const [list, statuses] = await Promise.all([
      fetchPendingStudentOtpsForOwner(firebaseUser),
      fetchOwnerInvitationStatuses(firebaseUser),
    ]);
    setPendingStudentOtps(list);
    setInvitationStatuses(statuses);
  }

  async function handleSendOwnerDirectMessage(params: {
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
  }) {
    if (!profile) return;
    await createCommSafe({
      id: generateSafeId('msg_owner'),
      instituteId: data.institute.id,
      senderId: profile.uid,
      senderName: profile.displayName,
      senderRole: profile.role,
      recipientId: params.recipientId,
      recipientName: params.recipientName,
      recipientPhone: params.recipientPhone,
      studentId: params.studentId,
      batchId: params.batchId,
      channel: params.channel,
      subject: params.subject,
      body: params.body,
      read: false,
      deliveryStatus: params.deliveryStatus,
      isTestAccount: params.isTestAccount,
    });

    if (params.deliveryStatus !== 'blocked_unconfigured') {
      await createNotifSafe({
        id: generateSafeId('notif_owner'),
        instituteId: data.institute.id,
        recipientUid: params.recipientId,
        recipientRole: params.recipientRole,
        batchId: params.batchId,
        category: 'message',
        title: params.subject,
        message: params.body,
        senderId: profile.uid,
        senderName: profile.displayName,
        whatsappReady: params.channel === 'whatsapp',
        readBy: [],
        isTestAccount: params.isTestAccount,
      });
    }
  }

  async function executeBulkCampaign(params: {
    title: string;
    category: MessageCategory;
    audience: MessageCampaign['audience'];
    channel: BulkMessagingChannel;
    batchId?: string;
    batchName?: string;
    segment?: string;
    sourceId?: string;
    templateId?: string;
    planItems: PlannedBulkDispatchItem[];
    isTestData?: boolean;
  }): Promise<{ campaign: MessageCampaign; logs: MessageLogEntry[] }> {
    if (!profile) {
      throw new Error('Authentication required to dispatch messages.');
    }

    const activeItems = params.planItems.filter((item) => !item.skipStatus);
    if (activeItems.length > 1 || params.planItems.length > 1) {
      throw new Error(
        'Bulk messaging is disabled. Select only ONE student or parent at a time.'
      );
    }

    const actor =
      sandboxMode && profile.role === 'owner' && activePortal === 'teacher' && previewUserIds.teacher
        ? data.users.find((u) => u.uid === previewUserIds.teacher) || profile
        : profile;

    const campaignId = generateSafeId('camp');
    const nowIso = new Date().toISOString();
    const safeBatchId =
      params.batchId && params.batchId !== 'all' && params.batchId !== 'all_batches'
        ? params.batchId
        : undefined;
    const isSms = params.channel === 'sms';
    const channelLabel = isSms ? 'Normal SMS' : 'WhatsApp';

    const backendLiveReady =
      !sandboxMode &&
      Boolean(firebaseUser) &&
      providerStatus.reachable &&
      (isSms ? providerStatus.smsProviderConfigured : providerStatus.whatsappCloudConfigured);

    const providerMode: MessageCampaign['providerMode'] = backendLiveReady
      ? isSms
        ? 'sms_gateway'
        : 'cloud_api'
      : 'manual_fallback';

    const initialLogs: MessageLogEntry[] = params.planItems.map((item, idx) => ({
      id: generateSafeId(`mlog_${idx}`),
      instituteId: data.institute.id || DEFAULT_INSTITUTE_ID,
      campaignId,
      dedupKey: item.dedupKey,
      recipientId: item.recipientId,
      recipientName: item.recipientName,
      recipientRole: item.recipientRole,
      recipientPhone: item.recipientPhone,
      studentId: item.studentId,
      studentName: item.studentName,
      batchId: item.batchId,
      channel: params.channel,
      category: item.category,
      subject: item.subject,
      body: item.body,
      attachmentUrl: item.attachmentUrl,
      attachmentType: item.attachmentType,
      whatsappTemplateName: item.whatsappTemplateName,
      status: item.skipStatus || 'queued',
      attempts: 0,
      maxAttempts: providerStatus.maxAttempts || 3,
      errorReason: item.skipReason,
      manualShareUrl: item.manualShareUrl,
      isTestData: item.isTestData,
      createdAt: nowIso,
      updatedAt: nowIso,
    }));

    const initialSummary = summarizeCampaignLogs(initialLogs);
    const initialCampaign: MessageCampaign = {
      id: campaignId,
      instituteId: data.institute.id || DEFAULT_INSTITUTE_ID,
      title: params.title,
      category: params.category,
      audience: params.audience,
      channel: params.channel,
      sourceId: params.sourceId,
      batchId: safeBatchId,
      batchName: params.batchName,
      segment: params.segment,
      templateId: params.templateId,
      createdBy: actor.uid,
      createdByName: actor.displayName,
      createdByRole: actor.role,
      providerMode,
      isTestData: params.isTestData ?? params.planItems.some((p) => p.isTestData),
      createdAt: nowIso,
      updatedAt: nowIso,
      ...initialSummary,
    };

    let finalLogs: MessageLogEntry[] = initialLogs;

    if (backendLiveReady && firebaseUser) {
      await saveMessageCampaignWithLogs({
        campaign: initialCampaign,
        logs: initialLogs,
      });

      try {
        let backendState = await dispatchCampaignViaBackend({
          firebaseUser,
          campaignId,
          channel: params.channel,
          category: params.category,
          logs: initialLogs,
          whatsappPhoneNumberId: data.institute.whatsappPhoneNumberId,
        });

        for (let poll = 0; poll < 8 && backendState.campaign.queuedCount > 0; poll += 1) {
          await new Promise((resolve) => setTimeout(resolve, 350));
          backendState = await pollCampaignFromBackend(firebaseUser, campaignId);
        }
        finalLogs = backendState.logs;
      } catch (err) {
        finalLogs = initialLogs.map((l) =>
          l.status === 'queued'
            ? {
                ...l,
                status: 'failed',
                attempts: 1,
                errorReason: err instanceof Error ? err.message : 'Backend dispatch error.',
                updatedAt: new Date().toISOString(),
              }
            : l
        );
      }

      const settledSummary = summarizeCampaignLogs(finalLogs);
      await updateMessageCampaignAndLogs({
        campaignPatch: {
          id: campaignId,
          ...settledSummary,
        },
        logs: finalLogs,
      });

      const finalCampaign: MessageCampaign = {
        ...initialCampaign,
        ...settledSummary,
        updatedAt: new Date().toISOString(),
      };

      await logAudit({
        action: 'bulk_messaging',
        entityType: 'messageCampaign',
        entityId: campaignId,
        summary: `Dispatched ${channelLabel}: ${params.title} (${finalCampaign.sentCount + finalCampaign.deliveredCount} accepted, ${finalCampaign.manualShareCount} manual share)`,
      });

      return { campaign: finalCampaign, logs: finalLogs };
    }

    finalLogs = await processQueueWithRateLimitAndRetries({
      logs: initialLogs,
      rateLimitDelayMs: 15,
      maxAttempts: 2,
      sendOne: async () => ({
        status: 'manual_share_required',
        errorReason: isSms
          ? 'Normal SMS gateway credentials are not configured on the server. Use the confirmed manual SMS share link below.'
          : 'WhatsApp Business Cloud API credentials are not configured on the server. Use the confirmed manual WhatsApp share link below.',
      }),
    });

    const settledSummary = summarizeCampaignLogs(finalLogs);
    const finalCampaign: MessageCampaign = {
      ...initialCampaign,
      providerMode,
      ...settledSummary,
      updatedAt: new Date().toISOString(),
    };

    if (sandboxMode) {
      setData((prev) => ({
        ...prev,
        messageCampaigns: [finalCampaign, ...prev.messageCampaigns],
        messageLogs: [...finalLogs, ...prev.messageLogs],
      }));
    } else {
      await saveMessageCampaignWithLogs({
        campaign: finalCampaign,
        logs: finalLogs,
      });
    }

    await logAudit({
      action: 'bulk_messaging',
      entityType: 'messageCampaign',
      entityId: campaignId,
      summary: `Confirmed ${channelLabel}: ${params.title} (${finalCampaign.manualShareCount} manual share)`,
    });

    return { campaign: finalCampaign, logs: finalLogs };
  }

  async function handleDispatchCustomCampaign(req: CustomCampaignDispatchRequest) {
    return executeBulkCampaign({
      title: req.title,
      category: req.category,
      audience: req.audience,
      channel: req.channel,
      batchId: req.batchId,
      batchName: req.batchName,
      segment: req.segment,
      templateId: req.templateId,
      planItems: req.planItems,
      isTestData: req.planItems.some((p) => p.isTestData),
    });
  }

  async function handleRetryCampaign(campaignId: string) {
    const campaign = data.messageCampaigns.find((c) => c.id === campaignId);
    const logs = data.messageLogs.filter((l) => l.campaignId === campaignId);
    if (!campaign || logs.length === 0) return;

    if (logs.length > 1) {
      return;
    }

    const retryable = logs.filter(
      (l) => l.status === 'failed' || l.status === 'blocked_unconfigured'
    );
    if (retryable.length === 0) return;

    const retryChannel: BulkMessagingChannel = campaign.channel === 'sms' ? 'sms' : 'whatsapp';
    const isSms = retryChannel === 'sms';

    const backendLiveReady =
      !sandboxMode &&
      Boolean(firebaseUser) &&
      providerStatus.reachable &&
      (isSms ? providerStatus.smsProviderConfigured : providerStatus.whatsappCloudConfigured);

    let updatedLogs: MessageLogEntry[] = logs;

    if (backendLiveReady && firebaseUser) {
      try {
        let backendState = await retryCampaignViaBackend(firebaseUser, campaignId).catch(() =>
          dispatchCampaignViaBackend({
            firebaseUser,
            campaignId,
            channel: retryChannel,
            category: campaign.category,
            logs: retryable,
            whatsappPhoneNumberId: data.institute.whatsappPhoneNumberId,
          })
        );
        for (let poll = 0; poll < 8 && backendState.campaign.queuedCount > 0; poll += 1) {
          await new Promise((resolve) => setTimeout(resolve, 350));
          backendState = await pollCampaignFromBackend(firebaseUser, campaignId);
        }
        const byId = new Map(backendState.logs.map((l) => [l.id, l]));
        updatedLogs = logs.map((orig) => byId.get(orig.id) || orig);
      } catch {
        // Leave existing status unchanged on network failure
      }
    } else {
      updatedLogs = await processQueueWithRateLimitAndRetries({
        logs,
        rateLimitDelayMs: 15,
        maxAttempts: 2,
        sendOne: async () => ({
          status: 'manual_share_required',
          errorReason: isSms
            ? 'Normal SMS gateway credentials required for automatic send.'
            : 'WhatsApp Cloud API credentials required for automatic send.',
        }),
      });
    }

    const summary = summarizeCampaignLogs(updatedLogs);
    const updatedCampaign: MessageCampaign = {
      ...campaign,
      ...summary,
      updatedAt: new Date().toISOString(),
    };

    if (sandboxMode) {
      const logMap = new Map(updatedLogs.map((l) => [l.id, l]));
      setData((prev) => ({
        ...prev,
        messageCampaigns: prev.messageCampaigns.map((c) =>
          c.id === campaignId ? updatedCampaign : c
        ),
        messageLogs: prev.messageLogs.map((l) => logMap.get(l.id) || l),
      }));
    } else {
      await updateMessageCampaignAndLogs({
        campaignPatch: { id: campaignId, ...summary },
        logs: updatedLogs,
      });
    }
  }

  async function handleSaveMessageTemplate(
    tpl: Omit<MessageTemplate, 'createdAt' | 'updatedAt'>,
    isExisting: boolean
  ) {
    if (sandboxMode) {
      const nowIso = new Date().toISOString();
      setData((prev) => ({
        ...prev,
        messageTemplates: upsertSandboxArrayItem(
          prev.messageTemplates,
          { ...tpl, createdAt: nowIso, updatedAt: nowIso },
          'id'
        ),
      }));
      return;
    }
    await saveMessageTemplateRecord(
      {
        ...tpl,
        createdBy: profile?.uid || tpl.createdBy,
      },
      isExisting
    );
  }

  async function handleSaveProgressReminder(
    reminder: Omit<ProgressReminder, 'createdAt' | 'updatedAt'>,
    isExisting: boolean
  ) {
    if (sandboxMode) {
      const nowIso = new Date().toISOString();
      setData((prev) => ({
        ...prev,
        progressReminders: upsertSandboxArrayItem(
          prev.progressReminders,
          { ...reminder, createdAt: nowIso, updatedAt: nowIso },
          'id'
        ),
      }));
      return;
    }
    await saveProgressReminderRecord(reminder, isExisting);
    await logAudit({
      action: 'progress_reminder',
      entityType: 'progress_reminder',
      entityId: reminder.id,
      summary: `${isExisting ? 'Updated' : 'Scheduled'} progress reminder "${reminder.title}" for ${reminder.studentName} on ${reminder.reminderDate}`,
    });
  }

  async function handleDeleteProgressReminder(reminderId: string) {
    if (sandboxMode) {
      setData((prev) => ({
        ...prev,
        progressReminders: prev.progressReminders.filter((r) => r.id !== reminderId),
      }));
      return;
    }
    await deleteProgressReminderRecord(reminderId);
    await logAudit({
      action: 'progress_reminder',
      entityType: 'progress_reminder',
      entityId: reminderId,
      summary: `Removed progress reminder ${reminderId}`,
    });
  }

  async function handleCreateHomework(
    input: Omit<HomeworkItem, 'id' | 'createdAt' | 'updatedAt'>
  ) {
    const id = generateSafeId('hw');
    await saveDocSafe('homework', id, { ...input, id } as unknown as Record<string, unknown>, false);
    await logAudit({
      action: 'role_change',
      entityType: 'homework',
      entityId: id,
      summary: `Assigned homework "${input.title}" for ${input.batchName || input.batchId} (due ${input.dueDate})`,
    });
  }

  async function handleDeleteHomework(homeworkId: string) {
    if (sandboxMode) {
      setData((prev) => ({
        ...prev,
        homework: prev.homework.filter((h) => h.id !== homeworkId),
      }));
      return;
    }
    await removeDocument('homework', homeworkId);
    await logAudit({
      action: 'role_change',
      entityType: 'homework',
      entityId: homeworkId,
      summary: `Removed homework assignment ${homeworkId}`,
    });
  }

  async function handleUpsertMessagingConsent(
    consent: Omit<MessagingConsent, 'createdAt' | 'updatedAt'>
  ) {
    const safeId = (consent.id || consent.userId).replace(/[^a-zA-Z0-9_-]/g, '_');
    const cleanConsent: Omit<MessagingConsent, 'createdAt' | 'updatedAt'> = {
      ...consent,
      id: safeId,
    };
    const userExists = data.users.some((u) => u.uid === consent.userId);

    if (sandboxMode) {
      const nowIso = new Date().toISOString();
      setData((prev) => ({
        ...prev,
        messagingConsents: upsertSandboxArrayItem(
          prev.messagingConsents,
          { ...cleanConsent, createdAt: nowIso, updatedAt: nowIso },
          'id'
        ),
        users: prev.users.map((u) =>
          u.uid === consent.userId
            ? {
                ...u,
                whatsappNotifications: consent.whatsappOptIn,
                smsNotifications: consent.smsOptIn,
                notifyOnFees: consent.feeAlerts ?? u.notifyOnFees,
              }
            : u
        ),
      }));
      return;
    }

    await upsertMessagingConsentRecord(cleanConsent);
    if (
      userExists &&
      profile &&
      (profile.role === 'owner' || profile.uid === consent.userId)
    ) {
      await updateUserProfileRecord(consent.userId, {
        whatsappNotifications: consent.whatsappOptIn,
        smsNotifications: consent.smsOptIn,
        ...(consent.feeAlerts !== undefined ? { notifyOnFees: consent.feeAlerts } : {}),
      });
    }
  }

  function handleExportBackup(): string {
    return buildInstituteBackupJson(data);
  }

  async function handleRestoreBackup(
    jsonText: string
  ): Promise<{ restoredCount: number; summary: string }> {
    if (sandboxMode) {
      const parsed = JSON.parse(jsonText) as {
        collections?: Partial<Record<keyof PortalCollectionsState, unknown[]>>;
      };
      if (!parsed || typeof parsed !== 'object' || !parsed.collections) {
        throw new Error('Invalid backup JSON file: missing "collections" object.');
      }
      const cols = parsed.collections;
      let count = 0;
      const mergeById = <T extends { id: string }>(existing: T[], incoming?: unknown[]): T[] => {
        if (!Array.isArray(incoming)) return existing;
        let next = [...existing];
        for (const raw of incoming) {
          if (raw && typeof raw === 'object' && typeof (raw as { id?: unknown }).id === 'string') {
            next = upsertSandboxArrayItem(next, raw as T, 'id');
            count += 1;
          }
        }
        return next;
      };

      setData((prev) => ({
        ...prev,
        batches: mergeById(prev.batches, cols.batches),
        enrollments: mergeById(prev.enrollments, cols.enrollments),
        attendance: mergeById(prev.attendance, cols.attendance),
        teacherAttendance: mergeById(prev.teacherAttendance, cols.teacherAttendance),
        notices: mergeById(prev.notices, cols.notices),
        fees: mergeById(prev.fees, cols.fees),
        materials: mergeById(prev.materials, cols.materials),
        examResults: mergeById(prev.examResults, cols.examResults),
        timetable: mergeById(prev.timetable, cols.timetable),
        onlineClasses: mergeById(prev.onlineClasses, cols.onlineClasses),
        tests: mergeById(prev.tests, cols.tests),
        performanceAssessments: mergeById(prev.performanceAssessments, cols.performanceAssessments),
      }));
      return {
        restoredCount: count,
        summary: `Restored ${count} records into sandbox workspace without losing existing IDs.`,
      };
    }

    const result = await restoreInstituteBackupSnapshot({ jsonText });
    await logAudit({
      action: 'institute_settings',
      entityType: 'backup',
      entityId: data.institute.id,
      summary: `Executed institute backup restore (${result.restoredCount} records verified/restored)`,
    });
    return result;
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-[#0B2545] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <BrandLogo size="xl" className="mx-auto shadow-sm" />
          <p className="font-display text-2xl font-extrabold text-[#0B2545]">Aditya Coaching Classes</p>
          <p className="text-xs sm:text-sm font-medium text-[#EA580C] italic">{BRAND_SLOGAN}</p>
          <p className="text-xs text-[#64748B]">Loading your workspace...</p>
        </div>
      </div>
    );
  }

  if ((!firebaseUser && !sandboxMode) || !profile) {
    return (
      <AuthGateScreen
        onPasswordSignIn={handlePasswordSignIn}
        onCompleteStudentOtpSetup={handleCompleteStudentOtpSetup}
        onForgotPassword={handleForgotPassword}
        onGoogleSignIn={handleGoogleSignIn}
        onEnterClientDemo={enterClientPreview}
        initialIdentifier={savedIdentifier}
        initialRememberMe={rememberMeRef.current}
        signingIn={signingIn}
        errorMessage={authError}
        inviteToken={inviteToken}
        inviteResolving={inviteResolving}
        inviteState={inviteState}
      />
    );
  }

  // When Owner switches portals, inspect the chosen test/real account for that role
  const roleCandidates =
    profile.role === 'owner' && activePortal !== 'owner'
      ? data.users.filter((u) => u.role === activePortal)
      : [];

  const previewTeacherProfile: UserProfile =
    profile.role === 'owner' && activePortal === 'teacher'
      ? roleCandidates.find((u) => u.uid === previewUserIds.teacher) || roleCandidates[0] || profile
      : profile;
  const previewStudentProfile: UserProfile =
    profile.role === 'owner' && activePortal === 'student'
      ? roleCandidates.find((u) => u.uid === previewUserIds.student) || roleCandidates[0] || profile
      : profile;
  const previewParentProfile: UserProfile =
    profile.role === 'owner' && activePortal === 'parent'
      ? roleCandidates.find((u) => u.uid === previewUserIds.parent) || roleCandidates[0] || profile
      : profile;

  const activePortalUser =
    activePortal === 'teacher'
      ? previewTeacherProfile
      : activePortal === 'student'
        ? previewStudentProfile
        : activePortal === 'parent'
          ? previewParentProfile
          : profile;

  const unreadCount = data.notifications.filter(
    (n) => !(n.readBy || []).includes(activePortalUser.uid)
  ).length;

  const accountSwitcher =
    profile.role === 'owner' && activePortal !== 'owner' && roleCandidates.length > 0 ? (
      <select
        aria-label={`Inspect ${activePortal} account`}
        value={activePortalUser.uid}
        onChange={(e) =>
          setPreviewUserIds((prev) => ({ ...prev, [activePortal]: e.target.value }))
        }
        className="min-h-[34px] input-field px-2.5 text-xs font-semibold bg-white text-[#0F172A]"
      >
        {roleCandidates.map((u) => (
          <option key={u.uid} value={u.uid}>
            {u.displayName}
          </option>
        ))}
      </select>
    ) : undefined;

  return (
    <ErrorBoundary>
      <GlobalShell
        institute={data.institute}
        currentUser={profile}
        activePortal={activePortal}
        activeTab={activeTab}
        unreadNotificationsCount={unreadCount}
        sandboxMode={sandboxMode}
        onExitSandbox={sandboxMode ? exitTestSandbox : undefined}
        accountSwitcher={accountSwitcher}
        onSelectPortal={(portal) => navigatePortalTab(portal, 'dashboard')}
        onSelectTab={(tab) => navigatePortalTab(activePortal, tab)}
        onOpenSettingsSection={openGlobalSettings}
        onLogout={handleLogout}
      >
        {syncError && (
          <div className="mb-6 bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-4 py-3 text-sm text-[#DC2626]">
            Connection notice: {syncError}
          </div>
        )}

        {settingsRoute ? (
          <div className="space-y-6">
            <header className="border-b border-[#E2E8F0] pb-4">
              <p className="text-xs uppercase tracking-wider text-[#1D4ED8] font-bold">
                Settings · {data.institute.name}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] mt-1">
                {profile.role === 'owner'
                  ? 'Account, Institute, Backup & Security'
                  : 'Profile & Notification Settings'}
              </h1>
            </header>
            <AccountSettingsPanel
              key={settingsRoute}
              currentUser={profile}
              institute={data.institute}
              initialSection={settingsRoute}
              onUpdateProfile={handleUpdateProfile}
              onUpdateInstitute={handleUpdateInstitute}
              onExportBackup={handleExportBackup}
              onRestoreBackup={handleRestoreBackup}
              onLogout={handleLogout}
            />
          </div>
        ) : (
          <>
            {activePortal === 'owner' && (
              <OwnerPortal
                activeTab={activeTab}
                institute={data.institute}
                currentUser={profile}
                users={data.users}
                invites={data.invites}
                batches={data.batches}
                enrollments={data.enrollments}
                attendance={data.attendance}
                teacherAttendance={data.teacherAttendance}
                notices={data.notices}
                fees={data.fees}
                materials={data.materials}
                homework={data.homework}
                onCreateHomework={handleCreateHomework}
                onDeleteHomework={handleDeleteHomework}
                examResults={data.examResults}
                onlineClasses={data.onlineClasses}
                tests={data.tests}
                testAnswerKeys={data.testAnswerKeys}
                testAttempts={data.testAttempts}
                performanceAssessments={data.performanceAssessments}
                notifications={data.notifications}
                timetable={data.timetable}
                communications={data.communications}
                progressReminders={data.progressReminders}
                auditLogs={data.auditLogs}
                onSaveProgressReminder={handleSaveProgressReminder}
                onDeleteProgressReminder={handleDeleteProgressReminder}
                onNavigateTab={(tab) => navigatePortalTab('owner', tab)}
                onSaveInvite={async (inv: Omit<RoleInvite, 'createdAt' | 'updatedAt'>) => {
                  if (sandboxMode) {
                    const nowIso = new Date().toISOString();
                    setData((prev) => ({
                      ...prev,
                      invites: upsertSandboxArrayItem(prev.invites, { ...inv, createdAt: nowIso }, 'id'),
                    }));
                    return;
                  }
                  await createOrUpdateInvite(inv);
                }}
                onUpdateUser={handleOwnerUpdateUser}
                onCreateBatch={handleCreateBatch}
                onUpdateBatch={handleUpdateBatch}
                onDeleteBatch={handleDeleteBatch}
                onTransferStudentBatch={handleTransferStudentBatch}
                onCreateTimetableSlot={(slot: Omit<TimetableSlot, 'createdAt' | 'updatedAt'>) =>
                  saveDocSafe('timetable', slot.id, slot as unknown as Record<string, unknown>, false)
                }
                onEnrollStudent={handleEnrollStudent}
                onCreateFee={async (fee: Omit<FeeRecord, 'createdAt' | 'updatedAt'>) => {
                  await saveDocSafe('fees', fee.id, fee as unknown as Record<string, unknown>, false);
                  await logAudit({
                    action: 'fee_update',
                    entityType: 'fee',
                    entityId: fee.id,
                    summary: `Created fee invoice "${fee.title}" for ${fee.studentName || fee.studentId} (INR ${fee.amount})`,
                    newValue: `status=${fee.status}, gross=${fee.amount}, discount=${fee.discountAmount || 0}`,
                  });
                }}
                onUpdateFee={async (fee, patch) => {
                  const nextFee = { ...fee, ...patch };
                  await saveDocSafe(
                    'fees',
                    fee.id,
                    nextFee as unknown as Record<string, unknown>,
                    true
                  );
                  const beforeNorm = normalizeFeeRecord(fee);
                  const afterNorm = normalizeFeeRecord(nextFee);
                  await logAudit({
                    action: 'fee_update',
                    entityType: 'fee',
                    entityId: fee.id,
                    summary: `Recorded payment for ${fee.studentName || fee.studentId} (${fee.studentCode || fee.studentId})${afterNorm.fee.receiptNo ? ` · Receipt ${afterNorm.fee.receiptNo}` : ''}`,
                    previousValue: `status=${beforeNorm.status}, paid=${beforeNorm.paidAmount}, balance=${beforeNorm.remainingBalance}`,
                    newValue: `status=${afterNorm.status}, paid=${afterNorm.paidAmount}, balance=${afterNorm.remainingBalance}`,
                  });
                }}
                onMarkAttendanceBulk={handleMarkAttendanceBulk}
                onMarkTeacherAttendance={handleMarkTeacherAttendance}
                onCreateOnlineClass={(cls: Omit<OnlineClass, 'createdAt' | 'updatedAt'>) =>
                  saveDocSafe('onlineClasses', cls.id, cls as unknown as Record<string, unknown>, false)
                }
                onUpdateClassStatus={(cls, status) =>
                  saveDocSafe(
                    'onlineClasses',
                    cls.id,
                    { ...cls, status } as unknown as Record<string, unknown>,
                    true
                  )
                }
                onCreateTest={(tst: Omit<ExamTest, 'createdAt' | 'updatedAt'>) =>
                  saveDocSafe('tests', tst.id, tst as unknown as Record<string, unknown>, false)
                }
                onEvaluateAttempt={handleEvaluateAttempt}
                onSaveExamResult={handleSaveExamResult}
                onSaveAssessment={(ass: Omit<PerformanceAssessment, 'createdAt' | 'updatedAt'>) =>
                  saveDocSafe(
                    'performanceAssessments',
                    ass.id,
                    ass as unknown as Record<string, unknown>,
                    false
                  )
                }
                onBroadcastNotice={handleBroadcastNotice}
                onUpdateProfile={handleUpdateProfile}
                onUpdateInstitute={handleUpdateInstitute}
                onExportBackup={handleExportBackup}
                onRestoreBackup={handleRestoreBackup}
                onLogout={handleLogout}
                onProvisionTestAccounts={handleProvisionTestAccounts}
                onProvisionThirtyTestStudents={handleProvisionThirtyTestStudents}
                onCreateStudentAdmission={handleCreateStudentAdmission}
                onCreateTeacherAccount={handleCreateTeacherAccount}
                onCreateParentAccount={handleCreateParentAccount}
                onUpdateParentChildren={handleUpdateParentChildren}
                onIssueRoleInvitation={handleIssueRoleInvitation}
                onMarkInvitationSent={handleMarkInvitationSent}
                onRevokeRoleInvitation={handleRevokeRoleInvitation}
                onManageRoleAccount={handleManageRoleAccount}
                onResetStudentAccount={handleResetStudentAccount}
                pendingStudentOtps={pendingStudentOtps}
                invitationStatuses={invitationStatuses}
                onRefreshPendingOtps={handleRefreshPendingStudentOtps}
                onSendOwnerDirectMessage={handleSendOwnerDirectMessage}
                onLogIndividualWhatsApp={handleLogIndividualWhatsApp}
                onSwitchToAccountPortal={switchToAccountPortal}
                messageTemplates={data.messageTemplates}
                messagingConsents={data.messagingConsents}
                messageCampaigns={data.messageCampaigns}
                messageLogs={data.messageLogs}
                providerStatus={providerStatus}
                onDispatchCustomCampaign={handleDispatchCustomCampaign}
                onRetryCampaign={handleRetryCampaign}
                onSaveMessageTemplate={handleSaveMessageTemplate}
                onUpsertMessagingConsent={handleUpsertMessagingConsent}
              />
            )}

            {activePortal === 'teacher' && (
              <TeacherPortal
                activeTab={activeTab}
                institute={data.institute}
                currentUser={previewTeacherProfile}
                users={data.users}
                invites={data.invites}
                batches={data.batches}
                enrollments={data.enrollments}
                attendance={data.attendance}
                teacherAttendance={data.teacherAttendance}
                materials={data.materials}
                homework={data.homework}
                onCreateHomework={handleCreateHomework}
                onDeleteHomework={handleDeleteHomework}
                timetable={data.timetable}
                onlineClasses={data.onlineClasses}
                tests={data.tests}
                testAnswerKeys={data.testAnswerKeys}
                testAttempts={data.testAttempts}
                examResults={data.examResults}
                performanceAssessments={data.performanceAssessments}
                fees={data.fees}
                notices={data.notices}
                communications={data.communications}
                notifications={data.notifications}
                progressReminders={data.progressReminders}
                auditLogs={data.auditLogs}
                messageTemplates={data.messageTemplates}
                messagingConsents={data.messagingConsents}
                messageCampaigns={data.messageCampaigns}
                messageLogs={data.messageLogs}
                providerStatus={providerStatus}
                invitationStatuses={invitationStatuses}
                onNavigateTab={(tab) => navigatePortalTab('teacher', tab)}
                onSaveProgressReminder={handleSaveProgressReminder}
                onDeleteProgressReminder={handleDeleteProgressReminder}
                onCreateStudentAdmission={handleCreateStudentAdmission}
                onCreateParentAccount={handleCreateParentAccount}
                onUpdateParentChildren={handleUpdateParentChildren}
                onIssueRoleInvitation={handleIssueRoleInvitation}
                onMarkInvitationSent={handleMarkInvitationSent}
                onDispatchCustomCampaign={handleDispatchCustomCampaign}
                onRetryCampaign={handleRetryCampaign}
                onSaveMessageTemplate={handleSaveMessageTemplate}
                onUpsertMessagingConsent={handleUpsertMessagingConsent}
                onMarkAttendanceBulk={handleMarkAttendanceBulk}
                onMarkTeacherAttendance={handleMarkTeacherAttendance}
                onLogIndividualWhatsApp={handleLogIndividualWhatsApp}
                onSaveAssessment={(ass) =>
                  saveDocSafe(
                    'performanceAssessments',
                    ass.id,
                    ass as unknown as Record<string, unknown>,
                    false
                  )
                }
                onCreateOnlineClass={(cls: Omit<OnlineClass, 'createdAt' | 'updatedAt'>) =>
                  saveDocSafe(
                    'onlineClasses',
                    cls.id,
                    cls as unknown as Record<string, unknown>,
                    false
                  )
                }
                onUpdateClassStatus={(cls, status) =>
                  saveDocSafe(
                    'onlineClasses',
                    cls.id,
                    { ...cls, status } as unknown as Record<string, unknown>,
                    true
                  )
                }
                onCreateMaterial={(mat: Omit<StudyMaterial, 'createdAt' | 'updatedAt'>) =>
                  saveDocSafe('materials', mat.id, mat as unknown as Record<string, unknown>, false)
                }
                onCreateTimetableSlot={(slot: Omit<TimetableSlot, 'createdAt' | 'updatedAt'>) =>
                  saveDocSafe('timetable', slot.id, slot as unknown as Record<string, unknown>, false)
                }
                onCreateTest={(tst) =>
                  saveDocSafe('tests', tst.id, tst as unknown as Record<string, unknown>, false)
                }
                onEvaluateAttempt={handleEvaluateAttempt}
                onSaveExamResult={handleSaveExamResult}
                onCreateFee={async (fee: Omit<FeeRecord, 'createdAt' | 'updatedAt'>) => {
                  await saveDocSafe('fees', fee.id, fee as unknown as Record<string, unknown>, false);
                  await logAudit({
                    action: 'fee_update',
                    entityType: 'fee',
                    entityId: fee.id,
                    summary: `Created fee invoice "${fee.title}" for ${fee.studentName || fee.studentId} (INR ${fee.amount})`,
                    newValue: `status=${fee.status}, gross=${fee.amount}, discount=${fee.discountAmount || 0}`,
                  });
                }}
                onUpdateFee={async (fee, patch) => {
                  const nextFee = { ...fee, ...patch };
                  await saveDocSafe(
                    'fees',
                    fee.id,
                    nextFee as unknown as Record<string, unknown>,
                    true
                  );
                  const beforeNorm = normalizeFeeRecord(fee);
                  const afterNorm = normalizeFeeRecord(nextFee);
                  await logAudit({
                    action: 'fee_update',
                    entityType: 'fee',
                    entityId: fee.id,
                    summary: `Recorded payment for ${fee.studentName || fee.studentId} (${fee.studentCode || fee.studentId})${afterNorm.fee.receiptNo ? ` · Receipt ${afterNorm.fee.receiptNo}` : ''}`,
                    previousValue: `status=${beforeNorm.status}, paid=${beforeNorm.paidAmount}, balance=${beforeNorm.remainingBalance}`,
                    newValue: `status=${afterNorm.status}, paid=${afterNorm.paidAmount}, balance=${afterNorm.remainingBalance}`,
                  });
                }}
                onUpdateProfile={handleUpdateProfile}
                onLogout={handleLogout}
              />
            )}

            {activePortal === 'student' && (
              <StudentPortal
                activeTab={activeTab}
                institute={data.institute}
                currentUser={previewStudentProfile}
                batches={data.batches}
                enrollments={data.enrollments}
                records={data.attendance}
                notices={data.notices}
                fees={data.fees}
                materials={data.materials}
                homework={data.homework}
                exams={data.examResults}
                timetable={data.timetable}
                onlineClasses={data.onlineClasses}
                tests={data.tests}
                publishedReviews={data.testAnswerKeys.filter((k) => k.published)}
                testAttempts={data.testAttempts}
                performanceAssessments={data.performanceAssessments}
                notifications={data.notifications}
                communications={data.communications}
                messageLogs={data.messageLogs}
                messagingConsents={data.messagingConsents}
                onNavigateTab={(tab) => navigatePortalTab('student', tab)}
                onSaveAttemptDraft={handleSaveAttemptDraft}
                onSubmitAttempt={handleSubmitAttempt}
                onUpdateProfile={handleUpdateProfile}
                onUpsertConsent={handleUpsertMessagingConsent}
                onLogout={handleLogout}
              />
            )}

            {activePortal === 'parent' && (
              <ParentPortal
                activeTab={activeTab}
                institute={data.institute}
                currentUser={previewParentProfile}
                users={data.users}
                batches={data.batches}
                enrollments={data.enrollments}
                attendance={data.attendance}
                notices={data.notices}
                fees={data.fees}
                materials={data.materials}
                homework={data.homework}
                examResults={data.examResults}
                tests={data.tests}
                testAttempts={data.testAttempts}
                onlineClasses={data.onlineClasses}
                performanceAssessments={data.performanceAssessments}
                notifications={data.notifications}
                communications={data.communications}
                messageLogs={data.messageLogs}
                messagingConsents={data.messagingConsents}
                onNavigateTab={(tab) => navigatePortalTab('parent', tab)}
                onLogIndividualWhatsApp={handleLogIndividualWhatsApp}
                onUpdateProfile={handleUpdateProfile}
                onUpsertConsent={handleUpsertMessagingConsent}
                onLogout={handleLogout}
              />
            )}
          </>
        )}
      </GlobalShell>
    </ErrorBoundary>
  );
}

export default App;
