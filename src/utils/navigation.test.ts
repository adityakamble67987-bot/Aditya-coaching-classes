import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAccessiblePortals,
  parseHashRoute,
  PORTAL_DEFINITIONS,
  resolveValidPortalAndTab,
} from './navigation';

test('owner has access to all 4 portals while student/teacher/parent are role-scoped', () => {
  assert.equal(getAccessiblePortals('owner').length, 4);
  assert.deepEqual(getAccessiblePortals('teacher').map((p) => p.id), ['teacher']);
  assert.deepEqual(getAccessiblePortals('student').map((p) => p.id), ['student']);
  assert.deepEqual(getAccessiblePortals('parent').map((p) => p.id), ['parent']);
});

test('resolveValidPortalAndTab prevents unauthorized portal escalation and enables homework tab', () => {
  const studentTryingOwner = resolveValidPortalAndTab('student', 'owner', 'fees');
  assert.equal(studentTryingOwner.portal, 'student');
  assert.equal(studentTryingOwner.tab, 'fees');

  const ownerToTeacher = resolveValidPortalAndTab('owner', 'teacher', 'live_classes');
  assert.equal(ownerToTeacher.portal, 'teacher');
  assert.equal(ownerToTeacher.tab, 'live_classes');

  const homeworkRoute = resolveValidPortalAndTab('teacher', 'teacher', 'homework');
  assert.equal(homeworkRoute.portal, 'teacher');
  assert.equal(homeworkRoute.tab, 'homework');

  const badTab = resolveValidPortalAndTab('parent', 'parent', 'nonexistent');
  assert.equal(badTab.tab, 'dashboard');
});

test('parseHashRoute resolves portal, tab, and settings routes cleanly', () => {
  assert.deepEqual(parseHashRoute('#/teacher/attendance'), {
    portal: 'teacher',
    tab: 'attendance',
  });
  assert.deepEqual(parseHashRoute('#/settings/security'), {
    tab: 'account',
    settingsSection: 'security',
  });
  assert.ok(PORTAL_DEFINITIONS.student.tabs.some((t) => t.id === 'exams'));
  assert.ok(PORTAL_DEFINITIONS.parent.tabs.some((t) => t.id === 'live_classes'));
  assert.ok(PORTAL_DEFINITIONS.parent.tabs.some((t) => t.id === 'communication'));
  assert.ok(!PORTAL_DEFINITIONS.parent.tabs.some((t) => t.id === 'whatsapp'));
  assert.equal(resolveValidPortalAndTab('parent', 'parent', 'whatsapp').tab, 'communication');
  assert.ok(PORTAL_DEFINITIONS.owner.tabs.some((t) => t.id === 'homework'));
  assert.ok(PORTAL_DEFINITIONS.teacher.tabs.some((t) => t.id === 'homework'));
  assert.ok(PORTAL_DEFINITIONS.student.tabs.some((t) => t.id === 'homework'));
  assert.ok(PORTAL_DEFINITIONS.parent.tabs.some((t) => t.id === 'homework'));
});
