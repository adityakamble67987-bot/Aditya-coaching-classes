import type { FeePaymentEntry, UserRole } from '../types/meridian';

export const INSTITUTE_ALLOWED_KEYS = new Set([
  'id',
  'name',
  'tagline',
  'address',
  'phone',
  'email',
  'website',
  'logoUrl',
  'subjectsCatalog',
  'currencyCode',
  'academicYear',
  'ownerId',
  'ownerEmail',
  'whatsappEnabled',
  'whatsappCloudConfigured',
  'whatsappTemplatePrefix',
  'whatsappPhoneNumberId',
  'smsProviderConfigured',
  'smsProviderName',
  'smsSenderId',
  'smsApiEndpoint',
  'overdueDailyLateFee',
  'autoAbsenceAlert',
  'autoFeeReminder',
  'twoFactorRequired',
  'sessionTimeoutMinutes',
  'instituteCode',
  'saasPlan',
  'maxStudents',
]);

export const USER_ALLOWED_KEYS = new Set([
  'uid',
  'email',
  'displayName',
  'phone',
  'role',
  'instituteId',
  'status',
  'linkedStudentIds',
  'assignedBatchIds',
  'enrolledBatchIds',
  'authorizedTeacherIds',
  'lastSyncedBatchId',
  'lastSyncedEnrollmentId',
  'gender',
  'avatarType',
  'photoURL',
  'parentPhone',
  'parentEmail',
  'relationship',
  'subjects',
  'rollNumber',
  'admissionId',
  'admissionSeq',
  'memberCode',
  'memberSeq',
  'course',
  'className',
  'address',
  'admissionDate',
  'otpVerified',
  'passwordSet',
  'accountActivated',
  'linkedProfileUid',
  'passwordResetRequestedAt',
  'invitationStatus',
  'invitationTokenId',
  'invitationSentAt',
  'invitationExpiresAt',
  'activatedAt',
  'notifyOnAbsence',
  'notifyOnNotices',
  'notifyOnFees',
  'whatsappNotifications',
  'smsNotifications',
  'twoFactorEnabled',
  'isTestAccount',
  'isTestData',
  'testLabel',
]);

export const INVITE_ALLOWED_KEYS = new Set([
  'id',
  'email',
  'displayName',
  'phone',
  'role',
  'instituteId',
  'linkedStudentIds',
  'batchIds',
  'subjects',
  'rollNumber',
  'admissionId',
  'memberCode',
  'memberSeq',
  'preCreatedUserId',
  'claimedUid',
  'course',
  'gender',
  'claimed',
  'invitationStatus',
  'invitationTokenId',
  'invitationSentAt',
  'invitationExpiresAt',
  'activatedAt',
  'revokedAt',
  'isTestAccount',
  'testLabel',
  'createdBy',
]);

export const FEE_ALLOWED_KEYS = new Set([
  'id',
  'instituteId',
  'studentId',
  'studentName',
  'studentCode',
  'studentPhone',
  'batchId',
  'batchName',
  'course',
  'admissionDate',
  'parentId',
  'parentName',
  'parentRelationship',
  'parentPhone',
  'parentContactLabel',
  'title',
  'amount',
  'discountAmount',
  'discountReason',
  'lateFee',
  'paidAmount',
  'currencyCode',
  'dueDate',
  'paidDate',
  'paymentMethod',
  'status',
  'receiptNo',
  'notes',
  'paymentHistory',
  'isTestData',
  'testLabel',
]);

export const ENROLLMENT_ALLOWED_KEYS = new Set([
  'id',
  'instituteId',
  'batchId',
  'studentId',
  'studentName',
  'parentId',
  'status',
  'enrolledAt',
  'isTestAccount',
  'testLabel',
]);

export const ATTENDANCE_ALLOWED_KEYS = new Set([
  'id',
  'instituteId',
  'batchId',
  'studentId',
  'studentName',
  'sessionDate',
  'status',
  'method',
  'markedBy',
  'markedByName',
  'notes',
]);

export const EXAM_RESULT_ALLOWED_KEYS = new Set([
  'id',
  'instituteId',
  'batchId',
  'studentId',
  'studentName',
  'examTitle',
  'subject',
  'examDate',
  'score',
  'maxScore',
  'grade',
  'rank',
  'remarks',
]);

export const ASSESSMENT_ALLOWED_KEYS = new Set([
  'id',
  'instituteId',
  'studentId',
  'studentName',
  'batchId',
  'subject',
  'term',
  'conceptMastery',
  'studyRegularity',
  'testAccuracy',
  'classParticipation',
  'overallGrade',
  'remarks',
  'assessedBy',
  'assessedByName',
]);

export const BATCH_ALLOWED_KEYS = new Set([
  'id',
  'instituteId',
  'name',
  'subject',
  'schedule',
  'room',
  'teacherId',
  'teacherName',
  'standard',
  'academicSession',
  'monthlyFee',
  'capacity',
  'status',
  'isTestAccount',
  'testLabel',
]);

export const PROGRESS_REMINDER_ALLOWED_KEYS = new Set([
  'id',
  'instituteId',
  'studentId',
  'studentName',
  'studentCode',
  'batchId',
  'batchName',
  'parentId',
  'parentName',
  'parentPhone',
  'studentPhone',
  'title',
  'reminderDate',
  'recurrence',
  'status',
  'lastTriggeredDate',
  'lastSharedAt',
  'notes',
  'createdBy',
  'createdByName',
  'isTestData',
]);

export const TEACHER_ATTENDANCE_ALLOWED_KEYS = new Set([
  'id',
  'instituteId',
  'teacherId',
  'teacherName',
  'date',
  'status',
  'checkInTime',
  'checkOutTime',
  'markedBy',
  'notes',
]);

export const NOTICE_ALLOWED_KEYS = new Set([
  'id',
  'instituteId',
  'title',
  'body',
  'audience',
  'priority',
  'authorId',
  'authorName',
  'whatsappDispatched',
]);

export const MATERIAL_ALLOWED_KEYS = new Set([
  'id',
  'instituteId',
  'batchId',
  'batchName',
  'title',
  'subject',
  'format',
  'summary',
  'resourceUrl',
  'uploadedBy',
  'uploadedByName',
]);

export const TIMETABLE_ALLOWED_KEYS = new Set([
  'id',
  'instituteId',
  'batchId',
  'subject',
  'dayOfWeek',
  'timeRange',
  'room',
  'teacherId',
  'teacherName',
]);

export const ONLINE_CLASS_ALLOWED_KEYS = new Set([
  'id',
  'instituteId',
  'batchId',
  'batchName',
  'title',
  'subject',
  'teacherId',
  'teacherName',
  'scheduledDate',
  'startTime',
  'durationMinutes',
  'meetingUrl',
  'platform',
  'status',
  'recordingUrl',
]);

export const EXAM_TEST_ALLOWED_KEYS = new Set([
  'id',
  'instituteId',
  'batchId',
  'batchName',
  'title',
  'subject',
  'scheduledDate',
  'startTime',
  'durationMinutes',
  'totalMarks',
  'status',
  'instructions',
  'questions',
  'createdBy',
  'createdByName',
]);

export const ANSWER_KEY_ALLOWED_KEYS = new Set([
  'id',
  'testId',
  'batchId',
  'published',
  'answers',
  'explanations',
]);

export const TEST_ATTEMPT_ALLOWED_KEYS = new Set([
  'id',
  'instituteId',
  'testId',
  'batchId',
  'studentId',
  'studentName',
  'answers',
  'status',
  'score',
  'maxScore',
  'percentage',
  'rank',
  'feedback',
  'startedAt',
  'submittedAt',
]);

export const NOTIFICATION_ALLOWED_KEYS = new Set([
  'id',
  'instituteId',
  'recipientUid',
  'recipientRole',
  'batchId',
  'category',
  'title',
  'message',
  'senderId',
  'senderName',
  'whatsappReady',
  'channel',
  'isTestAccount',
  'readBy',
]);

export const COMMUNICATION_ALLOWED_KEYS = new Set([
  'id',
  'instituteId',
  'senderId',
  'senderName',
  'senderRole',
  'recipientId',
  'recipientName',
  'recipientPhone',
  'studentId',
  'batchId',
  'channel',
  'deliveryStatus',
  'subject',
  'body',
  'isTestAccount',
  'read',
]);

export const AUDIT_LOG_ALLOWED_KEYS = new Set([
  'id',
  'instituteId',
  'actorId',
  'actorName',
  'actorRole',
  'action',
  'entityType',
  'entityId',
  'summary',
  'reason',
  'previousValue',
  'newValue',
]);

export const MESSAGE_TEMPLATE_ALLOWED_KEYS = new Set([
  'id',
  'instituteId',
  'name',
  'category',
  'channel',
  'whatsappTemplateName',
  'whatsappLanguage',
  'body',
  'variables',
  'approved',
  'isSystemDefault',
  'createdBy',
]);

export const MESSAGING_CONSENT_ALLOWED_KEYS = new Set([
  'id',
  'instituteId',
  'userId',
  'userName',
  'userRole',
  'phone',
  'whatsappOptIn',
  'smsOptIn',
  'feeAlerts',
  'optOutReason',
  'updatedBy',
]);

export const MESSAGE_CAMPAIGN_ALLOWED_KEYS = new Set([
  'id',
  'instituteId',
  'title',
  'category',
  'audience',
  'channel',
  'sourceId',
  'batchId',
  'batchName',
  'segment',
  'templateId',
  'createdBy',
  'createdByName',
  'createdByRole',
  'providerMode',
  'totalRecipients',
  'queuedCount',
  'sentCount',
  'deliveredCount',
  'failedCount',
  'manualShareCount',
  'blockedCount',
  'skippedDuplicateCount',
  'skippedOptOutCount',
  'isTestData',
]);

export const MESSAGE_LOG_ALLOWED_KEYS = new Set([
  'id',
  'instituteId',
  'campaignId',
  'dedupKey',
  'recipientId',
  'recipientName',
  'recipientRole',
  'recipientPhone',
  'studentId',
  'studentName',
  'batchId',
  'channel',
  'category',
  'subject',
  'body',
  'attachmentUrl',
  'attachmentType',
  'whatsappTemplateName',
  'status',
  'attempts',
  'maxAttempts',
  'providerMessageId',
  'errorReason',
  'manualShareUrl',
  'isTestData',
  'sentAt',
  'deliveredAt',
]);

const VALID_PAYMENT_METHODS = new Set<FeePaymentEntry['paymentMethod']>([
  'cash',
  'upi',
  'bank_transfer',
  'card',
  'cheque',
]);

const VALID_FEE_STATUSES = new Set(['pending', 'partial', 'paid', 'overdue']);
const VALID_ROLES = new Set<UserRole>(['owner', 'teacher', 'student', 'parent']);

export function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      clean[k] = v;
    }
  }
  return clean;
}

export function pickAllowedKeys(
  obj: Record<string, unknown>,
  allowedKeys: Set<string>
): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && allowedKeys.has(k)) {
      clean[k] = v;
    }
  }
  return clean;
}

export function sanitizeSafeId(raw: unknown, fallback = 'doc'): string {
  const base = typeof raw === 'string' && raw.trim() ? raw.trim() : fallback;
  const cleaned = base.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || fallback;
}

function clampString(val: unknown, maxLen: number): string | undefined {
  if (typeof val !== 'string') return undefined;
  return val.slice(0, maxLen);
}

function clampNumber(val: unknown, min: number, max: number): number | undefined {
  if (typeof val !== 'number' || !Number.isFinite(val)) return undefined;
  return Math.min(max, Math.max(min, val));
}

export function sanitizePaymentHistoryList(raw: unknown): Array<Record<string, unknown>> | undefined {
  if (!Array.isArray(raw)) return undefined;
  const items: Array<Record<string, unknown>> = [];
  for (const entry of raw.slice(0, 30)) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const method =
      typeof item.paymentMethod === 'string' &&
      VALID_PAYMENT_METHODS.has(item.paymentMethod as FeePaymentEntry['paymentMethod'])
        ? item.paymentMethod
        : 'upi';
    const amount = clampNumber(Number(item.amount), 0, 10000000);
    if (amount === undefined) continue;
    const paidDate =
      typeof item.paidDate === 'string' && item.paidDate.trim().length >= 4
        ? item.paidDate.trim().slice(0, 32)
        : new Date().toISOString().slice(0, 10);
    const receiptNo =
      typeof item.receiptNo === 'string' && item.receiptNo.trim().length >= 1
        ? item.receiptNo.trim().slice(0, 64)
        : `ACC-RCPT-${items.length + 1}`;
    const cleanedEntry: Record<string, unknown> = {
      id: sanitizeSafeId(item.id, `pay_${items.length + 1}`),
      amount,
      paidDate,
      paymentMethod: method,
      receiptNo,
    };
    if (typeof item.recordedBy === 'string' && item.recordedBy.trim()) {
      cleanedEntry.recordedBy = item.recordedBy.slice(0, 120);
    }
    if (typeof item.note === 'string' && item.note.trim()) {
      cleanedEntry.note = item.note.slice(0, 240);
    }
    if (typeof item.isTestData === 'boolean') {
      cleanedEntry.isTestData = item.isTestData;
    }
    items.push(cleanedEntry);
  }
  return items;
}

export function sanitizeFeeDocPayload(raw: Record<string, unknown>): Record<string, unknown> {
  const picked = pickAllowedKeys(raw, FEE_ALLOWED_KEYS);
  const id = sanitizeSafeId(picked.id, 'fee_doc');
  const studentId = sanitizeSafeId(picked.studentId, 'student');
  const batchId = sanitizeSafeId(picked.batchId, 'batch');
  const batchName =
    typeof picked.batchName === 'string' && picked.batchName.trim()
      ? picked.batchName.trim().slice(0, 120)
      : 'Batch';
  const title =
    typeof picked.title === 'string' && picked.title.trim()
      ? picked.title.trim().slice(0, 160)
      : 'Course Tuition Fee';
  const amount = clampNumber(Number(picked.amount ?? 0), 0, 10000000) ?? 0;
  const rawDueDate = typeof picked.dueDate === 'string' ? picked.dueDate.trim() : '';
  const dueDate = rawDueDate.length >= 8 ? rawDueDate.slice(0, 32) : new Date().toISOString().slice(0, 10);
  const status =
    typeof picked.status === 'string' && VALID_FEE_STATUSES.has(picked.status)
      ? picked.status
      : 'pending';

  const result: Record<string, unknown> = {
    ...picked,
    id,
    studentId,
    batchId,
    batchName,
    title,
    amount,
    dueDate,
    status,
  };

  const strCaps: Array<[string, number]> = [
    ['instituteId', 128],
    ['studentName', 120],
    ['studentCode', 40],
    ['studentPhone', 40],
    ['course', 120],
    ['admissionDate', 32],
    ['parentId', 128],
    ['parentName', 120],
    ['parentRelationship', 40],
    ['parentPhone', 40],
    ['parentContactLabel', 80],
    ['discountReason', 200],
    ['currencyCode', 8],
    ['paidDate', 32],
    ['receiptNo', 64],
    ['notes', 400],
    ['testLabel', 40],
  ];
  for (const [key, maxLen] of strCaps) {
    if (key in result) {
      const capped = clampString(result[key], maxLen);
      if (capped === undefined) {
        delete result[key];
      } else {
        result[key] = capped;
      }
    }
  }

  for (const numKey of ['discountAmount', 'lateFee', 'paidAmount'] as const) {
    if (numKey in result) {
      const n = clampNumber(Number(result[numKey]), 0, 10000000);
      if (n === undefined) {
        delete result[numKey];
      } else {
        result[numKey] = n;
      }
    }
  }

  if ('paymentMethod' in result) {
    if (
      typeof result.paymentMethod !== 'string' ||
      !VALID_PAYMENT_METHODS.has(result.paymentMethod as FeePaymentEntry['paymentMethod'])
    ) {
      delete result.paymentMethod;
    }
  }

  if ('paymentHistory' in result) {
    const cleanHistory = sanitizePaymentHistoryList(result.paymentHistory);
    if (cleanHistory === undefined) {
      delete result.paymentHistory;
    } else {
      result.paymentHistory = cleanHistory;
    }
  }

  return stripUndefined(result);
}

const VALID_USER_STATUSES = new Set(['active', 'pending_verification', 'inactive', 'suspended']);
const VALID_INVITATION_STATUSES = new Set(['pending', 'sent', 'activated', 'revoked']);
const VALID_USER_GENDERS = new Set(['boy', 'girl', 'other']);
const VALID_AVATAR_TYPES = new Set(['boy', 'girl', 'teacher', 'parent', 'owner', 'custom']);
const SAFE_PHOTO_URL_REGEX = /^(https:\/\/.*|data:image\/(jpeg|png|webp);base64,.*)$/;

export const HOMEWORK_ALLOWED_KEYS = new Set([
  'id',
  'instituteId',
  'batchId',
  'batchName',
  'subject',
  'title',
  'description',
  'assignedDate',
  'dueDate',
  'attachmentUrl',
  'assignedBy',
  'assignedByName',
  'status',
]);

const USER_STRING_CAPS: Array<[string, number]> = [
  ['instituteId', 128],
  ['lastSyncedBatchId', 128],
  ['lastSyncedEnrollmentId', 128],
  ['parentPhone', 40],
  ['parentEmail', 160],
  ['relationship', 40],
  ['rollNumber', 40],
  ['admissionId', 32],
  ['memberCode', 32],
  ['course', 120],
  ['className', 60],
  ['address', 240],
  ['admissionDate', 32],
  ['linkedProfileUid', 128],
  ['passwordResetRequestedAt', 64],
  ['invitationTokenId', 64],
  ['invitationSentAt', 64],
  ['invitationExpiresAt', 64],
  ['activatedAt', 64],
  ['testLabel', 40],
];

const USER_BOOL_KEYS = [
  'otpVerified',
  'passwordSet',
  'accountActivated',
  'notifyOnFees',
  'whatsappNotifications',
  'smsNotifications',
  'twoFactorEnabled',
  'isTestAccount',
  'isTestData',
] as const;

const USER_LIST_CAPS: Array<[string, number]> = [
  ['linkedStudentIds', 20],
  ['assignedBatchIds', 50],
  ['enrolledBatchIds', 50],
  ['authorizedTeacherIds', 50],
  ['subjects', 20],
];

function sanitizeUserOptionalFields(target: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...target };

  for (const [key, maxLen] of USER_STRING_CAPS) {
    if (!(key in out)) continue;
    const capped = clampString(out[key], maxLen);
    if (capped === undefined) {
      delete out[key];
    } else {
      out[key] = capped;
    }
  }

  for (const numKey of ['admissionSeq', 'memberSeq'] as const) {
    if (!(numKey in out)) continue;
    const rawVal = out[numKey];
    const numeric = typeof rawVal === 'number' ? rawVal : Number(rawVal);
    if (rawVal === null || rawVal === '' || typeof rawVal === 'boolean' || !Number.isFinite(numeric)) {
      delete out[numKey];
    } else {
      out[numKey] = Math.min(1000000, Math.max(0, numeric));
    }
  }

  for (const boolKey of USER_BOOL_KEYS) {
    if (!(boolKey in out)) continue;
    if (typeof out[boolKey] !== 'boolean') {
      delete out[boolKey];
    }
  }

  if ('status' in out) {
    if (typeof out.status !== 'string' || !VALID_USER_STATUSES.has(out.status)) {
      delete out.status;
    }
  }

  if ('invitationStatus' in out) {
    if (
      typeof out.invitationStatus !== 'string' ||
      !VALID_INVITATION_STATUSES.has(out.invitationStatus)
    ) {
      delete out.invitationStatus;
    }
  }

  if ('gender' in out) {
    if (typeof out.gender !== 'string' || !VALID_USER_GENDERS.has(out.gender)) {
      delete out.gender;
    }
  }

  if ('avatarType' in out) {
    if (typeof out.avatarType !== 'string' || !VALID_AVATAR_TYPES.has(out.avatarType)) {
      delete out.avatarType;
    }
  }

  if ('photoURL' in out) {
    const rawPhoto = out.photoURL;
    if (
      typeof rawPhoto !== 'string' ||
      rawPhoto.length > 45000 ||
      (rawPhoto.trim() !== '' && !SAFE_PHOTO_URL_REGEX.test(rawPhoto.trim()))
    ) {
      delete out.photoURL;
    } else {
      out.photoURL = rawPhoto.trim();
    }
  }

  for (const [listKey, maxItems] of USER_LIST_CAPS) {
    if (!(listKey in out)) continue;
    const val = out[listKey];
    if (!Array.isArray(val)) {
      delete out[listKey];
    } else {
      out[listKey] = val.filter((item): item is string => typeof item === 'string').slice(0, maxItems);
    }
  }

  return out;
}

export function sanitizeUserPatch(raw: Record<string, unknown>): Record<string, unknown> {
  const picked = pickAllowedKeys(raw, USER_ALLOWED_KEYS);
  delete picked.uid;
  const out = sanitizeUserOptionalFields(picked);

  if ('email' in out) {
    if (typeof out.email !== 'string' || out.email.trim().length < 3) {
      delete out.email;
    } else {
      out.email = out.email.trim().slice(0, 160);
    }
  }
  if ('displayName' in out) {
    if (typeof out.displayName !== 'string' || out.displayName.trim().length < 1) {
      delete out.displayName;
    } else {
      out.displayName = out.displayName.trim().slice(0, 120);
    }
  }
  if ('phone' in out) {
    if (typeof out.phone !== 'string') {
      delete out.phone;
    } else {
      out.phone = out.phone.slice(0, 40);
    }
  }
  if ('role' in out) {
    if (typeof out.role !== 'string' || !VALID_ROLES.has(out.role as UserRole)) {
      delete out.role;
    }
  }
  for (const reqBool of ['notifyOnAbsence', 'notifyOnNotices'] as const) {
    if (reqBool in out && typeof out[reqBool] !== 'boolean') {
      delete out[reqBool];
    }
  }

  return stripUndefined(out);
}

export function sanitizeUserDocPayload(raw: Record<string, unknown>): Record<string, unknown> {
  const picked = sanitizeUserOptionalFields(pickAllowedKeys(raw, USER_ALLOWED_KEYS));
  const uid = sanitizeSafeId(picked.uid, 'user');
  const email =
    typeof picked.email === 'string' && picked.email.trim().length >= 3
      ? picked.email.trim().slice(0, 160)
      : `${uid.toLowerCase()}@adityacoaching.in`;
  const displayName =
    typeof picked.displayName === 'string' && picked.displayName.trim()
      ? picked.displayName.trim().slice(0, 120)
      : 'Member';
  const phone = typeof picked.phone === 'string' ? picked.phone.slice(0, 40) : '';
  const role =
    typeof picked.role === 'string' && VALID_ROLES.has(picked.role as UserRole)
      ? picked.role
      : 'student';

  return stripUndefined({
    ...picked,
    uid,
    email,
    displayName,
    phone,
    role,
    notifyOnAbsence: typeof picked.notifyOnAbsence === 'boolean' ? picked.notifyOnAbsence : true,
    notifyOnNotices: typeof picked.notifyOnNotices === 'boolean' ? picked.notifyOnNotices : true,
  });
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export function needsUserSchemaRepair(existing: Record<string, unknown>): boolean {
  if (hasLegacyKeysOutsideAllowlist(existing, USER_ALLOWED_KEYS)) return true;

  if (typeof existing.uid !== 'string' || !VALID_ID_REGEX.test(existing.uid)) return true;
  if (typeof existing.email !== 'string' || existing.email.length < 3 || existing.email.length > 160) return true;
  if (typeof existing.displayName !== 'string' || existing.displayName.length < 1 || existing.displayName.length > 120) return true;
  if (typeof existing.phone !== 'string' || existing.phone.length > 40) return true;
  if (typeof existing.role !== 'string' || !VALID_ROLES.has(existing.role as UserRole)) return true;
  if (typeof existing.notifyOnAbsence !== 'boolean') return true;
  if (typeof existing.notifyOnNotices !== 'boolean') return true;

  for (const [key, maxLen] of USER_STRING_CAPS) {
    if (key in existing && (typeof existing[key] !== 'string' || (existing[key] as string).length > maxLen)) {
      return true;
    }
  }
  for (const numKey of ['admissionSeq', 'memberSeq'] as const) {
    if (numKey in existing) {
      const val = existing[numKey];
      if (typeof val !== 'number' || !Number.isFinite(val) || val < 0 || val > 1000000) return true;
    }
  }
  for (const boolKey of USER_BOOL_KEYS) {
    if (boolKey in existing && typeof existing[boolKey] !== 'boolean') return true;
  }
  if ('status' in existing && (typeof existing.status !== 'string' || !VALID_USER_STATUSES.has(existing.status))) {
    return true;
  }
  if (
    'invitationStatus' in existing &&
    (typeof existing.invitationStatus !== 'string' || !VALID_INVITATION_STATUSES.has(existing.invitationStatus))
  ) {
    return true;
  }
  if ('gender' in existing && (typeof existing.gender !== 'string' || !VALID_USER_GENDERS.has(existing.gender))) {
    return true;
  }
  if (
    'avatarType' in existing &&
    (typeof existing.avatarType !== 'string' || !VALID_AVATAR_TYPES.has(existing.avatarType))
  ) {
    return true;
  }
  if (
    'photoURL' in existing &&
    (typeof existing.photoURL !== 'string' ||
      existing.photoURL.length > 45000 ||
      (existing.photoURL !== '' && !SAFE_PHOTO_URL_REGEX.test(existing.photoURL)))
  ) {
    return true;
  }
  for (const [listKey, maxItems] of USER_LIST_CAPS) {
    if (listKey in existing) {
      const val = existing[listKey];
      if (
        !Array.isArray(val) ||
        val.length > maxItems ||
        (val.length > 0 && typeof val[0] !== 'string')
      ) {
        return true;
      }
    }
  }

  return false;
}

export function sanitizeCollectionWritePayload(
  collectionName: string,
  raw: Record<string, unknown>
): Record<string, unknown> {
  const clean = stripUndefined(raw);
  delete clean.createdAt;
  delete clean.updatedAt;

  switch (collectionName) {
    case 'fees':
      return sanitizeFeeDocPayload(clean);
    case 'users':
      return sanitizeUserDocPayload(clean);
    case 'invites':
      return pickAllowedKeys(clean, INVITE_ALLOWED_KEYS);
    case 'enrollments':
      return pickAllowedKeys(clean, ENROLLMENT_ALLOWED_KEYS);
    case 'attendance':
      return pickAllowedKeys(clean, ATTENDANCE_ALLOWED_KEYS);
    case 'examResults':
      return pickAllowedKeys(clean, EXAM_RESULT_ALLOWED_KEYS);
    case 'performanceAssessments':
      return pickAllowedKeys(clean, ASSESSMENT_ALLOWED_KEYS);
    case 'batches':
      return pickAllowedKeys(clean, BATCH_ALLOWED_KEYS);
    case 'progressReminders':
      return pickAllowedKeys(clean, PROGRESS_REMINDER_ALLOWED_KEYS);
    case 'teacherAttendance':
      return pickAllowedKeys(clean, TEACHER_ATTENDANCE_ALLOWED_KEYS);
    case 'notices':
      return pickAllowedKeys(clean, NOTICE_ALLOWED_KEYS);
    case 'materials':
      return pickAllowedKeys(clean, MATERIAL_ALLOWED_KEYS);
    case 'homework':
      return pickAllowedKeys(clean, HOMEWORK_ALLOWED_KEYS);
    case 'timetable':
      return pickAllowedKeys(clean, TIMETABLE_ALLOWED_KEYS);
    case 'onlineClasses':
      return pickAllowedKeys(clean, ONLINE_CLASS_ALLOWED_KEYS);
    case 'tests':
      return pickAllowedKeys(clean, EXAM_TEST_ALLOWED_KEYS);
    case 'testAnswerKeys':
      return pickAllowedKeys(clean, ANSWER_KEY_ALLOWED_KEYS);
    case 'testAttempts':
      return pickAllowedKeys(clean, TEST_ATTEMPT_ALLOWED_KEYS);
    case 'notifications':
      return pickAllowedKeys(clean, NOTIFICATION_ALLOWED_KEYS);
    case 'communications':
      return pickAllowedKeys(clean, COMMUNICATION_ALLOWED_KEYS);
    case 'auditLogs':
      return pickAllowedKeys(clean, AUDIT_LOG_ALLOWED_KEYS);
    case 'messageTemplates':
      return pickAllowedKeys(clean, MESSAGE_TEMPLATE_ALLOWED_KEYS);
    case 'messagingConsents':
      return pickAllowedKeys(clean, MESSAGING_CONSENT_ALLOWED_KEYS);
    case 'messageCampaigns':
      return pickAllowedKeys(clean, MESSAGE_CAMPAIGN_ALLOWED_KEYS);
    case 'messageLogs':
      return pickAllowedKeys(clean, MESSAGE_LOG_ALLOWED_KEYS);
    case 'institutes':
      return pickAllowedKeys(clean, INSTITUTE_ALLOWED_KEYS);
    default:
      return clean;
  }
}

export function hasLegacyKeysOutsideAllowlist(
  raw: Record<string, unknown>,
  allowedKeys: Set<string>
): boolean {
  return Object.keys(raw).some(
    (k) => k !== 'createdAt' && k !== 'updatedAt' && !allowedKeys.has(k)
  );
}
