import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Lock,
  ShieldCheck,
  Smartphone,
  Users,
} from 'lucide-react';
import type { UserRole } from '../types/meridian';
import {
  lookupRoleAccountByIdentifier,
  requestRoleOtp,
  type InvitedPortalRole,
  type ResolvedInvitationState,
} from '../services/studentAuthApi';
import { BrandLogo, BRAND_SLOGAN } from './BrandLogo';

export type LoginRoleOption = 'auto' | UserRole;

export interface PasswordSignInOutcome {
  otpRequired?: boolean;
  admissionId?: string;
  memberCode?: string;
  role?: InvitedPortalRole;
  maskedPhone?: string;
  displayName?: string;
}

interface AuthGateScreenProps {
  onPasswordSignIn: (params: {
    identifier: string;
    password: string;
    rememberMe: boolean;
    expectedRole: LoginRoleOption;
    inviteToken?: string | null;
  }) => Promise<PasswordSignInOutcome | void>;
  onCompleteStudentOtpSetup?: (params: {
    identifier: string;
    otp: string;
    newPassword: string;
    rememberMe: boolean;
    expectedRole?: InvitedPortalRole;
    inviteToken?: string | null;
  }) => Promise<void>;
  onForgotPassword: (identifier: string) => Promise<void>;
  onGoogleSignIn: (
    rememberMe: boolean,
    expectedRole: LoginRoleOption,
    studentAdmissionId?: string
  ) => Promise<void>;
  initialIdentifier?: string;
  initialRememberMe?: boolean;
  signingIn: boolean;
  errorMessage: string | null;
  inviteToken?: string | null;
  inviteResolving?: boolean;
  inviteState?: ResolvedInvitationState | null;
  onEnterClientDemo?: () => void;
}

type ScreenMode = 'signin' | 'forgot' | 'student_otp';

function getRoleDisplayLabel(role: InvitedPortalRole): string {
  if (role === 'teacher') return 'Teacher';
  if (role === 'parent') return 'Parent';
  return 'Student';
}

function getMemberIdLabel(role?: InvitedPortalRole): string {
  if (role === 'teacher') return 'Teacher ID';
  if (role === 'parent') return 'Parent ID';
  if (role === 'student') return 'Admission ID';
  return 'User ID';
}

function getMemberIdPlaceholder(role?: InvitedPortalRole): string {
  if (role === 'teacher') return 'Registered Mobile or Teacher ID (e.g. TCH2026001)';
  if (role === 'parent') return 'Registered Mobile or Parent ID (e.g. PAR2026001)';
  if (role === 'student') return 'Registered Mobile or Admission ID (e.g. ACC2026011)';
  return 'Registered Mobile, User ID (ACC/TCH/PAR2026...), or Email';
}

export function AuthGateScreen({
  onPasswordSignIn,
  onCompleteStudentOtpSetup,
  onForgotPassword,
  onGoogleSignIn,
  initialIdentifier = '',
  initialRememberMe = true,
  signingIn,
  errorMessage,
  inviteToken = null,
  inviteResolving = false,
  inviteState = null,
  onEnterClientDemo,
}: AuthGateScreenProps) {
  const isInviteFlow = Boolean(inviteToken && inviteToken.trim());
  const lockedRole: InvitedPortalRole | null =
    isInviteFlow && inviteState?.valid && inviteState.role ? inviteState.role : null;

  const [selectedPortal, setSelectedPortal] = useState<UserRole>('owner');
  const [studentAdmissionId, setStudentAdmissionId] = useState('');
  const effectiveExpectedRole: LoginRoleOption = lockedRole || selectedPortal;

  const [mode, setMode] = useState<ScreenMode>('signin');
  const [identifier, setIdentifier] = useState(() => {
    if (initialIdentifier) return initialIdentifier;
    return '';
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(initialRememberMe);
  const [resetIdentifier, setResetIdentifier] = useState(initialIdentifier);
  const [localError, setLocalError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

  // OTP + Self-Password creation/reset state (Student, Teacher & Parent)
  const [countryCode, setCountryCode] = useState('+91');
  const [otpChannel, setOtpChannel] = useState<'auto' | 'sms' | 'whatsapp'>('auto');
  const [otpPurpose, setOtpPurpose] = useState<'first_login' | 'forgot_password'>('first_login');
  const [otpIdentifier, setOtpIdentifier] = useState('');
  const [otpSentInfo, setOtpSentInfo] = useState<{
    role?: InvitedPortalRole;
    memberCode: string;
    maskedPhone: string;
    message: string;
    expiresInMinutes?: number;
    deliveryChannel?: 'sms' | 'whatsapp' | 'relay';
    gatewayConfigured?: boolean;
  } | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [otpBusy, setOtpBusy] = useState(false);
  const [resendCooldownSec, setResendCooldownSec] = useState(0);
  const otpInFlightRef = useRef(false);

  useEffect(() => {
    if (resendCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldownSec((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldownSec]);

  const portals = [
    {
      role: 'owner' as const,
      icon: ShieldCheck,
      title: 'Owner Portal',
      description:
        'Manage students, teachers, parents, batches, fee collection, and WhatsApp invitations.',
    },
    {
      role: 'teacher' as const,
      icon: CalendarCheck2,
      title: 'Teacher Portal',
      description:
        'Mark daily attendance, enter exam marks, schedule online classes, and update student progress.',
    },
    {
      role: 'student' as const,
      icon: GraduationCap,
      title: 'Student Portal',
      description:
        'View your attendance, join online classes, check exam scores, progress, and fee receipts.',
    },
    {
      role: 'parent' as const,
      icon: Users,
      title: 'Parent Portal',
      description:
        'Follow your linked children’s attendance, pending fees, exam results, and WhatsApp updates.',
    },
  ];

  const visiblePortals = lockedRole
    ? portals.filter((p) => p.role === lockedRole)
    : portals;

  const activeOtpRole: InvitedPortalRole | undefined =
    otpSentInfo?.role ||
    lockedRole ||
    (effectiveExpectedRole === 'student' ||
    effectiveExpectedRole === 'teacher' ||
    effectiveExpectedRole === 'parent'
      ? effectiveExpectedRole
      : undefined);

  function validateOtpInput(raw: string): string | null {
    const trimmed = raw.trim();
    if (!trimmed) {
      return lockedRole
        ? `Enter your registered Mobile Number or ${getMemberIdLabel(lockedRole)}.`
        : 'Enter your registered Mobile Number or User ID (e.g. ACC2026011).';
    }
    const looksLikeCodeOrEmail = /^(ACC|TCH|PAR)\d+/i.test(trimmed) || trimmed.includes('@');
    if (!looksLikeCodeOrEmail) {
      const digits = trimmed.replace(/[^\d]/g, '');
      const cleanCc = countryCode.replace(/[^\d]/g, '') || '91';
      if (cleanCc === '91') {
        const sub =
          digits.length === 12 && digits.startsWith('91')
            ? digits.slice(2)
            : digits.length === 11 && digits.startsWith('0')
              ? digits.slice(1)
              : digits;
        if (sub.length !== 10 || !/^[6-9]\d{9}$/.test(sub)) {
          return 'Enter a valid 10-digit Indian mobile number for +91 (or your ACC/TCH/PAR User ID).';
        }
      } else if (digits.length < 7 || digits.length > 15) {
        return `Enter a valid mobile number for ${countryCode} (7–15 digits).`;
      }
    }
    return null;
  }

  async function beginOtpFlow(
    targetId: string,
    purpose: 'first_login' | 'forgot_password',
    overrideChannel?: 'auto' | 'sms' | 'whatsapp'
  ) {
    if (otpInFlightRef.current) return;

    const resolvedTarget =
      targetId.trim() ||
      (lockedRole && inviteState?.memberCode ? inviteState.memberCode : '');

    setLocalError(null);
    setResetSuccess(null);
    setOtpPurpose(purpose);
    setOtpIdentifier(resolvedTarget);
    setOtpCode('');
    setNewPassword('');
    setConfirmPassword('');
    setMode('student_otp');

    if (!resolvedTarget) {
      setOtpSentInfo(null);
      return;
    }

    const inputErr = validateOtpInput(resolvedTarget);
    if (inputErr) {
      setOtpSentInfo(null);
      setLocalError(inputErr);
      return;
    }

    otpInFlightRef.current = true;
    setOtpBusy(true);
    try {
      const res = await requestRoleOtp({
        identifier: resolvedTarget,
        countryCode,
        channel: overrideChannel || otpChannel,
        purpose,
        expectedRole: lockedRole || (
          effectiveExpectedRole === 'student' ||
          effectiveExpectedRole === 'teacher' ||
          effectiveExpectedRole === 'parent'
            ? effectiveExpectedRole
            : undefined
        ),
        inviteToken: isInviteFlow && inviteToken ? inviteToken : undefined,
      });
      setOtpSentInfo({
        role: res.role || lockedRole || undefined,
        memberCode: res.memberCode || res.admissionId,
        maskedPhone: res.maskedPhone,
        message: res.message,
        expiresInMinutes: res.expiresInMinutes || 10,
        deliveryChannel: res.deliveryChannel,
        gatewayConfigured: res.gatewayConfigured,
      });
      setResendCooldownSec(res.cooldownSeconds || 30);
    } catch (err) {
      const maybeRetry = (err as Error & { retryAfterSeconds?: number }).retryAfterSeconds;
      if (typeof maybeRetry === 'number' && maybeRetry > 0) {
        setResendCooldownSec(maybeRetry);
      }
      setLocalError(err instanceof Error ? err.message : 'Unable to send OTP.');
    } finally {
      setOtpBusy(false);
      otpInFlightRef.current = false;
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    const trimmedId = identifier.trim();
    if (!trimmedId) {
      setLocalError(
        lockedRole
          ? `Please enter your registered Mobile Number or ${getMemberIdLabel(lockedRole)}.`
          : 'Please enter your Mobile Number, User ID, or Email.'
      );
      return;
    }

    const expectedMemberRole =
      lockedRole ||
      (effectiveExpectedRole === 'student' ||
      effectiveExpectedRole === 'teacher' ||
      effectiveExpectedRole === 'parent'
        ? effectiveExpectedRole
        : undefined);

    const isStudentTab = !lockedRole && selectedPortal === 'student';
    if (isStudentTab && !studentAdmissionId.trim()) {
      setLocalError('Admission ID is compulsory for Student login (e.g. ACC2026001).');
      return;
    }

    // Check if an unactivated account is trying first-time login before entering password
    if (!password && !trimmedId.includes('@')) {
      const lookup = await lookupRoleAccountByIdentifier(trimmedId, {
        expectedRole: expectedMemberRole,
        inviteToken: isInviteFlow && inviteToken ? inviteToken : undefined,
      });
      if (lookup?.found && lookup.requiresFirstTimeOtp) {
        await beginOtpFlow(isStudentTab ? studentAdmissionId.trim() : trimmedId, 'first_login');
        return;
      }
      if (lookup?.error) {
        setLocalError(lookup.error);
        return;
      }
    }

    if (!password) {
      setLocalError('Please enter your password.');
      return;
    }

    const effectiveLoginId = isStudentTab ? studentAdmissionId.trim() : trimmedId;
    const outcome = await onPasswordSignIn({
      identifier: effectiveLoginId,
      password,
      rememberMe,
      expectedRole: effectiveExpectedRole,
      inviteToken: isInviteFlow ? inviteToken : undefined,
    });

    if (outcome && outcome.otpRequired) {
      await beginOtpFlow(effectiveLoginId, 'first_login');
    }
  }

  async function handleResetSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    setResetSuccess(null);
    const target = resetIdentifier.trim();
    if (!target) {
      setLocalError(
        lockedRole
          ? `Enter your registered Mobile Number or ${getMemberIdLabel(lockedRole)} to reset your password.`
          : 'Enter your registered Email, Mobile Number, or User ID to reset your password.'
      );
      return;
    }

    const expectedMemberRole =
      lockedRole ||
      (effectiveExpectedRole === 'student' ||
      effectiveExpectedRole === 'teacher' ||
      effectiveExpectedRole === 'parent'
        ? effectiveExpectedRole
        : undefined);

    setResetting(true);
    try {
      if (!target.includes('@') || Boolean(expectedMemberRole)) {
        const lookup = await lookupRoleAccountByIdentifier(target, {
          expectedRole: expectedMemberRole,
          inviteToken: isInviteFlow && inviteToken ? inviteToken : undefined,
        });
        if (lookup?.found && !lookup.isTestData) {
          setResetting(false);
          await beginOtpFlow(target, 'forgot_password');
          return;
        }
        if (lookup?.error) {
          throw new Error(lookup.error);
        }
      }

      if (lockedRole) {
        throw new Error(
          `No ${getRoleDisplayLabel(lockedRole)} account matched. Enter your registered mobile number or ${getMemberIdLabel(lockedRole)}.`
        );
      }

      await onForgotPassword(target);
      setResetSuccess(
        'If an account matches this ID, a password reset link has been sent to its registered email.'
      );
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setResetting(false);
    }
  }

  async function handleSendOtpSubmit(e: FormEvent) {
    e.preventDefault();
    const target = otpIdentifier.trim();
    if (!target) {
      setLocalError(
        lockedRole
          ? `Enter your registered Mobile Number or ${getMemberIdLabel(lockedRole)}.`
          : 'Enter your registered Mobile Number or User ID (e.g. ACC2026011).'
      );
      return;
    }
    await beginOtpFlow(target, otpPurpose);
  }

  async function handleVerifyOtpSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    setResetSuccess(null);

    const target = otpIdentifier.trim();
    if (!target) {
      setLocalError('Enter your registered Mobile Number or User ID.');
      return;
    }
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setLocalError('Enter the 6-digit OTP verification code.');
      return;
    }
    if (newPassword.length < 6) {
      setLocalError('Create a password of at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setLocalError('Password and Confirm Password do not match.');
      return;
    }
    if (!onCompleteStudentOtpSetup) {
      setLocalError('OTP activation is not available in this view.');
      return;
    }

    setOtpBusy(true);
    try {
      await onCompleteStudentOtpSetup({
        identifier: target,
        otp: otpCode.trim(),
        newPassword,
        rememberMe,
        expectedRole: activeOtpRole,
        inviteToken: isInviteFlow ? inviteToken : undefined,
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setOtpBusy(false);
    }
  }

  const displayedError = localError || errorMessage;

  // Loading state while verifying ?invite=<token>
  if (isInviteFlow && inviteResolving) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-[#0B2545] flex items-center justify-center p-6">
        <div className="surface-card p-8 max-w-md w-full text-center space-y-3 overflow-hidden relative">
          <div className="absolute top-0 inset-x-0 h-1.5 brand-accent-bar" aria-hidden="true" />
          <BrandLogo size="xl" className="mx-auto" />
          <h1 className="font-display text-xl font-bold text-[#0B2545]">
            Aditya Coaching Classes
          </h1>
          <p className="text-xs font-medium text-[#EA580C] italic">{BRAND_SLOGAN}</p>
          <p className="text-sm text-[#64748B]">Verifying your secure WhatsApp invitation link...</p>
        </div>
      </div>
    );
  }

  // Invalid / Expired / Revoked / Inactive Invitation State (strictly zero role switcher or Owner login)
  if (isInviteFlow && (!inviteState || !inviteState.valid || !lockedRole)) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-[#0B2545] flex flex-col justify-between">
        <header className="border-b border-[#E2E8F0] bg-white sticky top-0 z-10">
          <div className="h-1 brand-accent-bar" aria-hidden="true" />
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <BrandLogo size="sm" />
              <div className="min-w-0">
                <span className="font-display text-base sm:text-lg font-extrabold text-[#0B2545] whitespace-nowrap block truncate leading-tight">
                  Aditya Coaching Classes
                </span>
                <span className="text-[11px] font-medium text-[#EA580C] italic whitespace-nowrap block truncate">
                  {BRAND_SLOGAN}
                </span>
              </div>
            </div>
            <span className="text-xs font-semibold text-[#DC2626]">Invitation Unavailable</span>
          </div>
        </header>

        <main className="max-w-lg w-full mx-auto px-4 py-14">
          <div className="surface-card p-6 sm:p-8 space-y-4 border-[#FECACA]">
            <div className="w-11 h-11 rounded-xl bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center border border-[#FECACA]">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-display text-xl font-bold text-[#0F172A]">
                {inviteState?.revoked
                  ? 'Invitation Link Revoked'
                  : inviteState?.expired
                    ? 'Invitation Link Expired'
                    : inviteState?.inactive
                      ? 'Account Inactive'
                      : 'Invalid Invitation Link'}
              </h1>
              <p className="text-sm text-[#475569] leading-relaxed">
                {inviteState?.error ||
                  'This WhatsApp portal invitation link is invalid, expired, or has been revoked by the institute Owner.'}
              </p>
            </div>
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 text-xs text-[#475569] space-y-1">
              <p className="font-semibold text-[#0F172A]">How to regain access:</p>
              <p>
                Please contact the Aditya Coaching Classes Owner to send a fresh individual WhatsApp
                invitation link to your registered mobile number.
              </p>
            </div>
          </div>
        </main>

        <footer className="border-t border-[#E2E8F0] bg-white py-5 text-center text-xs text-[#475569]">
          <span className="font-semibold text-[#0B2545]">Aditya Coaching Classes</span> ·{' '}
          <span className="italic text-[#EA580C]">{BRAND_SLOGAN}</span>
        </footer>
      </div>
    );
  }

  const lockedRoleHeading = lockedRole ? `${getRoleDisplayLabel(lockedRole)} Login` : null;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0B2545] flex flex-col justify-between">
      <header className="border-b border-[#E2E8F0] bg-white sticky top-0 z-10">
        <div className="h-1 brand-accent-bar" aria-hidden="true" />
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo size="sm" />
            <div className="min-w-0">
              <span className="font-display text-base sm:text-lg font-extrabold text-[#0B2545] whitespace-nowrap block truncate leading-tight">
                Aditya Coaching Classes
              </span>
              <span className="text-[11px] font-medium text-[#EA580C] italic whitespace-nowrap hidden sm:block truncate">
                {BRAND_SLOGAN}
              </span>
            </div>
          </div>

          <span className="text-xs font-semibold text-[#0B2545] hidden sm:inline">
            {lockedRoleHeading ? `${lockedRoleHeading} · Exclusive Portal Access` : 'Secure Portal Sign In'}
          </span>
        </div>
      </header>

      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          <div className="lg:col-span-6">
            <div className="surface-card overflow-hidden relative p-6 sm:p-8 space-y-6">
              <div className="absolute top-0 inset-x-0 h-1.5 brand-accent-bar" aria-hidden="true" />
              <div className="flex items-center gap-3.5 border-b border-[#E2E8F0] pb-4 pt-1">
                <BrandLogo size="lg" />
                <div className="min-w-0">
                  <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B2545] leading-tight">
                    {lockedRoleHeading ? `${lockedRoleHeading} — Aditya Coaching Classes` : 'Aditya Coaching Classes'}
                  </h1>
                  <p className="text-xs font-semibold text-[#EA580C] italic mt-0.5">
                    {BRAND_SLOGAN}
                  </p>
                  <p className="text-xs text-[#64748B] mt-1">
                    {mode === 'student_otp'
                      ? otpPurpose === 'first_login'
                        ? `First-time ${activeOtpRole ? getRoleDisplayLabel(activeOtpRole).toLowerCase() : 'account'} OTP verification & password setup`
                        : `${activeOtpRole ? getRoleDisplayLabel(activeOtpRole) : 'Account'} password reset via OTP verification`
                      : mode === 'forgot'
                        ? 'Reset your account password'
                        : lockedRole
                          ? `Sign in to open your ${getRoleDisplayLabel(lockedRole)} Portal`
                          : 'Sign in with your institute account to open your portal'}
                  </p>
                </div>
              </div>

              {lockedRole && inviteState && (
                <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl px-4 py-3 text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#1E40AF]">
                      {getRoleDisplayLabel(lockedRole)} Account: {inviteState.displayName}
                    </span>
                    {inviteState.memberCode && (
                      <span className="px-2 py-0.5 rounded bg-white border border-[#BFDBFE] font-mono-tabular font-bold text-[#1D4ED8]">
                        {inviteState.memberCode}
                      </span>
                    )}
                  </div>
                  <p className="text-[#1E3A8A]">
                    Registered Mobile: <span className="font-mono-tabular font-semibold">{inviteState.maskedPhone}</span>
                    {inviteState.canActivate
                      ? ' · First-time login requires OTP verification.'
                      : ' · Account activated — sign in with your password.'}
                  </p>
                  {lockedRole === 'parent' &&
                    inviteState.linkedStudentNames &&
                    inviteState.linkedStudentNames.length > 0 && (
                      <p className="text-[#1E3A8A]">
                        Linked Student{inviteState.linkedStudentNames.length > 1 ? 's' : ''}:{' '}
                        <span className="font-semibold">{inviteState.linkedStudentNames.join(', ')}</span>
                      </p>
                    )}
                </div>
              )}

              {!lockedRole && mode === 'signin' && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    Select Portal
                  </p>
                  <div
                    role="tablist"
                    aria-label="Portal login selector"
                    className="grid grid-cols-4 gap-1.5 bg-[#F1F5F9] p-1 rounded-xl"
                  >
                    {(['owner', 'teacher', 'student', 'parent'] as const).map((portalRole) => {
                      const active = selectedPortal === portalRole;
                      const label =
                        portalRole === 'owner'
                          ? 'Owner'
                          : portalRole === 'teacher'
                            ? 'Teacher'
                            : portalRole === 'student'
                              ? 'Student'
                              : 'Parent';
                      return (
                        <button
                          key={portalRole}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => {
                            setSelectedPortal(portalRole);
                            setLocalError(null);
                          }}
                          className={`min-h-[36px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#1D4ED8] text-white shadow-2xs'
                              : 'text-[#475569] hover:text-[#0F172A] hover:bg-white/70'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {mode === 'signin' && (
                <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>

                  {displayedError && (
                    <div
                      role="alert"
                      className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-4 py-3 text-xs sm:text-sm text-[#DC2626]"
                    >
                      {displayedError}
                    </div>
                  )}

                  {!lockedRole && selectedPortal === 'student' && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="signin-admission-id"
                        className="block text-xs font-semibold text-[#334155]"
                      >
                        Admission ID <span className="text-[#DC2626]">*</span>
                      </label>
                      <input
                        id="signin-admission-id"
                        type="text"
                        required
                        placeholder="e.g. ACC2026001 (Compulsory for Student Login)"
                        value={studentAdmissionId}
                        onChange={(e) => setStudentAdmissionId(e.target.value.toUpperCase())}
                        className="w-full min-h-[44px] input-field px-3.5 py-2.5 text-sm font-mono-tabular uppercase"
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label
                      htmlFor="signin-identifier"
                      className="block text-xs font-semibold text-[#334155]"
                    >
                      {lockedRole
                        ? `Mobile Number / ${getMemberIdLabel(lockedRole)}`
                        : selectedPortal === 'owner'
                          ? 'Authorized Owner Gmail or Mobile (7840949945)'
                          : selectedPortal === 'teacher'
                            ? 'Registered Mobile / Teacher ID / Gmail'
                            : selectedPortal === 'parent'
                              ? 'Registered Mobile / Parent ID / Gmail'
                              : 'Registered Mobile Number or Gmail'}
                    </label>
                    <input
                      id="signin-identifier"
                      type="text"
                      required
                      autoComplete="username"
                      placeholder={
                        lockedRole
                          ? getMemberIdPlaceholder(lockedRole)
                          : selectedPortal === 'owner'
                            ? 'ak7378364461@gmail.com or 7840949945'
                            : selectedPortal === 'teacher'
                              ? 'Mobile, Teacher ID (TCH2026001), or Gmail'
                              : selectedPortal === 'parent'
                                ? 'Registered Mobile or PAR2026001'
                                : 'Registered 10-digit Mobile or Gmail'
                      }
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      className="w-full min-h-[44px] input-field px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="signin-password"
                      className="block text-xs font-semibold text-[#334155]"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="signin-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        placeholder="Enter your password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full min-h-[44px] input-field pl-3.5 pr-11 py-2.5 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute inset-y-0 right-0 px-3 flex items-center text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-0.5">
                    <label
                      htmlFor="signin-remember-me"
                      className="inline-flex items-center gap-2 text-xs font-medium text-[#334155] cursor-pointer select-none"
                    >
                      <input
                        id="signin-remember-me"
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="w-4 h-4 rounded border-[#CBD5E1] text-[#1D4ED8] focus:ring-[#1D4ED8]"
                      />
                      <span>Remember Me</span>
                    </label>

                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        setResetIdentifier(identifier.trim() || inviteState?.memberCode || '');
                        setLocalError(null);
                        setResetSuccess(null);
                      }}
                      className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                    >
                      Forgot Password?
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={signingIn}
                    className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs"
                  >
                    <Lock className="w-4 h-4" />
                    <span>
                      {signingIn
                        ? 'Signing In...'
                        : lockedRoleHeading
                          ? `Sign In to ${getRoleDisplayLabel(lockedRole!)} Portal`
                          : 'Sign In'}
                    </span>
                  </button>

                  {onCompleteStudentOtpSetup &&
                    ((lockedRole && inviteState?.canActivate) ||
                      (!lockedRole && selectedPortal !== 'owner')) && (
                      <div className="pt-2 border-t border-[#E2E8F0] space-y-1.5">
                        {!lockedRole && selectedPortal === 'teacher' && (
                          <p className="text-[11px] font-semibold text-[#64748B]">
                            First-time Teacher? Activate your Owner-created account with OTP:
                          </p>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (!lockedRole && selectedPortal === 'student' && !studentAdmissionId.trim()) {
                              setLocalError('Enter your compulsory Admission ID before starting Student Activation.');
                              return;
                            }
                            void beginOtpFlow(
                              !lockedRole && selectedPortal === 'student'
                                ? studentAdmissionId.trim() || identifier.trim()
                                : identifier.trim(),
                              'first_login'
                            );
                          }}
                          className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] text-[#1D4ED8] text-xs font-semibold hover:bg-[#DBEAFE] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Smartphone className="w-3.5 h-3.5" />
                          <span>
                            {lockedRole
                              ? `First-Time ${getRoleDisplayLabel(lockedRole)} Activation`
                              : selectedPortal === 'teacher'
                                ? 'First-Time Teacher Activation'
                                : `First-Time ${selectedPortal === 'parent' ? 'Parent' : 'Student'} Activation (Verify OTP & Create Password)`}
                          </span>
                        </button>
                      </div>
                    )}

                  {!lockedRole && (
                    <>
                      <div className="relative py-1">
                        <div className="absolute inset-0 flex items-center" aria-hidden="true">
                          <div className="w-full border-t border-[#E2E8F0]" />
                        </div>
                        <div className="relative flex justify-center text-xs">
                          <span className="bg-white px-2.5 text-[#64748B]">or</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={signingIn}
                        onClick={() => {
                          if (!lockedRole && selectedPortal === 'student' && !studentAdmissionId.trim()) {
                            setLocalError('Enter your compulsory Admission ID before continuing with Google Sign-In.');
                            return;
                          }
                          setLocalError(null);
                          void onGoogleSignIn(
                            rememberMe,
                            effectiveExpectedRole,
                            !lockedRole && selectedPortal === 'student'
                              ? studentAdmissionId.trim()
                              : undefined
                          );
                        }}
                        className="w-full min-h-[44px] px-5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-[#0F172A] text-sm font-semibold hover:bg-[#F8FAFC] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                      >
                        <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
                        <span>
                          Continue with Google
                          {!lockedRole
                            ? ` (${selectedPortal === 'owner' ? 'Owner' : selectedPortal === 'teacher' ? 'Teacher' : selectedPortal === 'student' ? 'Student' : 'Parent'})`
                            : ''}
                        </span>
                      </button>

                      {onEnterClientDemo && (
                        <button
                          type="button"
                          onClick={onEnterClientDemo}
                          className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-[#BFDBFE] bg-[#F8FAFC] text-[#1D4ED8] text-xs font-semibold hover:bg-[#EFF6FF] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                        >
                          <GraduationCap className="w-4 h-4" />
                          <span>Open Interactive Client Preview</span>
                        </button>
                      )}
                    </>
                  )}
                </form>
              )}

              {mode === 'forgot' && (
                <form onSubmit={(e) => void handleResetSubmit(e)} className="space-y-4" noValidate>
                  {displayedError && (
                    <div
                      role="alert"
                      className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-4 py-3 text-xs sm:text-sm text-[#DC2626]"
                    >
                      {displayedError}
                    </div>
                  )}

                  {resetSuccess && (
                    <div
                      role="status"
                      className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl px-4 py-3 text-xs sm:text-sm text-[#15803D]"
                    >
                      {resetSuccess}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label
                      htmlFor="reset-identifier"
                      className="block text-xs font-semibold text-[#334155]"
                    >
                      {lockedRole
                        ? `Registered Mobile Number or ${getMemberIdLabel(lockedRole)}`
                        : 'Registered Email / Mobile Number / User ID'}
                    </label>
                    <input
                      id="reset-identifier"
                      type="text"
                      required
                      placeholder={
                        lockedRole
                          ? getMemberIdPlaceholder(lockedRole)
                          : 'Students/Teachers/Parents: Mobile or ID · Owner: Email'
                      }
                      value={resetIdentifier}
                      onChange={(e) => setResetIdentifier(e.target.value)}
                      className="w-full min-h-[44px] input-field px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={resetting}
                    className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>{resetting ? 'Checking Account...' : 'Continue Password Reset'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setLocalError(null);
                      setResetSuccess(null);
                    }}
                    className="w-full min-h-[40px] px-4 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#334155] text-xs font-semibold hover:bg-[#F8FAFC] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Sign In</span>
                  </button>
                </form>
              )}

              {mode === 'student_otp' && (
                <div className="space-y-4">
                  <div className="pb-2 border-b border-[#E2E8F0]">
                    <h3 className="text-sm font-bold text-[#0F172A]">
                      {otpPurpose === 'forgot_password'
                        ? `Reset ${activeOtpRole ? getRoleDisplayLabel(activeOtpRole) : 'Account'} Password via OTP`
                        : `First-Time ${activeOtpRole ? getRoleDisplayLabel(activeOtpRole) : 'Account'} Activation`}
                    </h3>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      {activeOtpRole === 'teacher' && otpPurpose === 'first_login'
                        ? 'Enter your Owner-registered Mobile Number or Teacher ID to verify OTP and activate your account.'
                        : 'Verify the 6-digit OTP sent to your registered mobile number to set your password.'}
                    </p>
                  </div>
                  {displayedError && (
                    <div
                      role="alert"
                      className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-4 py-3 text-xs sm:text-sm text-[#DC2626]"
                    >
                      {displayedError}
                    </div>
                  )}

                  {otpSentInfo && (
                    <div
                      role="status"
                      className={`rounded-xl px-4 py-3 text-xs sm:text-sm space-y-1 border ${
                        otpSentInfo.deliveryChannel === 'relay'
                          ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                          : 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1E40AF]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold">
                          {getMemberIdLabel(otpSentInfo.role || activeOtpRole)}: {otpSentInfo.memberCode} ({otpSentInfo.maskedPhone})
                        </p>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold">
                          <Clock className="w-3 h-3" />
                          <span>Valid {otpSentInfo.expiresInMinutes || 10} min</span>
                        </span>
                      </div>
                      <p>{otpSentInfo.message}</p>
                    </div>
                  )}

                  {!otpSentInfo ? (
                    <form onSubmit={(e) => void handleSendOtpSubmit(e)} className="space-y-4" noValidate>
                      <div className="space-y-1.5">
                        <label
                          htmlFor="otp-student-identifier"
                          className="block text-xs font-semibold text-[#334155]"
                        >
                          Registered Mobile Number or {getMemberIdLabel(activeOtpRole)}
                        </label>
                        <div className="grid grid-cols-12 gap-2">
                          <select
                            aria-label="Country code"
                            value={countryCode}
                            onChange={(e) => setCountryCode(e.target.value)}
                            className="col-span-4 sm:col-span-4 min-h-[44px] input-field px-2.5 text-xs font-semibold"
                          >
                            <option value="+91">+91 (India)</option>
                            <option value="+1">+1 (US/CA)</option>
                            <option value="+44">+44 (UK)</option>
                            <option value="+971">+971 (UAE)</option>
                            <option value="+65">+65 (SG)</option>
                          </select>
                          <input
                            id="otp-student-identifier"
                            type="text"
                            required
                            placeholder={getMemberIdPlaceholder(activeOtpRole)}
                            value={otpIdentifier}
                            onChange={(e) => setOtpIdentifier(e.target.value)}
                            className="col-span-8 sm:col-span-8 min-h-[44px] input-field px-3.5 py-2.5 text-sm"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-[#334155]">OTP Delivery Method</p>
                        <div className="grid grid-cols-3 gap-2">
                          {[
                            { id: 'auto' as const, label: 'Auto (SMS / WA)' },
                            { id: 'sms' as const, label: 'Normal SMS' },
                            { id: 'whatsapp' as const, label: 'WhatsApp' },
                          ].map((ch) => (
                            <button
                              key={ch.id}
                              type="button"
                              onClick={() => setOtpChannel(ch.id)}
                              className={`min-h-[36px] px-2 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                                otpChannel === ch.id
                                  ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                                  : 'bg-white border-[#E2E8F0] text-[#334155] hover:bg-[#F8FAFC]'
                              }`}
                            >
                              {ch.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={otpBusy || resendCooldownSec > 0}
                        className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                      >
                        <Smartphone className="w-4 h-4" />
                        <span>
                          {otpBusy
                            ? 'Sending OTP...'
                            : resendCooldownSec > 0
                              ? `Wait ${resendCooldownSec}s to Request OTP`
                              : 'Send 6-Digit OTP'}
                        </span>
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={(e) => void handleVerifyOtpSubmit(e)} className="space-y-4" noValidate>
                      <div className="space-y-1.5">
                        <label
                          htmlFor="student-otp-code"
                          className="block text-xs font-semibold text-[#334155]"
                        >
                          6-Digit OTP Verification Code
                        </label>
                        <input
                          id="student-otp-code"
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          required
                          placeholder="Enter 6-digit OTP"
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
                          className="w-full min-h-[44px] input-field px-3.5 py-2.5 text-sm tracking-widest font-semibold"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="student-new-password"
                          className="block text-xs font-semibold text-[#334155]"
                        >
                          Create Password (min 6 characters)
                        </label>
                        <div className="relative">
                          <input
                            id="student-new-password"
                            type={showNewPassword ? 'text' : 'password'}
                            required
                            placeholder="Create your own password"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            className="w-full min-h-[44px] input-field pl-3.5 pr-11 py-2.5 text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => setShowNewPassword((prev) => !prev)}
                            aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                            className="absolute inset-y-0 right-0 px-3 flex items-center text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                          >
                            {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="student-confirm-password"
                          className="block text-xs font-semibold text-[#334155]"
                        >
                          Confirm Password
                        </label>
                        <input
                          id="student-confirm-password"
                          type={showNewPassword ? 'text' : 'password'}
                          required
                          placeholder="Re-enter your password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="w-full min-h-[44px] input-field px-3.5 py-2.5 text-sm"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={otpBusy || signingIn}
                        className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                      >
                        <KeyRound className="w-4 h-4" />
                        <span>
                          {otpBusy || signingIn ? 'Verifying & Signing In...' : 'Verify OTP & Set Password'}
                        </span>
                      </button>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          disabled={otpBusy || resendCooldownSec > 0}
                          onClick={() => void beginOtpFlow(otpIdentifier, otpPurpose, otpChannel)}
                          className="text-xs font-semibold text-[#1D4ED8] hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer"
                        >
                          {resendCooldownSec > 0
                            ? `Resend OTP in ${resendCooldownSec}s`
                            : 'Resend OTP'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOtpSentInfo(null);
                            setLocalError(null);
                          }}
                          className="text-xs font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                        >
                          Change Mobile / Channel
                        </button>
                      </div>
                    </form>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setOtpSentInfo(null);
                      setLocalError(null);
                    }}
                    className="w-full min-h-[40px] px-4 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[#334155] text-xs font-semibold hover:bg-[#F8FAFC] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Sign In</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-6 space-y-6">
            <div className="surface-card p-6 flex flex-col sm:flex-row items-center gap-5 border-[#CBD5E1] bg-white">
              <BrandLogo size="hero" className="border-[#E2E8F0] shadow-sm" />
              <div className="text-center sm:text-left space-y-2 min-w-0">
                <p className="text-xs uppercase tracking-wider text-[#EA580C] font-bold">
                  {lockedRoleHeading
                    ? `${lockedRoleHeading} · Aditya Coaching Classes`
                    : 'Official Institute Portal'}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0B2545] leading-[1.15]">
                  {lockedRole
                    ? `Exclusive access to your ${getRoleDisplayLabel(lockedRole)} Portal.`
                    : 'One secure login for your assigned portal.'}
                </h2>
                <p className="text-xs sm:text-sm font-semibold text-[#0B2545]/80 italic">
                  {BRAND_SLOGAN}
                </p>
                <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                  {lockedRole
                    ? `Use your registered mobile number or ${getMemberIdLabel(lockedRole)} sent via WhatsApp to activate or sign in to your ${getRoleDisplayLabel(lockedRole)} Portal.`
                    : 'Sign in with your institute credentials to automatically open your Owner, Teacher, Student, or Parent portal.'}
                </p>
              </div>
            </div>

            <div className="surface-card p-6 space-y-4">
              <div className="divide-y divide-[#E2E8F0]">
                {visiblePortals.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.title} className="py-3.5 first:pt-0 last:pb-0 flex items-start gap-3.5">
                      <div className="w-9 h-9 rounded-lg bg-[#FFF7ED] border border-[#FED7AA] text-[#EA580C] flex items-center justify-center shrink-0 mt-0.5">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="space-y-0.5 min-w-0">
                        <h3 className="text-sm font-semibold text-[#0B2545]">{item.title}</h3>
                        <p className="text-xs text-[#64748B] leading-relaxed">{item.description}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-[#E2E8F0] bg-white py-5 text-center text-xs text-[#475569]">
        <span className="font-semibold text-[#0B2545]">Aditya Coaching Classes</span> ·{' '}
        <span className="italic text-[#EA580C]">{BRAND_SLOGAN}</span>
      </footer>
    </div>
  );
}
