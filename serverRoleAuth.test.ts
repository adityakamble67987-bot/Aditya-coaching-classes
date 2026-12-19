import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  hashInviteToken,
  normalizePhoneWithCountryCode,
  RoleAuthEngine,
} from './serverRoleAuth.ts';

test('RoleAuthEngine validates country codes, prevents duplicate OTP spam, and rejects wrong OTP codes', () => {
  const inCheck = normalizePhoneWithCountryCode('9823012345', '+91');
  assert.equal(inCheck.valid, true);
  assert.equal(inCheck.e164, '+919823012345');

  const badInCheck = normalizePhoneWithCountryCode('12345', '+91');
  assert.equal(badInCheck.valid, false);

  const usCheck = normalizePhoneWithCountryCode('4155551234', '+1');
  assert.equal(usCheck.valid, true);
  assert.equal(usCheck.e164, '+14155551234');

  const regFile = makeTempRegistryPath('otp-guards');
  try {
    const engine = new RoleAuthEngine({ registryFile: regFile, legacyStudentFile: null });
    engine.syncAccounts([
      {
        uid: 'stu_acc2026099',
        role: 'student',
        memberCode: 'ACC2026099',
        phone: '9823012399',
        displayName: 'Kabir Shah',
      },
    ]);

    const first = engine.prepareOtpRequest({
      identifier: '9823012399',
      countryCode: '+91',
      purpose: 'first_login',
    });
    assert.equal(first.ok, true);
    if (!first.ok) throw new Error('Expected first OTP request to succeed');

    // Duplicate rapid OTP request triggers 429 cooldown
    const second = engine.prepareOtpRequest({
      identifier: '9823012399',
      countryCode: '+91',
      purpose: 'first_login',
    });
    assert.equal(second.ok, false);
    if (second.ok) throw new Error('Expected duplicate OTP request to trigger cooldown');
    assert.equal(second.statusCode, 429);
    assert.ok((second.retryAfterSeconds || 0) > 0);

    // Wrong OTP is rejected with 401
    const wrong = engine.verifyOtpAndSetPassword({
      identifier: '9823012399',
      otp: '000000',
      newPassword: 'Password123',
    });
    assert.equal(wrong.statusCode, 401);

    // Active Teacher check works cleanly
    engine.syncAccounts([
      {
        uid: 'tch_active_1',
        role: 'teacher',
        memberCode: 'TCH2026099',
        email: 'teacher99@staff.adityacoaching.in',
        phone: '9823099988',
        displayName: 'Prof. Nair',
      },
    ]);
    assert.equal(engine.isActiveTeacherAccount('tch_active_1'), true);
    assert.equal(engine.isActiveTeacherAccount(undefined, 'teacher99@staff.adityacoaching.in'), true);
    assert.equal(engine.isActiveTeacherAccount('stu_acc2026099'), false);
  } finally {
    fs.rmSync(regFile, { force: true });
  }
});

function makeTempRegistryPath(label: string): string {
  return path.join(os.tmpdir(), `acc-test-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
}

test('RoleAuthEngine migrates legacy acc-student-auth-registry.json and preserves existing students', () => {
  const legacyFile = makeTempRegistryPath('legacy');
  const nextFile = makeTempRegistryPath('migrated');
  try {
    fs.writeFileSync(
      legacyFile,
      JSON.stringify({
        hmacSecret: 'test-secret-hex',
        ownerUids: ['owner_1'],
        students: {
          stu_acc2026011: {
            uid: 'stu_acc2026011',
            admissionId: 'ACC2026011',
            email: 'acc2026011@students.adityacoaching.in',
            phone: '9823012345',
            displayName: 'Aarav Patil',
            status: 'active',
            isTestData: false,
            otpVerified: true,
            passwordSet: true,
            passwordHash: 'salt:hash',
          },
        },
      }),
      'utf8'
    );

    const engine = new RoleAuthEngine({ registryFile: nextFile, legacyStudentFile: legacyFile });
    assert.equal(engine.isOwnerUid('owner_1'), true);
    const migrated = engine.getAccountByUid('stu_acc2026011');
    assert.ok(migrated);
    assert.equal(migrated.role, 'student');
    assert.equal(migrated.memberCode, 'ACC2026011');
    assert.equal(migrated.invitationStatus, 'activated');
  } finally {
    fs.rmSync(legacyFile, { force: true });
    fs.rmSync(nextFile, { force: true });
  }
});

test('RoleAuthEngine issues CSPRNG hashed invitations, enforces role lock, rotates on resend, and marks single-use activation', () => {
  const regFile = makeTempRegistryPath('lifecycle');
  try {
    const engine = new RoleAuthEngine({ registryFile: regFile, legacyStudentFile: null });
    engine.syncAccounts([
      {
        uid: 'stu_acc2026011',
        role: 'student',
        memberCode: 'ACC2026011',
        admissionId: 'ACC2026011',
        phone: '9823012345',
        displayName: 'Aarav Patil',
      },
      {
        uid: 'tch_tch2026001',
        role: 'teacher',
        memberCode: 'TCH2026001',
        phone: '9823054321',
        displayName: 'Prof. Kulkarni',
      },
      {
        uid: 'par_par2026001',
        role: 'parent',
        memberCode: 'PAR2026001',
        phone: '9823099999',
        displayName: 'Meera Patil',
        linkedStudentIds: ['stu_acc2026011'],
        linkedStudentNames: ['Aarav Patil (ACC2026011)'],
      },
    ]);

    // 1. Issue Teacher invitation token & ensure raw token is NOT stored verbatim in JSON
    const issued1 = engine.issueInvitation({ uid: 'tch_tch2026001' });
    assert.equal(issued1.ok, true);
    if (!issued1.ok) throw new Error('Expected issueInvitation to succeed');

    const rawFileContent = fs.readFileSync(regFile, 'utf8');
    assert.equal(rawFileContent.includes(issued1.token), false);
    assert.equal(rawFileContent.includes(hashInviteToken(issued1.token)), true);

    // 2. Mark sent & resolve token
    const sent = engine.markInvitationSent('tch_tch2026001', issued1.tokenId);
    assert.equal(sent.invitationStatus, 'sent');

    const resolved1 = engine.resolveInvitationToken(issued1.token);
    assert.equal(resolved1.valid, true);
    assert.equal(resolved1.role, 'teacher');
    assert.equal(resolved1.memberCode, 'TCH2026001');
    assert.equal(resolved1.canActivate, true);

    // 3. Cross-role login spoofing rejection (Student identifier on Teacher invite link)
    const crossLookup = engine.lookupAccount({
      identifier: '9823012345',
      expectedRole: 'teacher',
      inviteToken: issued1.token,
    });
    assert.equal(crossLookup.statusCode, 403);

    // 4. Resend rotates token and revokes the previous token
    const issued2 = engine.issueInvitation({ uid: 'tch_tch2026001' });
    assert.equal(issued2.ok, true);
    if (!issued2.ok) throw new Error('Expected resend issueInvitation to succeed');
    assert.notEqual(issued2.token, issued1.token);
    assert.equal(engine.resolveInvitationToken(issued1.token).valid, false);
    assert.equal(engine.resolveInvitationToken(issued2.token).valid, true);

    // 5. First-time OTP + self-password setup consumes activation token (single-use)
    const otpReq = engine.prepareOtpRequest({
      identifier: '9823054321',
      purpose: 'first_login',
      expectedRole: 'teacher',
      inviteToken: issued2.token,
    });
    assert.equal(otpReq.ok, true);
    if (!otpReq.ok) throw new Error('Expected OTP request to succeed');

    const verified = engine.verifyOtpAndSetPassword({
      identifier: 'TCH2026001',
      otp: otpReq.otp,
      newPassword: 'StrongPassword123',
      expectedRole: 'teacher',
      inviteToken: issued2.token,
    });
    assert.equal(verified.statusCode, 200);
    assert.equal(verified.body.role, 'teacher');
    assert.equal(verified.body.invitationStatus, 'activated');

    // Second first_login activation request on already-consumed link is blocked
    const replayOtp = engine.prepareOtpRequest({
      identifier: '9823054321',
      purpose: 'first_login',
      expectedRole: 'teacher',
      inviteToken: issued2.token,
    });
    assert.equal(replayOtp.ok, false);
    assert.equal(replayOtp.statusCode, 409);

    // Returning password sign-in on that Teacher link still succeeds
    const loginOk = engine.loginVerify({
      identifier: '9823054321',
      password: 'StrongPassword123',
      expectedRole: 'teacher',
      inviteToken: issued2.token,
    });
    assert.equal(loginOk.statusCode, 200);
    assert.equal(loginOk.body.status, 'ok');
    assert.equal(loginOk.body.role, 'teacher');

    // 6. Owner revoke blocks invitation link immediately
    const parentIssued = engine.issueInvitation({ uid: 'par_par2026001' });
    assert.equal(parentIssued.ok, true);
    if (!parentIssued.ok) throw new Error('Expected parent invite');
    const resolvedParent = engine.resolveInvitationToken(parentIssued.token);
    assert.equal(resolvedParent.valid, true);
    assert.deepEqual(resolvedParent.linkedStudentNames, ['Aarav Patil (ACC2026011)']);

    engine.revokeInvitationsForUser('par_par2026001');
    const revokedResolved = engine.resolveInvitationToken(parentIssued.token);
    assert.equal(revokedResolved.valid, false);
    assert.equal(revokedResolved.revoked, true);

    // 7. Owner disable blocks teacher login, re-activate + reset clears credentials
    engine.resetOrManageAccount({
      uid: 'tch_tch2026001',
      status: 'inactive',
      resetCredentials: false,
    });
    const disabledLogin = engine.loginVerify({
      identifier: '9823054321',
      password: 'StrongPassword123',
      expectedRole: 'teacher',
    });
    assert.equal(disabledLogin.statusCode, 403);

    engine.resetOrManageAccount({
      uid: 'tch_tch2026001',
      status: 'active',
      resetCredentials: true,
    });
    const afterReset = engine.loginVerify({
      identifier: '9823054321',
      password: 'StrongPassword123',
      expectedRole: 'teacher',
    });
    assert.equal(afterReset.statusCode, 200);
    assert.equal(afterReset.body.status, 'otp_required');
  } finally {
    fs.rmSync(regFile, { force: true });
  }
});

test('RoleAuthEngine rejects expired invitation tokens', () => {
  const regFile = makeTempRegistryPath('expiry');
  try {
    const engine = new RoleAuthEngine({ registryFile: regFile, legacyStudentFile: null });
    engine.syncAccounts([
      {
        uid: 'stu_acc2026012',
        role: 'student',
        memberCode: 'ACC2026012',
        phone: '9823012346',
        displayName: 'Diya Joshi',
      },
    ]);
    const issued = engine.issueInvitation({ uid: 'stu_acc2026012', expiresInMs: -5000 });
    assert.equal(issued.ok, true);
    if (!issued.ok) throw new Error('Expected issueInvitation');
    const resolved = engine.resolveInvitationToken(issued.token);
    assert.equal(resolved.valid, false);
    assert.equal(resolved.expired, true);
  } finally {
    fs.rmSync(regFile, { force: true });
  }
});

test('RoleAuthEngine keeps new teachers in pending_verification until OTP activation transitions them to active', () => {
  const regFile = makeTempRegistryPath('pending-teacher');
  try {
    const engine = new RoleAuthEngine({ registryFile: regFile, legacyStudentFile: null });
    engine.syncAccounts([
      {
        uid: 'tch_pending_1',
        role: 'teacher',
        memberCode: 'TCH2026088',
        phone: '9823088877',
        displayName: 'Prof. Mehta',
        status: 'pending_verification',
      },
      {
        uid: 'tch_inactive_1',
        role: 'teacher',
        memberCode: 'TCH2026089',
        phone: '9823088878',
        displayName: 'Prof. Disabled',
        status: 'inactive',
      },
    ]);

    const pendingRecord = engine.getAccountByUid('tch_pending_1');
    assert.equal(pendingRecord?.status, 'pending_verification');

    // Password login before activation responds with otp_required
    const beforeActivation = engine.loginVerify({
      identifier: '9823088877',
      password: 'AnyPassword123',
      expectedRole: 'teacher',
    });
    assert.equal(beforeActivation.statusCode, 200);
    assert.equal(beforeActivation.body.status, 'otp_required');

    // Inactive teacher stays strictly blocked (403)
    const inactiveAttempt = engine.prepareOtpRequest({
      identifier: '9823088878',
      purpose: 'first_login',
      expectedRole: 'teacher',
    });
    assert.equal(inactiveAttempt.ok, false);
    assert.equal(inactiveAttempt.statusCode, 403);

    // Pending teacher completes OTP + password activation -> status becomes active
    const otpReq = engine.prepareOtpRequest({
      identifier: '9823088877',
      purpose: 'first_login',
      expectedRole: 'teacher',
    });
    assert.equal(otpReq.ok, true);
    if (!otpReq.ok) throw new Error('Expected OTP request for pending teacher to succeed');

    const activated = engine.verifyOtpAndSetPassword({
      identifier: 'TCH2026088',
      otp: otpReq.otp,
      newPassword: 'TeacherPassword2026',
      expectedRole: 'teacher',
    });
    assert.equal(activated.statusCode, 200);
    assert.equal(engine.getAccountByUid('tch_pending_1')?.status, 'active');

    const afterActivation = engine.loginVerify({
      identifier: '9823088877',
      password: 'TeacherPassword2026',
      expectedRole: 'teacher',
    });
    assert.equal(afterActivation.statusCode, 200);
    assert.equal(afterActivation.body.status, 'ok');
  } finally {
    fs.rmSync(regFile, { force: true });
  }
});

test('Teacher login resolves mobile, Teacher ID, and Gmail to same account; blocks Owner credentials and prevents duplicates/status revert', () => {
  const regFile = makeTempRegistryPath('teacher-3way-auth');
  try {
    const engine = new RoleAuthEngine({ registryFile: regFile, legacyStudentFile: null });

    // 1. Owner creates teacher (pending_verification)
    engine.syncAccounts([
      {
        uid: 'tch_tch2026101',
        role: 'teacher',
        memberCode: 'TCH2026101',
        email: 'anita.deshmukh@gmail.com',
        phone: '9823112233',
        displayName: 'Prof. Anita Deshmukh',
        status: 'pending_verification',
      },
    ]);

    // 2. Owner credentials MUST be rejected on Teacher Portal across all endpoints (HTTP 403)
    for (const ownerCred of [
      'ak7378364461@gmail.com',
      '2018adityakamble@gmail.com',
      '7840949945',
      '+91 7840949945',
    ]) {
      assert.equal(
        engine.lookupAccount({ identifier: ownerCred, expectedRole: 'teacher' }).statusCode,
        403
      );
      const otpBlocked = engine.prepareOtpRequest({
        identifier: ownerCred,
        purpose: 'first_login',
        expectedRole: 'teacher',
      });
      assert.equal(otpBlocked.ok, false);
      if (!otpBlocked.ok) assert.equal(otpBlocked.statusCode, 403);
      assert.equal(
        engine.verifyOtpAndSetPassword({
          identifier: ownerCred,
          otp: '123456',
          newPassword: 'Password123',
          expectedRole: 'teacher',
        }).statusCode,
        403
      );
      assert.equal(
        engine.loginVerify({
          identifier: ownerCred,
          password: 'Password123',
          expectedRole: 'teacher',
        }).statusCode,
        403
      );
    }

    // 3. Teacher requests OTP & completes activation -> status flips to active
    const otpReq = engine.prepareOtpRequest({
      identifier: '9823112233',
      purpose: 'first_login',
      expectedRole: 'teacher',
    });
    assert.equal(otpReq.ok, true);
    if (!otpReq.ok) throw new Error('Expected OTP request to succeed');

    const verified = engine.verifyOtpAndSetPassword({
      identifier: 'TCH2026101',
      otp: otpReq.otp,
      newPassword: 'SecureTeacherPass!9',
      expectedRole: 'teacher',
    });
    assert.equal(verified.statusCode, 200);
    assert.equal(verified.body.uid, 'tch_tch2026101');
    assert.equal(engine.getAccountByUid('tch_tch2026101')?.status, 'active');

    // Replay of consumed OTP fails
    const replay = engine.verifyOtpAndSetPassword({
      identifier: 'TCH2026101',
      otp: otpReq.otp,
      newPassword: 'AnotherPassword!9',
      expectedRole: 'teacher',
    });
    assert.equal(replay.statusCode, 400);

    // 4. All 3 identifiers resolve to the EXACT same teacher account
    const byMobile = engine.loginVerify({
      identifier: '9823112233',
      password: 'SecureTeacherPass!9',
      expectedRole: 'teacher',
    });
    const byCode = engine.loginVerify({
      identifier: 'tch2026101',
      password: 'SecureTeacherPass!9',
      expectedRole: 'teacher',
    });
    const byGmail = engine.loginVerify({
      identifier: 'ANITA.DESHMUKH@GMAIL.COM',
      password: 'SecureTeacherPass!9',
      expectedRole: 'teacher',
    });

    for (const res of [byMobile, byCode, byGmail]) {
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.status, 'ok');
      assert.equal(res.body.role, 'teacher');
      assert.equal(res.body.memberCode, 'TCH2026101');
      assert.equal(res.body.email, 'anita.deshmukh@gmail.com');
    }

    // 5. Re-syncing stale pending_verification doc or duplicate UID with same phone/code/email MUST NOT revert status or create duplicates
    engine.syncAccounts([
      {
        uid: 'tch_duplicate_uid_attempt',
        role: 'teacher',
        memberCode: 'TCH2026101',
        email: 'anita.deshmukh@gmail.com',
        phone: '9823112233',
        displayName: 'Prof. Anita Deshmukh',
        status: 'pending_verification',
      },
    ]);
    assert.equal(engine.getAccountByUid('tch_duplicate_uid_attempt'), null);
    assert.equal(engine.getAccountByUid('tch_tch2026101')?.status, 'active');
    assert.equal(engine.getAccountByUid('tch_tch2026101')?.otpVerified, true);
    assert.equal(engine.getAccountByUid('tch_tch2026101')?.passwordSet, true);
  } finally {
    fs.rmSync(regFile, { force: true });
  }
});


