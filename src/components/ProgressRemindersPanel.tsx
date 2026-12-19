import { useMemo, useState, type FormEvent } from 'react';
import {
  BellRing,
  CalendarClock,
  CheckCircle2,
  Download,
  MessageCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  AttendanceRecord,
  Batch,
  ExamResult,
  Institute,
  PerformanceAssessment,
  ProgressReminder,
  UserProfile,
} from '../types/meridian';
import { computeStudentAttendanceStats } from '../utils/attendance';
import { getTodayIso } from '../utils/feeManagement';
import { downloadAcademicReportPdf } from '../utils/pdfReport';
import { computeStudentExamAverage } from '../utils/portalSelectors';
import { DEMO_INITIAL_DATE } from '../utils/testStudentDatabase';
import {
  buildProgressReportWhatsAppMessage,
  computeNextReminderDate,
  enrichAndSortProgressReminders,
  getEndOfMonthIso,
} from '../utils/progressReminders';
import type { DispatchModalPayload } from './MessageDispatchModal';
import { EmptyState, ToastBanner } from './ui/DesignSystem';

interface ProgressRemindersPanelProps {
  institute: Institute;
  currentUser: UserProfile;
  users: UserProfile[];
  batches: Batch[];
  records: AttendanceRecord[];
  exams: ExamResult[];
  assessments: PerformanceAssessment[];
  reminders: ProgressReminder[];
  onSaveReminder: (
    reminder: Omit<ProgressReminder, 'createdAt' | 'updatedAt'>,
    isExisting: boolean
  ) => Promise<void>;
  onDeleteReminder?: (reminderId: string) => Promise<void>;
  onOpenShareModal: (payload: DispatchModalPayload) => void;
  onLogConfirmedShare?: (params: {
    recipient: UserProfile;
    student: UserProfile;
    subject: string;
    body: string;
    channel: 'whatsapp' | 'sms';
  }) => Promise<void>;
}

export function ProgressRemindersPanel({
  institute,
  currentUser,
  users,
  batches,
  records,
  exams,
  assessments,
  reminders,
  onSaveReminder,
  onDeleteReminder,
  onOpenShareModal,
  onLogConfirmedShare,
}: ProgressRemindersPanelProps) {
  const hasSeededTestData = reminders.some((r) => r.isTestData);
  const todayIso = hasSeededTestData ? DEMO_INITIAL_DATE : getTodayIso();
  const students = useMemo(
    () =>
      users
        .filter((u) => u.role === 'student')
        .sort((a, b) => a.displayName.localeCompare(b.displayName)),
    [users]
  );

  const [selectedStudentId, setSelectedStudentId] = useState(students[0]?.uid || '');
  const [title, setTitle] = useState('Monthly Academic Progress Review');
  const [reminderDate, setReminderDate] = useState(todayIso);
  const [recurrence, setRecurrence] = useState<ProgressReminder['recurrence']>('monthly');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [editingDateId, setEditingDateId] = useState<string | null>(null);
  const [editingDateValue, setEditingDateValue] = useState('');
  const [savingDateId, setSavingDateId] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    variant: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  const enriched = useMemo(
    () => enrichAndSortProgressReminders(reminders, todayIso),
    [reminders, todayIso]
  );
  const dueOrOverdue = useMemo(
    () => enriched.filter((r) => r.status === 'scheduled' && (r.isDueToday || r.isOverdue)),
    [enriched]
  );

  function getStudentContext(studentId: string) {
    const student =
      students.find((s) => s.uid === studentId) ||
      ({
        uid: studentId,
        email: '',
        displayName: studentId,
        phone: '',
        role: 'student',
        notifyOnAbsence: true,
        notifyOnNotices: true,
      } as UserProfile);
    const linkedParent = users.find(
      (u) => u.role === 'parent' && (u.linkedStudentIds || []).includes(studentId)
    );
    const batch = batches.find(
      (b) => (student.enrolledBatchIds || []).includes(b.id) || b.subject === student.course
    );
    const stats = computeStudentAttendanceStats(studentId, student.displayName, records);
    const examStats = computeStudentExamAverage(exams, studentId);
    const studentAssessments = assessments
      .filter((a) => a.studentId === studentId)
      .sort((a, b) =>
        (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')
      );
    const studentExams = exams.filter((e) => e.studentId === studentId);
    return {
      student,
      linkedParent,
      batch,
      stats,
      examStats,
      studentAssessments,
      studentExams,
    };
  }

  function handleRecurrenceChange(nextRecurrence: ProgressReminder['recurrence']) {
    setRecurrence(nextRecurrence);
    if (nextRecurrence === 'month_end') {
      const refDate = reminderDate || todayIso;
      const year = Number(refDate.slice(0, 4)) || new Date().getUTCFullYear();
      const monthIdx0 = Math.max(0, (Number(refDate.slice(5, 7)) || 1) - 1);
      setReminderDate(getEndOfMonthIso(year, monthIdx0));
    }
  }

  async function handleCreateReminder(e: FormEvent) {
    e.preventDefault();
    const stuId = selectedStudentId || students[0]?.uid;
    if (!stuId || !title.trim() || !reminderDate) return;
    setSaving(true);
    setToast(null);
    try {
      const { student, linkedParent, batch } = getStudentContext(stuId);
      await onSaveReminder(
        {
          id: `prem_${Date.now()}`,
          instituteId: institute.id,
          studentId: student.uid,
          studentName: student.displayName,
          studentCode: student.admissionId || student.rollNumber,
          batchId: batch?.id,
          batchName: batch?.name || student.course,
          parentId: linkedParent?.uid,
          parentName: linkedParent?.displayName || `${student.displayName}'s Parent`,
          parentPhone: linkedParent?.phone || student.parentPhone || '',
          studentPhone: student.phone || '',
          title: title.trim(),
          reminderDate,
          recurrence,
          status: 'scheduled',
          notes: notes.trim() || undefined,
          createdBy: currentUser.uid,
          createdByName: currentUser.displayName,
          ...(student.isTestData || student.isTestAccount ? { isTestData: true } : {}),
        },
        false
      );
      setNotes('');
      setToast({
        variant: 'success',
        message: `Progress reminder scheduled for ${student.displayName} on ${reminderDate}.`,
      });
    } catch (err) {
      setToast({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Unable to save progress reminder.',
      });
    } finally {
      setSaving(false);
    }
  }

  function handleDownloadReport(reminder: ProgressReminder) {
    const ctx = getStudentContext(reminder.studentId);
    downloadAcademicReportPdf({
      instituteName: institute.name,
      student: ctx.student,
      stats: ctx.stats,
      examStats: ctx.examStats,
      assessments: ctx.studentAssessments,
      exams: ctx.studentExams,
    });
    setToast({
      variant: 'success',
      message: `Downloaded Monthly Progress Report PDF for ${reminder.studentName}.`,
    });
  }

  function handleShareViaWhatsApp(
    reminder: ProgressReminder,
    targetRole: 'parent' | 'student'
  ) {
    const ctx = getStudentContext(reminder.studentId);
    const recipientPhone =
      targetRole === 'parent'
        ? ctx.linkedParent?.phone || reminder.parentPhone || ctx.student.parentPhone || ''
        : ctx.student.phone || reminder.studentPhone || '';
    const recipientProfile: UserProfile =
      targetRole === 'parent'
        ? ctx.linkedParent || {
            uid: reminder.parentId || `parent_${reminder.studentId}`,
            email: ctx.student.parentEmail || '',
            displayName: reminder.parentName || `${reminder.studentName}'s Parent`,
            phone: recipientPhone,
            role: 'parent',
            notifyOnAbsence: true,
            notifyOnNotices: true,
          }
        : ctx.student;

    const latestRemark = ctx.studentAssessments[0]?.remarks;
    const messageBody = buildProgressReportWhatsAppMessage({
      instituteName: institute.name,
      studentName: reminder.studentName,
      studentCode: reminder.studentCode,
      batchName: reminder.batchName,
      attendanceRate: ctx.stats.attendanceRate,
      examAverage: ctx.examStats.averagePercent,
      latestRemark,
      reportPeriod: reminder.title,
      recipientRole: targetRole,
    });

    onOpenShareModal({
      categoryLabel: `Progress Report (${targetRole === 'parent' ? 'Parent' : 'Student'})`,
      categoryTone: 'info',
      studentName: reminder.studentName,
      studentCode: reminder.studentCode,
      batchName: reminder.batchName,
      parentName:
        targetRole === 'parent'
          ? reminder.parentName || ctx.linkedParent?.displayName
          : reminder.studentName,
      parentRelationship: targetRole === 'parent' ? 'Parent' : 'Student',
      recipientPhone,
      defaultMessage: messageBody,
      defaultChannel: 'whatsapp',
      isDemoData: reminder.isTestData,
      onLogConfirmed: async (channelUsed, finalMessage) => {
        if (onLogConfirmedShare) {
          await onLogConfirmedShare({
            recipient: recipientProfile,
            student: ctx.student,
            subject: `Monthly Progress Report — ${reminder.studentName}`,
            body: finalMessage,
            channel: channelUsed,
          });
        }
        await onSaveReminder(
          {
            ...reminder,
            lastSharedAt: new Date().toISOString(),
            lastTriggeredDate: todayIso,
          },
          true
        );
      },
    });
  }

  async function handleAdvanceOrComplete(reminder: ProgressReminder) {
    if (reminder.recurrence === 'none') {
      await onSaveReminder(
        {
          ...reminder,
          status: 'completed',
          lastTriggeredDate: todayIso,
        },
        true
      );
      setToast({
        variant: 'success',
        message: `Marked progress reminder complete for ${reminder.studentName}.`,
      });
      return;
    }

    const nextDate = computeNextReminderDate(reminder.reminderDate, reminder.recurrence);
    await onSaveReminder(
      {
        ...reminder,
        reminderDate: nextDate,
        lastTriggeredDate: todayIso,
      },
      true
    );
    setToast({
      variant: 'success',
      message: `Advanced recurring progress reminder for ${reminder.studentName} to ${nextDate}.`,
    });
  }

  async function handleSaveInlineDate(reminder: ProgressReminder) {
    if (!editingDateValue) return;
    setSavingDateId(reminder.id);
    setToast(null);
    try {
      await onSaveReminder(
        {
          ...reminder,
          reminderDate: editingDateValue,
        },
        true
      );
      setEditingDateId(null);
      setToast({
        variant: 'success',
        message: `Updated reminder date for ${reminder.studentName} to ${editingDateValue}.`,
      });
    } catch (err) {
      setToast({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Unable to update reminder date.',
      });
    } finally {
      setSavingDateId(null);
    }
  }

  return (
    <section className="surface-card p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
        <div>
          <h3 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-[#1D4ED8]" />
            <span>Progress Reminder System</span>
          </h3>
          <p className="text-xs text-[#64748B]">
            Schedule any custom date, monthly recurring, or month-end progress review alerts, download PDF reports, and share via WhatsApp after confirmation.
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-mono-tabular font-semibold text-[#1D4ED8]">
          {enriched.filter((r) => r.status === 'scheduled').length} Scheduled
        </span>
      </div>

      {toast && (
        <ToastBanner
          variant={toast.variant}
          message={toast.message}
          onDismiss={() => setToast(null)}
        />
      )}

      {dueOrOverdue.length > 0 && (
        <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-[#92400E]">
            <BellRing className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
            <div>
              <p className="font-bold text-[#92400E]">
                {dueOrOverdue.length} Progress Reminder{dueOrOverdue.length === 1 ? '' : 's'} Due ({todayIso})
              </p>
              <p className="text-[#B45309]">
                Download student progress reports below and share via WhatsApp with parents or students.
              </p>
            </div>
          </div>
        </div>
      )}

      <form
        onSubmit={(e) => void handleCreateReminder(e)}
        className="surface-inset p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
      >
        <div className="space-y-1">
          <label htmlFor="prem-student" className="block text-xs font-semibold text-[#334155]">
            Student
          </label>
          <select
            id="prem-student"
            value={selectedStudentId || students[0]?.uid || ''}
            onChange={(e) => setSelectedStudentId(e.target.value)}
            className="w-full min-h-[40px] input-field px-3 text-xs"
          >
            {students.length === 0 && <option value="">No students available</option>}
            {students.map((s) => (
              <option key={s.uid} value={s.uid}>
                {s.displayName} {s.admissionId || s.rollNumber ? `(${s.admissionId || s.rollNumber})` : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor="prem-title" className="block text-xs font-semibold text-[#334155]">
            Reminder Title
          </label>
          <input
            id="prem-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full min-h-[40px] input-field px-3 text-xs"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="prem-date" className="block text-xs font-semibold text-[#334155]">
            Reminder Date
          </label>
          <input
            id="prem-date"
            type="date"
            required
            value={reminderDate}
            onChange={(e) => setReminderDate(e.target.value)}
            className="w-full min-h-[40px] input-field px-3 text-xs font-mono-tabular"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="prem-recurrence" className="block text-xs font-semibold text-[#334155]">
            Schedule Type
          </label>
          <select
            id="prem-recurrence"
            value={recurrence}
            onChange={(e) =>
              handleRecurrenceChange(e.target.value as ProgressReminder['recurrence'])
            }
            className="w-full min-h-[40px] input-field px-3 text-xs"
          >
            <option value="none">Selected Date (One-Time)</option>
            <option value="monthly">Recurring Monthly</option>
            <option value="month_end">Recurring Month-End</option>
          </select>
        </div>

        <button
          type="submit"
          disabled={saving || students.length === 0}
          className="min-h-[40px] px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving...' : 'Set Reminder'}</span>
        </button>

        <div className="sm:col-span-2 lg:col-span-5 space-y-1">
          <label htmlFor="prem-notes" className="block text-xs font-semibold text-[#334155]">
            Reminder Note (Optional)
          </label>
          <input
            id="prem-notes"
            type="text"
            placeholder="e.g., Review test trend before parent WhatsApp share"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full min-h-[38px] input-field px-3 text-xs"
          />
        </div>
      </form>

      {enriched.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="No progress reminders scheduled"
          description="Select a student, choose a custom or recurring month-end date above, and set a reminder."
        />
      ) : (
        <div className="divide-y divide-[#E2E8F0]">
          {enriched.map((rem) => (
            <div
              key={rem.id}
              className="py-4 first:pt-0 last:pb-0 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-bold text-[#0F172A]">{rem.studentName}</p>
                  {rem.studentCode && (
                    <span className="px-1.5 py-0.5 rounded bg-[#EFF6FF] border border-[#BFDBFE] font-mono-tabular text-[10px] font-bold text-[#1D4ED8]">
                      {rem.studentCode}
                    </span>
                  )}
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase ${
                      rem.status === 'completed'
                        ? 'bg-[#F1F5F9] border-[#CBD5E1] text-[#64748B]'
                        : rem.isDueToday
                          ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
                          : rem.isOverdue
                            ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                            : 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]'
                    }`}
                  >
                    {rem.status === 'completed'
                      ? 'Completed'
                      : rem.isDueToday
                        ? 'Due Today'
                        : rem.isOverdue
                          ? 'Due / Action Needed'
                          : `In ${rem.daysUntil}d`}
                  </span>
                  <span className="px-2 py-0.5 rounded border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] text-[10px] font-semibold">
                    {rem.recurrenceLabel}
                  </span>
                </div>

                <p className="text-xs font-medium text-[#334155]">
                  {rem.title} · Due: <span className="font-mono-tabular font-bold">{rem.reminderDate}</span>
                  {rem.batchName ? ` · ${rem.batchName}` : ''}
                </p>

                {editingDateId === rem.id && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="date"
                      aria-label={`Change reminder date for ${rem.studentName}`}
                      value={editingDateValue}
                      onChange={(e) => setEditingDateValue(e.target.value)}
                      className="min-h-[34px] input-field px-2.5 text-xs font-mono-tabular"
                    />
                    <button
                      type="button"
                      disabled={!editingDateValue || savingDateId === rem.id}
                      onClick={() => void handleSaveInlineDate(rem)}
                      className="min-h-[34px] px-3 py-1 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] disabled:opacity-50 cursor-pointer"
                    >
                      {savingDateId === rem.id ? 'Saving...' : 'Save Date'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingDateId(null)}
                      className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#CBD5E1] bg-white text-[#475569] text-xs font-semibold hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {rem.notes && <p className="text-xs text-[#64748B]">{rem.notes}</p>}
                {rem.lastSharedAt && (
                  <p className="text-[11px] text-[#15803D] font-mono-tabular">
                    Last shared via WhatsApp: {rem.lastSharedAt.slice(0, 10)}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setEditingDateId(rem.id);
                    setEditingDateValue(rem.reminderDate);
                  }}
                  className="min-h-[34px] px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-[#334155] text-xs font-semibold hover:bg-[#F8FAFC] inline-flex items-center gap-1 cursor-pointer"
                >
                  <CalendarClock className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  <span>Change Date</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDownloadReport(rem)}
                  className="min-h-[34px] px-3 py-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] text-xs font-semibold hover:bg-[#DBEAFE] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Report PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleShareViaWhatsApp(rem, 'parent')}
                  className="min-h-[34px] px-3 py-1.5 rounded-lg bg-[#16A34A] text-white text-xs font-semibold hover:bg-[#15803D] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp Parent</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleShareViaWhatsApp(rem, 'student')}
                  className="min-h-[34px] px-3 py-1.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] text-xs font-semibold hover:bg-[#DCFCE7] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp Student</span>
                </button>

                {rem.status !== 'completed' && (
                  <button
                    type="button"
                    onClick={() => void handleAdvanceOrComplete(rem)}
                    className="min-h-[34px] px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-[#334155] text-xs font-semibold hover:bg-[#F1F5F9] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
                    <span>{rem.recurrence === 'none' ? 'Mark Done' : 'Next Month'}</span>
                  </button>
                )}

                {onDeleteReminder && (
                  <button
                    type="button"
                    aria-label={`Delete reminder ${rem.title}`}
                    onClick={() => void onDeleteReminder(rem.id)}
                    className="min-h-[34px] min-w-[34px] rounded-lg border border-[#FECACA] bg-white text-[#DC2626] hover:bg-[#FEF2F2] flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
