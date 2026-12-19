import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Bell,
  Building2,
  DatabaseBackup,
  Download,
  Lock,
  LogOut,
  ShieldCheck,
  Upload,
  User,
} from 'lucide-react';
import type { AvatarType, Institute, UserGender, UserProfile } from '../types/meridian';
import { ConfirmDialog, ToastBanner } from './ui/DesignSystem';
import { UserAvatar } from './UserAvatar';
import { resolveDefaultAvatarType } from '../utils/avatars';

interface AccountSettingsPanelProps {
  currentUser: UserProfile;
  institute: Institute;
  initialSection?: 'profile' | 'institute' | 'notifications' | 'security';
  onUpdateProfile?: (patch: {
    displayName: string;
    phone: string;
    gender?: UserGender;
    avatarType?: AvatarType;
    photoURL?: string;
    notifyOnAbsence: boolean;
    notifyOnNotices: boolean;
    notifyOnFees?: boolean;
    whatsappNotifications?: boolean;
    smsNotifications?: boolean;
    twoFactorEnabled?: boolean;
  }) => Promise<void>;
  onUpdateInstitute?: (patch: Partial<Institute>) => Promise<void>;
  onExportBackup?: () => string;
  onRestoreBackup?: (jsonText: string) => Promise<{ restoredCount: number; summary: string }>;
  onLogout?: () => Promise<void>;
}

export function AccountSettingsPanel({
  currentUser,
  institute,
  initialSection = 'profile',
  onUpdateProfile,
  onUpdateInstitute,
  onExportBackup,
  onRestoreBackup,
  onLogout,
}: AccountSettingsPanelProps) {
  const isOwner = currentUser.role === 'owner';

  const resolvedInitial: 'profile' | 'institute' | 'notifications' | 'security' =
    !isOwner && (initialSection === 'institute' || initialSection === 'security')
      ? 'profile'
      : initialSection;

  const [section, setSection] = useState<'profile' | 'institute' | 'notifications' | 'security'>(
    resolvedInitial
  );

  const [displayName, setDisplayName] = useState(currentUser.displayName);
  const [phone, setPhone] = useState(currentUser.phone || '');
  const [gender, setGender] = useState<UserGender | ''>(currentUser.gender || '');
  const [notifyOnAbsence, setNotifyOnAbsence] = useState(currentUser.notifyOnAbsence);
  const [notifyOnNotices, setNotifyOnNotices] = useState(currentUser.notifyOnNotices);
  const [notifyOnFees, setNotifyOnFees] = useState(currentUser.notifyOnFees ?? true);
  const [whatsappNotifications, setWhatsappNotifications] = useState(
    currentUser.whatsappNotifications ?? true
  );
  const [smsNotifications, setSmsNotifications] = useState(
    currentUser.smsNotifications ?? true
  );
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(currentUser.twoFactorEnabled ?? false);

  const [instName, setInstName] = useState(institute.name);
  const [instTagline, setInstTagline] = useState(institute.tagline || '');
  const [instPhone, setInstPhone] = useState(institute.phone || '');
  const [instEmail, setInstEmail] = useState(institute.email || '');
  const [instAddress, setInstAddress] = useState(institute.address || '');
  const [instLogoUrl, setInstLogoUrl] = useState(institute.logoUrl || '');
  const [subjectsInput, setSubjectsInput] = useState(
    (institute.subjectsCatalog || ['Physics', 'Chemistry', 'Mathematics', 'Biology']).join(', ')
  );
  const [instYear, setInstYear] = useState(institute.academicYear || '2026-2027');
  const [currencyCode, setCurrencyCode] = useState(institute.currencyCode || 'INR');
  const [whatsappEnabled, setWhatsappEnabled] = useState(institute.whatsappEnabled ?? true);
  const [whatsappCloudConfigured, setWhatsappCloudConfigured] = useState(
    institute.whatsappCloudConfigured ?? false
  );
  const [autoAbsenceAlert, setAutoAbsenceAlert] = useState(institute.autoAbsenceAlert ?? true);
  const [autoFeeReminder, setAutoFeeReminder] = useState(institute.autoFeeReminder ?? true);
  const [twoFactorRequired, setTwoFactorRequired] = useState(institute.twoFactorRequired ?? false);
  const [sessionTimeoutMinutes, setSessionTimeoutMinutes] = useState(
    institute.sessionTimeoutMinutes ?? 60
  );
  const [whatsappPhoneNumberId, setWhatsappPhoneNumberId] = useState(
    institute.whatsappPhoneNumberId || ''
  );
  const [smsProviderConfigured, setSmsProviderConfigured] = useState(
    institute.smsProviderConfigured ?? false
  );
  const [smsProviderName, setSmsProviderName] = useState(institute.smsProviderName || '');
  const [smsSenderId, setSmsSenderId] = useState(institute.smsSenderId || '');
  const [smsApiEndpoint, setSmsApiEndpoint] = useState(institute.smsApiEndpoint || '');
  const [overdueDailyLateFee, setOverdueDailyLateFee] = useState(
    String(institute.overdueDailyLateFee ?? 25)
  );
  const [instituteCode, setInstituteCode] = useState(institute.instituteCode || 'ACC-PUNE-01');
  const [saasPlan, setSaasPlan] = useState<NonNullable<Institute['saasPlan']>>(
    institute.saasPlan || 'enterprise'
  );
  const [maxStudents, setMaxStudents] = useState(String(institute.maxStudents ?? 1000));

  const [pendingRestoreJson, setPendingRestoreJson] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    if (!onUpdateProfile) return;
    setSaving(true);
    setErrorMsg(null);
    setSavedNotice(null);
    try {
      await onUpdateProfile({
        displayName: displayName.trim() || currentUser.displayName,
        phone: phone.trim(),
        ...(gender ? { gender } : {}),
        notifyOnAbsence,
        notifyOnNotices,
        notifyOnFees,
        whatsappNotifications,
        smsNotifications,
        twoFactorEnabled,
      });
      setSavedNotice('Settings saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveInstitute(e: FormEvent) {
    e.preventDefault();
    if (!onUpdateInstitute || !isOwner) return;
    setSaving(true);
    setErrorMsg(null);
    setSavedNotice(null);
    try {
      const parsedSubjects = subjectsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 40);
      await onUpdateInstitute({
        name: instName.trim() || institute.name,
        tagline: instTagline.trim(),
        phone: instPhone.trim(),
        email: instEmail.trim(),
        address: instAddress.trim(),
        logoUrl: instLogoUrl.trim() || undefined,
        subjectsCatalog: parsedSubjects.length > 0 ? parsedSubjects : undefined,
        academicYear: instYear.trim(),
        currencyCode,
        whatsappEnabled,
        whatsappCloudConfigured,
        autoAbsenceAlert,
        autoFeeReminder,
        twoFactorRequired,
        sessionTimeoutMinutes,
        whatsappPhoneNumberId: whatsappPhoneNumberId.trim() || undefined,
        smsProviderConfigured,
        smsProviderName: smsProviderName.trim() || undefined,
        smsSenderId: smsSenderId.trim() || undefined,
        smsApiEndpoint: smsApiEndpoint.trim() || undefined,
        overdueDailyLateFee: Math.max(0, Number(overdueDailyLateFee) || 0),
        instituteCode: instituteCode.trim().toUpperCase() || undefined,
        saasPlan,
        maxStudents: Math.max(10, Math.round(Number(maxStudents) || 500)),
      });
      setSavedNotice('Institute settings saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update institute settings.');
    } finally {
      setSaving(false);
    }
  }

  function handleDownloadBackup() {
    if (!onExportBackup) return;
    const jsonText = onExportBackup();
    const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(institute.instituteCode || 'aditya_coaching').toLowerCase()}_backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setSavedNotice('Backup file downloaded.');
  }

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setPendingRestoreJson(text);
    e.target.value = '';
  }

  const allTabs: Array<{ id: typeof section; label: string; icon: typeof User; ownerOnly?: boolean }> = [
    { id: 'profile', label: 'Profile & Account', icon: User },
    { id: 'institute', label: 'Institute, SaaS & Backup', icon: Building2, ownerOnly: true },
    { id: 'notifications', label: 'Notification Settings', icon: Bell },
    { id: 'security', label: 'Security Settings', icon: Lock, ownerOnly: true },
  ];

  const tabs = allTabs.filter((t) => !t.ownerOnly || isOwner);

  return (
    <div className="space-y-6">
      <ConfirmDialog
        open={Boolean(pendingRestoreJson)}
        title="Restore Institute Backup Snapshot?"
        description="This merges and verifies records from your backup JSON file while keeping existing IDs intact."
        confirmLabel="Restore Backup"
        onCancel={() => setPendingRestoreJson(null)}
        onConfirm={() => {
          const payload = pendingRestoreJson;
          setPendingRestoreJson(null);
          if (!payload || !onRestoreBackup) return;
          setSaving(true);
          setErrorMsg(null);
          void onRestoreBackup(payload)
            .then((res) => setSavedNotice(res.summary))
            .catch((err) =>
              setErrorMsg(err instanceof Error ? err.message : 'Failed to restore backup file.')
            )
            .finally(() => setSaving(false));
        }}
      />

      <div
        className="flex flex-wrap gap-2 border-b border-[#E2E8F0] pb-4"
        role="tablist"
        aria-label="Settings sections"
      >
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = section === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSection(t.id);
                setSavedNotice(null);
                setErrorMsg(null);
              }}
              className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold border transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                  : 'bg-white border-[#E2E8F0] text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {savedNotice && (
        <ToastBanner
          variant="success"
          message={savedNotice}
          onDismiss={() => setSavedNotice(null)}
        />
      )}

      {errorMsg && (
        <ToastBanner variant="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} />
      )}

      {section === 'profile' && (
        <form onSubmit={handleSaveProfile} className="surface-card p-6 space-y-5 max-w-2xl">
          <div className="flex flex-wrap items-center gap-4 border-b border-[#E2E8F0] pb-4">
            <UserAvatar
              user={{ ...currentUser, gender: gender || currentUser.gender }}
              size="lg"
              canEdit={Boolean(onUpdateProfile)}
              onUploadPhoto={async ({ photoURL, avatarType }) => {
                if (!onUpdateProfile) return;
                setSaving(true);
                setErrorMsg(null);
                try {
                  await onUpdateProfile({
                    displayName: displayName.trim() || currentUser.displayName,
                    phone: phone.trim(),
                    ...(gender ? { gender } : {}),
                    photoURL,
                    avatarType,
                    notifyOnAbsence,
                    notifyOnNotices,
                    notifyOnFees,
                    whatsappNotifications,
                    smsNotifications,
                    twoFactorEnabled,
                  });
                  setSavedNotice('Profile photo updated.');
                } finally {
                  setSaving(false);
                }
              }}
              onResetPhoto={async () => {
                if (!onUpdateProfile) return;
                setSaving(true);
                setErrorMsg(null);
                try {
                  await onUpdateProfile({
                    displayName: displayName.trim() || currentUser.displayName,
                    phone: phone.trim(),
                    ...(gender ? { gender } : {}),
                    photoURL: '',
                    avatarType: resolveDefaultAvatarType(
                      currentUser.role,
                      gender || currentUser.gender,
                      displayName || currentUser.displayName
                    ),
                    notifyOnAbsence,
                    notifyOnNotices,
                    notifyOnFees,
                    whatsappNotifications,
                    smsNotifications,
                    twoFactorEnabled,
                  });
                  setSavedNotice('Default role avatar restored.');
                } finally {
                  setSaving(false);
                }
              }}
            />
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                Profile &amp; Account Details
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Update your photo, name, and mobile number shown across your portal.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="acc-name" className="block text-xs font-semibold text-[#334155]">
                Full Name
              </label>
              <input
                id="acc-name"
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full min-h-[42px] input-field px-3.5 py-2 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="acc-phone" className="block text-xs font-semibold text-[#334155]">
                Mobile / WhatsApp Number
              </label>
              <input
                id="acc-phone"
                type="tel"
                placeholder="+91 98765 43210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full min-h-[42px] input-field px-3.5 py-2 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="acc-email" className="block text-xs font-semibold text-[#334155]">
                Account Email
              </label>
              <input
                id="acc-email"
                type="email"
                disabled
                value={currentUser.email}
                className="w-full min-h-[42px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3.5 py-2 text-sm text-[#64748B]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="acc-role" className="block text-xs font-semibold text-[#334155]">
                Portal Role
              </label>
              <input
                id="acc-role"
                type="text"
                disabled
                value={currentUser.role.toUpperCase()}
                className="w-full min-h-[42px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3.5 py-2 text-sm text-[#1D4ED8] font-mono-tabular font-semibold"
              />
            </div>

            {currentUser.role === 'student' && (
              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="acc-gender" className="block text-xs font-semibold text-[#334155]">
                  Student Gender (sets default avatar automatically)
                </label>
                <select
                  id="acc-gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value as UserGender | '')}
                  className="w-full min-h-[42px] input-field px-3.5 py-2 text-sm"
                >
                  <option value="boy">Boy</option>
                  <option value="girl">Girl</option>
                  <option value="other">Other</option>
                </select>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E2E8F0]">
            {onUpdateProfile && (
              <button
                type="submit"
                disabled={saving}
                className="min-h-[42px] px-5 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Profile'}
              </button>
            )}
            {onLogout && (
              <button
                type="button"
                onClick={() => void onLogout()}
                className="min-h-[42px] px-4 py-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2] inline-flex items-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            )}
          </div>
        </form>
      )}

      {section === 'institute' && isOwner && (
        <div className="space-y-6 max-w-3xl">
          <form onSubmit={handleSaveInstitute} className="surface-card p-6 space-y-5">
            <div className="border-b border-[#E2E8F0] pb-3">
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                Institute Details &amp; Fee Rules
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Manage institute identity, subjects offered, daily late fee rate, and SaaS configuration.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="inst-name" className="block text-xs font-semibold text-[#334155]">
                  Institute Name
                </label>
                <input
                  id="inst-name"
                  type="text"
                  value={instName}
                  onChange={(e) => setInstName(e.target.value)}
                  className="w-full min-h-[42px] input-field px-3.5 py-2 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="inst-year" className="block text-xs font-semibold text-[#334155]">
                  Academic Session
                </label>
                <input
                  id="inst-year"
                  type="text"
                  value={instYear}
                  onChange={(e) => setInstYear(e.target.value)}
                  className="w-full min-h-[42px] input-field px-3.5 py-2 text-sm font-mono-tabular"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="inst-phone" className="block text-xs font-semibold text-[#334155]">
                  Office Phone / WhatsApp
                </label>
                <input
                  id="inst-phone"
                  type="tel"
                  value={instPhone}
                  onChange={(e) => setInstPhone(e.target.value)}
                  className="w-full min-h-[42px] input-field px-3.5 py-2 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="inst-email" className="block text-xs font-semibold text-[#334155]">
                  Institute Email
                </label>
                <input
                  id="inst-email"
                  type="email"
                  value={instEmail}
                  onChange={(e) => setInstEmail(e.target.value)}
                  className="w-full min-h-[42px] input-field px-3.5 py-2 text-sm"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="inst-subjects" className="block text-xs font-semibold text-[#334155]">
                  Subjects Offered (comma separated)
                </label>
                <input
                  id="inst-subjects"
                  type="text"
                  placeholder="Physics, Chemistry, Mathematics, Biology"
                  value={subjectsInput}
                  onChange={(e) => setSubjectsInput(e.target.value)}
                  className="w-full min-h-[42px] input-field px-3.5 py-2 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="inst-currency" className="block text-xs font-semibold text-[#334155]">
                  Billing Currency
                </label>
                <select
                  id="inst-currency"
                  value={currencyCode}
                  onChange={(e) => setCurrencyCode(e.target.value)}
                  className="w-full min-h-[42px] input-field px-3.5 py-2 text-sm"
                >
                  <option value="INR">INR (₹) — Indian Rupee</option>
                  <option value="AED">AED — UAE Dirham</option>
                  <option value="SGD">SGD — Singapore Dollar</option>
                  <option value="GBP">GBP (£) — British Pound</option>
                  <option value="EUR">EUR (€) — Euro</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="inst-late-fee" className="block text-xs font-semibold text-[#334155]">
                  Overdue Daily Late Fee ({currencyCode} / day)
                </label>
                <input
                  id="inst-late-fee"
                  type="number"
                  min={0}
                  max={50000}
                  value={overdueDailyLateFee}
                  onChange={(e) => setOverdueDailyLateFee(e.target.value)}
                  className="w-full min-h-[42px] input-field px-3.5 py-2 text-sm font-mono-tabular"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="inst-address" className="block text-xs font-semibold text-[#334155]">
                  Campus Address
                </label>
                <input
                  id="inst-address"
                  type="text"
                  value={instAddress}
                  onChange={(e) => setInstAddress(e.target.value)}
                  className="w-full min-h-[42px] input-field px-3.5 py-2 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="inst-tagline" className="block text-xs font-semibold text-[#334155]">
                  Institute Tagline
                </label>
                <input
                  id="inst-tagline"
                  type="text"
                  value={instTagline}
                  onChange={(e) => setInstTagline(e.target.value)}
                  className="w-full min-h-[42px] input-field px-3.5 py-2 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="inst-logo" className="block text-xs font-semibold text-[#334155]">
                  Logo URL (optional)
                </label>
                <input
                  id="inst-logo"
                  type="url"
                  placeholder="https://..."
                  value={instLogoUrl}
                  onChange={(e) => setInstLogoUrl(e.target.value)}
                  className="w-full min-h-[42px] input-field px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-[#E2E8F0] space-y-3">
              <p className="text-xs uppercase tracking-wider text-[#1D4ED8] font-bold">
                Multi-Institute SaaS Configuration
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label htmlFor="inst-code" className="block text-xs font-semibold text-[#334155]">
                    Tenant Code
                  </label>
                  <input
                    id="inst-code"
                    type="text"
                    value={instituteCode}
                    onChange={(e) => setInstituteCode(e.target.value)}
                    className="w-full min-h-[40px] input-field px-3 text-xs font-mono-tabular uppercase"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="inst-plan" className="block text-xs font-semibold text-[#334155]">
                    SaaS Plan
                  </label>
                  <select
                    id="inst-plan"
                    value={saasPlan}
                    onChange={(e) =>
                      setSaasPlan(e.target.value as NonNullable<Institute['saasPlan']>)
                    }
                    className="w-full min-h-[40px] input-field px-3 text-xs"
                  >
                    <option value="starter">Starter</option>
                    <option value="growth">Growth</option>
                    <option value="enterprise">Enterprise</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="inst-max-stu" className="block text-xs font-semibold text-[#334155]">
                    Max Student Capacity
                  </label>
                  <input
                    id="inst-max-stu"
                    type="number"
                    min={10}
                    max={50000}
                    value={maxStudents}
                    onChange={(e) => setMaxStudents(e.target.value)}
                    className="w-full min-h-[40px] input-field px-3 text-xs font-mono-tabular"
                  />
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-[#E2E8F0] space-y-2.5">
              <p className="text-xs uppercase tracking-wider text-[#1D4ED8] font-bold">
                WhatsApp &amp; Automated Alert Rules
              </p>
              <label className="flex items-center justify-between py-1 text-sm text-[#0F172A] cursor-pointer">
                <span>Enable Individual Student/Parent WhatsApp Messaging</span>
                <input
                  type="checkbox"
                  checked={whatsappEnabled}
                  onChange={(e) => setWhatsappEnabled(e.target.checked)}
                  className="accent-[#1D4ED8] w-4 h-4"
                />
              </label>
              <label className="flex items-center justify-between py-1 text-sm text-[#0F172A] cursor-pointer">
                <span>WhatsApp Business Cloud API Connected</span>
                <input
                  type="checkbox"
                  checked={whatsappCloudConfigured}
                  onChange={(e) => setWhatsappCloudConfigured(e.target.checked)}
                  className="accent-[#1D4ED8] w-4 h-4"
                />
              </label>
              <label className="flex items-center justify-between py-1 text-sm text-[#0F172A] cursor-pointer">
                <span>Auto-send In-App Absence Alerts to Parents</span>
                <input
                  type="checkbox"
                  checked={autoAbsenceAlert}
                  onChange={(e) => setAutoAbsenceAlert(e.target.checked)}
                  className="accent-[#1D4ED8] w-4 h-4"
                />
              </label>
              <label className="flex items-center justify-between py-1 text-sm text-[#0F172A] cursor-pointer">
                <span>Show Fee Due Reminder Buttons in Ledger</span>
                <input
                  type="checkbox"
                  checked={autoFeeReminder}
                  onChange={(e) => setAutoFeeReminder(e.target.checked)}
                  className="accent-[#1D4ED8] w-4 h-4"
                />
              </label>

              {whatsappCloudConfigured && (
                <div className="pt-2">
                  <label htmlFor="inst-wa-phone-id" className="block text-xs font-semibold text-[#334155] mb-1">
                    WhatsApp Cloud Phone Number ID
                  </label>
                  <input
                    id="inst-wa-phone-id"
                    type="text"
                    placeholder="Meta Cloud API Phone Number ID"
                    value={whatsappPhoneNumberId}
                    onChange={(e) => setWhatsappPhoneNumberId(e.target.value)}
                    className="w-full min-h-[40px] input-field px-3 text-xs font-mono-tabular"
                  />
                </div>
              )}

              <div className="pt-3 border-t border-[#E2E8F0] space-y-2.5">
                <p className="text-xs uppercase tracking-wider text-[#1D4ED8] font-bold">
                  Normal SMS Gateway Configuration
                </p>
                <label className="flex items-center justify-between py-1 text-sm text-[#0F172A] cursor-pointer">
                  <span>Enable Normal SMS Gateway</span>
                  <input
                    type="checkbox"
                    checked={smsProviderConfigured}
                    onChange={(e) => setSmsProviderConfigured(e.target.checked)}
                    className="accent-[#1D4ED8] w-4 h-4"
                  />
                </label>
                {smsProviderConfigured && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    <input
                      type="text"
                      placeholder="Provider (e.g. MSG91 / Twilio)"
                      value={smsProviderName}
                      onChange={(e) => setSmsProviderName(e.target.value)}
                      className="min-h-[38px] input-field px-3 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Sender ID (e.g. ADITYA)"
                      value={smsSenderId}
                      onChange={(e) => setSmsSenderId(e.target.value)}
                      className="min-h-[38px] input-field px-3 text-xs font-mono-tabular uppercase"
                    />
                    <input
                      type="url"
                      placeholder="SMS API Endpoint (optional)"
                      value={smsApiEndpoint}
                      onChange={(e) => setSmsApiEndpoint(e.target.value)}
                      className="min-h-[38px] input-field px-3 text-xs"
                    />
                  </div>
                )}
              </div>

              {onUpdateInstitute && (
                <div className="pt-3">
                  <button
                    type="submit"
                    disabled={saving}
                    className="min-h-[42px] px-5 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-50 cursor-pointer"
                  >
                    {saving ? 'Saving...' : 'Save Institute Settings'}
                  </button>
                </div>
              )}
            </div>
          </form>

          {(onExportBackup || onRestoreBackup) && (
            <section className="surface-card p-6 space-y-4">
              <div className="flex items-start gap-3 border-b border-[#E2E8F0] pb-3">
                <DatabaseBackup className="w-5 h-5 text-[#1D4ED8] shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-lg font-bold text-[#0F172A]">
                    Database Backup &amp; Recovery
                  </h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Export all institute records to JSON or restore from a saved backup file.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {onExportBackup && (
                  <button
                    type="button"
                    onClick={handleDownloadBackup}
                    className="min-h-[40px] px-4 py-2 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Export Full JSON Backup</span>
                  </button>
                )}

                {onRestoreBackup && (
                  <label className="min-h-[40px] px-4 py-2 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs font-semibold text-[#15803D] hover:bg-[#DCFCE7] inline-flex items-center gap-2 cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>Restore From JSON Snapshot</span>
                    <input
                      type="file"
                      accept="application/json,.json"
                      onChange={(e) => void handleFileSelect(e)}
                      className="sr-only"
                    />
                  </label>
                )}
              </div>
            </section>
          )}
        </div>
      )}

      {section === 'notifications' && (
        <form onSubmit={handleSaveProfile} className="surface-card p-6 space-y-4 max-w-2xl">
          <div className="border-b border-[#E2E8F0] pb-3">
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              Notification Preferences
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Choose which alerts and WhatsApp messages you would like to receive.
            </p>
          </div>

          <div className="divide-y divide-[#E2E8F0]">
            <label className="flex items-center justify-between py-3 gap-4 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-[#0F172A]">Attendance &amp; Absence Alerts</p>
                <p className="text-xs text-[#64748B]">Instant notice when marked absent or late.</p>
              </div>
              <input
                type="checkbox"
                checked={notifyOnAbsence}
                onChange={(e) => setNotifyOnAbsence(e.target.checked)}
                className="accent-[#1D4ED8] w-4 h-4 shrink-0"
              />
            </label>

            <label className="flex items-center justify-between py-3 gap-4 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-[#0F172A]">Institute Notices &amp; Exam Schedules</p>
                <p className="text-xs text-[#64748B]">Announcements, exam results, and online class updates.</p>
              </div>
              <input
                type="checkbox"
                checked={notifyOnNotices}
                onChange={(e) => setNotifyOnNotices(e.target.checked)}
                className="accent-[#1D4ED8] w-4 h-4 shrink-0"
              />
            </label>

            {currentUser.role !== 'teacher' && (
              <label className="flex items-center justify-between py-3 gap-4 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-[#0F172A]">Fee Due &amp; Receipt Alerts</p>
                  <p className="text-xs text-[#64748B]">Fee payment reminders and receipt updates.</p>
                </div>
                <input
                  type="checkbox"
                  checked={notifyOnFees}
                  onChange={(e) => setNotifyOnFees(e.target.checked)}
                  className="accent-[#1D4ED8] w-4 h-4 shrink-0"
                />
              </label>
            )}

            <label className="flex items-center justify-between py-3 gap-4 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-[#0F172A]">WhatsApp Messaging</p>
                <p className="text-xs text-[#64748B]">Receive WhatsApp updates from the institute.</p>
              </div>
              <input
                type="checkbox"
                checked={whatsappNotifications}
                onChange={(e) => setWhatsappNotifications(e.target.checked)}
                className="accent-[#1D4ED8] w-4 h-4 shrink-0"
              />
            </label>

            <label className="flex items-center justify-between py-3 gap-4 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-[#0F172A]">Normal SMS Notifications</p>
                <p className="text-xs text-[#64748B]">Receive standard text SMS alerts, fee reminders, and attendance updates.</p>
              </div>
              <input
                type="checkbox"
                checked={smsNotifications}
                onChange={(e) => setSmsNotifications(e.target.checked)}
                className="accent-[#1D4ED8] w-4 h-4 shrink-0"
              />
            </label>
          </div>

          {onUpdateProfile && (
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] px-5 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Notification Settings'}
            </button>
          )}
        </form>
      )}

      {section === 'security' && isOwner && (
        <div className="surface-card p-6 space-y-5 max-w-2xl">
          <div className="flex items-start gap-3 border-b border-[#E2E8F0] pb-3">
            <ShieldCheck className="w-5 h-5 text-[#1D4ED8] shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                Security &amp; Access Controls
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Verified Google Sign-In, role permissions, and institute session timeout.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 surface-inset p-4 text-xs">
            <div>
              <p className="text-[#64748B]">Sign-In Method</p>
              <p className="text-[#0F172A] font-semibold mt-0.5">Google Verified Sign-In</p>
            </div>
            <div>
              <p className="text-[#64748B]">Role</p>
              <p className="text-[#1D4ED8] font-bold uppercase mt-0.5">{currentUser.role}</p>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-[#0F172A]">
                  Confirm Before Important Changes
                </p>
                <p className="text-xs text-[#64748B]">
                  Show a confirmation dialog before updating fees or sending WhatsApp messages.
                </p>
              </div>
              <input
                type="checkbox"
                checked={twoFactorEnabled}
                onChange={(e) => setTwoFactorEnabled(e.target.checked)}
                className="accent-[#1D4ED8] w-4 h-4 shrink-0"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#E2E8F0]">
              <div className="space-y-1.5">
                <label htmlFor="sec-timeout" className="block text-xs font-semibold text-[#334155]">
                  Institute Session Timeout (minutes)
                </label>
                <input
                  id="sec-timeout"
                  type="number"
                  min={10}
                  max={1440}
                  value={sessionTimeoutMinutes}
                  onChange={(e) => setSessionTimeoutMinutes(Number(e.target.value) || 60)}
                  className="w-full min-h-[40px] input-field px-3 py-1.5 text-sm font-mono-tabular"
                />
              </div>
              <label className="flex items-center justify-between gap-3 pt-5 cursor-pointer text-xs font-medium text-[#0F172A]">
                <span>Require verified Google email</span>
                <input
                  type="checkbox"
                  checked={twoFactorRequired}
                  onChange={(e) => setTwoFactorRequired(e.target.checked)}
                  className="accent-[#1D4ED8] w-4 h-4 shrink-0"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-[#E2E8F0]">
              {onUpdateProfile && (
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[42px] px-5 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Updating...' : 'Save Security Settings'}
                </button>
              )}
              {onUpdateInstitute && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    void onUpdateInstitute({ sessionTimeoutMinutes, twoFactorRequired })
                  }
                  className="min-h-[42px] px-4 py-2 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] cursor-pointer"
                >
                  Apply Institute-Wide
                </button>
              )}
              {onLogout && (
                <button
                  type="button"
                  onClick={() => void onLogout()}
                  className="min-h-[42px] px-4 py-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2] inline-flex items-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
