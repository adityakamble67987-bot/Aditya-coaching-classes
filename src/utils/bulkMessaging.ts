import type {
  AttendanceRecord,
  Batch,
  BulkMessagingChannel,
  Enrollment,
  FeeRecord,
  MessageCategory,
  MessageDeliveryStatus,
  MessageLogEntry,
  MessageTemplate,
  MessagingConsent,
  UserProfile,
  UserRole,
} from '../types/meridian';
import { formatCurrency } from './currency';
import { getTodayIso, normalizeFeeRecord } from './feeManagement';
import { buildSmsLink, buildWhatsAppLink, cleanWhatsAppDigits } from './whatsapp';

export const SYSTEM_MESSAGE_TEMPLATES: MessageTemplate[] = [
  {
    id: 'tpl_fee_pending',
    name: 'Fee Pending Reminder',
    category: 'fee_pending',
    channel: 'whatsapp',
    body: 'Namaste {{parent_name}}, tuition fee for {{student_name}} ({{batch_name}}) of {{pending_amount}} is pending (Due: {{due_date}}). Kindly clear at {{institute_name}} desk.',
    variables: ['parent_name', 'student_name', 'batch_name', 'pending_amount', 'due_date', 'institute_name'],
    isSystemDefault: true,
    createdBy: 'system',
  },
  {
    id: 'tpl_fee_overdue',
    name: 'Overdue Fee & Late Fee Notice',
    category: 'fee_overdue',
    channel: 'whatsapp',
    body: 'Urgent Fee Notice ({{institute_name}}): {{student_name}} has overdue fee {{pending_amount}} + late fee {{late_fee}} (Total {{total_payable}}), overdue by {{days_overdue}} days. Please settle promptly.',
    variables: ['institute_name', 'student_name', 'pending_amount', 'late_fee', 'total_payable', 'days_overdue'],
    isSystemDefault: true,
    createdBy: 'system',
  },
  {
    id: 'tpl_absence_alert',
    name: 'Absence Alert',
    category: 'attendance',
    channel: 'sms',
    body: '{{institute_name}}: {{student_name}} was marked ABSENT in {{batch_name}} on {{session_date}}. Contact office if on planned leave.',
    variables: ['institute_name', 'student_name', 'batch_name', 'session_date'],
    isSystemDefault: true,
    createdBy: 'system',
  },
  {
    id: 'tpl_general_update',
    name: 'General Institute Announcement',
    category: 'general',
    channel: 'sms',
    body: '{{institute_name}} Update: Dear {{recipient_name}}, please check your portal for the latest class schedule and exam updates.',
    variables: ['institute_name', 'recipient_name'],
    isSystemDefault: true,
    createdBy: 'system',
  },
  {
    id: 'tpl_late_arrival',
    name: 'Student Late Arrival Alert',
    category: 'attendance',
    channel: 'whatsapp',
    body: 'Dear {{parent_name}}, your child {{student_name}} arrived late to {{batch_name}} today at {{institute_name}}. Please ensure punctual arrival.',
    variables: ['parent_name', 'student_name', 'batch_name', 'institute_name'],
    isSystemDefault: true,
    createdBy: 'system',
  },
  {
    id: 'tpl_attendance_update',
    name: 'Attendance Update Summary',
    category: 'attendance',
    channel: 'whatsapp',
    body: 'Namaste {{parent_name}}, attendance update for {{student_name}} ({{batch_name}}) on {{session_date}}. Check the Parent Portal for full history.',
    variables: ['parent_name', 'student_name', 'batch_name', 'session_date'],
    isSystemDefault: true,
    createdBy: 'system',
  },
  {
    id: 'tpl_exam_results',
    name: 'Examination Results Update',
    category: 'general',
    channel: 'whatsapp',
    body: 'Dear {{parent_name}}, examination results for {{student_name}} ({{batch_name}}) are now published on the {{institute_name}} Parent Portal.',
    variables: ['parent_name', 'student_name', 'batch_name', 'institute_name'],
    isSystemDefault: true,
    createdBy: 'system',
  },
  {
    id: 'tpl_student_progress',
    name: 'Student Progress Report Reminder',
    category: 'general',
    channel: 'whatsapp',
    body: 'Dear {{parent_name}}, the progress report for {{student_name}} is ready for review at {{institute_name}}. Please review remarks in the Parent Portal.',
    variables: ['parent_name', 'student_name', 'institute_name'],
    isSystemDefault: true,
    createdBy: 'system',
  },
  {
    id: 'tpl_parent_invite',
    name: 'Parent Portal Activation Invitation',
    category: 'general',
    channel: 'whatsapp',
    body: 'Welcome to {{institute_name}}! Dear {{parent_name}}, please activate your Parent Portal account linked to {{student_name}} using your secure invitation link.',
    variables: ['institute_name', 'parent_name', 'student_name'],
    isSystemDefault: true,
    createdBy: 'system',
  },
];

export const DEFAULT_MESSAGE_TEMPLATES = SYSTEM_MESSAGE_TEMPLATES;

export interface PlannedBulkDispatchItem {
  dedupKey: string;
  recipientId: string;
  recipientName: string;
  recipientRole: UserRole;
  recipientPhone?: string;
  studentId?: string;
  studentName?: string;
  batchId?: string;
  category: MessageCategory;
  subject: string;
  body: string;
  attachmentUrl?: string;
  attachmentType?: 'pdf' | 'image' | 'link';
  whatsappTemplateName?: string;
  manualShareUrl?: string;
  skipStatus?: Extract<MessageDeliveryStatus, 'skipped_duplicate' | 'skipped_opted_out'>;
  skipReason?: string;
  isTestData?: boolean;
}

export interface PlannedRecipient {
  dedupKey: string;
  recipientId: string;
  recipientName: string;
  recipientRole: UserRole;
  recipientPhone?: string;
  studentId?: string;
  studentName?: string;
  batchId?: string;
  subject: string;
  body: string;
  manualShareUrl?: string;
  optedOut: boolean;
  optOutReason?: string;
  isTestData?: boolean;
}

export function renderMessageTemplate(body: string, vars: Record<string, string>): string {
  return body.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    return vars[key] ?? '';
  });
}

export function isRecipientOptedOut(params: {
  consents: MessagingConsent[];
  userId: string;
  channel: BulkMessagingChannel;
  category: MessageCategory;
  user?: UserProfile;
}): { optedOut: boolean; reason?: string } {
  const rec = params.consents.find((c) => c.userId === params.userId);
  if (rec) {
    if (params.channel === 'whatsapp' && rec.whatsappOptIn === false) {
      return { optedOut: true, reason: rec.optOutReason || 'WhatsApp notifications opted out' };
    }
    if (params.channel === 'sms' && rec.smsOptIn === false) {
      return { optedOut: true, reason: rec.optOutReason || 'Normal SMS notifications opted out' };
    }
    if (params.category.startsWith('fee_') && rec.feeAlerts === false) {
      return { optedOut: true, reason: 'Fee reminder alerts opted out' };
    }
  }
  if (params.user) {
    if (params.channel === 'whatsapp' && params.user.whatsappNotifications === false) {
      return { optedOut: true, reason: 'User disabled WhatsApp updates in Settings' };
    }
    if (params.channel === 'sms' && params.user.smsNotifications === false) {
      return { optedOut: true, reason: 'User disabled Normal SMS updates in Settings' };
    }
  }
  return { optedOut: false };
}

export function buildBatchMessagingRecipients(params: {
  instituteName: string;
  category: MessageCategory;
  channel: BulkMessagingChannel;
  audience: 'students' | 'parents' | 'both' | 'custom';
  batchId?: string;
  sourceId?: string;
  subject: string;
  bodyTemplate: string;
  users: UserProfile[];
  batches: Batch[];
  enrollments: Enrollment[];
  fees: FeeRecord[];
  attendance: AttendanceRecord[];
  consents: MessagingConsent[];
  currencyCode?: string;
  dailyLateFee?: number;
  selectedRecipientIds?: string[];
  todayIso?: string;
}): PlannedRecipient[] {
  const todayIso = params.todayIso || getTodayIso();
  const currencyCode = params.currencyCode || 'INR';
  const dailyLateFee = params.dailyLateFee ?? 25;
  const userMap = new Map(params.users.map((u) => [u.uid, u]));
  const batchMap = new Map(params.batches.map((b) => [b.id, b]));
  const targetBatch = params.batchId ? batchMap.get(params.batchId) : undefined;

  const activeEnrollments = params.enrollments.filter(
    (e) => e.status !== 'inactive' && (!params.batchId || e.batchId === params.batchId)
  );
  const enrolledStudentIds = new Set(activeEnrollments.map((e) => e.studentId));

  const targetUsers: Array<{ user: UserProfile; linkedStudent?: UserProfile; fee?: FeeRecord }> = [];

  if (params.audience === 'custom' && params.selectedRecipientIds?.length) {
    const selectedSet = new Set(params.selectedRecipientIds);
    for (const u of params.users) {
      if (!selectedSet.has(u.uid) || u.isTestAccount) continue;
      const linkedStu =
        u.role === 'parent'
          ? params.users.find((s) => (u.linkedStudentIds || []).includes(s.uid))
          : u.role === 'student'
            ? u
            : undefined;
      targetUsers.push({ user: u, linkedStudent: linkedStu });
    }
  } else if (params.category.startsWith('fee_')) {
    const matchingFees = params.fees.filter((f) => {
      if (f.isTestData) return false;
      if (params.batchId && f.batchId !== params.batchId) return false;
      const norm = normalizeFeeRecord(f, todayIso, userMap, dailyLateFee);
      if (norm.remainingBalance <= 0 || norm.status === 'paid') return false;
      if (params.category === 'fee_overdue') return norm.status === 'overdue';
      if (params.category === 'fee_late') return norm.lateFee > 0;
      if (params.category === 'fee_pending') return norm.status === 'pending';
      if (params.category === 'fee_today_due') return f.dueDate === todayIso;
      return true;
    });

    for (const fee of matchingFees) {
      const stu = userMap.get(fee.studentId);
      if (!stu || stu.isTestAccount) continue;
      const parent = params.users.find(
        (u) => u.role === 'parent' && (u.linkedStudentIds || []).includes(stu.uid)
      );
      if ((params.audience === 'students' || params.audience === 'both') && cleanWhatsAppDigits(stu.phone)) {
        targetUsers.push({ user: stu, linkedStudent: stu, fee });
      }
      if (params.audience === 'parents' || params.audience === 'both') {
        if (parent) {
          targetUsers.push({ user: parent, linkedStudent: stu, fee });
        } else if (fee.parentPhone || stu.parentPhone) {
          targetUsers.push({
            user: {
              ...stu,
              uid: `parent_contact_${stu.uid}`,
              displayName: fee.parentName || `${stu.displayName}'s Parent`,
              phone: fee.parentPhone || stu.parentPhone || '',
              role: 'parent',
            },
            linkedStudent: stu,
            fee,
          });
        }
      }
    }
  } else {
    for (const stu of params.users) {
      if (stu.role !== 'student' || stu.isTestAccount) continue;
      if (params.batchId && !enrolledStudentIds.has(stu.uid)) continue;

      if (params.audience === 'students' || params.audience === 'both') {
        targetUsers.push({ user: stu, linkedStudent: stu });
      }
      if (params.audience === 'parents' || params.audience === 'both') {
        const parent = params.users.find(
          (u) => u.role === 'parent' && (u.linkedStudentIds || []).includes(stu.uid)
        );
        if (parent) {
          targetUsers.push({ user: parent, linkedStudent: stu });
        } else if (stu.parentPhone) {
          targetUsers.push({
            user: {
              ...stu,
              uid: `parent_contact_${stu.uid}`,
              displayName: `${stu.displayName}'s Parent`,
              phone: stu.parentPhone,
              role: 'parent',
            },
            linkedStudent: stu,
          });
        }
      }
    }
  }

  const seenDedup = new Set<string>();
  const out: PlannedRecipient[] = [];

  for (const item of targetUsers) {
    const stu = item.linkedStudent;
    const feeNorm = item.fee
      ? normalizeFeeRecord(item.fee, todayIso, userMap, dailyLateFee)
      : null;
    const batchName =
      targetBatch?.name ||
      (item.fee ? item.fee.batchName : undefined) ||
      (stu?.enrolledBatchIds?.[0] ? batchMap.get(stu.enrolledBatchIds[0])?.name : '') ||
      'Coaching Batch';

    const renderedBody = renderMessageTemplate(params.bodyTemplate, {
      institute_name: params.instituteName,
      recipient_name: item.user.displayName,
      parent_name: item.user.role === 'parent' ? item.user.displayName : 'Parent',
      student_name: stu?.displayName || item.user.displayName,
      batch_name: batchName,
      subject: targetBatch?.subject || 'Course',
      pending_amount: feeNorm ? formatCurrency(feeNorm.remainingBalance, currencyCode) : '',
      late_fee: feeNorm ? formatCurrency(feeNorm.lateFee, currencyCode) : '',
      total_payable: feeNorm ? formatCurrency(feeNorm.totalPayableWithLateFee, currencyCode) : '',
      days_overdue: feeNorm ? String(feeNorm.daysOverdue) : '0',
      due_date: item.fee?.dueDate || todayIso,
      session_date: todayIso,
    }).trim();

    const phone = item.user.phone || '';
    const dedupKey = `${params.channel}_${params.category}_${params.sourceId || params.batchId || todayIso}_${item.user.uid}_${stu?.uid || item.user.uid}`;
    if (seenDedup.has(dedupKey)) continue;
    seenDedup.add(dedupKey);

    const optCheck = isRecipientOptedOut({
      consents: params.consents,
      userId: item.user.uid,
      channel: params.channel,
      category: params.category,
      user: item.user,
    });

    const manualShareUrl =
      params.channel === 'whatsapp'
        ? buildWhatsAppLink(phone, renderedBody) || undefined
        : buildSmsLink(phone, renderedBody) || undefined;

    out.push({
      dedupKey,
      recipientId: item.user.uid,
      recipientName: item.user.displayName,
      recipientRole: item.user.role,
      recipientPhone: phone || undefined,
      studentId: stu?.uid,
      studentName: stu?.displayName,
      batchId: params.batchId || item.fee?.batchId,
      subject: params.subject,
      body: renderedBody,
      manualShareUrl,
      optedOut: optCheck.optedOut,
      optOutReason: optCheck.reason,
      isTestData: Boolean(item.user.isTestData || item.user.isTestAccount),
    });
  }

  return out;
}

export function summarizeCampaignLogs(logs: MessageLogEntry[]) {
  let queuedCount = 0;
  let sentCount = 0;
  let deliveredCount = 0;
  let failedCount = 0;
  let manualShareCount = 0;
  let blockedCount = 0;
  let skippedDuplicateCount = 0;
  let skippedOptOutCount = 0;

  for (const log of logs) {
    if (log.status === 'queued' || log.status === 'processing') queuedCount += 1;
    else if (log.status === 'sent') sentCount += 1;
    else if (log.status === 'delivered') deliveredCount += 1;
    else if (log.status === 'failed') failedCount += 1;
    else if (log.status === 'manual_share_required') manualShareCount += 1;
    else if (log.status === 'blocked_unconfigured') blockedCount += 1;
    else if (log.status === 'skipped_duplicate') skippedDuplicateCount += 1;
    else if (log.status === 'skipped_opted_out') skippedOptOutCount += 1;
  }

  return {
    totalRecipients: logs.length,
    queuedCount,
    sentCount,
    deliveredCount,
    failedCount,
    manualShareCount,
    blockedCount,
    skippedDuplicateCount,
    skippedOptOutCount,
  };
}

export async function processQueueWithRateLimitAndRetries(params: {
  logs: MessageLogEntry[];
  rateLimitDelayMs: number;
  maxAttempts: number;
  sendOne: (log: MessageLogEntry) => Promise<{
    status: MessageDeliveryStatus;
    providerMessageId?: string;
    errorReason?: string;
  }>;
}): Promise<MessageLogEntry[]> {
  const results: MessageLogEntry[] = [];
  for (let i = 0; i < params.logs.length; i += 1) {
    const log = params.logs[i];
    if (log.status !== 'queued') {
      results.push(log);
      continue;
    }

    let current: MessageLogEntry = { ...log };
    const limit = Math.max(1, params.maxAttempts || 1);
    for (let attempt = 1; attempt <= limit; attempt += 1) {
      const outcome = await params.sendOne(current);
      const nowIso = new Date().toISOString();
      current = {
        ...current,
        status: outcome.status,
        attempts: attempt,
        providerMessageId: outcome.providerMessageId ?? current.providerMessageId,
        errorReason: outcome.errorReason,
        sentAt:
          outcome.status === 'sent' || outcome.status === 'delivered'
            ? current.sentAt || nowIso
            : current.sentAt,
        deliveredAt: outcome.status === 'delivered' ? nowIso : current.deliveredAt,
        updatedAt: nowIso,
      };
      if (outcome.status !== 'failed') break;
    }
    results.push(current);

    if (i < params.logs.length - 1 && params.rateLimitDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, params.rateLimitDelayMs));
    }
  }
  return results;
}
