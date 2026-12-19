import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type {
  AttendanceRecord,
  Batch,
  CommunicationMessage,
  Enrollment,
  ExamResult,
  FeeRecord,
  Institute,
  OnlineClass,
  ProgressReminder,
  TeacherAttendanceRecord,
  UserProfile,
} from '../types/meridian';
import { PORTAL_DEFINITIONS, resolveValidPortalAndTab } from '../utils/navigation';
import { buildTestAccountsDataset, TEST_IDS } from '../utils/testAccounts';
import { buildDummyTestStudentsDataset } from '../utils/testStudentDatabase';
import { AccountSettingsPanel } from './AccountSettingsPanel';
import { AuthGateScreen } from './AuthGateScreen';
import { GlobalShell } from './GlobalShell';
import { LiveClassesPanel } from './LiveClassesPanel';
import { OwnerFeeManagement } from './OwnerFeeManagement';
import { OwnerPortal } from './OwnerPortal';
import { ParentPortal } from './ParentPortal';
import { PerformanceAnalyticsPanel } from './PerformanceAnalyticsPanel';
import { StudentPortal } from './StudentPortal';
import { StudentProfileModal } from './StudentProfileModal';
import { TeacherPortal } from './TeacherPortal';

const INSTITUTE: Institute = {
  id: 'aditya_coaching',
  name: 'Aditya Coaching Classes',
  currencyCode: 'INR',
  phone: '9876543210',
  overdueDailyLateFee: 25,
  instituteCode: 'ACC-PUNE-01',
  saasPlan: 'enterprise',
  maxStudents: 1000,
};

const OWNER: UserProfile = {
  uid: 'owner_1',
  email: '2018adityakamble@gmail.com',
  displayName: 'Aditya Kamble',
  phone: '9876543210',
  role: 'owner',
  notifyOnAbsence: true,
  notifyOnNotices: true,
};

const TEACHER: UserProfile = {
  uid: 'teacher_1',
  email: 'faculty@adityacoaching.in',
  displayName: 'Prof. Deshmukh',
  phone: '9876500001',
  role: 'teacher',
  notifyOnAbsence: true,
  notifyOnNotices: true,
};

const STUDENT: UserProfile = {
  uid: 'student_1',
  email: 'aarav@adityacoaching.in',
  displayName: 'Aarav Patil',
  phone: '9876500002',
  parentPhone: '9876500003',
  role: 'student',
  admissionId: 'ACC2026011',
  admissionSeq: 11,
  rollNumber: 'ACC2026011',
  notifyOnAbsence: true,
  notifyOnNotices: true,
};

const PARENT: UserProfile = {
  uid: 'parent_1',
  email: 'parent@adityacoaching.in',
  displayName: 'Meera Patil',
  phone: '9876500003',
  role: 'parent',
  linkedStudentIds: ['student_1'],
  notifyOnAbsence: true,
  notifyOnNotices: true,
};

const BATCHES: Batch[] = [
  {
    id: 'b1',
    name: 'Class 12 Physics',
    subject: 'Physics',
    schedule: 'Mon / Wed · 5:00 PM',
    room: 'Hall A',
    teacherId: 'teacher_1',
    teacherName: 'Prof. Deshmukh',
  },
];

const ENROLLMENTS: Enrollment[] = [
  { id: 'e1', batchId: 'b1', studentId: 'student_1', studentName: 'Aarav Patil', status: 'active' },
];

const ATTENDANCE: AttendanceRecord[] = [
  {
    id: 'att1',
    batchId: 'b1',
    studentId: 'student_1',
    studentName: 'Aarav Patil',
    sessionDate: '2026-12-15',
    status: 'present',
    method: 'manual',
  },
  {
    id: 'att2',
    batchId: 'b1',
    studentId: 'student_1',
    studentName: 'Aarav Patil',
    sessionDate: '2026-12-14',
    status: 'absent',
    method: 'manual',
  },
];

const TEACHER_ATTENDANCE: TeacherAttendanceRecord[] = [
  {
    id: 'tatt1',
    teacherId: 'teacher_1',
    teacherName: 'Prof. Deshmukh',
    date: '2026-12-15',
    status: 'present',
    checkInTime: '08:55 AM',
    notes: 'Class 12 Physics',
  },
];

const FEES: FeeRecord[] = [
  {
    id: 'fee1',
    studentId: 'student_1',
    studentName: 'Aarav Patil',
    batchId: 'b1',
    batchName: 'Class 12 Physics',
    title: 'December Tuition',
    amount: 4500,
    paidAmount: 4500,
    currencyCode: 'INR',
    dueDate: '2026-12-10',
    status: 'paid',
    receiptNo: 'ACC-101',
    paymentHistory: [
      { id: 'pay1', amount: 4500, paymentMethod: 'upi', receiptNo: 'ACC-101', paidDate: '2026-12-08' },
    ],
  },
  {
    id: 'fee2',
    studentId: 'student_1',
    studentName: 'Aarav Patil',
    batchId: 'b1',
    batchName: 'Class 12 Physics',
    title: 'November Lab Fee',
    amount: 3000,
    paidAmount: 1000,
    currencyCode: 'INR',
    dueDate: '2026-12-05',
    status: 'overdue',
    paymentHistory: [
      { id: 'pay2', amount: 1000, paymentMethod: 'cash', receiptNo: 'ACC-099', paidDate: '2026-12-02' },
    ],
  },
];

const EXAMS: ExamResult[] = [
  {
    id: 'ex1',
    studentId: 'student_1',
    studentName: 'Aarav Patil',
    batchId: 'b1',
    subject: 'Physics',
    examTitle: 'Unit Test 1',
    score: 76,
    maxScore: 100,
    grade: 'B+',
    examDate: '2026-11-20',
    remarks: 'Steady progress',
  },
  {
    id: 'ex2',
    studentId: 'student_1',
    studentName: 'Aarav Patil',
    batchId: 'b1',
    subject: 'Physics',
    examTitle: 'Midterm Exam',
    score: 91,
    maxScore: 100,
    grade: 'A+',
    examDate: '2026-12-14',
    remarks: 'Excellent analytical speed',
  },
];

const ONLINE_CLASSES: OnlineClass[] = [
  {
    id: 'oc1',
    batchId: 'b1',
    batchName: 'Class 12 Physics',
    subject: 'Physics',
    title: 'Electrostatics Revision',
    meetingUrl: 'https://meet.google.com/acc-physics',
    scheduledDate: '2026-12-16',
    startTime: '06:00 PM',
    durationMinutes: 60,
    status: 'live',
    teacherId: 'teacher_1',
    teacherName: 'Prof. Deshmukh',
  },
];

const noopAsync = async () => {};

test('OwnerPortal renders all tabs cleanly without Homework, supports Add Teacher, Dynamic QR free, zero Send 1 Message, and zero demo wording', () => {
  for (const tab of PORTAL_DEFINITIONS.owner.tabs) {
    const html = renderToStaticMarkup(
      <GlobalShell
        institute={INSTITUTE}
        currentUser={OWNER}
        activePortal="owner"
        activeTab={tab.id}
        unreadNotificationsCount={0}
        onSelectPortal={() => {}}
        onSelectTab={() => {}}
        onOpenSettingsSection={() => {}}
        onLogout={noopAsync}
      >
        <OwnerPortal
          activeTab={tab.id}
          institute={INSTITUTE}
          currentUser={OWNER}
          users={[OWNER, TEACHER, STUDENT, PARENT]}
          invites={[]}
          batches={BATCHES}
          enrollments={ENROLLMENTS}
          attendance={ATTENDANCE}
          teacherAttendance={TEACHER_ATTENDANCE}
          notices={[]}
          fees={FEES}
          materials={[]}
          examResults={EXAMS}
          onlineClasses={ONLINE_CLASSES}
          tests={[]}
          testAnswerKeys={[]}
          testAttempts={[]}
          performanceAssessments={[]}
          notifications={[]}
          onNavigateTab={() => {}}
          onSaveInvite={noopAsync}
          onUpdateUser={noopAsync}
          onCreateBatch={noopAsync}
          onEnrollStudent={noopAsync}
          onCreateFee={noopAsync}
          onUpdateFee={noopAsync}
          onMarkAttendanceBulk={noopAsync}
          onMarkTeacherAttendance={noopAsync}
          onCreateOnlineClass={noopAsync}
          onUpdateClassStatus={noopAsync}
          onCreateTest={noopAsync}
          onEvaluateAttempt={noopAsync}
          onSaveExamResult={noopAsync}
          onSaveAssessment={noopAsync}
          onBroadcastNotice={noopAsync}
          onUpdateProfile={noopAsync}
          onUpdateInstitute={noopAsync}
          onCreateTeacherAccount={async () => ({
            teacherId: 'TCH2026002',
            teacherProfile: TEACHER,
          })}
          onExportBackup={() => '{}'}
          onRestoreBackup={async () => ({ restoredCount: 0, summary: 'ok' })}
          onLogout={noopAsync}
        />
      </GlobalShell>
    );
    assert.ok(html.includes('Aditya Coaching Classes'));
    assert.ok(!html.includes('$4,500'));
    assert.ok(!/send 1 message/i.test(html), `Unexpected Send 1 Message in Owner ${tab.id}`);
    assert.ok(!/dynamic qr/i.test(html), `Unexpected Dynamic QR in Owner ${tab.id}`);
    assert.ok(!/send all /i.test(html), `Unexpected bulk send in Owner ${tab.id}`);
    assert.ok(!/demo/i.test(html), `Unexpected demo wording in Owner ${tab.id}`);
    if (tab.id === 'homework') {
      assert.ok(html.includes('Homework'));
    }
    if (tab.id === 'students') {
      assert.ok(html.includes('+ Add Teacher'));
    }
  }
});

test('OwnerPortal attendance tab renders batch/subject/student filters, daily/weekly/monthly reports, and teacher attendance', () => {
  const html = renderToStaticMarkup(
    <OwnerPortal
      activeTab="attendance"
      institute={INSTITUTE}
      currentUser={OWNER}
      users={[OWNER, TEACHER, STUDENT, PARENT]}
      invites={[]}
      batches={BATCHES}
      enrollments={ENROLLMENTS}
      attendance={ATTENDANCE}
      teacherAttendance={TEACHER_ATTENDANCE}
      notices={[]}
      fees={FEES}
      materials={[]}
      examResults={EXAMS}
      onlineClasses={ONLINE_CLASSES}
      tests={[]}
      testAnswerKeys={[]}
      testAttempts={[]}
      performanceAssessments={[]}
      notifications={[]}
      onNavigateTab={() => {}}
      onSaveInvite={noopAsync}
      onUpdateUser={noopAsync}
      onCreateBatch={noopAsync}
      onEnrollStudent={noopAsync}
      onCreateFee={noopAsync}
      onUpdateFee={noopAsync}
      onMarkAttendanceBulk={noopAsync}
      onMarkTeacherAttendance={noopAsync}
      onCreateTest={noopAsync}
      onEvaluateAttempt={noopAsync}
      onSaveAssessment={noopAsync}
      onBroadcastNotice={noopAsync}
      onUpdateProfile={noopAsync}
      onUpdateInstitute={noopAsync}
      onLogout={noopAsync}
    />
  );
  assert.ok(html.includes('Filter report by batch'));
  assert.ok(html.includes('Filter report by subject'));
  assert.ok(html.includes('Filter report by student'));
  assert.ok(html.includes('>daily<'));
  assert.ok(html.includes('>weekly<'));
  assert.ok(html.includes('>monthly<'));
  assert.ok(html.includes('Faculty / Teacher Attendance'));
});

test('TeacherPortal renders all tabs without Homework, supports Student & Parent linking, and honors batch RBAC', () => {
  for (const tab of PORTAL_DEFINITIONS.teacher.tabs) {
    const html = renderToStaticMarkup(
      <TeacherPortal
        activeTab={tab.id}
        institute={INSTITUTE}
        currentUser={TEACHER}
        users={[TEACHER, STUDENT, PARENT]}
        batches={BATCHES}
        enrollments={ENROLLMENTS}
        attendance={ATTENDANCE}
        teacherAttendance={TEACHER_ATTENDANCE}
        materials={[]}
        timetable={[]}
        onlineClasses={ONLINE_CLASSES}
        tests={[]}
        testAnswerKeys={[]}
        testAttempts={[]}
        examResults={EXAMS}
        performanceAssessments={[]}
        notices={[]}
        communications={[]}
        onNavigateTab={() => {}}
        onCreateStudentAdmission={async () => ({
          admissionId: 'ACC2026012',
          studentProfile: STUDENT,
        })}
        onCreateParentAccount={async () => ({
          parentId: 'PAR2026002',
          parentProfile: PARENT,
        })}
        onUpdateParentChildren={noopAsync}
        onMarkAttendanceBulk={noopAsync}
        onMarkTeacherAttendance={noopAsync}
        onSaveAssessment={noopAsync}
        onCreateOnlineClass={noopAsync}
        onUpdateClassStatus={noopAsync}
        onCreateBatch={noopAsync}
        onCreateMaterial={noopAsync}
        onCreateTimetableSlot={noopAsync}
        onCreateTest={noopAsync}
        onEvaluateAttempt={noopAsync}
        onSaveExamResult={noopAsync}
        onUpdateProfile={noopAsync}
        onLogout={noopAsync}
      />
    );
    assert.ok(html.includes('Aditya Coaching Classes'));
    assert.ok(!/send 1 message/i.test(html), `Unexpected Send 1 Message in Teacher ${tab.id}`);
    assert.ok(!/send to all/i.test(html), `Unexpected Send to All in Teacher ${tab.id}`);
    assert.ok(!/bulk sms/i.test(html), `Unexpected Bulk SMS in Teacher ${tab.id}`);
    assert.ok(!/send direct message/i.test(html), `Unexpected direct in-app form in Teacher ${tab.id}`);
    if (tab.id === 'homework') {
      assert.ok(html.includes('Homework'));
    }
    if (tab.id === 'directory') {
      assert.ok(html.includes('+ Add Student'));
      assert.ok(html.includes('+ Add Parent'));
    }
  }

  const otherBatch: Batch = {
    id: 'b_other',
    name: 'Class 11 Biology Secret Batch',
    subject: 'Biology',
    schedule: 'Tue / Thu · 6:00 PM',
    room: 'Lab 2',
    teacherId: 'teacher_other',
    teacherName: 'Prof. Kulkarni',
  };

  const teacherHtml = renderToStaticMarkup(
    <TeacherPortal
      activeTab="dashboard"
      institute={INSTITUTE}
      currentUser={TEACHER}
      users={[TEACHER, STUDENT]}
      batches={[BATCHES[0], otherBatch]}
      enrollments={ENROLLMENTS}
      attendance={ATTENDANCE}
      materials={[]}
      timetable={[]}
      onlineClasses={[]}
      tests={[]}
      testAnswerKeys={[]}
      testAttempts={[]}
      examResults={[]}
      performanceAssessments={[]}
      communications={[]}
      onNavigateTab={() => {}}
      onMarkAttendanceBulk={noopAsync}
      onSaveAssessment={noopAsync}
      onCreateOnlineClass={noopAsync}
      onUpdateClassStatus={noopAsync}
      onCreateBatch={noopAsync}
      onCreateMaterial={noopAsync}
      onCreateTimetableSlot={noopAsync}
      onCreateTest={noopAsync}
      onEvaluateAttempt={noopAsync}
      onUpdateProfile={noopAsync}
      onLogout={noopAsync}
    />
  );
  assert.ok(teacherHtml.includes('Class 12 Physics'));
  assert.ok(!teacherHtml.includes('Class 11 Biology Secret Batch'));
});

test('StudentPortal and ParentPortal render all tabs without Homework, with INR, Late Fees, and separate WhatsApp & Normal SMS options', () => {
  for (const tab of PORTAL_DEFINITIONS.student.tabs) {
    const html = renderToStaticMarkup(
      <StudentPortal
        activeTab={tab.id}
        institute={INSTITUTE}
        currentUser={STUDENT}
        batches={BATCHES}
        enrollments={ENROLLMENTS}
        records={ATTENDANCE}
        notices={[]}
        fees={FEES}
        materials={[]}
        exams={EXAMS}
        timetable={[]}
        onlineClasses={ONLINE_CLASSES}
        tests={[]}
        publishedReviews={[]}
        testAttempts={[]}
        performanceAssessments={[]}
      />
    );
    assert.ok(html.includes('Aarav Patil'));
    assert.ok(html.includes('ACC2026011'));
    assert.ok(!/send 1 message/i.test(html), `Unexpected Send 1 Message in Student ${tab.id}`);
    assert.ok(!/bulk sms/i.test(html), `Unexpected bulk SMS in Student ${tab.id}`);
    if (tab.id === 'homework') {
      assert.ok(html.includes('Homework'));
    }
    if (tab.id === 'fees') {
      assert.ok(html.includes('₹'));
      assert.ok(html.includes('Late Fee'));
    }
  }

  for (const tab of PORTAL_DEFINITIONS.parent.tabs) {
    const html = renderToStaticMarkup(
      <ParentPortal
        activeTab={tab.id}
        institute={INSTITUTE}
        currentUser={PARENT}
        users={[STUDENT, PARENT]}
        batches={BATCHES}
        enrollments={ENROLLMENTS}
        attendance={ATTENDANCE}
        notices={[]}
        fees={FEES}
        examResults={EXAMS}
        onlineClasses={ONLINE_CLASSES}
        testAttempts={[]}
        performanceAssessments={[]}
        notifications={[]}
        communications={[]}
        onNavigateTab={() => {}}
        onLogIndividualWhatsApp={noopAsync}
        onUpdateProfile={noopAsync}
        onLogout={noopAsync}
      />
    );
    assert.ok(html.includes('Meera Patil'));
    assert.ok(html.includes('ACC2026011'));
    assert.ok(!/send 1 message/i.test(html), `Unexpected Send 1 Message in Parent ${tab.id}`);
    assert.ok(!/send direct message/i.test(html), `Unexpected direct in-app message in Parent ${tab.id}`);
    if (tab.id === 'homework') {
      assert.ok(html.includes('Homework'));
    }
    if (tab.id === 'dashboard') {
      assert.ok(html.includes('View Student Profile'));
    }
    if (tab.id === 'communication') {
      assert.ok(html.includes('WhatsApp'));
      assert.ok(html.includes('Normal SMS'));
    }
  }
});

test('StudentProfileModal removes duplicate Student Performance section and retains 9 compact profile sections', () => {
  const html = renderToStaticMarkup(
    <StudentProfileModal
      open
      student={STUDENT}
      institute={INSTITUTE}
      users={[OWNER, TEACHER, STUDENT, PARENT]}
      batches={BATCHES}
      enrollments={ENROLLMENTS}
      attendance={ATTENDANCE}
      fees={FEES}
      exams={EXAMS}
      testAttempts={[]}
      assessments={[]}
      onClose={() => {}}
    />
  );

  assert.ok(html.includes('Admission ID: ACC2026011'));
  assert.ok(html.includes('1. Overdue Fee'));
  assert.ok(html.includes('2. Attendance Percentage'));
  assert.ok(html.includes('3. Pending Fees'));
  assert.ok(!html.includes('Student Performance'));
  assert.ok(html.includes('4. Batch and Subjects'));
  assert.ok(html.includes('5. Examination Results'));
  assert.ok(html.includes('6. Late Fee'));
  assert.ok(html.includes('7. Parent Contact'));
  assert.ok(html.includes('8. Recent Attendance'));
  assert.ok(html.includes('9. Payment History'));
  assert.ok(html.includes('WhatsApp Parent'));
  assert.ok(!html.includes('1-on-1'));
  assert.ok(html.includes('Meera Patil'));
});

test('PerformanceAnalyticsPanel serves as the single Student Progress section with exam comparison, review history, and teacher update form', () => {
  const savedAssessments = [
    {
      id: 'pa_1',
      instituteId: INSTITUTE.id,
      studentId: STUDENT.uid,
      studentName: STUDENT.displayName,
      batchId: 'b1',
      subject: 'Physics',
      term: 'Midterm Review',
      conceptMastery: 88,
      studyRegularity: 84,
      testAccuracy: 90,
      classParticipation: 92,
      overallGrade: 'A',
      remarks: 'Consistent numerical problem solving.',
      assessedBy: TEACHER.uid,
      assessedByName: TEACHER.displayName,
    },
  ];
  const studentHtml = renderToStaticMarkup(
    <PerformanceAnalyticsPanel
      role="student"
      institute={INSTITUTE}
      currentUser={STUDENT}
      users={[STUDENT]}
      batches={BATCHES}
      enrollments={ENROLLMENTS}
      records={ATTENDANCE}
      exams={EXAMS}
      testAttempts={[]}
      assessments={savedAssessments}
    />
  );
  assert.ok(studentHtml.includes('Previous Examination Comparison'));
  assert.ok(studentHtml.includes('Unit Test 1'));
  assert.ok(studentHtml.includes('Midterm Exam'));
  assert.ok(studentHtml.includes('Midterm Review'));
  assert.ok(studentHtml.includes('88%'));
  assert.ok(studentHtml.includes('Consistent numerical problem solving.'));
  assert.ok(studentHtml.includes('Physics'));

  const teacherHtml = renderToStaticMarkup(
    <PerformanceAnalyticsPanel
      role="teacher"
      institute={INSTITUTE}
      currentUser={TEACHER}
      users={[TEACHER, STUDENT]}
      batches={BATCHES}
      enrollments={ENROLLMENTS}
      records={ATTENDANCE}
      exams={EXAMS}
      testAttempts={[]}
      assessments={savedAssessments}
      onSaveAssessment={noopAsync}
    />
  );
  assert.ok(teacherHtml.includes('Add Progress Review'));
  assert.ok(teacherHtml.includes('Save Progress Review'));
});

test('LiveClassesPanel supports Subject scheduling, exact Join Class link, History separation, and strict student batch isolation', () => {
  const teacherHtml = renderToStaticMarkup(
    <LiveClassesPanel
      role="teacher"
      institute={INSTITUTE}
      currentUser={TEACHER}
      batches={BATCHES}
      enrollments={ENROLLMENTS}
      onlineClasses={ONLINE_CLASSES}
      onCreateOnlineClass={noopAsync}
      onUpdateClassStatus={noopAsync}
    />
  );
  assert.ok(teacherHtml.includes('Schedule Online Class'));
  assert.ok(teacherHtml.includes('Subject'));
  assert.ok(teacherHtml.includes('Meeting Link (Google Meet / Zoom)'));
  assert.ok(teacherHtml.includes('Duration (minutes)'));

  const classesWithOtherBatchAndHistory: OnlineClass[] = [
    ...ONLINE_CLASSES,
    {
      id: 'oc_completed',
      batchId: 'b1',
      batchName: 'Class 12 Physics',
      subject: 'Physics',
      title: 'Gauss Law Completed Session',
      meetingUrl: 'https://zoom.us/j/987654321',
      scheduledDate: '2026-12-10',
      startTime: '05:00 PM',
      durationMinutes: 60,
      status: 'completed',
      teacherId: 'teacher_1',
      teacherName: 'Prof. Deshmukh',
    },
    {
      id: 'oc_unassigned',
      batchId: 'b_other',
      batchName: 'Class 12 Physics Batch B',
      subject: 'Physics',
      title: 'Secret Unassigned Batch Class',
      meetingUrl: 'https://meet.google.com/secret-other-batch',
      scheduledDate: '2026-12-16',
      startTime: '07:30 PM',
      durationMinutes: 60,
      status: 'live',
      teacherId: 'teacher_1',
      teacherName: 'Prof. Deshmukh',
    },
  ];

  const studentLiveHtml = renderToStaticMarkup(
    <LiveClassesPanel
      role="student"
      institute={INSTITUTE}
      currentUser={STUDENT}
      batches={BATCHES}
      enrollments={ENROLLMENTS}
      onlineClasses={classesWithOtherBatchAndHistory}
    />
  );
  assert.ok(studentLiveHtml.includes('Electrostatics Revision'));
  assert.ok(studentLiveHtml.includes('href="https://meet.google.com/acc-physics"'));
  assert.ok(studentLiveHtml.includes('Join Class'));
  assert.ok(studentLiveHtml.includes('Prof. Deshmukh'));
  assert.ok(studentLiveHtml.includes('Upcoming &amp; Live Classes'));
  assert.ok(studentLiveHtml.includes('History'));
  assert.ok(studentLiveHtml.includes('Gauss Law Completed Session'));
  assert.ok(!studentLiveHtml.includes('Secret Unassigned Batch Class'));
  assert.ok(!studentLiveHtml.includes('secret-other-batch'));

  const studentSubjectsHtml = renderToStaticMarkup(
    <StudentPortal
      activeTab="subjects"
      institute={INSTITUTE}
      currentUser={STUDENT}
      batches={BATCHES}
      enrollments={ENROLLMENTS}
      records={ATTENDANCE}
      notices={[]}
      fees={FEES}
      materials={[]}
      exams={EXAMS}
      timetable={[]}
      onlineClasses={classesWithOtherBatchAndHistory}
      tests={[]}
      publishedReviews={[]}
      testAttempts={[]}
      performanceAssessments={[]}
    />
  );
  // Only the 2 classes from b1 should be counted for Aarav, NOT the unassigned Physics batch class
  assert.ok(studentSubjectsHtml.includes('>2</p><p class="text-[11px] text-[#64748B]">Online Classes</p>'));
});

test('AuthGateScreen renders four separate portal login tabs while preserving RBAC portal locks', () => {
  const html = renderToStaticMarkup(
    <AuthGateScreen
      onPasswordSignIn={noopAsync}
      onCompleteStudentOtpSetup={noopAsync}
      onForgotPassword={noopAsync}
      onGoogleSignIn={noopAsync}
      signingIn={false}
      errorMessage={null}
    />
  );
  assert.ok(html.includes('Aditya Coaching Classes'));
  assert.ok(html.includes('ACC'));
  assert.ok(html.includes('Owner'));
  assert.ok(html.includes('Teacher'));
  assert.ok(html.includes('Student'));
  assert.ok(html.includes('Parent'));
  assert.ok(html.includes('Password'));
  assert.ok(html.includes('Show password'));
  assert.ok(html.includes('Remember Me'));
  assert.ok(html.includes('Forgot Password?'));
  assert.ok(html.includes('Sign In'));
  assert.ok(!html.includes('Test Sandbox'));

  assert.deepEqual(resolveValidPortalAndTab('student', 'owner', 'fees'), {
    portal: 'student',
    tab: 'fees',
  });
  assert.deepEqual(resolveValidPortalAndTab('teacher', 'parent', 'attendance'), {
    portal: 'teacher',
    tab: 'attendance',
  });
  assert.deepEqual(resolveValidPortalAndTab('parent', 'teacher', 'exams'), {
    portal: 'parent',
    tab: 'exams',
  });
  assert.deepEqual(resolveValidPortalAndTab('owner', 'teacher', 'live_classes'), {
    portal: 'teacher',
    tab: 'live_classes',
  });
});

test('AccountSettingsPanel renders Profile, Institute, Notification, Security, Backup & Restore, and Multi-Institute SaaS settings', () => {
  for (const sec of ['profile', 'institute', 'notifications', 'security'] as const) {
    const html = renderToStaticMarkup(
      <AccountSettingsPanel
        currentUser={OWNER}
        institute={INSTITUTE}
        initialSection={sec}
        onUpdateProfile={noopAsync}
        onUpdateInstitute={noopAsync}
        onExportBackup={() => '{}'}
        onRestoreBackup={async () => ({ restoredCount: 0, summary: 'ok' })}
        onLogout={noopAsync}
      />
    );
    assert.ok(html.includes('Profile &amp; Account'));
    assert.ok(html.includes('Institute, SaaS &amp; Backup'));
    assert.ok(html.includes('Notification Settings'));
    assert.ok(html.includes('Security Settings'));
    if (sec === 'institute') {
      assert.ok(html.includes('Multi-Institute SaaS Configuration'));
      assert.ok(html.includes('Database Backup &amp; Recovery'));
    }
    if (sec === 'security') {
      assert.ok(html.includes('Security &amp; Access Controls'));
    }
  }
});

test('OwnerPortal dashboard and fees tab display 12 realistic students (ACC2026001–ACC2026012) without demo labels and enforce individual-only WhatsApp messaging', () => {
  const accountSeed = buildTestAccountsDataset({
    ownerUid: OWNER.uid,
    instituteId: INSTITUTE.id,
  });
  const dummySeed = buildDummyTestStudentsDataset({ instituteId: INSTITUTE.id });
  const allUsers = [OWNER, STUDENT, PARENT, ...accountSeed.users, ...dummySeed.students, ...dummySeed.parents];
  const allFees: FeeRecord[] = [...FEES, ...dummySeed.fees];

  const ownerFeesHtml = renderToStaticMarkup(
    <OwnerPortal
      activeTab="fees"
      institute={INSTITUTE}
      currentUser={OWNER}
      users={allUsers}
      invites={[]}
      batches={accountSeed.batches}
      enrollments={[...ENROLLMENTS, ...dummySeed.enrollments]}
      attendance={ATTENDANCE}
      teacherAttendance={TEACHER_ATTENDANCE}
      notices={[]}
      fees={allFees}
      materials={[]}
      examResults={EXAMS}
      onlineClasses={ONLINE_CLASSES}
      tests={[]}
      testAnswerKeys={[]}
      testAttempts={[]}
      performanceAssessments={[]}
      notifications={[]}
      onNavigateTab={() => {}}
      onSaveInvite={noopAsync}
      onUpdateUser={noopAsync}
      onCreateBatch={noopAsync}
      onEnrollStudent={noopAsync}
      onCreateFee={noopAsync}
      onUpdateFee={noopAsync}
      onMarkAttendanceBulk={noopAsync}
      onCreateTest={noopAsync}
      onEvaluateAttempt={noopAsync}
      onSaveAssessment={noopAsync}
      onBroadcastNotice={noopAsync}
      onUpdateProfile={noopAsync}
      onUpdateInstitute={noopAsync}
      onLogout={noopAsync}
    />
  );

  assert.ok(ownerFeesHtml.includes('ACC2026001'));
  assert.ok(ownerFeesHtml.includes('ACC2026012'));
  assert.ok(!ownerFeesHtml.includes('DEMO DATA'));
  assert.ok(!ownerFeesHtml.includes('SAMPLE STUDENT'));
  assert.ok(!ownerFeesHtml.includes('TEST PARENT'));
  assert.ok(ownerFeesHtml.includes('Late Fee'));
  assert.ok(ownerFeesHtml.includes('Pending Amount'));
  assert.ok(ownerFeesHtml.includes('Due Date'));
  assert.ok(ownerFeesHtml.includes('Payment Status'));
  assert.ok(ownerFeesHtml.includes('Record Payment'));
  assert.ok(ownerFeesHtml.includes('Mark as Paid'));
  assert.ok(!/>Pay<\/span>/i.test(ownerFeesHtml), 'Unexpected standalone Pay button in Owner Fees');
  assert.ok(!/payment gateway|pay online/i.test(ownerFeesHtml), 'Unexpected online payment wording');

  const ownerMsgHtml = renderToStaticMarkup(
    <OwnerPortal
      activeTab="notifications"
      institute={INSTITUTE}
      currentUser={OWNER}
      users={allUsers}
      invites={[]}
      batches={accountSeed.batches}
      enrollments={[...ENROLLMENTS, ...accountSeed.enrollments, ...dummySeed.enrollments]}
      attendance={ATTENDANCE}
      notices={[]}
      fees={allFees}
      materials={[]}
      examResults={EXAMS}
      onlineClasses={ONLINE_CLASSES}
      tests={[]}
      testAnswerKeys={[]}
      testAttempts={[]}
      performanceAssessments={[]}
      notifications={[]}
      messageTemplates={[]}
      messagingConsents={[]}
      messageCampaigns={[]}
      messageLogs={[]}
      onNavigateTab={() => {}}
      onSaveInvite={noopAsync}
      onUpdateUser={noopAsync}
      onCreateBatch={noopAsync}
      onEnrollStudent={noopAsync}
      onCreateFee={noopAsync}
      onUpdateFee={noopAsync}
      onMarkAttendanceBulk={noopAsync}
      onDispatchCustomCampaign={async () => undefined}
      onRetryCampaign={noopAsync}
      onSaveMessageTemplate={noopAsync}
      onUpsertMessagingConsent={noopAsync}
      onCreateTest={noopAsync}
      onEvaluateAttempt={noopAsync}
      onSaveAssessment={noopAsync}
      onBroadcastNotice={noopAsync}
      onUpdateProfile={noopAsync}
      onUpdateInstitute={noopAsync}
      onLogout={noopAsync}
    />
  );

  assert.ok(ownerMsgHtml.includes('Individual Student &amp; Parent WhatsApp'));
  assert.ok(ownerMsgHtml.includes('WhatsApp Composer'));
  assert.ok(!ownerMsgHtml.includes('1-on-1'));
  assert.ok(ownerMsgHtml.includes('Normal SMS Message'));
  assert.ok(ownerMsgHtml.includes('Send Normal SMS'));
  assert.ok(!ownerMsgHtml.includes('Send 1 Message'));
  assert.ok(!ownerMsgHtml.includes('Send All Pending Fee Reminders'));
  assert.ok(!ownerMsgHtml.includes('Send All Overdue Fee Reminders'));
  assert.ok(!ownerMsgHtml.includes('Send All Late Fee Reminders'));
  assert.ok(!/bulk sms/i.test(ownerMsgHtml));
  assert.ok(TEST_IDS.studentRohan.length > 0);
});

test('AuthGateScreen enforces strict single-role isolation for valid WhatsApp invite tokens and blocks role switching', () => {
  const teacherHtml = renderToStaticMarkup(
    <AuthGateScreen
      inviteToken="tok_teacher"
      inviteState={{
        valid: true,
        role: 'teacher',
        memberCode: 'TCH2026001',
        displayName: 'Prof. Kulkarni',
        maskedPhone: '+91 ******4321',
        canActivate: true,
      }}
      onPasswordSignIn={noopAsync}
      onCompleteStudentOtpSetup={noopAsync}
      onForgotPassword={noopAsync}
      onGoogleSignIn={noopAsync}
      signingIn={false}
      errorMessage={null}
    />
  );
  assert.ok(teacherHtml.includes('Teacher Login'));
  assert.ok(teacherHtml.includes('Prof. Kulkarni'));
  assert.ok(teacherHtml.includes('TCH2026001'));
  assert.ok(teacherHtml.includes('First-Time Teacher Activation'));
  assert.ok(!teacherHtml.includes('Owner Login'));
  assert.ok(!teacherHtml.includes('Student Login'));
  assert.ok(!teacherHtml.includes('Parent Login'));
  assert.ok(!teacherHtml.includes('Select Role Login'));
  assert.ok(!teacherHtml.includes('Continue with Google'));

  const studentHtml = renderToStaticMarkup(
    <AuthGateScreen
      inviteToken="tok_student"
      inviteState={{
        valid: true,
        role: 'student',
        memberCode: 'ACC2026011',
        displayName: 'Aarav Patil',
        maskedPhone: '+91 ******0002',
        canActivate: true,
      }}
      onPasswordSignIn={noopAsync}
      onCompleteStudentOtpSetup={noopAsync}
      onForgotPassword={noopAsync}
      onGoogleSignIn={noopAsync}
      signingIn={false}
      errorMessage={null}
    />
  );
  assert.ok(studentHtml.includes('Student Login'));
  assert.ok(studentHtml.includes('Aarav Patil'));
  assert.ok(studentHtml.includes('ACC2026011'));
  assert.ok(!studentHtml.includes('Owner Login'));
  assert.ok(!studentHtml.includes('Teacher Login'));
  assert.ok(!studentHtml.includes('Parent Login'));
  assert.ok(!studentHtml.includes('Select Role Login'));

  const parentHtml = renderToStaticMarkup(
    <AuthGateScreen
      inviteToken="tok_parent"
      inviteState={{
        valid: true,
        role: 'parent',
        memberCode: 'PAR2026001',
        displayName: 'Meera Patil',
        maskedPhone: '+91 ******0003',
        linkedStudentNames: ['Aarav Patil', 'Diya Patil'],
        canActivate: true,
      }}
      onPasswordSignIn={noopAsync}
      onCompleteStudentOtpSetup={noopAsync}
      onForgotPassword={noopAsync}
      onGoogleSignIn={noopAsync}
      signingIn={false}
      errorMessage={null}
    />
  );
  assert.ok(parentHtml.includes('Parent Login'));
  assert.ok(parentHtml.includes('Meera Patil'));
  assert.ok(parentHtml.includes('PAR2026001'));
  assert.ok(parentHtml.includes('Aarav Patil, Diya Patil'));
  assert.ok(!parentHtml.includes('Owner Login'));
  assert.ok(!parentHtml.includes('Teacher Login'));
  assert.ok(!parentHtml.includes('Student Login'));
  assert.ok(!parentHtml.includes('Select Role Login'));

  const revokedHtml = renderToStaticMarkup(
    <AuthGateScreen
      inviteToken="tok_revoked"
      inviteState={{
        valid: false,
        revoked: true,
        error: 'Revoked by Owner.',
      }}
      onPasswordSignIn={noopAsync}
      onCompleteStudentOtpSetup={noopAsync}
      onForgotPassword={noopAsync}
      onGoogleSignIn={noopAsync}
      signingIn={false}
      errorMessage={null}
    />
  );
  assert.ok(revokedHtml.includes('Invitation Link Revoked'));
  assert.ok(revokedHtml.includes('Revoked by Owner.'));
  assert.ok(!revokedHtml.includes('Owner Login'));
  assert.ok(!revokedHtml.includes('Teacher Login'));
  assert.ok(!revokedHtml.includes('Student Login'));
  assert.ok(!revokedHtml.includes('Parent Login'));
  assert.ok(!revokedHtml.includes('Sign In'));
});

test('ParentPortal displays deduplicated linked children switcher when multiple children are linked', () => {
  const childTwo: UserProfile = {
    uid: 'student_2',
    email: 'diya@adityacoaching.in',
    displayName: 'Diya Patil',
    phone: '9876500004',
    role: 'student',
    admissionId: 'ACC2026012',
    admissionSeq: 12,
    notifyOnAbsence: true,
    notifyOnNotices: true,
  };
  const studentOneStub: UserProfile = {
    uid: 'student_1_stub',
    email: 'aarav.stub@adityacoaching.in',
    displayName: 'Aarav Patil',
    phone: '9876500002',
    role: 'student',
    linkedProfileUid: 'student_1',
    admissionId: 'ACC2026011',
    notifyOnAbsence: true,
    notifyOnNotices: true,
  };
  const multiChildParent: UserProfile = {
    ...PARENT,
    memberCode: 'PAR2026001',
    linkedStudentIds: ['student_1', 'student_1_stub', 'student_2'],
  };

  const html = renderToStaticMarkup(
    <ParentPortal
      activeTab="dashboard"
      institute={INSTITUTE}
      currentUser={multiChildParent}
      users={[multiChildParent, STUDENT, studentOneStub, childTwo]}
      batches={BATCHES}
      enrollments={ENROLLMENTS}
      attendance={ATTENDANCE}
      notices={[]}
      fees={FEES}
      examResults={EXAMS}
      onlineClasses={ONLINE_CLASSES}
      testAttempts={[]}
      performanceAssessments={[]}
      notifications={[]}
      communications={[]}
      onNavigateTab={() => {}}
      onLogIndividualWhatsApp={noopAsync}
      onUpdateProfile={noopAsync}
      onLogout={noopAsync}
    />
  );

  assert.ok(html.includes('Linked Children (2):'));
  assert.ok(html.includes('Aarav Patil · ACC2026011'));
  assert.ok(html.includes('Diya Patil · ACC2026012'));
});

test('OwnerDashboard displays all required KPI cards and summary sections including Progress Reminders and clickable Recent Messages', () => {
  const sampleReminder: ProgressReminder = {
    id: 'rem_test_1',
    instituteId: INSTITUTE.id,
    studentId: STUDENT.uid,
    studentName: STUDENT.displayName,
    title: 'Monthly Physics Progress Review',
    reminderDate: '2026-12-20',
    recurrence: 'monthly',
    status: 'scheduled',
    createdBy: OWNER.uid,
    createdByName: OWNER.displayName,
  };
  const sampleComm: CommunicationMessage = {
    id: 'comm_test_1',
    instituteId: INSTITUTE.id,
    senderId: TEACHER.uid,
    senderName: TEACHER.displayName,
    senderRole: 'teacher',
    recipientId: PARENT.uid,
    recipientName: PARENT.displayName,
    recipientPhone: PARENT.phone,
    studentId: STUDENT.uid,
    channel: 'whatsapp',
    subject: 'Absent Alert: Aarav Patil',
    body: 'Dear Parent, your child Aarav Patil was absent today. Please contact Aditya Coaching Classes if you have any concerns.',
    read: false,
    deliveryStatus: 'sent',
    createdAt: '2026-12-17T10:30:00.000Z',
  };

  const dashHtml = renderToStaticMarkup(
    <OwnerPortal
      activeTab="dashboard"
      institute={INSTITUTE}
      currentUser={OWNER}
      users={[OWNER, TEACHER, STUDENT, PARENT]}
      invites={[]}
      batches={BATCHES}
      enrollments={ENROLLMENTS}
      attendance={ATTENDANCE}
      teacherAttendance={TEACHER_ATTENDANCE}
      notices={[]}
      fees={FEES}
      materials={[]}
      examResults={EXAMS}
      onlineClasses={ONLINE_CLASSES}
      tests={[]}
      testAnswerKeys={[]}
      testAttempts={[]}
      performanceAssessments={[]}
      notifications={[]}
      communications={[sampleComm]}
      progressReminders={[sampleReminder]}
      onSaveProgressReminder={noopAsync}
      onNavigateTab={() => {}}
      onSaveInvite={noopAsync}
      onUpdateUser={noopAsync}
      onCreateBatch={noopAsync}
      onEnrollStudent={noopAsync}
      onCreateFee={noopAsync}
      onUpdateFee={noopAsync}
      onMarkAttendanceBulk={noopAsync}
      onCreateTest={noopAsync}
      onEvaluateAttempt={noopAsync}
      onSaveAssessment={noopAsync}
      onBroadcastNotice={noopAsync}
      onUpdateProfile={noopAsync}
      onUpdateInstitute={noopAsync}
      onLogout={noopAsync}
    />
  );

  for (const heading of [
    'Total Students',
    'Present Students',
    'Absent Students',
    'Pending Fees',
    'Late Fees',
    'Fees Collected',
    'Recent Messages',
    'Upcoming Progress Reminders',
    'Student Performance Summary',
    'Recent Activity',
  ]) {
    assert.ok(dashHtml.includes(heading), `Expected Owner Dashboard to contain "${heading}"`);
  }
  assert.ok(dashHtml.includes('Monthly Physics Progress Review'));
  assert.ok(dashHtml.includes('Meera Patil'));
});

test('OwnerFeeManagement displays separate Fee sections, Student & Parent mobile numbers, and zero raw Open WhatsApp links', () => {
  const dummyDataset = buildDummyTestStudentsDataset({ instituteId: INSTITUTE.id });
  const html = renderToStaticMarkup(
    <OwnerFeeManagement
      institute={INSTITUTE}
      currencyCode="INR"
      currentUser={OWNER}
      users={[...dummyDataset.students, ...dummyDataset.parents]}
      batches={BATCHES}
      fees={dummyDataset.fees}
      onCreateFee={noopAsync}
      onUpdateFee={noopAsync}
    />
  );

  for (const tabLabel of [
    'Paid Students',
    'Pending Fee Students',
    'Late Fee Students',
    'Overdue Fee Students',
  ]) {
    assert.ok(html.includes(tabLabel), `Expected Fee Management tab "${tabLabel}"`);
  }
  assert.ok(html.includes('Student: +91 7840949945'));
  assert.ok(html.includes('+91 9579098734'));
  assert.ok(!/open whatsapp/i.test(html));
  assert.ok(!/open sms app/i.test(html));
  assert.ok(!/open message/i.test(html));
});

test('TeacherPortal Performance allows updating Subject-Wise Marks and displays clickable Recent Messages', () => {
  const sampleComm: CommunicationMessage = {
    id: 'comm_t_1',
    instituteId: INSTITUTE.id,
    senderId: TEACHER.uid,
    senderName: TEACHER.displayName,
    senderRole: 'teacher',
    recipientId: PARENT.uid,
    recipientName: PARENT.displayName,
    recipientPhone: '9579098734',
    studentId: STUDENT.uid,
    channel: 'sms',
    subject: 'Attendance Check',
    body: 'Dear Parent, your child Aarav Patil was absent today. Please contact Aditya Coaching Classes if you have any concerns.',
    read: false,
    deliveryStatus: 'sent',
    createdAt: '2026-12-17T09:15:00.000Z',
  };

  const perfHtml = renderToStaticMarkup(
    <TeacherPortal
      activeTab="performance"
      institute={INSTITUTE}
      currentUser={TEACHER}
      users={[TEACHER, STUDENT, PARENT]}
      batches={BATCHES}
      enrollments={ENROLLMENTS}
      attendance={ATTENDANCE}
      materials={[]}
      timetable={[]}
      onlineClasses={ONLINE_CLASSES}
      tests={[]}
      testAnswerKeys={[]}
      testAttempts={[]}
      examResults={EXAMS}
      performanceAssessments={[]}
      communications={[sampleComm]}
      onNavigateTab={() => {}}
      onMarkAttendanceBulk={noopAsync}
      onSaveAssessment={noopAsync}
      onSaveExamResult={noopAsync}
      onCreateOnlineClass={noopAsync}
      onUpdateClassStatus={noopAsync}
      onCreateBatch={noopAsync}
      onCreateMaterial={noopAsync}
      onCreateTimetableSlot={noopAsync}
      onCreateTest={noopAsync}
      onEvaluateAttempt={noopAsync}
      onUpdateProfile={noopAsync}
      onLogout={noopAsync}
    />
  );

  assert.ok(perfHtml.includes('Subject-Wise Marks &amp; Test Results'));
  assert.ok(perfHtml.includes('Add / Update Marks'));

  const msgHtml = renderToStaticMarkup(
    <TeacherPortal
      activeTab="messaging"
      institute={INSTITUTE}
      currentUser={TEACHER}
      users={[TEACHER, STUDENT, PARENT]}
      batches={BATCHES}
      enrollments={ENROLLMENTS}
      attendance={ATTENDANCE}
      materials={[]}
      timetable={[]}
      onlineClasses={ONLINE_CLASSES}
      tests={[]}
      testAnswerKeys={[]}
      testAttempts={[]}
      examResults={EXAMS}
      performanceAssessments={[]}
      communications={[sampleComm]}
      onNavigateTab={() => {}}
      onMarkAttendanceBulk={noopAsync}
      onSaveAssessment={noopAsync}
      onCreateOnlineClass={noopAsync}
      onUpdateClassStatus={noopAsync}
      onCreateBatch={noopAsync}
      onCreateMaterial={noopAsync}
      onCreateTimetableSlot={noopAsync}
      onCreateTest={noopAsync}
      onEvaluateAttempt={noopAsync}
      onUpdateProfile={noopAsync}
      onLogout={noopAsync}
    />
  );

  assert.ok(msgHtml.includes('Recent Messages'));
  assert.ok(msgHtml.includes('Meera Patil'));
  assert.ok(!/open whatsapp/i.test(msgHtml));
  assert.ok(!/open sms app/i.test(msgHtml));
});

test('ParentPortal unifies Communication without separate WhatsApp menu and StudentPortal shows Recent Messages', () => {
  assert.ok(!PORTAL_DEFINITIONS.parent.tabs.some((t) => t.id === 'whatsapp'));
  const sampleComm: CommunicationMessage = {
    id: 'comm_sp_1',
    instituteId: INSTITUTE.id,
    senderId: OWNER.uid,
    senderName: OWNER.displayName,
    senderRole: 'owner',
    recipientId: STUDENT.uid,
    recipientName: STUDENT.displayName,
    recipientPhone: '7840949945',
    studentId: STUDENT.uid,
    channel: 'whatsapp',
    subject: 'Progress Report Shared',
    body: 'Hello Aarav Patil, your monthly progress report is ready.',
    read: false,
    deliveryStatus: 'confirmed',
    createdAt: '2026-12-17T11:00:00.000Z',
  };

  const parentHtml = renderToStaticMarkup(
    <ParentPortal
      activeTab="communication"
      institute={INSTITUTE}
      currentUser={PARENT}
      users={[PARENT, STUDENT]}
      batches={BATCHES}
      enrollments={ENROLLMENTS}
      attendance={ATTENDANCE}
      notices={[]}
      fees={FEES}
      examResults={EXAMS}
      onlineClasses={ONLINE_CLASSES}
      testAttempts={[]}
      performanceAssessments={[]}
      notifications={[]}
      communications={[sampleComm]}
      onNavigateTab={() => {}}
      onLogIndividualWhatsApp={noopAsync}
      onUpdateProfile={noopAsync}
      onLogout={noopAsync}
    />
  );
  assert.ok(parentHtml.includes('Recent Messages'));
  assert.ok(!/open whatsapp/i.test(parentHtml));
  assert.ok(!/open sms app/i.test(parentHtml));

  const studentHtml = renderToStaticMarkup(
    <StudentPortal
      activeTab="notices"
      institute={INSTITUTE}
      currentUser={STUDENT}
      batches={BATCHES}
      enrollments={ENROLLMENTS}
      records={ATTENDANCE}
      notices={[]}
      fees={FEES}
      materials={[]}
      exams={EXAMS}
      timetable={[]}
      onlineClasses={ONLINE_CLASSES}
      tests={[]}
      publishedReviews={[]}
      testAttempts={[]}
      performanceAssessments={[]}
      notifications={[]}
      communications={[sampleComm]}
      onNavigateTab={() => {}}
      onSaveAttemptDraft={noopAsync}
      onSubmitAttempt={noopAsync}
      onUpdateProfile={noopAsync}
      onLogout={noopAsync}
    />
  );
  assert.ok(studentHtml.includes('Recent Messages'));
  assert.ok(studentHtml.includes('Hello Aarav Patil, your monthly progress report is ready.'));
});

test('TeacherPortal classes tab removes batch creation form and displays Assigned Batches read-only; OwnerPortal batches tab shows full Owner batch controls and Pending OTP badge', () => {
  const teacherClassesHtml = renderToStaticMarkup(
    <TeacherPortal
      activeTab="classes"
      institute={INSTITUTE}
      currentUser={TEACHER}
      users={[TEACHER, STUDENT, PARENT]}
      batches={BATCHES}
      enrollments={ENROLLMENTS}
      attendance={ATTENDANCE}
      materials={[]}
      timetable={[]}
      onlineClasses={ONLINE_CLASSES}
      tests={[]}
      testAnswerKeys={[]}
      testAttempts={[]}
      examResults={EXAMS}
      performanceAssessments={[]}
      communications={[]}
      onNavigateTab={() => {}}
      onMarkAttendanceBulk={noopAsync}
      onSaveAssessment={noopAsync}
      onCreateOnlineClass={noopAsync}
      onUpdateClassStatus={noopAsync}
      onCreateMaterial={noopAsync}
      onCreateTimetableSlot={noopAsync}
      onCreateTest={noopAsync}
      onEvaluateAttempt={noopAsync}
      onUpdateProfile={noopAsync}
      onLogout={noopAsync}
    />
  );
  assert.ok(teacherClassesHtml.includes('Assigned Batches (Owner-Managed)'));
  assert.ok(!teacherClassesHtml.includes('Create Subject Batch'));
  assert.ok(!teacherClassesHtml.includes('>Add Batch<'));

  const batchTwo: Batch = {
    id: 'b2',
    name: 'Class 11 Chemistry',
    standard: 'Class 11',
    subject: 'Chemistry',
    schedule: 'Tue / Thu · 6:00 PM',
    room: 'Hall B',
    teacherId: 'teacher_1',
    teacherName: 'Prof. Deshmukh',
    capacity: 30,
    academicSession: '2026-27',
    status: 'active',
  };
  const ownerBatchesHtml = renderToStaticMarkup(
    <OwnerPortal
      activeTab="batches"
      institute={INSTITUTE}
      currentUser={OWNER}
      users={[OWNER, TEACHER, STUDENT, PARENT]}
      invites={[]}
      batches={[BATCHES[0], batchTwo]}
      enrollments={ENROLLMENTS}
      attendance={ATTENDANCE}
      notices={[]}
      fees={FEES}
      materials={[]}
      examResults={EXAMS}
      onlineClasses={ONLINE_CLASSES}
      tests={[]}
      testAnswerKeys={[]}
      testAttempts={[]}
      performanceAssessments={[]}
      notifications={[]}
      onNavigateTab={() => {}}
      onSaveInvite={noopAsync}
      onUpdateUser={noopAsync}
      onCreateBatch={noopAsync}
      onUpdateBatch={noopAsync}
      onDeleteBatch={noopAsync}
      onTransferStudentBatch={noopAsync}
      onEnrollStudent={noopAsync}
      onCreateFee={noopAsync}
      onUpdateFee={noopAsync}
      onMarkAttendanceBulk={noopAsync}
      onCreateTest={noopAsync}
      onEvaluateAttempt={noopAsync}
      onSaveAssessment={noopAsync}
      onBroadcastNotice={noopAsync}
      onUpdateProfile={noopAsync}
      onUpdateInstitute={noopAsync}
      onLogout={noopAsync}
    />
  );
  assert.ok(ownerBatchesHtml.includes('Manage All Batches (2)'));
  assert.ok(ownerBatchesHtml.includes('Transfer Student Between Batches'));
  assert.ok(ownerBatchesHtml.includes('Academic Session'));
  assert.ok(ownerBatchesHtml.includes('Max Capacity'));
  assert.ok(ownerBatchesHtml.includes('Deactivate'));
  assert.ok(ownerBatchesHtml.includes('Delete'));
  assert.ok(ownerBatchesHtml.includes('2026-27'));

  const pendingTeacher: UserProfile = {
    ...TEACHER,
    uid: 'teacher_pending',
    displayName: 'Prof. Pending OTP',
    status: 'pending_verification',
  };
  const ownerDirHtml = renderToStaticMarkup(
    <OwnerPortal
      activeTab="people"
      institute={INSTITUTE}
      currentUser={OWNER}
      users={[OWNER, pendingTeacher, STUDENT, PARENT]}
      invites={[]}
      batches={BATCHES}
      enrollments={ENROLLMENTS}
      attendance={ATTENDANCE}
      notices={[]}
      fees={FEES}
      materials={[]}
      examResults={EXAMS}
      onlineClasses={ONLINE_CLASSES}
      tests={[]}
      testAnswerKeys={[]}
      testAttempts={[]}
      performanceAssessments={[]}
      notifications={[]}
      onNavigateTab={() => {}}
      onSaveInvite={noopAsync}
      onUpdateUser={noopAsync}
      onCreateBatch={noopAsync}
      onEnrollStudent={noopAsync}
      onCreateFee={noopAsync}
      onUpdateFee={noopAsync}
      onMarkAttendanceBulk={noopAsync}
      onCreateTest={noopAsync}
      onEvaluateAttempt={noopAsync}
      onSaveAssessment={noopAsync}
      onBroadcastNotice={noopAsync}
      onUpdateProfile={noopAsync}
      onUpdateInstitute={noopAsync}
      onLogout={noopAsync}
    />
  );
  assert.ok(ownerDirHtml.includes('Pending OTP'));
});

test('AuthGateScreen hides First-Time Activation on Owner tab and displays First-Time Teacher Activation on Teacher invite flow', () => {
  const ownerLoginHtml = renderToStaticMarkup(
    <AuthGateScreen
      onPasswordSignIn={noopAsync}
      onCompleteStudentOtpSetup={noopAsync}
      onForgotPassword={noopAsync}
      onGoogleSignIn={noopAsync}
      signingIn={false}
      errorMessage={null}
    />
  );
  assert.ok(ownerLoginHtml.includes('Authorized Owner Gmail or Mobile (7840949945)'));
  assert.ok(!ownerLoginHtml.includes('First-Time Teacher Activation'));
  assert.ok(!ownerLoginHtml.includes('First-Time Student Activation'));

  const teacherInviteHtml = renderToStaticMarkup(
    <AuthGateScreen
      onPasswordSignIn={noopAsync}
      onCompleteStudentOtpSetup={noopAsync}
      onForgotPassword={noopAsync}
      onGoogleSignIn={noopAsync}
      signingIn={false}
      errorMessage={null}
      inviteToken="test-token-teacher"
      inviteState={{
        valid: true,
        role: 'teacher',
        memberCode: 'TCH2026009',
        displayName: 'Prof. Kulkarni',
        maskedPhone: '+91 ******1234',
        canActivate: true,
      }}
    />
  );
  assert.ok(teacherInviteHtml.includes('Teacher Portal'));
  assert.ok(teacherInviteHtml.includes('First-Time Teacher Activation'));
});

test('Official Aditya Coaching Classes logo and slogan render uncropped on login, navigation, and all portal dashboards', () => {
  const logoPath = '/assets/aistudio/file_0000000069cc8211ad30d1df93f4a90c_bcdad001.png';
  const slogan = 'Empowering Education, Simplifying Tomorrow.';

  const loginHtml = renderToStaticMarkup(
    <AuthGateScreen
      onPasswordSignIn={noopAsync}
      onForgotPassword={noopAsync}
      onGoogleSignIn={noopAsync}
      signingIn={false}
      errorMessage={null}
    />
  );
  assert.ok(loginHtml.includes(logoPath));
  assert.ok(loginHtml.includes('object-contain'));
  assert.ok(loginHtml.includes(slogan));

  const shellHtml = renderToStaticMarkup(
    <GlobalShell
      institute={INSTITUTE}
      currentUser={OWNER}
      activePortal="owner"
      activeTab="dashboard"
      unreadNotificationsCount={2}
      onSelectPortal={() => {}}
      onSelectTab={() => {}}
      onOpenSettingsSection={() => {}}
      onLogout={noopAsync}
    >
      <div>Dashboard Body</div>
    </GlobalShell>
  );
  assert.ok(shellHtml.includes(logoPath));
  assert.ok(shellHtml.includes('object-contain'));
  assert.ok(shellHtml.includes(slogan));

  const studentHtml = renderToStaticMarkup(
    <StudentPortal
      activeTab="dashboard"
      institute={INSTITUTE}
      currentUser={STUDENT}
      batches={BATCHES}
      enrollments={ENROLLMENTS}
      records={ATTENDANCE}
      notices={[]}
      fees={FEES}
      materials={[]}
      exams={EXAMS}
      timetable={[]}
      onlineClasses={ONLINE_CLASSES}
      tests={[]}
      publishedReviews={[]}
      testAttempts={[]}
      performanceAssessments={[]}
      notifications={[]}
      onSaveAttemptDraft={noopAsync}
      onSubmitAttempt={noopAsync}
      onUpdateProfile={noopAsync}
      onLogout={noopAsync}
    />
  );
  assert.ok(studentHtml.includes(logoPath));
  assert.ok(studentHtml.includes(slogan));

  const teacherHtml = renderToStaticMarkup(
    <TeacherPortal
      activeTab="dashboard"
      institute={INSTITUTE}
      currentUser={TEACHER}
      users={[TEACHER, STUDENT, PARENT]}
      batches={BATCHES}
      enrollments={ENROLLMENTS}
      attendance={ATTENDANCE}
      materials={[]}
      timetable={[]}
      onlineClasses={ONLINE_CLASSES}
      tests={[]}
      testAnswerKeys={[]}
      testAttempts={[]}
      examResults={EXAMS}
      performanceAssessments={[]}
      communications={[]}
      onNavigateTab={() => {}}
      onMarkAttendanceBulk={noopAsync}
      onSaveAssessment={noopAsync}
      onCreateOnlineClass={noopAsync}
      onUpdateClassStatus={noopAsync}
      onCreateMaterial={noopAsync}
      onCreateTimetableSlot={noopAsync}
      onCreateTest={noopAsync}
      onEvaluateAttempt={noopAsync}
      onUpdateProfile={noopAsync}
      onLogout={noopAsync}
    />
  );
  assert.ok(teacherHtml.includes(logoPath));
  assert.ok(teacherHtml.includes(slogan));

  const parentHtml = renderToStaticMarkup(
    <ParentPortal
      activeTab="dashboard"
      institute={INSTITUTE}
      currentUser={PARENT}
      users={[PARENT, STUDENT]}
      batches={BATCHES}
      enrollments={ENROLLMENTS}
      attendance={ATTENDANCE}
      notices={[]}
      fees={FEES}
      examResults={EXAMS}
      onlineClasses={ONLINE_CLASSES}
      testAttempts={[]}
      performanceAssessments={[]}
      notifications={[]}
      communications={[]}
      onNavigateTab={() => {}}
      onUpdateProfile={noopAsync}
      onLogout={noopAsync}
    />
  );
  assert.ok(parentHtml.includes(logoPath));
  assert.ok(parentHtml.includes(slogan));
});




