import type {
  CommunicationMessage,
  MessageDeliveryStatus,
  MessageLogEntry,
  UserRole,
} from '../types/meridian';
import { formatReadablePhone } from './whatsapp';

export interface UnifiedMessageRecord {
  id: string;
  source: 'communication' | 'campaign_log';
  channel: 'whatsapp' | 'sms';
  channelLabel: 'WhatsApp' | 'SMS';
  senderName: string;
  senderRole: UserRole | 'system';
  senderDetail: string;
  recipientId: string;
  recipientName: string;
  recipientRole: UserRole;
  recipientPhone: string;
  recipientPhoneDisplay: string;
  studentId?: string;
  studentName?: string;
  subject: string;
  body: string;
  sentAtIso: string;
  dateDisplay: string;
  timeDisplay: string;
  deliveryStatus: string;
  rawStatus: string;
  categoryLabel: string;
  isDemoData: boolean;
}

function formatDateTimeParts(iso?: string): { dateDisplay: string; timeDisplay: string } {
  if (!iso) return { dateDisplay: '—', timeDisplay: '—' };
  const dateObj = new Date(iso);
  if (Number.isNaN(dateObj.getTime())) {
    return { dateDisplay: iso.slice(0, 10), timeDisplay: '—' };
  }
  const dateDisplay = iso.slice(0, 10);
  const timeDisplay = dateObj.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return { dateDisplay, timeDisplay };
}

export function formatDeliveryStatusLabel(
  status?: MessageDeliveryStatus | CommunicationMessage['deliveryStatus'] | string
): string {
  switch (status) {
    case 'delivered':
    case 'confirmed':
      return 'Delivered';
    case 'sent':
      return 'Sent';
    case 'processing':
      return 'Sending';
    case 'queued':
      return 'Queued';
    case 'failed':
      return 'Failed';
    case 'manual_share_required':
    case 'previewed':
      return 'Prepared / Dispatched';
    case 'blocked_unconfigured':
      return 'Gateway Pending';
    case 'skipped_duplicate':
      return 'Skipped Duplicate';
    case 'skipped_opted_out':
      return 'Opted Out';
    default:
      return 'Sent';
  }
}

export function formatCategoryLabel(category?: string): string {
  switch (category) {
    case 'attendance':
      return 'Absence Alert';
    case 'fee_pending':
      return 'Pending Fee';
    case 'fee_overdue':
      return 'Overdue Fee';
    case 'fee_late':
      return 'Late Fee';
    case 'fee_today_due':
      return 'Fee Due Today';
    case 'progress_report':
      return 'Progress Report';
    default:
      return 'General Message';
  }
}

export function buildUnifiedMessageHistory(params: {
  communications?: CommunicationMessage[];
  messageLogs?: MessageLogEntry[];
  senderFallbackName?: string;
  senderFallbackRole?: UserRole;
}): UnifiedMessageRecord[] {
  const {
    communications = [],
    messageLogs = [],
    senderFallbackName = 'Aditya Coaching Classes Desk',
    senderFallbackRole = 'owner',
  } = params;

  const records: UnifiedMessageRecord[] = [];
  const seenSignatures = new Set<string>();

  for (const log of messageLogs) {
    const sentAtIso = log.sentAt || log.createdAt || new Date().toISOString();
    const { dateDisplay, timeDisplay } = formatDateTimeParts(sentAtIso);
    const channel: 'whatsapp' | 'sms' = log.channel === 'sms' ? 'sms' : 'whatsapp';
    const sig = `${channel}|${log.recipientId}|${log.body.slice(0, 80)}|${sentAtIso.slice(0, 16)}`;
    seenSignatures.add(sig);

    const phone = log.recipientPhone || '';
    records.push({
      id: `log_${log.id}`,
      source: 'campaign_log',
      channel,
      channelLabel: channel === 'sms' ? 'SMS' : 'WhatsApp',
      senderName: senderFallbackName,
      senderRole: senderFallbackRole,
      senderDetail: `${senderFallbackName} (${senderFallbackRole.toUpperCase()})`,
      recipientId: log.recipientId,
      recipientName: log.recipientName,
      recipientRole: log.recipientRole,
      recipientPhone: phone,
      recipientPhoneDisplay: phone ? formatReadablePhone(phone) : 'Not set',
      studentId: log.studentId,
      studentName: log.studentName,
      subject: log.subject || formatCategoryLabel(log.category),
      body: log.body,
      sentAtIso,
      dateDisplay,
      timeDisplay,
      deliveryStatus: formatDeliveryStatusLabel(log.status),
      rawStatus: log.status,
      categoryLabel: formatCategoryLabel(log.category),
      isDemoData: Boolean(log.isTestData),
    });
  }

  for (const msg of communications) {
    const channel: 'whatsapp' | 'sms' = msg.channel === 'sms' ? 'sms' : 'whatsapp';
    const sentAtIso = msg.createdAt || new Date().toISOString();
    const sig = `${channel}|${msg.recipientId}|${msg.body.slice(0, 80)}|${sentAtIso.slice(0, 16)}`;
    if (seenSignatures.has(sig)) continue;
    seenSignatures.add(sig);

    const { dateDisplay, timeDisplay } = formatDateTimeParts(sentAtIso);
    const phone = msg.recipientPhone || '';
    records.push({
      id: `comm_${msg.id}`,
      source: 'communication',
      channel,
      channelLabel: channel === 'sms' ? 'SMS' : 'WhatsApp',
      senderName: msg.senderName || senderFallbackName,
      senderRole: msg.senderRole || 'owner',
      senderDetail: `${msg.senderName || senderFallbackName} (${(msg.senderRole || 'owner').toUpperCase()})`,
      recipientId: msg.recipientId,
      recipientName: msg.recipientName || msg.recipientId,
      recipientRole: 'parent',
      recipientPhone: phone,
      recipientPhoneDisplay: phone ? formatReadablePhone(phone) : 'Not set',
      studentId: msg.studentId,
      subject: msg.subject || 'Direct Message',
      body: msg.body,
      sentAtIso,
      dateDisplay,
      timeDisplay,
      deliveryStatus: formatDeliveryStatusLabel(msg.deliveryStatus || 'sent'),
      rawStatus: msg.deliveryStatus || 'sent',
      categoryLabel:
        /absent/i.test(msg.subject || '') || /absent/i.test(msg.body)
          ? 'Absence Alert'
          : /progress/i.test(msg.subject || '')
            ? 'Progress Report'
            : /fee|overdue|late/i.test(msg.subject || '')
              ? 'Fee Reminder'
              : 'Direct Message',
      isDemoData: Boolean(msg.isTestAccount),
    });
  }

  return records.sort((a, b) => b.sentAtIso.localeCompare(a.sentAtIso));
}
