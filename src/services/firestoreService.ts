import {
  collection,
  doc,
  documentId,
  deleteDoc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Query,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AppNotification,
  AttendanceRecord,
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
  TestAnswerKey,
  TestAttempt,
  TimetableSlot,
  UserGender,
  UserProfile,
  UserRole,
} from '../types/meridian';
import { resolveDefaultAvatarType } from '../utils/avatars';

import {
  buildParentInternalEmail,
  buildStudentInternalEmail,
  buildTeacherInternalEmail,
  findDuplicateMemberConflict,
  generateNextAdmissionId,
  generateNextParentId,
  generateNextTeacherId,
  normalizeIndianPhone,
  parseAdmissionSequence,
  parseParentSequence,
  parseTeacherSequence,
} from '../utils/admissionId';
import { sanitizeCommunicationDoc } from '../utils/communicationPayload';
import {
  FEE_ALLOWED_KEYS,
  INSTITUTE_ALLOWED_KEYS,
  USER_ALLOWED_KEYS,
  hasLegacyKeysOutsideAllowlist,
  needsUserSchemaRepair,
  pickAllowedKeys,
  sanitizeCollectionWritePayload,
  sanitizeFeeDocPayload,
  sanitizeUserDocPayload,
  sanitizeUserPatch,
  stripUndefined,
} from '../utils/firestoreSanitizers';
import { lookupRoleAccountByIdentifier } from './studentAuthApi';

export const DEFAULT_INSTITUTE_ID = 'aditya_coaching';
export const BOOTSTRAP_OWNER_EMAIL = 'ak7378364461@gmail.com';
export const BOOTSTRAP_OWNER_EMAILS = [
  'ak7378364461@gmail.com',
  '2018adityakamble@gmail.com',
];
export const OWNER_MOBILE_NUMBER = '7840949945';

export function isBootstrapOwnerEmail(email?: string | null): boolean {
  if (!email) return false;
  return BOOTSTRAP_OWNER_EMAILS.includes(email.trim().toLowerCase());
}

export function isOwnerPhoneNumber(phone?: string | null): boolean {
  if (!phone) return false;
  return normalizeIndianPhone(phone) === OWNER_MOBILE_NUMBER;
}

export function emailToInviteId(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function normalizeUserRole(rawRole: unknown, isBootstrapOwner: boolean): UserRole {
  if (isBootstrapOwner) return 'owner';
  if (typeof rawRole === 'string') {
    const lower = rawRole.trim().toLowerCase();
    if (lower === 'owner' || lower === 'admin' || lower === 'director' || lower === 'superadmin') {
      return 'owner';
    }
    if (lower === 'teacher' || lower === 'faculty' || lower === 'instructor') {
      return 'teacher';
    }
    if (lower === 'parent' || lower === 'guardian') {
      return 'parent';
    }
    if (lower === 'student' || lower === 'scholar') {
      return 'student';
    }
  }
  return 'student';
}

function normalizeTimestampValue(val: unknown): string | undefined {
  if (!val) return undefined;
  if (typeof val === 'string') return val;
  if (
    typeof val === 'object' &&
    val !== null &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return undefined;
}

function normalizeDoc<T>(raw: Record<string, unknown>, id: string): T {
  const result: Record<string, unknown> = { ...raw, id: (raw.id as string) || id };
  if ('createdAt' in raw) {
    result.createdAt = normalizeTimestampValue(raw.createdAt) || new Date().toISOString();
  }
  if ('updatedAt' in raw) {
    result.updatedAt = normalizeTimestampValue(raw.updatedAt);
  }
  return result as T;
}

function normalizeUserDoc(raw: Record<string, unknown>, uid: string, isBootstrapOwner = false): UserProfile {
  const normalized = normalizeDoc<Record<string, unknown>>(raw, uid);
  const role = normalizeUserRole(normalized.role, isBootstrapOwner);
  return {
    ...(normalized as unknown as UserProfile),
    uid: (typeof normalized.uid === 'string' && normalized.uid) || uid,
    email: typeof normalized.email === 'string' ? normalized.email : '',
    displayName:
      (typeof normalized.displayName === 'string' && normalized.displayName) ||
      (typeof normalized.name === 'string' && normalized.name) ||
      'Member',
    phone: typeof normalized.phone === 'string' ? normalized.phone : '',
    role,
    notifyOnAbsence:
      typeof normalized.notifyOnAbsence === 'boolean' ? normalized.notifyOnAbsence : true,
    notifyOnNotices:
      typeof normalized.notifyOnNotices === 'boolean' ? normalized.notifyOnNotices : true,
    notifyOnFees:
      typeof normalized.notifyOnFees === 'boolean' ? normalized.notifyOnFees : true,
    whatsappNotifications:
      typeof normalized.whatsappNotifications === 'boolean'
        ? normalized.whatsappNotifications
        : true,
    smsNotifications:
      typeof normalized.smsNotifications === 'boolean'
        ? normalized.smsNotifications
        : true,
    twoFactorEnabled:
      typeof normalized.twoFactorEnabled === 'boolean' ? normalized.twoFactorEnabled : false,
  };
}

export const DEFAULT_INSTITUTE: Institute = {
  id: DEFAULT_INSTITUTE_ID,
  name: 'Aditya Coaching Classes',
  tagline: 'Empowering Education, Simplifying Tomorrow.',
  address: 'Main Academic Campus',
  phone: '',
  email: BOOTSTRAP_OWNER_EMAIL,
  website: '',
  currencyCode: 'INR',
  academicYear: '2026-2027',
  ownerEmail: BOOTSTRAP_OWNER_EMAIL,
  whatsappEnabled: true,
  whatsappTemplatePrefix: 'Aditya Coaching Classes',
  autoAbsenceAlert: true,
  autoFeeReminder: true,
  twoFactorRequired: false,
  sessionTimeoutMinutes: 60,
};

function hasMissingOrLegacyUserFields(raw: Record<string, unknown>, isBootstrapOwner: boolean): boolean {
  const requiredKeys = ['uid', 'email', 'displayName', 'phone', 'role', 'notifyOnAbsence', 'notifyOnNotices'];
  for (const key of requiredKeys) {
    if (!(key in raw)) return true;
  }
  if (isBootstrapOwner && raw.role !== 'owner') return true;
  for (const key of Object.keys(raw)) {
    if (key !== 'createdAt' && key !== 'updatedAt' && !USER_ALLOWED_KEYS.has(key)) {
      return true;
    }
  }
  return false;
}

export async function ensureUserAndInstitute(
  authUser: User,
  options?: {
    verifiedActivation?: boolean;
    expectedRole?: UserRole | 'auto';
  }
): Promise<{
  profile: UserProfile;
  institute: Institute;
}> {
  const userPath = `users/${authUser.uid}`;
  const email = (authUser.email || '').trim();
  const isBootstrapOwner =
    isBootstrapOwnerEmail(email) && Boolean(authUser.emailVerified);
  const expectedRole = options?.expectedRole || 'auto';
  const verifiedActivation = Boolean(options?.verifiedActivation);

  if (expectedRole === 'teacher' && isBootstrapOwner) {
    throw new Error(
      'Owner credentials cannot be used to access the Teacher Portal. Please select the Owner tab.'
    );
  }

  let profile: UserProfile | null = null;
  let existingRawUser: Record<string, unknown> | null = null;

  try {
    const snap = await getDoc(doc(db, 'users', authUser.uid));
    if (snap.exists()) {
      existingRawUser = snap.data() as Record<string, unknown>;
      profile = normalizeUserDoc(existingRawUser, authUser.uid, isBootstrapOwner);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!profile) {
    let invite: RoleInvite | null = null;
    if (email) {
      const invId = emailToInviteId(email);
      try {
        const invSnap = await getDoc(doc(db, 'invites', invId));
        if (invSnap.exists()) {
          invite = normalizeDoc<RoleInvite>(invSnap.data() as Record<string, unknown>, invId);
        }
      } catch {
        // No invite exists or unreadable
      }
    }

    // Reject unregistered or non-teacher Gmail on Teacher tab without creating a stray student doc
    if (expectedRole === 'teacher' && (!invite || invite.role !== 'teacher')) {
      throw new Error(
        'This Gmail is not registered as a Teacher account by the Owner. Please contact Aditya Coaching Classes or choose the matching portal tab.'
      );
    }

    const assignedRole: UserRole = isBootstrapOwner ? 'owner' : invite?.role || 'student';

    let teacherBackendActivated = false;
    if (assignedRole === 'teacher' && !isBootstrapOwner) {
      if (invite?.invitationStatus === 'revoked') {
        throw new Error(
          'This teacher invitation has been revoked by the Owner. Please contact Aditya Coaching Classes.'
        );
      }

      const inviteAlreadyActivated =
        invite?.invitationStatus === 'activated' || invite?.claimed === true;

      if (!verifiedActivation && !inviteAlreadyActivated && email) {
        try {
          const backendLookup = await lookupRoleAccountByIdentifier(email, {
            expectedRole: 'teacher',
          });
          if (backendLookup) {
            if (backendLookup.error && !backendLookup.found) {
              throw new Error(backendLookup.error);
            }
            if (backendLookup.error && backendLookup.found) {
              throw new Error(backendLookup.error);
            }
            if (backendLookup.otpVerified && backendLookup.passwordSet) {
              teacherBackendActivated = true;
            }
          }
        } catch (err) {
          if (err instanceof Error && err.message && !err.message.toLowerCase().includes('fetch')) {
            throw err;
          }
        }
      }

      if (!verifiedActivation && !inviteAlreadyActivated && !teacherBackendActivated) {
        throw new Error(
          'Your teacher account is pending verification. Complete First-Time Teacher Activation using the OTP sent to your registered mobile before signing in with Google.'
        );
      }
    }

    const inviteAdmissionId = invite?.admissionId || invite?.rollNumber;
    const inviteMemberCode =
      invite?.memberCode || (assignedRole === 'student' ? inviteAdmissionId : undefined);
    const inviteSeq =
      invite?.memberSeq ??
      (inviteMemberCode
        ? parseAdmissionSequence(inviteMemberCode) ??
          parseTeacherSequence(inviteMemberCode) ??
          parseParentSequence(inviteMemberCode)
        : null);
    const isClaimedActivationInvite =
      (assignedRole === 'student' || assignedRole === 'teacher' || assignedRole === 'parent') &&
      Boolean(invite?.preCreatedUserId || inviteMemberCode) &&
      (assignedRole !== 'teacher' ||
        verifiedActivation ||
        invite?.invitationStatus === 'activated' ||
        invite?.claimed === true ||
        teacherBackendActivated);
    const nowIso = new Date().toISOString();

    const newProfile: UserProfile = {
      uid: authUser.uid,
      email,
      displayName: invite?.displayName || authUser.displayName || email.split('@')[0] || 'Member',
      phone: invite?.phone || '',
      role: assignedRole,
      instituteId: invite?.instituteId || DEFAULT_INSTITUTE_ID,
      status: 'active',
      linkedStudentIds: invite?.linkedStudentIds,
      assignedBatchIds: assignedRole === 'teacher' ? invite?.batchIds : undefined,
      enrolledBatchIds:
        assignedRole === 'student' || assignedRole === 'parent' ? invite?.batchIds : undefined,
      subjects: invite?.subjects,
      rollNumber: invite?.rollNumber || inviteAdmissionId,
      admissionId: inviteAdmissionId,
      ...(inviteSeq !== null && assignedRole === 'student' ? { admissionSeq: inviteSeq } : {}),
      ...(inviteMemberCode ? { memberCode: inviteMemberCode } : {}),
      ...(inviteSeq !== null ? { memberSeq: inviteSeq } : {}),
      course: invite?.course,
      ...(invite?.preCreatedUserId ? { linkedProfileUid: invite.preCreatedUserId } : {}),
      ...(isClaimedActivationInvite
        ? {
            otpVerified: true,
            passwordSet: true,
            accountActivated: true,
            invitationStatus: 'activated' as const,
            activatedAt: nowIso,
          }
        : {}),
      notifyOnAbsence: true,
      notifyOnNotices: true,
      notifyOnFees: true,
      whatsappNotifications: true,
      smsNotifications: true,
      twoFactorEnabled: false,
      isTestAccount: invite?.isTestAccount,
      testLabel: invite?.testLabel,
    };

    try {
      await setDoc(doc(db, 'users', authUser.uid), {
        ...pickAllowedKeys(newProfile as unknown as Record<string, unknown>, USER_ALLOWED_KEYS),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      profile = { ...newProfile, createdAt: nowIso };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }

    if (invite && (!invite.claimed || invite.claimedUid !== authUser.uid)) {
      try {
        await updateDoc(doc(db, 'invites', invite.id), {
          claimed: true,
          claimedUid: authUser.uid,
          invitationStatus: 'activated',
          activatedAt: nowIso,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking invite claim update
      }
    }
  } else if (existingRawUser && isBootstrapOwner && hasMissingOrLegacyUserFields(existingRawUser, true)) {
    // Safely normalize bootstrapped owner's existing profile while preserving existing data
    try {
      const cleanOwnerDoc = pickAllowedKeys(
        {
          ...profile,
          uid: authUser.uid,
          email: profile.email || email,
          role: 'owner',
          instituteId: profile.instituteId || DEFAULT_INSTITUTE_ID,
        } as unknown as Record<string, unknown>,
        USER_ALLOWED_KEYS
      );
      await setDoc(doc(db, 'users', authUser.uid), {
        ...cleanOwnerDoc,
        ...(existingRawUser.createdAt !== undefined ? { createdAt: existingRawUser.createdAt } : {}),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Owner rules still grant access via email_verified + token.email
    }
  }

  // Sync teacher assignedBatchIds / student-parent enrolledBatchIds from Firestore truth
  if (profile.role === 'teacher') {
    try {
      const teacherIds = Array.from(
        new Set([authUser.uid, profile.linkedProfileUid].filter(Boolean) as string[])
      ).slice(0, 10);
      const batchSnap = await getDocs(
        query(collection(db, 'batches'), where('teacherId', 'in', teacherIds), limit(50))
      );
      const ownedIds = batchSnap.docs.map((d) => d.id);
      const currentIds = new Set(profile.assignedBatchIds || []);
      for (const bId of ownedIds) {
        if (!currentIds.has(bId)) {
          currentIds.add(bId);
          const nextIds = Array.from(currentIds).slice(0, 50);
          await updateDoc(doc(db, 'users', authUser.uid), {
            assignedBatchIds: nextIds,
            lastSyncedBatchId: bId,
            updatedAt: serverTimestamp(),
          });
          profile = { ...profile, assignedBatchIds: nextIds };
        }
      }
    } catch {
      // Non-blocking sync
    }
  } else if (profile.role === 'student') {
    try {
      const studentIds = Array.from(
        new Set([authUser.uid, profile.linkedProfileUid].filter(Boolean) as string[])
      ).slice(0, 10);
      const enrSnap = await getDocs(
        query(collection(db, 'enrollments'), where('studentId', 'in', studentIds), limit(50))
      );
      const currentIds = new Set(profile.enrolledBatchIds || []);
      for (const d of enrSnap.docs) {
        const enr = d.data() as Record<string, unknown>;
        const bId = typeof enr.batchId === 'string' ? enr.batchId : '';
        if (bId && enr.status !== 'inactive' && !currentIds.has(bId)) {
          currentIds.add(bId);
          const nextIds = Array.from(currentIds).slice(0, 50);
          await updateDoc(doc(db, 'users', authUser.uid), {
            enrolledBatchIds: nextIds,
            lastSyncedEnrollmentId: d.id,
            updatedAt: serverTimestamp(),
          });
          profile = { ...profile, enrolledBatchIds: nextIds };
        }
      }
    } catch {
      // Non-blocking sync
    }
  } else if (profile.role === 'parent' && (profile.linkedStudentIds || []).length > 0) {
    try {
      const linked = (profile.linkedStudentIds || []).slice(0, 10);
      const enrSnap = await getDocs(
        query(collection(db, 'enrollments'), where('studentId', 'in', linked), limit(50))
      );
      const currentIds = new Set(profile.enrolledBatchIds || []);
      for (const d of enrSnap.docs) {
        const enr = d.data() as Record<string, unknown>;
        const bId = typeof enr.batchId === 'string' ? enr.batchId : '';
        if (bId && enr.status !== 'inactive' && !currentIds.has(bId)) {
          currentIds.add(bId);
          const nextIds = Array.from(currentIds).slice(0, 50);
          await updateDoc(doc(db, 'users', authUser.uid), {
            enrolledBatchIds: nextIds,
            lastSyncedEnrollmentId: d.id,
            updatedAt: serverTimestamp(),
          });
          profile = { ...profile, enrolledBatchIds: nextIds };
        }
      }
    } catch {
      // Non-blocking sync
    }
  }

  // Load or bootstrap institute doc (direct get first, then collection query fallback)
  let institute: Institute = { ...DEFAULT_INSTITUTE };
  try {
    const defaultInstSnap = await getDoc(doc(db, 'institutes', DEFAULT_INSTITUTE_ID));
    if (defaultInstSnap.exists()) {
      institute = normalizeDoc<Institute>(
        defaultInstSnap.data() as Record<string, unknown>,
        defaultInstSnap.id
      );
    } else {
      const instSnap = await getDocs(query(collection(db, 'institutes'), limit(1)));
      if (!instSnap.empty) {
        const first = instSnap.docs[0];
        institute = normalizeDoc<Institute>(first.data() as Record<string, unknown>, first.id);
      } else if (profile.role === 'owner' || isBootstrapOwner) {
        const seedInstitute = pickAllowedKeys(
          {
            ...DEFAULT_INSTITUTE,
            ownerId: authUser.uid,
            ownerEmail: email || BOOTSTRAP_OWNER_EMAIL,
          } as unknown as Record<string, unknown>,
          INSTITUTE_ALLOWED_KEYS
        );
        await setDoc(doc(db, 'institutes', DEFAULT_INSTITUTE_ID), {
          ...seedInstitute,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        institute = {
          ...DEFAULT_INSTITUTE,
          ownerId: authUser.uid,
          ownerEmail: email || BOOTSTRAP_OWNER_EMAIL,
        };
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'institutes');
  }

  return { profile, institute };
}

export interface PortalCollectionsState {
  institute: Institute;
  users: UserProfile[];
  invites: RoleInvite[];
  batches: Batch[];
  enrollments: Enrollment[];
  attendance: AttendanceRecord[];
  teacherAttendance: TeacherAttendanceRecord[];
  notices: Notice[];
  fees: FeeRecord[];
  materials: StudyMaterial[];
  homework: HomeworkItem[];
  examResults: ExamResult[];
  timetable: TimetableSlot[];
  onlineClasses: OnlineClass[];
  tests: ExamTest[];
  testAnswerKeys: TestAnswerKey[];
  testAttempts: TestAttempt[];
  performanceAssessments: PerformanceAssessment[];
  progressReminders: ProgressReminder[];
  notifications: AppNotification[];
  communications: CommunicationMessage[];
  auditLogs: AuditLog[];
  messageTemplates: MessageTemplate[];
  messagingConsents: MessagingConsent[];
  messageCampaigns: MessageCampaign[];
  messageLogs: MessageLogEntry[];
}

export function subscribePortalCollections(params: {
  profile: UserProfile;
  instituteId: string;
  onUpdate: (patch: Partial<PortalCollectionsState>) => void;
  onProfileChange?: (updatedProfile: UserProfile) => void;
  onError: (err: Error) => void;
}): () => void {
  const { profile, instituteId, onUpdate, onProfileChange, onError } = params;
  const unsubs: Unsubscribe[] = [];
  const role = profile.role;
  const linkedStudents = (profile.linkedStudentIds || []).slice(0, 10);
  const assignedBatchIds = (profile.assignedBatchIds || []).slice(0, 30);
  const enrolledBatchIds = (profile.enrolledBatchIds || []).slice(0, 30);

  if (onProfileChange) {
    unsubs.push(
      onSnapshot(
        doc(db, 'users', profile.uid),
        (snap) => {
          if (snap.exists()) {
            onProfileChange(normalizeUserDoc(snap.data() as Record<string, unknown>, snap.id));
          }
        },
        () => {
          // Non-fatal: main collection listeners handle permission/sync errors
        }
      )
    );
  }

  const normalizeSnapshotDocs = <T extends object>(
    docs: Array<{ id: string; data: () => Record<string, unknown> }>,
    idField: 'id' | 'uid' = 'id'
  ): T[] => {
    return docs.map((d) => {
      const rawData = d.data();
      if (idField === 'uid') {
        return normalizeUserDoc(rawData, d.id) as unknown as T;
      }
      return normalizeDoc<T>(rawData, d.id);
    });
  };

  const listen = <T extends object>(
    path: string,
    q: Query,
    key: keyof PortalCollectionsState,
    idField: 'id' | 'uid' = 'id'
  ) => {
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = normalizeSnapshotDocs<T>(
          snap.docs as unknown as Array<{ id: string; data: () => Record<string, unknown> }>,
          idField
        );
        onUpdate({ [key]: items } as Partial<PortalCollectionsState>);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, path);
        } catch (wrapped) {
          onError(wrapped as Error);
        }
      }
    );
    unsubs.push(unsub);
  };

  const listenMerged = <T extends { id?: string; uid?: string }>(
    path: string,
    queries: Query[],
    key: keyof PortalCollectionsState,
    idField: 'id' | 'uid' = 'id'
  ) => {
    if (queries.length === 0) {
      onUpdate({ [key]: [] } as Partial<PortalCollectionsState>);
      return;
    }
    if (queries.length === 1) {
      listen<T>(path, queries[0], key, idField);
      return;
    }

    const bucketMap = new Map<number, T[]>();
    const emitMerged = () => {
      const seen = new Map<string, T>();
      for (const items of bucketMap.values()) {
        for (const item of items) {
          const itemKey = String((idField === 'uid' ? item.uid : item.id) || '');
          if (itemKey) seen.set(itemKey, item);
        }
      }
      onUpdate({ [key]: Array.from(seen.values()) } as Partial<PortalCollectionsState>);
    };

    queries.forEach((q, idx) => {
      const unsub = onSnapshot(
        q,
        (snap) => {
          bucketMap.set(
            idx,
            normalizeSnapshotDocs<T>(
              snap.docs as unknown as Array<{ id: string; data: () => Record<string, unknown> }>,
              idField
            )
          );
          emitMerged();
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, path);
          } catch (wrapped) {
            onError(wrapped as Error);
          }
        }
      );
      unsubs.push(unsub);
    });
  };

  const listenDocsByIds = <T extends object>(
    collectionName: string,
    docIds: string[],
    key: keyof PortalCollectionsState,
    idField: 'id' | 'uid' = 'id'
  ) => {
    const cleanIds = Array.from(new Set(docIds.filter(Boolean))).slice(0, 15);
    if (cleanIds.length === 0) {
      onUpdate({ [key]: [] } as Partial<PortalCollectionsState>);
      return;
    }
    const itemMap = new Map<string, T>();
    const emit = () => {
      onUpdate({ [key]: Array.from(itemMap.values()) } as Partial<PortalCollectionsState>);
    };
    for (const id of cleanIds) {
      const unsub = onSnapshot(
        doc(db, collectionName, id),
        (snap) => {
          if (snap.exists()) {
            const raw = snap.data() as Record<string, unknown>;
            const parsed =
              idField === 'uid'
                ? (normalizeUserDoc(raw, snap.id) as unknown as T)
                : normalizeDoc<T>(raw, snap.id);
            itemMap.set(id, parsed);
          } else {
            itemMap.delete(id);
          }
          emit();
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.GET, `${collectionName}/${id}`);
          } catch (wrapped) {
            onError(wrapped as Error);
          }
        }
      );
      unsubs.push(unsub);
    }
  };

  const listenByBatchIds = <T extends { id?: string }>(
    collectionName: string,
    batchIds: string[],
    key: keyof PortalCollectionsState,
    lim = 200
  ) => {
    const cleanIds = Array.from(new Set(batchIds.filter(Boolean)));
    if (cleanIds.length === 0) {
      onUpdate({ [key]: [] } as Partial<PortalCollectionsState>);
      return;
    }
    const chunks: Query[] = [];
    for (let i = 0; i < cleanIds.length; i += 10) {
      chunks.push(
        query(
          collection(db, collectionName),
          where('batchId', 'in', cleanIds.slice(i, i + 10)),
          limit(lim)
        )
      );
    }
    listenMerged<T>(collectionName, chunks, key);
  };

  // Subscribe to the resolved institute document directly via `get`
  unsubs.push(
    onSnapshot(
      doc(db, 'institutes', instituteId || DEFAULT_INSTITUTE_ID),
      (snap) => {
        if (snap.exists()) {
          onUpdate({
            institute: normalizeDoc<Institute>(snap.data() as Record<string, unknown>, snap.id),
          });
        }
      },
      (err) => {
        try {
          handleFirestoreError(
            err,
            OperationType.GET,
            `institutes/${instituteId || DEFAULT_INSTITUTE_ID}`
          );
        } catch (wrapped) {
          onError(wrapped as Error);
        }
      }
    )
  );

  if (role === 'owner') {
    listen<UserProfile>('users', query(collection(db, 'users'), limit(400)), 'users', 'uid');
    listen<RoleInvite>('invites', query(collection(db, 'invites'), limit(200)), 'invites');
    listen<Batch>('batches', query(collection(db, 'batches'), limit(100)), 'batches');
    listen<Enrollment>('enrollments', query(collection(db, 'enrollments'), limit(400)), 'enrollments');
    listen<AttendanceRecord>('attendance', query(collection(db, 'attendance'), limit(400)), 'attendance');
    listen<TeacherAttendanceRecord>('teacherAttendance', query(collection(db, 'teacherAttendance'), limit(200)), 'teacherAttendance');
    listen<Notice>('notices', query(collection(db, 'notices'), limit(100)), 'notices');
    listen<FeeRecord>('fees', query(collection(db, 'fees'), limit(400)), 'fees');
    listen<StudyMaterial>('materials', query(collection(db, 'materials'), limit(150)), 'materials');
    listen<HomeworkItem>('homework', query(collection(db, 'homework'), limit(200)), 'homework');
    listen<ExamResult>('examResults', query(collection(db, 'examResults'), limit(300)), 'examResults');
    listen<TimetableSlot>('timetable', query(collection(db, 'timetable'), limit(150)), 'timetable');
    listen<OnlineClass>('onlineClasses', query(collection(db, 'onlineClasses'), limit(100)), 'onlineClasses');
    listen<ExamTest>('tests', query(collection(db, 'tests'), limit(100)), 'tests');
    listen<TestAnswerKey>('testAnswerKeys', query(collection(db, 'testAnswerKeys'), limit(100)), 'testAnswerKeys');
    listen<TestAttempt>('testAttempts', query(collection(db, 'testAttempts'), limit(300)), 'testAttempts');
    listen<PerformanceAssessment>('performanceAssessments', query(collection(db, 'performanceAssessments'), limit(200)), 'performanceAssessments');
    listen<ProgressReminder>('progressReminders', query(collection(db, 'progressReminders'), limit(200)), 'progressReminders');
    listen<AppNotification>('notifications', query(collection(db, 'notifications'), limit(150)), 'notifications');
    listen<CommunicationMessage>('communications', query(collection(db, 'communications'), limit(200)), 'communications');
    listen<AuditLog>('auditLogs', query(collection(db, 'auditLogs'), limit(150)), 'auditLogs');
    listen<MessageTemplate>('messageTemplates', query(collection(db, 'messageTemplates'), limit(100)), 'messageTemplates');
    listen<MessagingConsent>('messagingConsents', query(collection(db, 'messagingConsents'), limit(350)), 'messagingConsents');
    listen<MessageCampaign>('messageCampaigns', query(collection(db, 'messageCampaigns'), limit(150)), 'messageCampaigns');
    listen<MessageLogEntry>('messageLogs', query(collection(db, 'messageLogs'), limit(400)), 'messageLogs');
  } else if (role === 'teacher') {
    const teacherIds = Array.from(
      new Set([profile.uid, profile.linkedProfileUid].filter(Boolean) as string[])
    ).slice(0, 10);
    listen<Batch>('batches', query(collection(db, 'batches'), where('teacherId', 'in', teacherIds), limit(100)), 'batches');
    listen<TeacherAttendanceRecord>(
      'teacherAttendance',
      query(collection(db, 'teacherAttendance'), where('teacherId', 'in', teacherIds), limit(120)),
      'teacherAttendance'
    );
    listenMerged<UserProfile>(
      'users',
      [
        query(
          collection(db, 'users'),
          where('role', '==', 'student'),
          limit(300)
        ),
        query(
          collection(db, 'users'),
          where('role', '==', 'parent'),
          limit(250)
        ),
      ],
      'users',
      'uid'
    );
    listen<FeeRecord>('fees', query(collection(db, 'fees'), limit(400)), 'fees');
    listen<RoleInvite>(
      'invites',
      query(collection(db, 'invites'), where('role', 'in', ['student', 'parent']), limit(200)),
      'invites'
    );
    listenByBatchIds<Enrollment>('enrollments', assignedBatchIds, 'enrollments', 300);
    listenByBatchIds<AttendanceRecord>('attendance', assignedBatchIds, 'attendance', 400);
    listenByBatchIds<StudyMaterial>('materials', assignedBatchIds, 'materials', 150);
    listenByBatchIds<HomeworkItem>('homework', assignedBatchIds, 'homework', 150);
    listenByBatchIds<TimetableSlot>('timetable', assignedBatchIds, 'timetable', 150);
    listenByBatchIds<OnlineClass>('onlineClasses', assignedBatchIds, 'onlineClasses', 100);
    listenByBatchIds<ExamTest>('tests', assignedBatchIds, 'tests', 100);
    listenByBatchIds<TestAnswerKey>('testAnswerKeys', assignedBatchIds, 'testAnswerKeys', 100);
    listenByBatchIds<TestAttempt>('testAttempts', assignedBatchIds, 'testAttempts', 300);
    listenByBatchIds<ExamResult>('examResults', assignedBatchIds, 'examResults', 300);
    listenByBatchIds<PerformanceAssessment>('performanceAssessments', assignedBatchIds, 'performanceAssessments', 200);
    listen<ProgressReminder>('progressReminders', query(collection(db, 'progressReminders'), limit(150)), 'progressReminders');
    listenMerged<Notice>(
      'notices',
      [
        query(collection(db, 'notices'), where('audience', 'in', ['all', 'teachers']), limit(100)),
        query(collection(db, 'notices'), where('authorId', 'in', teacherIds), limit(50)),
      ],
      'notices'
    );
    listenMerged<AppNotification>(
      'notifications',
      [
        query(collection(db, 'notifications'), where('recipientRole', 'in', ['all', 'teacher']), limit(100)),
        query(collection(db, 'notifications'), where('senderId', '==', profile.uid), limit(100)),
      ],
      'notifications'
    );
    listenMerged<CommunicationMessage>(
      'communications',
      [
        query(collection(db, 'communications'), where('recipientId', '==', profile.uid), limit(100)),
        query(collection(db, 'communications'), where('senderId', '==', profile.uid), limit(100)),
      ],
      'communications'
    );
    listen<AuditLog>(
      'auditLogs',
      query(collection(db, 'auditLogs'), where('actorId', '==', profile.uid), limit(80)),
      'auditLogs'
    );
    listen<MessageTemplate>(
      'messageTemplates',
      query(collection(db, 'messageTemplates'), limit(100)),
      'messageTemplates'
    );
    onUpdate({ messagingConsents: [] });
    listen<MessageCampaign>(
      'messageCampaigns',
      query(collection(db, 'messageCampaigns'), where('createdBy', '==', profile.uid), limit(100)),
      'messageCampaigns'
    );
    listenByBatchIds<MessageLogEntry>('messageLogs', assignedBatchIds, 'messageLogs', 300);
  } else if (role === 'student') {
    const studentIds = Array.from(
      new Set([profile.uid, profile.linkedProfileUid].filter(Boolean) as string[])
    ).slice(0, 10);
    onUpdate({ auditLogs: [], messageTemplates: [], messageCampaigns: [], teacherAttendance: [], progressReminders: [] });
    listenDocsByIds<Batch>('batches', enrolledBatchIds, 'batches');
    listen<Enrollment>('enrollments', query(collection(db, 'enrollments'), where('studentId', 'in', studentIds), limit(50)), 'enrollments');
    listen<AttendanceRecord>('attendance', query(collection(db, 'attendance'), where('studentId', 'in', studentIds), limit(250)), 'attendance');
    listen<Notice>('notices', query(collection(db, 'notices'), where('audience', 'in', ['all', 'students']), limit(80)), 'notices');
    listen<FeeRecord>('fees', query(collection(db, 'fees'), where('studentId', 'in', studentIds), limit(80)), 'fees');
    listen<ExamResult>('examResults', query(collection(db, 'examResults'), where('studentId', 'in', studentIds), limit(150)), 'examResults');
    listen<TestAttempt>('testAttempts', query(collection(db, 'testAttempts'), where('studentId', 'in', studentIds), limit(150)), 'testAttempts');
    listen<PerformanceAssessment>('performanceAssessments', query(collection(db, 'performanceAssessments'), where('studentId', 'in', studentIds), limit(100)), 'performanceAssessments');

    listenByBatchIds<StudyMaterial>('materials', enrolledBatchIds, 'materials', 150);
    listenByBatchIds<HomeworkItem>('homework', enrolledBatchIds, 'homework', 150);
    listenByBatchIds<TimetableSlot>('timetable', enrolledBatchIds, 'timetable', 150);
    listenByBatchIds<OnlineClass>('onlineClasses', enrolledBatchIds, 'onlineClasses', 100);
    listenByBatchIds<ExamTest>('tests', enrolledBatchIds, 'tests', 80);
    listen<TestAnswerKey>('testAnswerKeys', query(collection(db, 'testAnswerKeys'), where('published', '==', true), limit(80)), 'testAnswerKeys');
    listenMerged<AppNotification>(
      'notifications',
      [
        query(collection(db, 'notifications'), where('recipientRole', 'in', ['all', 'student']), limit(100)),
        query(collection(db, 'notifications'), where('recipientUid', 'in', studentIds), limit(50)),
      ],
      'notifications'
    );
    listenMerged<CommunicationMessage>(
      'communications',
      [
        query(collection(db, 'communications'), where('recipientId', '==', profile.uid), limit(80)),
        query(collection(db, 'communications'), where('senderId', '==', profile.uid), limit(80)),
      ],
      'communications'
    );
    listen<MessagingConsent>(
      'messagingConsents',
      query(collection(db, 'messagingConsents'), where('userId', 'in', studentIds), limit(10)),
      'messagingConsents'
    );
    listen<MessageLogEntry>(
      'messageLogs',
      query(collection(db, 'messageLogs'), where('recipientId', 'in', studentIds), limit(120)),
      'messageLogs'
    );
  } else if (role === 'parent') {
    onUpdate({ auditLogs: [], messageTemplates: [], messageCampaigns: [], teacherAttendance: [], progressReminders: [] });
    listenDocsByIds<UserProfile>('users', linkedStudents, 'users', 'uid');
    listenDocsByIds<Batch>('batches', enrolledBatchIds, 'batches');
    listen<Notice>('notices', query(collection(db, 'notices'), where('audience', 'in', ['all', 'parents']), limit(80)), 'notices');

    listenByBatchIds<StudyMaterial>('materials', enrolledBatchIds, 'materials', 150);
    listenByBatchIds<HomeworkItem>('homework', enrolledBatchIds, 'homework', 150);
    listenByBatchIds<TimetableSlot>('timetable', enrolledBatchIds, 'timetable', 150);
    listenByBatchIds<OnlineClass>('onlineClasses', enrolledBatchIds, 'onlineClasses', 100);
    listenByBatchIds<ExamTest>('tests', enrolledBatchIds, 'tests', 80);
    listen<TestAnswerKey>('testAnswerKeys', query(collection(db, 'testAnswerKeys'), where('published', '==', true), limit(80)), 'testAnswerKeys');

    const notifQueries: Query[] = [
      query(collection(db, 'notifications'), where('recipientRole', 'in', ['all', 'parent']), limit(100)),
    ];
    if (linkedStudents.length > 0) {
      notifQueries.push(
        query(collection(db, 'notifications'), where('recipientUid', 'in', linkedStudents), limit(80))
      );
    }
    listenMerged<AppNotification>('notifications', notifQueries, 'notifications');

    const commQueries: Query[] = [
      query(collection(db, 'communications'), where('senderId', '==', profile.uid), limit(80)),
      query(collection(db, 'communications'), where('recipientId', '==', profile.uid), limit(80)),
    ];
    if (linkedStudents.length > 0) {
      commQueries.push(
        query(collection(db, 'communications'), where('studentId', 'in', linkedStudents), limit(100))
      );
    }
    listenMerged<CommunicationMessage>('communications', commQueries, 'communications');

    if (linkedStudents.length > 0) {
      listen<Enrollment>('enrollments', query(collection(db, 'enrollments'), where('studentId', 'in', linkedStudents), limit(80)), 'enrollments');
      listen<AttendanceRecord>('attendance', query(collection(db, 'attendance'), where('studentId', 'in', linkedStudents), limit(250)), 'attendance');
      listen<FeeRecord>('fees', query(collection(db, 'fees'), where('studentId', 'in', linkedStudents), limit(100)), 'fees');
      listen<ExamResult>('examResults', query(collection(db, 'examResults'), where('studentId', 'in', linkedStudents), limit(150)), 'examResults');
      listen<TestAttempt>('testAttempts', query(collection(db, 'testAttempts'), where('studentId', 'in', linkedStudents), limit(150)), 'testAttempts');
      listen<PerformanceAssessment>('performanceAssessments', query(collection(db, 'performanceAssessments'), where('studentId', 'in', linkedStudents), limit(100)), 'performanceAssessments');
    } else {
      onUpdate({
        enrollments: [],
        attendance: [],
        fees: [],
        examResults: [],
        testAttempts: [],
        performanceAssessments: [],
      });
    }

    const consentQueries: Query[] = [
      query(collection(db, 'messagingConsents'), where('userId', '==', profile.uid), limit(10)),
    ];
    if (linkedStudents.length > 0) {
      consentQueries.push(
        query(collection(db, 'messagingConsents'), where('userId', 'in', linkedStudents), limit(20))
      );
    }
    listenMerged<MessagingConsent>('messagingConsents', consentQueries, 'messagingConsents');

    const msgLogQueries: Query[] = [
      query(collection(db, 'messageLogs'), where('recipientId', '==', profile.uid), limit(120)),
    ];
    if (linkedStudents.length > 0) {
      msgLogQueries.push(
        query(collection(db, 'messageLogs'), where('studentId', 'in', linkedStudents), limit(120))
      );
    }
    listenMerged<MessageLogEntry>('messageLogs', msgLogQueries, 'messageLogs');
  }

  return () => {
    for (const unsub of unsubs) {
      unsub();
    }
  };
}

// CRUD helpers with strict error handling and schema key hygiene
export async function saveInstituteSettings(institute: Institute): Promise<void> {
  const targetId = institute.id || DEFAULT_INSTITUTE_ID;
  const path = `institutes/${targetId}`;
  try {
    const snap = await getDoc(doc(db, 'institutes', targetId));
    const payload = pickAllowedKeys(
      {
        ...institute,
        id: targetId,
        name: institute.name || 'Aditya Coaching Classes',
        currencyCode: institute.currencyCode || 'INR',
      } as unknown as Record<string, unknown>,
      INSTITUTE_ALLOWED_KEYS
    );

    if (snap.exists()) {
      const existingData = snap.data() as Record<string, unknown>;
      await setDoc(doc(db, 'institutes', targetId), {
        ...payload,
        ...(existingData.createdAt !== undefined ? { createdAt: existingData.createdAt } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'institutes', targetId), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfileRecord(
  uid: string,
  patch: Partial<UserProfile>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return;
    const existing = snap.data() as Record<string, unknown>;
    const cleanPatch = sanitizeUserPatch(patch as Record<string, unknown>);
    const requiresRepair = needsUserSchemaRepair(existing);

    if (requiresRepair) {
      const preservedUid =
        typeof existing.uid === 'string' && existing.uid.trim() ? existing.uid : uid;
      const repaired = sanitizeUserDocPayload({
        ...existing,
        ...cleanPatch,
        uid: preservedUid,
      });
      await setDoc(doc(db, 'users', uid), {
        ...repaired,
        ...(existing.createdAt !== undefined ? { createdAt: existing.createdAt } : {}),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    if (Object.keys(cleanPatch).length === 0) return;

    await updateDoc(doc(db, 'users', uid), {
      ...cleanPatch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createOrUpdateInvite(
  invite: Omit<RoleInvite, 'createdAt' | 'updatedAt'>
): Promise<void> {
  const id = invite.id || emailToInviteId(invite.email);
  const path = `invites/${id}`;
  try {
    const snap = await getDoc(doc(db, 'invites', id));
    const payload = stripUndefined({ ...invite, id } as unknown as Record<string, unknown>);
    delete payload.createdAt;
    delete payload.updatedAt;
    if (snap.exists()) {
      const existing = snap.data() as Record<string, unknown>;
      await updateDoc(doc(db, 'invites', id), {
        ...payload,
        ...(existing.createdAt !== undefined ? { createdAt: existing.createdAt } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'invites', id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertDocument(
  collectionName: string,
  id: string,
  data: Record<string, unknown>,
  isExisting = false
): Promise<void> {
  const path = `${collectionName}/${id}`;
  try {
    const clean = sanitizeCollectionWritePayload(collectionName, { ...data, id });

    if (isExisting) {
      const snap = await getDoc(doc(db, collectionName, id));
      if (snap.exists()) {
        const existing = snap.data() as Record<string, unknown>;
        if (collectionName === 'fees' && hasLegacyKeysOutsideAllowlist(existing, FEE_ALLOWED_KEYS)) {
          const repaired = sanitizeFeeDocPayload({ ...existing, ...clean, id });
          await setDoc(doc(db, collectionName, id), {
            ...repaired,
            ...(existing.createdAt !== undefined ? { createdAt: existing.createdAt } : {}),
            updatedAt: serverTimestamp(),
          });
          return;
        }
        if (collectionName === 'users' && needsUserSchemaRepair(existing)) {
          const preservedUid =
            typeof existing.uid === 'string' && existing.uid.trim() ? existing.uid : id;
          const repaired = sanitizeUserDocPayload({ ...existing, ...clean, uid: preservedUid });
          await setDoc(doc(db, collectionName, id), {
            ...repaired,
            ...(existing.createdAt !== undefined ? { createdAt: existing.createdAt } : {}),
            updatedAt: serverTimestamp(),
          });
          return;
        }
        await updateDoc(doc(db, collectionName, id), {
          ...clean,
          ...(existing.createdAt !== undefined ? { createdAt: existing.createdAt } : {}),
          updatedAt: serverTimestamp(),
        });
        return;
      }
    }

    await setDoc(doc(db, collectionName, id), {
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, isExisting ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function syncBatchTeacherScope(teacherId: string, batchId: string, callerIsOwner: boolean): Promise<void> {
  if (!teacherId || !batchId) return;
  try {
    const snap = await getDoc(doc(db, 'users', teacherId));
    if (!snap.exists()) return;
    const raw = snap.data() as Record<string, unknown>;
    const existingList = Array.isArray(raw.assignedBatchIds)
      ? raw.assignedBatchIds.filter((x): x is string => typeof x === 'string')
      : [];
    if (existingList.includes(batchId)) return;
    const nextList = [...existingList, batchId].slice(0, 50);
    await updateDoc(doc(db, 'users', teacherId), {
      assignedBatchIds: nextList,
      ...(!callerIsOwner ? { lastSyncedBatchId: batchId } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking sync (repaired on teacher login if needed)
  }
}

export async function syncEnrollmentScope(params: {
  studentId: string;
  batchId: string;
  teacherId?: string;
}): Promise<void> {
  const { studentId, batchId, teacherId } = params;
  if (!studentId || !batchId) return;
  try {
    const snap = await getDoc(doc(db, 'users', studentId));
    if (!snap.exists()) return;
    const raw = snap.data() as Record<string, unknown>;
    const curBatches = Array.isArray(raw.enrolledBatchIds)
      ? raw.enrolledBatchIds.filter((x): x is string => typeof x === 'string')
      : [];
    const curTeachers = Array.isArray(raw.authorizedTeacherIds)
      ? raw.authorizedTeacherIds.filter((x): x is string => typeof x === 'string')
      : [];

    const nextBatches = curBatches.includes(batchId)
      ? curBatches
      : [...curBatches, batchId].slice(0, 50);
    const nextTeachers =
      teacherId && !curTeachers.includes(teacherId)
        ? [...curTeachers, teacherId].slice(0, 50)
        : curTeachers;

    await updateDoc(doc(db, 'users', studentId), {
      enrolledBatchIds: nextBatches,
      authorizedTeacherIds: nextTeachers,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking sync (only Owner/Staff can write; Student repairs on login)
  }
}

export async function removeDocument(collectionName: string, id: string): Promise<void> {
  const path = `${collectionName}/${id}`;
  try {
    await deleteDoc(doc(db, collectionName, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteBatchRecord(batchId: string): Promise<void> {
  await removeDocument('batches', batchId);
}

export async function batchMarkAttendance(
  entries: Array<Omit<AttendanceRecord, 'createdAt' | 'updatedAt'>>
): Promise<void> {
  if (entries.length === 0) return;
  try {
    const sample = entries[0];
    // Fetch existing records for this batch + date so re-saves preserve immutable createdAt
    const existingIds = new Set<string>();
    try {
      const existingSnap = await getDocs(
        query(collection(db, 'attendance'), where('batchId', '==', sample.batchId), limit(400))
      );
      for (const d of existingSnap.docs) {
        existingIds.add(d.id);
      }
    } catch {
      // Fallback per-doc check
    }

    const batch = writeBatch(db);
    for (const rec of entries) {
      const ref = doc(db, 'attendance', rec.id);
      const clean = stripUndefined(rec as unknown as Record<string, unknown>);
      delete clean.createdAt;
      delete clean.updatedAt;
      if (existingIds.has(rec.id)) {
        batch.update(ref, {
          ...clean,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          ...clean,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'attendance');
  }
}

export async function createNotificationRecord(
  notification: Omit<AppNotification, 'createdAt'>
): Promise<void> {
  const path = `notifications/${notification.id}`;
  try {
    await setDoc(doc(db, 'notifications', notification.id), {
      ...stripUndefined(notification as unknown as Record<string, unknown>),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(
  notification: AppNotification,
  uid: string
): Promise<void> {
  const path = `notifications/${notification.id}`;
  const current = notification.readBy || [];
  if (current.includes(uid)) return;
  try {
    await updateDoc(doc(db, 'notifications', notification.id), {
      readBy: [...current.slice(0, 198), uid],
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createCommunicationRecord(
  msg: Omit<CommunicationMessage, 'createdAt'>
): Promise<void> {
  const sanitized = sanitizeCommunicationDoc(msg);
  const docId = String(sanitized.id);
  const path = `communications/${docId}`;
  try {
    await setDoc(doc(db, 'communications', docId), {
      ...sanitized,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createAuditLogRecord(
  entry: Omit<AuditLog, 'createdAt'>
): Promise<void> {
  try {
    await setDoc(doc(db, 'auditLogs', entry.id), {
      ...stripUndefined(entry as unknown as Record<string, unknown>),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit logging so core staff operations succeed cleanly
  }
}

export async function saveProgressReminderRecord(
  reminder: Omit<ProgressReminder, 'createdAt' | 'updatedAt'>,
  isExisting = false
): Promise<void> {
  const safeId = reminder.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  await upsertDocument(
    'progressReminders',
    safeId,
    {
      ...reminder,
      id: safeId,
      studentName: reminder.studentName.slice(0, 120),
      title: reminder.title.slice(0, 200),
      notes: reminder.notes?.slice(0, 500),
    } as unknown as Record<string, unknown>,
    isExisting
  );
}

export async function deleteProgressReminderRecord(reminderId: string): Promise<void> {
  await removeDocument('progressReminders', reminderId);
}

export async function syncTestAccountsToFirestore(params: {
  existingUsers: UserProfile[];
  existingInvites: RoleInvite[];
  existingBatches: Batch[];
  existingEnrollments: Enrollment[];
  existingTimetable: TimetableSlot[];
  ownerUid: string;
  instituteId: string;
}): Promise<{
  createdCount: number;
  updatedCount: number;
  skippedExistingNonTest: string[];
  alreadySyncedCount: number;
}> {
  const { planTestAccountUpserts } = await import('../utils/testAccounts');
  const plan = planTestAccountUpserts(params);
  let createdCount = 0;
  let updatedCount = 0;

  for (const user of plan.usersToCreate) {
    const existingSnap = await getDoc(doc(db, 'users', user.uid));
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as Record<string, unknown>;
      const isKnownSeedRecord =
        Boolean(existingData.isTestAccount) ||
        Boolean(existingData.isTestData) ||
        existingData.admissionId === 'ACC-TEST-101' ||
        existingData.displayName === 'Rohan Joshi Parent' ||
        existingData.uid === user.uid;
      if (!isKnownSeedRecord) {
        plan.skippedExistingNonTest.push(`User: ${user.displayName}`);
        continue;
      }
      const cleanUser = sanitizeUserDocPayload({
        ...existingData,
        ...user,
        isTestAccount: false,
        isTestData: false,
        testLabel: undefined,
        uid: user.uid,
      });
      await setDoc(doc(db, 'users', user.uid), {
        ...cleanUser,
        ...(existingData.createdAt !== undefined
          ? { createdAt: existingData.createdAt }
          : { createdAt: serverTimestamp() }),
        updatedAt: serverTimestamp(),
      });
      updatedCount++;
    } else {
      await setDoc(doc(db, 'users', user.uid), {
        ...sanitizeUserDocPayload(user as unknown as Record<string, unknown>),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      createdCount++;
    }
  }

  for (const user of plan.usersToUpdate) {
    const existingSnap = await getDoc(doc(db, 'users', user.uid));
    if (!existingSnap.exists()) {
      continue;
    }
    const existingData = existingSnap.data() as Record<string, unknown>;
    const cleanUser = sanitizeUserDocPayload({
      ...existingData,
      ...(user as unknown as Record<string, unknown>),
      isTestAccount: false,
      isTestData: false,
      testLabel: undefined,
      uid: user.uid,
    });
    await setDoc(doc(db, 'users', user.uid), {
      ...cleanUser,
      ...(existingData.createdAt !== undefined
        ? { createdAt: existingData.createdAt }
        : { createdAt: serverTimestamp() }),
      updatedAt: serverTimestamp(),
    });
    updatedCount++;
  }

  for (const inv of plan.invitesToCreate) {
    const existingSnap = await getDoc(doc(db, 'invites', inv.id));
    if (!existingSnap.exists()) {
      await createOrUpdateInvite(inv);
      createdCount++;
    }
  }

  for (const b of plan.batchesToCreate) {
    const existingSnap = await getDoc(doc(db, 'batches', b.id));
    if (!existingSnap.exists()) {
      await upsertDocument('batches', b.id, b as unknown as Record<string, unknown>, false);
      createdCount++;
    }
  }

  for (const enr of plan.enrollmentsToCreate) {
    const existingSnap = await getDoc(doc(db, 'enrollments', enr.id));
    if (!existingSnap.exists()) {
      await upsertDocument('enrollments', enr.id, enr as unknown as Record<string, unknown>, false);
      createdCount++;
    }
  }

  for (const slot of plan.timetableToCreate) {
    const existingSnap = await getDoc(doc(db, 'timetable', slot.id));
    if (!existingSnap.exists()) {
      await upsertDocument('timetable', slot.id, slot as unknown as Record<string, unknown>, false);
      createdCount++;
    }
  }

  return {
    createdCount,
    updatedCount,
    skippedExistingNonTest: plan.skippedExistingNonTest,
    alreadySyncedCount: plan.alreadySyncedIds.length,
  };
}

export async function createStudentAdmissionInFirestore(params: {
  ownerUid: string;
  creatorRole?: UserRole;
  creatorLinkedProfileUid?: string;
  instituteId: string;
  existingUsers: UserProfile[];
  existingInvites: RoleInvite[];
  existingBatches: Batch[];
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
  admissionSeq: number;
  studentProfile: UserProfile;
  linkedParentProfile?: UserProfile;
}> {
  const {
    ownerUid,
    creatorRole,
    creatorLinkedProfileUid,
    instituteId,
    existingUsers,
    existingInvites,
    existingBatches,
    displayName,
    phone,
    gender,
    studentEmail,
    course,
    className,
    address,
    batchId,
    parentName,
    parentPhone,
    parentEmail,
  } = params;

  const cleanPhone = normalizeIndianPhone(phone) || phone.trim();
  const cleanParentPhone = normalizeIndianPhone(parentPhone) || (parentPhone || '').trim();
  const trimmedStudentEmail = studentEmail?.trim().toLowerCase() || '';

  const duplicateConflict = findDuplicateMemberConflict({
    phone: cleanPhone,
    email: trimmedStudentEmail || undefined,
    existingUsers,
    existingInvites,
  });
  if (duplicateConflict) {
    throw new Error(duplicateConflict);
  }

  const { admissionId, seq } = generateNextAdmissionId({
    existingUsers,
    existingInvites,
  });
  const preCreatedUserId = `stu_${admissionId.toLowerCase()}`;
  const finalEmail =
    trimmedStudentEmail && trimmedStudentEmail.includes('@')
      ? trimmedStudentEmail
      : buildStudentInternalEmail(admissionId);
  const selectedBatch = batchId ? existingBatches.find((b) => b.id === batchId) : undefined;
  const todayIso = new Date().toISOString().slice(0, 10);
  const authorizedTeacherIds = Array.from(
    new Set(
      [
        selectedBatch?.teacherId,
        creatorRole === 'teacher' ? ownerUid : undefined,
        creatorRole === 'teacher' ? creatorLinkedProfileUid : undefined,
      ].filter((id): id is string => Boolean(id))
    )
  ).slice(0, 50);

  const studentProfile: UserProfile = {
    uid: preCreatedUserId,
    email: finalEmail,
    displayName: displayName.trim(),
    phone: cleanPhone,
    role: 'student',
    instituteId,
    status: 'active',
    ...(gender ? { gender } : {}),
    avatarType: resolveDefaultAvatarType('student', gender, displayName),
    admissionId,
    admissionSeq: seq,
    memberCode: admissionId,
    memberSeq: seq,
    rollNumber: admissionId,
    course: course?.trim() || selectedBatch?.subject || 'Coaching Program',
    ...(className?.trim() ? { className: className.trim() } : {}),
    ...(address?.trim() ? { address: address.trim() } : {}),
    admissionDate: todayIso,
    parentPhone: cleanParentPhone || undefined,
    parentEmail: parentEmail?.trim().toLowerCase() || undefined,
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
  };

  try {
    await setDoc(doc(db, 'users', preCreatedUserId), {
      ...pickAllowedKeys(studentProfile as unknown as Record<string, unknown>, USER_ALLOWED_KEYS),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${preCreatedUserId}`);
  }

  const inviteId = emailToInviteId(finalEmail);
  await createOrUpdateInvite({
    id: inviteId,
    email: finalEmail,
    displayName: studentProfile.displayName,
    phone: cleanPhone,
    role: 'student',
    instituteId,
    batchIds: selectedBatch ? [selectedBatch.id] : undefined,
    rollNumber: admissionId,
    admissionId,
    memberCode: admissionId,
    memberSeq: seq,
    preCreatedUserId,
    course: studentProfile.course,
    claimed: false,
    invitationStatus: 'pending',
    isTestAccount: false,
    createdBy: ownerUid,
  });

  // Link existing parent or create & link a parent account when parent details are supplied
  const trimmedParentEmail = parentEmail?.trim().toLowerCase() || '';
  const trimmedParentName = parentName?.trim() || '';
  const hasValidParentPhone = cleanParentPhone.replace(/[^\d]/g, '').length >= 10;
  const matchedParent = existingUsers.find(
    (u) =>
      u.role === 'parent' &&
      ((trimmedParentEmail && u.email.toLowerCase() === trimmedParentEmail) ||
        (hasValidParentPhone && normalizeIndianPhone(u.phone) === cleanParentPhone))
  );

  let resolvedParentId: string | undefined = matchedParent?.uid;
  let linkedParentProfile: UserProfile | undefined = matchedParent;

  if (matchedParent) {
    const nextLinked = Array.from(new Set([...(matchedParent.linkedStudentIds || []), preCreatedUserId]));
    const nextBatches = selectedBatch
      ? Array.from(new Set([...(matchedParent.enrolledBatchIds || []), selectedBatch.id]))
      : matchedParent.enrolledBatchIds;
    const nextTeachers = Array.from(
      new Set([...(matchedParent.authorizedTeacherIds || []), ...authorizedTeacherIds])
    ).slice(0, 50);
    await updateUserProfileRecord(matchedParent.uid, {
      linkedStudentIds: nextLinked,
      ...(nextBatches ? { enrolledBatchIds: nextBatches } : {}),
      ...(nextTeachers.length > 0 ? { authorizedTeacherIds: nextTeachers } : {}),
    });
    if (matchedParent.email) {
      const parentInvId = emailToInviteId(matchedParent.email);
      const parentInvSnap = await getDoc(doc(db, 'invites', parentInvId));
      if (parentInvSnap.exists()) {
        await updateDoc(doc(db, 'invites', parentInvId), {
          linkedStudentIds: nextLinked,
          ...(nextBatches ? { batchIds: nextBatches } : {}),
          updatedAt: serverTimestamp(),
        });
      }
    }
    linkedParentProfile = {
      ...matchedParent,
      linkedStudentIds: nextLinked,
      enrolledBatchIds: nextBatches || matchedParent.enrolledBatchIds,
      authorizedTeacherIds: nextTeachers,
    };
  } else if (hasValidParentPhone || trimmedParentName || trimmedParentEmail.includes('@')) {
    const { parentId, seq: parentSeq } = generateNextParentId({
      existingUsers: [...existingUsers, studentProfile],
      existingInvites,
    });
    const parentPreUid = `par_${parentId.toLowerCase()}`;
    const finalParentEmail =
      trimmedParentEmail && trimmedParentEmail.includes('@')
        ? trimmedParentEmail
        : buildParentInternalEmail(parentId);
    const parentBatchIds = selectedBatch ? [selectedBatch.id] : [];

    const newParentProfile: UserProfile = {
      uid: parentPreUid,
      email: finalParentEmail,
      displayName: trimmedParentName || `${studentProfile.displayName}'s Parent`,
      phone: cleanParentPhone || '',
      role: 'parent',
      instituteId,
      status: 'active',
      avatarType: resolveDefaultAvatarType('parent'),
      memberCode: parentId,
      memberSeq: parentSeq,
      linkedStudentIds: [preCreatedUserId],
      enrolledBatchIds: parentBatchIds,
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
    };

    try {
      await setDoc(doc(db, 'users', parentPreUid), {
        ...pickAllowedKeys(newParentProfile as unknown as Record<string, unknown>, USER_ALLOWED_KEYS),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${parentPreUid}`);
    }

    await createOrUpdateInvite({
      id: emailToInviteId(finalParentEmail),
      email: finalParentEmail,
      displayName: newParentProfile.displayName,
      phone: cleanParentPhone || undefined,
      role: 'parent',
      instituteId,
      linkedStudentIds: [preCreatedUserId],
      batchIds: parentBatchIds.length > 0 ? parentBatchIds : undefined,
      memberCode: parentId,
      memberSeq: parentSeq,
      preCreatedUserId: parentPreUid,
      claimed: false,
      invitationStatus: 'pending',
      isTestAccount: false,
      createdBy: ownerUid,
    });

    resolvedParentId = parentPreUid;
    linkedParentProfile = newParentProfile;
  }

  if (selectedBatch) {
    await upsertDocument(
      'enrollments',
      `enr_${admissionId.toLowerCase()}_${selectedBatch.id}`.slice(0, 120),
      stripUndefined({
        instituteId,
        batchId: selectedBatch.id,
        studentId: preCreatedUserId,
        studentName: studentProfile.displayName,
        parentId: resolvedParentId,
        status: 'active',
        enrolledAt: todayIso,
      }),
      false
    );
  }

  return { admissionId, admissionSeq: seq, studentProfile, linkedParentProfile };
}

export async function createTeacherAccountInFirestore(params: {
  ownerUid: string;
  instituteId: string;
  existingUsers: UserProfile[];
  existingInvites: RoleInvite[];
  existingBatches: Batch[];
  displayName: string;
  phone: string;
  email?: string;
  subjects?: string[];
  batchIds?: string[];
}): Promise<{
  teacherId: string;
  seq: number;
  teacherProfile: UserProfile;
}> {
  const {
    ownerUid,
    instituteId,
    existingUsers,
    existingInvites,
    existingBatches,
    displayName,
    phone,
    email,
    subjects = [],
    batchIds = [],
  } = params;

  const cleanPhone = normalizeIndianPhone(phone) || phone.trim();
  if (cleanPhone.replace(/[^\d]/g, '').length < 10) {
    throw new Error('Enter a valid 10-digit registered mobile number for the teacher.');
  }
  const trimmedEmail = email?.trim().toLowerCase() || '';

  if (isOwnerPhoneNumber(cleanPhone) || (trimmedEmail && isBootstrapOwnerEmail(trimmedEmail))) {
    throw new Error(
      'Owner email or mobile number cannot be registered for a Teacher account.'
    );
  }

  const duplicateConflict = findDuplicateMemberConflict({
    phone: cleanPhone,
    email: trimmedEmail || undefined,
    existingUsers,
    existingInvites,
  });
  if (duplicateConflict) {
    throw new Error(duplicateConflict);
  }

  const { teacherId, seq } = generateNextTeacherId({
    existingUsers,
    existingInvites,
  });
  const preCreatedUserId = `tch_${teacherId.toLowerCase()}`;
  const finalEmail =
    trimmedEmail && trimmedEmail.includes('@')
      ? trimmedEmail
      : buildTeacherInternalEmail(teacherId);
  const cleanSubjects = subjects.map((s) => s.trim()).filter(Boolean).slice(0, 20);
  const validBatchIds = batchIds.filter((id) => existingBatches.some((b) => b.id === id)).slice(0, 50);

  const teacherProfile: UserProfile = {
    uid: preCreatedUserId,
    email: finalEmail,
    displayName: displayName.trim(),
    phone: cleanPhone,
    role: 'teacher',
    instituteId,
    status: 'pending_verification',
    avatarType: resolveDefaultAvatarType('teacher'),
    memberCode: teacherId,
    memberSeq: seq,
    subjects: cleanSubjects,
    assignedBatchIds: validBatchIds,
    otpVerified: false,
    passwordSet: false,
    accountActivated: false,
    invitationStatus: 'pending',
    notifyOnAbsence: false,
    notifyOnNotices: true,
    notifyOnFees: false,
    whatsappNotifications: true,
    smsNotifications: true,
    isTestAccount: false,
    isTestData: false,
  };

  try {
    await setDoc(doc(db, 'users', preCreatedUserId), {
      ...pickAllowedKeys(teacherProfile as unknown as Record<string, unknown>, USER_ALLOWED_KEYS),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${preCreatedUserId}`);
  }

  const inviteId = emailToInviteId(finalEmail);
  await createOrUpdateInvite({
    id: inviteId,
    email: finalEmail,
    displayName: teacherProfile.displayName,
    phone: cleanPhone,
    role: 'teacher',
    instituteId,
    batchIds: validBatchIds.length > 0 ? validBatchIds : undefined,
    subjects: cleanSubjects.length > 0 ? cleanSubjects : undefined,
    memberCode: teacherId,
    memberSeq: seq,
    preCreatedUserId,
    claimed: false,
    invitationStatus: 'pending',
    isTestAccount: false,
    createdBy: ownerUid,
  });

  // Update any selected batches to assign this teacher
  for (const bId of validBatchIds) {
    const batchObj = existingBatches.find((b) => b.id === bId);
    if (batchObj) {
      await upsertDocument(
        'batches',
        batchObj.id,
        {
          ...batchObj,
          teacherId: preCreatedUserId,
          teacherName: teacherProfile.displayName,
        },
        true
      );
    }
  }

  return { teacherId, seq, teacherProfile };
}

export async function createParentAccountInFirestore(params: {
  ownerUid: string;
  creatorRole?: UserRole;
  creatorLinkedProfileUid?: string;
  instituteId: string;
  existingUsers: UserProfile[];
  existingInvites: RoleInvite[];
  existingEnrollments?: Enrollment[];
  displayName: string;
  phone: string;
  email?: string;
  linkedStudentIds: string[];
}): Promise<{
  parentId: string;
  seq: number;
  parentProfile: UserProfile;
}> {
  const {
    ownerUid,
    creatorRole,
    creatorLinkedProfileUid,
    instituteId,
    existingUsers,
    existingInvites,
    existingEnrollments = [],
    displayName,
    phone,
    email,
    linkedStudentIds,
  } = params;

  const cleanPhone = normalizeIndianPhone(phone) || phone.trim();
  if (cleanPhone.replace(/[^\d]/g, '').length < 10) {
    throw new Error('Enter a valid 10-digit registered mobile number for the parent.');
  }

  // Expand linkedStudentIds to include both active auth uid and pre-created linkedProfileUid for each selected child
  const expandedLinkedIds = new Set<string>();
  const batchIds = new Set<string>();
  const teacherIds = new Set<string>();
  const matchedStudents: UserProfile[] = [];

  if (creatorRole === 'teacher') {
    teacherIds.add(ownerUid);
    if (creatorLinkedProfileUid) teacherIds.add(creatorLinkedProfileUid);
  }

  for (const selectedId of linkedStudentIds) {
    const matchedStudent = existingUsers.find(
      (u) => u.role === 'student' && (u.uid === selectedId || u.linkedProfileUid === selectedId)
    );
    if (matchedStudent) {
      matchedStudents.push(matchedStudent);
      expandedLinkedIds.add(matchedStudent.uid);
      if (matchedStudent.linkedProfileUid) expandedLinkedIds.add(matchedStudent.linkedProfileUid);
      for (const bId of matchedStudent.enrolledBatchIds || []) {
        batchIds.add(bId);
      }
      for (const tId of matchedStudent.authorizedTeacherIds || []) {
        teacherIds.add(tId);
      }
    } else if (selectedId) {
      expandedLinkedIds.add(selectedId);
    }
  }

  for (const enr of existingEnrollments) {
    if (enr.status !== 'inactive' && expandedLinkedIds.has(enr.studentId)) {
      batchIds.add(enr.batchId);
    }
  }

  const finalLinkedIds = Array.from(expandedLinkedIds).slice(0, 20);
  if (finalLinkedIds.length === 0) {
    throw new Error('Select at least one registered student to link to this parent account.');
  }

  const trimmedEmail = email?.trim().toLowerCase() || '';
  const duplicateConflict = findDuplicateMemberConflict({
    phone: cleanPhone,
    email: trimmedEmail || undefined,
    existingUsers,
    existingInvites,
  });
  if (duplicateConflict) {
    throw new Error(duplicateConflict);
  }

  const { parentId, seq } = generateNextParentId({
    existingUsers,
    existingInvites,
  });
  const preCreatedUserId = `par_${parentId.toLowerCase()}`;
  const finalEmail =
    trimmedEmail && trimmedEmail.includes('@')
      ? trimmedEmail
      : buildParentInternalEmail(parentId);
  const finalBatchIds = Array.from(batchIds).slice(0, 50);
  const finalTeacherIds = Array.from(teacherIds).slice(0, 50);

  const parentProfile: UserProfile = {
    uid: preCreatedUserId,
    email: finalEmail,
    displayName: displayName.trim(),
    phone: cleanPhone,
    role: 'parent',
    instituteId,
    status: 'active',
    avatarType: resolveDefaultAvatarType('parent'),
    memberCode: parentId,
    memberSeq: seq,
    linkedStudentIds: finalLinkedIds,
    enrolledBatchIds: finalBatchIds,
    authorizedTeacherIds: finalTeacherIds,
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
  };

  try {
    await setDoc(doc(db, 'users', preCreatedUserId), {
      ...pickAllowedKeys(parentProfile as unknown as Record<string, unknown>, USER_ALLOWED_KEYS),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${preCreatedUserId}`);
  }

  const inviteId = emailToInviteId(finalEmail);
  await createOrUpdateInvite({
    id: inviteId,
    email: finalEmail,
    displayName: parentProfile.displayName,
    phone: cleanPhone,
    role: 'parent',
    instituteId,
    linkedStudentIds: finalLinkedIds,
    batchIds: finalBatchIds.length > 0 ? finalBatchIds : undefined,
    memberCode: parentId,
    memberSeq: seq,
    preCreatedUserId,
    claimed: false,
    invitationStatus: 'pending',
    isTestAccount: false,
    createdBy: ownerUid,
  });

  // Persist reverse link details on matched students & active enrollments
  for (const stu of matchedStudents) {
    const patch: Partial<UserProfile> = {};
    if (!stu.parentPhone) patch.parentPhone = cleanPhone;
    if (!stu.parentEmail && trimmedEmail.includes('@')) patch.parentEmail = trimmedEmail;
    if (creatorRole === 'teacher') {
      const nextStuTeachers = Array.from(
        new Set([...(stu.authorizedTeacherIds || []), ownerUid, ...(creatorLinkedProfileUid ? [creatorLinkedProfileUid] : [])])
      ).slice(0, 50);
      if (nextStuTeachers.length !== (stu.authorizedTeacherIds || []).length) {
        patch.authorizedTeacherIds = nextStuTeachers;
      }
    }
    if (Object.keys(patch).length > 0) {
      await updateUserProfileRecord(stu.uid, patch).catch(() => {});
    }
  }

  for (const enr of existingEnrollments) {
    if (enr.status !== 'inactive' && expandedLinkedIds.has(enr.studentId) && !enr.parentId) {
      await updateDoc(doc(db, 'enrollments', enr.id), {
        parentId: preCreatedUserId,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  }

  return { parentId, seq, parentProfile };
}

export async function updateParentLinkedChildrenInFirestore(params: {
  parent: UserProfile;
  allUsers: UserProfile[];
  existingEnrollments?: Enrollment[];
  linkedStudentIds: string[];
}): Promise<void> {
  const { parent, allUsers, existingEnrollments = [], linkedStudentIds } = params;
  const expanded = new Set<string>();
  const batchIds = new Set<string>();
  const teacherIds = new Set<string>(parent.authorizedTeacherIds || []);

  for (const selectedId of linkedStudentIds) {
    const matchedStudent = allUsers.find(
      (u) => u.role === 'student' && (u.uid === selectedId || u.linkedProfileUid === selectedId)
    );
    if (matchedStudent) {
      expanded.add(matchedStudent.uid);
      if (matchedStudent.linkedProfileUid) expanded.add(matchedStudent.linkedProfileUid);
      for (const bId of matchedStudent.enrolledBatchIds || []) {
        batchIds.add(bId);
      }
      for (const tId of matchedStudent.authorizedTeacherIds || []) {
        teacherIds.add(tId);
      }
    } else if (selectedId) {
      expanded.add(selectedId);
    }
  }
  for (const enr of existingEnrollments) {
    if (enr.status !== 'inactive' && expanded.has(enr.studentId)) {
      batchIds.add(enr.batchId);
    }
  }

  const finalLinked = Array.from(expanded).slice(0, 20);
  const finalBatches = Array.from(batchIds).slice(0, 50);
  const finalTeachers = Array.from(teacherIds).slice(0, 50);

  const targetIds = new Set<string>([parent.uid]);
  if (parent.linkedProfileUid) targetIds.add(parent.linkedProfileUid);
  for (const u of allUsers) {
    if (u.linkedProfileUid === parent.uid || (parent.linkedProfileUid && u.linkedProfileUid === parent.linkedProfileUid)) {
      targetIds.add(u.uid);
    }
  }

  for (const uid of targetIds) {
    await updateUserProfileRecord(uid, {
      linkedStudentIds: finalLinked,
      enrolledBatchIds: finalBatches,
      ...(finalTeachers.length > 0 ? { authorizedTeacherIds: finalTeachers } : {}),
    });
  }

  for (const enr of existingEnrollments) {
    if (enr.status !== 'inactive' && expanded.has(enr.studentId) && !enr.parentId) {
      await updateDoc(doc(db, 'enrollments', enr.id), {
        parentId: parent.linkedProfileUid || parent.uid,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  }

  if (parent.email) {
    const invId = emailToInviteId(parent.email);
    const invSnap = await getDoc(doc(db, 'invites', invId));
    if (invSnap.exists()) {
      await updateDoc(doc(db, 'invites', invId), {
        linkedStudentIds: finalLinked,
        batchIds: finalBatches,
        updatedAt: serverTimestamp(),
      });
    }
  }
}

export async function syncInvitationMetadataInFirestore(params: {
  member: UserProfile;
  allUsers: UserProfile[];
  patch: {
    invitationStatus?: 'pending' | 'sent' | 'activated' | 'revoked';
    invitationTokenId?: string;
    invitationSentAt?: string;
    invitationExpiresAt?: string;
    activatedAt?: string;
    revokedAt?: string;
  };
}): Promise<void> {
  const { member, allUsers, patch } = params;
  const targetIds = new Set<string>([member.uid]);
  if (member.linkedProfileUid) targetIds.add(member.linkedProfileUid);
  for (const u of allUsers) {
    if (u.linkedProfileUid === member.uid || (member.linkedProfileUid && u.linkedProfileUid === member.linkedProfileUid)) {
      targetIds.add(u.uid);
    }
  }

  for (const uid of targetIds) {
    await updateUserProfileRecord(uid, {
      invitationStatus: patch.invitationStatus,
      invitationTokenId: patch.invitationTokenId,
      invitationSentAt: patch.invitationSentAt,
      invitationExpiresAt: patch.invitationExpiresAt,
      activatedAt: patch.activatedAt,
    });
  }

  if (member.email) {
    const invId = emailToInviteId(member.email);
    try {
      const invSnap = await getDoc(doc(db, 'invites', invId));
      if (invSnap.exists()) {
        const cleanInvitePatch = stripUndefined({
          invitationStatus: patch.invitationStatus,
          invitationTokenId: patch.invitationTokenId,
          invitationSentAt: patch.invitationSentAt,
          invitationExpiresAt: patch.invitationExpiresAt,
          activatedAt: patch.activatedAt,
          revokedAt: patch.revokedAt,
          updatedAt: serverTimestamp(),
        } as Record<string, unknown>);
        await updateDoc(doc(db, 'invites', invId), cleanInvitePatch);
      }
    } catch {
      // Non-blocking invite metadata update
    }
  }
}

export async function resetOrManageMemberAccountInFirestore(params: {
  member: UserProfile;
  allUsers: UserProfile[];
  nextStatus?: 'active' | 'inactive' | 'suspended';
  resetAuthState?: boolean;
}): Promise<void> {
  const { member, allUsers, nextStatus, resetAuthState = true } = params;
  const targetIds = new Set<string>([member.uid]);
  if (member.linkedProfileUid) targetIds.add(member.linkedProfileUid);
  for (const u of allUsers) {
    if (u.linkedProfileUid === member.uid || (member.linkedProfileUid && u.linkedProfileUid === member.linkedProfileUid)) {
      targetIds.add(u.uid);
    }
  }

  const patch: Partial<UserProfile> = {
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

  for (const uid of targetIds) {
    await updateUserProfileRecord(uid, patch);
  }

  if (resetAuthState && member.email) {
    const invId = emailToInviteId(member.email);
    try {
      const invSnap = await getDoc(doc(db, 'invites', invId));
      if (invSnap.exists()) {
        await updateDoc(doc(db, 'invites', invId), {
          claimed: false,
          invitationStatus: 'pending',
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Non-blocking invite reset
    }
  }
}

export async function resetStudentAccountInFirestore(params: {
  student: UserProfile;
  allUsers: UserProfile[];
  nextStatus?: 'active' | 'inactive' | 'suspended';
  resetAuthState?: boolean;
}): Promise<void> {
  return resetOrManageMemberAccountInFirestore({
    member: params.student,
    allUsers: params.allUsers,
    nextStatus: params.nextStatus,
    resetAuthState: params.resetAuthState,
  });
}

async function fetchExistingDocsByIdsMap(
  collectionName: string,
  ids: string[]
): Promise<Map<string, Record<string, unknown>>> {
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  const result = new Map<string, Record<string, unknown>>();
  for (let i = 0; i < uniqueIds.length; i += 25) {
    const chunk = uniqueIds.slice(i, i + 25);
    try {
      const snap = await getDocs(
        query(collection(db, collectionName), where(documentId(), 'in', chunk))
      );
      for (const d of snap.docs) {
        result.set(d.id, d.data() as Record<string, unknown>);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, collectionName);
    }
  }
  return result;
}

export async function syncDummyTestStudentsToFirestore(params: {
  existingUsers: UserProfile[];
  existingBatches: Batch[];
  existingEnrollments: Enrollment[];
  existingFees: FeeRecord[];
  existingAttendance?: AttendanceRecord[];
  existingExamResults?: ExamResult[];
  existingAssessments?: PerformanceAssessment[];
  ownerUid: string;
  instituteId: string;
}): Promise<{
  createdStudents: number;
  createdParents: number;
  createdFees: number;
  alreadySyncedCount: number;
  skippedExistingNonTest: string[];
}> {
  const { buildTestAccountsDataset } = await import('../utils/testAccounts');
  const {
    buildDemoAcademicAndAttendanceSeed,
    buildDummyTestStudentsDataset,
    planDummyTestStudentsUpserts,
  } = await import('../utils/testStudentDatabase');

  // Ensure the 3 core faculty/cohort batches & 3 teachers exist first if missing
  const coreSeed = buildTestAccountsDataset({
    ownerUid: params.ownerUid,
    instituteId: params.instituteId,
  });

  const teacherCoreBatch = writeBatch(db);
  let teacherCoreOps = 0;
  for (const teacher of coreSeed.users.filter((u) => u.role === 'teacher')) {
    const snap = await getDoc(doc(db, 'users', teacher.uid));
    if (!snap.exists()) {
      teacherCoreBatch.set(doc(db, 'users', teacher.uid), {
        ...sanitizeUserDocPayload(teacher as unknown as Record<string, unknown>),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      teacherCoreOps++;
    }
  }
  if (teacherCoreOps > 0) {
    try {
      await teacherCoreBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'users');
    }
  }

  const batchCoreBatch = writeBatch(db);
  let batchCoreOps = 0;
  for (const b of coreSeed.batches) {
    const snap = await getDoc(doc(db, 'batches', b.id));
    if (!snap.exists()) {
      batchCoreBatch.set(doc(db, 'batches', b.id), {
        ...sanitizeCollectionWritePayload('batches', b as unknown as Record<string, unknown>),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batchCoreOps++;
    }
  }
  if (batchCoreOps > 0) {
    try {
      await batchCoreBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'batches');
    }
  }

  const dataset = buildDummyTestStudentsDataset({ instituteId: params.instituteId });
  const plan = planDummyTestStudentsUpserts({
    existingUsers: params.existingUsers,
    existingEnrollments: params.existingEnrollments,
    existingFees: params.existingFees,
    instituteId: params.instituteId,
  });
  const demoAcademic = buildDemoAcademicAndAttendanceSeed({ instituteId: params.instituteId });

  const candidateUsers = [...dataset.students, ...dataset.parents];
  const candidateUserIds = candidateUsers.map((u) => u.uid);
  const candidateEnrollmentIds = dataset.enrollments.map((e) => e.id);
  const candidateFeeIds = dataset.fees.map((f) => f.id);
  const candidateAttIds = demoAcademic.attendance.map((a) => a.id);
  const candidateExamIds = demoAcademic.exams.map((e) => e.id);
  const candidateAssessIds = demoAcademic.assessments.map((p) => p.id);

  // Query live Firestore existence directly so bounded listener limits or stale caches
  // never trigger setDoc(..., { createdAt: serverTimestamp() }) on an existing doc.
  const [liveUsers, liveEnrollments, liveFees, liveAtt, liveExams, liveAssess] =
    await Promise.all([
      fetchExistingDocsByIdsMap('users', candidateUserIds),
      fetchExistingDocsByIdsMap('enrollments', candidateEnrollmentIds),
      fetchExistingDocsByIdsMap('fees', candidateFeeIds),
      fetchExistingDocsByIdsMap('attendance', candidateAttIds),
      fetchExistingDocsByIdsMap('examResults', candidateExamIds),
      fetchExistingDocsByIdsMap('performanceAssessments', candidateAssessIds),
    ]);

  const usersToUpdateIds = new Set(plan.usersToUpdate.map((u) => u.uid));
  const feesToUpdateIds = new Set(plan.feesToUpdate.map((f) => f.id));
  const existingAdmissionNonTest = new Map<string, string>();
  for (const u of params.existingUsers) {
    if (!u.isTestAccount && !u.isTestData) {
      const code = (u.admissionId || u.rollNumber || '').toUpperCase();
      if (code) existingAdmissionNonTest.set(code, u.displayName);
    }
  }

  type CollectionOp = {
    collectionName:
      | 'users'
      | 'enrollments'
      | 'fees'
      | 'attendance'
      | 'examResults'
      | 'performanceAssessments';
    id: string;
    payload: Record<string, unknown>;
    existingCreatedAt?: unknown;
    hasExisting: boolean;
    kind: 'student' | 'parent' | 'enrollment' | 'fee' | 'academic';
  };

  const opsByCollection: Record<CollectionOp['collectionName'], CollectionOp[]> = {
    users: [],
    enrollments: [],
    fees: [],
    attendance: [],
    examResults: [],
    performanceAssessments: [],
  };
  const skippedNonTest = [...plan.skippedExistingNonTest];

  for (const u of candidateUsers) {
    const live = liveUsers.get(u.uid);
    if (live) {
      if (!u.uid.startsWith('test_dummy_')) {
        if (!skippedNonTest.some((s) => s.includes(u.displayName))) {
          skippedNonTest.push(`${u.role === 'student' ? 'Student' : 'Parent'} ${String(live.displayName || u.displayName)}`);
        }
        continue;
      }
      const needsRepair =
        usersToUpdateIds.has(u.uid) ||
        hasLegacyKeysOutsideAllowlist(live, USER_ALLOWED_KEYS) ||
        Boolean(live.testLabel) ||
        live.isTestData === true ||
        live.isTestAccount === true ||
        live.phone !== u.phone ||
        !live.memberCode ||
        (u.role === 'student' && live.parentPhone !== u.parentPhone);

      if (needsRepair) {
        const merged = sanitizeUserDocPayload({
          ...live,
          displayName: u.displayName,
          phone: u.phone,
          memberCode: u.memberCode,
          memberSeq: u.memberSeq,
          ...(u.role === 'student'
            ? {
                admissionId: u.admissionId,
                admissionSeq: u.admissionSeq,
                rollNumber: u.rollNumber,
                parentPhone: u.parentPhone,
              }
            : {
                relationship: u.relationship || 'Father',
              }),
          authorizedTeacherIds: u.authorizedTeacherIds,
          whatsappNotifications: true,
          smsNotifications: true,
          isTestAccount: false,
          isTestData: false,
          testLabel: undefined,
          uid: u.uid,
        });
        opsByCollection.users.push({
          collectionName: 'users',
          id: u.uid,
          payload: merged,
          existingCreatedAt: live.createdAt,
          hasExisting: true,
          kind: u.role === 'student' ? 'student' : 'parent',
        });
      }
    } else {
      const admCode = (u.admissionId || '').toUpperCase();
      if (u.role === 'student' && admCode && existingAdmissionNonTest.has(admCode)) {
        continue;
      }
      opsByCollection.users.push({
        collectionName: 'users',
        id: u.uid,
        payload: sanitizeUserDocPayload(u as unknown as Record<string, unknown>),
        hasExisting: false,
        kind: u.role === 'student' ? 'student' : 'parent',
      });
    }
  }

  for (const enr of dataset.enrollments) {
    if (!liveEnrollments.has(enr.id)) {
      opsByCollection.enrollments.push({
        collectionName: 'enrollments',
        id: enr.id,
        payload: sanitizeCollectionWritePayload('enrollments', enr as unknown as Record<string, unknown>),
        hasExisting: false,
        kind: 'enrollment',
      });
    }
  }

  for (const fee of dataset.fees) {
    const live = liveFees.get(fee.id);
    if (live) {
      if (!fee.id.startsWith('test_dummy_fee_')) {
        continue;
      }
      const needsRepair =
        feesToUpdateIds.has(fee.id) ||
        hasLegacyKeysOutsideAllowlist(live, FEE_ALLOWED_KEYS) ||
        live.isTestData === true ||
        Boolean(live.testLabel) ||
        String(live.parentContactLabel || '').includes('DEMO DATA') ||
        String(live.notes || '').includes('DEMO DATA') ||
        live.studentPhone !== fee.studentPhone ||
        live.parentPhone !== fee.parentPhone ||
        live.parentRelationship !== fee.parentRelationship ||
        live.parentContactLabel !== fee.parentContactLabel;

      if (needsRepair) {
        const merged = sanitizeFeeDocPayload({
          ...live,
          studentPhone: fee.studentPhone,
          course: fee.course,
          admissionDate: fee.admissionDate,
          parentName: fee.parentName,
          parentRelationship: fee.parentRelationship || 'Father',
          parentPhone: fee.parentPhone || '',
          parentContactLabel:
            fee.parentContactLabel || `${fee.parentName || 'Parent'} (${fee.parentRelationship || 'Father'})`,
          notes: fee.notes,
          isTestData: false,
          testLabel: undefined,
          id: fee.id,
        });
        opsByCollection.fees.push({
          collectionName: 'fees',
          id: fee.id,
          payload: merged,
          existingCreatedAt: live.createdAt,
          hasExisting: true,
          kind: 'fee',
        });
      }
    } else {
      opsByCollection.fees.push({
        collectionName: 'fees',
        id: fee.id,
        payload: sanitizeFeeDocPayload(fee as unknown as Record<string, unknown>),
        hasExisting: false,
        kind: 'fee',
      });
    }
  }

  for (const att of demoAcademic.attendance) {
    if (!liveAtt.has(att.id)) {
      opsByCollection.attendance.push({
        collectionName: 'attendance',
        id: att.id,
        payload: sanitizeCollectionWritePayload('attendance', att as unknown as Record<string, unknown>),
        hasExisting: false,
        kind: 'academic',
      });
    }
  }
  for (const ex of demoAcademic.exams) {
    if (!liveExams.has(ex.id)) {
      opsByCollection.examResults.push({
        collectionName: 'examResults',
        id: ex.id,
        payload: sanitizeCollectionWritePayload('examResults', ex as unknown as Record<string, unknown>),
        hasExisting: false,
        kind: 'academic',
      });
    }
  }
  for (const ass of demoAcademic.assessments) {
    if (!liveAssess.has(ass.id)) {
      opsByCollection.performanceAssessments.push({
        collectionName: 'performanceAssessments',
        id: ass.id,
        payload: sanitizeCollectionWritePayload(
          'performanceAssessments',
          ass as unknown as Record<string, unknown>
        ),
        hasExisting: false,
        kind: 'academic',
      });
    }
  }

  let createdStudents = 0;
  let createdParents = 0;
  let createdFees = 0;

  const commitOrder: CollectionOp['collectionName'][] = [
    'users',
    'enrollments',
    'fees',
    'attendance',
    'examResults',
    'performanceAssessments',
  ];

  for (const colName of commitOrder) {
    const colOps = opsByCollection[colName];
    for (let i = 0; i < colOps.length; i += 400) {
      const chunk = colOps.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const op of chunk) {
        const docRef = doc(db, op.collectionName, op.id);
        if (op.hasExisting) {
          batch.set(docRef, {
            ...op.payload,
            ...(op.existingCreatedAt !== undefined
              ? { createdAt: op.existingCreatedAt }
              : { createdAt: serverTimestamp() }),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(docRef, {
            ...op.payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (op.kind === 'student') createdStudents++;
          if (op.kind === 'parent') createdParents++;
          if (op.kind === 'fee') createdFees++;
        }
      }
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, colName);
      }
    }
  }

  return {
    createdStudents,
    createdParents,
    createdFees,
    alreadySyncedCount: Math.max(plan.alreadyExistingCount, liveFees.size),
    skippedExistingNonTest: Array.from(new Set(skippedNonTest)),
  };
}

export const syncThirtyTestStudentsToFirestore = syncDummyTestStudentsToFirestore;

export const LIVE_SEED_SENTINEL_ID = 'institute_live_seed_v2';

export async function seedCompleteInstituteToFirestore(params: {
  ownerUid: string;
  ownerName?: string;
  instituteId: string;
  forceUpgrade?: boolean;
}): Promise<{
  alreadySeeded: boolean;
  createdCount: number;
  updatedCount: number;
}> {
  const sentinelRef = doc(db, 'auditLogs', LIVE_SEED_SENTINEL_ID);
  const sentinelSnap = await getDoc(sentinelRef);
  if (!params.forceUpgrade && sentinelSnap.exists()) {
    return { alreadySeeded: true, createdCount: 0, updatedCount: 0 };
  }

  const [{ buildTestAccountsDataset }, {
    buildDemoAcademicAndAttendanceSeed,
    buildDummyTestStudentsDataset,
    DEMO_INITIAL_DATE,
  }, { buildCompleteDemoModulesDataset }] = await Promise.all([
    import('../utils/testAccounts'),
    import('../utils/testStudentDatabase'),
    import('../utils/completeDemoData'),
  ]);

  const ownerName = params.ownerName || 'Aditya Kamble (Owner)';
  const testAccounts = buildTestAccountsDataset({
    ownerUid: params.ownerUid,
    instituteId: params.instituteId,
  });
  const dummySeed = buildDummyTestStudentsDataset({ instituteId: params.instituteId });
  const demoAcademic = buildDemoAcademicAndAttendanceSeed({
    instituteId: params.instituteId,
    todayIso: DEMO_INITIAL_DATE,
  });
  const completeModules = buildCompleteDemoModulesDataset({
    ownerUid: params.ownerUid,
    ownerName,
    instituteId: params.instituteId,
    todayIso: DEMO_INITIAL_DATE,
  });

  const dummyInvites: Array<Omit<RoleInvite, 'createdAt' | 'updatedAt'>> = [
    ...dummySeed.students.map((stu) => ({
      id: emailToInviteId(stu.email),
      email: stu.email.toLowerCase(),
      displayName: stu.displayName,
      phone: stu.phone,
      role: 'student' as const,
      instituteId: params.instituteId,
      batchIds: stu.enrolledBatchIds || [],
      admissionId: stu.admissionId,
      admissionSeq: stu.admissionSeq,
      memberCode: stu.memberCode || stu.admissionId,
      memberSeq: stu.memberSeq || stu.admissionSeq,
      preCreatedUserId: stu.uid,
      claimed: false,
      invitationStatus: 'pending' as const,
      isTestAccount: false,
      createdBy: params.ownerUid,
    })),
    ...dummySeed.parents.map((par) => ({
      id: emailToInviteId(par.email),
      email: par.email.toLowerCase(),
      displayName: par.displayName,
      phone: par.phone,
      role: 'parent' as const,
      instituteId: params.instituteId,
      batchIds: par.enrolledBatchIds || [],
      linkedStudentIds: par.linkedStudentIds || [],
      memberCode: par.memberCode,
      memberSeq: par.memberSeq,
      preCreatedUserId: par.uid,
      claimed: false,
      invitationStatus: 'pending' as const,
      isTestAccount: false,
      createdBy: params.ownerUid,
    })),
  ];

  const dedupByKey = <T>(items: T[], getId: (item: T) => string): T[] => {
    const map = new Map<string, T>();
    for (const item of items) {
      map.set(getId(item), item);
    }
    return Array.from(map.values());
  };

  const allUsers = dedupByKey(
    [...testAccounts.users, ...dummySeed.students, ...dummySeed.parents],
    (u) => u.uid
  );
  const seedUserIds = new Set(allUsers.map((u) => u.uid));
  const allInvites = dedupByKey([...testAccounts.invites, ...dummyInvites], (i) => i.id);
  const allBatches = dedupByKey(testAccounts.batches, (b) => b.id);
  const allEnrollments = dedupByKey(
    [...testAccounts.enrollments, ...dummySeed.enrollments],
    (e) => e.id
  );
  const allFees = dedupByKey(
    [completeModules.rohanOverdueFee, ...testAccounts.fees, ...dummySeed.fees],
    (f) => f.id
  );
  const allAttendance = dedupByKey(
    [...completeModules.rohanAttendance, ...demoAcademic.attendance],
    (a) => a.id
  );
  const allTeacherAttendance = dedupByKey(completeModules.teacherAttendance, (t) => t.id);
  const allTimetable = dedupByKey(
    [...testAccounts.timetable, ...completeModules.timetable],
    (t) => t.id
  );
  const allMaterials = dedupByKey(completeModules.materials, (m) => m.id);
  const allOnlineClasses = dedupByKey(completeModules.onlineClasses, (o) => o.id);
  const allTests = dedupByKey(completeModules.tests, (t) => t.id);
  const allAnswerKeys = dedupByKey(completeModules.testAnswerKeys, (k) => k.id);
  const allTestAttempts = dedupByKey(completeModules.testAttempts, (a) => a.id);
  const allExams = dedupByKey(
    [...completeModules.rohanExams, ...demoAcademic.exams],
    (e) => e.id
  );
  const allAssessments = dedupByKey(
    [...completeModules.rohanAssessments, ...demoAcademic.assessments],
    (a) => a.id
  );
  const allNotices = dedupByKey(completeModules.notices, (n) => n.id);
  const allProgressReminders = dedupByKey(completeModules.progressReminders, (r) => r.id);
  const allNotifications = dedupByKey(completeModules.notifications, (n) => n.id);
  const allCommunications = dedupByKey(completeModules.communications, (c) => c.id);
  const allMessageTemplates = dedupByKey(completeModules.messageTemplates, (t) => t.id);
  const allMessagingConsents = dedupByKey(completeModules.messagingConsents, (c) => c.id);
  const allMessageCampaigns = dedupByKey(completeModules.messageCampaigns, (c) => c.id);
  const allMessageLogs = dedupByKey(completeModules.messageLogs, (l) => l.id);
  const allAuditLogs = dedupByKey(completeModules.auditLogs, (a) => a.id);

  // Inspect existing customer users so genuine non-seeded accounts or their admission IDs are never overwritten
  const protectedAdmissionIds = new Set<string>();
  const protectedEmails = new Set<string>();
  const existingUsersSnap = await getDocs(query(collection(db, 'users'), limit(500)));
  const liveUsersMap = new Map<string, Record<string, unknown>>();
  for (const d of existingUsersSnap.docs) {
    const data = d.data() as Record<string, unknown>;
    liveUsersMap.set(d.id, data);
    if (!seedUserIds.has(d.id)) {
      const adm = typeof data.admissionId === 'string' ? data.admissionId.trim().toUpperCase() : '';
      const mail = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
      if (adm) protectedAdmissionIds.add(adm);
      if (mail) protectedEmails.add(mail);
    }
  }

  const [
    liveInvites,
    liveBatches,
    liveEnrollments,
    liveFees,
    liveAtt,
    liveTeacherAtt,
    liveTimetable,
    liveMaterials,
    liveOnline,
    liveTests,
    liveAnswerKeys,
    liveAttempts,
    liveExams,
    liveAssessments,
    liveNotices,
    liveReminders,
    liveNotifications,
    liveComms,
    liveTemplates,
    liveConsents,
    liveCampaigns,
    liveMsgLogs,
    liveAuditLogs,
  ] = await Promise.all([
    fetchExistingDocsByIdsMap('invites', allInvites.map((x) => x.id)),
    fetchExistingDocsByIdsMap('batches', allBatches.map((x) => x.id)),
    fetchExistingDocsByIdsMap('enrollments', allEnrollments.map((x) => x.id)),
    fetchExistingDocsByIdsMap('fees', allFees.map((x) => x.id)),
    fetchExistingDocsByIdsMap('attendance', allAttendance.map((x) => x.id)),
    fetchExistingDocsByIdsMap('teacherAttendance', allTeacherAttendance.map((x) => x.id)),
    fetchExistingDocsByIdsMap('timetable', allTimetable.map((x) => x.id)),
    fetchExistingDocsByIdsMap('materials', allMaterials.map((x) => x.id)),
    fetchExistingDocsByIdsMap('onlineClasses', allOnlineClasses.map((x) => x.id)),
    fetchExistingDocsByIdsMap('tests', allTests.map((x) => x.id)),
    fetchExistingDocsByIdsMap('testAnswerKeys', allAnswerKeys.map((x) => x.id)),
    fetchExistingDocsByIdsMap('testAttempts', allTestAttempts.map((x) => x.id)),
    fetchExistingDocsByIdsMap('examResults', allExams.map((x) => x.id)),
    fetchExistingDocsByIdsMap('performanceAssessments', allAssessments.map((x) => x.id)),
    fetchExistingDocsByIdsMap('notices', allNotices.map((x) => x.id)),
    fetchExistingDocsByIdsMap('progressReminders', allProgressReminders.map((x) => x.id)),
    fetchExistingDocsByIdsMap('notifications', allNotifications.map((x) => x.id)),
    fetchExistingDocsByIdsMap('communications', allCommunications.map((x) => x.id)),
    fetchExistingDocsByIdsMap('messageTemplates', allMessageTemplates.map((x) => x.id)),
    fetchExistingDocsByIdsMap('messagingConsents', allMessagingConsents.map((x) => x.id)),
    fetchExistingDocsByIdsMap('messageCampaigns', allMessageCampaigns.map((x) => x.id)),
    fetchExistingDocsByIdsMap('messageLogs', allMessageLogs.map((x) => x.id)),
    fetchExistingDocsByIdsMap('auditLogs', allAuditLogs.map((x) => x.id)),
  ]);

  type SeedWriteOp = {
    collectionName: string;
    id: string;
    payload: Record<string, unknown>;
    hasExisting: boolean;
    existingCreatedAt?: unknown;
    includeUpdatedAt: boolean;
  };

  const ops: SeedWriteOp[] = [];
  const skipUserIds = new Set<string>();

  for (const u of allUsers) {
    const live = liveUsersMap.get(u.uid);
    if (!live) {
      const adm = (u.admissionId || '').trim().toUpperCase();
      const mail = (u.email || '').trim().toLowerCase();
      if ((adm && protectedAdmissionIds.has(adm)) || (mail && protectedEmails.has(mail))) {
        skipUserIds.add(u.uid);
        continue;
      }
      ops.push({
        collectionName: 'users',
        id: u.uid,
        payload: sanitizeCollectionWritePayload('users', u as unknown as Record<string, unknown>),
        hasExisting: false,
        includeUpdatedAt: true,
      });
    } else {
      const needsCleanup =
        live.isTestAccount === true ||
        live.isTestData === true ||
        Boolean(live.testLabel) ||
        live.admissionId === 'ACC-TEST-101' ||
        live.displayName === 'Rohan Joshi Parent' ||
        !live.memberCode ||
        hasLegacyKeysOutsideAllowlist(live, USER_ALLOWED_KEYS);
      if (needsCleanup) {
        const merged = sanitizeCollectionWritePayload('users', {
          ...live,
          ...u,
          isTestAccount: false,
          isTestData: false,
          testLabel: undefined,
          uid: u.uid,
        });
        ops.push({
          collectionName: 'users',
          id: u.uid,
          payload: merged,
          hasExisting: true,
          existingCreatedAt: live.createdAt,
          includeUpdatedAt: true,
        });
      }
    }
  }

  for (const inv of allInvites) {
    if (inv.preCreatedUserId && skipUserIds.has(inv.preCreatedUserId)) continue;
    const live = liveInvites.get(inv.id);
    if (!live) {
      ops.push({
        collectionName: 'invites',
        id: inv.id,
        payload: sanitizeCollectionWritePayload('invites', inv as unknown as Record<string, unknown>),
        hasExisting: false,
        includeUpdatedAt: true,
      });
    } else if (live.isTestAccount === true || Boolean(live.testLabel)) {
      ops.push({
        collectionName: 'invites',
        id: inv.id,
        payload: sanitizeCollectionWritePayload('invites', {
          ...live,
          ...inv,
          isTestAccount: false,
          testLabel: undefined,
        }),
        hasExisting: true,
        existingCreatedAt: live.createdAt,
        includeUpdatedAt: true,
      });
    }
  }

  const queueCreateOrClean = <T extends { id: string }>(
    colName: string,
    items: T[],
    liveMap: Map<string, Record<string, unknown>>,
    includeUpdatedAt: boolean,
    shouldClean?: (live: Record<string, unknown>, item: T) => Record<string, unknown> | null
  ) => {
    for (const item of items) {
      const live = liveMap.get(item.id);
      if (!live) {
        ops.push({
          collectionName: colName,
          id: item.id,
          payload: sanitizeCollectionWritePayload(colName, item as unknown as Record<string, unknown>),
          hasExisting: false,
          includeUpdatedAt,
        });
      } else if (shouldClean) {
        const cleaned = shouldClean(live, item);
        if (cleaned) {
          ops.push({
            collectionName: colName,
            id: item.id,
            payload: sanitizeCollectionWritePayload(colName, cleaned),
            hasExisting: true,
            existingCreatedAt: live.createdAt,
            includeUpdatedAt,
          });
        }
      }
    }
  };

  queueCreateOrClean('batches', allBatches, liveBatches, true, (live, item) =>
    live.isTestAccount === true || Boolean(live.testLabel)
      ? { ...live, ...item, isTestAccount: false, testLabel: undefined }
      : null
  );
  queueCreateOrClean('enrollments', allEnrollments, liveEnrollments, true, (live, item) =>
    live.isTestAccount === true || Boolean(live.testLabel)
      ? { ...live, ...item, isTestAccount: false, testLabel: undefined }
      : null
  );
  queueCreateOrClean('fees', allFees, liveFees, true, (live, item) => {
    if (
      live.isTestData === true ||
      Boolean(live.testLabel) ||
      live.studentCode === 'ACC-TEST-101' ||
      String(live.parentContactLabel || '').includes('DEMO DATA') ||
      String(live.notes || '').includes('DEMO DATA') ||
      hasLegacyKeysOutsideAllowlist(live, FEE_ALLOWED_KEYS)
    ) {
      return {
        ...live,
        studentCode: item.studentCode,
        studentPhone: item.studentPhone,
        parentName: item.parentName,
        parentRelationship: item.parentRelationship,
        parentPhone: item.parentPhone,
        parentContactLabel: item.parentContactLabel,
        notes: item.notes,
        isTestData: false,
        testLabel: undefined,
        id: item.id,
      };
    }
    return null;
  });
  queueCreateOrClean('attendance', allAttendance, liveAtt, true);
  queueCreateOrClean('teacherAttendance', allTeacherAttendance, liveTeacherAtt, true);
  queueCreateOrClean('timetable', allTimetable, liveTimetable, true);
  queueCreateOrClean('materials', allMaterials, liveMaterials, true);
  queueCreateOrClean('onlineClasses', allOnlineClasses, liveOnline, true);
  queueCreateOrClean('tests', allTests, liveTests, true);
  queueCreateOrClean('testAnswerKeys', allAnswerKeys, liveAnswerKeys, true);
  queueCreateOrClean('testAttempts', allTestAttempts, liveAttempts, true);
  queueCreateOrClean('examResults', allExams, liveExams, true);
  queueCreateOrClean('performanceAssessments', allAssessments, liveAssessments, true);
  queueCreateOrClean('notices', allNotices, liveNotices, true);
  queueCreateOrClean('progressReminders', allProgressReminders, liveReminders, true, (live, item) =>
    live.isTestData === true || live.studentCode === 'ACC-TEST-101'
      ? { ...live, studentCode: item.studentCode, isTestData: false }
      : null
  );
  queueCreateOrClean('notifications', allNotifications, liveNotifications, false);
  queueCreateOrClean('communications', allCommunications, liveComms, false);
  queueCreateOrClean('messageTemplates', allMessageTemplates, liveTemplates, true);
  queueCreateOrClean('messagingConsents', allMessagingConsents, liveConsents, true);
  queueCreateOrClean('messageCampaigns', allMessageCampaigns, liveCampaigns, true);
  queueCreateOrClean('messageLogs', allMessageLogs, liveMsgLogs, true);
  // auditLogs is create-only per firestore.rules (allow update, delete: if false)
  queueCreateOrClean('auditLogs', allAuditLogs, liveAuditLogs, false);

  if (!sentinelSnap.exists()) {
    ops.push({
      collectionName: 'auditLogs',
      id: LIVE_SEED_SENTINEL_ID,
      payload: sanitizeCollectionWritePayload('auditLogs', {
        id: LIVE_SEED_SENTINEL_ID,
        instituteId: params.instituteId,
        actorId: params.ownerUid,
        actorName: ownerName,
        actorRole: 'owner',
        action: 'institute_settings',
        entityType: 'institute',
        entityId: params.instituteId,
        summary:
          'Initialized complete Aditya Coaching Classes student, parent, faculty, fee, attendance, and academic records.',
      }),
      hasExisting: false,
      includeUpdatedAt: false,
    });
  }

  let createdCount = 0;
  let updatedCount = 0;
  for (let i = 0; i < ops.length; i += 350) {
    const chunk = ops.slice(i, i + 350);
    const batch = writeBatch(db);
    for (const op of chunk) {
      const ref = doc(db, op.collectionName, op.id);
      if (op.hasExisting) {
        batch.set(ref, {
          ...op.payload,
          ...(op.existingCreatedAt !== undefined
            ? { createdAt: op.existingCreatedAt }
            : { createdAt: serverTimestamp() }),
          ...(op.includeUpdatedAt ? { updatedAt: serverTimestamp() } : {}),
        });
        updatedCount++;
      } else {
        batch.set(ref, {
          ...op.payload,
          createdAt: serverTimestamp(),
          ...(op.includeUpdatedAt ? { updatedAt: serverTimestamp() } : {}),
        });
        createdCount++;
      }
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, chunk[0]?.collectionName || 'seed');
    }
  }

  return {
    alreadySeeded: false,
    createdCount,
    updatedCount,
  };
}

function sanitizeMessagingCampaignDoc(
  campaign: Omit<MessageCampaign, 'createdAt' | 'updatedAt'>
): Record<string, unknown> {
  return stripUndefined({
    id: campaign.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128),
    instituteId: campaign.instituteId,
    title: campaign.title.slice(0, 200),
    category: campaign.category,
    audience: campaign.audience,
    channel: campaign.channel,
    sourceId: campaign.sourceId,
    batchId: campaign.batchId,
    batchName: campaign.batchName?.slice(0, 120),
    segment: campaign.segment?.slice(0, 80),
    templateId: campaign.templateId,
    createdBy: campaign.createdBy,
    createdByName: campaign.createdByName.slice(0, 120),
    createdByRole: campaign.createdByRole,
    providerMode: campaign.providerMode,
    totalRecipients: Math.max(0, Math.round(campaign.totalRecipients)),
    queuedCount: Math.max(0, Math.round(campaign.queuedCount)),
    sentCount: Math.max(0, Math.round(campaign.sentCount)),
    deliveredCount: Math.max(0, Math.round(campaign.deliveredCount)),
    failedCount: Math.max(0, Math.round(campaign.failedCount)),
    manualShareCount: Math.max(0, Math.round(campaign.manualShareCount)),
    blockedCount: Math.max(0, Math.round(campaign.blockedCount)),
    skippedDuplicateCount: Math.max(0, Math.round(campaign.skippedDuplicateCount)),
    skippedOptOutCount: Math.max(0, Math.round(campaign.skippedOptOutCount)),
    isTestData: campaign.isTestData,
  });
}

function sanitizeMessagingLogDoc(
  log: Omit<MessageLogEntry, 'createdAt' | 'updatedAt'>
): Record<string, unknown> {
  return stripUndefined({
    id: log.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128),
    instituteId: log.instituteId,
    campaignId: log.campaignId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128),
    dedupKey: log.dedupKey.slice(0, 240),
    recipientId: log.recipientId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128),
    recipientName: (log.recipientName || 'Recipient').slice(0, 120),
    recipientRole: log.recipientRole,
    recipientPhone: log.recipientPhone?.slice(0, 40),
    studentId: log.studentId?.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128),
    studentName: log.studentName?.slice(0, 120),
    batchId: log.batchId?.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128),
    channel: log.channel,
    category: log.category,
    subject: (log.subject || 'Message').slice(0, 200),
    body: (log.body || '-').slice(0, 2490),
    attachmentUrl: log.attachmentUrl?.slice(0, 500),
    attachmentType: log.attachmentType,
    whatsappTemplateName: log.whatsappTemplateName?.slice(0, 120),
    status: log.status,
    attempts: Math.max(0, Math.min(10, Math.round(log.attempts || 0))),
    maxAttempts: Math.max(1, Math.min(10, Math.round(log.maxAttempts || 3))),
    providerMessageId: log.providerMessageId?.slice(0, 200),
    errorReason: log.errorReason?.slice(0, 400),
    manualShareUrl: log.manualShareUrl?.slice(0, 2490),
    isTestData: log.isTestData,
    sentAt: log.sentAt?.slice(0, 64),
    deliveredAt: log.deliveredAt?.slice(0, 64),
  });
}

export async function saveMessageTemplateRecord(
  tpl: Omit<MessageTemplate, 'createdAt' | 'updatedAt'>,
  isExisting = false
): Promise<void> {
  const safeId = tpl.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  await upsertDocument(
    'messageTemplates',
    safeId,
    {
      ...tpl,
      id: safeId,
      name: tpl.name.slice(0, 140),
      body: tpl.body.slice(0, 2490),
    } as unknown as Record<string, unknown>,
    isExisting
  );
}

export async function upsertMessagingConsentRecord(
  consent: Omit<MessagingConsent, 'createdAt' | 'updatedAt'>
): Promise<void> {
  const safeId = (consent.id || consent.userId).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `messagingConsents/${safeId}`;
  try {
    const snap = await getDoc(doc(db, 'messagingConsents', safeId));
    const payload = stripUndefined({
      ...consent,
      smsOptIn: typeof consent.smsOptIn === 'boolean' ? consent.smsOptIn : true,
      id: safeId,
      userId: consent.userId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128),
      userName: consent.userName.slice(0, 120),
      optOutReason: consent.optOutReason?.slice(0, 300),
    } as unknown as Record<string, unknown>);
    delete payload.createdAt;
    delete payload.updatedAt;

    if (snap.exists()) {
      const existing = snap.data() as Record<string, unknown>;
      await updateDoc(doc(db, 'messagingConsents', safeId), {
        ...payload,
        ...(existing.createdAt !== undefined ? { createdAt: existing.createdAt } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'messagingConsents', safeId), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveMessageCampaignWithLogs(params: {
  campaign: Omit<MessageCampaign, 'createdAt' | 'updatedAt'>;
  logs: Array<Omit<MessageLogEntry, 'createdAt' | 'updatedAt'>>;
}): Promise<void> {
  const cleanCampaign = sanitizeMessagingCampaignDoc(params.campaign);
  const campaignId = String(cleanCampaign.id);
  try {
    await setDoc(doc(db, 'messageCampaigns', campaignId), {
      ...cleanCampaign,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (let i = 0; i < params.logs.length; i += 400) {
      const chunk = params.logs.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const entry of chunk) {
        const cleanLog = sanitizeMessagingLogDoc(entry);
        batch.set(doc(db, 'messageLogs', String(cleanLog.id)), {
          ...cleanLog,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `messageCampaigns/${campaignId}`);
  }
}

export async function updateMessageCampaignAndLogs(params: {
  campaignPatch: {
    id: string;
    queuedCount: number;
    sentCount: number;
    deliveredCount: number;
    failedCount: number;
    manualShareCount: number;
    blockedCount: number;
    skippedDuplicateCount: number;
    skippedOptOutCount: number;
  };
  logs: MessageLogEntry[];
}): Promise<void> {
  const campaignId = params.campaignPatch.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  try {
    await updateDoc(doc(db, 'messageCampaigns', campaignId), {
      queuedCount: Math.max(0, Math.round(params.campaignPatch.queuedCount)),
      sentCount: Math.max(0, Math.round(params.campaignPatch.sentCount)),
      deliveredCount: Math.max(0, Math.round(params.campaignPatch.deliveredCount)),
      failedCount: Math.max(0, Math.round(params.campaignPatch.failedCount)),
      manualShareCount: Math.max(0, Math.round(params.campaignPatch.manualShareCount)),
      blockedCount: Math.max(0, Math.round(params.campaignPatch.blockedCount)),
      skippedDuplicateCount: Math.max(0, Math.round(params.campaignPatch.skippedDuplicateCount)),
      skippedOptOutCount: Math.max(0, Math.round(params.campaignPatch.skippedOptOutCount)),
      updatedAt: serverTimestamp(),
    });

    for (let i = 0; i < params.logs.length; i += 400) {
      const chunk = params.logs.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const entry of chunk) {
        const logId = entry.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
        const patch = stripUndefined({
          status: entry.status,
          attempts: Math.max(0, Math.min(10, Math.round(entry.attempts || 0))),
          providerMessageId: entry.providerMessageId?.slice(0, 200),
          errorReason: entry.errorReason?.slice(0, 400),
          manualShareUrl: entry.manualShareUrl?.slice(0, 2490),
          sentAt: entry.sentAt?.slice(0, 64),
          deliveredAt: entry.deliveredAt?.slice(0, 64),
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'messageLogs', logId), patch);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `messageCampaigns/${campaignId}`);
  }
}

export async function markTeacherAttendanceRecord(
  record: Omit<TeacherAttendanceRecord, 'createdAt' | 'updatedAt'>
): Promise<void> {
  const safeId = record.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `teacherAttendance/${safeId}`;
  try {
    const snap = await getDoc(doc(db, 'teacherAttendance', safeId));
    const payload = stripUndefined({
      ...record,
      id: safeId,
      teacherName: record.teacherName.slice(0, 120),
      notes: record.notes?.slice(0, 400),
    } as unknown as Record<string, unknown>);
    delete payload.createdAt;
    delete payload.updatedAt;

    if (snap.exists()) {
      const existing = snap.data() as Record<string, unknown>;
      await updateDoc(doc(db, 'teacherAttendance', safeId), {
        ...payload,
        ...(existing.createdAt !== undefined ? { createdAt: existing.createdAt } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'teacherAttendance', safeId), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function buildInstituteBackupJson(state: PortalCollectionsState): string {
  const snapshot = {
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    institute: state.institute,
    collections: {
      batches: state.batches,
      enrollments: state.enrollments,
      attendance: state.attendance,
      teacherAttendance: state.teacherAttendance,
      notices: state.notices,
      fees: state.fees,
      materials: state.materials,
      examResults: state.examResults,
      timetable: state.timetable,
      onlineClasses: state.onlineClasses,
      tests: state.tests,
      performanceAssessments: state.performanceAssessments,
    },
  };
  return JSON.stringify(snapshot, null, 2);
}

export async function restoreInstituteBackupSnapshot(params: {
  jsonText: string;
}): Promise<{ restoredCount: number; summary: string }> {
  const parsed = JSON.parse(params.jsonText) as {
    collections?: Record<string, Array<Record<string, unknown>>>;
  };
  if (!parsed || typeof parsed !== 'object' || !parsed.collections) {
    throw new Error('Invalid backup JSON file: missing "collections" object.');
  }

  const allowedRestoreCollections = [
    'batches',
    'enrollments',
    'attendance',
    'teacherAttendance',
    'notices',
    'fees',
    'materials',
    'examResults',
    'timetable',
    'onlineClasses',
    'tests',
    'performanceAssessments',
  ] as const;

  const ops: Array<{ col: string; id: string; payload: Record<string, unknown> }> = [];
  for (const col of allowedRestoreCollections) {
    const arr = parsed.collections[col];
    if (!Array.isArray(arr)) continue;
    for (const raw of arr) {
      if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !raw.id.trim()) continue;
      const safeId = raw.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
      const clean = sanitizeCollectionWritePayload(col, { ...raw, id: safeId });
      ops.push({ col, id: safeId, payload: clean });
    }
  }

  let restoredCount = 0;
  for (let i = 0; i < ops.length; i += 350) {
    const chunk = ops.slice(i, i + 350);
    const batch = writeBatch(db);
    for (const item of chunk) {
      const ref = doc(db, item.col, item.id);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const existing = snap.data() as Record<string, unknown>;
        batch.set(ref, {
          ...item.payload,
          ...(existing.createdAt !== undefined
            ? { createdAt: existing.createdAt }
            : { createdAt: serverTimestamp() }),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          ...item.payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      restoredCount += 1;
    }
    await batch.commit();
  }

  return {
    restoredCount,
    summary: `Restored or verified ${restoredCount} records across institute collections without overwriting existing IDs unnecessarily.`,
  };
}





