import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export type AuthMemberRole = 'student' | 'teacher' | 'parent';
export type AccountLifecycleStatus = 'active' | 'pending_verification' | 'inactive' | 'suspended';
export type InvitationLifecycleStatus = 'pending' | 'sent' | 'activated' | 'revoked';
export type OtpPurpose = 'first_login' | 'forgot_password';

export interface RoleAuthAccountRecord {
  uid: string;
  role: AuthMemberRole;
  memberCode: string;
  admissionId?: string;
  email: string;
  phone: string;
  displayName: string;
  status: AccountLifecycleStatus;
  isTestData: boolean;
  linkedStudentIds?: string[];
  linkedStudentNames?: string[];
  otpVerified: boolean;
  passwordSet: boolean;
  passwordHash?: string;
  activeOtpHash?: string;
  activeOtpPurpose?: OtpPurpose;
  activeOtpExpiresAt?: number;
  activeOtpAttempts: number;
  lastOtpRequestedAt?: number;
  pendingRelayOtp?: string;
  invitationStatus: InvitationLifecycleStatus;
  invitationTokenId?: string;
  invitationSentAt?: string;
  invitationExpiresAt?: string;
  activatedAt?: string;
  revokedAt?: string;
  updatedAt: string;
}

export interface RoleInvitationTokenRecord {
  tokenId: string;
  tokenHash: string;
  uid: string;
  role: AuthMemberRole;
  memberCode: string;
  status: InvitationLifecycleStatus;
  createdAt: string;
  expiresAt: number;
  sentAt?: string;
  consumedAt?: string;
  revokedAt?: string;
}

export interface RoleAuthRegistryStore {
  hmacSecret: string;
  ownerUids: string[];
  accounts: Record<string, RoleAuthAccountRecord>;
  invitations: Record<string, RoleInvitationTokenRecord>; // keyed by tokenHash
}

export interface SyncRoleAccountInput {
  uid?: string;
  role?: string;
  memberCode?: string;
  admissionId?: string;
  email?: string;
  phone?: string;
  displayName?: string;
  status?: AccountLifecycleStatus;
  isTestData?: boolean;
  linkedStudentIds?: string[];
  linkedStudentNames?: string[];
  otpVerified?: boolean;
  passwordSet?: boolean;
  invitationStatus?: InvitationLifecycleStatus;
}

export interface ResolvedInvitationView {
  valid: boolean;
  tokenId?: string;
  uid?: string;
  role?: AuthMemberRole;
  memberCode?: string;
  displayName?: string;
  maskedPhone?: string;
  linkedStudentNames?: string[];
  invitationStatus?: InvitationLifecycleStatus | 'expired';
  canActivate?: boolean;
  alreadyActivated?: boolean;
  expired?: boolean;
  revoked?: boolean;
  inactive?: boolean;
  expiresAt?: string;
  error?: string;
}

export const DEFAULT_ROLE_AUTH_REGISTRY_FILE = path.join(
  os.tmpdir(),
  'acc-role-auth-registry.json'
);
export const LEGACY_STUDENT_AUTH_REGISTRY_FILE = path.join(
  os.tmpdir(),
  'acc-student-auth-registry.json'
);

export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_COOLDOWN_MS = 30 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const RESERVED_OWNER_EMAILS = new Set([
  'ak7378364461@gmail.com',
  '2018adityakamble@gmail.com',
]);
export const RESERVED_OWNER_PHONES = new Set(['7840949945']);

export function isReservedOwnerIdentifier(rawIdentifier: string, countryCode?: string): boolean {
  const trimmed = String(rawIdentifier || '').trim();
  if (!trimmed) return false;
  if (RESERVED_OWNER_EMAILS.has(trimmed.toLowerCase())) return true;
  const normalizedCc = countryCode ? normalizePhoneWithCountryCode(trimmed, countryCode) : null;
  const phone10 =
    normalizedCc?.valid && normalizedCc.digits10.length === 10
      ? normalizedCc.digits10
      : normalizePhone10(trimmed);
  if (phone10.length === 10 && RESERVED_OWNER_PHONES.has(phone10)) return true;
  return false;
}

export function normalizePhone10(phone?: string): string {
  if (!phone) return '';
  const digits = phone.replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.length === 10) return digits;
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function normalizePhoneWithCountryCode(
  phone?: string,
  countryCode = '+91'
): {
  valid: boolean;
  e164: string;
  digits10: string;
  countryDigits: string;
  error?: string;
} {
  const raw = String(phone || '').trim();
  const cleanCode = String(countryCode || '+91').replace(/[^\d]/g, '') || '91';
  if (!raw) {
    return {
      valid: false,
      e164: '',
      digits10: '',
      countryDigits: cleanCode,
      error: 'Enter your registered mobile number.',
    };
  }

  let digits = raw.replace(/[^\d]/g, '');
  if (raw.startsWith('+') && digits.length >= 11) {
    // Explicit E.164 entered directly
    if (digits.length > 15) {
      return {
        valid: false,
        e164: '',
        digits10: '',
        countryDigits: cleanCode,
        error: 'Mobile number with country code cannot exceed 15 digits.',
      };
    }
    const digits10 =
      digits.startsWith('91') && digits.length === 12 ? digits.slice(2) : digits.slice(-10);
    return {
      valid: true,
      e164: `+${digits}`,
      digits10,
      countryDigits: digits.startsWith(cleanCode) ? cleanCode : digits.slice(0, digits.length - 10) || cleanCode,
    };
  }

  if (digits.startsWith('0') && digits.length === 11) {
    digits = digits.slice(1);
  }
  if (digits.startsWith(cleanCode) && digits.length > cleanCode.length + 7) {
    digits = digits.slice(cleanCode.length);
  }

  if (cleanCode === '91') {
    if (digits.length !== 10 || !/^[6-9]\d{9}$/.test(digits)) {
      if (digits.length !== 10) {
        return {
          valid: false,
          e164: '',
          digits10: digits,
          countryDigits: cleanCode,
          error: 'Enter a valid 10-digit Indian mobile number for +91.',
        };
      }
    }
    return {
      valid: true,
      e164: `+91${digits}`,
      digits10: digits,
      countryDigits: '91',
    };
  }

  if (digits.length < 7 || digits.length + cleanCode.length > 15) {
    return {
      valid: false,
      e164: '',
      digits10: digits.slice(-10),
      countryDigits: cleanCode,
      error: `Enter a valid mobile number for +${cleanCode} (7–12 digits).`,
    };
  }

  return {
    valid: true,
    e164: `+${cleanCode}${digits}`,
    digits10: digits.slice(-10),
    countryDigits: cleanCode,
  };
}

export function maskPhone(phone10: string): string {
  if (!phone10 || phone10.length < 4) return 'registered number';
  const digits = phone10.replace(/[^\d]/g, '');
  if (digits.length > 10) {
    const code = digits.slice(0, digits.length - 10);
    return `+${code} ******${digits.slice(-4)}`;
  }
  return `+91 ******${digits.slice(-4)}`;
}

export function isAuthMemberRole(value: unknown): value is AuthMemberRole {
  return value === 'student' || value === 'teacher' || value === 'parent';
}

export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordScrypt(password: string, storedHash?: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function hashInviteToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim()).digest('hex');
}

function defaultInternalEmail(role: AuthMemberRole, memberCode: string): string {
  const slug = memberCode.toLowerCase();
  if (role === 'teacher') return `${slug}@staff.adityacoaching.in`;
  if (role === 'parent') return `${slug}@parents.adityacoaching.in`;
  return `${slug}@students.adityacoaching.in`;
}

export function roleLabel(role: AuthMemberRole): string {
  if (role === 'teacher') return 'Teacher';
  if (role === 'parent') return 'Parent';
  return 'Student';
}

export class RoleAuthEngine {
  private readonly registryFile: string;
  private readonly legacyStudentFile: string | null;
  private store: RoleAuthRegistryStore;

  constructor(options?: { registryFile?: string; legacyStudentFile?: string | null }) {
    this.registryFile = options?.registryFile || DEFAULT_ROLE_AUTH_REGISTRY_FILE;
    this.legacyStudentFile =
      options?.legacyStudentFile === undefined
        ? LEGACY_STUDENT_AUTH_REGISTRY_FILE
        : options.legacyStudentFile;
    this.store = this.loadStore();
  }

  private loadStore(): RoleAuthRegistryStore {
    try {
      if (fs.existsSync(this.registryFile)) {
        const raw = JSON.parse(
          fs.readFileSync(this.registryFile, 'utf8')
        ) as Partial<RoleAuthRegistryStore>;
        if (raw && typeof raw === 'object' && typeof raw.hmacSecret === 'string' && raw.accounts) {
          return {
            hmacSecret: raw.hmacSecret,
            ownerUids: Array.isArray(raw.ownerUids) ? raw.ownerUids : [],
            accounts: raw.accounts,
            invitations: raw.invitations && typeof raw.invitations === 'object' ? raw.invitations : {},
          };
        }
      }
    } catch {
      // Fallback cleanly
    }

    // One-time migration from legacy acc-student-auth-registry.json if available
    if (this.legacyStudentFile && fs.existsSync(this.legacyStudentFile)) {
      try {
        const legacy = JSON.parse(fs.readFileSync(this.legacyStudentFile, 'utf8')) as {
          hmacSecret?: string;
          ownerUids?: string[];
          students?: Record<string, Record<string, unknown>>;
        };
        if (legacy && typeof legacy === 'object' && legacy.students) {
          const accounts: Record<string, RoleAuthAccountRecord> = {};
          for (const [uid, item] of Object.entries(legacy.students)) {
            const admissionId = String(item.admissionId || '').trim().toUpperCase();
            if (!admissionId) continue;
            const otpVerified = Boolean(item.otpVerified);
            const passwordSet = Boolean(item.passwordSet);
            accounts[uid] = {
              uid,
              role: 'student',
              memberCode: admissionId,
              admissionId,
              email: String(item.email || defaultInternalEmail('student', admissionId))
                .trim()
                .toLowerCase(),
              phone: normalizePhone10(String(item.phone || '')),
              displayName: String(item.displayName || admissionId).slice(0, 120),
              status:
                item.status === 'inactive' ||
                item.status === 'suspended' ||
                item.status === 'pending_verification'
                  ? item.status
                  : 'active',
              isTestData: Boolean(item.isTestData),
              otpVerified,
              passwordSet,
              passwordHash: typeof item.passwordHash === 'string' ? item.passwordHash : undefined,
              activeOtpHash: typeof item.activeOtpHash === 'string' ? item.activeOtpHash : undefined,
              activeOtpPurpose:
                item.activeOtpPurpose === 'forgot_password' ? 'forgot_password' : 'first_login',
              activeOtpExpiresAt:
                typeof item.activeOtpExpiresAt === 'number' ? item.activeOtpExpiresAt : undefined,
              activeOtpAttempts:
                typeof item.activeOtpAttempts === 'number' ? item.activeOtpAttempts : 0,
              lastOtpRequestedAt:
                typeof item.lastOtpRequestedAt === 'number' ? item.lastOtpRequestedAt : undefined,
              pendingRelayOtp:
                typeof item.pendingRelayOtp === 'string' ? item.pendingRelayOtp : undefined,
              invitationStatus: otpVerified && passwordSet ? 'activated' : 'pending',
              updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
            };
          }
          const migrated: RoleAuthRegistryStore = {
            hmacSecret:
              typeof legacy.hmacSecret === 'string'
                ? legacy.hmacSecret
                : process.env.STUDENT_OTP_HMAC_SECRET || crypto.randomBytes(32).toString('hex'),
            ownerUids: Array.isArray(legacy.ownerUids) ? legacy.ownerUids : [],
            accounts,
            invitations: {},
          };
          this.store = migrated;
          this.persist();
          return migrated;
        }
      } catch {
        // Ignore corrupt legacy file
      }
    }

    return {
      hmacSecret: process.env.STUDENT_OTP_HMAC_SECRET || crypto.randomBytes(32).toString('hex'),
      ownerUids: [],
      accounts: {},
      invitations: {},
    };
  }

  private persist(): void {
    try {
      const tmpFile = `${this.registryFile}.${process.pid}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(this.store), 'utf8');
      fs.renameSync(tmpFile, this.registryFile);
    } catch {
      // Non-blocking persistence fallback
    }
  }

  public isOwnerUid(uid?: string): boolean {
    return Boolean(uid && this.store.ownerUids.includes(uid));
  }

  public registerOwnerUid(uid?: string): void {
    if (uid && !this.store.ownerUids.includes(uid)) {
      this.store.ownerUids.push(uid);
      this.persist();
    }
  }

  public isActiveTeacherAccount(uid?: string, email?: string): boolean {
    const lowerEmail = email ? email.trim().toLowerCase() : '';
    return Object.values(this.store.accounts).some(
      (rec) =>
        rec.role === 'teacher' &&
        rec.status === 'active' &&
        !rec.isTestData &&
        ((uid && rec.uid === uid) || (lowerEmail && rec.email.toLowerCase() === lowerEmail))
    );
  }

  public getAccountByUid(uid: string): RoleAuthAccountRecord | null {
    return this.store.accounts[uid] || null;
  }

  private computeOtpDigest(otp: string, uid: string): string {
    return crypto
      .createHmac('sha256', this.store.hmacSecret)
      .update(`${otp}:${uid}`)
      .digest('hex');
  }

  private verifyOtpDigest(otp: string, uid: string, storedDigest?: string): boolean {
    if (!storedDigest) return false;
    const candidate = this.computeOtpDigest(otp, uid);
    const a = Buffer.from(candidate, 'hex');
    const b = Buffer.from(storedDigest, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  public findAccountByIdentifier(
    rawIdentifier: string,
    expectedRole?: AuthMemberRole,
    countryCode?: string
  ): RoleAuthAccountRecord | null {
    const trimmed = rawIdentifier.trim();
    if (!trimmed) return null;
    const upper = trimmed.toUpperCase();
    const lower = trimmed.toLowerCase();
    const normalizedCc = countryCode
      ? normalizePhoneWithCountryCode(trimmed, countryCode)
      : null;
    const phone10 =
      normalizedCc?.valid && normalizedCc.digits10.length === 10
        ? normalizedCc.digits10
        : normalizePhone10(trimmed);
    const e164Digits = normalizedCc?.valid ? normalizedCc.e164.replace(/[^\d]/g, '') : '';

    const records = Object.values(this.store.accounts);

    // Prefer matching expectedRole first if specified, otherwise search all
    const candidates = expectedRole
      ? [
          ...records.filter((r) => r.role === expectedRole),
          ...records.filter((r) => r.role !== expectedRole),
        ]
      : records;

    for (const rec of candidates) {
      if (rec.memberCode && rec.memberCode.toUpperCase() === upper) return rec;
      if (rec.admissionId && rec.admissionId.toUpperCase() === upper) return rec;
      if (phone10.length === 10 && rec.phone === phone10) return rec;
      if (e164Digits && rec.phone && (rec.phone === e164Digits || `91${rec.phone}` === e164Digits)) {
        return rec;
      }
      if (rec.email && rec.email.toLowerCase() === lower) return rec;
      if (rec.uid === trimmed) return rec;
    }
    return null;
  }

  public findPhoneConflict(
    phone: string,
    excludeUid?: string
  ): RoleAuthAccountRecord | null {
    const phone10 = normalizePhone10(phone);
    if (phone10.length !== 10) return null;
    for (const rec of Object.values(this.store.accounts)) {
      if (rec.isTestData) continue;
      if (excludeUid && rec.uid === excludeUid) continue;
      if (rec.phone === phone10) return rec;
    }
    return null;
  }

  public syncAccounts(items: SyncRoleAccountInput[]): { syncedCount: number } {
    const nowIso = new Date().toISOString();
    let syncedCount = 0;

    for (const item of items) {
      if (!item?.uid) continue;
      const role: AuthMemberRole = isAuthMemberRole(item.role) ? item.role : 'student';
      const memberCode = String(item.memberCode || item.admissionId || '')
        .trim()
        .toUpperCase();
      if (!memberCode) continue;

      const phone10 = normalizePhone10(item.phone);
      const isTestData = Boolean(item.isTestData);
      const normalizedEmail = String(item.email || defaultInternalEmail(role, memberCode))
        .trim()
        .toLowerCase();

      // Prevent duplicate teacher accounts when re-syncing by memberCode, email, or phone
      let targetUid = item.uid;
      let existing = this.store.accounts[targetUid];
      if (!existing && role === 'teacher' && !isTestData) {
        const duplicateTeacher = Object.values(this.store.accounts).find(
          (acc) =>
            !acc.isTestData &&
            acc.role === 'teacher' &&
            (acc.memberCode.toUpperCase() === memberCode ||
              (phone10.length === 10 && acc.phone === phone10) ||
              (!normalizedEmail.endsWith('.adityacoaching.local') &&
                acc.email.toLowerCase() === normalizedEmail))
        );
        if (duplicateTeacher) {
          targetUid = duplicateTeacher.uid;
          existing = duplicateTeacher;
        }
      }

      const otpVerified = isTestData ? false : existing?.otpVerified ?? Boolean(item.otpVerified);
      const passwordSet = isTestData ? false : existing?.passwordSet ?? Boolean(item.passwordSet);

      let invitationStatus: InvitationLifecycleStatus =
        existing?.invitationStatus || item.invitationStatus || 'pending';
      if (otpVerified && passwordSet) {
        invitationStatus = 'activated';
      } else if (existing?.invitationStatus === 'revoked') {
        invitationStatus = 'revoked';
      }

      // Preserve activated status if client re-syncs a stale pending_verification teacher record
      let nextStatus: AccountLifecycleStatus =
        item.status === 'inactive' ||
        item.status === 'suspended' ||
        item.status === 'pending_verification'
          ? item.status
          : 'active';
      if (
        nextStatus === 'pending_verification' &&
        existing?.status === 'active' &&
        existing.otpVerified &&
        existing.passwordSet
      ) {
        nextStatus = 'active';
      }

      this.store.accounts[targetUid] = {
        uid: targetUid,
        role,
        memberCode,
        admissionId: role === 'student' ? memberCode : item.admissionId?.trim().toUpperCase(),
        email: normalizedEmail,
        phone: isTestData ? '' : phone10,
        displayName: String(item.displayName || memberCode).slice(0, 120),
        status: nextStatus,
        isTestData,
        linkedStudentIds: Array.isArray(item.linkedStudentIds)
          ? item.linkedStudentIds
          : existing?.linkedStudentIds,
        linkedStudentNames: Array.isArray(item.linkedStudentNames)
          ? item.linkedStudentNames
          : existing?.linkedStudentNames,
        otpVerified,
        passwordSet,
        passwordHash: isTestData ? undefined : existing?.passwordHash,
        activeOtpHash: existing?.activeOtpHash,
        activeOtpPurpose: existing?.activeOtpPurpose,
        activeOtpExpiresAt: existing?.activeOtpExpiresAt,
        activeOtpAttempts: existing?.activeOtpAttempts ?? 0,
        lastOtpRequestedAt: existing?.lastOtpRequestedAt,
        pendingRelayOtp: existing?.pendingRelayOtp,
        invitationStatus,
        invitationTokenId: existing?.invitationTokenId,
        invitationSentAt: existing?.invitationSentAt,
        invitationExpiresAt: existing?.invitationExpiresAt,
        activatedAt: existing?.activatedAt,
        revokedAt: existing?.revokedAt,
        updatedAt: nowIso,
      };
      syncedCount += 1;
    }

    this.persist();
    return { syncedCount };
  }

  public issueInvitation(params: {
    uid: string;
    expiresInMs?: number;
  }):
    | {
        ok: true;
        token: string;
        tokenId: string;
        uid: string;
        role: AuthMemberRole;
        memberCode: string;
        invitationStatus: InvitationLifecycleStatus;
        expiresAt: string;
      }
    | { ok: false; statusCode: number; error: string } {
    const rec = this.store.accounts[params.uid];
    if (!rec) {
      return { ok: false, statusCode: 404, error: 'Account not found in auth registry.' };
    }
    if (rec.isTestData) {
      return {
        ok: false,
        statusCode: 403,
        error: 'TEST / DUMMY accounts cannot receive invitation links.',
      };
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const expiresMs = nowMs + (params.expiresInMs || INVITE_TTL_MS);
    const expiresIso = new Date(expiresMs).toISOString();

    // Rotate/revoke all previous unconsumed tokens for this user
    for (const inv of Object.values(this.store.invitations)) {
      if (inv.uid === rec.uid && inv.status !== 'revoked' && inv.status !== 'activated') {
        inv.status = 'revoked';
        inv.revokedAt = nowIso;
      }
    }

    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashInviteToken(rawToken);
    const tokenId = `inv_${crypto.randomBytes(8).toString('hex')}`;

    const invRecord: RoleInvitationTokenRecord = {
      tokenId,
      tokenHash,
      uid: rec.uid,
      role: rec.role,
      memberCode: rec.memberCode,
      status: rec.otpVerified && rec.passwordSet ? 'activated' : 'pending',
      createdAt: nowIso,
      expiresAt: expiresMs,
    };

    this.store.invitations[tokenHash] = invRecord;
    rec.invitationTokenId = tokenId;
    rec.invitationExpiresAt = expiresIso;
    if (!(rec.otpVerified && rec.passwordSet)) {
      rec.invitationStatus = 'pending';
      rec.revokedAt = undefined;
    }
    rec.updatedAt = nowIso;
    this.persist();

    return {
      ok: true,
      token: rawToken,
      tokenId,
      uid: rec.uid,
      role: rec.role,
      memberCode: rec.memberCode,
      invitationStatus: rec.invitationStatus,
      expiresAt: expiresIso,
    };
  }

  public markInvitationSent(uid: string, tokenId?: string): {
    ok: boolean;
    invitationStatus?: InvitationLifecycleStatus;
    sentAt?: string;
  } {
    const rec = this.store.accounts[uid];
    if (!rec) return { ok: false };
    const nowIso = new Date().toISOString();

    for (const inv of Object.values(this.store.invitations)) {
      if (inv.uid === uid && (!tokenId || inv.tokenId === tokenId)) {
        if (inv.status === 'pending') {
          inv.status = 'sent';
          inv.sentAt = nowIso;
        }
      }
    }

    if (rec.invitationStatus === 'pending') {
      rec.invitationStatus = 'sent';
    }
    rec.invitationSentAt = nowIso;
    rec.updatedAt = nowIso;
    this.persist();
    return { ok: true, invitationStatus: rec.invitationStatus, sentAt: nowIso };
  }

  public revokeInvitationsForUser(uid: string): {
    ok: boolean;
    invitationStatus?: InvitationLifecycleStatus;
    revokedAt?: string;
  } {
    const rec = this.store.accounts[uid];
    if (!rec) return { ok: false };
    const nowIso = new Date().toISOString();

    for (const inv of Object.values(this.store.invitations)) {
      if (inv.uid === uid && inv.status !== 'revoked') {
        inv.status = 'revoked';
        inv.revokedAt = nowIso;
      }
    }

    rec.invitationStatus = 'revoked';
    rec.revokedAt = nowIso;
    rec.activeOtpHash = undefined;
    rec.activeOtpExpiresAt = undefined;
    rec.activeOtpAttempts = 0;
    rec.pendingRelayOtp = undefined;
    rec.updatedAt = nowIso;
    this.persist();

    return { ok: true, invitationStatus: 'revoked', revokedAt: nowIso };
  }

  public resolveInvitationToken(rawToken: string): ResolvedInvitationView {
    const trimmed = String(rawToken || '').trim();
    if (!trimmed) {
      return {
        valid: false,
        error: 'Invitation link is invalid or incomplete. Please request a fresh WhatsApp link from the Owner.',
      };
    }

    const tokenHash = hashInviteToken(trimmed);
    const inv = this.store.invitations[tokenHash];
    if (!inv) {
      return {
        valid: false,
        error: 'This invitation link is invalid or has already been replaced. Please request a fresh WhatsApp link from the Owner.',
      };
    }

    const rec = this.store.accounts[inv.uid];
    if (!rec || rec.isTestData) {
      return {
        valid: false,
        revoked: true,
        invitationStatus: 'revoked',
        error: 'This account invitation is no longer available.',
      };
    }

    if (inv.status === 'revoked' || rec.invitationStatus === 'revoked') {
      return {
        valid: false,
        tokenId: inv.tokenId,
        role: rec.role,
        memberCode: rec.memberCode,
        displayName: rec.displayName,
        revoked: true,
        invitationStatus: 'revoked',
        error: `This ${roleLabel(rec.role)} invitation link has been revoked. Please contact Aditya Coaching Classes for a new link.`,
      };
    }

    if (Date.now() > inv.expiresAt) {
      return {
        valid: false,
        tokenId: inv.tokenId,
        role: rec.role,
        memberCode: rec.memberCode,
        displayName: rec.displayName,
        expired: true,
        invitationStatus: 'expired',
        expiresAt: new Date(inv.expiresAt).toISOString(),
        error: `This ${roleLabel(rec.role)} invitation link has expired. Please ask the Owner to resend your WhatsApp invitation.`,
      };
    }

    if (rec.status === 'inactive' || rec.status === 'suspended') {
      return {
        valid: false,
        tokenId: inv.tokenId,
        role: rec.role,
        memberCode: rec.memberCode,
        displayName: rec.displayName,
        inactive: true,
        invitationStatus: rec.invitationStatus,
        error: `Your ${roleLabel(rec.role)} account is currently ${rec.status}. Please contact the institute Owner.`,
      };
    }

    const alreadyActivated = Boolean(inv.consumedAt || (rec.otpVerified && rec.passwordSet));

    return {
      valid: true,
      tokenId: inv.tokenId,
      uid: rec.uid,
      role: rec.role,
      memberCode: rec.memberCode,
      displayName: rec.displayName,
      maskedPhone: maskPhone(rec.phone),
      linkedStudentNames: rec.linkedStudentNames,
      invitationStatus: alreadyActivated ? 'activated' : inv.status,
      canActivate: !alreadyActivated,
      alreadyActivated,
      expiresAt: new Date(inv.expiresAt).toISOString(),
    };
  }

  public listInvitationStatuses(): Record<
    string,
    {
      uid: string;
      role: AuthMemberRole;
      memberCode: string;
      invitationStatus: InvitationLifecycleStatus;
      otpVerified: boolean;
      passwordSet: boolean;
      invitationTokenId?: string;
      invitationSentAt?: string;
      invitationExpiresAt?: string;
      activatedAt?: string;
    }
  > {
    const out: Record<
      string,
      {
        uid: string;
        role: AuthMemberRole;
        memberCode: string;
        invitationStatus: InvitationLifecycleStatus;
        otpVerified: boolean;
        passwordSet: boolean;
        invitationTokenId?: string;
        invitationSentAt?: string;
        invitationExpiresAt?: string;
        activatedAt?: string;
      }
    > = {};

    for (const rec of Object.values(this.store.accounts)) {
      if (rec.isTestData) continue;
      out[rec.uid] = {
        uid: rec.uid,
        role: rec.role,
        memberCode: rec.memberCode,
        invitationStatus: rec.invitationStatus,
        otpVerified: rec.otpVerified,
        passwordSet: rec.passwordSet,
        invitationTokenId: rec.invitationTokenId,
        invitationSentAt: rec.invitationSentAt,
        invitationExpiresAt: rec.invitationExpiresAt,
        activatedAt: rec.activatedAt,
      };
    }
    return out;
  }

  public resetOrManageAccount(params: {
    uid?: string;
    identifier?: string;
    status?: AccountLifecycleStatus;
    resetCredentials?: boolean;
  }): { ok: true; reset: boolean; uid?: string; memberCode?: string; status?: AccountLifecycleStatus } {
    const rec =
      (params.uid ? this.store.accounts[params.uid] : undefined) ||
      (params.identifier ? this.findAccountByIdentifier(params.identifier) : null);

    if (!rec) {
      return { ok: true, reset: false };
    }

    const shouldResetCredentials = params.resetCredentials !== false;
    const nowIso = new Date().toISOString();

    if (shouldResetCredentials) {
      rec.otpVerified = false;
      rec.passwordSet = false;
      rec.passwordHash = undefined;
      rec.activeOtpHash = undefined;
      rec.activeOtpExpiresAt = undefined;
      rec.activeOtpAttempts = 0;
      rec.pendingRelayOtp = undefined;
      rec.activatedAt = undefined;
      // Revoke old tokens when credentials are reset
      for (const inv of Object.values(this.store.invitations)) {
        if (inv.uid === rec.uid && inv.status !== 'revoked') {
          inv.status = 'revoked';
          inv.revokedAt = nowIso;
        }
      }
      rec.invitationStatus = 'pending';
    }

    if (params.status === 'active' || params.status === 'inactive' || params.status === 'suspended') {
      rec.status = params.status;
    }
    rec.updatedAt = nowIso;
    this.persist();

    return {
      ok: true,
      reset: true,
      uid: rec.uid,
      memberCode: rec.memberCode,
      status: rec.status,
    };
  }

  public listPendingOtps(): Array<{
    uid: string;
    role: AuthMemberRole;
    memberCode: string;
    admissionId?: string;
    displayName: string;
    phone: string;
    purpose: OtpPurpose;
    otp: string;
    expiresAt: string;
  }> {
    const now = Date.now();
    return Object.values(this.store.accounts)
      .filter(
        (rec) =>
          !rec.isTestData &&
          rec.pendingRelayOtp &&
          rec.activeOtpExpiresAt &&
          rec.activeOtpExpiresAt > now
      )
      .map((rec) => ({
        uid: rec.uid,
        role: rec.role,
        memberCode: rec.memberCode,
        admissionId: rec.admissionId || rec.memberCode,
        displayName: rec.displayName,
        phone: rec.phone,
        purpose: rec.activeOtpPurpose || 'first_login',
        otp: rec.pendingRelayOtp as string,
        expiresAt: new Date(rec.activeOtpExpiresAt as number).toISOString(),
      }));
  }

  private validateInviteGate(
    rec: RoleAuthAccountRecord,
    expectedRole?: AuthMemberRole,
    inviteToken?: string,
    purpose?: OtpPurpose
  ): { ok: true; inv?: RoleInvitationTokenRecord } | { ok: false; statusCode: number; error: string } {
    if (expectedRole && rec.role !== expectedRole) {
      return {
        ok: false,
        statusCode: 403,
        error: `This login page is locked to ${roleLabel(expectedRole)} accounts only.`,
      };
    }

    if (inviteToken) {
      const tokenHash = hashInviteToken(inviteToken);
      const inv = this.store.invitations[tokenHash];
      if (!inv) {
        return {
          ok: false,
          statusCode: 403,
          error: 'Invalid or superseded invitation link. Ask the Owner for your latest WhatsApp link.',
        };
      }
      if (inv.status === 'revoked' || rec.invitationStatus === 'revoked') {
        return {
          ok: false,
          statusCode: 403,
          error: 'This invitation link has been revoked by the Owner.',
        };
      }
      if (Date.now() > inv.expiresAt) {
        return {
          ok: false,
          statusCode: 403,
          error: 'This invitation link has expired. Ask the Owner to resend a new WhatsApp link.',
        };
      }
      if (inv.uid !== rec.uid || inv.role !== rec.role) {
        return {
          ok: false,
          statusCode: 403,
          error: 'This account does not match the invited portal link.',
        };
      }
      if (purpose === 'first_login' && inv.consumedAt) {
        return {
          ok: false,
          statusCode: 409,
          error: 'This activation link has already been used. Sign in with your password or use Forgot Password.',
        };
      }
      return { ok: true, inv };
    }

    return { ok: true };
  }

  public lookupAccount(params: {
    identifier: string;
    expectedRole?: AuthMemberRole;
    inviteToken?: string;
  }): {
    statusCode: number;
    body: Record<string, unknown>;
  } {
    const trimmed = String(params.identifier || '').trim();
    if (!trimmed) {
      return {
        statusCode: 400,
        body: { error: 'Enter your registered Mobile Number or User ID.' },
      };
    }

    if (params.expectedRole === 'teacher' && isReservedOwnerIdentifier(trimmed)) {
      return {
        statusCode: 403,
        body: {
          found: false,
          error:
            'Owner credentials cannot be used to sign in to the Teacher Portal. Please select the Owner tab.',
        },
      };
    }

    const rec = this.findAccountByIdentifier(trimmed, params.expectedRole);
    if (!rec) {
      return {
        statusCode: 404,
        body: {
          found: false,
          error: params.expectedRole
            ? `No ${roleLabel(params.expectedRole)} account found for this mobile number or ID.`
            : 'No account found for this mobile number or User ID.',
        },
      };
    }

    if (rec.isTestData) {
      return {
        statusCode: 403,
        body: {
          found: true,
          isTestData: true,
          error: 'TEST / DUMMY accounts are for owner data preview only and cannot sign in.',
        },
      };
    }

    const gate = this.validateInviteGate(rec, params.expectedRole, params.inviteToken);
    if (!gate.ok) {
      return {
        statusCode: gate.statusCode,
        body: { found: false, error: gate.error },
      };
    }

    if (rec.status === 'inactive' || rec.status === 'suspended') {
      return {
        statusCode: 403,
        body: {
          found: true,
          error: `Your ${roleLabel(rec.role)} account is currently ${rec.status}. Please contact Aditya Coaching Classes.`,
        },
      };
    }

    return {
      statusCode: 200,
      body: {
        found: true,
        role: rec.role,
        memberCode: rec.memberCode,
        admissionId: rec.admissionId || rec.memberCode,
        displayName: rec.displayName,
        maskedPhone: maskPhone(rec.phone),
        otpVerified: rec.otpVerified,
        passwordSet: rec.passwordSet,
        requiresFirstTimeOtp: !rec.otpVerified || !rec.passwordSet,
      },
    };
  }

  public prepareOtpRequest(params: {
    identifier: string;
    purpose: OtpPurpose;
    expectedRole?: AuthMemberRole;
    inviteToken?: string;
    countryCode?: string;
  }):
    | {
        ok: true;
        rec: RoleAuthAccountRecord;
        otp: string;
      }
    | { ok: false; statusCode: number; error: string; retryAfterSeconds?: number } {
    const trimmed = String(params.identifier || '').trim();
    if (!trimmed) {
      return { ok: false, statusCode: 400, error: 'Enter your registered Mobile Number or ID.' };
    }

    if (
      params.expectedRole === 'teacher' &&
      isReservedOwnerIdentifier(trimmed, params.countryCode)
    ) {
      return {
        ok: false,
        statusCode: 403,
        error:
          'Owner credentials cannot be used to sign in to the Teacher Portal. Please select the Owner tab.',
      };
    }

    // Validate mobile format when user typed digits (not an email or member ID)
    const looksLikeMemberCode = /^(ACC|TCH|PAR)\d+/i.test(trimmed);
    const looksLikeEmail = trimmed.includes('@');
    if (!looksLikeMemberCode && !looksLikeEmail) {
      const phoneCheck = normalizePhoneWithCountryCode(trimmed, params.countryCode || '+91');
      if (!phoneCheck.valid) {
        return {
          ok: false,
          statusCode: 400,
          error: phoneCheck.error || 'Enter a valid mobile number with country code.',
        };
      }
    }

    const rec = this.findAccountByIdentifier(trimmed, params.expectedRole, params.countryCode);
    if (!rec) {
      return {
        ok: false,
        statusCode: 404,
        error: params.expectedRole
          ? `No ${roleLabel(params.expectedRole)} account matches this mobile number or ID.`
          : 'No account matches this mobile number or ID.',
      };
    }

    if (rec.isTestData) {
      return {
        ok: false,
        statusCode: 403,
        error: 'TEST / DUMMY accounts cannot request OTP or sign in.',
      };
    }

    const gate = this.validateInviteGate(
      rec,
      params.expectedRole,
      params.inviteToken,
      params.purpose
    );
    if (!gate.ok) {
      return { ok: false, statusCode: gate.statusCode, error: gate.error };
    }

    if (rec.status === 'inactive' || rec.status === 'suspended') {
      return {
        ok: false,
        statusCode: 403,
        error: `Your ${roleLabel(rec.role)} account is currently ${rec.status}. Contact the institute owner.`,
      };
    }

    if (params.purpose === 'first_login' && rec.otpVerified && rec.passwordSet) {
      return {
        ok: false,
        statusCode: 409,
        error: `This ${roleLabel(rec.role)} account is already activated. Sign in with your password or use Forgot Password.`,
      };
    }

    const now = Date.now();
    if (rec.lastOtpRequestedAt && now - rec.lastOtpRequestedAt < OTP_COOLDOWN_MS) {
      const waitSec = Math.ceil((OTP_COOLDOWN_MS - (now - rec.lastOtpRequestedAt)) / 1000);
      return {
        ok: false,
        statusCode: 429,
        retryAfterSeconds: waitSec,
        error: `Please wait ${waitSec}s before requesting another OTP.`,
      };
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    rec.activeOtpHash = this.computeOtpDigest(otp, rec.uid);
    rec.activeOtpPurpose = params.purpose;
    rec.activeOtpExpiresAt = now + OTP_TTL_MS;
    rec.activeOtpAttempts = 0;
    rec.lastOtpRequestedAt = now;
    rec.pendingRelayOtp = otp;
    rec.updatedAt = new Date().toISOString();
    this.persist();

    return { ok: true, rec, otp };
  }

  public clearPendingRelayOtp(uid: string): void {
    const rec = this.store.accounts[uid];
    if (rec) {
      rec.pendingRelayOtp = undefined;
      this.persist();
    }
  }

  public verifyOtpAndSetPassword(params: {
    identifier: string;
    otp: string;
    newPassword: string;
    expectedRole?: AuthMemberRole;
    inviteToken?: string;
  }): { statusCode: number; body: Record<string, unknown> } {
    const trimmed = String(params.identifier || '').trim();
    const otp = String(params.otp || '').trim();
    const newPassword = String(params.newPassword || '');

    if (!trimmed || !otp) {
      return {
        statusCode: 400,
        body: { error: 'Mobile number / User ID and 6-digit OTP are required.' },
      };
    }

    if (newPassword.length < 6) {
      return {
        statusCode: 400,
        body: { error: 'Password must be at least 6 characters long.' },
      };
    }

    if (params.expectedRole === 'teacher' && isReservedOwnerIdentifier(trimmed)) {
      return {
        statusCode: 403,
        body: {
          error:
            'Owner credentials cannot be used to sign in to the Teacher Portal. Please select the Owner tab.',
        },
      };
    }

    const rec = this.findAccountByIdentifier(trimmed, params.expectedRole);
    if (!rec || rec.isTestData || rec.status === 'inactive' || rec.status === 'suspended') {
      return {
        statusCode: 403,
        body: { error: 'Invalid or ineligible account.' },
      };
    }

    const purpose = rec.activeOtpPurpose || 'first_login';
    const gate = this.validateInviteGate(rec, params.expectedRole, params.inviteToken, purpose);
    if (!gate.ok) {
      return { statusCode: gate.statusCode, body: { error: gate.error } };
    }

    if (!rec.activeOtpHash || !rec.activeOtpExpiresAt) {
      return {
        statusCode: 400,
        body: { error: 'No active OTP found. Please request a new OTP.' },
      };
    }

    if (Date.now() > rec.activeOtpExpiresAt) {
      rec.activeOtpHash = undefined;
      rec.pendingRelayOtp = undefined;
      this.persist();
      return {
        statusCode: 400,
        body: { error: 'This OTP has expired. Please request a fresh OTP.' },
      };
    }

    if (rec.activeOtpAttempts >= OTP_MAX_ATTEMPTS) {
      rec.activeOtpHash = undefined;
      rec.pendingRelayOtp = undefined;
      this.persist();
      return {
        statusCode: 429,
        body: { error: 'Maximum OTP attempts exceeded. Please request a new OTP.' },
      };
    }

    if (!this.verifyOtpDigest(otp, rec.uid, rec.activeOtpHash)) {
      rec.activeOtpAttempts += 1;
      this.persist();
      return {
        statusCode: 401,
        body: {
          error: `Incorrect OTP code (${Math.max(0, OTP_MAX_ATTEMPTS - rec.activeOtpAttempts)} attempts left).`,
        },
      };
    }

    const nowIso = new Date().toISOString();
    rec.otpVerified = true;
    rec.passwordSet = true;
    if (rec.status === 'pending_verification') {
      rec.status = 'active';
    }
    rec.passwordHash = hashPasswordScrypt(newPassword);
    rec.activeOtpHash = undefined;
    rec.activeOtpExpiresAt = undefined;
    rec.activeOtpAttempts = 0;
    rec.pendingRelayOtp = undefined;
    rec.invitationStatus = 'activated';
    if (!rec.activatedAt) {
      rec.activatedAt = nowIso;
    }
    rec.updatedAt = nowIso;

    // Mark matching active invitation token(s) as consumed/activated
    if (gate.inv) {
      gate.inv.status = 'activated';
      gate.inv.consumedAt = gate.inv.consumedAt || nowIso;
    } else {
      for (const inv of Object.values(this.store.invitations)) {
        if (inv.uid === rec.uid && inv.status !== 'revoked' && !inv.consumedAt) {
          inv.status = 'activated';
          inv.consumedAt = nowIso;
        }
      }
    }

    this.persist();

    return {
      statusCode: 200,
      body: {
        ok: true,
        uid: rec.uid,
        role: rec.role,
        memberCode: rec.memberCode,
        admissionId: rec.admissionId || rec.memberCode,
        email: rec.email,
        displayName: rec.displayName,
        otpVerified: true,
        passwordSet: true,
        invitationStatus: 'activated',
        activatedAt: rec.activatedAt,
      },
    };
  }

  public loginVerify(params: {
    identifier: string;
    password: string;
    expectedRole?: AuthMemberRole;
    inviteToken?: string;
  }): { statusCode: number; body: Record<string, unknown> } {
    const trimmed = String(params.identifier || '').trim();
    const password = String(params.password || '');

    if (!trimmed) {
      return {
        statusCode: 400,
        body: { error: 'Enter your registered Mobile Number or User ID.' },
      };
    }

    if (params.expectedRole === 'teacher' && isReservedOwnerIdentifier(trimmed)) {
      return {
        statusCode: 403,
        body: {
          status: 'blocked',
          error:
            'Owner credentials cannot be used to sign in to the Teacher Portal. Please select the Owner tab.',
        },
      };
    }

    const rec = this.findAccountByIdentifier(trimmed, params.expectedRole);
    if (!rec) {
      return {
        statusCode: 404,
        body: {
          status: 'not_found',
          error: params.expectedRole
            ? `No ${roleLabel(params.expectedRole)} account matches these credentials.`
            : 'No matching account was found on this server.',
        },
      };
    }

    if (rec.isTestData) {
      return {
        statusCode: 403,
        body: {
          status: 'blocked',
          error: 'TEST / DUMMY accounts cannot sign in.',
        },
      };
    }

    const gate = this.validateInviteGate(rec, params.expectedRole, params.inviteToken);
    if (!gate.ok) {
      return {
        statusCode: gate.statusCode,
        body: {
          status: 'blocked',
          error: gate.error,
        },
      };
    }

    if (rec.status === 'inactive' || rec.status === 'suspended') {
      return {
        statusCode: 403,
        body: {
          status: 'blocked',
          error: `Your ${roleLabel(rec.role)} account is ${rec.status}. Please contact the institute owner.`,
        },
      };
    }
    if (rec.status === 'pending_verification') {
      return {
        statusCode: 200,
        body: {
          status: 'otp_required',
          role: rec.role,
          memberCode: rec.memberCode,
          admissionId: rec.admissionId || rec.memberCode,
          displayName: rec.displayName,
          maskedPhone: maskPhone(rec.phone),
        },
      };
    }

    if (!rec.otpVerified || !rec.passwordSet || !rec.passwordHash) {
      return {
        statusCode: 200,
        body: {
          status: 'otp_required',
          role: rec.role,
          memberCode: rec.memberCode,
          admissionId: rec.admissionId || rec.memberCode,
          displayName: rec.displayName,
          maskedPhone: maskPhone(rec.phone),
        },
      };
    }

    if (!password) {
      return {
        statusCode: 400,
        body: { status: 'error', error: 'Please enter your password.' },
      };
    }

    if (!verifyPasswordScrypt(password, rec.passwordHash)) {
      return {
        statusCode: 401,
        body: {
          status: 'invalid_password',
          error: 'Incorrect password. Please try again or use Forgot Password OTP verification.',
        },
      };
    }

    return {
      statusCode: 200,
      body: {
        status: 'ok',
        role: rec.role,
        memberCode: rec.memberCode,
        admissionId: rec.admissionId || rec.memberCode,
        email: rec.email,
        displayName: rec.displayName,
      },
    };
  }
}
