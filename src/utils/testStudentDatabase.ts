import type {
  AttendanceRecord,
  Enrollment,
  ExamResult,
  FeePaymentEntry,
  FeeRecord,
  PerformanceAssessment,
  ProgressReminder,
  UserProfile,
} from '../types/meridian';
import {
  buildParentInternalEmail,
  buildStudentInternalEmail,
  formatAdmissionId,
  formatParentId,
} from './admissionId';
import { getEndOfMonthIso } from './progressReminders';
import { TEST_IDS, TEST_PHONES } from './testAccounts';

export const TEST_DATA_BADGE = '';
export const DEMO_INITIAL_DATE = '2026-12-18';
export const DEMO_STUDENT_PHONE = '7840949945';
export const DEMO_PARENT_PHONE = '9579098734';

export interface DummyStudentBlueprint {
  seq: number;
  studentName: string;
  parentName: string;
  relationship: 'Father' | 'Mother' | 'Guardian';
  course: string;
  batchKey: 'physics' | 'math' | 'chemistry';
  admissionDate: string;
  totalFee: number;
  paidAmount: number;
  dueDate: string;
  paidDate?: string;
  paymentMethod?: FeePaymentEntry['paymentMethod'];
  targetStatus: 'paid' | 'pending' | 'overdue';
  todayAttendance: 'present' | 'absent' | 'late' | 'excused';
  examScores: [number, number, number];
}

// 12 clearly marked DEMO DATA student accounts: ACC2026001 – ACC2026012
// Student Mobile: 7840949945 | Linked Parent Mobile: 9579098734
export const DUMMY_STUDENT_BLUEPRINTS: DummyStudentBlueprint[] = [
  // 4 PAID
  {
    seq: 1,
    studentName: 'Aarav Deshmukh',
    parentName: 'Rajesh Deshmukh',
    relationship: 'Father',
    course: 'Class 12 Applied Physics (JEE/NEET)',
    batchKey: 'physics',
    admissionDate: '2026-06-10',
    totalFee: 32000,
    paidAmount: 32000,
    dueDate: '2026-10-15',
    paidDate: '2026-10-10',
    paymentMethod: 'upi',
    targetStatus: 'paid',
    todayAttendance: 'present',
    examScores: [82, 87, 92],
  },
  {
    seq: 2,
    studentName: 'Ananya Kulkarni',
    parentName: 'Sunita Kulkarni',
    relationship: 'Mother',
    course: 'Class 12 Mathematics (JEE Core)',
    batchKey: 'math',
    admissionDate: '2026-06-12',
    totalFee: 30000,
    paidAmount: 30000,
    dueDate: '2026-10-20',
    paidDate: '2026-10-18',
    paymentMethod: 'bank_transfer',
    targetStatus: 'paid',
    todayAttendance: 'present',
    examScores: [84, 89, 94],
  },
  {
    seq: 3,
    studentName: 'Vivaan Joshi',
    parentName: 'Milind Joshi',
    relationship: 'Father',
    course: 'Class 12 Organic & Physical Chemistry',
    batchKey: 'chemistry',
    admissionDate: '2026-06-15',
    totalFee: 30000,
    paidAmount: 30000,
    dueDate: '2026-11-01',
    paidDate: '2026-10-28',
    paymentMethod: 'upi',
    targetStatus: 'paid',
    todayAttendance: 'late',
    examScores: [68, 74, 79],
  },
  {
    seq: 4,
    studentName: 'Diya Nair',
    parentName: 'Prakash Nair',
    relationship: 'Father',
    course: 'Class 12 Applied Physics (JEE/NEET)',
    batchKey: 'physics',
    admissionDate: '2026-06-18',
    totalFee: 32000,
    paidAmount: 32000,
    dueDate: '2026-11-05',
    paidDate: '2026-11-02',
    paymentMethod: 'card',
    targetStatus: 'paid',
    todayAttendance: 'present',
    examScores: [86, 90, 95],
  },

  // 4 PENDING
  {
    seq: 5,
    studentName: 'Reyansh Agarwal',
    parentName: 'Manoj Agarwal',
    relationship: 'Father',
    course: 'Class 12 Mathematics (JEE Core)',
    batchKey: 'math',
    admissionDate: '2026-07-15',
    totalFee: 32000,
    paidAmount: 16000,
    dueDate: '2026-12-26',
    paidDate: '2026-08-05',
    paymentMethod: 'upi',
    targetStatus: 'pending',
    todayAttendance: 'absent',
    examScores: [62, 68, 74],
  },
  {
    seq: 6,
    studentName: 'Aadhya Bansal',
    parentName: 'Deepak Bansal',
    relationship: 'Father',
    course: 'Class 12 Organic & Physical Chemistry',
    batchKey: 'chemistry',
    admissionDate: '2026-07-18',
    totalFee: 30000,
    paidAmount: 15000,
    dueDate: '2026-12-29',
    paidDate: '2026-08-12',
    paymentMethod: 'bank_transfer',
    targetStatus: 'pending',
    todayAttendance: 'present',
    examScores: [78, 83, 88],
  },
  {
    seq: 7,
    studentName: 'Arjun Malhotra',
    parentName: 'Kavita Malhotra',
    relationship: 'Mother',
    course: 'Class 12 Applied Physics (JEE/NEET)',
    batchKey: 'physics',
    admissionDate: '2026-07-22',
    totalFee: 30000,
    paidAmount: 10000,
    dueDate: '2027-01-05',
    paidDate: '2026-08-18',
    paymentMethod: 'cash',
    targetStatus: 'pending',
    todayAttendance: 'excused',
    examScores: [42, 46, 51],
  },
  {
    seq: 8,
    studentName: 'Ishaan Verma',
    parentName: 'Seema Verma',
    relationship: 'Mother',
    course: 'Class 12 Mathematics (JEE Core)',
    batchKey: 'math',
    admissionDate: '2026-07-25',
    totalFee: 30000,
    paidAmount: 18000,
    dueDate: '2027-01-08',
    paidDate: '2026-08-22',
    paymentMethod: 'upi',
    targetStatus: 'pending',
    todayAttendance: 'absent',
    examScores: [66, 71, 76],
  },

  // 4 OVERDUE
  {
    seq: 9,
    studentName: 'Pranav Pawar',
    parentName: 'Sanjay Pawar',
    relationship: 'Father',
    course: 'Class 12 Applied Physics (JEE/NEET)',
    batchKey: 'physics',
    admissionDate: '2026-06-20',
    totalFee: 32000,
    paidAmount: 16000,
    dueDate: '2026-11-15',
    paidDate: '2026-07-10',
    paymentMethod: 'cash',
    targetStatus: 'overdue',
    todayAttendance: 'absent',
    examScores: [38, 43, 48],
  },
  {
    seq: 10,
    studentName: 'Nisha Bhosale',
    parentName: 'Prakash Bhosale',
    relationship: 'Father',
    course: 'Class 12 Mathematics (JEE Core)',
    batchKey: 'math',
    admissionDate: '2026-06-24',
    totalFee: 30000,
    paidAmount: 0,
    dueDate: '2026-11-18',
    targetStatus: 'overdue',
    todayAttendance: 'late',
    examScores: [46, 50, 54],
  },
  {
    seq: 11,
    studentName: 'Siddharth Mishra',
    parentName: 'Ramesh Mishra',
    relationship: 'Guardian',
    course: 'Class 12 Organic & Physical Chemistry',
    batchKey: 'chemistry',
    admissionDate: '2026-06-28',
    totalFee: 30000,
    paidAmount: 12000,
    dueDate: '2026-12-09',
    paidDate: '2026-07-25',
    paymentMethod: 'upi',
    targetStatus: 'overdue',
    todayAttendance: 'excused',
    examScores: [64, 70, 75],
  },
  {
    seq: 12,
    studentName: 'Meera Deshpande',
    parentName: 'Anjali Deshpande',
    relationship: 'Mother',
    course: 'Class 12 Applied Physics (JEE/NEET)',
    batchKey: 'physics',
    admissionDate: '2026-07-02',
    totalFee: 32000,
    paidAmount: 14000,
    dueDate: '2026-12-12',
    paidDate: '2026-07-28',
    paymentMethod: 'bank_transfer',
    targetStatus: 'overdue',
    todayAttendance: 'present',
    examScores: [80, 85, 90],
  },
];

const DEMO_AUTHORIZED_TEACHERS = [
  TEST_IDS.teacherPriya,
  TEST_IDS.teacherAmit,
  TEST_IDS.teacherRahul,
];

export function resolveBatchDetails(batchKey: DummyStudentBlueprint['batchKey']) {
  if (batchKey === 'math') {
    return {
      batchId: TEST_IDS.batchMath,
      batchName: 'Mathematics - Cohort Beta',
      subject: 'Mathematics',
      teacherId: TEST_IDS.teacherAmit,
      teacherName: 'Amit Sharma',
    };
  }
  if (batchKey === 'chemistry') {
    return {
      batchId: TEST_IDS.batchChemistry,
      batchName: 'Chemistry - Cohort Gamma',
      subject: 'Chemistry',
      teacherId: TEST_IDS.teacherRahul,
      teacherName: 'Rahul Verma',
    };
  }
  return {
    batchId: TEST_IDS.batchPhysics,
    batchName: 'Applied Physics - Cohort Alpha',
    subject: 'Physics',
    teacherId: TEST_IDS.teacherPriya,
    teacherName: 'Priya Patil',
  };
}

export interface DummyTestStudentsDataset {
  students: UserProfile[];
  parents: UserProfile[];
  enrollments: Array<Omit<Enrollment, 'createdAt' | 'updatedAt'>>;
  fees: Array<Omit<FeeRecord, 'createdAt' | 'updatedAt'>>;
}

export type ThirtyTestStudentsDataset = DummyTestStudentsDataset;

export function buildDummyTestStudentsDataset(params: {
  instituteId: string;
}): DummyTestStudentsDataset {
  const { instituteId } = params;

  const students: UserProfile[] = [];
  const parents: UserProfile[] = [];
  const enrollments: Array<Omit<Enrollment, 'createdAt' | 'updatedAt'>> = [];
  const fees: Array<Omit<FeeRecord, 'createdAt' | 'updatedAt'>> = [];

  for (const bp of DUMMY_STUDENT_BLUEPRINTS) {
    const admissionId = formatAdmissionId(bp.seq);
    const parentCode = formatParentId(bp.seq);
    const idSlug = admissionId.toLowerCase();
    const studentUid = `test_dummy_${idSlug}`;
    const parentUid = `test_dummy_par_${idSlug}`;
    const batch = resolveBatchDetails(bp.batchKey);
    const parentEmail = buildParentInternalEmail(parentCode);

    const studentProfile: UserProfile = {
      uid: studentUid,
      email: buildStudentInternalEmail(admissionId),
      displayName: bp.studentName,
      phone: DEMO_STUDENT_PHONE,
      parentPhone: DEMO_PARENT_PHONE,
      parentEmail,
      role: 'student',
      instituteId,
      status: 'active',
      admissionId,
      admissionSeq: bp.seq,
      memberCode: admissionId,
      memberSeq: bp.seq,
      rollNumber: admissionId,
      course: bp.course,
      admissionDate: bp.admissionDate,
      otpVerified: false,
      passwordSet: false,
      accountActivated: false,
      enrolledBatchIds: [batch.batchId],
      authorizedTeacherIds: DEMO_AUTHORIZED_TEACHERS,
      notifyOnAbsence: true,
      notifyOnNotices: true,
      notifyOnFees: true,
      whatsappNotifications: true,
      smsNotifications: true,
      isTestAccount: false,
      isTestData: false,
    };

    const parentProfile: UserProfile = {
      uid: parentUid,
      email: parentEmail,
      displayName: bp.parentName,
      relationship: bp.relationship,
      phone: DEMO_PARENT_PHONE,
      role: 'parent',
      instituteId,
      status: 'active',
      memberCode: parentCode,
      memberSeq: bp.seq,
      linkedStudentIds: [studentUid],
      enrolledBatchIds: [batch.batchId],
      authorizedTeacherIds: DEMO_AUTHORIZED_TEACHERS,
      notifyOnAbsence: true,
      notifyOnNotices: true,
      notifyOnFees: true,
      whatsappNotifications: true,
      smsNotifications: true,
      isTestAccount: false,
      isTestData: false,
    };

    const enrollment: Omit<Enrollment, 'createdAt' | 'updatedAt'> = {
      id: `test_dummy_enr_${idSlug}`,
      instituteId,
      batchId: batch.batchId,
      studentId: studentUid,
      studentName: `${bp.studentName} (${admissionId})`,
      parentId: parentUid,
      status: 'active',
      enrolledAt: bp.admissionDate,
      isTestAccount: false,
    };

    const paymentHistory: FeePaymentEntry[] = [];
    if (bp.paidAmount > 0) {
      if (bp.targetStatus === 'paid') {
        const firstHalf = Math.round(bp.paidAmount * 0.5);
        const secondHalf = bp.paidAmount - firstHalf;
        paymentHistory.push({
          id: `pay_${idSlug}_1`,
          amount: firstHalf,
          paidDate: bp.admissionDate,
          paymentMethod: bp.paymentMethod || 'upi',
          receiptNo: `${admissionId}-R1`,
          recordedBy: 'Office Desk',
          note: 'Admission Installment',
          isTestData: false,
        });
        paymentHistory.push({
          id: `pay_${idSlug}_2`,
          amount: secondHalf,
          paidDate: bp.paidDate || bp.dueDate,
          paymentMethod: bp.paymentMethod || 'upi',
          receiptNo: `${admissionId}-R2`,
          recordedBy: 'Office Desk',
          note: 'Final Tuition Settlement',
          isTestData: false,
        });
      } else {
        paymentHistory.push({
          id: `pay_${idSlug}_1`,
          amount: bp.paidAmount,
          paidDate: bp.paidDate || bp.admissionDate,
          paymentMethod: bp.paymentMethod || 'upi',
          receiptNo: `${admissionId}-R1`,
          recordedBy: 'Office Desk',
          note: 'Part Payment Installment 1',
          isTestData: false,
        });
      }
    }

    const latestReceipt =
      paymentHistory.length > 0
        ? paymentHistory[paymentHistory.length - 1].receiptNo
        : undefined;

    const fee: Omit<FeeRecord, 'createdAt' | 'updatedAt'> = {
      id: `test_dummy_fee_${idSlug}`,
      instituteId,
      studentId: studentUid,
      studentName: bp.studentName,
      studentCode: admissionId,
      studentPhone: DEMO_STUDENT_PHONE,
      batchId: batch.batchId,
      batchName: batch.batchName,
      course: bp.course,
      admissionDate: bp.admissionDate,
      parentId: parentUid,
      parentName: bp.parentName,
      parentRelationship: bp.relationship,
      parentPhone: DEMO_PARENT_PHONE,
      parentContactLabel: `${bp.parentName} (${bp.relationship})`,
      title: `${bp.course} — Tuition`,
      amount: bp.totalFee,
      paidAmount: bp.paidAmount,
      currencyCode: 'INR',
      dueDate: bp.dueDate,
      ...(bp.paidDate ? { paidDate: bp.paidDate } : {}),
      paymentMethod: bp.paymentMethod || 'upi',
      status: bp.targetStatus,
      ...(latestReceipt ? { receiptNo: latestReceipt } : {}),
      notes: `${admissionId} · ${batch.batchName}`,
      paymentHistory,
      isTestData: false,
    };

    students.push(studentProfile);
    parents.push(parentProfile);
    enrollments.push(enrollment);
    fees.push(fee);
  }

  return { students, parents, enrollments, fees };
}

export const buildThirtyTestStudentsDataset = buildDummyTestStudentsDataset;

export interface DemoAcademicSeedDataset {
  attendance: Array<Omit<AttendanceRecord, 'createdAt' | 'updatedAt'>>;
  exams: Array<Omit<ExamResult, 'createdAt' | 'updatedAt'>>;
  assessments: Array<Omit<PerformanceAssessment, 'createdAt' | 'updatedAt'>>;
}

function shiftIsoDate(baseIso: string, deltaDays: number): string {
  const ms = Date.parse(`${(baseIso || '').slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(ms)) return baseIso;
  return new Date(ms + deltaDays * 86400000).toISOString().slice(0, 10);
}

export function buildDemoAcademicAndAttendanceSeed(params: {
  instituteId: string;
  todayIso?: string;
}): DemoAcademicSeedDataset {
  const { instituteId, todayIso = new Date().toISOString().slice(0, 10) } = params;
  const attendance: Array<Omit<AttendanceRecord, 'createdAt' | 'updatedAt'>> = [];
  const exams: Array<Omit<ExamResult, 'createdAt' | 'updatedAt'>> = [];
  const assessments: Array<Omit<PerformanceAssessment, 'createdAt' | 'updatedAt'>> = [];

  const historicalOffsets = [-75, -62, -48, -34, -20, -10, -4];

  for (const bp of DUMMY_STUDENT_BLUEPRINTS) {
    const admissionId = formatAdmissionId(bp.seq);
    const idSlug = admissionId.toLowerCase();
    const studentUid = `test_dummy_${idSlug}`;
    const batch = resolveBatchDetails(bp.batchKey);
    const secondaryBatch =
      bp.batchKey === 'physics'
        ? resolveBatchDetails('math')
        : bp.batchKey === 'math'
          ? resolveBatchDetails('physics')
          : resolveBatchDetails('math');

    const latestScore = bp.examScores[2];
    const isBelowAvg = latestScore < 60;
    const isExcellent = latestScore >= 85;

    historicalOffsets.forEach((offset, idx) => {
      const sessionDate = shiftIsoDate(todayIso, offset);
      const pattern = (bp.seq + idx) % 10;
      let histStatus: AttendanceRecord['status'] = 'present';
      let histNote = 'Regular class session';

      if (isBelowAvg && (idx === 1 || idx === 4)) {
        histStatus = idx === 1 ? 'absent' : 'late';
        histNote = idx === 1 ? 'Uninformed absence (follow-up noted)' : 'Joined 15 mins after lecture start';
      } else if (pattern === 0) {
        histStatus = 'absent';
        histNote = 'Absent from scheduled lecture';
      } else if (pattern === 5) {
        histStatus = 'late';
        histNote = 'Arrived 10 mins late';
      } else if (pattern === 8) {
        histStatus = 'excused';
        histNote = 'Excused leave approved via parent request';
      }

      attendance.push({
        id: `test_att_${idSlug}_${idx + 1}`,
        instituteId,
        batchId: batch.batchId,
        studentId: studentUid,
        studentName: bp.studentName,
        sessionDate,
        status: histStatus,
        method: 'manual',
        markedBy: batch.teacherId,
        markedByName: batch.teacherName,
        notes: histNote,
      });
    });

    const todayNote =
      bp.todayAttendance === 'absent'
        ? 'Absent today — parent alert ready'
        : bp.todayAttendance === 'late'
          ? 'Arrived 12 mins late'
          : bp.todayAttendance === 'excused'
            ? 'Excused absence — medical leave note on file'
            : 'Present & active in class';

    attendance.push({
      id: `test_att_${idSlug}_today`,
      instituteId,
      batchId: batch.batchId,
      studentId: studentUid,
      studentName: bp.studentName,
      sessionDate: todayIso,
      status: bp.todayAttendance,
      method: 'manual',
      markedBy: batch.teacherId,
      markedByName: batch.teacherName,
      notes: todayNote,
    });

    const examDates = [
      shiftIsoDate(todayIso, -65),
      shiftIsoDate(todayIso, -35),
      shiftIsoDate(todayIso, -8),
    ];
    const examTitles = ['Unit Test 1', 'Mid-Term Evaluation', 'Monthly Mock Exam'];

    bp.examScores.forEach((score, idx) => {
      const grade =
        score >= 90
          ? 'A+'
          : score >= 80
            ? 'A'
            : score >= 70
              ? 'B+'
              : score >= 60
                ? 'B'
                : score >= 50
                  ? 'C+'
                  : score >= 40
                    ? 'C'
                    : 'D';
      const remark =
        score >= 85
          ? 'Excellent conceptual clarity and high numerical accuracy.'
          : score >= 65
            ? 'Steady average progress; regular practice will lift speed.'
            : 'Needs extra remedial doubt-clearing & guided worksheet revision.';
      exams.push({
        id: `test_exam_${idSlug}_${idx + 1}`,
        instituteId,
        batchId: batch.batchId,
        studentId: studentUid,
        studentName: bp.studentName,
        examTitle: examTitles[idx],
        subject: batch.subject,
        examDate: examDates[idx],
        score,
        maxScore: 100,
        grade,
        remarks: remark,
      });
    });

    const crossScore = Math.max(35, Math.min(96, latestScore - 4 + (bp.seq % 5)));
    const crossGrade =
      crossScore >= 90
        ? 'A+'
        : crossScore >= 80
          ? 'A'
          : crossScore >= 70
            ? 'B+'
            : crossScore >= 60
              ? 'B'
              : crossScore >= 50
                ? 'C+'
                : crossScore >= 40
                  ? 'C'
                  : 'D';

    exams.push({
      id: `test_exam_${idSlug}_sub2`,
      instituteId,
      batchId: batch.batchId,
      studentId: studentUid,
      studentName: bp.studentName,
      examTitle: 'Combined Foundation Assessment',
      subject: secondaryBatch.subject,
      examDate: shiftIsoDate(todayIso, -18),
      score: crossScore,
      maxScore: 100,
      grade: crossGrade,
      remarks:
        crossScore >= 85
          ? 'Strong cross-subject analytical problem solving.'
          : crossScore >= 65
            ? 'Satisfactory grip; revise key derivations before final mock.'
            : 'Requires weekly doubt-clinic support on fundamentals.',
    });

    const conceptMastery = Math.max(40, Math.min(98, latestScore + 2));
    const studyRegularity =
      bp.todayAttendance === 'present'
        ? Math.max(48, Math.min(96, latestScore + 3))
        : bp.todayAttendance === 'absent'
          ? Math.max(38, latestScore - 6)
          : Math.max(45, latestScore - 2);
    const classParticipation = Math.max(42, Math.min(95, Math.round((latestScore + 72) / 2)));
    const overallGrade = isExcellent
      ? 'A+'
      : latestScore >= 75
        ? 'A'
        : latestScore >= 65
          ? 'B+'
          : latestScore >= 50
            ? 'C+'
            : 'C';
    const assessRemarks = isExcellent
      ? 'Top performer: strong problem-solving speed and 90%+ mock accuracy.'
      : isBelowAvg
        ? 'Below average tier: scheduled for weekly remedial practice and parent check-in.'
        : 'Consistent average tier: regular homework submission; target +10% in next test.';

    assessments.push({
      id: `test_assess_${idSlug}`,
      instituteId,
      studentId: studentUid,
      studentName: bp.studentName,
      batchId: batch.batchId,
      subject: batch.subject,
      term: 'Term 2 · 2026',
      conceptMastery,
      studyRegularity,
      testAccuracy: latestScore,
      classParticipation,
      overallGrade,
      remarks: assessRemarks,
      assessedBy: batch.teacherId,
      assessedByName: batch.teacherName,
    });
  }

  return { attendance, exams, assessments };
}

export function buildDemoProgressReminders(params: {
  instituteId: string;
  ownerUid: string;
  ownerName?: string;
  todayIso?: string;
  nowIso?: string;
}): ProgressReminder[] {
  const {
    instituteId,
    ownerUid,
    ownerName = 'Aditya Kamble',
    todayIso = DEMO_INITIAL_DATE,
    nowIso = `${DEMO_INITIAL_DATE}T08:00:00.000Z`,
  } = params;

  const yearNum = Number(todayIso.slice(0, 4)) || 2026;
  const monthIdx0 = Math.max(0, (Number(todayIso.slice(5, 7)) || 12) - 1);
  const monthEndIso = getEndOfMonthIso(yearNum, monthIdx0);

  const blueprintSchedules: Record<
    number,
    {
      titleSuffix: string;
      reminderDate: string;
      recurrence: ProgressReminder['recurrence'];
      status: ProgressReminder['status'];
      notes: string;
      lastSharedAt?: string;
      lastTriggeredDate?: string;
    }
  > = {
    1: {
      titleSuffix: 'Progress review due today',
      reminderDate: todayIso,
      recurrence: 'monthly',
      status: 'scheduled',
      notes: 'Download monthly Physics progress PDF and share appreciation summary with Rajesh Deshmukh.',
    },
    2: {
      titleSuffix: 'Progress report ready',
      reminderDate: todayIso,
      recurrence: 'month_end',
      status: 'scheduled',
      notes: 'Calculus & Mathematics monthly report ready to share with Sunita Kulkarni.',
    },
    3: {
      titleSuffix: 'Monthly progress reminder',
      reminderDate: todayIso,
      recurrence: 'monthly',
      status: 'scheduled',
      notes: 'Chemistry unit score 79% & late-arrival check-in with Milind Joshi.',
    },
    4: {
      titleSuffix: 'Progress report ready',
      reminderDate: shiftIsoDate(todayIso, 2),
      recurrence: 'monthly',
      status: 'scheduled',
      notes: 'Share top-rank Applied Physics scorecard (95%) with Prakash Nair.',
    },
    5: {
      titleSuffix: 'Progress report pending',
      reminderDate: todayIso,
      recurrence: 'monthly',
      status: 'scheduled',
      notes: 'Pending review: share Mathematics attendance & Mid-Term progress with Manoj Agarwal.',
    },
    6: {
      titleSuffix: 'Monthly progress reminder',
      reminderDate: shiftIsoDate(todayIso, 3),
      recurrence: 'monthly',
      status: 'scheduled',
      notes: 'Chemistry cohort monthly evaluation scheduled with Deepak Bansal.',
    },
    7: {
      titleSuffix: 'Progress report pending',
      reminderDate: shiftIsoDate(todayIso, -1),
      recurrence: 'none',
      status: 'scheduled',
      notes: 'Remedial Physics support review pending with Kavita Malhotra.',
    },
    8: {
      titleSuffix: 'Progress review due today',
      reminderDate: todayIso,
      recurrence: 'monthly',
      status: 'scheduled',
      notes: 'Attendance & Calculus progress update due today with Seema Verma.',
    },
    9: {
      titleSuffix: 'Progress report pending (Needs Support)',
      reminderDate: shiftIsoDate(todayIso, -2),
      recurrence: 'none',
      status: 'scheduled',
      notes: 'Urgent parent review needed: Physics score 48% & absence follow-up with Sanjay Pawar.',
    },
    10: {
      titleSuffix: 'Progress report pending',
      reminderDate: todayIso,
      recurrence: 'none',
      status: 'scheduled',
      notes: 'Mathematics foundation remedial update ready for Prakash Bhosale.',
    },
    11: {
      titleSuffix: 'Monthly progress reminder',
      reminderDate: monthEndIso,
      recurrence: 'month_end',
      status: 'scheduled',
      notes: 'Month-end Chemistry progress summary for Ramesh Mishra.',
    },
    12: {
      titleSuffix: 'Progress report ready',
      reminderDate: shiftIsoDate(todayIso, 1),
      recurrence: 'monthly',
      status: 'scheduled',
      notes: 'Strong 90% Physics score update for Anjali Deshpande.',
    },
  };

  const rohanReminder: ProgressReminder = {
    id: 'demo_rem_rohan',
    instituteId,
    studentId: TEST_IDS.studentRohan,
    studentName: 'Rohan Joshi',
    studentCode: 'ACC2026013',
    batchId: TEST_IDS.batchPhysics,
    batchName: 'Applied Physics - Cohort Alpha',
    parentId: TEST_IDS.parentRohan,
    parentName: 'Mahesh Joshi',
    parentPhone: TEST_PHONES.parentRohan,
    studentPhone: TEST_PHONES.studentRohan,
    title: 'Rohan Joshi – Progress report ready',
    reminderDate: todayIso,
    recurrence: 'monthly',
    status: 'scheduled',
    notes: 'Combined Physics (91%) & Calculus (85%) progress report ready to share with Mahesh Joshi.',
    createdBy: ownerUid,
    createdByName: ownerName,
    isTestData: false,
    createdAt: nowIso,
  };

  const dummyReminders: ProgressReminder[] = DUMMY_STUDENT_BLUEPRINTS.map((bp) => {
    const admissionId = formatAdmissionId(bp.seq);
    const idSlug = admissionId.toLowerCase();
    const studentUid = `test_dummy_${idSlug}`;
    const parentUid = `test_dummy_par_${idSlug}`;
    const batch = resolveBatchDetails(bp.batchKey);
    const cfg = blueprintSchedules[bp.seq];
    return {
      id: `demo_rem_${idSlug}`,
      instituteId,
      studentId: studentUid,
      studentName: bp.studentName,
      studentCode: admissionId,
      batchId: batch.batchId,
      batchName: batch.batchName,
      parentId: parentUid,
      parentName: bp.parentName,
      parentPhone: DEMO_PARENT_PHONE,
      studentPhone: DEMO_STUDENT_PHONE,
      title: `${bp.studentName} – ${cfg.titleSuffix}`,
      reminderDate: cfg.reminderDate,
      recurrence: cfg.recurrence,
      status: cfg.status,
      notes: cfg.notes,
      ...(cfg.lastSharedAt ? { lastSharedAt: cfg.lastSharedAt } : {}),
      ...(cfg.lastTriggeredDate ? { lastTriggeredDate: cfg.lastTriggeredDate } : {}),
      createdBy: ownerUid,
      createdByName: ownerName,
      isTestData: false,
      createdAt: nowIso,
    };
  });

  return [rohanReminder, ...dummyReminders];
}

export interface DummyStudentsUpsertPlan {
  usersToCreate: UserProfile[];
  usersToUpdate: UserProfile[];
  enrollmentsToCreate: Array<Omit<Enrollment, 'createdAt' | 'updatedAt'>>;
  feesToCreate: Array<Omit<FeeRecord, 'createdAt' | 'updatedAt'>>;
  feesToUpdate: Array<Omit<FeeRecord, 'createdAt' | 'updatedAt'>>;
  skippedExistingNonTest: string[];
  alreadyExistingCount: number;
}

export type ThirtyStudentsUpsertPlan = DummyStudentsUpsertPlan;

export function planDummyTestStudentsUpserts(params: {
  existingUsers: UserProfile[];
  existingEnrollments: Enrollment[];
  existingFees: FeeRecord[];
  instituteId: string;
}): DummyStudentsUpsertPlan {
  const { existingUsers, existingEnrollments, existingFees, instituteId } = params;
  const dataset = buildDummyTestStudentsDataset({ instituteId });

  const usersToCreate: UserProfile[] = [];
  const usersToUpdate: UserProfile[] = [];
  const enrollmentsToCreate: Array<Omit<Enrollment, 'createdAt' | 'updatedAt'>> = [];
  const feesToCreate: Array<Omit<FeeRecord, 'createdAt' | 'updatedAt'>> = [];
  const feesToUpdate: Array<Omit<FeeRecord, 'createdAt' | 'updatedAt'>> = [];
  const skippedExistingNonTest: string[] = [];
  let alreadyExistingCount = 0;

  const existingUserById = new Map(existingUsers.map((u) => [u.uid, u]));
  const existingAdmissionIds = new Set(
    existingUsers
      .map((u) => (u.admissionId || u.rollNumber || '').toUpperCase())
      .filter(Boolean)
  );
  const existingEnrollmentIds = new Set(existingEnrollments.map((e) => e.id));
  const existingFeeById = new Map(existingFees.map((f) => [f.id, f]));
  const seededStudentUids = new Set(dataset.students.map((s) => s.uid));
  const seededParentUids = new Set(dataset.parents.map((p) => p.uid));

  for (const stu of dataset.students) {
    const targetAdmission = (stu.admissionId || '').toUpperCase();
    const matchedNonTest = existingUsers.find(
      (u) =>
        !u.isTestAccount &&
        !u.isTestData &&
        !seededStudentUids.has(u.uid) &&
        !u.uid.startsWith('test_') &&
        (u.uid === stu.uid ||
          (targetAdmission &&
            (u.admissionId || u.rollNumber || '').toUpperCase() === targetAdmission))
    );
    if (matchedNonTest) {
      skippedExistingNonTest.push(`Student ${matchedNonTest.displayName}`);
      continue;
    }

    const existingStu = existingUserById.get(stu.uid);
    if (existingStu) {
      const needsSync =
        Boolean(existingStu.isTestAccount || existingStu.isTestData || existingStu.testLabel) ||
        existingStu.admissionId !== stu.admissionId ||
        existingStu.phone !== DEMO_STUDENT_PHONE ||
        existingStu.parentPhone !== DEMO_PARENT_PHONE ||
        existingStu.displayName !== stu.displayName ||
        (existingStu.authorizedTeacherIds || []).length < DEMO_AUTHORIZED_TEACHERS.length;

      if (needsSync) {
        const cleaned = { ...existingStu };
        delete cleaned.testLabel;
        usersToUpdate.push({
          ...cleaned,
          displayName: stu.displayName,
          admissionId: stu.admissionId,
          admissionSeq: stu.admissionSeq,
          memberCode: stu.admissionId,
          memberSeq: stu.admissionSeq,
          rollNumber: stu.admissionId,
          phone: DEMO_STUDENT_PHONE,
          parentPhone: DEMO_PARENT_PHONE,
          authorizedTeacherIds: DEMO_AUTHORIZED_TEACHERS,
          whatsappNotifications: true,
          smsNotifications: true,
          isTestAccount: false,
          isTestData: false,
        });
      } else {
        alreadyExistingCount += 1;
      }
    } else if (targetAdmission && existingAdmissionIds.has(targetAdmission)) {
      alreadyExistingCount += 1;
    } else {
      usersToCreate.push(stu);
    }
  }

  for (const par of dataset.parents) {
    const matchedNonTest = existingUsers.find(
      (u) =>
        !u.isTestAccount &&
        !u.isTestData &&
        !seededParentUids.has(u.uid) &&
        !u.uid.startsWith('test_') &&
        u.uid === par.uid
    );
    if (matchedNonTest) {
      skippedExistingNonTest.push(`Parent ${matchedNonTest.displayName}`);
      continue;
    }

    const existingPar = existingUserById.get(par.uid);
    if (existingPar) {
      if (
        Boolean(existingPar.isTestAccount || existingPar.isTestData || existingPar.testLabel) ||
        existingPar.phone !== DEMO_PARENT_PHONE ||
        existingPar.relationship !== par.relationship ||
        existingPar.displayName !== par.displayName ||
        !existingPar.memberCode ||
        (existingPar.authorizedTeacherIds || []).length < DEMO_AUTHORIZED_TEACHERS.length
      ) {
        const cleaned = { ...existingPar };
        delete cleaned.testLabel;
        usersToUpdate.push({
          ...cleaned,
          displayName: par.displayName,
          email: par.email,
          memberCode: par.memberCode,
          memberSeq: par.memberSeq,
          relationship: par.relationship,
          phone: DEMO_PARENT_PHONE,
          authorizedTeacherIds: DEMO_AUTHORIZED_TEACHERS,
          whatsappNotifications: true,
          smsNotifications: true,
          isTestAccount: false,
          isTestData: false,
        });
      } else {
        alreadyExistingCount += 1;
      }
    } else {
      usersToCreate.push(par);
    }
  }

  for (const enr of dataset.enrollments) {
    if (existingEnrollmentIds.has(enr.id)) {
      alreadyExistingCount += 1;
    } else {
      enrollmentsToCreate.push(enr);
    }
  }

  for (const fee of dataset.fees) {
    const existingFee = existingFeeById.get(fee.id);
    if (existingFee) {
      if (
        Boolean(existingFee.isTestData || existingFee.testLabel) ||
        existingFee.parentPhone !== DEMO_PARENT_PHONE ||
        existingFee.parentRelationship !== fee.parentRelationship ||
        existingFee.parentContactLabel !== fee.parentContactLabel ||
        String(existingFee.notes || '').includes('DEMO DATA')
      ) {
        const cleaned = { ...existingFee };
        delete cleaned.testLabel;
        feesToUpdate.push({
          ...cleaned,
          parentName: fee.parentName,
          parentRelationship: fee.parentRelationship,
          parentPhone: DEMO_PARENT_PHONE,
          parentContactLabel: fee.parentContactLabel,
          notes: fee.notes,
          isTestData: false,
        });
      } else {
        alreadyExistingCount += 1;
      }
    } else {
      feesToCreate.push(fee);
    }
  }

  return {
    usersToCreate,
    usersToUpdate,
    enrollmentsToCreate,
    feesToCreate,
    feesToUpdate,
    skippedExistingNonTest,
    alreadyExistingCount,
  };
}

export const planThirtyTestStudentsUpserts = planDummyTestStudentsUpserts;
