import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesSource = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');
const blueprint = JSON.parse(fs.readFileSync(new URL('./firebase-blueprint.json', import.meta.url), 'utf8'));

test('every collection in firebase-blueprint.json has an explicit match block in firestore.rules', () => {
  const paths = Object.keys(blueprint.firestore);
  for (const path of paths) {
    const collectionName = path.split('/').filter(Boolean)[0];
    assert.ok(
      rulesSource.includes(`match /${collectionName}/`),
      `Missing match block for collection: ${collectionName}`
    );
  }
});

test('global safety net deny-all rule is present', () => {
  assert.ok(
    rulesSource.includes('match /{document=**} {\n      allow read, write: if false;\n    }'),
    'Missing default-deny catch-all block'
  );
});

test('bootstrapped owner email check mandates email_verified == true and allows authorized owner emails', () => {
  assert.ok(rulesSource.includes('request.auth.token.email_verified == true'));
  assert.ok(rulesSource.includes('ak7378364461@gmail.com'));
  assert.ok(rulesSource.includes('2018adityakamble@gmail.com'));
});

test('institutes list rule permits verified owner without brittle resource.data.id constraint', () => {
  assert.ok(rulesSource.includes('match /institutes/{instituteId}'));
  assert.ok(rulesSource.includes('allow list: if isOwner() ||'));
  assert.ok(!rulesSource.includes('allow list: if isVerified() && resource.data.id is string'));
});

test('teachers can access institute students/fees for alerts and payment recording, with student/parent-only invites', () => {
  assert.ok(rulesSource.includes('isAssignedToBatch(resource.data.batchId)'));
  assert.ok(rulesSource.includes('isBatchTeacher(incoming().batchId)'));
  assert.ok(rulesSource.includes('isSameInstituteStaff(resource.data)'));
  const feesBlockMatch = rulesSource.match(/match \/fees\/\{feeId\} \{[\s\S]*?\n\s{4}\}/);
  assert.ok(feesBlockMatch, 'fees match block missing');
  const normalizedFeesBlock = feesBlockMatch[0].replace(/\s+/g, ' ');
  assert.ok(normalizedFeesBlock.includes('isSameInstituteStaff(resource.data)'));
  assert.ok(normalizedFeesBlock.includes("affectedKeys().hasOnly([ 'paidAmount', 'paidDate', 'paymentMethod', 'receiptNo', 'status', 'paymentHistory', 'notes', 'updatedAt' ])"));
  assert.ok(normalizedFeesBlock.includes('allow create: if isValidId(feeId) && isOwner()'));
  assert.ok(feesBlockMatch[0].includes('allow delete: if isValidId(feeId) && isOwner()'));
  const invitesBlockMatch = rulesSource.match(/match \/invites\/\{inviteId\} \{[\s\S]*?\n\s{4}\}/);
  assert.ok(invitesBlockMatch, 'invites match block missing');
  assert.ok(invitesBlockMatch[0].includes("role in ['student', 'parent']"));
  assert.ok(invitesBlockMatch[0].includes('allow delete: if isValidId(inviteId) && isOwner();'));
});

test('non-owners cannot self-modify role or linkedStudentIds on user profiles', () => {
  const usersBlockMatch = rulesSource.match(/match \/users\/\{userId\} \{[\s\S]*?\n\s{4}\}/);
  assert.ok(usersBlockMatch, 'users match block missing');
  assert.ok(usersBlockMatch[0].includes('incoming().role == existing().role'));
  assert.ok(usersBlockMatch[0].includes("'displayName', 'phone'"));
  assert.ok(!usersBlockMatch[0].includes("'linkedStudentIds',\n                'notifyOnAbsence'"));
});

test('no blanket signed-in list rules exist on PII or financial collections', () => {
  assert.ok(!rulesSource.includes('allow read: if isSignedIn();'));
  assert.ok(!rulesSource.includes('allow list: if isSignedIn();'));
  assert.ok(!rulesSource.includes('allow list: if isVerified();'));
});

test('auditLogs collection is immutable and restricted to owners and staff actors', () => {
  const auditBlockMatch = rulesSource.match(/match \/auditLogs\/\{logId\} \{[\s\S]*?\n\s{4}\}/);
  assert.ok(auditBlockMatch, 'auditLogs match block missing');
  assert.ok(auditBlockMatch[0].includes('allow update, delete: if false;'));
  assert.ok(auditBlockMatch[0].includes('isOwner() || isTeacher()'));
  assert.ok(!auditBlockMatch[0].includes('isStudent()'));
  assert.ok(!auditBlockMatch[0].includes('isParent()'));
});

test('messagingConsents restricts reads and updates to owner, self, or linked parent without cross-student PII tampering', () => {
  const consentMatch = rulesSource.match(/match \/messagingConsents\/\{consentId\} \{[\s\S]*?\n\s{4}\}/);
  assert.ok(consentMatch, 'messagingConsents match block missing');
  assert.ok(consentMatch[0].includes('isSelfStudentRecord(resource.data.userId)'));
  assert.ok(consentMatch[0].includes('isParentOf(resource.data.userId)'));
  assert.ok(consentMatch[0].includes('incoming().userId == existing().userId'));
  assert.ok(consentMatch[0].includes("'whatsappOptIn', 'smsOptIn'"));
});

test('messageCampaigns and messageLogs allow teachers to dispatch attendance, general, and pending/overdue fee alerts while restricting student/parent reads', () => {
  const campMatch = rulesSource.match(/match \/messageCampaigns\/\{campaignId\} \{[\s\S]*?\n\s{4}\}/);
  assert.ok(campMatch, 'messageCampaigns match block missing');
  assert.ok(campMatch[0].includes("incoming().category in ['attendance', 'general', 'fee_pending', 'fee_overdue']"));
  assert.ok(!campMatch[0].includes('isStudent()'));
  assert.ok(!rulesSource.includes('match /homeworkSubmissions/'));

  const logMatch = rulesSource.match(/match \/messageLogs\/\{logId\} \{[\s\S]*?\n\s{4}\}/);
  assert.ok(logMatch, 'messageLogs match block missing');
  assert.ok(logMatch[0].includes('isSelfStudentRecord(resource.data.recipientId)'));
  assert.ok(logMatch[0].includes("existing().category in ['attendance', 'general', 'fee_pending', 'fee_overdue']"));
});

test('homework collection enforces batch-scoped teacher write, owner full access, and enrolled student/parent read only', () => {
  const hwMatch = rulesSource.match(/match \/homework\/\{homeworkId\} \{[\s\S]*?\n\s{4}\}/);
  assert.ok(hwMatch, 'homework match block missing');
  assert.ok(hwMatch[0].includes('isOwner()'));
  assert.ok(hwMatch[0].includes('isAssignedToBatch(resource.data.batchId)'));
  assert.ok(hwMatch[0].includes('isBatchTeacher(incoming().batchId)'));
  assert.ok(hwMatch[0].includes('isEnrolledBatchMember(resource.data.batchId)'));
});

test('avatar photoURL, gender, and avatarType rules enforce safe URLs and prevent cross-user photo tampering', () => {
  assert.ok(rulesSource.includes('function isOptPhotoUrl(data)'));
  assert.ok(rulesSource.includes('45000'));
  assert.ok(rulesSource.includes("'gender'"));
  assert.ok(rulesSource.includes("'avatarType'"));
  assert.ok(rulesSource.includes("data.avatarType in ['boy', 'girl', 'teacher', 'parent', 'owner', 'custom']"));
});

test('teacherAttendance allows owner full control and teacher self-attendance only without student/parent access', () => {
  const taMatch = rulesSource.match(/match \/teacherAttendance\/\{recordId\} \{[\s\S]*?\n\s{4}\}/);
  assert.ok(taMatch, 'teacherAttendance match block missing');
  assert.ok(taMatch[0].includes('resource.data.teacherId == request.auth.uid'));
  assert.ok(!taMatch[0].includes('isStudent'));
  assert.ok(!taMatch[0].includes('isParent'));
});

test('messageTemplates permits list and read for Owner and Teacher while keeping Students and Parents out', () => {
  const tplMatch = rulesSource.match(/match \/messageTemplates\/\{templateId\} \{[\s\S]*?\n\s{4}\}/);
  assert.ok(tplMatch, 'messageTemplates match block missing');
  assert.ok(tplMatch[0].includes('allow list: if isOwner() || isTeacher();'));
  assert.ok(!tplMatch[0].includes('isStudent()'));
  assert.ok(!tplMatch[0].includes('isParent()'));
});

test('isSelfStudentRecord and student activation invite rules support linked Admission ID claims safely', () => {
  assert.ok(rulesSource.includes('function isSelfStudentRecord(studentId)'));
  assert.ok(rulesSource.includes('userDocData().linkedProfileUid == studentId'));
  assert.ok(rulesSource.includes('function hasMatchingStudentActivationInvite()'));
  assert.ok(rulesSource.includes('isSelfStudentRecord(resource.data.studentId)'));
});

test('role-specific activation invite rules support student, teacher, and parent only (never owner) and reject revoked invites', () => {
  assert.ok(rulesSource.includes('function hasMatchingRoleActivationInvite(targetRole)'));
  assert.ok(rulesSource.includes("targetRole in ['student', 'teacher', 'parent']"));
  assert.ok(rulesSource.includes("invitationStatus != 'revoked'"));
  assert.ok(rulesSource.includes('function isSelfStaffRecord(teacherId)'));
  const invitesBlockMatch = rulesSource.match(/match \/invites\/\{inviteId\} \{[\s\S]*?\n\s{4}\}/);
  assert.ok(invitesBlockMatch, 'invites match block missing');
  assert.ok(invitesBlockMatch[0].includes("['student', 'teacher', 'parent']"));
  assert.ok(invitesBlockMatch[0].includes('existing().claimed != true'));
});

test('progressReminders allows owner and same-institute staff updates without student/parent PII leakage, and fees allows studentPhone', () => {
  const prMatch = rulesSource.match(/match \/progressReminders\/\{reminderId\} \{[\s\S]*?\n\s{4}\}/);
  assert.ok(prMatch, 'progressReminders match block missing');
  assert.ok(prMatch[0].includes('isOwner()'));
  assert.ok(prMatch[0].includes('isSameInstituteStaff(incoming())'));
  assert.ok(!prMatch[0].includes('isStudent()'));
  assert.ok(!prMatch[0].includes('isParent()'));
  assert.ok(rulesSource.includes("'studentPhone'"));
  assert.ok(rulesSource.includes("'progress_reminder'"));
});

test('batches collection restricts create, update, and delete strictly to Owner while supporting standard, academicSession, and inactive status', () => {
  const batchMatch = rulesSource.match(/match \/batches\/\{batchId\} \{[\s\S]*?\n\s{4}\}/);
  assert.ok(batchMatch, 'batches match block missing');
  const norm = batchMatch[0].replace(/\s+/g, ' ');
  assert.ok(norm.includes('allow create: if isValidId(batchId) && isValidBatch(incoming()) && incoming().createdAt == request.time && isOwner();'));
  assert.ok(norm.includes('isOwner();') && norm.includes('allow update:'));
  assert.ok(norm.includes('allow delete: if isValidId(batchId) && isOwner();'));
  assert.ok(!/allow (create|update|delete):[^\n]*isTeacher\(/.test(batchMatch[0]));
  assert.ok(rulesSource.includes("'pending_verification'"));
  assert.ok(rulesSource.includes("'className'"));
  assert.ok(rulesSource.includes("'address'"));
  assert.ok(rulesSource.includes("'standard'"));
  assert.ok(rulesSource.includes("'academicSession'"));
  assert.ok(rulesSource.includes("data.status in ['active', 'inactive', 'archived']"));
});


