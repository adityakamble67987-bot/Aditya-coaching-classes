import { useState, type ReactNode } from 'react';
import {
  Award,
  BarChart3,
  Bell,
  CalendarCheck2,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  MessageCircle,
  MoreHorizontal,
  Search,
  Settings,
  Shield,
  Sliders,
  User,
  Users,
  Video,
  X,
} from 'lucide-react';
import type { Institute, UserProfile, UserRole } from '../types/meridian';
import {
  getAccessiblePortals,
  GLOBAL_SETTINGS_LINKS,
  PORTAL_DEFINITIONS,
  type NavIconKey,
  type SettingsSection,
} from '../utils/navigation';
import { UserAvatar } from './UserAvatar';
import { BrandLogo, BRAND_SLOGAN } from './BrandLogo';

interface GlobalShellProps {
  institute: Institute;
  currentUser: UserProfile;
  activePortal: UserRole;
  activeTab: string;
  unreadNotificationsCount: number;
  sandboxMode?: boolean;
  onExitSandbox?: () => void;
  accountSwitcher?: ReactNode;
  onSelectPortal: (portal: UserRole) => void;
  onSelectTab: (tabId: string) => void;
  onOpenSettingsSection: (section: SettingsSection) => void;
  onLogout: () => Promise<void>;
  children: ReactNode;
}

const NAV_ICON_MAP: Record<NavIconKey, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  people: Users,
  batches: Layers,
  timetable: CalendarClock,
  fees: CreditCard,
  attendance: CalendarCheck2,
  tests: Award,
  notifications: Bell,
  messaging: MessageCircle,
  performance: BarChart3,
  live_classes: Video,
  subjects: GraduationCap,
  academics: FileText,
  account: Settings,
};

export function GlobalShell({
  institute,
  currentUser,
  activePortal,
  activeTab,
  unreadNotificationsCount,
  sandboxMode = false,
  onExitSandbox,
  accountSwitcher,
  onSelectPortal,
  onSelectTab,
  onOpenSettingsSection,
  onLogout,
  children,
}: GlobalShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [navQuery, setNavQuery] = useState('');

  const accessiblePortals = getAccessiblePortals(currentUser.role);
  const currentPortalMeta = PORTAL_DEFINITIONS[activePortal];
  const currentTabMeta =
    currentPortalMeta.tabs.find((t) => t.id === activeTab) || currentPortalMeta.tabs[0];

  const isOwner = currentUser.role === 'owner';
  const roleSettingsLinks = isOwner
    ? GLOBAL_SETTINGS_LINKS
    : GLOBAL_SETTINGS_LINKS.filter((item) => item.id === 'profile' || item.id === 'notifications');

  const normalizedQuery = navQuery.trim().toLowerCase();
  const visibleTabs = normalizedQuery
    ? currentPortalMeta.tabs.filter(
        (t) =>
          t.label.toLowerCase().includes(normalizedQuery) ||
          t.group.toLowerCase().includes(normalizedQuery)
      )
    : currentPortalMeta.tabs;

  const groupedTabs: Array<{ group: string; items: typeof currentPortalMeta.tabs }> = [];
  for (const tab of visibleTabs) {
    const existing = groupedTabs.find((g) => g.group === tab.group);
    if (existing) {
      existing.items.push(tab);
    } else {
      groupedTabs.push({ group: tab.group, items: [tab] });
    }
  }

  const mobilePinnedTabs = currentPortalMeta.mobilePinIds
    .map((id) => currentPortalMeta.tabs.find((t) => t.id === id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  function handleNavigate(tabId: string) {
    onSelectTab(tabId);
    setDrawerOpen(false);
  }

  function handleSwitchPortal(portalId: UserRole) {
    onSelectPortal(portalId);
    setDrawerOpen(false);
  }

  function handleSettingsJump(sec: SettingsSection) {
    onOpenSettingsSection(sec);
    setDrawerOpen(false);
  }

  function openPortalNotifications() {
    if (activePortal === 'owner') handleNavigate('notifications');
    else if (activePortal === 'teacher') handleNavigate('messaging');
    else if (activePortal === 'student') handleNavigate('notices');
    else handleNavigate('whatsapp');
  }

  const settingsIconMap: Record<SettingsSection, typeof User> = {
    profile: User,
    institute: Sliders,
    notifications: Bell,
    security: Shield,
  };

  function BrandMark({ size = 'sm' }: { size?: 'xs' | 'sm' | 'md' }) {
    return (
      <BrandLogo
        logoUrl={institute.logoUrl}
        alt={institute.name}
        size={size}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0B2545] flex">
      {/* Desktop Left Sidebar */}
      <aside
        aria-label="Desktop sidebar navigation"
        className={`hidden lg:flex flex-col shrink-0 sticky top-0 h-screen bg-white border-r border-[#E2E8F0] transition-[width] duration-200 z-30 ${
          sidebarCollapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        <div className="h-1 brand-accent-bar shrink-0" aria-hidden="true" />
        <div className="h-16 px-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => handleNavigate('dashboard')}
            className="flex items-center gap-2.5 min-w-0 cursor-pointer text-left"
          >
            <BrandMark size={sidebarCollapsed ? 'xs' : 'sm'} />
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <p className="font-display text-sm font-extrabold text-[#0B2545] truncate leading-tight">
                  {institute.name}
                </p>
                <p className="text-[10px] text-[#EA580C] font-medium italic truncate leading-tight">
                  {BRAND_SLOGAN}
                </p>
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-7 h-7 rounded-md border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] flex items-center justify-center text-[#64748B] hover:text-[#0F172A] shrink-0 cursor-pointer"
          >
            {sidebarCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Owner Portal Switcher */}
        {accessiblePortals.length > 1 && !sidebarCollapsed && (
          <div className="px-3 pt-3 pb-2.5 border-b border-[#E2E8F0]">
            <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Switch Portal View
            </p>
            <div className="grid grid-cols-2 gap-1 bg-[#F1F5F9] p-1 rounded-lg border border-[#E2E8F0]">
              {accessiblePortals.map((p) => {
                const active = activePortal === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSwitchPortal(p.id)}
                    className={`min-h-[32px] px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1D4ED8] text-white font-semibold shadow-xs'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {p.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Quick Search Menu */}
        {!sidebarCollapsed && (
          <div className="px-3 pt-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={navQuery}
                onChange={(e) => setNavQuery(e.target.value)}
                placeholder="Find a page..."
                aria-label="Find a page"
                className="input-field w-full pl-8 pr-3 py-1.5 text-xs"
              />
            </div>
          </div>
        )}

        {/* Grouped Navigation Menu */}
        <nav aria-label="Primary portal navigation" className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
          {groupedTabs.map((section) => (
            <div key={section.group} className="space-y-1">
              {!sidebarCollapsed && (
                <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                  {section.group}
                </p>
              )}
              {section.items.map((tab) => {
                const Icon = NAV_ICON_MAP[tab.icon] || LayoutDashboard;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    title={tab.label}
                    onClick={() => handleNavigate(tab.id)}
                    className={`w-full min-h-[38px] px-2.5 py-2 rounded-lg text-xs flex items-center gap-2.5 transition-colors whitespace-nowrap cursor-pointer ${
                      sidebarCollapsed ? 'justify-center' : 'justify-start'
                    } ${
                      active
                        ? 'bg-[#EFF6FF] text-[#1D4ED8] font-semibold border border-[#BFDBFE]'
                        : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] border border-transparent'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {!sidebarCollapsed && <span className="truncate">{tab.label}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Sidebar Footer: User & Sign Out */}
        <div className="p-3 border-t border-[#E2E8F0] space-y-2 bg-[#F8FAFC]/70">
          {!sidebarCollapsed ? (
            <div className="px-2 py-1 flex items-center gap-2.5 min-w-0">
              <UserAvatar user={currentUser} size="sm" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#0F172A] truncate">
                  {currentUser.displayName}
                </p>
                <p className="text-[11px] uppercase tracking-wider text-[#1D4ED8] font-semibold">
                  {currentUser.role}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex justify-center py-0.5">
              <UserAvatar user={currentUser} size="xs" />
            </div>
          )}

          <button
            type="button"
            onClick={() => void onLogout()}
            aria-label="Logout"
            className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:border-[#FECACA] hover:bg-[#FEF2F2] text-xs font-semibold text-[#475569] hover:text-[#DC2626] flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            {!sidebarCollapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Top Bar */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-[#E2E8F0]">
          <div className="h-1 brand-accent-bar" aria-hidden="true" />
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 lg:h-[60px] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                aria-label={drawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={drawerOpen}
                onClick={() => setDrawerOpen((prev) => !prev)}
                className="lg:hidden min-w-[42px] min-h-[42px] rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#0B2545] flex items-center justify-center shrink-0 cursor-pointer"
              >
                {drawerOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>

              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => handleNavigate('dashboard')}
                  className="lg:hidden flex items-center gap-2 text-left w-full min-w-0 cursor-pointer pr-1"
                >
                  <BrandMark size="xs" />
                  <span className="font-display text-sm sm:text-base font-extrabold tracking-tight text-[#0B2545] whitespace-nowrap block truncate">
                    {institute.name}
                  </span>
                </button>
                <div className="hidden lg:flex items-center gap-2 text-xs text-[#64748B]">
                  <span className="text-[#0B2545] font-bold whitespace-nowrap">
                    {currentPortalMeta.label}
                  </span>
                  <span aria-hidden="true" className="text-[#F97316] font-bold">/</span>
                  <span className="text-[#475569] font-semibold whitespace-nowrap">
                    {currentTabMeta?.label || 'Overview'}
                  </span>
                  <span aria-hidden="true" className="text-[#CBD5E1] ml-1">•</span>
                  <span className="text-[11px] font-medium text-[#EA580C] italic whitespace-nowrap truncate">
                    {BRAND_SLOGAN}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={openPortalNotifications}
                aria-label="Notifications"
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Bell className="w-4 h-4 text-[#1D4ED8]" />
                <span className="hidden sm:inline">Alerts</span>
                {unreadNotificationsCount > 0 && (
                  <span className="font-mono-tabular text-[11px] bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] px-1.5 py-0.5 rounded-full font-bold">
                    {unreadNotificationsCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleSettingsJump('profile')}
                aria-label="Open settings"
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Settings className="w-4 h-4 text-[#475569]" />
                <span className="hidden sm:inline">Settings</span>
              </button>

              <button
                type="button"
                onClick={() => void onLogout()}
                aria-label="Logout session"
                className="lg:hidden min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#FEF2F2] text-xs font-medium text-[#475569] hover:text-[#DC2626] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Mobile / Tablet Slide-Over Drawer */}
        {drawerOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <div
              className="fixed inset-0 bg-[#0F172A]/45 backdrop-blur-xs"
              onClick={() => setDrawerOpen(false)}
              aria-hidden="true"
            />

            <aside
              aria-label="Global portal and settings menu"
              className="relative z-50 w-80 max-w-[88vw] h-full bg-white border-r border-[#E2E8F0] flex flex-col overflow-y-auto shadow-2xl"
            >
              <div className="h-1 brand-accent-bar shrink-0" aria-hidden="true" />
              <div className="p-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <BrandMark size="sm" />
                  <div className="min-w-0">
                    <p className="font-display text-sm font-extrabold text-[#0B2545] truncate leading-tight">
                      {institute.name}
                    </p>
                    <p className="text-[10px] text-[#EA580C] italic font-medium truncate">
                      {BRAND_SLOGAN}
                    </p>
                    <p className="text-[11px] text-[#64748B] truncate">
                      {currentUser.displayName} ·{' '}
                      <span className="uppercase font-semibold text-[#0B2545]">{currentUser.role}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close drawer"
                  onClick={() => setDrawerOpen(false)}
                  className="min-w-[40px] min-h-[40px] rounded-lg border border-[#E2E8F0] bg-white flex items-center justify-center text-[#64748B] hover:text-[#0B2545] cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-5 flex-1">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={navQuery}
                    onChange={(e) => setNavQuery(e.target.value)}
                    placeholder="Find a page..."
                    aria-label="Find a page in menu"
                    className="input-field w-full pl-8 pr-3 py-2 text-xs"
                  />
                </div>

                {accessiblePortals.length > 1 && (
                  <div className="space-y-2">
                    <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Switch Portal
                    </p>
                    <div className="space-y-1">
                      {accessiblePortals.map((portal) => {
                        const isActive = activePortal === portal.id;
                        return (
                          <button
                            key={portal.id}
                            type="button"
                            onClick={() => handleSwitchPortal(portal.id)}
                            className={`w-full min-h-[42px] px-3 py-2 rounded-lg text-left text-xs flex items-center justify-between transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] font-semibold'
                                : 'text-[#334155] hover:bg-[#F8FAFC] border border-transparent'
                            }`}
                          >
                            <div>
                              <p>{portal.label}</p>
                              <p className="text-[11px] text-[#64748B] font-normal">
                                {portal.subtitle}
                              </p>
                            </div>
                            <ChevronRight className="w-4 h-4 shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="space-y-4">
                  {groupedTabs.map((section) => (
                    <div key={section.group} className="space-y-1">
                      <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                        {section.group}
                      </p>
                      {section.items.map((tab) => {
                        const Icon = NAV_ICON_MAP[tab.icon] || LayoutDashboard;
                        const isActive = activeTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => handleNavigate(tab.id)}
                            className={`w-full min-h-[42px] px-3 py-2 rounded-lg text-left text-xs flex items-center gap-2.5 transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-[#EFF6FF] text-[#1D4ED8] font-semibold border border-[#BFDBFE]'
                                : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC]'
                            }`}
                          >
                            <Icon className="w-4 h-4 shrink-0" />
                            <span>{tab.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>

                <div className="space-y-2 pt-3 border-t border-[#E2E8F0]">
                  <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                    Settings &amp; Account
                  </p>
                  <div className="space-y-1">
                    {roleSettingsLinks.map((item) => {
                      const Icon = settingsIconMap[item.id];
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSettingsJump(item.id)}
                          className="w-full min-h-[42px] px-3 py-2 rounded-lg text-left text-xs text-[#334155] hover:text-[#0F172A] hover:bg-[#F8FAFC] flex items-center gap-2.5 cursor-pointer"
                        >
                          <Icon className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="p-4 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => void onLogout()}
                  className="w-full min-h-[42px] px-4 py-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Logout</span>
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Main Workspace Container */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-5 pb-24 lg:py-8 animate-panel-in">
          {(sandboxMode || accountSwitcher) && (
            <div className="mb-5 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                {sandboxMode && (
                  <span className="px-2 py-0.5 rounded bg-white border border-[#F59E0B] text-[#B45309] font-bold uppercase tracking-wide whitespace-nowrap">
                    CLIENT PREVIEW
                  </span>
                )}
                <span className="text-[#78350F] font-medium">
                  {sandboxMode
                    ? 'Interactive Preview — sign in with Google to manage live Cloud Firestore records.'
                    : 'Inspecting workspace account view:'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {accountSwitcher}
                {sandboxMode && onExitSandbox && (
                  <button
                    type="button"
                    onClick={onExitSandbox}
                    className="min-h-[32px] px-3 py-1 rounded-lg border border-[#F59E0B] bg-white text-[#B45309] font-semibold hover:bg-[#FEF3C7] cursor-pointer whitespace-nowrap"
                  >
                    Exit Preview
                  </button>
                )}
              </div>
            </div>
          )}
          {children}
        </main>

        {/* Mobile Fixed Bottom Navigation Bar */}
        <nav
          aria-label="Mobile quick navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-white/95 backdrop-blur border-t border-[#E2E8F0] grid grid-cols-5 items-center px-1 shadow-md"
        >
          {mobilePinnedTabs.map((tab) => {
            const Icon = NAV_ICON_MAP[tab.icon] || LayoutDashboard;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleNavigate(tab.id)}
                className={`h-full flex flex-col items-center justify-center gap-1 px-1 transition-colors cursor-pointer ${
                  active ? 'text-[#1D4ED8] font-semibold' : 'text-[#64748B]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="text-[11px] whitespace-nowrap truncate max-w-full">
                  {tab.shortLabel}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="h-full flex flex-col items-center justify-center gap-1 px-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
          >
            <MoreHorizontal className="w-4 h-4 shrink-0" />
            <span className="text-[11px] font-medium whitespace-nowrap">More</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
