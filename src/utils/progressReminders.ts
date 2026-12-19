import type { ProgressReminder } from '../types/meridian';
import { getTodayIso } from './feeManagement';

export type ProgressReminderRecurrence = ProgressReminder['recurrence'];

export interface EnrichedProgressReminder extends ProgressReminder {
  isDueToday: boolean;
  isOverdue: boolean;
  daysUntil: number;
  recurrenceLabel: string;
}

export function getEndOfMonthIso(year: number, monthIndex0: number): string {
  const dt = new Date(Date.UTC(year, monthIndex0 + 1, 0));
  return dt.toISOString().slice(0, 10);
}

export function computeNextReminderDate(
  currentDateIso: string,
  recurrence: ProgressReminderRecurrence
): string {
  if (recurrence === 'none') return currentDateIso;
  const [yStr, mStr, dStr] = (currentDateIso || getTodayIso()).slice(0, 10).split('-');
  const year = Number(yStr) || new Date().getUTCFullYear();
  const month1 = Number(mStr) || 1;
  const day = Number(dStr) || 1;

  const targetMonthIndex0 = month1; // month1 is 1-based; next month 0-based index is month1
  const targetYear = year + Math.floor(targetMonthIndex0 / 12);
  const normalizedMonth0 = targetMonthIndex0 % 12;

  if (recurrence === 'month_end') {
    return getEndOfMonthIso(targetYear, normalizedMonth0);
  }

  const daysInTargetMonth = new Date(Date.UTC(targetYear, normalizedMonth0 + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, daysInTargetMonth);
  return new Date(Date.UTC(targetYear, normalizedMonth0, clampedDay)).toISOString().slice(0, 10);
}

function diffDaysBetweenIso(fromIso: string, toIso: string): number {
  const fromMs = Date.parse(`${(fromIso || '').slice(0, 10)}T00:00:00Z`);
  const toMs = Date.parse(`${(toIso || '').slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) return 0;
  return Math.round((toMs - fromMs) / 86400000);
}

export function formatRecurrenceLabel(recurrence: ProgressReminderRecurrence): string {
  if (recurrence === 'monthly') return 'Monthly Recurring';
  if (recurrence === 'month_end') return 'Month-End Recurring';
  return 'One-Time Date';
}

export function enrichAndSortProgressReminders(
  reminders: ProgressReminder[],
  todayIso = getTodayIso()
): EnrichedProgressReminder[] {
  return reminders
    .map((r) => {
      const dateStr = (r.reminderDate || todayIso).slice(0, 10);
      const daysUntil = diffDaysBetweenIso(todayIso, dateStr);
      const active = r.status !== 'completed';
      return {
        ...r,
        isDueToday: active && daysUntil === 0,
        isOverdue: active && daysUntil < 0,
        daysUntil,
        recurrenceLabel: formatRecurrenceLabel(r.recurrence),
      };
    })
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'scheduled' ? -1 : 1;
      return (a.reminderDate || '').localeCompare(b.reminderDate || '');
    });
}

export function buildProgressReportWhatsAppMessage(params: {
  instituteName: string;
  studentName: string;
  studentCode?: string;
  batchName?: string;
  attendanceRate: number;
  examAverage: number;
  latestRemark?: string;
  reportPeriod?: string;
  recipientRole: 'parent' | 'student';
}): string {
  const institute = params.instituteName?.trim() || 'Aditya Coaching Classes';
  const greeting =
    params.recipientRole === 'parent'
      ? `Dear Parent,`
      : `Dear ${params.studentName},`;
  const subjectLine =
    params.recipientRole === 'parent'
      ? `Please find the ${params.reportPeriod || 'monthly'} academic progress summary for ${params.studentName}${params.studentCode ? ` (${params.studentCode})` : ''}:`
      : `Here is your ${params.reportPeriod || 'monthly'} academic progress summary${params.batchName ? ` for ${params.batchName}` : ''}:`;

  return [
    greeting,
    subjectLine,
    `• Attendance: ${params.attendanceRate}%`,
    `• Exam Average: ${params.examAverage}%`,
    params.latestRemark ? `• Teacher Remark: ${params.latestRemark}` : '',
    `The detailed Progress Report PDF has been prepared by ${institute}.`,
    `Regards,`,
    institute,
  ]
    .filter(Boolean)
    .join('\n');
}
