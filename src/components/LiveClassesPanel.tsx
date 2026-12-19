import { useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  History,
  Play,
  Plus,
  Square,
  Video,
  XCircle,
} from 'lucide-react';
import type {
  Batch,
  Enrollment,
  Institute,
  OnlineClass,
  UserProfile,
  UserRole,
} from '../types/meridian';
import { filterBatchesForUser, filterByBatchAccess } from '../utils/portalSelectors';
import { EmptyState, ToastBanner } from './ui/DesignSystem';

interface LiveClassesPanelProps {
  role: UserRole;
  institute: Institute;
  currentUser: UserProfile;
  batches: Batch[];
  enrollments: Enrollment[];
  onlineClasses: OnlineClass[];
  onCreateOnlineClass?: (cls: Omit<OnlineClass, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateClassStatus?: (cls: OnlineClass, status: OnlineClass['status']) => Promise<void>;
}

export function LiveClassesPanel({
  role,
  currentUser,
  batches,
  enrollments,
  onlineClasses,
  onCreateOnlineClass,
  onUpdateClassStatus,
}: LiveClassesPanelProps) {
  const canSchedule = (role === 'owner' || role === 'teacher') && Boolean(onCreateOnlineClass);

  const accessibleBatches = useMemo(
    () =>
      filterBatchesForUser({
        role,
        user: currentUser,
        batches,
        enrollments,
      }),
    [role, currentUser, batches, enrollments]
  );

  const scopedClasses = useMemo(
    () =>
      filterByBatchAccess({
        role,
        user: currentUser,
        batches,
        enrollments,
        items: onlineClasses,
      }),
    [role, currentUser, batches, enrollments, onlineClasses]
  );

  const [batchId, setBatchId] = useState(accessibleBatches[0]?.id || '');
  const [subject, setSubject] = useState(accessibleBatches[0]?.subject || 'Physics');
  const [title, setTitle] = useState('');
  const [platform, setPlatform] = useState<NonNullable<OnlineClass['platform']>>('Google Meet');
  const [meetingUrl, setMeetingUrl] = useState('');
  const [scheduledDate, setScheduledDate] = useState(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('05:00 PM');
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [recordingUrl, setRecordingUrl] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ variant: 'success' | 'error'; message: string } | null>(null);

  const activeBatchId = batchId || accessibleBatches[0]?.id || '';

  const upcomingAndLive = useMemo(
    () =>
      scopedClasses
        .filter((c) => c.status === 'live' || c.status === 'scheduled')
        .sort((a, b) => {
          if (a.status === 'live' && b.status !== 'live') return -1;
          if (b.status === 'live' && a.status !== 'live') return 1;
          return `${a.scheduledDate} ${a.startTime}`.localeCompare(`${b.scheduledDate} ${b.startTime}`);
        }),
    [scopedClasses]
  );

  const historyClasses = useMemo(
    () =>
      scopedClasses
        .filter((c) => c.status === 'completed' || c.status === 'cancelled')
        .sort((a, b) => `${b.scheduledDate} ${b.startTime}`.localeCompare(`${a.scheduledDate} ${a.startTime}`)),
    [scopedClasses]
  );

  async function handleSchedule(e: FormEvent) {
    e.preventDefault();
    if (!onCreateOnlineClass || !activeBatchId || !title.trim() || !meetingUrl.trim()) return;
    const selectedBatch = batches.find((b) => b.id === activeBatchId);
    setSaving(true);
    setToast(null);
    try {
      await onCreateOnlineClass({
        id: `oc_${Date.now()}`,
        batchId: activeBatchId,
        batchName: selectedBatch?.name || activeBatchId,
        subject: subject.trim() || selectedBatch?.subject || 'General',
        title: title.trim(),
        platform,
        meetingUrl: meetingUrl.trim(),
        recordingUrl: recordingUrl.trim() || undefined,
        scheduledDate,
        startTime: startTime.trim() || '05:00 PM',
        durationMinutes: Math.max(10, Math.min(480, Math.round(Number(durationMinutes) || 60))),
        status: 'scheduled',
        teacherId: selectedBatch?.teacherId || currentUser.uid,
        teacherName: selectedBatch?.teacherName || currentUser.displayName,
      });
      setTitle('');
      setMeetingUrl('');
      setRecordingUrl('');
      setToast({ variant: 'success', message: 'Online class scheduled and visible to batch students.' });
    } catch (err) {
      setToast({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Unable to schedule online class.',
      });
    } finally {
      setSaving(false);
    }
  }

  function handleCopyLink(cls: OnlineClass) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(cls.meetingUrl);
      setCopiedId(cls.id);
      setTimeout(() => setCopiedId(null), 2000);
    }
  }

  return (
    <div className="space-y-6">
      {toast && (
        <ToastBanner variant={toast.variant} message={toast.message} onDismiss={() => setToast(null)} />
      )}

      {canSchedule && (
        <section className="surface-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
            <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#1D4ED8]" />
              <span>Schedule Online Class</span>
            </h2>
            <span className="text-xs font-mono-tabular text-[#64748B]">
              {accessibleBatches.length} batch{accessibleBatches.length === 1 ? '' : 'es'}
            </span>
          </div>

          {accessibleBatches.length === 0 ? (
            <EmptyState
              icon={Video}
              title="No assigned batches available"
              description="Create or assign a batch before scheduling an online class."
            />
          ) : (
            <form onSubmit={(e) => void handleSchedule(e)} className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div className="space-y-1">
                <label htmlFor="oc-batch" className="block text-xs font-semibold text-[#334155]">
                  Batch
                </label>
                <select
                  id="oc-batch"
                  value={activeBatchId}
                  onChange={(e) => {
                    setBatchId(e.target.value);
                    const found = accessibleBatches.find((b) => b.id === e.target.value);
                    if (found) setSubject(found.subject);
                  }}
                  className="w-full min-h-[42px] input-field px-3 text-sm"
                >
                  {accessibleBatches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.subject})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="oc-subject" className="block text-xs font-semibold text-[#334155]">
                  Subject
                </label>
                <input
                  id="oc-subject"
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Physics"
                  className="w-full min-h-[42px] input-field px-3 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="oc-platform" className="block text-xs font-semibold text-[#334155]">
                  Platform Selection
                </label>
                <select
                  id="oc-platform"
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value as NonNullable<OnlineClass['platform']>)}
                  className="w-full min-h-[42px] input-field px-3 text-sm"
                >
                  <option value="Google Meet">Google Meet</option>
                  <option value="Zoom">Zoom</option>
                  <option value="Microsoft Teams">Microsoft Teams</option>
                  <option value="YouTube Live">YouTube Live</option>
                </select>
              </div>

              <div className="space-y-1 md:col-span-2">
                <label htmlFor="oc-title" className="block text-xs font-semibold text-[#334155]">
                  Class Topic / Title
                </label>
                <input
                  id="oc-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Electrostatics Numerical Workshop"
                  className="w-full min-h-[42px] input-field px-3 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="oc-duration" className="block text-xs font-semibold text-[#334155]">
                  Duration (minutes)
                </label>
                <input
                  id="oc-duration"
                  type="number"
                  min={10}
                  max={480}
                  required
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  className="w-full min-h-[42px] input-field px-3 text-sm font-mono-tabular"
                />
              </div>

              <div className="space-y-1 md:col-span-2">
                <label htmlFor="oc-link" className="block text-xs font-semibold text-[#334155]">
                  Meeting Link (Google Meet / Zoom)
                </label>
                <input
                  id="oc-link"
                  type="url"
                  required
                  value={meetingUrl}
                  onChange={(e) => setMeetingUrl(e.target.value)}
                  placeholder="https://meet.google.com/..."
                  className="w-full min-h-[42px] input-field px-3 text-sm font-mono-tabular"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label htmlFor="oc-date" className="block text-xs font-semibold text-[#334155]">
                    Date
                  </label>
                  <input
                    id="oc-date"
                    type="date"
                    required
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="w-full min-h-[42px] input-field px-2.5 text-xs font-mono-tabular"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="oc-time" className="block text-xs font-semibold text-[#334155]">
                    Start Time
                  </label>
                  <input
                    id="oc-time"
                    type="text"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    placeholder="05:00 PM"
                    className="w-full min-h-[42px] input-field px-2.5 text-xs font-mono-tabular"
                  />
                </div>
              </div>

              <div className="space-y-1 md:col-span-2">
                <label htmlFor="oc-recording" className="block text-xs font-semibold text-[#334155]">
                  Recording / Link (optional)
                </label>
                <input
                  id="oc-recording"
                  type="url"
                  value={recordingUrl}
                  onChange={(e) => setRecordingUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full min-h-[42px] input-field px-3 text-sm font-mono-tabular"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full min-h-[42px] px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold hover:bg-[#1E40AF] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Scheduling...' : 'Schedule Online Class'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 surface-card p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
              <Video className="w-4 h-4 text-[#1D4ED8]" />
              <span>Upcoming &amp; Live Classes ({upcomingAndLive.length})</span>
            </h2>
          </div>

          {upcomingAndLive.length === 0 ? (
            <EmptyState
              icon={Video}
              title="No upcoming or live classes"
              description="Scheduled online lectures and live meeting links appear here."
            />
          ) : (
            <div className="space-y-3">
              {upcomingAndLive.map((cls) => (
                <article
                  key={cls.id}
                  className={`rounded-xl border p-4 space-y-3 ${
                    cls.status === 'live'
                      ? 'bg-[#EFF6FF] border-[#BFDBFE]'
                      : 'bg-[#F8FAFC] border-[#E2E8F0]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                            cls.status === 'live'
                              ? 'bg-[#DC2626] text-white'
                              : 'bg-[#DBEAFE] text-[#1D4ED8]'
                          }`}
                        >
                          {cls.status === 'live' ? 'LIVE NOW' : 'UPCOMING'}
                        </span>
                        <span className="text-xs font-semibold text-[#1D4ED8]">
                          {cls.subject} · {cls.batchName || cls.batchId}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-[#0F172A]">{cls.title}</h3>
                      <p className="text-xs text-[#64748B] font-mono-tabular flex flex-wrap items-center gap-2">
                        <Clock className="w-3.5 h-3.5 text-[#1D4ED8]" />
                        <span>
                          {cls.scheduledDate} · {cls.startTime} · {cls.durationMinutes}m
                        </span>
                        <span>·</span>
                        <span>{cls.teacherName}</span>
                        {cls.platform && (
                          <>
                            <span>·</span>
                            <span>{cls.platform}</span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={cls.meetingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] inline-flex items-center gap-1.5"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Join Class</span>
                      </a>

                      <button
                        type="button"
                        onClick={() => handleCopyLink(cls)}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedId === cls.id ? (
                          <Check className="w-3.5 h-3.5 text-[#15803D]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-[#64748B]" />
                        )}
                        <span>{copiedId === cls.id ? 'Copied' : 'Copy Link'}</span>
                      </button>
                    </div>
                  </div>

                  {canSchedule && onUpdateClassStatus && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E2E8F0]">
                      {cls.status !== 'live' && (
                        <button
                          type="button"
                          onClick={() => void onUpdateClassStatus(cls, 'live')}
                          className="min-h-[32px] px-3 py-1 rounded-lg bg-[#16A34A] text-white text-xs font-semibold hover:bg-[#15803D] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Play className="w-3 h-3" />
                          <span>Start Live</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void onUpdateClassStatus(cls, 'completed')}
                        className="min-h-[32px] px-3 py-1 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Square className="w-3 h-3 text-[#64748B]" />
                        <span>End Class</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onUpdateClassStatus(cls, 'cancelled')}
                        className="min-h-[32px] px-3 py-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3 h-3" />
                        <span>Cancel</span>
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 surface-card p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
              <History className="w-4 h-4 text-[#1D4ED8]" />
              <span>History ({historyClasses.length})</span>
            </h2>
          </div>

          {historyClasses.length === 0 ? (
            <p className="text-xs text-[#64748B]">
              Completed or cancelled online lectures appear here.
            </p>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {historyClasses.map((cls) => (
                <article key={cls.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#0F172A]">{cls.title}</h3>
                    <span
                      className={`text-[10px] font-bold uppercase ${
                        cls.status === 'completed' ? 'text-[#15803D]' : 'text-[#DC2626]'
                      }`}
                    >
                      {cls.status}
                    </span>
                  </div>
                  <p className="text-xs text-[#64748B] font-mono-tabular">
                    {cls.subject} · {cls.scheduledDate} · {cls.startTime} ({cls.durationMinutes}m)
                  </p>
                  {cls.recordingUrl && (
                    <a
                      href={cls.recordingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Open Recording / Link</span>
                    </a>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
