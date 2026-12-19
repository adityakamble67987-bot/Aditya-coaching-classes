import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canEditUserAvatar,
  computeParentInviteDisplayStatus,
  DEFAULT_AVATAR_IMAGES,
  getInitials,
  inferStudentGender,
  isSafePhotoUrl,
  MAX_PHOTO_URL_CHARS,
  resolveAvatarInfo,
  resolveDefaultAvatarType,
} from './avatars';

test('inferStudentGender respects explicit gender and infers common names', () => {
  assert.equal(inferStudentGender('Aarav Deshmukh', 'girl'), 'girl');
  assert.equal(inferStudentGender('Ananya Sharma', 'boy'), 'boy');
  assert.equal(inferStudentGender('Ananya Sharma'), 'girl');
  assert.equal(inferStudentGender('Diya Joshi'), 'girl');
  assert.equal(inferStudentGender('Rohan Kulkarni'), 'boy');
  assert.equal(inferStudentGender(''), 'boy');
});

test('resolveDefaultAvatarType maps each portal role and student gender accurately', () => {
  assert.equal(resolveDefaultAvatarType('owner'), 'owner');
  assert.equal(resolveDefaultAvatarType('teacher'), 'teacher');
  assert.equal(resolveDefaultAvatarType('parent'), 'parent');
  assert.equal(resolveDefaultAvatarType('student', 'boy'), 'boy');
  assert.equal(resolveDefaultAvatarType('student', 'girl'), 'girl');
  assert.equal(resolveDefaultAvatarType('student', undefined, 'Ananya Iyer'), 'girl');
  assert.equal(resolveDefaultAvatarType('student', undefined, 'Aarav Patil'), 'boy');
});

test('isSafePhotoUrl accepts https and safe raster data URLs and rejects unsafe payloads', () => {
  assert.equal(isSafePhotoUrl('https://cdn.adityacoaching.in/photo.jpg'), true);
  assert.equal(isSafePhotoUrl('data:image/jpeg;base64,/9j/4AAQ'), true);
  assert.equal(isSafePhotoUrl('data:image/png;base64,iVBORw0K'), true);
  assert.equal(isSafePhotoUrl('data:image/webp;base64,UklGRg=='), true);
  assert.equal(isSafePhotoUrl('javascript:alert(1)'), false);
  assert.equal(isSafePhotoUrl('http://insecure.example.com/a.jpg'), false);
  assert.equal(isSafePhotoUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafePhotoUrl(`https://example.com/${'a'.repeat(MAX_PHOTO_URL_CHARS)}`), false);
  assert.equal(isSafePhotoUrl(''), false);
});

test('resolveAvatarInfo prefers valid uploaded photoURL, otherwise uses role/gender default', () => {
  const customPhoto = 'data:image/jpeg;base64,/9j/customphoto';
  const customInfo = resolveAvatarInfo({
    role: 'student',
    gender: 'girl',
    photoURL: customPhoto,
    displayName: 'Ananya',
  });
  assert.equal(customInfo.isCustom, true);
  assert.equal(customInfo.avatarType, 'custom');
  assert.equal(customInfo.src, customPhoto);

  const girlInfo = resolveAvatarInfo({
    role: 'student',
    gender: 'girl',
    photoURL: 'javascript:alert(1)',
    displayName: 'Ananya',
  });
  assert.equal(girlInfo.isCustom, false);
  assert.equal(girlInfo.avatarType, 'girl');
  assert.equal(girlInfo.src, DEFAULT_AVATAR_IMAGES.girl);

  const boyInfo = resolveAvatarInfo({
    role: 'student',
    gender: 'boy',
    displayName: 'Aarav',
  });
  assert.equal(boyInfo.avatarType, 'boy');
  assert.equal(boyInfo.needsCircleZoom, true);

  const parentInfo = resolveAvatarInfo({
    role: 'parent',
    displayName: 'Meera Patil',
  });
  assert.equal(parentInfo.avatarType, 'parent');
  assert.equal(parentInfo.needsCircleZoom, true);
});

test('canEditUserAvatar restricts edits to Owner or the user themselves', () => {
  assert.equal(canEditUserAvatar({ uid: 'owner_1', role: 'owner' }, 'stu_1'), true);
  assert.equal(canEditUserAvatar({ uid: 'stu_1', role: 'student' }, 'stu_1'), true);
  assert.equal(canEditUserAvatar({ uid: 'tch_1', role: 'teacher' }, 'stu_1'), false);
  assert.equal(canEditUserAvatar({ uid: 'par_1', role: 'parent' }, 'stu_1'), false);
  assert.equal(canEditUserAvatar(null, 'stu_1'), false);
});

test('computeParentInviteDisplayStatus returns exact status labels including expiry', () => {
  const now = Date.parse('2026-12-19T12:00:00Z');
  assert.equal(computeParentInviteDisplayStatus('activated', '2026-12-01T00:00:00Z', now), 'Activated');
  assert.equal(computeParentInviteDisplayStatus('revoked', '2026-12-25T00:00:00Z', now), 'Revoked');
  assert.equal(computeParentInviteDisplayStatus('sent', '2026-12-18T00:00:00Z', now), 'Expired');
  assert.equal(computeParentInviteDisplayStatus('sent', '2026-12-25T00:00:00Z', now), 'Sent');
  assert.equal(computeParentInviteDisplayStatus('pending', '2026-12-25T00:00:00Z', now), 'Not Sent');
  assert.equal(computeParentInviteDisplayStatus(undefined, undefined, now), 'Not Sent');
  assert.equal(getInitials('Aditya Kamble'), 'AK');
});
