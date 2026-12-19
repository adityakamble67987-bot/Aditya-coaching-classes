import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  FlaskConical,
  Send,
  UserCheck,
  MessageSquare,
} from 'lucide-react';
import type {
  Batch,
  CommunicationMessage,
  Enrollment,
  Institute,
  UserProfile,
  UserRole,
} from '../types/meridian';
import { TEST_COMMUNICATION_NUMBERS } from '../utils/communicationTesting';
import { TEST_IDS } from '../utils/testAccounts';
import {
  formatIndianPhoneDisplay,
  launchNativeSmsApp,
  launchWhatsAppChat,
} from '../utils/whatsapp';
import { ConfirmDialog, ToastBanner } from './ui/DesignSystem';

interface OwnerTestLabProps {
  institute: Institute;
  currentUser: UserProfile;
  users: UserProfile[];
  batches: Batch[];
  enrollments: Enrollment[];
  onProvisionTestAccounts: () => Promise<{
    createdCount: number;
    updatedCount: number;
    skippedExistingNonTest: string[];
    alreadySyncedCount: number;
  }>;
  onSendDirectCommunication: (params: {
    recipientId: string;
    recipientName: string;
    recipientRole: UserRole;
    recipientPhone?: string;
    studentId?: string;
    batchId?: string;
    subject: string;
    body: string;
    channel: CommunicationMessage['channel'];
    deliveryStatus: NonNullable<CommunicationMessage['deliveryStatus']>;
    isTestAccount?: boolean;
  }) => Promise<void>;
  onSwitchToAccountPortal?: (role: UserRole, userId: string) => void;
}

export function OwnerTestLab({
  institute,
  currentUser,
  users,
  batches,
  enrollments,
  onProvisionTestAccounts,
  onSendDirectCommunication,
  onSwitchToAccountPortal,
}: OwnerTestLabProps) {
  const [syncing, setSyncing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [showQuickComposer, setShowQuickComposer] = useState(false);
  const [statusToast, setStatusToast] = useState<{
    variant: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  const teachers = users.filter((u) => u.role === 'teacher');
  const parents = users.filter((u) => u.role === 'parent');
  const contactOptions = [
    ...teachers.map((t) => ({
      uid: t.uid,
      label: `${t.displayName} (Teacher)`,
      role: 'teacher' as UserRole,
      phone: t.phone,
      isTestAccount: Boolean(t.isTestAccount),
    })),
    ...parents.map((p) => ({
      uid: p.uid,
      label: `${p.displayName} (Parent)`,
      role: 'parent' as UserRole,
      phone: p.phone,
      isTestAccount: Boolean(p.isTestAccount),
    })),
  ];

  const [selectedContactId, setSelectedContactId] = useState<string>(
    contactOptions[0]?.uid || TEST_IDS.teacherPriya
  );
  const [msgChannel, setMsgChannel] = useState<'whatsapp' | 'sms'>('whatsapp');
  const [msgSubject, setMsgSubject] = useState('Academic & Attendance Update');
  const [msgBody, setMsgBody] = useState('');

  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const rohanUser = users.find(
    (u) => u.uid === TEST_IDS.studentRohan || u.displayName.toLowerCase() === 'rohan joshi'
  );
  const parentUser = users.find(
    (u) =>
      u.uid === TEST_IDS.parentRohan ||
      u.displayName.toLowerCase() === 'mahesh joshi' ||
      u.displayName.toLowerCase() === 'rohan joshi parent'
  );
  const priyaUser = users.find(
    (u) => u.uid === TEST_IDS.teacherPriya || u.displayName.toLowerCase() === 'priya patil'
  );
  const amitUser = users.find(
    (u) => u.uid === TEST_IDS.teacherAmit || u.displayName.toLowerCase() === 'amit sharma'
  );
  const rahulUser = users.find(
    (u) => u.uid === TEST_IDS.teacherRahul || u.displayName.toLowerCase() === 'rahul verma'
  );
  const alphaBatch = batches.find(
    (b) =>
      b.id === TEST_IDS.batchPhysics ||
      b.name.toLowerCase() === 'applied physics - cohort alpha'
  );

  const selectedContact =
    contactOptions.find((c) => c.uid === selectedContactId) || contactOptions[0];

  const isParentLinkedToRohan = Boolean(
    parentUser &&
      rohanUser &&
      (parentUser.linkedStudentIds || []).includes(rohanUser.uid)
  );
  const isRohanEnrolledInAlpha = Boolean(
    rohanUser &&
      alphaBatch &&
      enrollments.some(
        (e) => e.studentId === rohanUser.uid && e.batchId === alphaBatch.id && e.status === 'active'
      )
  );

  async function handleRunProvision() {
    setSyncing(true);
    setStatusToast(null);
    try {
      const result = await onProvisionTestAccounts();
      setStatusToast({
        variant: 'success',
        message: `Portal accounts ready (${result.createdCount} created, ${result.updatedCount} updated, ${result.alreadySyncedCount} active).`,
      });
    } catch (err) {
      setStatusToast({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Unable to sync portal accounts.',
      });
    } finally {
      setSyncing(false);
    }
  }

  function handleRequestSendDirect(e: FormEvent) {
    e.preventDefault();
    if (!selectedContact || !msgBody.trim()) return;
    const phoneDisplay = formatIndianPhoneDisplay(selectedContact.phone);
    setPendingConfirm({
      title: `Send Message to ${selectedContact.label}?`,
      description: `Recipient: ${selectedContact.label} (${phoneDisplay})`,
      confirmLabel: 'Confirm & Send',
      onConfirm: async () => {
        const formattedMessage = `${institute.name} — ${msgSubject.trim()}\n${msgBody.trim()}\n— ${currentUser.displayName}`;
        if (msgChannel === 'sms') {
          launchNativeSmsApp(selectedContact.phone, formattedMessage);
        } else {
          launchWhatsAppChat(selectedContact.phone, formattedMessage);
        }

        await onSendDirectCommunication({
          recipientId: selectedContact.uid,
          recipientName: selectedContact.label,
          recipientRole: selectedContact.role,
          recipientPhone: selectedContact.phone,
          studentId: selectedContact.role === 'parent' ? rohanUser?.uid : undefined,
          subject: msgSubject.trim(),
          body: msgBody.trim(),
          channel: msgChannel,
          deliveryStatus: 'sent',
          isTestAccount: selectedContact.isTestAccount,
        });

        setMsgBody('');
        setStatusToast({
          variant: 'success',
          message: `${msgChannel === 'sms' ? 'SMS' : 'WhatsApp'} confirmed & saved for ${selectedContact.label} (${phoneDisplay}).`,
        });
      },
    });
  }

  const testRows = [
    {
      label: 'Student',
      name: 'Rohan Joshi',
      user: rohanUser,
      mobile: TEST_COMMUNICATION_NUMBERS.studentPhone,
      note: isRohanEnrolledInAlpha ? 'Enrolled in Cohort Alpha' : 'Pending batch',
    },
    {
      label: 'Parent (Father)',
      name: 'Mahesh Joshi',
      user: parentUser,
      mobile: TEST_COMMUNICATION_NUMBERS.parentPhone,
      note: isParentLinkedToRohan ? 'Linked to Rohan Joshi' : 'Pending student link',
    },
    {
      label: 'Teacher (Mathematics)',
      name: 'Amit Sharma',
      user: amitUser,
      mobile: amitUser?.phone || '9822011101',
      note: 'Mathematics - Cohort Beta',
    },
    {
      label: 'Teacher (Physics)',
      name: 'Priya Patil',
      user: priyaUser,
      mobile: priyaUser?.phone || '9822011102',
      note: 'Applied Physics - Cohort Alpha',
    },
    {
      label: 'Teacher (Chemistry)',
      name: 'Rahul Verma',
      user: rahulUser,
      mobile: rahulUser?.phone || '9822011103',
      note: 'Chemistry - Cohort Gamma',
    },
  ];

  const activeCount = testRows.filter((r) => Boolean(r.user)).length;

  return (
    <section className="surface-card p-5 space-y-4">
      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title || ''}
        description={pendingConfirm?.description || ''}
        confirmLabel={pendingConfirm?.confirmLabel || 'Confirm'}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => {
          const fn = pendingConfirm?.onConfirm;
          setPendingConfirm(null);
          if (fn) void fn();
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] flex items-center justify-center shrink-0">
            <FlaskConical className="w-4 h-4" />
          </span>
          <div>
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              Institute Portal Accounts ({activeCount}/5 ready)
            </h2>
            <p className="text-xs text-[#64748B]">
              Inspect Student, Parent, or Teacher portals and send direct updates.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleRunProvision()}
            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>{syncing ? 'Syncing...' : activeCount === 5 ? 'Verify Portal Accounts' : 'Sync Portal Accounts'}</span>
          </button>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>{expanded ? 'Hide Accounts List' : 'Inspect Accounts'}</span>
          </button>
        </div>
      </div>

      {statusToast && (
        <ToastBanner
          variant={statusToast.variant}
          message={statusToast.message}
          onDismiss={() => setStatusToast(null)}
        />
      )}

      {expanded && (
        <div className="space-y-4 pt-3 border-t border-[#E2E8F0]">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                  <th className="py-2.5 px-3 font-semibold">Account</th>
                  <th className="py-2.5 px-3 font-semibold">Role</th>
                  <th className="py-2.5 px-3 font-semibold">Mobile (+91)</th>
                  <th className="py-2.5 px-3 font-semibold">Batch / Link</th>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                  {onSwitchToAccountPortal && (
                    <th className="py-2.5 px-3 font-semibold text-right">Open Portal</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {testRows.map((row) => (
                  <tr key={row.name} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 px-3 font-semibold text-[#0F172A]">{row.name}</td>
                    <td className="py-2.5 px-3 text-[#475569]">{row.label}</td>
                    <td className="py-2.5 px-3 font-mono-tabular text-[#0F172A]">
                      {formatIndianPhoneDisplay(row.mobile)}
                    </td>
                    <td className="py-2.5 px-3 text-[#475569]">{row.note}</td>
                    <td className="py-2.5 px-3">
                      {row.user ? (
                        <span className="inline-flex items-center gap-1 text-[#15803D] font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Active</span>
                        </span>
                      ) : (
                        <span className="text-[#B45309] font-semibold">Not Synced</span>
                      )}
                    </td>
                    {onSwitchToAccountPortal && (
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        {row.user ? (
                          <button
                            type="button"
                            onClick={() => onSwitchToAccountPortal(row.user!.role, row.user!.uid)}
                            className="min-h-[30px] px-2.5 py-1 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] font-semibold hover:bg-[#DBEAFE] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Open Portal</span>
                          </button>
                        ) : (
                          <span className="text-[#94A3B8]">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => setShowQuickComposer((v) => !v)}
              className="text-xs font-semibold text-[#1D4ED8] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>{showQuickComposer ? 'Hide Direct Message Composer' : 'Open Direct Message Composer'}</span>
            </button>

            {showQuickComposer && (
              <form onSubmit={handleRequestSendDirect} className="mt-3 surface-inset p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    aria-label="Single Recipient"
                    value={selectedContact?.uid || ''}
                    onChange={(e) => setSelectedContactId(e.target.value)}
                    className="w-full min-h-[38px] input-field px-3 text-xs"
                  >
                    {contactOptions.map((c) => (
                      <option key={c.uid} value={c.uid}>
                        {c.label}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-1.5 bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg p-1">
                    <button
                      type="button"
                      onClick={() => setMsgChannel('whatsapp')}
                      className={`flex-1 min-h-[30px] px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                        msgChannel === 'whatsapp'
                          ? 'bg-[#16A34A] text-white'
                          : 'text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      WhatsApp Message
                    </button>
                    <button
                      type="button"
                      onClick={() => setMsgChannel('sms')}
                      className={`flex-1 min-h-[30px] px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                        msgChannel === 'sms'
                          ? 'bg-[#1D4ED8] text-white'
                          : 'text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      Normal SMS Message
                    </button>
                  </div>
                </div>

                <input
                  type="text"
                  required
                  placeholder="Subject"
                  value={msgSubject}
                  onChange={(e) => setMsgSubject(e.target.value)}
                  className="w-full min-h-[38px] input-field px-3 text-xs"
                />

                <textarea
                  rows={2}
                  required
                  placeholder="Write a concise update..."
                  value={msgBody}
                  onChange={(e) => setMsgBody(e.target.value)}
                  className="w-full input-field px-3 py-2 text-xs"
                />

                <button
                  type="submit"
                  disabled={!selectedContact || !msgBody.trim()}
                  className="min-h-[38px] px-4 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Review &amp; Send</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
