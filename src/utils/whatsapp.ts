import type {
  AttendanceRecord,
  AttendanceStatus,
  ExamResult,
  FeeRecord,
  Institute,
  UserProfile,
} from '../types/meridian';
import { formatCurrency } from './currency';

export function cleanWhatsAppDigits(phone?: string): string {
  if (!phone) return '';
  if (/dummy|not set/i.test(phone)) return '';
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return '';
}

export const sanitizePhoneForWhatsApp = cleanWhatsAppDigits;

export function formatReadablePhone(phone?: string): string {
  if (!phone) return '';
  if (/dummy|not set/i.test(phone)) return '';
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.length === 10) return `+91 ${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+91 ${digits.slice(2)}`;
  if (digits.length >= 8) return phone.startsWith('+') ? phone : `+${digits}`;
  return phone.trim();
}

export const formatIndianPhoneDisplay = formatReadablePhone;

export function isWhatsAppReadyRecipient(user: Pick<UserProfile, 'phone' | 'whatsappNotifications'>): boolean {
  return cleanWhatsAppDigits(user.phone).length >= 10 && user.whatsappNotifications !== false;
}

export function isSmsReadyRecipient(user: Pick<UserProfile, 'phone' | 'smsNotifications'>): boolean {
  return cleanWhatsAppDigits(user.phone).length >= 10 && user.smsNotifications !== false;
}

export function getWhatsAppProviderModeSummary(institute: Institute): {
  cloudReady: boolean;
  enabled: boolean;
  mode: 'cloud_api' | 'manual_fallback' | 'disabled';
  title: string;
  description: string;
} {
  const enabled = institute.whatsappEnabled !== false;
  const cloudReady = Boolean(enabled && institute.whatsappCloudConfigured);
  if (!enabled) {
    return {
      cloudReady: false,
      enabled: false,
      mode: 'disabled',
      title: 'WhatsApp Messaging Paused',
      description: 'Enable Individual Student/Parent WhatsApp Messaging in Institute Settings to resume WhatsApp links.',
    };
  }
  if (cloudReady) {
    return {
      cloudReady: true,
      enabled: true,
      mode: 'cloud_api',
      title: 'WhatsApp Business Cloud API Connected',
      description: 'Messages dispatch via WhatsApp Cloud API with automatic wa.me direct chat fallback.',
    };
  }
  return {
    cloudReady: false,
    enabled: true,
    mode: 'manual_fallback',
    title: 'Direct WhatsApp Chat Mode (wa.me)',
    description: 'WhatsApp opens pre-filled chats directly via wa.me or dispatches through Cloud API once configured.',
  };
}

export const getWhatsAppShareModeSummary = getWhatsAppProviderModeSummary;

export function buildWhatsAppLink(phone: string | undefined, message: string): string {
  const digits = cleanWhatsAppDigits(phone);
  if (!digits) return '';
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export const buildWhatsAppShareUrl = buildWhatsAppLink;

export function buildSmsLink(phone: string | undefined, message: string): string {
  const digits = cleanWhatsAppDigits(phone);
  if (!digits) return '';
  return `sms:+${digits}?body=${encodeURIComponent(message)}`;
}

export const buildSmsShareUrl = buildSmsLink;

export interface LaunchDispatchResult {
  launched: boolean;
  url: string;
  formattedPhone: string;
  error?: string;
}

export function launchWhatsAppChat(
  phone: string | undefined,
  message: string
): LaunchDispatchResult {
  const digits = cleanWhatsAppDigits(phone);
  const formattedPhone = formatReadablePhone(phone);
  if (!digits) {
    return {
      launched: false,
      url: '',
      formattedPhone: formattedPhone || 'Not set',
      error: 'Valid 10-digit Indian mobile number (+91) is required to open WhatsApp.',
    };
  }
  const url = `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
  if (typeof document !== 'undefined' && document.body) {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    return { launched: true, url, formattedPhone };
  }
  return { launched: false, url, formattedPhone, error: 'Browser document unavailable.' };
}

export function launchNativeSmsApp(
  phone: string | undefined,
  message: string
): LaunchDispatchResult {
  const digits = cleanWhatsAppDigits(phone);
  const formattedPhone = formatReadablePhone(phone);
  if (!digits) {
    return {
      launched: false,
      url: '',
      formattedPhone: formattedPhone || 'Not set',
      error: 'Valid 10-digit Indian mobile number (+91) is required to open the SMS app.',
    };
  }
  // Never pass target="_blank" to sms: links — opening sms: in _blank leaves an empty about:blank tab.
  const url = `sms:+${digits}?body=${encodeURIComponent(message)}`;
  if (typeof document !== 'undefined' && document.body) {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    return { launched: true, url, formattedPhone };
  }
  return { launched: false, url, formattedPhone, error: 'Browser document unavailable.' };
}

export function buildAbsenceWhatsAppText(params: {
  instituteName: string;
  studentName: string;
  batchName: string;
  sessionDate: string;
  status?: AttendanceStatus;
  parentName?: string;
}): string {
  const institute = params.instituteName?.trim() || 'Aditya Coaching Classes';
  const status = params.status || 'absent';
  if (status === 'present') {
    return [
      'Dear Parent,',
      `This is to inform you that your child ${params.studentName} was marked PRESENT on ${params.sessionDate} in ${params.batchName} at ${institute}.`,
      'Thank you for ensuring regular attendance.',
      'Regards,',
      `${institute}.`,
    ].join('\n');
  }
  if (status === 'absent') {
    return `Dear Parent, your child ${params.studentName} was absent today at ${institute}. Please contact us if you have any concerns.`;
  }
  if (status === 'late') {
    return `Dear Parent, your child ${params.studentName} arrived late to class today.`;
  }
  const statusWord = status.toUpperCase();
  return [
    'Dear Parent,',
    `This is to inform you that your child ${params.studentName} was marked ${statusWord} on ${params.sessionDate} in ${params.batchName} at ${institute}.`,
    `Please contact ${institute} if you have any concerns.`,
  ].join('\n');
}

export const buildAttendanceWhatsAppMessage = buildAbsenceWhatsAppText;

export function buildFeeReminderWhatsAppText(params: {
  instituteName: string;
  studentName: string;
  fee?: FeeRecord;
  title?: string;
  amount?: number;
  lateFee?: number;
  dueDate?: string;
  currencyCode: string;
  lateFeeAmount?: number;
  parentName?: string;
  isOverdue?: boolean;
  isLateFee?: boolean;
}): string {
  const institute = params.instituteName?.trim() || 'Aditya Coaching Classes';
  const remaining = params.fee
    ? Math.max(0, Math.max(0, params.fee.amount - (params.fee.discountAmount || 0)) - (params.fee.paidAmount || 0))
    : Math.max(0, params.amount || 0);
  const lateFee = Math.max(0, params.lateFeeAmount ?? params.lateFee ?? 0);
  const totalPayable = remaining + lateFee;
  const effectiveCurrency = params.fee?.currencyCode || params.currencyCode || 'INR';
  const effectiveDueDate = params.fee?.dueDate || params.dueDate || 'the due date';
  const todayIso = new Date().toISOString().slice(0, 10);
  const overdue =
    params.isOverdue !== undefined
      ? params.isOverdue
      : params.fee?.status === 'overdue' ||
        Boolean(params.fee?.dueDate && params.fee.dueDate < todayIso && remaining > 0);
  const formattedAmount = formatCurrency(totalPayable, effectiveCurrency);

  if (params.isLateFee) {
    const formattedLateFee = formatCurrency(lateFee, effectiveCurrency);
    return [
      `Dear Parent, a late fee has been added to ${params.studentName}'s pending fee account. Please check the updated fee details.`,
      lateFee > 0 ? `Late Fee Added: ${formattedLateFee} · Updated Total Due: ${formattedAmount} (Due Date: ${effectiveDueDate}).` : '',
      `Regards, ${institute}.`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (overdue) {
    return [
      `Dear Parent, the fee payment for ${params.studentName} is overdue. Please clear the outstanding amount.`,
      totalPayable > 0 ? `Outstanding Balance: ${formattedAmount} (Due Date: ${effectiveDueDate}).` : '',
      `Regards, ${institute}.`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  return [
    `Dear Parent, the fee payment for ${params.studentName} is currently pending. Kindly complete the payment.`,
    totalPayable > 0 ? `Pending Amount: ${formattedAmount} (Due Date: ${effectiveDueDate}).` : '',
    `Regards, ${institute}.`,
  ]
    .filter(Boolean)
    .join('\n');
}

export const buildFeeReminderWhatsAppMessage = buildFeeReminderWhatsAppText;

export function buildProgressReminderAlertMessage(studentName: string): string {
  return `Dear Parent, the progress report for ${studentName} is ready for review.`;
}

export function buildNoticeWhatsAppText(params: {
  instituteName: string;
  title: string;
  body: string;
}): string {
  return `${params.instituteName} Notice — ${params.title}\n\n${params.body}`;
}

export function buildExamResultWhatsAppText(params: {
  instituteName: string;
  studentName: string;
  exam: ExamResult;
}): string {
  const pct = params.exam.maxScore > 0 ? Math.round((params.exam.score / params.exam.maxScore) * 100) : 0;
  return [
    `Exam Result · ${params.instituteName}`,
    `Student: ${params.studentName}`,
    `${params.exam.examTitle} (${params.exam.subject}): ${params.exam.score}/${params.exam.maxScore} (${pct}% · Grade ${params.exam.grade})`,
    params.exam.remarks ? `Remarks: ${params.exam.remarks}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildStudentAttendanceSummaryText(params: {
  instituteName: string;
  studentName: string;
  records: AttendanceRecord[];
}): string {
  const total = params.records.length;
  const present = params.records.filter((r) => r.status === 'present' || r.status === 'late').length;
  const pct = total > 0 ? Math.round((present / total) * 100) : 0;
  return `${params.instituteName}: Attendance summary for ${params.studentName} — ${present}/${total} sessions (${pct}%).`;
}
