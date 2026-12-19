import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdmissionWhatsAppInstructions,
  buildInvitationPortalUrl,
  buildRoleWhatsAppInvitationMessage,
  DUMMY_TEST_ADMISSION_IDS,
  findDuplicateMemberConflict,
  formatAdmissionId,
  formatParentId,
  formatTeacherId,
  generateNextAdmissionId,
  generateNextParentId,
  generateNextTeacherId,
  normalizeIndianPhone,
  parseAdmissionSequence,
} from './admissionId';

test('DUMMY_TEST_ADMISSION_IDS defines exact 12 sequential IDs ACC2026001 to ACC2026012', () => {
  assert.equal(DUMMY_TEST_ADMISSION_IDS.length, 12);
  assert.equal(DUMMY_TEST_ADMISSION_IDS[0], 'ACC2026001');
  assert.equal(DUMMY_TEST_ADMISSION_IDS[11], 'ACC2026012');
});

test('generateNextAdmissionId assigns sequential ACC2026XXX without duplicates and starts real students after ACC2026012', () => {
  assert.equal(formatAdmissionId(1), 'ACC2026001');
  assert.equal(formatAdmissionId(13), 'ACC2026013');
  assert.equal(parseAdmissionSequence('ACC2026016'), 16);

  const firstReal = generateNextAdmissionId({ existingUsers: [], existingInvites: [] });
  assert.deepEqual(firstReal, { admissionId: 'ACC2026013', seq: 13 });

  const secondReal = generateNextAdmissionId({
    existingUsers: [
      { admissionId: 'ACC2026013', admissionSeq: 13 },
      { rollNumber: 'ACC2026014' },
    ],
    existingInvites: [{ admissionId: 'ACC2026015' }],
  });
  assert.deepEqual(secondReal, { admissionId: 'ACC2026016', seq: 16 });
});

test('generateNextTeacherId and generateNextParentId assign sequential TCH2026XXX and PAR2026XXX IDs', () => {
  assert.equal(formatTeacherId(1), 'TCH2026001');
  assert.equal(formatParentId(2), 'PAR2026002');

  const firstTeacher = generateNextTeacherId({ existingUsers: [], existingInvites: [] });
  assert.deepEqual(firstTeacher, { teacherId: 'TCH2026001', seq: 1 });

  const nextTeacher = generateNextTeacherId({
    existingUsers: [{ role: 'teacher', memberCode: 'TCH2026001', memberSeq: 1 }],
    existingInvites: [{ role: 'teacher', memberCode: 'TCH2026002', memberSeq: 2 }],
  });
  assert.deepEqual(nextTeacher, { teacherId: 'TCH2026003', seq: 3 });

  const nextParent = generateNextParentId({
    existingUsers: [{ role: 'parent', memberCode: 'PAR2026001', memberSeq: 1 }],
    existingInvites: [],
  });
  assert.deepEqual(nextParent, { parentId: 'PAR2026002', seq: 2 });
});

test('findDuplicateMemberConflict rejects duplicate 10-digit phones across non-test members', () => {
  const conflict = findDuplicateMemberConflict({
    phone: '+91 9823012345',
    existingUsers: [
      {
        uid: 'stu_1',
        email: 'acc2026011@students.adityacoaching.in',
        displayName: 'Aarav Patil',
        phone: '9823012345',
        role: 'student',
        admissionId: 'ACC2026011',
        notifyOnAbsence: true,
        notifyOnNotices: true,
      },
    ],
  });
  assert.ok(conflict && conflict.includes('ACC2026011'));
});

test('buildAdmissionWhatsAppInstructions and buildRoleWhatsAppInvitationMessage share role ID + link without passwords', () => {
  const msg = buildAdmissionWhatsAppInstructions({
    instituteName: 'Aditya Coaching Classes',
    studentName: 'Aarav Patil',
    admissionId: 'ACC2026011',
    registeredMobile: '9823012345',
    batchName: 'Applied Physics - Cohort Alpha',
  });

  assert.ok(msg.includes('ACC2026011'));
  assert.ok(msg.includes('Aarav Patil'));
  assert.ok(msg.includes('+91 9823012345'));
  assert.ok(msg.includes('OTP verification'));
  assert.ok(msg.includes('never sent over WhatsApp'));
  assert.ok(!/password\s*[:=]/i.test(msg));
  assert.equal(normalizeIndianPhone('+91 98230-12345'), '9823012345');

  const url = buildInvitationPortalUrl('https://acc.example.com/', 'tok_abc123');
  assert.equal(url, 'https://acc.example.com/?invite=tok_abc123');

  const teacherMsg = buildRoleWhatsAppInvitationMessage({
    role: 'teacher',
    instituteName: 'Aditya Coaching Classes',
    recipientName: 'Prof. Kulkarni',
    memberCode: 'TCH2026001',
    registeredMobile: '9823054321',
    inviteUrl: url,
  });
  assert.ok(teacherMsg.includes('Teacher ID: TCH2026001'));
  assert.ok(teacherMsg.includes('Teacher Portal Login Link: https://acc.example.com/?invite=tok_abc123'));
  assert.ok(!/password\s*[:=]/i.test(teacherMsg));

  const parentMsg = buildRoleWhatsAppInvitationMessage({
    role: 'parent',
    instituteName: 'Aditya Coaching Classes',
    recipientName: 'Meera Patil',
    memberCode: 'PAR2026001',
    registeredMobile: '9823099999',
    inviteUrl: url,
    linkedChildrenLabels: ['Aarav Patil (ACC2026011)', 'Diya Patil (ACC2026012)'],
  });
  assert.ok(parentMsg.includes('Parent ID: PAR2026001'));
  assert.ok(parentMsg.includes('Linked Students: Aarav Patil (ACC2026011), Diya Patil (ACC2026012)'));
  assert.ok(parentMsg.includes('Parent Portal Login Link: https://acc.example.com/?invite=tok_abc123'));
  assert.ok(!/password\s*[:=]/i.test(parentMsg));
});

