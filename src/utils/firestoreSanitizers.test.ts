import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ASSESSMENT_ALLOWED_KEYS,
  ATTENDANCE_ALLOWED_KEYS,
  ENROLLMENT_ALLOWED_KEYS,
  EXAM_RESULT_ALLOWED_KEYS,
  FEE_ALLOWED_KEYS,
  USER_ALLOWED_KEYS,
  hasLegacyKeysOutsideAllowlist,
  needsUserSchemaRepair,
  sanitizeCollectionWritePayload,
  sanitizeFeeDocPayload,
  sanitizeUserDocPayload,
  sanitizeUserPatch,
} from './firestoreSanitizers';
import {
  buildDemoAcademicAndAttendanceSeed,
  buildDummyTestStudentsDataset,
} from './testStudentDatabase';
import { buildTestAccountsDataset } from './testAccounts';

const blueprint = JSON.parse(
  fs.readFileSync(new URL('../../firebase-blueprint.json', import.meta.url), 'utf8')
) as {
  entities: Record<string, { properties: Record<string, unknown>; required?: string[] }>;
};

test('sanitizeFeeDocPayload strips legacy keys, timestamps, and sanitizes paymentHistory items', () => {
  const dirtyFee: Record<string, unknown> = {
    id: 'test_dummy_fee_acc2026001',
    studentId: 'test_dummy_acc2026001',
    batchId: 'test_batch_applied_physics_alpha',
    batchName: 'Applied Physics - Cohort Alpha',
    title: 'Class 12 Physics & JEE — Tuition',
    amount: 32000,
    paidAmount: 16000,
    dueDate: '2026-12-10',
    status: 'partial',
    studentPhone: '7840949945',
    parentPhone: '9579098734',
    paymentMethod: 'invalid_gateway',
    legacyFieldFromOldVersion: 'should_be_stripped',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-02T00:00:00Z',
    paymentHistory: [
      {
        id: 'pay_1',
        amount: 16000,
        paidDate: '2026-11-01',
        paymentMethod: 'upi',
        receiptNo: 'ACC2026001-R1',
        isTestData: true,
        strayPaymentField: 'drop_me',
      },
    ],
  };

  const clean = sanitizeCollectionWritePayload('fees', dirtyFee);
  assert.equal('legacyFieldFromOldVersion' in clean, false);
  assert.equal('createdAt' in clean, false);
  assert.equal('updatedAt' in clean, false);
  assert.equal('paymentMethod' in clean, false);
  assert.equal(clean.studentPhone, '7840949945');
  assert.equal(clean.parentPhone, '9579098734');
  const hist = clean.paymentHistory as Array<Record<string, unknown>>;
  assert.equal(hist.length, 1);
  assert.equal('strayPaymentField' in hist[0], false);
  assert.equal(hist[0].isTestData, true);
  assert.equal(hasLegacyKeysOutsideAllowlist(clean, FEE_ALLOWED_KEYS), false);

  const repairedMinimal = sanitizeFeeDocPayload({
    id: 'fee_legacy',
    studentId: 'stu_1',
    batchId: 'batch_1',
    amount: 5000,
  });
  assert.equal(repairedMinimal.batchName, 'Batch');
  assert.equal(repairedMinimal.title, 'Course Tuition Fee');
  assert.equal(repairedMinimal.status, 'pending');
  assert.ok(String(repairedMinimal.dueDate).length >= 8);
});

test('sanitizeUserDocPayload removes legacy keys and guarantees required schema keys', () => {
  const dirtyUser: Record<string, unknown> = {
    uid: 'test_dummy_acc2026001',
    email: 'acc2026001.demo@adityacoaching.in',
    displayName: 'Aarav Kulkarni',
    role: 'student',
    oldPasswordHash: 'unsafe_legacy',
    createdAt: '2026-01-01T00:00:00Z',
  };

  const clean = sanitizeUserDocPayload(dirtyUser);
  assert.equal('oldPasswordHash' in clean, false);
  assert.equal('createdAt' in clean, false);
  assert.equal(clean.phone, '');
  assert.equal(clean.notifyOnAbsence, true);
  assert.equal(clean.notifyOnNotices, true);
  assert.equal(hasLegacyKeysOutsideAllowlist(clean, USER_ALLOWED_KEYS), false);
});

test('needsUserSchemaRepair and sanitizeUserPatch catch null values, legacy keys, bad enums, and oversized fields matching isValidUser', () => {
  const validUser: Record<string, unknown> = {
    uid: 'test_dummy_acc2026001',
    email: 'acc2026001.student@adityacoaching.in',
    displayName: 'Aarav Deshmukh',
    phone: '7840949945',
    role: 'student',
    status: 'active',
    invitationStatus: 'pending',
    enrolledBatchIds: ['test_batch_applied_physics_alpha'],
    notifyOnAbsence: true,
    notifyOnNotices: true,
    isTestAccount: false,
    isTestData: false,
  };
  assert.equal(needsUserSchemaRepair(validUser), false);

  const dirtyNullUser: Record<string, unknown> = {
    ...validUser,
    testLabel: null,
    photoURL: null,
    invitationStatus: 'invited',
    admissionSeq: '1',
    enrolledBatchIds: [123, 'batch_1'],
    legacyExtraKey: true,
  };
  assert.equal(needsUserSchemaRepair(dirtyNullUser), true);

  const repaired = sanitizeUserDocPayload({
    ...dirtyNullUser,
    ...sanitizeUserPatch({
      uid: 'should_be_ignored',
      invitationTokenId: 'tok_'.padEnd(90, 'x'),
      testLabel: null,
      revokedAt: '2026-12-18T00:00:00Z',
    }),
    uid: 'test_dummy_acc2026001',
  });
  assert.equal('legacyExtraKey' in repaired, false);
  assert.equal('testLabel' in repaired, false);
  assert.equal('photoURL' in repaired, false);
  assert.equal('invitationStatus' in repaired, false);
  assert.equal('revokedAt' in repaired, false);
  assert.equal(repaired.uid, 'test_dummy_acc2026001');
  assert.equal(repaired.admissionSeq, 1);
  assert.deepEqual(repaired.enrolledBatchIds, ['batch_1']);
  assert.equal(String(repaired.invitationTokenId).length, 64);
  assert.equal(needsUserSchemaRepair(repaired), false);
});

test('all demo student, fee, enrollment, attendance, exam, and assessment seed records conform strictly to firestore allowlists and blueprint required fields', () => {
  const accounts = buildTestAccountsDataset({
    ownerUid: 'owner_uid',
    instituteId: 'aditya_coaching',
  });
  const demo = buildDummyTestStudentsDataset({ instituteId: 'aditya_coaching' });
  const academic = buildDemoAcademicAndAttendanceSeed({
    instituteId: 'aditya_coaching',
    todayIso: '2026-12-17',
  });

  const feeSchemaProps = new Set(Object.keys(blueprint.entities.FeeRecord.properties));
  const userSchemaProps = new Set(Object.keys(blueprint.entities.UserProfile.properties));

  for (const fee of [...accounts.fees, ...demo.fees]) {
    const raw = fee as unknown as Record<string, unknown>;
    assert.equal(hasLegacyKeysOutsideAllowlist(raw, FEE_ALLOWED_KEYS), false);
    for (const k of Object.keys(raw)) {
      assert.ok(feeSchemaProps.has(k), `Fee key "${k}" missing from firebase-blueprint.json`);
    }
    const clean = sanitizeCollectionWritePayload('fees', raw);
    for (const reqKey of blueprint.entities.FeeRecord.required || []) {
      assert.ok(reqKey in clean, `Missing required fee key "${reqKey}"`);
    }
  }

  for (const user of [...accounts.users, ...demo.students, ...demo.parents]) {
    const raw = user as unknown as Record<string, unknown>;
    assert.equal(hasLegacyKeysOutsideAllowlist(raw, USER_ALLOWED_KEYS), false);
    for (const k of Object.keys(raw)) {
      assert.ok(userSchemaProps.has(k), `User key "${k}" missing from firebase-blueprint.json`);
    }
    const clean = sanitizeCollectionWritePayload('users', raw);
    for (const reqKey of blueprint.entities.UserProfile.required || []) {
      assert.ok(reqKey in clean, `Missing required user key "${reqKey}"`);
    }
  }

  for (const enr of [...accounts.enrollments, ...demo.enrollments]) {
    assert.equal(
      hasLegacyKeysOutsideAllowlist(enr as unknown as Record<string, unknown>, ENROLLMENT_ALLOWED_KEYS),
      false
    );
  }
  for (const att of academic.attendance) {
    assert.equal(
      hasLegacyKeysOutsideAllowlist(att as unknown as Record<string, unknown>, ATTENDANCE_ALLOWED_KEYS),
      false
    );
  }
  for (const ex of academic.exams) {
    assert.equal(
      hasLegacyKeysOutsideAllowlist(ex as unknown as Record<string, unknown>, EXAM_RESULT_ALLOWED_KEYS),
      false
    );
  }
  for (const ass of academic.assessments) {
    assert.equal(
      hasLegacyKeysOutsideAllowlist(ass as unknown as Record<string, unknown>, ASSESSMENT_ALLOWED_KEYS),
      false
    );
  }
});

test('sanitizeUserDocPayload and sanitizeCollectionWritePayload enforce avatar fields and homework allowlist', () => {
  const safeDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
  const userWithSafeAvatar = sanitizeUserDocPayload({
    uid: 'stu_1',
    email: 'stu1@adityacoaching.in',
    displayName: 'Diya Kulkarni',
    role: 'student',
    gender: 'girl',
    avatarType: 'custom',
    photoURL: safeDataUrl,
  });
  assert.equal(userWithSafeAvatar.gender, 'girl');
  assert.equal(userWithSafeAvatar.avatarType, 'custom');
  assert.equal(userWithSafeAvatar.photoURL, safeDataUrl);

  const userWithUnsafeAvatar = sanitizeUserDocPayload({
    uid: 'stu_2',
    email: 'stu2@adityacoaching.in',
    displayName: 'Aarav Kulkarni',
    role: 'student',
    gender: 'invalid',
    avatarType: 'robot',
    photoURL: 'javascript:alert(1)',
  });
  assert.equal('gender' in userWithUnsafeAvatar, false);
  assert.equal('avatarType' in userWithUnsafeAvatar, false);
  assert.equal('photoURL' in userWithUnsafeAvatar, false);

  const hw = sanitizeCollectionWritePayload('homework', {
    id: 'hw_1',
    instituteId: 'aditya_coaching',
    batchId: 'b1',
    batchName: 'Physics Alpha',
    subject: 'Physics',
    title: 'Chapter 1 Numericals',
    description: 'Solve Q1 to Q10',
    assignedDate: '2026-12-19',
    dueDate: '2026-12-21',
    createdBy: 'tch_1',
    createdByName: 'Priya Nair',
    strayField: 'drop_me',
  });
  assert.equal('strayField' in hw, false);
  assert.equal(hw.title, 'Chapter 1 Numericals');
});

test('sanitizeUserDocPayload and batch sanitizer support pending_verification, className, address, standard, academicSession, and inactive status', () => {
  const teacher = sanitizeUserDocPayload({
    uid: 'tch_100',
    email: 'tch100@staff.adityacoaching.in',
    displayName: 'Prof. Joshi',
    phone: '9823000100',
    role: 'teacher',
    status: 'pending_verification',
  });
  assert.equal(teacher.status, 'pending_verification');

  const student = sanitizeUserDocPayload({
    uid: 'stu_100',
    email: 'stu100@students.adityacoaching.in',
    displayName: 'Rohan Kulkarni',
    phone: '9823000101',
    role: 'student',
    className: 'Class 12 Science',
    address: 'Kothrud, Pune',
  });
  assert.equal(student.className, 'Class 12 Science');
  assert.equal(student.address, 'Kothrud, Pune');

  const batch = sanitizeCollectionWritePayload('batches', {
    id: 'batch_100',
    instituteId: 'aditya_coaching',
    name: 'Class 12 JEE Morning',
    standard: 'Class 12',
    subject: 'Physics',
    schedule: 'Mon / Wed / Fri · 7:00 AM',
    room: 'Hall A',
    teacherId: 'tch_100',
    teacherName: 'Prof. Joshi',
    capacity: 35,
    academicSession: '2026-27',
    status: 'inactive',
    strayBatchKey: 'remove_me',
  });
  assert.equal(batch.standard, 'Class 12');
  assert.equal(batch.academicSession, '2026-27');
  assert.equal(batch.status, 'inactive');
  assert.equal('strayBatchKey' in batch, false);
});
