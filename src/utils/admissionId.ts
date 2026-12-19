import type { RoleInvite, UserProfile } from '../types/meridian';

export const ADMISSION_ID_PREFIX = 'ACC2026';
export const DUMMY_TEST_ADMISSION_COUNT = 12;

export const DUMMY_TEST_ADMISSION_IDS = Array.from(
  { length: DUMMY_TEST_ADMISSION_COUNT },
  (_, idx) => `${ADMISSION_ID_PREFIX}${String(idx + 1).padStart(3, '0')}`
);

export function formatAdmissionId(seq: number): string {
  const safeSeq = Math.max(1, Math.floor(seq));
  return `${ADMISSION_ID_PREFIX}${String(safeSeq).padStart(3, '0')}`;
}

export function parseAdmissionSequence(rawId?: string | null): number | null {
  if (!rawId) return null;
  const cleaned = rawId.trim().toUpperCase().replace(/[\s_-]/g, '');
  const match = cleaned.match(/^ACC2026(\d{3,5})$/);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) && num >= 1 ? num : null;
}

export function normalizeIndianPhone(phone?: string | null): string {
  if (!phone) return '';
  const digits = phone.replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.length === 10) return digits;
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function buildStudentInternalEmail(admissionId: string): string {
  return `${admissionId.trim().toLowerCase()}@students.adityacoaching.in`;
}

export function resolveStudentAdmissionId(user: Pick<UserProfile, 'admissionId' | 'rollNumber'>): string {
  return (user.admissionId || user.rollNumber || '').trim();
}

export function generateNextAdmissionId(params: {
  existingUsers: Array<Pick<UserProfile, 'admissionId' | 'rollNumber' | 'admissionSeq' | 'isTestAccount' | 'isTestData'>>;
  existingInvites?: Array<Pick<RoleInvite, 'admissionId' | 'rollNumber'>>;
}): { admissionId: string; seq: number } {
  const { existingUsers, existingInvites = [] } = params;
  const usedIds = new Set<string>(DUMMY_TEST_ADMISSION_IDS);
  // Reserve 001..010 for the 10 official TEST / DUMMY student accounts so real admissions start sequentially at ACC2026011+
  let maxSeq = DUMMY_TEST_ADMISSION_COUNT;

  const inspect = (raw?: string | null, explicitSeq?: number) => {
    if (typeof explicitSeq === 'number' && Number.isFinite(explicitSeq) && explicitSeq > maxSeq) {
      maxSeq = Math.floor(explicitSeq);
    }
    if (!raw) return;
    const upper = raw.trim().toUpperCase();
    usedIds.add(upper);
    const parsed = parseAdmissionSequence(upper);
    if (parsed !== null && parsed > maxSeq) {
      maxSeq = parsed;
    }
  };

  for (const u of existingUsers) {
    inspect(u.admissionId, u.admissionSeq);
    inspect(u.rollNumber);
  }
  for (const inv of existingInvites) {
    inspect(inv.admissionId);
    inspect(inv.rollNumber);
  }

  let candidateSeq = maxSeq + 1;
  let candidateId = formatAdmissionId(candidateSeq);
  while (usedIds.has(candidateId)) {
    candidateSeq += 1;
    candidateId = formatAdmissionId(candidateSeq);
  }

  return { admissionId: candidateId, seq: candidateSeq };
}

/**
 * Generates student WhatsApp onboarding instructions.
 * SECURITY: Never includes passwords or raw OTP secrets inside WhatsApp instruction templates.
 */
export function buildAdmissionWhatsAppInstructions(params: {
  instituteName: string;
  studentName: string;
  admissionId: string;
  registeredMobile: string;
  batchName?: string;
  appUrl?: string;
}): string {
  const { instituteName, studentName, admissionId, registeredMobile, batchName, appUrl } = params;
  const cleanPhone = normalizeIndianPhone(registeredMobile);
  const mobileLabel = cleanPhone ? `+91 ${cleanPhone}` : registeredMobile;

  return [
    `*${instituteName} — Student Admission & Login Guide*`,
    `Student Name: ${studentName}`,
    `Admission ID: ${admissionId}`,
    ...(batchName ? [`Batch: ${batchName}`] : []),
    `Registered Mobile: ${mobileLabel}`,
    ``,
    `How to activate & sign in:`,
    `1. Open ${appUrl || 'the Student Portal'} and choose *Student Login*.`,
    `2. Enter your registered mobile number (${mobileLabel}).`,
    `3. Verify your account using One-Time OTP verification on first sign-in.`,
    `4. Create your own secure password after OTP verification.`,
    ``,
    `Note: For your security, passwords are created only by you and never sent over WhatsApp.`,
  ].join('\n');
}

export const TEACHER_ID_PREFIX = 'TCH2026';
export const PARENT_ID_PREFIX = 'PAR2026';

export function formatTeacherId(seq: number): string {
  const safeSeq = Math.max(1, Math.floor(seq));
  return `${TEACHER_ID_PREFIX}${String(safeSeq).padStart(3, '0')}`;
}

export function parseTeacherSequence(rawId?: string | null): number | null {
  if (!rawId) return null;
  const cleaned = rawId.trim().toUpperCase().replace(/[\s_-]/g, '');
  const match = cleaned.match(/^TCH2026(\d{3,5})$/);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) && num >= 1 ? num : null;
}

export function formatParentId(seq: number): string {
  const safeSeq = Math.max(1, Math.floor(seq));
  return `${PARENT_ID_PREFIX}${String(safeSeq).padStart(3, '0')}`;
}

export function parseParentSequence(rawId?: string | null): number | null {
  if (!rawId) return null;
  const cleaned = rawId.trim().toUpperCase().replace(/[\s_-]/g, '');
  const match = cleaned.match(/^PAR2026(\d{3,5})$/);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) && num >= 1 ? num : null;
}

export function buildTeacherInternalEmail(teacherId: string): string {
  return `${teacherId.trim().toLowerCase()}@staff.adityacoaching.in`;
}

export function buildParentInternalEmail(parentId: string): string {
  return `${parentId.trim().toLowerCase()}@parents.adityacoaching.in`;
}

export function resolveUserMemberCode(
  user: Pick<UserProfile, 'role' | 'memberCode' | 'admissionId' | 'rollNumber'>
): string {
  if (user.memberCode && user.memberCode.trim()) return user.memberCode.trim().toUpperCase();
  if (user.role === 'student') return resolveStudentAdmissionId(user);
  return '';
}

export function generateNextTeacherId(params: {
  existingUsers: Array<Pick<UserProfile, 'role' | 'memberCode' | 'memberSeq'>>;
  existingInvites?: Array<Pick<RoleInvite, 'role' | 'memberCode' | 'memberSeq'>>;
}): { teacherId: string; seq: number } {
  const { existingUsers, existingInvites = [] } = params;
  const usedIds = new Set<string>();
  let maxSeq = 0;

  const inspect = (raw?: string | null, explicitSeq?: number) => {
    if (typeof explicitSeq === 'number' && Number.isFinite(explicitSeq) && explicitSeq > maxSeq) {
      maxSeq = Math.floor(explicitSeq);
    }
    if (!raw) return;
    const upper = raw.trim().toUpperCase();
    usedIds.add(upper);
    const parsed = parseTeacherSequence(upper);
    if (parsed !== null && parsed > maxSeq) {
      maxSeq = parsed;
    }
  };

  for (const u of existingUsers) {
    if (u.role === 'teacher') inspect(u.memberCode, u.memberSeq);
  }
  for (const inv of existingInvites) {
    if (inv.role === 'teacher') inspect(inv.memberCode, inv.memberSeq);
  }

  let candidateSeq = maxSeq + 1;
  let candidateId = formatTeacherId(candidateSeq);
  while (usedIds.has(candidateId)) {
    candidateSeq += 1;
    candidateId = formatTeacherId(candidateSeq);
  }
  return { teacherId: candidateId, seq: candidateSeq };
}

export function generateNextParentId(params: {
  existingUsers: Array<Pick<UserProfile, 'role' | 'memberCode' | 'memberSeq'>>;
  existingInvites?: Array<Pick<RoleInvite, 'role' | 'memberCode' | 'memberSeq'>>;
}): { parentId: string; seq: number } {
  const { existingUsers, existingInvites = [] } = params;
  const usedIds = new Set<string>();
  let maxSeq = 0;

  const inspect = (raw?: string | null, explicitSeq?: number) => {
    if (typeof explicitSeq === 'number' && Number.isFinite(explicitSeq) && explicitSeq > maxSeq) {
      maxSeq = Math.floor(explicitSeq);
    }
    if (!raw) return;
    const upper = raw.trim().toUpperCase();
    usedIds.add(upper);
    const parsed = parseParentSequence(upper);
    if (parsed !== null && parsed > maxSeq) {
      maxSeq = parsed;
    }
  };

  for (const u of existingUsers) {
    if (u.role === 'parent') inspect(u.memberCode, u.memberSeq);
  }
  for (const inv of existingInvites) {
    if (inv.role === 'parent') inspect(inv.memberCode, inv.memberSeq);
  }

  let candidateSeq = maxSeq + 1;
  let candidateId = formatParentId(candidateSeq);
  while (usedIds.has(candidateId)) {
    candidateSeq += 1;
    candidateId = formatParentId(candidateSeq);
  }
  return { parentId: candidateId, seq: candidateSeq };
}

export function findDuplicateMemberConflict(params: {
  phone?: string;
  email?: string;
  existingUsers: UserProfile[];
  existingInvites?: RoleInvite[];
  excludeUid?: string;
}): string | null {
  const cleanPhone = normalizeIndianPhone(params.phone);
  const cleanEmail = params.email?.trim().toLowerCase() || '';

  for (const u of params.existingUsers) {
    if (u.isTestAccount || u.isTestData) continue;
    if (params.excludeUid && u.uid === params.excludeUid) continue;
    if (cleanPhone.length === 10 && normalizeIndianPhone(u.phone) === cleanPhone) {
      const code = resolveUserMemberCode(u);
      return `Mobile number +91 ${cleanPhone} is already registered to ${u.displayName}${code ? ` (${code})` : ''}.`;
    }
    if (cleanEmail && u.email?.trim().toLowerCase() === cleanEmail) {
      return `Email ${cleanEmail} is already linked to ${u.displayName}.`;
    }
  }

  for (const inv of params.existingInvites || []) {
    if (inv.isTestAccount) continue;
    if (cleanPhone.length === 10 && normalizeIndianPhone(inv.phone) === cleanPhone) {
      return `Mobile number +91 ${cleanPhone} already has an account invitation for ${inv.displayName}.`;
    }
    if (cleanEmail && inv.email?.trim().toLowerCase() === cleanEmail) {
      return `Email ${cleanEmail} already has an account invitation for ${inv.displayName}.`;
    }
  }

  return null;
}

export function buildInvitationPortalUrl(origin: string, token: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/?invite=${encodeURIComponent(token)}`;
}

/**
 * Generates role-locked individual WhatsApp invitation message for Student, Teacher, or Parent.
 * SECURITY: Never includes passwords or OTP codes.
 */
export function buildRoleWhatsAppInvitationMessage(params: {
  role: 'student' | 'teacher' | 'parent';
  instituteName: string;
  recipientName: string;
  memberCode: string;
  registeredMobile: string;
  inviteUrl: string;
  batchName?: string;
  linkedChildrenLabels?: string[];
}): string {
  const {
    role,
    instituteName,
    recipientName,
    memberCode,
    registeredMobile,
    inviteUrl,
    batchName,
    linkedChildrenLabels = [],
  } = params;

  const cleanPhone = normalizeIndianPhone(registeredMobile);
  const mobileLabel = cleanPhone ? `+91 ${cleanPhone}` : registeredMobile;

  if (role === 'teacher') {
    return [
      `*${instituteName} — Teacher Portal Invitation*`,
      `Teacher Name: ${recipientName}`,
      `Teacher ID: ${memberCode}`,
      `Registered Mobile: ${mobileLabel}`,
      `Teacher Portal Login Link: ${inviteUrl}`,
      ``,
      `First-Time Login Instructions:`,
      `1. Open your exclusive Teacher Portal link above.`,
      `2. Enter your registered mobile number (${mobileLabel}) or Teacher ID (${memberCode}).`,
      `3. Complete One-Time OTP verification and create your own secure password.`,
      ``,
      `Note: This link opens only your Teacher Portal. Keep your OTP and password private.`,
    ].join('\n');
  }

  if (role === 'parent') {
    return [
      `*${instituteName} — Parent Portal Invitation*`,
      `Parent Name: ${recipientName}`,
      `Parent ID: ${memberCode}`,
      `Registered Mobile: ${mobileLabel}`,
      ...(linkedChildrenLabels.length > 0
        ? [`Linked Student${linkedChildrenLabels.length > 1 ? 's' : ''}: ${linkedChildrenLabels.join(', ')}`]
        : []),
      `Parent Portal Login Link: ${inviteUrl}`,
      ``,
      `First-Time Login Instructions:`,
      `1. Open your exclusive Parent Portal link above.`,
      `2. Enter your registered mobile number (${mobileLabel}) or Parent ID (${memberCode}).`,
      `3. Complete One-Time OTP verification and create your own secure password to track attendance, fees, and progress.`,
      ``,
      `Note: Never share your OTP or password with anyone.`,
    ].join('\n');
  }

  return [
    `*${instituteName} — Student Portal Invitation*`,
    `Student Name: ${recipientName}`,
    `Admission ID: ${memberCode}`,
    ...(batchName ? [`Batch: ${batchName}`] : []),
    `Registered Mobile: ${mobileLabel}`,
    `Student Portal Login Link: ${inviteUrl}`,
    ``,
    `First-Time Login Instructions:`,
    `1. Open your exclusive Student Portal link above.`,
    `2. Enter your registered mobile number (${mobileLabel}) or Admission ID (${memberCode}).`,
    `3. Verify your account with One-Time OTP on first login and set your own secure password.`,
    ``,
    `Note: For your security, passwords are created only by you and never sent over WhatsApp.`,
  ].join('\n');
}

