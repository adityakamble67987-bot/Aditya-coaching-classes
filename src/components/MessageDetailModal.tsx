import { useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  MessageCircle,
  MessageSquare,
  Phone,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import type { UnifiedMessageRecord } from '../utils/messageHistory';

interface MessageDetailModalProps {
  record: UnifiedMessageRecord | null;
  onClose: () => void;
}

export function MessageDetailModal({ record, onClose }: MessageDetailModalProps) {
  const [copied, setCopied] = useState(false);

  if (!record) return null;

  async function handleCopy() {
    if (!record) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(record.body);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#0F172A]/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Message details for ${record.recipientName}`}
    >
      <div className="surface-card w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden border-[#CBD5E1] shadow-2xl">
        <div className="px-5 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wide ${
                  record.channel === 'sms'
                    ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]'
                    : 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                }`}
              >
                {record.channel === 'sms' ? (
                  <MessageSquare className="w-3 h-3" />
                ) : (
                  <MessageCircle className="w-3 h-3" />
                )}
                <span>{record.channelLabel}</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] text-[10px] font-bold uppercase">
                <CheckCircle2 className="w-3 h-3" />
                <span>{record.deliveryStatus}</span>
              </span>
              <span className="px-2 py-0.5 rounded-full border border-[#E2E8F0] bg-white text-[#475569] text-[10px] font-semibold">
                {record.categoryLabel}
              </span>
            </div>
            <h2 className="font-display text-lg font-bold text-[#0F172A] truncate">
              {record.subject}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close message details"
            className="min-w-[36px] min-h-[36px] rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 bg-white text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3.5">
            <div className="space-y-1">
              <p className="text-[#64748B] flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5 text-[#1D4ED8]" />
                <span>Sender Details</span>
              </p>
              <p className="font-semibold text-[#0F172A]">{record.senderDetail}</p>
            </div>
            <div className="space-y-1">
              <p className="text-[#64748B] flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-[#15803D]" />
                <span>Receiver Name</span>
              </p>
              <p className="font-semibold text-[#0F172A]">
                {record.recipientName}
                {record.studentName && record.studentName !== record.recipientName
                  ? ` (Student: ${record.studentName})`
                  : ''}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-[#64748B] flex items-center gap-1">
                <Phone className="w-3.5 h-3.5 text-[#0F766E]" />
                <span>Mobile Number</span>
              </p>
              <p className="font-mono-tabular font-semibold text-[#0F172A]">
                {record.recipientPhoneDisplay}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-[#64748B] flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-[#B45309]" />
                <span>Date &amp; Time</span>
              </p>
              <p className="font-mono-tabular font-semibold text-[#0F172A] flex items-center gap-1.5">
                <span>{record.dateDisplay}</span>
                <span className="text-[#94A3B8]">·</span>
                <Clock className="w-3 h-3 text-[#64748B]" />
                <span>{record.timeDisplay}</span>
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#334155]">Complete Message Content</p>
            <div className="surface-inset p-4 text-xs sm:text-sm text-[#0F172A] leading-relaxed whitespace-pre-wrap">
              {record.body}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="min-h-[36px] px-3.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-[#334155] text-xs font-semibold hover:bg-[#F1F5F9] inline-flex items-center gap-1.5 cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-[#16A34A]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copied ? 'Copied' : 'Copy Message'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] px-4 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
