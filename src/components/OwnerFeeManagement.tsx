import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Download,
  FileSpreadsheet,
  FlaskConical,
  History,
  IndianRupee,
  MessageCircle,
  MessageSquare,
  Plus,
  Receipt,
  Search,
  Users,
  X,
} from 'lucide-react';
import type {
  Batch,
  FeePaymentEntry,
  FeeRecord,
  Institute,
  UserProfile,
} from '../types/meridian';
import { buildFeeLedgerCsv, downloadCsvFile } from '../utils/csvExport';
import { resolveStudentAdmissionId } from '../utils/admissionId';
import { formatCurrency } from '../utils/currency';
import {
  computeOwnerFeeDashboardMetrics,
  filterFeeRecords,
  getTodayIso,
  normalizeFeeRecord,
  validateAndApplyFeePayment,
  type CanonicalFeeStatus,
  type FeeDataScope,
  type FeeFilterStatus,
  type NormalizedFee,
} from '../utils/feeManagement';
import { downloadFeeReceiptPdf, downloadFinancialReportPdf } from '../utils/pdfReport';
import { computeNetFeeAmount } from '../utils/portalSelectors';
import {
  buildFeeReminderWhatsAppText,
  formatReadablePhone,
} from '../utils/whatsapp';
import { MessageDispatchModal, type DispatchModalPayload } from './MessageDispatchModal';
import { ConfirmDialog, EmptyState, StatCard, ToastBanner } from './ui/DesignSystem';

interface OwnerFeeManagementProps {
  institute: Institute;
  currentUser: UserProfile;
  users: UserProfile[];
  batches: Batch[];
  fees: FeeRecord[];
  currencyCode: string;
  onCreateFee: (fee: Omit<FeeRecord, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateFee: (fee: FeeRecord, patch: Partial<FeeRecord>) => Promise<void>;
  onInspectStudent?: (studentId: string) => void;
  onLogIndividualWhatsApp?: (params: {
    recipient: UserProfile;
    student: UserProfile;
    subject: string;
    body: string;
    category: 'attendance' | 'fee_overdue' | 'fee_late' | 'general';
    channel?: 'whatsapp' | 'sms';
  }) => Promise<void>;
  onProvisionThirtyTestStudents?: () => Promise<{
    createdStudents: number;
    createdParents: number;
    createdFees: number;
    alreadySyncedCount: number;
    skippedExistingNonTest: string[];
  }>;
}

export function FeeStatusBadge({ status }: { status: CanonicalFeeStatus }) {
  if (status === 'paid') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] text-[11px] font-bold uppercase tracking-wide">
        PAID
      </span>
    );
  }
  if (status === 'overdue') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] text-[11px] font-bold uppercase tracking-wide">
        OVERDUE
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] text-[11px] font-bold uppercase tracking-wide">
      PENDING
    </span>
  );
}

export function OwnerFeeManagement({
  institute,
  currentUser,
  users,
  batches,
  fees,
  currencyCode,
  onCreateFee,
  onUpdateFee,
  onInspectStudent,
  onLogIndividualWhatsApp,
  onProvisionThirtyTestStudents,
}: OwnerFeeManagementProps) {
  const todayIso = getTodayIso();
  const dailyLateFee = institute.overdueDailyLateFee ?? 25;
  const students = users.filter((u) => u.role === 'student');
  const userMap = new Map(users.map((u) => [u.uid, u]));

  const [scopeFilter, setScopeFilter] = useState<FeeDataScope>('all');
  const [statusFilter, setStatusFilter] = useState<FeeFilterStatus>('all');
  const [batchFilter, setBatchFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [seeding, setSeeding] = useState(false);
  const [feeDispatchPayload, setFeeDispatchPayload] = useState<DispatchModalPayload | null>(null);

  const [toast, setToast] = useState<{
    variant: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [lastReceiptFee, setLastReceiptFee] = useState<FeeRecord | null>(null);

  const [detailFeeId, setDetailFeeId] = useState<string | null>(null);
  const [markPaidTarget, setMarkPaidTarget] = useState<NormalizedFee | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<NormalizedFee | null>(null);
  const [payAmount, setPayAmount] = useState<string>('');
  const [payMethod, setPayMethod] = useState<FeePaymentEntry['paymentMethod']>('cash');
  const [payDate, setPayDate] = useState<string>(todayIso);
  const [payNote, setPayNote] = useState<string>('');
  const [payError, setPayError] = useState<string | null>(null);
  const [savingPayment, setSavingPayment] = useState(false);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [feeStudentId, setFeeStudentId] = useState('');
  const [feeBatchId, setFeeBatchId] = useState('');
  const [feeTitle, setFeeTitle] = useState('Annual Course Tuition Fee');
  const [feeAmount, setFeeAmount] = useState('32000');
  const [feeDiscount, setFeeDiscount] = useState('0');
  const [feeDiscountReason, setFeeDiscountReason] = useState('');
  const [feeDueDate, setFeeDueDate] = useState(
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  );
  const [feeMethod, setFeeMethod] = useState<FeePaymentEntry['paymentMethod']>('cash');

  const analytics = computeOwnerFeeDashboardMetrics({
    users,
    fees,
    scope: scopeFilter,
    todayIso,
  });

  const filteredItems = filterFeeRecords({
    fees,
    users,
    statusFilter,
    searchQuery,
    batchFilter,
    scopeFilter,
    todayIso,
  }).map((item) => normalizeFeeRecord(item.fee, todayIso, userMap, dailyLateFee));

  const inspectedItem = detailFeeId
    ? (() => {
        const found = fees.find((f) => f.id === detailFeeId);
        return found ? normalizeFeeRecord(found, todayIso, userMap, dailyLateFee) : null;
      })()
    : null;

  const previewNetFee = computeNetFeeAmount(Number(feeAmount) || 0, Number(feeDiscount) || 0);

  async function handleSeedThirtyTestStudents() {
    if (!onProvisionThirtyTestStudents) return;
    setSeeding(true);
    setToast(null);
    try {
      const res = await onProvisionThirtyTestStudents();
      setToast({
        variant: 'success',
        message: `12 sample student accounts ready (ACC2026001–ACC2026012): ${res.createdStudents} students, ${res.createdParents} parent profiles, and ${res.createdFees} fee accounts synced.`,
      });
    } catch (err) {
      setToast({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Unable to sync 12 sample students.',
      });
    } finally {
      setSeeding(false);
    }
  }

  function openRecordPaymentModal(item: NormalizedFee) {
    setPaymentTarget(item);
    setPayAmount(String(item.remainingBalance));
    setPayMethod(item.fee.paymentMethod || 'cash');
    setPayDate(todayIso);
    setPayNote(item.isTestData ? 'Test installment recorded at Fee Desk' : 'Fee payment received');
    setPayError(null);
  }

  async function handleConfirmMarkAsPaid() {
    const target = markPaidTarget;
    setMarkPaidTarget(null);
    if (!target || target.remainingBalance <= 0) return;

    const result = validateAndApplyFeePayment(
      target.fee,
      {
        amount: target.remainingBalance,
        paymentMethod: target.fee.paymentMethod || 'cash',
        paidDate: todayIso,
        recordedBy: currentUser.displayName,
        note: target.isTestData ? 'Marked as paid (Test Record)' : 'Marked as paid (full fee received)',
      },
      todayIso
    );

    if (!result.ok) {
      setToast({ variant: 'error', message: result.error });
      return;
    }

    setSavingPayment(true);
    try {
      await onUpdateFee(target.fee, result.patch);
      setLastReceiptFee(result.updatedFee);
      setToast({
        variant: 'success',
        message: `Marked ${target.fee.studentName || target.fee.studentId} as PAID (${formatCurrency(result.receiptEntry.amount, currencyCode)} received, Receipt ${result.receiptEntry.receiptNo}).`,
      });
    } catch (err) {
      setToast({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Unable to mark fee as paid.',
      });
    } finally {
      setSavingPayment(false);
    }
  }

  async function handleSubmitPayment(e: FormEvent) {
    e.preventDefault();
    if (!paymentTarget) return;
    const result = validateAndApplyFeePayment(
      paymentTarget.fee,
      {
        amount: Number(payAmount),
        paymentMethod: payMethod,
        paidDate: payDate,
        recordedBy: currentUser.displayName,
        note: payNote,
      },
      todayIso
    );

    if (!result.ok) {
      setPayError(result.error);
      return;
    }

    setSavingPayment(true);
    setPayError(null);
    try {
      await onUpdateFee(paymentTarget.fee, result.patch);
      setLastReceiptFee(result.updatedFee);
      setToast({
        variant: 'success',
        message: `Recorded ${formatCurrency(result.receiptEntry.amount, currencyCode)} payment for ${paymentTarget.fee.studentName || paymentTarget.fee.studentId} (Receipt ${result.receiptEntry.receiptNo}).`,
      });
      setPaymentTarget(null);
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Unable to save payment.');
    } finally {
      setSavingPayment(false);
    }
  }

  async function handleCreateFeeInvoice(e: FormEvent) {
    e.preventDefault();
    const sId = feeStudentId || students[0]?.uid;
    const bId = feeBatchId || batches[0]?.id;
    if (!sId || !bId || !feeTitle.trim()) return;
    const stu = students.find((s) => s.uid === sId);
    const batch = batches.find((b) => b.id === bId);
    const linkedParent = users.find(
      (u) => u.role === 'parent' && (u.linkedStudentIds || []).includes(sId)
    );
    const gross = Math.max(0, Number(feeAmount) || 0);
    const discount = Math.min(gross, Math.max(0, Number(feeDiscount) || 0));
    const netAmount = computeNetFeeAmount(gross, discount);
    const status = feeDueDate < todayIso ? 'overdue' : 'pending';

    await onCreateFee({
      id: `fee_${Date.now()}`,
      instituteId: institute.id,
      studentId: sId,
      studentName: stu?.displayName || sId,
      ...(stu?.rollNumber ? { studentCode: stu.rollNumber } : {}),
      ...(stu?.phone ? { studentPhone: stu.phone } : {}),
      batchId: bId,
      batchName: batch?.name || bId,
      ...(stu?.course || batch?.subject ? { course: stu?.course || batch?.subject } : {}),
      ...(stu?.admissionDate ? { admissionDate: stu.admissionDate } : {}),
      ...(linkedParent ? { parentId: linkedParent.uid, parentName: linkedParent.displayName } : {}),
      ...(linkedParent?.phone || stu?.parentPhone
        ? { parentPhone: linkedParent?.phone || stu?.parentPhone }
        : {}),
      title: feeTitle.trim(),
      amount: netAmount,
      ...(discount > 0 ? { discountAmount: discount } : {}),
      ...(discount > 0 && feeDiscountReason.trim()
        ? { discountReason: feeDiscountReason.trim() }
        : {}),
      paidAmount: 0,
      currencyCode,
      dueDate: feeDueDate,
      paymentMethod: feeMethod,
      status,
      paymentHistory: [],
    });
    setFeeTitle('Annual Course Tuition Fee');
    setFeeDiscount('0');
    setFeeDiscountReason('');
    setShowCreateForm(false);
    setToast({ variant: 'success', message: 'Fee invoice created.' });
  }

  const paymentPreviewRemaining = paymentTarget
    ? Math.max(0, paymentTarget.remainingBalance - Math.max(0, Number(payAmount) || 0))
    : 0;

  return (
    <div className="space-y-6">
      <MessageDispatchModal
        open={Boolean(feeDispatchPayload)}
        payload={feeDispatchPayload}
        onClose={() => setFeeDispatchPayload(null)}
      />

      <ConfirmDialog
        open={Boolean(markPaidTarget)}
        title={`Mark Fee as Paid — ${markPaidTarget?.fee.studentName || markPaidTarget?.fee.studentId || ''}`}
        description={
          markPaidTarget
            ? `Record full pending fee of ${formatCurrency(markPaidTarget.remainingBalance, currencyCode)} as received today (${todayIso})?`
            : ''
        }
        confirmLabel="Mark as Paid"
        onCancel={() => setMarkPaidTarget(null)}
        onConfirm={() => void handleConfirmMarkAsPaid()}
      />

      {/* Action toolbar & scope selector */}
      <section className="surface-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {analytics.test.billedStudents > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg p-1">
              {(
                [
                  { id: 'all', label: `All (${analytics.real.billedStudents + analytics.test.billedStudents})` },
                  { id: 'real', label: `Active (${analytics.real.billedStudents})` },
                  { id: 'test', label: `Other (${analytics.test.billedStudents})` },
                ] as const
              ).map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setScopeFilter(sc.id)}
                  className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    scopeFilter === sc.id
                      ? 'bg-[#1D4ED8] text-white'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {sc.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="text-xs font-semibold text-[#0F172A]">
              Student Fee Accounts ({analytics.real.billedStudents})
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {onProvisionThirtyTestStudents && (
              <button
                type="button"
                disabled={seeding}
                onClick={() => void handleSeedThirtyTestStudents()}
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <FlaskConical className="w-3.5 h-3.5" />
                <span>
                  {seeding ? 'Syncing...' : 'Sync Institute Records'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                downloadCsvFile(
                  `Aditya_Coaching_Fee_Report_${scopeFilter.toUpperCase()}.csv`,
                  buildFeeLedgerCsv(
                    filteredItems.map((i) => i.fee),
                    currencyCode,
                    todayIso
                  )
                )
              }
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#15803D]" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() =>
                downloadFinancialReportPdf({
                  instituteName: institute.name,
                  fees: filteredItems.map((i) => i.fee),
                  currencyCode,
                })
              }
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#1D4ED8]" />
              <span>Financial Report PDF</span>
            </button>
            {currentUser.role === 'owner' && (
              <button
                type="button"
                onClick={() => setShowCreateForm((v) => !v)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showCreateForm ? 'Close Form' : 'New Fee Invoice'}</span>
              </button>
            )}
          </div>
        </div>

        <p className="text-xs text-[#64748B]">
          Daily overdue late fee: <strong className="text-[#0F172A]">{formatCurrency(dailyLateFee, currencyCode)}/day</strong>. Track fee installments, overdue balances, and payment receipts across all student accounts.
        </p>
      </section>

      {toast && (
        <ToastBanner
          variant={toast.variant}
          message={toast.message}
          onDismiss={() => setToast(null)}
        />
      )}

      {lastReceiptFee && (
        <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-[#15803D]">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              Receipt <strong>{lastReceiptFee.receiptNo}</strong> is ready for{' '}
              <strong>{lastReceiptFee.studentName || lastReceiptFee.studentId}</strong>.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadFeeReceiptPdf({
                  instituteName: institute.name,
                  fee: lastReceiptFee,
                  fallbackCurrencyCode: currencyCode,
                })
              }
              className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#16A34A] text-white text-xs font-semibold hover:bg-[#15803D] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Receipt PDF</span>
            </button>
            <button
              type="button"
              aria-label="Dismiss receipt banner"
              onClick={() => setLastReceiptFee(null)}
              className="p-1.5 rounded-lg text-[#15803D] hover:bg-[#DCFCE7] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Simplified 4 Key Fee Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <StatCard
          label="Total Students"
          value={analytics.scoped.totalStudents}
          sublabel={`${analytics.scoped.billedStudents} fee accounts`}
          icon={Users}
          tone="brand"
        />
        <StatCard
          label="Fees Collected"
          value={formatCurrency(analytics.scoped.totalFeesCollected, currencyCode)}
          sublabel={`${analytics.collectionRatePercent}% of ${formatCurrency(analytics.scoped.totalFeesExpected, currencyCode)}`}
          icon={IndianRupee}
          tone="emerald"
        />
        <StatCard
          label="Pending Fees"
          value={formatCurrency(analytics.scoped.pendingFeeAmount, currencyCode)}
          sublabel={`${analytics.scoped.pendingStudentsCount} pending students`}
          icon={Receipt}
          tone="amber"
        />
        <StatCard
          label="Overdue + Late Fees"
          value={formatCurrency(analytics.scoped.overdueFeeAmount + analytics.scoped.lateFeeTotal, currencyCode)}
          sublabel={`${analytics.scoped.overdueStudentsCount} overdue · ${formatCurrency(analytics.scoped.lateFeeTotal, currencyCode)} late fee`}
          icon={AlertCircle}
          tone="rose"
        />
      </div>

      {showCreateForm && (
        <section className="surface-card p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <div>
              <h3 className="font-display text-lg font-bold text-[#0F172A]">Create Fee Invoice</h3>
              <p className="text-xs text-[#64748B]">
                Assign a tuition invoice to a student.
              </p>
            </div>
          </div>
          <form
            onSubmit={(e) => void handleCreateFeeInvoice(e)}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
          >
            <select
              aria-label="Fee student"
              value={feeStudentId || students[0]?.uid || ''}
              onChange={(e) => setFeeStudentId(e.target.value)}
              className="min-h-[40px] input-field px-3 text-xs"
            >
              {students.map((s) => (
                <option key={s.uid} value={s.uid}>
                  {s.displayName} {s.rollNumber ? `(${s.rollNumber})` : ''}
                </option>
              ))}
            </select>
            <select
              aria-label="Fee batch"
              value={feeBatchId || batches[0]?.id || ''}
              onChange={(e) => setFeeBatchId(e.target.value)}
              className="min-h-[40px] input-field px-3 text-xs"
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={feeTitle}
              onChange={(e) => setFeeTitle(e.target.value)}
              placeholder="Fee Title"
              className="min-h-[40px] input-field px-3 text-xs"
            />
            <div className="flex gap-2">
              <input
                type="date"
                aria-label="Invoice due date"
                value={feeDueDate}
                onChange={(e) => setFeeDueDate(e.target.value)}
                className="flex-1 min-h-[40px] input-field px-2 text-xs font-mono-tabular"
              />
              <select
                aria-label="Receipt mode"
                value={feeMethod}
                onChange={(e) => setFeeMethod(e.target.value as FeePaymentEntry['paymentMethod'])}
                className="min-h-[40px] input-field px-2 text-xs"
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI (Offline Receipt)</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cheque">Cheque</option>
                <option value="card">Card at Desk</option>
              </select>
            </div>

            <input
              type="number"
              min={0}
              required
              value={feeAmount}
              onChange={(e) => setFeeAmount(e.target.value)}
              placeholder={`Gross Amount (${currencyCode})`}
              className="min-h-[40px] input-field px-3 text-xs font-mono-tabular"
            />
            <input
              type="number"
              min={0}
              value={feeDiscount}
              onChange={(e) => setFeeDiscount(e.target.value)}
              placeholder={`Discount (${currencyCode})`}
              className="min-h-[40px] input-field px-3 text-xs font-mono-tabular"
            />
            <input
              type="text"
              value={feeDiscountReason}
              onChange={(e) => setFeeDiscountReason(e.target.value)}
              placeholder="Discount Note (optional)"
              className="min-h-[40px] input-field px-3 text-xs"
            />
            <div className="surface-inset px-3 py-2 flex items-center justify-between text-xs">
              <span className="text-[#64748B]">Net Payable:</span>
              <span className="font-mono-tabular font-bold text-[#1D4ED8]">
                {formatCurrency(previewNetFee, currencyCode)}
              </span>
            </div>

            <button
              type="submit"
              disabled={students.length === 0 || batches.length === 0}
              className="sm:col-span-2 lg:col-span-4 min-h-[42px] px-5 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] disabled:opacity-50 cursor-pointer"
            >
              Create Fee Invoice
            </button>
          </form>
        </section>
      )}

      {/* Fee Ledger Table */}
      <section className="surface-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  {
                    id: 'all',
                    label: `All (${analytics.scoped.paidRecordsCount + analytics.scoped.pendingRecordsCount + analytics.scoped.overdueRecordsCount})`,
                  },
                  { id: 'paid', label: `Paid Students (${analytics.scoped.paidRecordsCount})` },
                  { id: 'pending', label: `Pending Fee Students (${analytics.scoped.pendingRecordsCount})` },
                  { id: 'late_fee', label: `Late Fee Students (${analytics.scoped.lateFeeRecordsCount})` },
                  { id: 'overdue', label: `Overdue Fee Students (${analytics.scoped.overdueRecordsCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`min-h-[34px] px-3.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer whitespace-nowrap transition-colors ${
                    statusFilter === tab.id
                      ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                      : 'bg-white border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <span className="text-xs font-mono-tabular font-semibold text-[#64748B]">
              {filteredItems.length} record{filteredItems.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search student name, ID, parent, or mobile"
                placeholder="Search student name, ID, parent, or mobile..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full min-h-[40px] input-field pl-8 pr-3 text-xs"
              />
            </div>

            <select
              aria-label="Filter by batch"
              value={batchFilter}
              onChange={(e) => setBatchFilter(e.target.value)}
              className="min-h-[40px] input-field px-3 text-xs"
            >
              <option value="all">All Batches</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <EmptyState
            icon={CreditCard}
            title="No fee records match"
            description="Adjust the status tab, batch filter, or search text."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                  <th className="py-3 px-5 font-semibold">Student Name &amp; ID</th>
                  <th className="py-3 px-4 font-semibold">Batch &amp; Parent</th>
                  <th className="py-3 px-3 font-semibold text-right">Total</th>
                  <th className="py-3 px-3 font-semibold text-right">Paid</th>
                  <th className="py-3 px-3 font-semibold text-right">Pending Amount</th>
                  <th className="py-3 px-3 font-semibold text-right">Late Fee</th>
                  <th className="py-3 px-3 font-semibold">Due Date</th>
                  <th className="py-3 px-3 font-semibold">Payment Status</th>
                  <th className="py-3 px-5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredItems.map((item) => {
                  const f = item.fee;
                  const student = userMap.get(f.studentId);
                  const studentCode =
                    (student ? resolveStudentAdmissionId(student) : '') ||
                    f.studentCode ||
                    f.studentId;
                  const studentPhoneRaw = f.studentPhone || student?.phone || '';
                  const parentPhoneRaw = f.parentPhone || student?.parentPhone || '';
                  const parentLabel =
                    f.parentName ||
                    `${f.parentRelationship || 'Parent'} on file`;
                  return (
                    <tr key={f.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3.5 px-5 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {onInspectStudent ? (
                            <button
                              type="button"
                              onClick={() => onInspectStudent(f.studentId)}
                              className="font-semibold text-[#0F172A] hover:text-[#1D4ED8] hover:underline text-left cursor-pointer"
                            >
                              {f.studentName || student?.displayName || f.studentId}
                            </button>
                          ) : (
                            <span className="font-semibold text-[#0F172A]">
                              {f.studentName || student?.displayName || f.studentId}
                            </span>
                          )}
                        </div>
                        <p className="font-mono-tabular text-[11px] text-[#1D4ED8] font-medium mt-0.5">
                          {studentCode}
                        </p>
                        {studentPhoneRaw && (
                          <p className="font-mono-tabular text-[11px] text-[#475569] mt-0.5">
                            Student: {formatReadablePhone(studentPhoneRaw)}
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <p className="font-medium text-[#0F172A]">{f.batchName}</p>
                        <p className="text-[#64748B] text-[11px]">{f.course || f.title}</p>
                        <p className="text-[#64748B] text-[11px] mt-0.5">
                          Parent: <span className="font-medium text-[#334155]">{parentLabel}</span>
                        </p>
                        {parentPhoneRaw && (
                          <p className="font-mono-tabular text-[11px] text-[#475569]">
                            {formatReadablePhone(parentPhoneRaw)}
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-3 text-right font-mono-tabular font-semibold text-[#0F172A] align-top whitespace-nowrap">
                        {formatCurrency(item.netAmount, f.currencyCode || currencyCode)}
                      </td>

                      <td className="py-3.5 px-3 text-right font-mono-tabular font-semibold text-[#15803D] align-top whitespace-nowrap">
                        {formatCurrency(item.paidAmount, f.currencyCode || currencyCode)}
                      </td>

                      <td className="py-3.5 px-3 text-right font-mono-tabular font-bold align-top whitespace-nowrap">
                        <span
                          className={
                            item.remainingBalance === 0
                              ? 'text-[#15803D]'
                              : item.status === 'overdue'
                                ? 'text-[#DC2626]'
                                : 'text-[#B45309]'
                          }
                        >
                          {formatCurrency(item.remainingBalance, f.currencyCode || currencyCode)}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 text-right font-mono-tabular font-semibold text-[#B45309] align-top whitespace-nowrap">
                        {item.lateFee > 0 ? formatCurrency(item.lateFee, f.currencyCode || currencyCode) : '—'}
                      </td>

                      <td className="py-3.5 px-3 font-mono-tabular text-[#475569] align-top whitespace-nowrap">
                        {f.dueDate}
                      </td>

                      <td className="py-3.5 px-3 align-top whitespace-nowrap">
                        <FeeStatusBadge status={item.status} />
                      </td>

                      <td className="py-3.5 px-5 text-right align-top whitespace-nowrap">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {item.remainingBalance > 0 && (
                            <>
                              <button
                                type="button"
                                disabled={savingPayment}
                                onClick={() => openRecordPaymentModal(item)}
                                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#1D4ED8] text-white font-semibold hover:bg-[#1E40AF] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <IndianRupee className="w-3 h-3" />
                                <span>Record Payment</span>
                              </button>
                              <button
                                type="button"
                                disabled={savingPayment}
                                onClick={() => setMarkPaidTarget(item)}
                                className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] font-semibold hover:bg-[#DCFCE7] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Mark as Paid</span>
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() => setDetailFeeId(f.id)}
                            aria-label={`View fee details for ${f.studentName || f.studentId}`}
                            className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white text-[#334155] font-semibold hover:bg-[#F8FAFC] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <History className="w-3 h-3 text-[#1D4ED8]" />
                            <span>Details</span>
                          </button>

                          {(item.paidAmount > 0 || item.status === 'paid') && (
                            <button
                              type="button"
                              onClick={() =>
                                downloadFeeReceiptPdf({
                                  instituteName: institute.name,
                                  fee: item.fee,
                                  fallbackCurrencyCode: currencyCode,
                                })
                              }
                              className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] font-semibold hover:bg-[#DBEAFE] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                              <span>Receipt</span>
                            </button>
                          )}

                          {item.remainingBalance > 0 && (() => {
                            const linkedParent = users.find(
                              (u) =>
                                u.role === 'parent' &&
                                (u.linkedStudentIds || []).includes(f.studentId)
                            );
                            const recipientPhone =
                              linkedParent?.phone || f.parentPhone || student?.parentPhone || student?.phone || '';
                            const msgText = buildFeeReminderWhatsAppText({
                              instituteName: institute.name,
                              studentName: f.studentName || student?.displayName || f.studentId,
                              fee: f,
                              currencyCode: f.currencyCode || currencyCode,
                              lateFeeAmount: item.lateFee,
                              parentName: linkedParent?.displayName || f.parentName,
                              isOverdue: item.status === 'overdue',
                              isLateFee: item.lateFee > 0,
                            });
                            const recipientProfile: UserProfile = linkedParent || {
                              uid: `parent_${f.studentId}`,
                              email: student?.parentEmail || '',
                              displayName: f.parentName || `${f.studentName || 'Student'} Parent`,
                              phone: recipientPhone,
                              role: 'parent',
                              notifyOnAbsence: true,
                              notifyOnNotices: true,
                            };
                            const stuProfile: UserProfile = student || {
                              uid: f.studentId,
                              email: '',
                              displayName: f.studentName || f.studentId,
                              phone: '',
                              role: 'student',
                              notifyOnAbsence: true,
                              notifyOnNotices: true,
                            };
                            const openConfirmedFeeReminder = (
                              preferredLabel: string,
                              preferredChannel: 'whatsapp' | 'sms'
                            ) => {
                              setFeeDispatchPayload({
                                categoryLabel: preferredLabel,
                                categoryTone: item.status === 'overdue' ? 'urgent' : 'warning',
                                studentName: f.studentName || student?.displayName || f.studentId,
                                studentCode,
                                batchName: f.batchName,
                                parentName: recipientProfile.displayName,
                                parentRelationship: f.parentRelationship,
                                recipientPhone,
                                defaultMessage: msgText,
                                defaultChannel: preferredChannel,
                                isDemoData: item.isTestData,
                                onLogConfirmed: async (channelUsed, finalMessage) => {
                                  if (onLogIndividualWhatsApp) {
                                    await onLogIndividualWhatsApp({
                                      recipient: recipientProfile,
                                      student: stuProfile,
                                      subject: `${item.lateFee > 0 ? 'Late Fee' : item.status === 'overdue' ? 'Overdue' : 'Pending'} Fee Reminder`,
                                      body: finalMessage,
                                      category: item.lateFee > 0 ? 'fee_late' : 'fee_overdue',
                                      channel: channelUsed,
                                    });
                                  }
                                },
                              });
                            };
                            return (
                              <>
                                <button
                                  type="button"
                                  disabled={!recipientPhone}
                                  onClick={() => openConfirmedFeeReminder('Fee Reminder (WhatsApp)', 'whatsapp')}
                                  className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] font-semibold hover:bg-[#DCFCE7] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <MessageCircle className="w-3 h-3" />
                                  <span>WhatsApp</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={!recipientPhone}
                                  onClick={() => openConfirmedFeeReminder('Fee Reminder (Normal SMS)', 'sms')}
                                  className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] font-semibold hover:bg-[#DBEAFE] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <MessageSquare className="w-3 h-3" />
                                  <span>Normal SMS</span>
                                </button>
                              </>
                            );
                          })()}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Fee Details & Payment History Modal */}
      {inspectedItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={`Fee details and payment history for ${inspectedItem.fee.studentName || inspectedItem.fee.studentId}`}
        >
          <div className="surface-card w-full max-w-2xl p-6 space-y-5 shadow-2xl border-[#CBD5E1] max-h-[88vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8]">
                    Student Fee Account
                  </span>
                  <FeeStatusBadge status={inspectedItem.status} />
                </div>
                <h3 className="font-display text-xl font-bold text-[#0F172A] mt-1">
                  {inspectedItem.fee.studentName || inspectedItem.fee.studentId}
                </h3>
                <p className="text-xs text-[#64748B] font-mono-tabular">
                  {inspectedItem.fee.studentCode || inspectedItem.fee.studentId} ·{' '}
                  {inspectedItem.fee.batchName}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close fee details"
                onClick={() => setDetailFeeId(null)}
                className="p-2 rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="surface-inset p-3">
                <p className="text-[#64748B]">Net Course Fee</p>
                <p className="font-mono-tabular text-base font-bold text-[#0F172A]">
                  {formatCurrency(inspectedItem.netAmount, currencyCode)}
                </p>
              </div>
              <div className="surface-inset p-3">
                <p className="text-[#64748B]">Paid</p>
                <p className="font-mono-tabular text-base font-bold text-[#15803D]">
                  {formatCurrency(inspectedItem.paidAmount, currencyCode)}
                </p>
              </div>
              <div className="surface-inset p-3">
                <p className="text-[#64748B]">Late Fee</p>
                <p className="font-mono-tabular text-base font-bold text-[#B45309]">
                  {formatCurrency(inspectedItem.lateFee, currencyCode)}
                </p>
              </div>
              <div className="surface-inset p-3">
                <p className="text-[#64748B]">Total Payable</p>
                <p className="font-mono-tabular text-base font-bold text-[#DC2626]">
                  {formatCurrency(inspectedItem.totalPayableWithLateFee, currencyCode)}
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#0F172A] flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-[#1D4ED8]" />
                <span>Payment History ({inspectedItem.paymentHistory.length})</span>
              </h4>

              {inspectedItem.paymentHistory.length === 0 ? (
                <div className="surface-inset p-4 text-xs text-[#64748B]">
                  No installments recorded yet. Use &ldquo;Record Payment&rdquo; or &ldquo;Mark as Paid&rdquo; when fees are received.
                </div>
              ) : (
                <div className="border border-[#E2E8F0] rounded-lg overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#64748B]">
                        <th className="py-2 px-3 font-semibold">Date</th>
                        <th className="py-2 px-3 font-semibold">Receipt No</th>
                        <th className="py-2 px-3 font-semibold">Mode</th>
                        <th className="py-2 px-3 font-semibold">Note</th>
                        <th className="py-2 px-3 font-semibold text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {inspectedItem.paymentHistory.map((entry) => (
                        <tr key={entry.id}>
                          <td className="py-2 px-3 font-mono-tabular text-[#334155]">
                            {entry.paidDate}
                          </td>
                          <td className="py-2 px-3 font-mono-tabular font-semibold text-[#1D4ED8]">
                            {entry.receiptNo}
                          </td>
                          <td className="py-2 px-3 uppercase text-[#64748B]">
                            {entry.paymentMethod.replace('_', ' ')}
                          </td>
                          <td className="py-2 px-3 text-[#64748B]">
                            {entry.note || 'Installment recorded'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono-tabular font-bold text-[#15803D]">
                            {formatCurrency(entry.amount, currencyCode)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-[#E2E8F0]">
              {(inspectedItem.paidAmount > 0 || inspectedItem.status === 'paid') && (
                <button
                  type="button"
                  onClick={() =>
                    downloadFeeReceiptPdf({
                      instituteName: institute.name,
                      fee: inspectedItem.fee,
                      fallbackCurrencyCode: currencyCode,
                    })
                  }
                  className="min-h-[38px] px-4 py-2 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Receipt PDF</span>
                </button>
              )}
              {inspectedItem.remainingBalance > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setDetailFeeId(null);
                    openRecordPaymentModal(inspectedItem);
                  }}
                  className="min-h-[38px] px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <IndianRupee className="w-3.5 h-3.5" />
                  <span>Record Payment</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      {paymentTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={`Record payment for ${paymentTarget.fee.studentName || paymentTarget.fee.studentId}`}
        >
          <div className="surface-card w-full max-w-md p-6 space-y-4 shadow-2xl border-[#CBD5E1] max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#15803D]">
                  Record Fee Payment
                </p>
                <h3 className="font-display text-lg font-bold text-[#0F172A]">
                  {paymentTarget.fee.studentName || paymentTarget.fee.studentId}
                </h3>
                <p className="text-xs text-[#64748B] font-mono-tabular">
                  {paymentTarget.fee.studentCode || paymentTarget.fee.studentId} · Balance{' '}
                  {formatCurrency(paymentTarget.remainingBalance, currencyCode)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close payment modal"
                onClick={() => setPaymentTarget(null)}
                className="p-1.5 rounded-lg border border-[#E2E8F0] text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {payError && (
              <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2 text-xs text-[#DC2626]">
                {payError}
              </div>
            )}

            <form onSubmit={(e) => void handleSubmitPayment(e)} className="space-y-3.5">
              <div className="space-y-1">
                <label htmlFor="rec-pay-amount" className="block text-xs font-semibold text-[#334155]">
                  Payment Amount ({currencyCode})
                </label>
                <input
                  id="rec-pay-amount"
                  type="number"
                  min={1}
                  max={paymentTarget.remainingBalance}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full min-h-[40px] input-field px-3 text-sm font-mono-tabular"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="rec-pay-method" className="block text-xs font-semibold text-[#334155]">
                    Payment Mode
                  </label>
                  <select
                    id="rec-pay-method"
                    value={payMethod}
                    onChange={(e) =>
                      setPayMethod(e.target.value as FeePaymentEntry['paymentMethod'])
                    }
                    className="w-full min-h-[40px] input-field px-2.5 text-xs"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI Transfer (Offline Receipt)</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="cheque">Cheque</option>
                    <option value="card">Card at Desk</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="rec-pay-date" className="block text-xs font-semibold text-[#334155]">
                    Payment Date
                  </label>
                  <input
                    id="rec-pay-date"
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full min-h-[40px] input-field px-2.5 text-xs font-mono-tabular"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="rec-pay-note" className="block text-xs font-semibold text-[#334155]">
                  Note / Reference
                </label>
                <input
                  id="rec-pay-note"
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="Installment / UPI Ref"
                  className="w-full min-h-[40px] input-field px-3 text-xs"
                />
              </div>

              <div className="surface-inset p-3 text-xs flex items-center justify-between">
                <span className="text-[#64748B]">Balance After Payment:</span>
                <span className="font-mono-tabular font-bold text-[#1D4ED8]">
                  {formatCurrency(paymentPreviewRemaining, currencyCode)} (
                  {paymentPreviewRemaining === 0 ? 'PAID' : paymentTarget.status.toUpperCase()})
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setPaymentTarget(null)}
                  className="min-h-[38px] px-4 py-2 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPayment}
                  className="min-h-[38px] px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] disabled:opacity-50 cursor-pointer"
                >
                  {savingPayment ? 'Saving...' : 'Confirm & Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
