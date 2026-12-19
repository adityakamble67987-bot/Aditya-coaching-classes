import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTestAccountsDataset,
  planTestAccountUpserts,
  TEST_ACCOUNT_BADGE,
  TEST_IDS,
  TEST_PHONES,
} from './testAccounts';
import { buildDummyTestStudentsDataset } from './testStudentDatabase';
import { buildCompleteDemoModulesDataset } from './completeDemoData';
import { sanitizeCollectionWritePayload } from './firestoreSanitizers';
import { buildCommunicationWorkflowPreviews } from './communicationTesting';

test('buildTestAccountsDataset creates all 5 core institute accounts cleanly without demo/test badges', () => {
  assert.equal(TEST_ACCOUNT_BADGE, '');
  const dataset = buildTestAccountsDataset({
    ownerUid: 'owner_test',
    instituteId: 'aditya_coaching',
  });

  assert.equal(dataset.users.length, 5);
  assert.equal(dataset.batches.length, 3);
  assert.equal(dataset.invites.length, 5);
  assert.equal(dataset.enrollments.length, 1);

  const rohan = dataset.users.find((u) => u.uid === TEST_IDS.studentRohan);
  assert.ok(rohan);
  assert.equal(rohan.displayName, 'Rohan Joshi');
  assert.equal(rohan.admissionId, 'ACC2026013');
  assert.equal(rohan.phone, TEST_PHONES.studentRohan);
  assert.equal(rohan.role, 'student');
  assert.equal(rohan.isTestAccount, false);
  assert.equal(rohan.isTestData, false);
  assert.equal(rohan.testLabel, undefined);
  assert.deepEqual(rohan.enrolledBatchIds, [TEST_IDS.batchPhysics]);

  const parent = dataset.users.find((u) => u.uid === TEST_IDS.parentRohan);
  assert.ok(parent);
  assert.equal(parent.displayName, 'Mahesh Joshi');
  assert.equal(parent.relationship, 'Father');
  assert.equal(parent.phone, TEST_PHONES.parentRohan);
  assert.equal(parent.role, 'parent');
  assert.equal(parent.isTestAccount, false);
  assert.equal(parent.isTestData, false);
  assert.deepEqual(parent.linkedStudentIds, [TEST_IDS.studentRohan]);

  const amit = dataset.users.find((u) => u.uid === TEST_IDS.teacherAmit);
  const priya = dataset.users.find((u) => u.uid === TEST_IDS.teacherPriya);
  const rahul = dataset.users.find((u) => u.uid === TEST_IDS.teacherRahul);
  assert.deepEqual(amit?.subjects, ['Mathematics']);
  assert.deepEqual(priya?.subjects, ['Physics']);
  assert.deepEqual(rahul?.subjects, ['Chemistry']);

  const physicsBatch = dataset.batches.find((b) => b.id === TEST_IDS.batchPhysics);
  assert.equal(physicsBatch?.name, 'Applied Physics - Cohort Alpha');
  assert.equal(physicsBatch?.teacherId, TEST_IDS.teacherPriya);
});

test('planTestAccountUpserts preserves existing unrelated records, upgrades legacy test labels, and avoids duplicate records', () => {
  const existingUnrelatedStudent = {
    uid: 'real_stu_rohan',
    email: 'real.rohan@gmail.com',
    displayName: 'Real Student',
    phone: TEST_PHONES.studentRohan,
    role: 'student' as const,
    notifyOnAbsence: true,
    notifyOnNotices: true,
    isTestAccount: false,
  };

  const firstPlan = planTestAccountUpserts({
    existingUsers: [existingUnrelatedStudent],
    existingInvites: [],
    existingBatches: [],
    existingEnrollments: [],
    ownerUid: 'owner_1',
    instituteId: 'aditya_coaching',
  });

  // Existing student sharing phone number must NOT be overwritten
  assert.ok(firstPlan.skippedExistingNonTest.some((s) => s.includes('Real Student')));
  assert.ok(!firstPlan.usersToCreate.some((u) => u.uid === TEST_IDS.studentRohan));
  assert.ok(!firstPlan.usersToUpdate.some((u) => u.uid === 'real_stu_rohan'));

  // Re-running with full dataset produces zero duplicate creations
  const fullSeed = buildTestAccountsDataset({
    ownerUid: 'owner_1',
    instituteId: 'aditya_coaching',
  });
  const secondPlan = planTestAccountUpserts({
    existingUsers: fullSeed.users,
    existingInvites: fullSeed.invites.map((i) => ({ ...i })),
    existingBatches: fullSeed.batches.map((b) => ({ ...b })),
    existingEnrollments: fullSeed.enrollments.map((e) => ({ ...e })),
    existingTimetable: fullSeed.timetable.map((t) => ({ ...t })),
    ownerUid: 'owner_1',
    instituteId: 'aditya_coaching',
  });

  assert.equal(secondPlan.usersToCreate.length, 0);
  assert.equal(secondPlan.usersToUpdate.length, 0);
  assert.equal(secondPlan.invitesToCreate.length, 0);
  assert.equal(secondPlan.batchesToCreate.length, 0);
  assert.equal(secondPlan.enrollmentsToCreate.length, 0);
  assert.equal(secondPlan.timetableToCreate.length, 0);

  // Legacy ACC-TEST-101 / isTestAccount: true / outdated phone gets repaired cleanly
  const outdatedRohan = {
    ...fullSeed.users.find((u) => u.uid === TEST_IDS.studentRohan)!,
    admissionId: 'ACC-TEST-101',
    phone: '9999988888',
    isTestAccount: true,
    testLabel: 'TEST ACCOUNT',
  };
  const repairPlan = planTestAccountUpserts({
    existingUsers: fullSeed.users.map((u) => (u.uid === TEST_IDS.studentRohan ? outdatedRohan : u)),
    existingInvites: fullSeed.invites.map((i) => ({ ...i })),
    existingBatches: fullSeed.batches.map((b) => ({ ...b })),
    existingEnrollments: fullSeed.enrollments.map((e) => ({ ...e })),
    existingTimetable: fullSeed.timetable.map((t) => ({ ...t })),
    ownerUid: 'owner_1',
    instituteId: 'aditya_coaching',
  });
  assert.equal(repairPlan.usersToUpdate.length, 1);
  assert.equal(repairPlan.usersToUpdate[0].uid, TEST_IDS.studentRohan);
  assert.equal(repairPlan.usersToUpdate[0].admissionId, 'ACC2026013');
  assert.equal(repairPlan.usersToUpdate[0].phone, TEST_PHONES.studentRohan);
  assert.equal(repairPlan.usersToUpdate[0].isTestAccount, false);
});

test('all seeded institute datasets contain zero prohibited demo/sample/test strings and sanitize cleanly for Firestore rules', () => {
  const core = buildTestAccountsDataset({ ownerUid: 'owner_1', instituteId: 'aditya_coaching' });
  const dummy = buildDummyTestStudentsDataset({ instituteId: 'aditya_coaching' });
  const modules = buildCompleteDemoModulesDataset({
    ownerUid: 'owner_1',
    ownerName: 'Aditya Kamble (Owner)',
    instituteId: 'aditya_coaching',
    todayIso: '2026-12-18',
  });

  const combinedJson = JSON.stringify({ core, dummy, modules });
  for (const banned of ['DEMO DATA', 'SAMPLE STUDENT', 'TEST PARENT', 'DEMO RECORD', 'ACC-TEST-101', 'Rohan Joshi Parent']) {
    assert.ok(!combinedJson.includes(banned), `Unexpected prohibited label found: ${banned}`);
  }

  const sanitizedKey = sanitizeCollectionWritePayload(
    'testAnswerKeys',
    modules.testAnswerKeys[0] as unknown as Record<string, unknown>
  );
  assert.equal('instituteId' in sanitizedKey, false);

  const sanitizedInvite = sanitizeCollectionWritePayload(
    'invites',
    core.invites[0] as unknown as Record<string, unknown>
  );
  assert.equal(sanitizedInvite.role, 'teacher');
  assert.equal(sanitizedInvite.isTestAccount, false);

  const sanitizedAudit = sanitizeCollectionWritePayload(
    'auditLogs',
    modules.auditLogs[0] as unknown as Record<string, unknown>
  );
  assert.equal('createdAt' in sanitizedAudit, false);
  assert.equal('updatedAt' in sanitizedAudit, false);
});

test('buildCommunicationWorkflowPreviews creates individual absence, overdue fee, and late fee WhatsApp URLs only', () => {
  const previews = buildCommunicationWorkflowPreviews({
    instituteName: 'Aditya Coaching Classes',
    teacherName: 'Priya Patil',
    studentName: 'Rohan Joshi',
    parentName: 'Mahesh Joshi',
    ownerName: 'Aditya Kamble',
    batchName: 'Applied Physics - Cohort Alpha',
    subject: 'Physics',
    dueDate: '2026-12-20',
    sessionDate: '2026-12-15',
    studentPhone: TEST_PHONES.studentRohan,
    parentPhone: TEST_PHONES.parentRohan,
    teacherPhone: TEST_PHONES.teacherPriya,
  });

  assert.equal(previews.length, 5);
  assert.ok(previews.every((p) => p.channel === 'whatsapp'));
  const absPreview = previews.find((p) => p.id === 'INDIVIDUAL_ABSENCE_WA');
  const overduePreview = previews.find((p) => p.id === 'INDIVIDUAL_OVERDUE_FEE_WA');
  const latePreview = previews.find((p) => p.id === 'INDIVIDUAL_LATE_FEE_WA');
  const ownerParent = previews.find((p) => p.id === 'F_OWNER_PARENT');

  assert.ok(absPreview?.whatsappUrl?.startsWith('https://wa.me/919579098734?text='));
  assert.ok(overduePreview?.whatsappUrl?.startsWith('https://wa.me/919579098734?text='));
  assert.ok(latePreview?.whatsappUrl?.startsWith('https://wa.me/919579098734?text='));
  assert.ok(ownerParent?.whatsappUrl?.startsWith('https://wa.me/919579098734?text='));
});
