import { useMemo, useState } from 'react';
import { ChevronRight, MessageCircle, MessageSquare } from 'lucide-react';
import type {
  CommunicationMessage,
  MessageLogEntry,
  UserRole,
} from '../types/meridian';
import {
  buildUnifiedMessageHistory,
  type UnifiedMessageRecord,
} from '../utils/messageHistory';
import { MessageDetailModal } from './MessageDetailModal';
import { EmptyState } from './ui/DesignSystem';

interface RecentMessagesCardProps {
  title?: string;
  subtitle?: string;
  communications?: CommunicationMessage[];
  messageLogs?: MessageLogEntry[];
  senderFallbackName?: string;
  senderFallbackRole?: UserRole;
  maxItems?: number;
  showFilterTabs?: boolean;
  emptyDescription?: string;
}

export function RecentMessagesCard({
  title = 'Recent Messages',
  subtitle = 'Complete SMS and WhatsApp message history. Click any message to view full details.',
  communications = [],
  messageLogs = [],
  senderFallbackName = 'Aditya Coaching Classes Desk',
  senderFallbackRole = 'owner',
  maxItems,
  showFilterTabs = true,
  emptyDescription = 'Dispatched WhatsApp and SMS records appear here with full delivery details.',
}: RecentMessagesCardProps) {
  const [channelFilter, setChannelFilter] = useState<'all' | 'whatsapp' | 'sms'>('all');
  const [selectedRecord, setSelectedRecord] = useState<UnifiedMessageRecord | null>(null);

  const allRecords = useMemo(
    () =>
      buildUnifiedMessageHistory({
        communications,
        messageLogs,
        senderFallbackName,
        senderFallbackRole,
      }),
    [communications, messageLogs, senderFallbackName, senderFallbackRole]
  );

  const whatsappCount = useMemo(
    () => allRecords.filter((r) => r.channel === 'whatsapp').length,
    [allRecords]
  );
  const smsCount = useMemo(
    () => allRecords.filter((r) => r.channel === 'sms').length,
    [allRecords]
  );

  const filteredRecords = useMemo(() => {
    const list =
      channelFilter === 'all'
        ? allRecords
        : allRecords.filter((r) => r.channel === channelFilter);
    return typeof maxItems === 'number' ? list.slice(0, maxItems) : list;
  }, [allRecords, channelFilter, maxItems]);

  return (
    <>
      <MessageDetailModal record={selectedRecord} onClose={() => setSelectedRecord(null)} />

      <section className="surface-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#1D4ED8]" />
              <span>{title}</span>
              <span className="font-mono-tabular text-xs font-semibold text-[#64748B]">
                ({allRecords.length})
              </span>
            </h3>
            <p className="text-xs text-[#64748B]">{subtitle}</p>
          </div>

          {showFilterTabs && (
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all' as const, label: `All (${allRecords.length})` },
                { id: 'whatsapp' as const, label: `WhatsApp (${whatsappCount})` },
                { id: 'sms' as const, label: `SMS (${smsCount})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setChannelFilter(tab.id)}
                  className={`min-h-[30px] px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                    channelFilter === tab.id
                      ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                      : 'bg-white border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {filteredRecords.length === 0 ? (
          <EmptyState icon={MessageSquare} title="No messages yet" description={emptyDescription} />
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {filteredRecords.map((rec) => (
              <button
                key={rec.id}
                type="button"
                onClick={() => setSelectedRecord(rec)}
                className="w-full text-left px-5 py-3.5 hover:bg-[#F8FAFC] transition-colors flex items-start justify-between gap-3 cursor-pointer"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${
                      rec.channel === 'sms'
                        ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]'
                        : 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                    }`}
                  >
                    {rec.channel === 'sms' ? (
                      <MessageSquare className="w-4 h-4" />
                    ) : (
                      <MessageCircle className="w-4 h-4" />
                    )}
                  </span>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs sm:text-sm font-bold text-[#0F172A] truncate">
                        {rec.recipientName}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-[#475569]">
                        {rec.recipientPhoneDisplay}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                          rec.channel === 'sms'
                            ? 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]'
                            : 'bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]'
                        }`}
                      >
                        {rec.channelLabel}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0] text-[10px] font-bold uppercase">
                        {rec.deliveryStatus}
                      </span>
                    </div>

                    <p className="text-xs text-[#475569] line-clamp-1">{rec.body}</p>

                    <p className="text-[11px] font-mono-tabular text-[#64748B]">
                      {rec.dateDisplay} · {rec.timeDisplay} · {rec.categoryLabel}
                    </p>
                  </div>
                </div>

                <span className="shrink-0 text-[#94A3B8] mt-1 inline-flex items-center gap-1 text-[11px] font-semibold">
                  <span className="hidden sm:inline text-[#1D4ED8]">View</span>
                  <ChevronRight className="w-4 h-4 text-[#1D4ED8]" />
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
