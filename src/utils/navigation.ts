import type { UserRole } from '../types/meridian';

export type NavIconKey =
  | 'dashboard'
  | 'people'
  | 'batches'
  | 'timetable'
  | 'fees'
  | 'attendance'
  | 'tests'
  | 'notifications'
  | 'messaging'
  | 'performance'
  | 'live_classes'
  | 'subjects'
  | 'academics'
  | 'account';

export interface PortalTabItem {
  id: string;
  label: string;
  shortLabel: string;
  group: string;
  icon: NavIconKey;
}

export interface PortalMeta {
  id: UserRole;
  label: string;
  shortLabel: string;
  subtitle: string;
  tabs: PortalTabItem[];
  mobilePinIds: string[];
}

export const PORTAL_DEFINITIONS: Record<UserRole, PortalMeta> = {
  owner: {
    id: 'owner',
    label: 'Owner Portal',
    shortLabel: 'Owner',
    subtitle: 'Institute Management',
    mobilePinIds: ['dashboard', 'people', 'fees', 'attendance'],
    tabs: [
      { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', group: 'Overview', icon: 'dashboard' },
      { id: 'people', label: 'Students & Staff', shortLabel: 'People', group: 'Management', icon: 'people' },
      { id: 'batches', label: 'Batches & Subjects', shortLabel: 'Batches', group: 'Management', icon: 'batches' },
      { id: 'timetable', label: 'Timetable', shortLabel: 'Timetable', group: 'Management', icon: 'timetable' },
      { id: 'attendance', label: 'Attendance & Reports', shortLabel: 'Attendance', group: 'Academic', icon: 'attendance' },
      { id: 'tests', label: 'Exams & Marks', shortLabel: 'Exams', group: 'Academic', icon: 'tests' },
      { id: 'homework', label: 'Homework', shortLabel: 'Homework', group: 'Academic', icon: 'academics' },
      { id: 'performance', label: 'Student Performance', shortLabel: 'Progress', group: 'Academic', icon: 'performance' },
      { id: 'live_classes', label: 'Online Classes', shortLabel: 'Classes', group: 'Academic', icon: 'live_classes' },
      { id: 'fees', label: 'Fees & Reports', shortLabel: 'Fees', group: 'Finance', icon: 'fees' },
      { id: 'notifications', label: 'Communication', shortLabel: 'Messages', group: 'Communication', icon: 'notifications' },
      { id: 'account', label: 'Settings', shortLabel: 'Settings', group: 'Settings', icon: 'account' },
    ],
  },
  teacher: {
    id: 'teacher',
    label: 'Teacher Portal',
    shortLabel: 'Teacher',
    subtitle: 'Classes & Grading',
    mobilePinIds: ['dashboard', 'attendance', 'live_classes', 'exams'],
    tabs: [
      { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', group: 'Workspace', icon: 'dashboard' },
      { id: 'classes', label: 'Batches & Schedule', shortLabel: 'Batches', group: 'Workspace', icon: 'batches' },
      { id: 'directory', label: 'Students', shortLabel: 'Students', group: 'Workspace', icon: 'people' },
      { id: 'attendance', label: 'Attendance', shortLabel: 'Attendance', group: 'Teaching', icon: 'attendance' },
      { id: 'homework', label: 'Homework & Materials', shortLabel: 'Homework', group: 'Teaching', icon: 'academics' },
      { id: 'live_classes', label: 'Online Classes', shortLabel: 'Classes', group: 'Teaching', icon: 'live_classes' },
      { id: 'exams', label: 'Exams & Marks', shortLabel: 'Exams', group: 'Evaluation', icon: 'tests' },
      { id: 'performance', label: 'Student Performance', shortLabel: 'Progress', group: 'Evaluation', icon: 'performance' },
      { id: 'fees', label: 'Fees & Alerts', shortLabel: 'Fees', group: 'Finance & Alerts', icon: 'fees' },
      { id: 'messaging', label: 'Communication', shortLabel: 'Messages', group: 'Communication', icon: 'messaging' },
      { id: 'account', label: 'Profile & Settings', shortLabel: 'Profile', group: 'Account', icon: 'account' },
    ],
  },
  student: {
    id: 'student',
    label: 'Student Portal',
    shortLabel: 'Student',
    subtitle: 'My Classes & Results',
    mobilePinIds: ['dashboard', 'live_classes', 'exams', 'history'],
    tabs: [
      { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', group: 'My Learning', icon: 'dashboard' },
      { id: 'subjects', label: 'My Subjects', shortLabel: 'Subjects', group: 'My Learning', icon: 'subjects' },
      { id: 'live_classes', label: 'Online Classes', shortLabel: 'Classes', group: 'Academics', icon: 'live_classes' },
      { id: 'homework', label: 'Homework', shortLabel: 'Homework', group: 'Academics', icon: 'academics' },
      { id: 'academics', label: 'Study Materials', shortLabel: 'Materials', group: 'Academics', icon: 'academics' },
      { id: 'exams', label: 'Exams & Results', shortLabel: 'Exams', group: 'Assessments', icon: 'tests' },
      { id: 'performance', label: 'Performance', shortLabel: 'Progress', group: 'Assessments', icon: 'performance' },
      { id: 'history', label: 'Attendance', shortLabel: 'Attendance', group: 'Records', icon: 'attendance' },
      { id: 'fees', label: 'Fees & Receipts', shortLabel: 'Fees', group: 'Records', icon: 'fees' },
      { id: 'notices', label: 'Messages & Alerts', shortLabel: 'Messages', group: 'Updates', icon: 'notifications' },
      { id: 'account', label: 'Profile & Settings', shortLabel: 'Profile', group: 'Account', icon: 'account' },
    ],
  },
  parent: {
    id: 'parent',
    label: 'Parent Portal',
    shortLabel: 'Parent',
    subtitle: 'Child Progress & Fees',
    mobilePinIds: ['dashboard', 'attendance', 'performance', 'fees'],
    tabs: [
      { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', group: 'Family Desk', icon: 'dashboard' },
      { id: 'attendance', label: 'Attendance & Alerts', shortLabel: 'Attendance', group: 'Monitoring', icon: 'attendance' },
      { id: 'homework', label: 'Homework & Materials', shortLabel: 'Homework', group: 'Academics', icon: 'academics' },
      { id: 'exams', label: 'Exam Results', shortLabel: 'Results', group: 'Academics', icon: 'tests' },
      { id: 'performance', label: 'Performance', shortLabel: 'Progress', group: 'Academics', icon: 'performance' },
      { id: 'live_classes', label: 'Online Classes', shortLabel: 'Classes', group: 'Academics', icon: 'live_classes' },
      { id: 'fees', label: 'Fees & Receipts', shortLabel: 'Fees', group: 'Finance & Alerts', icon: 'fees' },
      { id: 'communication', label: 'Communication', shortLabel: 'Messages', group: 'Communication', icon: 'messaging' },
      { id: 'account', label: 'Profile & Settings', shortLabel: 'Profile', group: 'Account', icon: 'account' },
    ],
  },
};

export type SettingsSection = 'profile' | 'institute' | 'notifications' | 'security';

export const GLOBAL_SETTINGS_LINKS: Array<{ id: SettingsSection; label: string }> = [
  { id: 'profile', label: 'Profile & Account Settings' },
  { id: 'institute', label: 'Institute Settings' },
  { id: 'notifications', label: 'Notification Settings' },
  { id: 'security', label: 'Security Settings' },
];

export function getAccessiblePortals(role: UserRole): PortalMeta[] {
  if (role === 'owner') {
    return [
      PORTAL_DEFINITIONS.owner,
      PORTAL_DEFINITIONS.teacher,
      PORTAL_DEFINITIONS.student,
      PORTAL_DEFINITIONS.parent,
    ];
  }
  return [PORTAL_DEFINITIONS[role]];
}

export function resolveValidPortalAndTab(
  userRole: UserRole,
  requestedPortal?: string,
  requestedTab?: string
): { portal: UserRole; tab: string } {
  const allowed = getAccessiblePortals(userRole).map((p) => p.id);
  const portal: UserRole =
    requestedPortal && allowed.includes(requestedPortal as UserRole)
      ? (requestedPortal as UserRole)
      : userRole;

  const normalizedRequestedTab =
    portal === 'parent' && requestedTab === 'whatsapp' ? 'communication' : requestedTab;

  const validTabs = PORTAL_DEFINITIONS[portal].tabs.map((t) => t.id);
  const tab =
    normalizedRequestedTab && validTabs.includes(normalizedRequestedTab)
      ? normalizedRequestedTab
      : 'dashboard';
  return { portal, tab };
}

export function parseHashRoute(hash: string): {
  portal?: string;
  tab?: string;
  settingsSection?: SettingsSection;
} {
  const cleaned = hash.replace(/^#\/?/, '').trim();
  if (!cleaned) return {};
  const parts = cleaned.split('/').filter(Boolean);
  if (parts[0] === 'settings') {
    const sec = parts[1] as SettingsSection | undefined;
    return {
      tab: 'account',
      settingsSection:
        sec && ['profile', 'institute', 'notifications', 'security'].includes(sec)
          ? sec
          : 'profile',
    };
  }
  return {
    portal: parts[0],
    tab: parts[1],
  };
}
