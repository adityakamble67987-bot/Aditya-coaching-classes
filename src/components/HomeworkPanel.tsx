import { useMemo, useState, type FormEvent } from 'react';
import { BookOpenCheck, Calendar, ExternalLink, Plus, Trash2 } from 'lucide-react';
import type { Batch, HomeworkItem, UserProfile } from '../types/meridian';
import { EmptyState, ToastBanner } from './ui/DesignSystem';

interface HomeworkPanelProps {
  currentUser: UserProfile;
  batches: Batch[];
  homework: HomeworkItem[];
  canManage: boolean;
  onCreateHomework?: (input: Omit<HomeworkItem, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onDeleteHomework?: (id: string) => Promise<void>;
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function HomeworkPanel({
  currentUser,
  batches,
  homework,
  canManage,
  onCreateHomework,
  onDeleteHomework,
}: HomeworkPanelProps) {
  const [selectedBatchFilter, setSelectedBatchFilter] = useState<string>('all');
  const [showForm, setShowForm] = useState(false);
  const [batchId, setBatchId] = useState<string>(batches[0]?.id || '');
  const [subject, setSubject] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assignedDate, setAssignedDate] = useState(getTodayIso());
  const [dueDate, setDueDate] = useState(addDaysIso(2));
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const visibleHomework = useMemo(() => {
    const filtered =
      selectedBatchFilter === 'all'
        ? homework
        : homework.filter((h) => h.batchId === selectedBatchFilter);
    return [...filtered].sort((a, b) => (b.assignedDate || '').localeCompare(a.assignedDate || ''));
  }, [homework, selectedBatchFilter]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!onCreateHomework) return;
    setFeedback(null);

    const targetBatch = batches.find((b) => b.id === (batchId || batches[0]?.id));
    if (!targetBatch) {
      setFeedback({ type: 'error', message: 'Select a batch before assigning homework.' });
      return;
    }
    if (!title.trim() || !description.trim()) {
      setFeedback({ type: 'error', message: 'Enter both a homework title and instructions.' });
      return;
    }
    const cleanUrl = attachmentUrl.trim();
    if (cleanUrl && !/^https:\/\//i.test(cleanUrl)) {
      setFeedback({ type: 'error', message: 'Attachment link must start with https://.' });
      return;
    }

    setSubmitting(true);
    try {
      await onCreateHomework({
        instituteId: currentUser.instituteId,
        batchId: targetBatch.id,
        batchName: targetBatch.name,
        subject: subject.trim() || targetBatch.subject || 'General',
        title: title.trim(),
        description: description.trim(),
        assignedDate,
        dueDate,
        attachmentUrl: cleanUrl || undefined,
        assignedBy: currentUser.uid,
        assignedByName: currentUser.displayName,
        status: 'active',
      });
      setTitle('');
      setDescription('');
      setSubject('');
      setAttachmentUrl('');
      setShowForm(false);
      setFeedback({ type: 'success', message: `Homework assigned to ${targetBatch.name}.` });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to save homework.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  const today = getTodayIso();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0F172A]">Homework &amp; Assignments</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            {canManage
              ? 'Assign daily practice and track homework across your authorized batches.'
              : 'Review daily homework, instructions, and submission due dates.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {batches.length > 1 && (
            <select
              aria-label="Filter homework by batch"
              value={selectedBatchFilter}
              onChange={(e) => setSelectedBatchFilter(e.target.value)}
              className="min-h-[38px] input-field px-3 py-1.5 text-xs font-medium"
            >
              <option value="all">All Batches</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
          {canManage && onCreateHomework && (
            <button
              type="button"
              onClick={() => {
                setShowForm((prev) => !prev);
                if (!batchId && batches[0]?.id) setBatchId(batches[0].id);
              }}
              className="min-h-[38px] px-4 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{showForm ? 'Close Form' : 'Assign Homework'}</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <ToastBanner
          variant={feedback.type}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {canManage && showForm && onCreateHomework && (
        <form onSubmit={(e) => void handleSubmit(e)} className="surface-card p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="hw-batch" className="block text-xs font-semibold text-[#334155]">
                Batch
              </label>
              <select
                id="hw-batch"
                required
                value={batchId || batches[0]?.id || ''}
                onChange={(e) => setBatchId(e.target.value)}
                className="w-full min-h-[40px] input-field px-3 text-xs"
              >
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.subject})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="hw-subject" className="block text-xs font-semibold text-[#334155]">
                Subject
              </label>
              <input
                id="hw-subject"
                type="text"
                placeholder="e.g. Physics"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full min-h-[40px] input-field px-3 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="hw-due" className="block text-xs font-semibold text-[#334155]">
                Due Date
              </label>
              <input
                id="hw-due"
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full min-h-[40px] input-field px-3 text-xs font-mono-tabular"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="hw-title" className="block text-xs font-semibold text-[#334155]">
                Assignment Title
              </label>
              <input
                id="hw-title"
                type="text"
                required
                placeholder="e.g. Kinematics Numericals Sheet 4"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full min-h-[40px] input-field px-3 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="hw-assigned" className="block text-xs font-semibold text-[#334155]">
                Assigned Date
              </label>
              <input
                id="hw-assigned"
                type="date"
                required
                value={assignedDate}
                onChange={(e) => setAssignedDate(e.target.value)}
                className="w-full min-h-[40px] input-field px-3 text-xs font-mono-tabular"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
              <label htmlFor="hw-desc" className="block text-xs font-semibold text-[#334155]">
                Instructions
              </label>
              <textarea
                id="hw-desc"
                rows={3}
                required
                placeholder="Solve Questions 1–15 in your class notebook and submit during the next session."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full input-field px-3 py-2 text-xs"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
              <label htmlFor="hw-link" className="block text-xs font-semibold text-[#334155]">
                Reference Worksheet Link (optional, https://)
              </label>
              <input
                id="hw-link"
                type="url"
                placeholder="https://drive.google.com/..."
                value={attachmentUrl}
                onChange={(e) => setAttachmentUrl(e.target.value)}
                className="w-full min-h-[40px] input-field px-3 text-xs"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2 border-t border-[#E2E8F0]">
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[40px] px-5 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Publishing...' : 'Publish Homework'}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="min-h-[40px] px-4 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {visibleHomework.length === 0 ? (
        <EmptyState
          icon={BookOpenCheck}
          title="No homework posted yet"
          description={
            canManage
              ? 'Use Assign Homework to share daily practice tasks with students and parents.'
              : 'Your teacher has not posted any homework for this batch yet.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleHomework.map((item) => {
            const batchLabel =
              item.batchName || batches.find((b) => b.id === item.batchId)?.name || 'Batch';
            const isPastDue = item.dueDate && item.dueDate < today && item.status !== 'closed';
            return (
              <article key={item.id} className="surface-card p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]">
                        {item.subject}
                      </span>
                      <span className="text-[11px] font-medium text-[#64748B] truncate">
                        {batchLabel}
                      </span>
                      {isPastDue && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]">
                          Past Due
                        </span>
                      )}
                    </div>
                    <h3 className="font-display text-base font-bold text-[#0F172A]">
                      {item.title}
                    </h3>
                  </div>

                  {canManage && onDeleteHomework && (
                    <button
                      type="button"
                      onClick={() => void onDeleteHomework(item.id)}
                      aria-label={`Remove homework ${item.title}`}
                      className="p-2 rounded-lg text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <p className="text-xs sm:text-sm text-[#475569] leading-relaxed whitespace-pre-line">
                  {item.description}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E2E8F0] text-[11px] text-[#64748B]">
                  <span className="inline-flex items-center gap-1 font-mono-tabular">
                    <Calendar className="w-3.5 h-3.5 text-[#1D4ED8]" />
                    <span>
                      Assigned: {item.assignedDate} · Due: <strong className="text-[#0F172A]">{item.dueDate}</strong>
                    </span>
                  </span>

                  {item.attachmentUrl && /^https:\/\//i.test(item.attachmentUrl) && (
                    <a
                      href={item.attachmentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#1D4ED8] font-semibold hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Worksheet</span>
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
