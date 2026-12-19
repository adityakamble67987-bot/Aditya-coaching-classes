import { useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  MessageCircle,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type {
  AttendanceRecord,
  Batch,
  BulkMessagingChannel,
  CommunicationMessage,
  Enrollment,
  FeeRecord,
  Institute,
  MessageCampaign,
  MessageCategory,
  MessageDeliveryStatus,
  MessageLogEntry,
  MessageTemplate,
  MessagingConsent,
  UserProfile,
} from '../types/meridian';
import type { ProviderStatusResponse } from '../services/messagingApi';
import {
  buildBatchMessagingRecipients,
  SYSTEM_MESSAGE_TEMPLATES,
  type PlannedBulkDispatchItem,
} from '../utils/bulkMessaging';
import {
  cleanWhatsAppDigits,
  formatReadablePhone,
  launchNativeSmsApp,
  launchWhatsAppChat,
} from '../utils/whatsapp';
import { RecentMessagesCard } from './RecentMessagesCard';
import { ConfirmDialog, ToastBanner } from './ui/DesignSystem';

export interface CustomCampaignDispatchRequest {
  title: string;
  category: MessageCategory;
  audience: 'students' | 'parents' | 'both' | 'custom';
  channel: BulkMessagingChannel;
  batchId?: string;
  batchName?: string;
  segment?: string;
  templateId?: string;
  planItems: PlannedBulkDispatchItem[];
}

export function DeliveryStatusBadge({ status }: { status: MessageDeliveryStatus }) {
  const styles: Record<MessageDeliveryStatus, { label: string; cls: string }> = {
    queued: {
      label: 'Queued',
      cls: 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]',
    },
    processing: {
      label: 'Sending',
      cls: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
    },
    sent: {
      label: 'Sent',
      cls: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]',
    },
    delivered: {
      label: 'Delivered',
      cls: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]',
    },
    failed: {
      label: 'Failed',
      cls: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
    },
    manual_share_required: {
      label: 'Manual Link Ready',
      cls: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    },
    blocked_unconfigured: {
      label: 'Gateway Pending',
      cls: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    },
    skipped_duplicate: {
      label: 'Skipped Duplicate',
      cls: 'bg-[#F8FAFC] text-[#64748B] border-[#E2E8F0]',
    },
    skipped_opted_out: {
      label: 'Opted Out',
      cls: 'bg-[#F8FAFC] text-[#64748B] border-[#E2E8F0]',
    },
  };
  const cfg = styles[status] || styles.queued;
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wide ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
}

interface MessageCenterPanelProps {
  role: 'owner' | 'teacher';
  institute: Institute;
  currentUser: UserProfile;
  users: UserProfile[];
  batches: Batch[];
  enrollments: Enrollment[];
  fees?: FeeRecord[];
  attendance: AttendanceRecord[];
  messageTemplates: MessageTemplate[];
  messagingConsents: MessagingConsent[];
  messageCampaigns: MessageCampaign[];
  messageLogs: MessageLogEntry[];
  communications?: CommunicationMessage[];
  providerStatus?: ProviderStatusResponse;
  onDispatchCampaign: (
    req: CustomCampaignDispatchRequest
  ) => Promise<void | { campaign: MessageCampaign; logs: MessageLogEntry[] }>;
  onRetryCampaign?: (campaignId: string) => Promise<void>;
  onSaveTemplate?: (
    tpl: Omit<MessageTemplate, 'createdAt' | 'updatedAt'>,
    isExisting: boolean
  ) => Promise<void>;
  onUpsertConsent?: (consent: Omit<MessagingConsent, 'createdAt' | 'updatedAt'>) => Promise<void>;
}

export function MessageCenterPanel({
  role,
  institute,
  currentUser,
  users,
  batches,
  enrollments,
  fees = [],
  attendance,
  messageTemplates,
  messagingConsents,
  messageCampaigns,
  messageLogs,
  communications = [],
  providerStatus,
  onDispatchCampaign,
  onRetryCampaign,
  onSaveTemplate,
  onUpsertConsent,
}: MessageCenterPanelProps) {
  const templates = messageTemplates.length > 0 ? messageTemplates : SYSTEM_MESSAGE_TEMPLATES;

  const accessibleBatches = useMemo(() => {
    if (role === 'owner') return batches;
    const assignedIds = new Set(currentUser.assignedBatchIds || []);
    return batches.filter(
      (b) =>
        b.teacherId === currentUser.uid ||
        (currentUser.linkedProfileUid && b.teacherId === currentUser.linkedProfileUid) ||
        assignedIds.has(b.id)
    );
  }, [role, currentUser, batches]);

  const contactableUsers = useMemo(() => {
    const supersededStubs = new Set(
      users.map((u) => u.linkedProfileUid).filter((v): v is string => Boolean(v))
    );
    return users
      .filter((u) => {
        if (supersededStubs.has(u.uid)) return false;
        if (role === 'owner') {
          return u.role === 'student' || u.role === 'parent' || u.role === 'teacher';
        }
        return u.role === 'student' || u.role === 'parent';
      })
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [users, role]);

  const [channel, setChannel] = useState<BulkMessagingChannel>('whatsapp');
  const [selectedRecipientId, setSelectedRecipientId] = useState(contactableUsers[0]?.uid || '');
  const [category, setCategory] = useState<MessageCategory>('general');
  const [selectedBatchId, setSelectedBatchId] = useState(accessibleBatches[0]?.id || '');
  const [subject, setSubject] = useState(`${institute.name} Update`);
  const [messageBody, setMessageBody] = useState('');
  const [sending, setSending] = useState(false);

  const [newTplName, setNewTplName] = useState('');
  const [newTplBody, setNewTplBody] = useState('');
  const [newTplChannel, setNewTplChannel] = useState<BulkMessagingChannel>('whatsapp');

  const [toast, setToast] = useState<{ variant: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [pendingDispatchChannel, setPendingDispatchChannel] = useState<BulkMessagingChannel | null>(null);

  const activeRecipient =
    contactableUsers.find((u) => u.uid === selectedRecipientId) || contactableUsers[0] || null;

  const directPhone = activeRecipient?.phone || '';
  const hasPhone = cleanWhatsAppDigits(directPhone).length >= 10;

  const activeMessageText =
    messageBody.trim() ||
    `Namaste ${activeRecipient?.displayName || 'Student/Parent'}, update from ${institute.name}.`;

  function applyTemplate(tpl: MessageTemplate) {
    setSubject(tpl.name);
    setMessageBody(tpl.body);
    if (tpl.channel === 'whatsapp' || tpl.channel === 'sms') {
      setChannel(tpl.channel);
    }
    setCategory(tpl.category);
  }

  function requestSendConfirmation(e: FormEvent, chosenChannel: BulkMessagingChannel) {
    e.preventDefault();
    if (!activeRecipient) {
      setToast({ variant: 'error', message: 'Select a student, parent, or teacher first.' });
      return;
    }
    if (!activeMessageText.trim()) {
      setToast({ variant: 'error', message: 'Enter a message before sending.' });
      return;
    }
    setChannel(chosenChannel);
    setPendingDispatchChannel(chosenChannel);
  }

  async function executeConfirmedDirectSend(chosenChannel: BulkMessagingChannel) {
    if (!activeRecipient) return;
    setSending(true);
    setToast(null);
    try {
      if (hasPhone) {
        if (chosenChannel === 'whatsapp') {
          launchWhatsAppChat(directPhone, activeMessageText);
        } else {
          launchNativeSmsApp(directPhone, activeMessageText);
        }
      }
      const planned = buildBatchMessagingRecipients({
        instituteName: institute.name,
        category,
        channel: chosenChannel,
        audience: 'custom',
        selectedRecipientIds: [activeRecipient.uid],
        batchId: selectedBatchId || undefined,
        subject: subject.trim() || `${institute.name} Update`,
        bodyTemplate: activeMessageText,
        users,
        batches,
        enrollments,
        fees,
        attendance,
        consents: messagingConsents,
        currencyCode: institute.currencyCode,
        dailyLateFee: institute.overdueDailyLateFee,
      });

      const planItems: PlannedBulkDispatchItem[] = planned.map((p) => ({
        dedupKey: p.dedupKey,
        recipientId: p.recipientId,
        recipientName: p.recipientName,
        recipientRole: p.recipientRole,
        recipientPhone: p.recipientPhone,
        studentId: p.studentId,
        studentName: p.studentName,
        batchId: p.batchId,
        category,
        subject: p.subject,
        body: p.body,
        manualShareUrl: p.manualShareUrl,
        skipStatus: p.optedOut ? 'skipped_opted_out' : undefined,
        skipReason: p.optOutReason,
        isTestData: p.isTestData,
      }));

      const selectedBatch = accessibleBatches.find((b) => b.id === selectedBatchId);

      await onDispatchCampaign({
        title: `${chosenChannel === 'whatsapp' ? 'WhatsApp' : 'Normal SMS'}: ${activeRecipient.displayName}`,
        category,
        channel: chosenChannel,
        audience: 'custom',
        batchId: selectedBatchId || undefined,
        batchName: selectedBatch?.name,
        segment: activeRecipient.role,
        planItems,
      });

      setToast({
        variant: 'success',
        message: `${chosenChannel === 'whatsapp' ? 'WhatsApp Message' : 'Normal SMS Message'} logged & dispatched for ${activeRecipient.displayName}.`,
      });
    } catch (err) {
      setToast({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Unable to send message.',
      });
    } finally {
      setSending(false);
    }
  }

  async function handleSaveNewTemplate(e: FormEvent) {
    e.preventDefault();
    if (!onSaveTemplate || !newTplName.trim() || !newTplBody.trim()) return;
    await onSaveTemplate(
      {
        id: `tpl_${Date.now()}`,
        instituteId: institute.id,
        name: newTplName.trim(),
        category: 'general',
        channel: newTplChannel,
        body: newTplBody.trim(),
        createdBy: currentUser.uid,
      },
      false
    );
    setNewTplName('');
    setNewTplBody('');
    setToast({ variant: 'success', message: 'Message template saved.' });
  }

  return (
    <div className="space-y-6">
      <ConfirmDialog
        open={Boolean(pendingDispatchChannel)}
        title={`Confirm ${pendingDispatchChannel === 'sms' ? 'Normal SMS' : 'WhatsApp'} Send`}
        description={
          activeRecipient
            ? `Send ${pendingDispatchChannel === 'sms' ? 'Normal SMS' : 'WhatsApp'} message to ${activeRecipient.displayName} (${hasPhone ? formatReadablePhone(directPhone) : 'No mobile number'})?\n\n"${activeMessageText.slice(0, 140)}${activeMessageText.length > 140 ? '...' : ''}"`
            : ''
        }
        confirmLabel={`Confirm & Send ${pendingDispatchChannel === 'sms' ? 'SMS' : 'WhatsApp'}`}
        onCancel={() => setPendingDispatchChannel(null)}
        onConfirm={() => {
          const ch = pendingDispatchChannel;
          setPendingDispatchChannel(null);
          if (ch) void executeConfirmedDirectSend(ch);
        }}
      />

      {toast && (
        <ToastBanner variant={toast.variant} message={toast.message} onDismiss={() => setToast(null)} />
      )}

      {/* Channel Connection Status Cards — Separate WhatsApp & Normal SMS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="surface-card p-4 flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-[#15803D] flex items-center gap-1.5">
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp Message Channel</span>
            </p>
            <p className="text-xs text-[#475569]">
              {providerStatus?.whatsappCloudConfigured || institute.whatsappCloudConfigured
                ? 'WhatsApp Business Cloud API connected + wa.me direct chat ready.'
                : 'Direct WhatsApp (wa.me) active. Connect Cloud API in Settings for background dispatch.'}
            </p>
          </div>
          <span className="px-2 py-0.5 rounded bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] text-[10px] font-bold uppercase">
            {providerStatus?.whatsappCloudConfigured || institute.whatsappCloudConfigured ? 'CLOUD API' : 'WA.ME READY'}
          </span>
        </div>

        <div className="surface-card p-4 flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8] flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Normal SMS Message Channel</span>
            </p>
            <p className="text-xs text-[#475569]">
              {providerStatus?.smsProviderConfigured || institute.smsProviderConfigured
                ? `SMS Gateway connected (${providerStatus?.smsProviderName || institute.smsProviderName || 'Configured'}).`
                : 'Device SMS app composer (sms:) active. Configure SMS Gateway env/settings for automated delivery.'}
            </p>
          </div>
          <span className="px-2 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] text-[10px] font-bold uppercase">
            {providerStatus?.smsProviderConfigured || institute.smsProviderConfigured ? 'GATEWAY LIVE' : 'SMS READY'}
          </span>
        </div>
      </div>

      {/* Main WhatsApp & Normal SMS Composer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 surface-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                Individual Student &amp; Parent WhatsApp &amp; SMS
              </h2>
              <p className="text-xs text-[#64748B]">
                WhatsApp Composer and separate Normal SMS delivery controls.
              </p>
            </div>
            <div className="flex items-center gap-1.5 bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg p-1">
              <button
                type="button"
                onClick={() => setChannel('whatsapp')}
                className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  channel === 'whatsapp'
                    ? 'bg-[#16A34A] text-white'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp Message</span>
              </button>
              <button
                type="button"
                onClick={() => setChannel('sms')}
                className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  channel === 'sms'
                    ? 'bg-[#1D4ED8] text-white'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Normal SMS Message</span>
              </button>
            </div>
          </div>

          <form onSubmit={(e) => requestSendConfirmation(e, channel)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label htmlFor="mc-recipient" className="block text-xs font-semibold text-[#334155]">
                  Select Recipient
                </label>
                <select
                  id="mc-recipient"
                  value={activeRecipient?.uid || ''}
                  onChange={(e) => setSelectedRecipientId(e.target.value)}
                  className="w-full min-h-[42px] input-field px-3 text-xs"
                >
                  {contactableUsers.length === 0 && <option value="">No registered contacts yet</option>}
                  {contactableUsers.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.displayName} ({u.role.toUpperCase()} · {u.phone || 'No phone'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="mc-category" className="block text-xs font-semibold text-[#334155]">
                  Message Category
                </label>
                <select
                  id="mc-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as MessageCategory)}
                  className="w-full min-h-[42px] input-field px-3 text-xs"
                >
                  <option value="general">General Update</option>
                  <option value="attendance">Attendance Alert</option>
                  <option value="fee_pending">Fee Pending Reminder</option>
                  <option value="fee_overdue">Overdue Fee Reminder</option>
                </select>
              </div>
            </div>

            {accessibleBatches.length > 0 && (
              <div className="space-y-1">
                <label htmlFor="mc-batch" className="block text-xs font-semibold text-[#334155]">
                  Related Batch (Optional)
                </label>
                <select
                  id="mc-batch"
                  value={selectedBatchId}
                  onChange={(e) => setSelectedBatchId(e.target.value)}
                  className="w-full min-h-[40px] input-field px-3 text-xs"
                >
                  <option value="">All / General</option>
                  {accessibleBatches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.subject})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="mc-subject" className="block text-xs font-semibold text-[#334155]">
                Subject / Header
              </label>
              <input
                id="mc-subject"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full min-h-[40px] input-field px-3 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="mc-body" className="block text-xs font-semibold text-[#334155]">
                Message Content
              </label>
              <textarea
                id="mc-body"
                rows={4}
                value={messageBody}
                onChange={(e) => setMessageBody(e.target.value)}
                placeholder="Write a personalised WhatsApp or Normal SMS message..."
                className="w-full input-field px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={sending || !activeRecipient}
                onClick={(e) => requestSendConfirmation(e, 'whatsapp')}
                className="min-h-[42px] px-4 py-2 rounded-lg bg-[#16A34A] text-white text-xs font-bold hover:bg-[#15803D] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>{sending && channel === 'whatsapp' ? 'Dispatching...' : 'Dispatch WhatsApp Message'}</span>
              </button>

              <button
                type="button"
                disabled={sending || !activeRecipient}
                onClick={(e) => requestSendConfirmation(e, 'sms')}
                className="min-h-[42px] px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold hover:bg-[#1E40AF] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>{sending && channel === 'sms' ? 'Sending...' : 'Send Normal SMS'}</span>
              </button>
            </div>
          </form>
        </section>

        <section className="lg:col-span-5 surface-card p-6 space-y-4">
          <h3 className="font-display text-base font-bold text-[#0F172A] border-b border-[#E2E8F0] pb-2.5">
            Quick Message Templates ({templates.length})
          </h3>
          <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className="surface-inset p-3 space-y-1.5 flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#0F172A] truncate">
                    {tpl.name}{' '}
                    <span className="ml-1 uppercase text-[10px] font-mono-tabular text-[#1D4ED8]">
                      [{tpl.channel}]
                    </span>
                  </p>
                  <p className="text-[11px] text-[#64748B] line-clamp-2">{tpl.body}</p>
                </div>
                <button
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className="shrink-0 min-h-[30px] px-2.5 py-1 rounded-md border border-[#E2E8F0] bg-white text-[11px] font-semibold text-[#1D4ED8] hover:bg-[#EFF6FF] cursor-pointer"
                >
                  Use
                </button>
              </div>
            ))}
          </div>

          {onSaveTemplate && (
            <form onSubmit={(e) => void handleSaveNewTemplate(e)} className="pt-3 border-t border-[#E2E8F0] space-y-2.5">
              <p className="text-xs font-bold text-[#0F172A]">Save Custom Template</p>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="Template title"
                  value={newTplName}
                  onChange={(e) => setNewTplName(e.target.value)}
                  className="col-span-2 min-h-[36px] input-field px-2.5 text-xs"
                />
                <select
                  aria-label="Template channel"
                  value={newTplChannel}
                  onChange={(e) => setNewTplChannel(e.target.value as BulkMessagingChannel)}
                  className="min-h-[36px] input-field px-2 text-xs"
                >
                  <option value="whatsapp">WhatsApp</option>
                  <option value="sms">Normal SMS</option>
                </select>
              </div>
              <textarea
                rows={2}
                placeholder="Template text with {{student_name}}..."
                value={newTplBody}
                onChange={(e) => setNewTplBody(e.target.value)}
                className="w-full input-field px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="min-h-[34px] px-3 py-1 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] cursor-pointer"
              >
                Save Template
              </button>
            </form>
          )}
        </section>
      </div>

      {/* Recipient Consent Preferences (Owner) */}
      {role === 'owner' && onUpsertConsent && contactableUsers.length > 0 && (
        <section className="surface-card p-6 space-y-3">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
            <h3 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#1D4ED8]" />
              <span>Recipient WhatsApp &amp; SMS Opt-In Controls</span>
            </h3>
            <span className="text-xs text-[#64748B] font-mono-tabular">
              {contactableUsers.length} recipients
            </span>
          </div>
          <div className="divide-y divide-[#E2E8F0] max-h-[240px] overflow-y-auto">
            {contactableUsers.slice(0, 12).map((u) => {
              const existing = messagingConsents.find((c) => c.userId === u.uid);
              const waIn = existing ? existing.whatsappOptIn : u.whatsappNotifications !== false;
              const smsIn = existing
                ? existing.smsOptIn !== false
                : u.smsNotifications !== false;
              return (
                <div key={u.uid} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold text-[#0F172A]">
                      {u.displayName}{' '}
                      <span className="text-[10px] font-bold uppercase text-[#1D4ED8]">{u.role}</span>
                    </p>
                    <p className="text-[#64748B] font-mono-tabular">{u.phone || 'No mobile'}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void onUpsertConsent({
                          id: u.uid,
                          instituteId: institute.id,
                          userId: u.uid,
                          userName: u.displayName,
                          userRole: u.role,
                          phone: u.phone,
                          whatsappOptIn: !waIn,
                          smsOptIn: smsIn,
                          feeAlerts: existing?.feeAlerts ?? true,
                        })
                      }
                      className={`min-h-[30px] px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                        waIn
                          ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]'
                      }`}
                    >
                      WhatsApp: {waIn ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onUpsertConsent({
                          id: u.uid,
                          instituteId: institute.id,
                          userId: u.uid,
                          userName: u.displayName,
                          userRole: u.role,
                          phone: u.phone,
                          whatsappOptIn: waIn,
                          smsOptIn: !smsIn,
                          feeAlerts: existing?.feeAlerts ?? true,
                        })
                      }
                      className={`min-h-[30px] px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                        smsIn
                          ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]'
                      }`}
                    >
                      Normal SMS: {smsIn ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Unified Clickable Recent Messages (SMS + WhatsApp History) */}
      <RecentMessagesCard
        title="Recent Messages"
        subtitle="All SMS and WhatsApp records. Click any message to inspect complete content, sender, receiver, mobile, date, time, and delivery status."
        communications={communications}
        messageLogs={messageLogs}
        senderFallbackName={currentUser.displayName}
        senderFallbackRole={currentUser.role}
      />

      {messageCampaigns.some((c) => c.failedCount > 0) && onRetryCampaign && (
        <section className="surface-card p-5 space-y-3">
          <h3 className="font-display text-sm font-bold text-[#0F172A] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#B45309]" />
            <span>Failed Dispatch Retry Queue</span>
          </h3>
          <div className="divide-y divide-[#E2E8F0]">
            {messageCampaigns
              .filter((c) => c.failedCount > 0)
              .map((c) => (
                <div key={c.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold text-[#0F172A]">{c.title}</p>
                    <p className="text-[#64748B] font-mono-tabular">
                      Failed {c.failedCount} of {c.totalRecipients}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onRetryCampaign(c.id)}
                    className="min-h-[30px] px-2.5 py-1 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Retry</span>
                  </button>
                </div>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}
