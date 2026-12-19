import type { User } from 'firebase/auth';
import type { InvitationStatus, UserProfile } from '../types/meridian';
import { resolveStudentAdmissionId, resolveUserMemberCode } from '../utils/admissionId';

export type InvitedPortalRole = 'student' | 'teacher' | 'parent';

export interface RoleLookupResponse {
  found: boolean;
  isTestData?: boolean;
  role?: InvitedPortalRole;
  memberCode?: string;
  admissionId?: string;
  displayName?: string;
  maskedPhone?: string;
  otpVerified?: boolean;
  passwordSet?: boolean;
  requiresFirstTimeOtp?: boolean;
  error?: string;
}

export type StudentLookupResponse = RoleLookupResponse;

export interface RoleRequestOtpResponse {
  ok: boolean;
  role?: InvitedPortalRole;
  memberCode?: string;
  admissionId: string;
  maskedPhone: string;
  expiresInMinutes: number;
  cooldownSeconds?: number;
  sentViaSms?: boolean;
  sentViaWhatsApp: boolean;
  deliveryChannel?: 'sms' | 'whatsapp' | 'relay';
  gatewayConfigured?: boolean;
  providerError?: string;
  message: string;
  error?: string;
  retryAfterSeconds?: number;
}

export type StudentRequestOtpResponse = RoleRequestOtpResponse;

export interface RoleVerifyOtpResponse {
  ok: boolean;
  uid?: string;
  role?: InvitedPortalRole;
  memberCode?: string;
  admissionId: string;
  email: string;
  displayName: string;
  otpVerified: boolean;
  passwordSet: boolean;
  invitationStatus?: InvitationStatus;
  activatedAt?: string;
  error?: string;
}

export type StudentVerifyOtpResponse = RoleVerifyOtpResponse;

export interface RoleLoginVerifyResponse {
  status: 'ok' | 'otp_required' | 'invalid_password' | 'blocked' | 'not_found' | 'error';
  role?: InvitedPortalRole;
  memberCode?: string;
  admissionId?: string;
  email?: string;
  displayName?: string;
  maskedPhone?: string;
  error?: string;
}

export type StudentLoginVerifyResponse = RoleLoginVerifyResponse;

export interface PendingOwnerOtpItem {
  uid: string;
  role?: InvitedPortalRole;
  memberCode?: string;
  admissionId: string;
  displayName: string;
  phone: string;
  purpose: 'first_login' | 'forgot_password';
  otp: string;
  expiresAt: string;
}

export interface IssueInvitationResponse {
  ok: true;
  token: string;
  tokenId: string;
  uid: string;
  role: InvitedPortalRole;
  memberCode: string;
  invitationStatus: InvitationStatus;
  expiresAt: string;
}

export interface ResolvedInvitationState {
  valid: boolean;
  tokenId?: string;
  uid?: string;
  role?: InvitedPortalRole;
  memberCode?: string;
  displayName?: string;
  maskedPhone?: string;
  linkedStudentNames?: string[];
  invitationStatus?: InvitationStatus | 'expired';
  canActivate?: boolean;
  alreadyActivated?: boolean;
  expired?: boolean;
  revoked?: boolean;
  inactive?: boolean;
  expiresAt?: string;
  error?: string;
}

export interface OwnerInvitationStatusItem {
  uid: string;
  role: InvitedPortalRole;
  memberCode: string;
  invitationStatus: InvitationStatus;
  otpVerified: boolean;
  passwordSet: boolean;
  invitationTokenId?: string;
  invitationSentAt?: string;
  invitationExpiresAt?: string;
  activatedAt?: string;
}

function toSyncAccountPayload(u: UserProfile, allUsers: UserProfile[]) {
  const memberCode = resolveUserMemberCode(u);
  const linkedStudentNames =
    u.role === 'parent' && u.linkedStudentIds?.length
      ? u.linkedStudentIds
          .map((sid) => allUsers.find((cand) => cand.uid === sid || cand.linkedProfileUid === sid)?.displayName)
          .filter((name): name is string => Boolean(name))
      : undefined;

  return {
    uid: u.uid,
    role: u.role,
    memberCode,
    admissionId: u.role === 'student' ? resolveStudentAdmissionId(u) : undefined,
    email: u.email,
    phone: u.phone,
    displayName: u.displayName,
    status: u.status || 'active',
    isTestData: Boolean(u.isTestData || u.isTestAccount),
    linkedStudentIds: u.linkedStudentIds,
    linkedStudentNames,
    otpVerified: Boolean(u.otpVerified),
    passwordSet: Boolean(u.passwordSet),
    invitationStatus: u.invitationStatus,
  };
}

export async function syncRoleAccountsRegistryWithBackend(
  firebaseUser: User,
  users: UserProfile[]
): Promise<void> {
  const rows = users
    .filter(
      (u) =>
        (u.role === 'student' || u.role === 'teacher' || u.role === 'parent') &&
        Boolean(resolveUserMemberCode(u))
    )
    .map((u) => toSyncAccountPayload(u, users));

  if (rows.length === 0) return;

  try {
    const token = await firebaseUser.getIdToken();
    await fetch('/api/invitations/sync', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ accounts: rows }),
    });
  } catch {
    // Non-blocking sync
  }
}

export const syncStudentsRegistryWithBackend = syncRoleAccountsRegistryWithBackend;

export async function issueRoleInvitationViaBackend(params: {
  firebaseUser: User;
  targetUser: UserProfile;
  allUsers?: UserProfile[];
}): Promise<IssueInvitationResponse> {
  const token = await params.firebaseUser.getIdToken();
  const payloadAccount = toSyncAccountPayload(
    params.targetUser,
    params.allUsers || [params.targetUser]
  );
  const res = await fetch('/api/invitations/issue', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      uid: params.targetUser.uid,
      account: payloadAccount,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<IssueInvitationResponse> & {
    error?: string;
  };
  if (!res.ok || !data.token) {
    throw new Error(data.error || 'Unable to generate secure invitation link.');
  }
  return data as IssueInvitationResponse;
}

export async function markInvitationSentViaBackend(params: {
  firebaseUser: User;
  uid: string;
  tokenId?: string;
}): Promise<{ ok: boolean; invitationStatus?: InvitationStatus; sentAt?: string }> {
  try {
    const token = await params.firebaseUser.getIdToken();
    const res = await fetch('/api/invitations/mark-sent', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ uid: params.uid, tokenId: params.tokenId }),
    });
    if (!res.ok) return { ok: false };
    return (await res.json()) as {
      ok: boolean;
      invitationStatus?: InvitationStatus;
      sentAt?: string;
    };
  } catch {
    return { ok: false };
  }
}

export async function revokeInvitationViaBackend(params: {
  firebaseUser: User;
  uid: string;
}): Promise<{ ok: boolean; invitationStatus?: InvitationStatus; revokedAt?: string }> {
  const token = await params.firebaseUser.getIdToken();
  const res = await fetch('/api/invitations/revoke', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ uid: params.uid }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    invitationStatus?: InvitationStatus;
    revokedAt?: string;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Unable to revoke invitation.');
  }
  return {
    ok: Boolean(data.ok),
    invitationStatus: data.invitationStatus,
    revokedAt: data.revokedAt,
  };
}

export async function fetchOwnerInvitationStatuses(
  firebaseUser: User
): Promise<Record<string, OwnerInvitationStatusItem>> {
  try {
    const token = await firebaseUser.getIdToken();
    const res = await fetch('/api/invitations/owner/status', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return {};
    const data = (await res.json()) as { statuses?: Record<string, OwnerInvitationStatusItem> };
    return data.statuses && typeof data.statuses === 'object' ? data.statuses : {};
  } catch {
    return {};
  }
}

export async function resolveInvitationToken(
  token: string
): Promise<ResolvedInvitationState> {
  try {
    const res = await fetch(`/api/invitations/resolve?token=${encodeURIComponent(token)}`);
    const data = (await res.json().catch(() => ({}))) as ResolvedInvitationState;
    return data;
  } catch {
    return {
      valid: false,
      error: 'Unable to verify invitation link right now. Please try again shortly.',
    };
  }
}

export async function ownerResetStudentAuthBackend(params: {
  firebaseUser: User;
  uid: string;
  admissionId?: string;
  memberCode?: string;
  status?: 'active' | 'inactive' | 'suspended';
  resetCredentials?: boolean;
}): Promise<void> {
  try {
    const token = await params.firebaseUser.getIdToken();
    await fetch('/api/invitations/owner/reset', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        uid: params.uid,
        admissionId: params.admissionId,
        memberCode: params.memberCode || params.admissionId,
        status: params.status,
        resetCredentials: params.resetCredentials,
      }),
    });
  } catch {
    // Non-blocking backend sync
  }
}

export async function fetchPendingStudentOtpsForOwner(
  firebaseUser: User
): Promise<PendingOwnerOtpItem[]> {
  try {
    const token = await firebaseUser.getIdToken();
    const res = await fetch('/api/role-auth/owner/pending-otps', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { pending?: PendingOwnerOtpItem[] };
    return Array.isArray(data.pending) ? data.pending : [];
  } catch {
    return [];
  }
}

export async function lookupRoleAccountByIdentifier(
  identifier: string,
  options?: { expectedRole?: InvitedPortalRole; inviteToken?: string }
): Promise<RoleLookupResponse | null> {
  try {
    const res = await fetch('/api/role-auth/lookup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier,
        expectedRole: options?.expectedRole,
        inviteToken: options?.inviteToken,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as RoleLookupResponse;
    if (res.status === 404) return null;
    return data;
  } catch {
    return null;
  }
}

export async function lookupStudentByIdentifier(
  identifier: string
): Promise<StudentLookupResponse | null> {
  return lookupRoleAccountByIdentifier(identifier, { expectedRole: 'student' });
}

export async function requestRoleOtp(params: {
  identifier: string;
  countryCode?: string;
  channel?: 'auto' | 'sms' | 'whatsapp';
  purpose: 'first_login' | 'forgot_password';
  expectedRole?: InvitedPortalRole;
  inviteToken?: string;
}): Promise<RoleRequestOtpResponse> {
  const res = await fetch('/api/role-auth/request-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await res.json().catch(() => ({}))) as RoleRequestOtpResponse;
  if (!res.ok) {
    const err = new Error(data.error || 'Unable to send OTP right now.') as Error & {
      retryAfterSeconds?: number;
    };
    if (typeof data.retryAfterSeconds === 'number') {
      err.retryAfterSeconds = data.retryAfterSeconds;
    }
    throw err;
  }
  return data;
}

export async function requestStudentOtp(params: {
  identifier: string;
  purpose: 'first_login' | 'forgot_password';
}): Promise<StudentRequestOtpResponse> {
  return requestRoleOtp({ ...params, expectedRole: 'student' });
}

export async function verifyRoleOtpAndSetPassword(params: {
  identifier: string;
  otp: string;
  newPassword: string;
  expectedRole?: InvitedPortalRole;
  inviteToken?: string;
}): Promise<RoleVerifyOtpResponse> {
  const res = await fetch('/api/role-auth/verify-otp-and-set-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await res.json().catch(() => ({}))) as RoleVerifyOtpResponse;
  if (!res.ok) {
    throw new Error(data.error || 'OTP verification failed.');
  }
  return data;
}

export async function verifyStudentOtpAndSetPassword(params: {
  identifier: string;
  otp: string;
  newPassword: string;
}): Promise<StudentVerifyOtpResponse> {
  return verifyRoleOtpAndSetPassword({ ...params, expectedRole: 'student' });
}

export async function verifyRoleLoginViaBackend(params: {
  identifier: string;
  password: string;
  expectedRole?: InvitedPortalRole;
  inviteToken?: string;
}): Promise<RoleLoginVerifyResponse | null> {
  try {
    const res = await fetch('/api/role-auth/login-verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = (await res.json().catch(() => ({}))) as RoleLoginVerifyResponse;
    if (res.status === 404) return null;
    return data;
  } catch {
    return null;
  }
}

export async function verifyStudentLoginViaBackend(params: {
  identifier: string;
  password: string;
}): Promise<StudentLoginVerifyResponse | null> {
  return verifyRoleLoginViaBackend({ ...params, expectedRole: 'student' });
}
