import { useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CalendarX2,
  Check,
  Clock,
  Copy,
  IndianRupee,
  MessageCircle,
  MessageSquare,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  AlertDispatchStatus,
  FeeRecord,
  Institute,
  SmartAlert,
  UserProfile,
} from '../types/meridian';
import { formatCurrency } from '../utils/currency';
import { cleanWhatsAppDigits, formatReadablePhone } from '../utils/whatsapp';
import type { DispatchModalPayload } from './MessageDispatchModal';
import { EmptyState } from './ui/DesignSystem';

type WorkspaceFilter =
  | 'all'
  | 'overdue_fee_alerts'
  | 'late_fee_alerts'
  | 'pending_fee_alerts'
  | 'absent_alerts'
  | 'late_arrival_alerts'
  | 'progress_reminders';

interface AlertsWorkspacePanelProps {
  title?: string;
  institute: Institute;
  alerts: SmartAlert[];
  fees?: FeeRecord[];
  users: UserProfile[];
  alertStatuses: Record<string, AlertDispatchStatus>;
  onUpdateAlertStatus: (alertId: string, nextStatus: AlertDispatchStatus) => void;
  onOpenDispatch: (payload: DispatchModalPayload) => void;
  onLogConfirmed?: (
    alert: SmartAlert,
    channel: 'whatsapp' | 'sms',
    finalMessage: string
  ) => Promise<void>;
  onInspectStudent?: (studentId: string) => void;
  onQuickRecordFeePayment?: (fee: FeeRecord) => void;
  defaultFilter?: WorkspaceFilter;
  compact?: boolean;
}

const STATUS_PILL: Record<AlertDispatchStatus, { label: string; cls: string }> = {
  new: { label: 'New Alert', cls: 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]' },
  message_prepared: { label: 'Message Prepared', cls: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]' },
  opened_whatsapp: { label: 'Opened in WhatsApp', cls: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]' },
  opened_sms: { label: 'Opened in SMS', cls: 'bg-[#F0F9FF] text-[#0369A1] border-[#BAE6FD]' },
  sent: { label: 'Sent', cls: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]' },
  dismissed: { label: 'Resolved', cls: 'bg-[#F1F5F9] text-[#64748B] border-[#CBD5E1]' },
};

export function AlertsWorkspacePanel({
  title = 'Alerts & Fee Reminder Dashboard',
  institute,
  alerts,
  fees = [],
  alertStatuses,
  onUpdateAlertStatus,
  onOpenDispatch,
  onLogConfirmed,
  onInspectStudent,
  onQuickRecordFeePayment,
  defaultFilter = 'all',
  compact = false,
}: AlertsWorkspacePanelProps) {
  const [filter, setFilter] = useState<WorkspaceFilter>(defaultFilter);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const feeMap = new Map(fees.map((f) => [f.id, f]));
  const getBucket = (a: SmartAlert): Exclude<WorkspaceFilter, 'all'> | null => {
    if (a.alertCategory === 'absent_alerts' || a.category === 'absence') return 'absent_alerts';
    if (a.alertCategory === 'late_arrival_alerts' || a.category === 'late_arrival') {
      return 'late_arrival_alerts';
    }
    if (a.alertCategory === 'late_fee_alerts' || a.category === 'late_fee') {
      return 'late_fee_alerts';
    }
    if (a.alertCategory === 'overdue_fee_alerts' || a.category === 'overdue_fee') {
      return 'overdue_fee_alerts';
    }
    if (
      a.alertCategory === 'pending_fee_alerts' ||
      a.category === 'pending_fee' ||
      a.category === 'upcoming_due'
    ) {
      return 'pending_fee_alerts';
    }
    if (a.alertCategory === 'progress_reminders' || a.category === 'progress_reminder') {
      return 'progress_reminders';
    }
    return null;
  };

  const actionableAlerts = alerts.filter((a) => {
    if (!getBucket(a)) return false;
    return alertStatuses[a.id] !== 'dismissed';
  });

  const overdueCount = actionableAlerts.filter((a) => getBucket(a) === 'overdue_fee_alerts').length;
  const lateFeeCount = actionableAlerts.filter((a) => getBucket(a) === 'late_fee_alerts').length;
  const pendingCount = actionableAlerts.filter((a) => getBucket(a) === 'pending_fee_alerts').length;
  const absentCount = actionableAlerts.filter((a) => getBucket(a) === 'absent_alerts').length;
  const lateArrivalCount = actionableAlerts.filter((a) => getBucket(a) === 'late_arrival_alerts').length;
  const progressCount = actionableAlerts.filter((a) => getBucket(a) === 'progress_reminders').length;

  const filtered = actionableAlerts.filter((a) =>
    filter === 'all' ? true : getBucket(a) === filter
  );
  const visible = compact ? filtered.slice(0, 12) : filtered;
  const currency = institute.currencyCode || 'INR';

  async function copyAlertMessage(alert: SmartAlert) {
    const msg = alert.preparedMessage || alert.message;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(msg);
      }
      setCopiedId(alert.id);
      setTimeout(() => setCopiedId(null), 2200);
    } catch {
      // Clipboard fallback handled gracefully via modal
    }
  }

  function triggerDispatch(alert: SmartAlert, chosenChannel: 'whatsapp' | 'sms') {
    const bucket = getBucket(alert);
    const categoryLabel =
      bucket === 'absent_alerts'
        ? 'Student Absent Alert'
        : bucket === 'late_arrival_alerts'
          ? 'Student Late Arrival Alert'
          : bucket === 'late_fee_alerts'
            ? 'Late Fee Alert'
            : bucket === 'overdue_fee_alerts'
              ? 'Fee Overdue Alert'
              : bucket === 'progress_reminders'
                ? 'Progress Report Reminder'
                : 'Pending Fee Alert';
    onOpenDispatch({
      alertId: alert.id,
      categoryLabel,
      categoryTone:
        bucket === 'absent_alerts' ||
        bucket === 'overdue_fee_alerts' ||
        bucket === 'late_fee_alerts'
          ? 'urgent'
          : bucket === 'progress_reminders'
            ? 'info'
            : 'warning',
      studentName: alert.studentName || 'Student',
      studentCode: alert.studentCode,
      batchName: alert.batchName,
      parentName: alert.parentName,
      parentRelationship: alert.parentRelationship,
      recipientPhone: alert.parentPhone,
      defaultMessage: alert.preparedMessage || alert.message,
      defaultChannel: chosenChannel,
      isDemoData: alert.isDemoData,
      onLogConfirmed: onLogConfirmed
        ? (ch, finalMsg) => onLogConfirmed(alert, ch, finalMsg)
        : undefined,
    });
  }

  return (
    <section className="surface-card overflow-hidden">
      <div className="px-5 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="font-display text-base sm:text-lg font-bold text-[#0F172A]">{title}</h2>
          <p className="text-xs text-[#64748B]">
            Pre-written WhatsApp &amp; Normal SMS alerts for overdue fees, late fees, pending dues, absences, late arrivals, and progress reminders. Review &amp; send manually.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'all' as const, label: `All (${actionableAlerts.length})` },
            { id: 'overdue_fee_alerts' as const, label: `Fee Overdue (${overdueCount})` },
            { id: 'late_fee_alerts' as const, label: `Late Fee (${lateFeeCount})` },
            { id: 'pending_fee_alerts' as const, label: `Pending Fee (${pendingCount})` },
            { id: 'absent_alerts' as const, label: `Student Absent (${absentCount})` },
            { id: 'late_arrival_alerts' as const, label: `Late Arrival (${lateArrivalCount})` },
            { id: 'progress_reminders' as const, label: `Progress Reminders (${progressCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                filter === tab.id
                  ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                  : 'bg-white border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={UserCheck}
          title="No active alerts in this filter"
          description="Attendance marks, unpaid fees, late fees, and scheduled progress reminders automatically prepare parent messages here for review."
        />
      ) : (
        <div className="divide-y divide-[#E2E8F0]">
          {visible.map((alert) => {
            const bucket = getBucket(alert) || 'pending_fee_alerts';
            const currentStatus: AlertDispatchStatus =
              alertStatuses[alert.id] || (alert.preparedMessage ? 'message_prepared' : 'new');
            const statusMeta = STATUS_PILL[currentStatus] || STATUS_PILL.new;
            const hasPhone = cleanWhatsAppDigits(alert.parentPhone).length >= 10;
            const linkedFee = alert.feeId ? feeMap.get(alert.feeId) : undefined;

            const Icon =
              bucket === 'absent_alerts'
                ? CalendarX2
                : bucket === 'overdue_fee_alerts' || bucket === 'late_fee_alerts'
                  ? AlertTriangle
                  : bucket === 'progress_reminders'
                    ? CalendarClock
                    : Clock;

            const toneIcon =
              bucket === 'absent_alerts' ||
              bucket === 'overdue_fee_alerts' ||
              bucket === 'late_fee_alerts'
                ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                : bucket === 'progress_reminders'
                  ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]'
                  : 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]';

            const categoryTag =
              bucket === 'absent_alerts'
                ? 'Student Absent'
                : bucket === 'late_arrival_alerts'
                  ? 'Late Arrival'
                  : bucket === 'late_fee_alerts'
                    ? 'Late Fee'
                    : bucket === 'overdue_fee_alerts'
                      ? 'Fee Overdue'
                      : bucket === 'progress_reminders'
                        ? 'Progress Reminder'
                        : 'Pending Fee';

            return (
              <div
                key={alert.id}
                className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#F8FAFC] transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${toneIcon}`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-[#0F172A]">
                        {alert.studentName || alert.title}
                      </p>
                      <span className="px-1.5 py-0.5 rounded bg-[#F1F5F9] border border-[#E2E8F0] text-[10px] font-semibold text-[#334155]">
                        {categoryTag}
                      </span>
                      {alert.studentCode && (
                        <span className="px-1.5 py-0.5 rounded bg-[#EFF6FF] border border-[#BFDBFE] font-mono-tabular text-[10px] font-bold text-[#1D4ED8]">
                          {alert.studentCode}
                        </span>
                      )}
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${statusMeta.cls}`}>
                        {statusMeta.label}
                      </span>
                    </div>

                    <p className="text-xs text-[#475569]">
                      {alert.batchName ? `${alert.batchName} · ` : ''}
                      {bucket === 'absent_alerts'
                        ? `Absent Date: ${alert.date}`
                        : bucket === 'late_arrival_alerts'
                          ? `Late Arrival Date: ${alert.date}`
                          : bucket === 'progress_reminders'
                            ? alert.message
                            : `Due Date: ${alert.dueDate || alert.date}${alert.amountDue ? ` · Outstanding: ${formatCurrency(alert.amountDue, currency)}` : ''}`}
                    </p>

                    <p className="text-xs text-[#64748B]">
                      Parent: <span className="font-semibold text-[#334155]">{alert.parentName || 'Linked Parent'}</span>
                      {alert.parentRelationship ? ` (${alert.parentRelationship})` : ''}
                      {' · '}
                      <span className="font-mono-tabular text-[#0F172A]">
                        {hasPhone ? formatReadablePhone(alert.parentPhone) : 'No mobile number'}
                      </span>
                    </p>

                    {alert.preparedMessage && (
                      <p className="text-[11px] text-[#334155] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 leading-relaxed">
                        {alert.preparedMessage.split('\n')[0]}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => triggerDispatch(alert, 'whatsapp')}
                    className="min-h-[34px] px-3 py-1.5 rounded-lg bg-[#16A34A] text-white text-xs font-semibold hover:bg-[#15803D] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Send WhatsApp</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => triggerDispatch(alert, 'sms')}
                    className="min-h-[34px] px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Send Normal SMS</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void copyAlertMessage(alert)}
                    className="min-h-[34px] px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-[#334155] text-xs font-semibold hover:bg-[#F1F5F9] inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedId === alert.id ? (
                      <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedId === alert.id ? 'Copied' : 'Copy Message'}</span>
                  </button>

                  {linkedFee && onQuickRecordFeePayment && (
                    <button
                      type="button"
                      onClick={() => onQuickRecordFeePayment(linkedFee)}
                      className="min-h-[34px] px-2.5 py-1.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] text-xs font-semibold hover:bg-[#DCFCE7] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <IndianRupee className="w-3.5 h-3.5" />
                      <span>Record Payment</span>
                    </button>
                  )}

                  {alert.studentId && onInspectStudent && (
                    <button
                      type="button"
                      onClick={() => onInspectStudent(alert.studentId!)}
                      className="min-h-[34px] px-2.5 py-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] text-xs font-semibold hover:bg-[#DBEAFE] cursor-pointer"
                    >
                      Profile
                    </button>
                  )}

                  <button
                    type="button"
                    aria-label="Resolve alert"
                    onClick={() => onUpdateAlertStatus(alert.id, 'dismissed')}
                    className="min-h-[34px] min-w-[34px] rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A] flex items-center justify-center cursor-pointer"
                    title="Dismiss / Resolve Alert"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
