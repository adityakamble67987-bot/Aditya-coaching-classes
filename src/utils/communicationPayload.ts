import type { CommunicationMessage, UserProfile, UserRole } from '../types/meridian';

function stripUndefinedFields<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const next: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) next[k] = v;
  }
  return next;
}

export function resolveLiveOrSandboxActor(params: {
  sandboxMode: boolean;
  profile: UserProfile;
  activePortal: UserRole;
  previewTeacherId?: string;
  users: UserProfile[];
}): UserProfile {
  const { sandboxMode, profile, activePortal, previewTeacherId, users } = params;
  if (sandboxMode && profile.role === 'owner' && activePortal === 'teacher' && previewTeacherId) {
    return users.find((u) => u.uid === previewTeacherId) || profile;
  }
  return profile;
}

export function sanitizeCommunicationDoc(
  msg: Omit<CommunicationMessage, 'createdAt'>
): Record<string, unknown> {
  const fallbackId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const safeId =
    (msg.id || fallbackId).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || fallbackId;
  const safeSenderId = (msg.senderId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const safeRecipientId =
    (msg.recipientId || 'recipient').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || 'recipient';
  const safeSenderName = (msg.senderName || 'Staff').trim().slice(0, 120) || 'Staff';
  const safeBody = (msg.body || '-').trim().slice(0, 2500) || '-';

  return stripUndefinedFields({
    id: safeId,
    instituteId: msg.instituteId
      ? msg.instituteId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128)
      : undefined,
    senderId: safeSenderId,
    senderName: safeSenderName,
    senderRole: msg.senderRole,
    recipientId: safeRecipientId,
    recipientName: msg.recipientName ? msg.recipientName.trim().slice(0, 120) : undefined,
    recipientPhone: msg.recipientPhone ? msg.recipientPhone.trim().slice(0, 40) : undefined,
    studentId: msg.studentId
      ? msg.studentId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128)
      : undefined,
    batchId: msg.batchId
      ? msg.batchId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128)
      : undefined,
    channel: msg.channel,
    deliveryStatus: msg.deliveryStatus,
    subject: msg.subject ? msg.subject.trim().slice(0, 200) : undefined,
    body: safeBody,
    isTestAccount: msg.isTestAccount,
    read: msg.read,
  });
}
