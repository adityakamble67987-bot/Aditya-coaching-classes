import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  MessageCircle,
  MessageSquare,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import type { AlertDispatchStatus } from '../types/meridian';
import {
  cleanWhatsAppDigits,
  formatReadablePhone,
  launchNativeSmsApp,
  launchWhatsAppChat,
} from '../utils/whatsapp';

export interface DispatchModalPayload {
  alertId?: string;
  categoryLabel: string;
  categoryTone?: 'urgent' | 'warning' | 'info';
  studentName: string;
  studentCode?: string;
  batchName?: string;
  parentName?: string;
  parentRelationship?: string;
  recipientPhone?: string;
  defaultMessage: string;
  defaultChannel?: 'whatsapp' | 'sms';
  isDemoData?: boolean;
  onLogConfirmed?: (channel: 'whatsapp' | 'sms', finalMessage: string) => Promise<void>;
}

interface MessageDispatchModalProps {
  open: boolean;
  payload: DispatchModalPayload | null;
  status?: AlertDispatchStatus;
  onStatusChange?: (alertId: string, nextStatus: AlertDispatchStatus) => void;
  onClose: () => void;
  queuePosition?: { current: number; total: number } | null;
}

const STATUS_BADGE: Record<AlertDispatchStatus, { label: string; cls: string }> = {
  new: { label: 'Ready for Review', cls: 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]' },
  message_prepared: { label: 'Ready for Confirmation', cls: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]' },
  opened_whatsapp: { label: 'WhatsApp Prepared', cls: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]' },
  opened_sms: { label: 'SMS Prepared', cls: 'bg-[#F0F9FF] text-[#0369A1] border-[#BAE6FD]' },
  sent: { label: 'Sent (Confirmed)', cls: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]' },
  dismissed: { label: 'Dismissed', cls: 'bg-[#F1F5F9] text-[#64748B] border-[#CBD5E1]' },
};

export function MessageDispatchModal({
  open,
  payload,
  status = 'message_prepared',
  onStatusChange,
  onClose,
  queuePosition = null,
}: MessageDispatchModalProps) {
  const [messageText, setMessageText] = useState('');
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'info' | 'error' | 'success'; text: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pendingChannel, setPendingChannel] = useState<'whatsapp' | 'sms' | null>(null);

  useEffect(() => {
    if (open && payload) {
      setMessageText(payload.defaultMessage);
      setCopied(false);
      setFeedback(null);
      setPendingChannel(payload.defaultChannel || null);
      if (payload.alertId && onStatusChange && status === 'new') {
        onStatusChange(payload.alertId, 'message_prepared');
      }
    }
  }, [open, payload]);

  if (!open || !payload) return null;

  const digits = cleanWhatsAppDigits(payload.recipientPhone);
  const formattedPhone = digits ? formatReadablePhone(payload.recipientPhone) : 'No valid +91 number on file';
  const badge = STATUS_BADGE[status] || STATUS_BADGE.message_prepared;

  async function handleCopy() {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(messageText);
      }
      setCopied(true);
      setFeedback({
        tone: 'info',
        text: 'Message copied to clipboard.',
      });
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setFeedback({
        tone: 'error',
        text: 'Clipboard access blocked. Please select and copy the message text manually.',
      });
    }
  }

  async function handleConfirmedSend(channelUsed: 'whatsapp' | 'sms') {
    if (!payload) return;
    setConfirming(true);
    setFeedback(null);
    try {
      if (channelUsed === 'whatsapp') {
        launchWhatsAppChat(payload.recipientPhone, messageText);
      } else {
        launchNativeSmsApp(payload.recipientPhone, messageText);
      }

      if (payload.onLogConfirmed) {
        await payload.onLogConfirmed(channelUsed, messageText);
      }
      if (payload.alertId && onStatusChange) {
        onStatusChange(payload.alertId, 'sent');
      }
      setPendingChannel(null);
      setFeedback({
        tone: 'success',
        text: `${channelUsed === 'whatsapp' ? 'WhatsApp' : 'SMS'} confirmed & sent to ${formattedPhone}. Recorded in Recent Messages.`,
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to save confirmation log.',
      });
    } finally {
      setConfirming(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#0F172A]/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Review and Send Message"
    >
      <div className="surface-card w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden border-[#CBD5E1] shadow-2xl">
        <div className="px-5 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] text-[10px] font-bold uppercase tracking-wider">
                {payload.categoryLabel}
              </span>
              <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${badge.cls}`}>
                {badge.label}
              </span>
              {queuePosition && queuePosition.total > 1 && (
                <span className="px-2 py-0.5 rounded-full border border-[#E2E8F0] bg-white text-[#334155] text-[10px] font-mono-tabular font-bold">
                  Student {queuePosition.current} of {queuePosition.total}
                </span>
              )}
            </div>
            <h2 className="font-display text-lg font-bold text-[#0F172A] truncate">
              Review &amp; Send Message · {payload.studentName}
            </h2>
            <p className="text-xs text-[#64748B] truncate">
              {payload.studentCode ? `${payload.studentCode} · ` : ''}
              {payload.batchName || 'Aditya Coaching Classes'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close message composer"
            className="min-w-[36px] min-h-[36px] rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 bg-white">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3.5">
            <div>
              <p className="text-[#64748B]">Recipient</p>
              <p className="font-semibold text-[#0F172A]">
                {payload.parentName || 'Linked Parent'}
                {payload.parentRelationship ? ` (${payload.parentRelationship})` : ''}
              </p>
            </div>
            <div>
              <p className="text-[#64748B]">Mobile Number (+91)</p>
              <p className={`font-mono-tabular font-semibold ${digits ? 'text-[#0F172A]' : 'text-[#DC2626]'}`}>
                {formattedPhone}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="dispatch-message-body" className="text-xs font-semibold text-[#334155]">
                Prepared Message (Review &amp; edit before sending)
              </label>
              <button
                type="button"
                onClick={() => setMessageText(payload.defaultMessage)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Template</span>
              </button>
            </div>
            <textarea
              id="dispatch-message-body"
              rows={6}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              className="w-full input-field p-3 text-xs sm:text-sm leading-relaxed font-sans"
            />
            <p className="text-[11px] text-[#64748B]">
              Explicit confirmation is required before sending. Messages are never dispatched automatically.
            </p>
          </div>

          {pendingChannel && (
            <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-3.5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-semibold text-[#1E3A8A]">
                Confirm sending {pendingChannel === 'whatsapp' ? 'WhatsApp' : 'SMS'} message to{' '}
                <span className="font-mono-tabular">{formattedPhone}</span>?
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPendingChannel(null)}
                  className="min-h-[32px] px-3 py-1 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={confirming}
                  onClick={() => void handleConfirmedSend(pendingChannel)}
                  className="min-h-[32px] px-3.5 py-1 rounded-lg bg-[#16A34A] text-white text-xs font-bold hover:bg-[#15803D] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{confirming ? 'Sending...' : 'Confirm & Send'}</span>
                </button>
              </div>
            </div>
          )}

          {feedback && (
            <div
              role="status"
              className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2 ${
                feedback.tone === 'error'
                  ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                  : feedback.tone === 'success'
                    ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                    : 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1E40AF]'
              }`}
            >
              {feedback.tone === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span className="leading-relaxed">{feedback.text}</span>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPendingChannel('whatsapp')}
              disabled={!digits || confirming}
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#16A34A] text-white text-xs font-semibold hover:bg-[#15803D] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Send WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={() => setPendingChannel('sms')}
              disabled={!digits || confirming}
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Send SMS</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopy()}
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-[#334155] text-xs font-semibold hover:bg-[#F1F5F9] inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-[#334155] text-xs font-semibold hover:bg-[#F1F5F9] cursor-pointer"
          >
            {queuePosition && queuePosition.current < queuePosition.total ? 'Skip / Next' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
}
