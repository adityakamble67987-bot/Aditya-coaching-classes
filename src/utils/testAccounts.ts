import type {
  Batch,
  Enrollment,
  FeeRecord,
  Institute,
  RoleInvite,
  TimetableSlot,
  UserProfile,
} from '../types/meridian';

export const TEST_ACCOUNT_BADGE = '';

export const TEST_IDS = {
  studentRohan: 'test_stu_rohan_joshi',
  parentRohan: 'test_par_rohan_joshi',
  teacherAmit: 'test_tch_amit_sharma',
  teacherPriya: 'test_tch_priya_patil',
  teacherRahul: 'test_tch_rahul_verma',
  batchPhysics: 'test_batch_applied_physics_alpha',
  batchMath: 'test_batch_mathematics_beta',
  batchChemistry: 'test_batch_chemistry_gamma',
  enrollmentRohanPhysics: 'test_enr_rohan_physics',
  timetablePhysics: 'test_slot_physics_alpha',
  feeRohanPhysics: 'test_fee_rohan_physics_1',
} as const;

export const TEST_PHONES = {
  studentRohan: '7840949945',
  parentRohan: '9579098734',
  teacherAmit: '9822011101',
  teacherPriya: '9822011102',
  teacherRahul: '9822011103',
} as const;

export function normalizeInviteId(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
}

function normalizePhoneTen(phone?: string): string {
  if (!phone) return '';
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return digits;
}

export interface TestSeedDataset {
  users: UserProfile[];
  invites: Array<Omit<RoleInvite, 'createdAt' | 'updatedAt'>>;
  batches: Array<Omit<Batch, 'createdAt' | 'updatedAt'>>;
  enrollments: Array<Omit<Enrollment, 'createdAt' | 'updatedAt'>>;
  timetable: Array<Omit<TimetableSlot, 'createdAt' | 'updatedAt'>>;
  fees: Array<Omit<FeeRecord, 'createdAt' | 'updatedAt'>>;
}

export function buildTestAccountsDataset(params: {
  ownerUid: string;
  instituteId: string;
}): TestSeedDataset {
  const { ownerUid, instituteId } = params;

  const batches: Array<Omit<Batch, 'createdAt' | 'updatedAt'>> = [
    {
      id: TEST_IDS.batchPhysics,
      instituteId,
      name: 'Applied Physics - Cohort Alpha',
      subject: 'Physics',
      schedule: 'Mon / Wed / Fri · 5:00 PM',
      room: 'Physics Lab A',
      teacherId: TEST_IDS.teacherPriya,
      teacherName: 'Priya Patil',
      monthlyFee: 3200,
      capacity: 40,
      status: 'active',
      isTestAccount: false,
    },
    {
      id: TEST_IDS.batchMath,
      instituteId,
      name: 'Mathematics - Cohort Beta',
      subject: 'Mathematics',
      schedule: 'Tue / Thu / Sat · 4:00 PM',
      room: 'Hall B',
      teacherId: TEST_IDS.teacherAmit,
      teacherName: 'Amit Sharma',
      monthlyFee: 3000,
      capacity: 40,
      status: 'active',
      isTestAccount: false,
    },
    {
      id: TEST_IDS.batchChemistry,
      instituteId,
      name: 'Chemistry - Cohort Gamma',
      subject: 'Chemistry',
      schedule: 'Mon / Wed / Fri · 6:30 PM',
      room: 'Chemistry Lab C',
      teacherId: TEST_IDS.teacherRahul,
      teacherName: 'Rahul Verma',
      monthlyFee: 3000,
      capacity: 40,
      status: 'active',
      isTestAccount: false,
    },
  ];

  const users: UserProfile[] = [
    {
      uid: TEST_IDS.teacherAmit,
      email: 'amit.sharma@adityacoaching.in',
      displayName: 'Amit Sharma',
      phone: TEST_PHONES.teacherAmit,
      role: 'teacher',
      instituteId,
      status: 'active',
      memberCode: 'TCH2026001',
      memberSeq: 1,
      subjects: ['Mathematics'],
      assignedBatchIds: [TEST_IDS.batchMath],
      notifyOnAbsence: true,
      notifyOnNotices: true,
      notifyOnFees: true,
      whatsappNotifications: true,
      smsNotifications: true,
      isTestAccount: false,
      isTestData: false,
    },
    {
      uid: TEST_IDS.teacherPriya,
      email: 'priya.patil@adityacoaching.in',
      displayName: 'Priya Patil',
      phone: TEST_PHONES.teacherPriya,
      role: 'teacher',
      instituteId,
      status: 'active',
      memberCode: 'TCH2026002',
      memberSeq: 2,
      subjects: ['Physics'],
      assignedBatchIds: [TEST_IDS.batchPhysics],
      notifyOnAbsence: true,
      notifyOnNotices: true,
      notifyOnFees: true,
      whatsappNotifications: true,
      smsNotifications: true,
      isTestAccount: false,
      isTestData: false,
    },
    {
      uid: TEST_IDS.teacherRahul,
      email: 'rahul.verma@adityacoaching.in',
      displayName: 'Rahul Verma',
      phone: TEST_PHONES.teacherRahul,
      role: 'teacher',
      instituteId,
      status: 'active',
      memberCode: 'TCH2026003',
      memberSeq: 3,
      subjects: ['Chemistry'],
      assignedBatchIds: [TEST_IDS.batchChemistry],
      notifyOnAbsence: true,
      notifyOnNotices: true,
      notifyOnFees: true,
      whatsappNotifications: true,
      smsNotifications: true,
      isTestAccount: false,
      isTestData: false,
    },
    {
      uid: TEST_IDS.studentRohan,
      email: 'acc2026013@student.adityacoaching.in',
      displayName: 'Rohan Joshi',
      phone: TEST_PHONES.studentRohan,
      parentPhone: TEST_PHONES.parentRohan,
      parentEmail: 'par2026013@parent.adityacoaching.in',
      role: 'student',
      instituteId,
      status: 'active',
      admissionId: 'ACC2026013',
      admissionSeq: 13,
      memberCode: 'ACC2026013',
      memberSeq: 13,
      rollNumber: 'ACC2026013',
      course: 'Class 12 Applied Physics (JEE/NEET)',
      admissionDate: '2026-12-01',
      enrolledBatchIds: [TEST_IDS.batchPhysics],
      authorizedTeacherIds: [
        TEST_IDS.teacherPriya,
        TEST_IDS.teacherAmit,
        TEST_IDS.teacherRahul,
      ],
      notifyOnAbsence: true,
      notifyOnNotices: true,
      notifyOnFees: true,
      whatsappNotifications: true,
      smsNotifications: true,
      isTestAccount: false,
      isTestData: false,
    },
    {
      uid: TEST_IDS.parentRohan,
      email: 'par2026013@parent.adityacoaching.in',
      displayName: 'Mahesh Joshi',
      relationship: 'Father',
      phone: TEST_PHONES.parentRohan,
      role: 'parent',
      instituteId,
      status: 'active',
      memberCode: 'PAR2026013',
      memberSeq: 13,
      linkedStudentIds: [TEST_IDS.studentRohan],
      enrolledBatchIds: [TEST_IDS.batchPhysics],
      authorizedTeacherIds: [
        TEST_IDS.teacherPriya,
        TEST_IDS.teacherAmit,
        TEST_IDS.teacherRahul,
      ],
      notifyOnAbsence: true,
      notifyOnNotices: true,
      notifyOnFees: true,
      whatsappNotifications: true,
      smsNotifications: true,
      isTestAccount: false,
      isTestData: false,
    },
  ];

  const invites: Array<Omit<RoleInvite, 'createdAt' | 'updatedAt'>> = [
    {
      id: normalizeInviteId('amit.sharma@adityacoaching.in'),
      email: 'amit.sharma@adityacoaching.in',
      displayName: 'Amit Sharma',
      phone: TEST_PHONES.teacherAmit,
      role: 'teacher',
      instituteId,
      batchIds: [TEST_IDS.batchMath],
      subjects: ['Mathematics'],
      memberCode: 'TCH2026001',
      memberSeq: 1,
      preCreatedUserId: TEST_IDS.teacherAmit,
      claimed: false,
      invitationStatus: 'pending',
      isTestAccount: false,
      createdBy: ownerUid,
    },
    {
      id: normalizeInviteId('priya.patil@adityacoaching.in'),
      email: 'priya.patil@adityacoaching.in',
      displayName: 'Priya Patil',
      phone: TEST_PHONES.teacherPriya,
      role: 'teacher',
      instituteId,
      batchIds: [TEST_IDS.batchPhysics],
      subjects: ['Physics'],
      memberCode: 'TCH2026002',
      memberSeq: 2,
      preCreatedUserId: TEST_IDS.teacherPriya,
      claimed: false,
      invitationStatus: 'pending',
      isTestAccount: false,
      createdBy: ownerUid,
    },
    {
      id: normalizeInviteId('rahul.verma@adityacoaching.in'),
      email: 'rahul.verma@adityacoaching.in',
      displayName: 'Rahul Verma',
      phone: TEST_PHONES.teacherRahul,
      role: 'teacher',
      instituteId,
      batchIds: [TEST_IDS.batchChemistry],
      subjects: ['Chemistry'],
      memberCode: 'TCH2026003',
      memberSeq: 3,
      preCreatedUserId: TEST_IDS.teacherRahul,
      claimed: false,
      invitationStatus: 'pending',
      isTestAccount: false,
      createdBy: ownerUid,
    },
    {
      id: normalizeInviteId('acc2026013@student.adityacoaching.in'),
      email: 'acc2026013@student.adityacoaching.in',
      displayName: 'Rohan Joshi',
      phone: TEST_PHONES.studentRohan,
      role: 'student',
      instituteId,
      batchIds: [TEST_IDS.batchPhysics],
      rollNumber: 'ACC2026013',
      admissionId: 'ACC2026013',
      memberCode: 'ACC2026013',
      memberSeq: 13,
      preCreatedUserId: TEST_IDS.studentRohan,
      claimed: false,
      invitationStatus: 'pending',
      isTestAccount: false,
      createdBy: ownerUid,
    },
    {
      id: normalizeInviteId('par2026013@parent.adityacoaching.in'),
      email: 'par2026013@parent.adityacoaching.in',
      displayName: 'Mahesh Joshi',
      phone: TEST_PHONES.parentRohan,
      role: 'parent',
      instituteId,
      linkedStudentIds: [TEST_IDS.studentRohan],
      batchIds: [TEST_IDS.batchPhysics],
      memberCode: 'PAR2026013',
      memberSeq: 13,
      preCreatedUserId: TEST_IDS.parentRohan,
      claimed: false,
      invitationStatus: 'pending',
      isTestAccount: false,
      createdBy: ownerUid,
    },
  ];

  const enrollments: Array<Omit<Enrollment, 'createdAt' | 'updatedAt'>> = [
    {
      id: TEST_IDS.enrollmentRohanPhysics,
      instituteId,
      batchId: TEST_IDS.batchPhysics,
      studentId: TEST_IDS.studentRohan,
      studentName: 'Rohan Joshi',
      parentId: TEST_IDS.parentRohan,
      status: 'active',
      enrolledAt: '2026-12-01',
      isTestAccount: false,
    },
  ];

  const timetable: Array<Omit<TimetableSlot, 'createdAt' | 'updatedAt'>> = [
    {
      id: TEST_IDS.timetablePhysics,
      instituteId,
      batchId: TEST_IDS.batchPhysics,
      subject: 'Physics',
      dayOfWeek: 'Monday',
      timeRange: '5:00 PM - 6:30 PM',
      room: 'Physics Lab A',
      teacherId: TEST_IDS.teacherPriya,
      teacherName: 'Priya Patil',
    },
  ];

  const fees: Array<Omit<FeeRecord, 'createdAt' | 'updatedAt'>> = [
    {
      id: TEST_IDS.feeRohanPhysics,
      instituteId,
      studentId: TEST_IDS.studentRohan,
      studentName: 'Rohan Joshi',
      studentCode: 'ACC2026013',
      studentPhone: TEST_PHONES.studentRohan,
      batchId: TEST_IDS.batchPhysics,
      batchName: 'Applied Physics - Cohort Alpha',
      course: 'Class 12 Applied Physics (JEE/NEET)',
      admissionDate: '2026-12-01',
      parentId: TEST_IDS.parentRohan,
      parentName: 'Mahesh Joshi',
      parentRelationship: 'Father',
      parentPhone: TEST_PHONES.parentRohan,
      parentContactLabel: 'Mahesh Joshi (Father)',
      title: 'December Physics Cohort Fee',
      amount: 3200,
      paidAmount: 0,
      currencyCode: 'INR',
      dueDate: '2026-12-25',
      paymentMethod: 'upi',
      status: 'pending',
      paymentHistory: [],
      isTestData: false,
    },
  ];

  return {
    users,
    invites,
    batches,
    enrollments,
    timetable,
    fees,
  };
}

export interface TestUpsertPlan {
  usersToCreate: UserProfile[];
  usersToUpdate: UserProfile[];
  invitesToCreate: Array<Omit<RoleInvite, 'createdAt' | 'updatedAt'>>;
  batchesToCreate: Array<Omit<Batch, 'createdAt' | 'updatedAt'>>;
  enrollmentsToCreate: Array<Omit<Enrollment, 'createdAt' | 'updatedAt'>>;
  timetableToCreate: Array<Omit<TimetableSlot, 'createdAt' | 'updatedAt'>>;
  skippedExistingNonTest: string[];
  alreadySyncedIds: string[];
}

export function planTestAccountUpserts(params: {
  existingUsers: UserProfile[];
  existingInvites: RoleInvite[];
  existingBatches: Batch[];
  existingEnrollments: Enrollment[];
  existingTimetable?: TimetableSlot[];
  ownerUid: string;
  instituteId: string;
}): TestUpsertPlan {
  const {
    existingUsers,
    existingInvites,
    existingBatches,
    existingEnrollments,
    existingTimetable = [],
    ownerUid,
    instituteId,
  } = params;

  const seed = buildTestAccountsDataset({ ownerUid, instituteId });

  const usersToCreate: UserProfile[] = [];
  const usersToUpdate: UserProfile[] = [];
  const invitesToCreate: Array<Omit<RoleInvite, 'createdAt' | 'updatedAt'>> = [];
  const batchesToCreate: Array<Omit<Batch, 'createdAt' | 'updatedAt'>> = [];
  const enrollmentsToCreate: Array<Omit<Enrollment, 'createdAt' | 'updatedAt'>> = [];
  const timetableToCreate: Array<Omit<TimetableSlot, 'createdAt' | 'updatedAt'>> = [];
  const skippedExistingNonTest: string[] = [];
  const alreadySyncedIds: string[] = [];

  const seedUserIds = new Set(seed.users.map((u) => u.uid));

  for (const candidate of seed.users) {
    const candidatePhone = normalizePhoneTen(candidate.phone);
    const matched = existingUsers.find(
      (u) =>
        u.uid === candidate.uid ||
        (u.email && u.email.toLowerCase() === candidate.email.toLowerCase()) ||
        (u.displayName.trim().toLowerCase() === candidate.displayName.trim().toLowerCase() &&
          u.role === candidate.role) ||
        (candidatePhone &&
          u.role === candidate.role &&
          !u.isTestData &&
          !u.uid.startsWith('test_stu_db_') &&
          !u.uid.startsWith('test_par_db_') &&
          normalizePhoneTen(u.phone) === candidatePhone)
    );

    if (matched) {
      const isSeedOrLegacyRecord =
        seedUserIds.has(matched.uid) ||
        Boolean(matched.isTestAccount || matched.isTestData || matched.testLabel) ||
        matched.admissionId === 'ACC-TEST-101' ||
        matched.displayName === 'Rohan Joshi Parent';

      if (isSeedOrLegacyRecord) {
        const needsLinkRepair =
          (candidate.role === 'parent' &&
            (!(matched.linkedStudentIds || []).includes(TEST_IDS.studentRohan) ||
              !matched.relationship ||
              !(matched.authorizedTeacherIds || []).includes(TEST_IDS.teacherPriya) ||
              !matched.memberCode)) ||
          (candidate.role === 'student' &&
            (!(matched.enrolledBatchIds || []).includes(TEST_IDS.batchPhysics) ||
              !(matched.authorizedTeacherIds || []).includes(TEST_IDS.teacherAmit) ||
              matched.admissionId === 'ACC-TEST-101')) ||
          (candidatePhone && normalizePhoneTen(matched.phone) !== candidatePhone) ||
          (candidate.role === 'student' &&
            candidate.parentPhone &&
            normalizePhoneTen(matched.parentPhone) !== normalizePhoneTen(candidate.parentPhone)) ||
          Boolean(matched.isTestAccount || matched.isTestData || matched.testLabel);
        if (needsLinkRepair) {
          usersToUpdate.push({
            ...matched,
            ...candidate,
            uid: matched.uid,
          });
        } else {
          alreadySyncedIds.push(matched.uid);
        }
      } else {
        skippedExistingNonTest.push(`${matched.displayName} (${matched.role})`);
      }
    } else {
      usersToCreate.push(candidate);
    }
  }

  for (const inv of seed.invites) {
    const matched = existingInvites.find(
      (i) => i.id === inv.id || i.email.toLowerCase() === inv.email.toLowerCase()
    );
    if (matched) {
      alreadySyncedIds.push(matched.id);
    } else {
      invitesToCreate.push(inv);
    }
  }

  for (const b of seed.batches) {
    const matched = existingBatches.find(
      (ex) =>
        ex.id === b.id ||
        ex.name.trim().toLowerCase() === b.name.trim().toLowerCase()
    );
    if (matched) {
      alreadySyncedIds.push(matched.id);
    } else {
      batchesToCreate.push(b);
    }
  }

  for (const enr of seed.enrollments) {
    const matched = existingEnrollments.find(
      (ex) =>
        ex.id === enr.id ||
        (ex.batchId === enr.batchId && ex.studentId === enr.studentId)
    );
    if (matched) {
      alreadySyncedIds.push(matched.id);
    } else {
      enrollmentsToCreate.push(enr);
    }
  }

  for (const slot of seed.timetable) {
    const matched = existingTimetable.find((s) => s.id === slot.id);
    if (!matched) {
      timetableToCreate.push(slot);
    }
  }

  return {
    usersToCreate,
    usersToUpdate,
    invitesToCreate,
    batchesToCreate,
    enrollmentsToCreate,
    timetableToCreate,
    skippedExistingNonTest,
    alreadySyncedIds,
  };
}

export function buildSandboxOwnerProfile(institute?: Institute): UserProfile {
  return {
    uid: 'test_owner_director',
    email: institute?.ownerEmail || '2018adityakamble@gmail.com',
    displayName: 'Aditya Kamble (Owner)',
    phone: institute?.phone || '9822000001',
    role: 'owner',
    instituteId: institute?.id || 'aditya_coaching',
    status: 'active',
    notifyOnAbsence: true,
    notifyOnNotices: true,
    notifyOnFees: true,
    whatsappNotifications: true,
    isTestAccount: false,
    isTestData: false,
  };
}
