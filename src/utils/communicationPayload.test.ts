import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveLiveOrSandboxActor, sanitizeCommunicationDoc } from './communicationPayload';
import type { UserProfile } from '../types/meridian';

const ownerProfile: UserProfile = {
  uid: 'aXP0l7CPmgfbo7aIgb2nnjFXnjy1',
  email: '2018adityakamble@gmail.com',
  displayName: 'Aditya Kamble',
  phone: '9876543210',
  role: 'owner',
  notifyOnAbsence: true,
  notifyOnNotices: true,
};

const teacherProfile: UserProfile = {
  uid: 'test_teacher_priya',
  email: 'priya@adityacoaching.in',
  displayName: 'Priya Sharma',
  phone: '9123456789',
  role: 'teacher',
  notifyOnAbsence: true,
  notifyOnNotices: true,
};

test('resolveLiveOrSandboxActor keeps authenticated owner uid in live mode even when previewing teacher portal', () => {
  const actor = resolveLiveOrSandboxActor({
    sandboxMode: false,
    profile: ownerProfile,
    activePortal: 'teacher',
    previewTeacherId: teacherProfile.uid,
    users: [ownerProfile, teacherProfile],
  });
  assert.equal(actor.uid, ownerProfile.uid);
  assert.equal(actor.role, 'owner');
});

test('resolveLiveOrSandboxActor resolves preview teacher only in sandbox mode', () => {
  const actor = resolveLiveOrSandboxActor({
    sandboxMode: true,
    profile: ownerProfile,
    activePortal: 'teacher',
    previewTeacherId: teacherProfile.uid,
    users: [ownerProfile, teacherProfile],
  });
  assert.equal(actor.uid, teacherProfile.uid);
  assert.equal(actor.role, 'teacher');
});

test('sanitizeCommunicationDoc enforces valid Firestore ids and field bounds', () => {
  const longText = 'A'.repeat(3000);
  const longSubject = 'S'.repeat(250);
  const doc = sanitizeCommunicationDoc({
    id: 'msg_wa_1797522684570_qkhgws',
    instituteId: 'aditya_coaching',
    senderId: ownerProfile.uid,
    senderName: '   ',
    senderRole: 'owner',
    recipientId: 'parent:rohan@example.com',
    recipientName: 'N'.repeat(160),
    recipientPhone: '+91 9876543210 ext 1234567890123456789012345',
    studentId: 'stu 1',
    channel: 'whatsapp',
    deliveryStatus: 'confirmed',
    subject: longSubject,
    body: longText,
    read: false,
  });

  assert.match(String(doc.id), /^[a-zA-Z0-9_-]{1,128}$/);
  assert.match(String(doc.senderId), /^[a-zA-Z0-9_-]{1,128}$/);
  assert.match(String(doc.recipientId), /^[a-zA-Z0-9_-]{1,128}$/);
  assert.match(String(doc.studentId), /^[a-zA-Z0-9_-]{1,128}$/);
  assert.equal(doc.senderName, 'Staff');
  assert.equal(String(doc.recipientName).length, 120);
  assert.equal(String(doc.recipientPhone).length, 40);
  assert.equal(String(doc.subject).length, 200);
  assert.equal(String(doc.body).length, 2500);
});
