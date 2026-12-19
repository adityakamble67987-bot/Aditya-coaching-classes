import { useState, type FormEvent } from 'react';
import { Award, CheckCircle2, ClipboardCheck, Download, GraduationCap, Trophy } from 'lucide-react';
import type {
  Batch,
  Enrollment,
  ExamResult,
  ExamTest,
  Institute,
  TestAnswerKey,
  TestAttempt,
  TestQuestion,
  UserProfile,
} from '../types/meridian';
import { downloadExamResultPdf } from '../utils/pdfReport';
import { computeTestRankings } from '../utils/portalSelectors';
import { EmptyState, ToastBanner } from './ui/DesignSystem';

interface TestsExamPanelProps {
  role: 'owner' | 'teacher' | 'student' | 'parent';
  institute: Institute;
  currentUser: UserProfile;
  batches: Batch[];
  enrollments: Enrollment[];
  tests: ExamTest[];
  answerKeys: TestAnswerKey[];
  publishedReviews: TestAnswerKey[];
  attempts: TestAttempt[];
  examResults: ExamResult[];
  users?: UserProfile[];
  onSaveAttemptDraft?: (
    attempt: Omit<TestAttempt, 'createdAt' | 'updatedAt'>,
    isExisting: boolean
  ) => Promise<void>;
  onSubmitAttempt?: (
    attempt: Omit<TestAttempt, 'createdAt' | 'updatedAt'>,
    isExisting: boolean
  ) => Promise<void>;
  onCreateTest?: (test: Omit<ExamTest, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onEvaluateAttempt?: (
    attempt: TestAttempt,
    score: number,
    maxScore: number,
    feedback: string
  ) => Promise<void>;
  onSaveExamResult?: (result: Omit<ExamResult, 'createdAt' | 'updatedAt'>) => Promise<void>;
}

function computeAutoGrade(score: number, maxScore: number): string {
  if (maxScore <= 0) return 'B';
  const pct = (score / maxScore) * 100;
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 45) return 'C';
  return 'D';
}

export function TestsExamPanel({
  role,
  institute,
  currentUser,
  batches,
  enrollments,
  tests,
  publishedReviews,
  attempts,
  examResults,
  users = [],
  onSaveAttemptDraft,
  onSubmitAttempt,
  onCreateTest,
  onEvaluateAttempt,
  onSaveExamResult,
}: TestsExamPanelProps) {
  const isStaff = role === 'owner' || role === 'teacher';

  const [activeTestId, setActiveTestId] = useState<string | null>(null);
  const [answersMap, setAnswersMap] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  const [newTitle, setNewTitle] = useState('');
  const [newBatchId, setNewBatchId] = useState(batches[0]?.id || '');
  const [newSubject, setNewSubject] = useState(batches[0]?.subject || 'Mathematics');
  const [newDate, setNewDate] = useState(new Date().toISOString().slice(0, 10));
  const [newDuration, setNewDuration] = useState(45);
  const [newTotalMarks, setNewTotalMarks] = useState(50);
  const [newPrompt, setNewPrompt] = useState('');

  const studentUsers = users.filter((u) => u.role === 'student' && u.status !== 'inactive');
  const [markBatchId, setMarkBatchId] = useState(batches[0]?.id || '');
  const [markStudentId, setMarkStudentId] = useState(studentUsers[0]?.uid || '');
  const [markExamTitle, setMarkExamTitle] = useState('');
  const [markSubject, setMarkSubject] = useState(batches[0]?.subject || 'Physics');
  const [markDate, setMarkDate] = useState(new Date().toISOString().slice(0, 10));
  const [markScore, setMarkScore] = useState('84');
  const [markMaxScore, setMarkMaxScore] = useState('100');
  const [markRemarks, setMarkRemarks] = useState('');
  const [savingMarks, setSavingMarks] = useState(false);

  const [rankTestFilter, setRankTestFilter] = useState<string>('all');

  const effectiveNewBatchId = batches.some((b) => b.id === newBatchId)
    ? newBatchId
    : batches[0]?.id || '';
  const effectiveMarkBatchId = batches.some((b) => b.id === markBatchId)
    ? markBatchId
    : batches[0]?.id || '';

  const batchEnrolledStudents = (() => {
    if (!effectiveMarkBatchId) return studentUsers;
    const enrolledIds = new Set(
      enrollments
        .filter((e) => e.batchId === effectiveMarkBatchId && e.status !== 'inactive')
        .map((e) => e.studentId)
    );
    const filtered = studentUsers.filter((s) => enrolledIds.has(s.uid));
    return filtered.length > 0 ? filtered : studentUsers;
  })();

  const effectiveMarkStudentId = batchEnrolledStudents.some((s) => s.uid === markStudentId)
    ? markStudentId
    : batchEnrolledStudents[0]?.uid || '';

  const targetStudentIds = new Set(
    role === 'parent' && currentUser.linkedStudentIds?.length
      ? currentUser.linkedStudentIds
      : [currentUser.uid]
  );
  const enrolledBatchIds = new Set(
    enrollments
      .filter((e) => targetStudentIds.has(e.studentId) && e.status === 'active')
      .map((e) => e.batchId)
  );

  const visibleTests = isStaff
    ? tests
    : tests.filter(
        (t) =>
          t.status !== 'draft' &&
          (enrolledBatchIds.size === 0 ? role === 'parent' : enrolledBatchIds.has(t.batchId))
      );

  const visibleExamResults = isStaff
    ? examResults
    : examResults.filter((ex) => targetStudentIds.has(ex.studentId));

  const rankings = computeTestRankings(attempts, tests, users, rankTestFilter).filter((r) =>
    isStaff ? true : targetStudentIds.has(r.studentId)
  );
  const activeTest = visibleTests.find((t) => t.id === activeTestId) || null;

  async function handleSaveOrSubmit(submit: boolean) {
    if (!activeTest) return;
    const existing = attempts.find(
      (a) => a.testId === activeTest.id && a.studentId === currentUser.uid
    );
    const payload: Omit<TestAttempt, 'createdAt' | 'updatedAt'> = {
      id: existing?.id || `att_${activeTest.id}_${currentUser.uid}`,
      instituteId: institute.id,
      testId: activeTest.id,
      batchId: activeTest.batchId,
      studentId: currentUser.uid,
      studentName: currentUser.displayName,
      answers: answersMap,
      status: submit ? 'submitted' : 'in_progress',
      startedAt: existing?.startedAt || new Date().toISOString(),
      submittedAt: submit ? new Date().toISOString() : undefined,
    };

    setSubmitting(true);
    try {
      if (submit && onSubmitAttempt) {
        await onSubmitAttempt(payload, Boolean(existing));
        setActiveTestId(null);
        setFeedbackBanner('Your test has been submitted for evaluation.');
      } else if (!submit && onSaveAttemptDraft) {
        await onSaveAttemptDraft(payload, Boolean(existing));
        setFeedbackBanner('Draft answers saved.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateNewTest(e: FormEvent) {
    e.preventDefault();
    if (!onCreateTest || !newTitle.trim()) return;
    const batch = batches.find((b) => b.id === effectiveNewBatchId);
    if (!batch) return;

    const questions: TestQuestion[] = newPrompt.trim()
      ? [{ id: 'q1', prompt: newPrompt.trim(), type: 'short', marks: newTotalMarks }]
      : [
          {
            id: 'q1',
            prompt: `Write your detailed solutions for ${newTitle.trim()} (${newSubject}).`,
            type: 'short',
            marks: newTotalMarks,
          },
        ];

    await onCreateTest({
      id: `test_${Date.now()}`,
      instituteId: institute.id,
      batchId: batch.id,
      batchName: batch.name,
      title: newTitle.trim(),
      subject: newSubject.trim() || batch.subject,
      scheduledDate: newDate,
      durationMinutes: newDuration,
      totalMarks: newTotalMarks,
      status: 'published',
      questions,
      createdBy: currentUser.uid,
      createdByName: currentUser.displayName,
    });

    setNewTitle('');
    setNewPrompt('');
    setFeedbackBanner('Test published to batch.');
  }

  async function handleRecordMarks(e: FormEvent) {
    e.preventDefault();
    if (!onSaveExamResult || !effectiveMarkStudentId || !markExamTitle.trim()) return;
    const student = studentUsers.find((s) => s.uid === effectiveMarkStudentId);
    const batch = batches.find((b) => b.id === effectiveMarkBatchId);
    const maxScoreNum = Math.max(1, Math.round(Number(markMaxScore) || 100));
    const scoreNum = Math.max(0, Math.min(maxScoreNum, Math.round(Number(markScore) || 0)));
    const grade = computeAutoGrade(scoreNum, maxScoreNum);

    setSavingMarks(true);
    try {
      await onSaveExamResult({
        id: `exam_${Date.now()}`,
        instituteId: institute.id,
        batchId: batch?.id || 'general',
        studentId: effectiveMarkStudentId,
        studentName: student?.displayName || effectiveMarkStudentId,
        examTitle: markExamTitle.trim(),
        subject: markSubject.trim() || batch?.subject || 'General',
        examDate: markDate,
        score: scoreNum,
        maxScore: maxScoreNum,
        grade,
        remarks: markRemarks.trim() || 'Evaluated by faculty.',
      });
      setMarkExamTitle('');
      setMarkRemarks('');
      setFeedbackBanner(
        `Saved ${markSubject.trim()} marks (${scoreNum}/${maxScoreNum} · Grade ${grade}) for ${student?.displayName || effectiveMarkStudentId}.`
      );
    } finally {
      setSavingMarks(false);
    }
  }

  return (
    <div className="space-y-6">
      {feedbackBanner && (
        <ToastBanner
          variant="success"
          message={feedbackBanner}
          onDismiss={() => setFeedbackBanner(null)}
        />
      )}

      {isStaff && (onCreateTest || onSaveExamResult) && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
          {onCreateTest && (
            <section className="surface-card p-6 space-y-4">
              <div className="border-b border-[#E2E8F0] pb-3">
                <h2 className="font-display text-lg font-bold text-[#0F172A]">
                  Create a New Examination / Test
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Schedule an exam and share test instructions with a batch.
                </p>
              </div>
              <form
                onSubmit={(e) => void handleCreateNewTest(e)}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3.5"
              >
                <div className="space-y-1">
                  <label htmlFor="test-title" className="block text-xs font-semibold text-[#334155]">
                    Test Title
                  </label>
                  <input
                    id="test-title"
                    type="text"
                    required
                    placeholder="e.g., Unit Test 3 — Optics"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    className="w-full min-h-[40px] input-field px-3 py-1.5 text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="test-batch" className="block text-xs font-semibold text-[#334155]">
                    Batch
                  </label>
                  <select
                    id="test-batch"
                    value={effectiveNewBatchId}
                    onChange={(e) => {
                      setNewBatchId(e.target.value);
                      const found = batches.find((b) => b.id === e.target.value);
                      if (found) setNewSubject(found.subject);
                    }}
                    className="w-full min-h-[40px] input-field px-3 py-1.5 text-sm"
                  >
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="test-date" className="block text-xs font-semibold text-[#334155]">
                    Test Date
                  </label>
                  <input
                    id="test-date"
                    type="date"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full min-h-[40px] input-field px-3 py-1.5 text-sm font-mono-tabular"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label htmlFor="test-dur" className="block text-xs font-semibold text-[#334155]">
                      Mins
                    </label>
                    <input
                      id="test-dur"
                      type="number"
                      min={5}
                      value={newDuration}
                      onChange={(e) => setNewDuration(Number(e.target.value) || 45)}
                      className="w-full min-h-[40px] input-field px-3 py-1.5 text-sm font-mono-tabular"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="test-pts" className="block text-xs font-semibold text-[#334155]">
                      Max Marks
                    </label>
                    <input
                      id="test-pts"
                      type="number"
                      min={1}
                      value={newTotalMarks}
                      onChange={(e) => setNewTotalMarks(Number(e.target.value) || 50)}
                      className="w-full min-h-[40px] input-field px-3 py-1.5 text-sm font-mono-tabular"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label htmlFor="test-prompt" className="block text-xs font-semibold text-[#334155]">
                    Questions / Instructions
                  </label>
                  <textarea
                    id="test-prompt"
                    rows={2}
                    placeholder="Write test questions or instructions..."
                    value={newPrompt}
                    onChange={(e) => setNewPrompt(e.target.value)}
                    className="w-full input-field px-3 py-2 text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={batches.length === 0}
                    className="min-h-[40px] px-5 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-50 cursor-pointer"
                  >
                    Publish Test
                  </button>
                </div>
              </form>
            </section>
          )}

          {onSaveExamResult && (
            <section className="surface-card p-6 space-y-4">
              <div className="border-b border-[#E2E8F0] pb-3">
                <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-[#1D4ED8]" />
                  <span>Subject-Wise Marks Entry</span>
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Publish exam marks directly to Student and Parent portals.
                </p>
              </div>
              <form
                onSubmit={(e) => void handleRecordMarks(e)}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3.5"
              >
                <div className="space-y-1">
                  <label htmlFor="marks-batch" className="block text-xs font-semibold text-[#334155]">
                    Batch
                  </label>
                  <select
                    id="marks-batch"
                    value={effectiveMarkBatchId}
                    onChange={(e) => {
                      setMarkBatchId(e.target.value);
                      const found = batches.find((b) => b.id === e.target.value);
                      if (found) setMarkSubject(found.subject);
                    }}
                    className="w-full min-h-[40px] input-field px-3 text-xs"
                  >
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="marks-student" className="block text-xs font-semibold text-[#334155]">
                    Student
                  </label>
                  <select
                    id="marks-student"
                    value={effectiveMarkStudentId}
                    onChange={(e) => setMarkStudentId(e.target.value)}
                    className="w-full min-h-[40px] input-field px-3 text-xs"
                  >
                    {batchEnrolledStudents.map((stu) => (
                      <option key={stu.uid} value={stu.uid}>
                        {stu.displayName} {stu.rollNumber ? `(${stu.rollNumber})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="marks-title" className="block text-xs font-semibold text-[#334155]">
                    Examination Name
                  </label>
                  <input
                    id="marks-title"
                    type="text"
                    required
                    placeholder="e.g., Mid-Term Physics Paper"
                    value={markExamTitle}
                    onChange={(e) => setMarkExamTitle(e.target.value)}
                    className="w-full min-h-[40px] input-field px-3 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="marks-subject" className="block text-xs font-semibold text-[#334155]">
                    Subject
                  </label>
                  <input
                    id="marks-subject"
                    type="text"
                    required
                    value={markSubject}
                    onChange={(e) => setMarkSubject(e.target.value)}
                    className="w-full min-h-[40px] input-field px-3 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="marks-date" className="block text-xs font-semibold text-[#334155]">
                    Exam Date
                  </label>
                  <input
                    id="marks-date"
                    type="date"
                    required
                    value={markDate}
                    onChange={(e) => setMarkDate(e.target.value)}
                    className="w-full min-h-[40px] input-field px-3 text-xs font-mono-tabular"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label htmlFor="marks-score" className="block text-xs font-semibold text-[#334155]">
                      Score
                    </label>
                    <input
                      id="marks-score"
                      type="number"
                      min={0}
                      required
                      value={markScore}
                      onChange={(e) => setMarkScore(e.target.value)}
                      className="w-full min-h-[40px] input-field px-3 text-xs font-mono-tabular"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="marks-max" className="block text-xs font-semibold text-[#334155]">
                      Max Score
                    </label>
                    <input
                      id="marks-max"
                      type="number"
                      min={1}
                      required
                      value={markMaxScore}
                      onChange={(e) => setMarkMaxScore(e.target.value)}
                      className="w-full min-h-[40px] input-field px-3 text-xs font-mono-tabular"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label htmlFor="marks-remarks" className="block text-xs font-semibold text-[#334155]">
                    Teacher Remarks
                  </label>
                  <input
                    id="marks-remarks"
                    type="text"
                    placeholder="e.g., Strong derivation steps; revise numerical accuracy."
                    value={markRemarks}
                    onChange={(e) => setMarkRemarks(e.target.value)}
                    className="w-full min-h-[40px] input-field px-3 text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={savingMarks || !effectiveMarkStudentId}
                    className="min-h-[40px] px-5 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-50 cursor-pointer"
                  >
                    {savingMarks ? 'Publishing Marks...' : 'Publish Exam Result'}
                  </button>
                </div>
              </form>
            </section>
          )}
        </div>
      )}

      {activeTest && role === 'student' && (
        <section className="surface-card border-[#BFDBFE] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
            <div>
              <h3 className="font-display text-lg font-bold text-[#0F172A]">
                {activeTest.title}
              </h3>
              <p className="text-xs text-[#64748B]">
                {activeTest.subject} · {activeTest.durationMinutes} mins · {activeTest.totalMarks} Marks
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTestId(null)}
              className="text-xs font-semibold text-[#475569] hover:text-[#0F172A] cursor-pointer"
            >
              Close Test
            </button>
          </div>

          <div className="space-y-4">
            {(
              activeTest.questions || [
                {
                  id: 'q1',
                  prompt: activeTest.instructions || 'Enter your test answers below.',
                  type: 'short' as const,
                  marks: activeTest.totalMarks,
                },
              ]
            ).map((q, idx) => (
              <div key={q.id} className="surface-inset p-4 space-y-2">
                <p className="text-sm font-semibold text-[#0F172A]">
                  Q{idx + 1}. {q.prompt}{' '}
                  <span className="text-xs text-[#1D4ED8]">({q.marks} marks)</span>
                </p>
                {q.type === 'mcq' && q.options ? (
                  <div className="space-y-1.5">
                    {q.options.map((opt) => (
                      <label
                        key={opt}
                        className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer"
                      >
                        <input
                          type="radio"
                          name={q.id}
                          checked={answersMap[q.id] === opt}
                          onChange={() => setAnswersMap((prev) => ({ ...prev, [q.id]: opt }))}
                          className="accent-[#1D4ED8]"
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <textarea
                    rows={3}
                    value={answersMap[q.id] || ''}
                    onChange={(e) => setAnswersMap((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    placeholder="Write your answer..."
                    className="w-full input-field px-3 py-2 text-xs"
                  />
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-3">
            {onSaveAttemptDraft && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSaveOrSubmit(false)}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
              >
                Save Draft
              </button>
            )}
            {onSubmitAttempt && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSaveOrSubmit(true)}
                className="min-h-[40px] px-5 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] cursor-pointer"
              >
                {submitting ? 'Submitting...' : 'Submit Final Answers'}
              </button>
            )}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-5 surface-card p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
            <ClipboardCheck className="w-5 h-5 text-[#1D4ED8]" />
            <span>Scheduled &amp; Published Tests</span>
          </h2>
          {visibleTests.length === 0 ? (
            <EmptyState
              icon={ClipboardCheck}
              title="No tests scheduled yet"
              description="Upcoming batch exams and practice tests appear here."
            />
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {visibleTests.map((tst) => {
                const attempt = attempts.find(
                  (a) => a.testId === tst.id && a.studentId === currentUser.uid
                );
                const review = publishedReviews.find((r) => r.testId === tst.id && r.published);

                return (
                  <div key={tst.id} className="py-3.5 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-[#0F172A]">{tst.title}</p>
                        <p className="text-xs text-[#64748B]">
                          {tst.subject} · {tst.scheduledDate} · {tst.durationMinutes}m · {tst.totalMarks} marks
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-[#1D4ED8] capitalize">
                        {attempt ? attempt.status.replace('_', ' ') : tst.status}
                      </span>
                    </div>

                    {attempt?.score !== undefined && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-[#15803D] font-mono-tabular font-semibold">
                          Score: {attempt.score}/{attempt.maxScore || tst.totalMarks} ({attempt.percentage}%)
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            downloadExamResultPdf({
                              instituteName: institute.name,
                              studentName: currentUser.displayName,
                              testTitle: tst.title,
                              subject: tst.subject,
                              score: attempt.score || 0,
                              maxScore: attempt.maxScore || tst.totalMarks,
                              percentage: attempt.percentage || 0,
                              rank: attempt.rank,
                              feedback: attempt.feedback,
                            })
                          }
                          className="text-xs font-semibold text-[#1D4ED8] hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Export Result PDF</span>
                        </button>
                      </div>
                    )}

                    {role === 'student' && (!attempt || attempt.status === 'in_progress') && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTestId(tst.id);
                          setAnswersMap(attempt?.answers || {});
                        }}
                        className="min-h-[36px] px-4 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] cursor-pointer"
                      >
                        {attempt ? 'Continue Test' : 'Start Test'}
                      </button>
                    )}

                    {review && (
                      <p className="text-xs text-[#0F766E] font-medium">
                        Answer key published ({Object.keys(review.answers || {}).length} solutions)
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-7 surface-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
            <h2 className="font-display text-lg font-bold text-[#0F172A] flex items-center gap-2">
              <Trophy className="w-5 h-5 text-[#1D4ED8]" />
              <span>Exam Results &amp; Rankings</span>
            </h2>
            <select
              aria-label="Filter rankings by test"
              value={rankTestFilter}
              onChange={(e) => setRankTestFilter(e.target.value)}
              className="min-h-[36px] input-field px-2.5 py-1 text-xs"
            >
              <option value="all">All Tests</option>
              {tests.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>

          {rankings.length === 0 && visibleExamResults.length === 0 ? (
            <EmptyState
              icon={Trophy}
              title="No evaluated results yet"
              description="Student marks, grades, remarks, and class rankings appear here after evaluation."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                    <th className="py-2 pr-3 font-semibold">Student</th>
                    <th className="py-2 pr-3 font-semibold">Exam &amp; Subject</th>
                    <th className="py-2 pr-3 text-right font-semibold">Marks</th>
                    <th className="py-2 pr-3 font-semibold">Remarks</th>
                    <th className="py-2 text-right font-semibold">PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {visibleExamResults.map((ex, idx) => {
                    const pct =
                      ex.maxScore > 0 ? Math.round((ex.score / ex.maxScore) * 100) : 0;
                    return (
                      <tr key={ex.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-2.5 pr-3 text-[#0F172A] font-semibold">
                          {ex.studentName || ex.studentId}
                        </td>
                        <td className="py-2.5 pr-3">
                          <p className="text-[#0F172A] font-medium">{ex.examTitle}</p>
                          <p className="text-[11px] text-[#64748B]">
                            {ex.subject} · {ex.examDate}
                          </p>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono-tabular font-semibold text-[#15803D] whitespace-nowrap">
                          {ex.score}/{ex.maxScore} ({pct}% · {ex.grade})
                        </td>
                        <td className="py-2.5 pr-3 text-[#64748B] max-w-[200px] truncate">
                          {ex.remarks || '—'}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              downloadExamResultPdf({
                                instituteName: institute.name,
                                studentName: ex.studentName || ex.studentId,
                                testTitle: ex.examTitle,
                                subject: ex.subject,
                                score: ex.score,
                                maxScore: ex.maxScore,
                                percentage: pct,
                                rank: ex.rank || idx + 1,
                                feedback: ex.remarks,
                              })
                            }
                            aria-label={`Download PDF result for ${ex.studentName || ex.studentId}`}
                            className="text-[#1D4ED8] font-semibold hover:underline cursor-pointer"
                          >
                            PDF
                          </button>
                        </td>
                      </tr>
                    );
                  })}

                  {rankings.map((entry) => (
                    <tr key={`${entry.testId}_${entry.studentId}`} className="hover:bg-[#F8FAFC]">
                      <td className="py-2.5 pr-3 text-[#0F172A] font-semibold">
                        <span className="text-[#1D4ED8] font-mono-tabular mr-1.5">#{entry.rank}</span>
                        {entry.studentName}
                      </td>
                      <td className="py-2.5 pr-3 text-[#334155]">{entry.testTitle}</td>
                      <td className="py-2.5 pr-3 text-right font-mono-tabular font-semibold text-[#15803D] whitespace-nowrap">
                        {entry.score}/{entry.maxScore} ({entry.percentage}%)
                      </td>
                      <td className="py-2.5 pr-3 text-[#64748B]">Evaluated</td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            downloadExamResultPdf({
                              instituteName: institute.name,
                              studentName: entry.studentName,
                              testTitle: entry.testTitle,
                              subject: 'Online Test',
                              score: entry.score,
                              maxScore: entry.maxScore,
                              percentage: entry.percentage,
                              rank: entry.rank,
                            })
                          }
                          aria-label={`Download PDF result for ${entry.studentName}`}
                          className="text-[#1D4ED8] font-semibold hover:underline cursor-pointer"
                        >
                          PDF
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {isStaff && onEvaluateAttempt && attempts.some((a) => a.status === 'submitted') && (
            <div className="pt-3 border-t border-[#E2E8F0] space-y-2">
              <p className="text-xs font-bold text-[#0F172A] flex items-center gap-1.5">
                <Award className="w-4 h-4 text-[#1D4ED8]" />
                <span>
                  Waiting to Be Checked ({attempts.filter((a) => a.status === 'submitted').length})
                </span>
              </p>
              {attempts
                .filter((a) => a.status === 'submitted')
                .map((att) => {
                  const test = tests.find((t) => t.id === att.testId);
                  return (
                    <div
                      key={att.id}
                      className="surface-inset p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[#0F172A]">
                          {att.studentName || att.studentId}
                        </p>
                        <p className="text-[#64748B]">{test?.title || att.testId}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void onEvaluateAttempt(
                            att,
                            test?.totalMarks ?? 50,
                            test?.totalMarks ?? 50,
                            'Evaluated by faculty.'
                          )
                        }
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-[#1D4ED8] text-white font-semibold hover:bg-[#1E40AF] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Checked</span>
                      </button>
                    </div>
                  );
                })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
