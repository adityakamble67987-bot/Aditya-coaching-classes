import { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CalendarX2,
  Clock,
  Megaphone,
  MessageCircle,
  MessageSquare,
  X,
} from 'lucide-react';
import type { NotificationCenterCategory, SmartAlert } from '../types/meridian';
import type { DispatchModalPayload } from './MessageDispatchModal';
import { EmptyState } from './ui/DesignSystem';

interface SmartAlertsFeedProps {
  alerts: SmartAlert[];
  title?: string;
  compact?: boolean;
  onSelectTab?: (tabId: string) => void;
  onInspectStudent?: (studentId: string) => void;
  onOpenDispatch?: (payload: DispatchModalPayload) => void;
  onLogConfirmed?: (
    alert: SmartAlert,
    channel: 'whatsapp' | 'sms',
    finalMessage: string
  ) => Promise<void>;
}

const NOTIFICATION_CATEGORY_META: Record<
  NotificationCenterCategory,
  { label: string; icon: typeof Bell }
> = {
  overdue_fee_alerts: { label: 'Fee Overdue Alerts', icon: AlertTriangle },
  late_fee_alerts: { label: 'Late Fee Alerts', icon: AlertTriangle },
  pending_fee_alerts: { label: 'Pending Fee Alerts', icon: Clock },
  absent_alerts: { label: 'Student Absent Alerts', icon: CalendarX2 },
  late_arrival_alerts: { label: 'Student Late Arrival Alerts', icon: Clock },
  progress_reminders: { label: 'Progress Report Reminders', icon: CalendarClock },
  general: { label: 'General Institute Notifications', icon: Megaphone },
};

function resolveNotificationCategory(alert: SmartAlert): NotificationCenterCategory {
  if (alert.alertCategory) return alert.alertCategory;
  if (alert.category === 'absence') return 'absent_alerts';
  if (alert.category === 'late_arrival') return 'late_arrival_alerts';
  if (alert.category === 'late_fee') return 'late_fee_alerts';
  if (alert.category === 'overdue_fee') return 'overdue_fee_alerts';
  if (alert.category === 'pending_fee' || alert.category === 'upcoming_due') {
    return 'pending_fee_alerts';
  }
  if (alert.category === 'progress_reminder') return 'progress_reminders';
  return 'general';
}

export function SmartAlertsFeed({
  alerts,
  title = 'Notification Centre',
  compact = false,
  onSelectTab,
  onInspectStudent,
  onOpenDispatch,
  onLogConfirmed,
}: SmartAlertsFeedProps) {
  const [filterCat, setFilterCat] = useState<'all' | NotificationCenterCategory>('all');
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);

  const activeAlerts = alerts.filter((a) => !dismissedIds.includes(a.id));
  const visibleAlerts = activeAlerts.filter((a) =>
    filterCat === 'all' ? true : resolveNotificationCategory(a) === filterCat
  );
  const displayed = compact ? visibleAlerts.slice(0, 6) : visibleAlerts;

  return (
    <section className="surface-card overflow-hidden">
      <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#1D4ED8]" />
          <h2 className="font-display text-base sm:text-lg font-bold text-[#0F172A]">{title}</h2>
          <span className="px-2 py-0.5 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[11px] font-mono-tabular font-bold text-[#1D4ED8]">
            {activeAlerts.length}
          </span>
        </div>

        {!compact && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setFilterCat('all')}
              className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                filterCat === 'all'
                  ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                  : 'bg-white border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              All ({activeAlerts.length})
            </button>
            {(Object.keys(NOTIFICATION_CATEGORY_META) as NotificationCenterCategory[]).map(
              (cat) => {
                const count = activeAlerts.filter(
                  (a) => resolveNotificationCategory(a) === cat
                ).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFilterCat(cat)}
                    className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                      filterCat === cat
                        ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                        : 'bg-white border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {NOTIFICATION_CATEGORY_META[cat].label} ({count})
                  </button>
                );
              }
            )}
          </div>
        )}
      </div>

      {displayed.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No active notifications"
          description="Absent Alerts, Late Arrival Alerts, Fee Overdue Alerts, Late Fee Alerts, Pending Fee Alerts, and Progress Report Reminders appear here automatically."
        />
      ) : (
        <div className="divide-y divide-[#E2E8F0]">
          {displayed.map((alert) => {
            const cat = resolveNotificationCategory(alert);
            const meta = NOTIFICATION_CATEGORY_META[cat];
            const Icon = meta.icon;
            const toneClasses =
              alert.severity === 'urgent'
                ? 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'
                : alert.severity === 'warning'
                  ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]'
                  : alert.severity === 'success'
                    ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
                    : 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]';

            const openChannel = (ch: 'whatsapp' | 'sms') => {
              if (!onOpenDispatch || !alert.preparedMessage) return;
              onOpenDispatch({
                alertId: alert.id,
                categoryLabel: meta.label,
                categoryTone:
                  cat === 'pending_fee_alerts' || cat === 'late_arrival_alerts'
                    ? 'warning'
                    : cat === 'progress_reminders'
                      ? 'info'
                      : 'urgent',
                studentName: alert.studentName || 'Student',
                studentCode: alert.studentCode,
                batchName: alert.batchName,
                parentName: alert.parentName,
                parentRelationship: alert.parentRelationship,
                recipientPhone: alert.parentPhone,
                defaultMessage: alert.preparedMessage,
                defaultChannel: ch,
                isDemoData: alert.isDemoData,
                onLogConfirmed: onLogConfirmed
                  ? (confirmedCh, finalMsg) => onLogConfirmed(alert, confirmedCh, finalMsg)
                  : undefined,
              });
            };

            return (
              <div
                key={alert.id}
                className="px-5 py-3 flex items-start justify-between gap-3 hover:bg-[#F8FAFC] transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${toneClasses}`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs sm:text-sm font-semibold text-[#0F172A]">{alert.title}</p>
                      <span className="px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[10px] font-semibold text-[#475569]">
                        {meta.label}
                      </span>
                      <span className="text-[11px] font-mono-tabular text-[#64748B]">
                        {alert.date}
                      </span>
                    </div>
                    <p className="text-xs text-[#475569] leading-relaxed">{alert.message}</p>
                    <div className="flex flex-wrap gap-3 pt-1">
                      {alert.preparedMessage && onOpenDispatch && (
                        <>
                          <button
                            type="button"
                            onClick={() => openChannel('whatsapp')}
                            className="text-xs font-semibold text-[#16A34A] hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>WhatsApp Parent →</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openChannel('sms')}
                            className="text-xs font-semibold text-[#1D4ED8] hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>Normal SMS Parent →</span>
                          </button>
                        </>
                      )}
                      {alert.studentId && onInspectStudent && (
                        <button
                          type="button"
                          onClick={() => onInspectStudent(alert.studentId!)}
                          className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                        >
                          View Profile →
                        </button>
                      )}
                      {alert.actionTab && onSelectTab && (
                        <button
                          type="button"
                          onClick={() => onSelectTab(alert.actionTab!)}
                          className="text-xs font-semibold text-[#0369A1] hover:underline cursor-pointer"
                        >
                          {alert.actionLabel || 'Open'} →
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  aria-label="Dismiss alert"
                  onClick={() => setDismissedIds((prev) => [...prev, alert.id])}
                  className="p-1 text-[#94A3B8] hover:text-[#0F172A] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
