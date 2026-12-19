import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, type LucideIcon } from 'lucide-react';
import type {
  AttendanceAnalyticsSummary,
  ExamComparisonPoint,
  MonthlyAttendancePoint,
  MonthlyProgressPoint,
  MonthlyRevenuePoint,
} from '../../utils/analyticsCharts';
import { formatCurrency } from '../../utils/currency';

interface StatCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  icon?: LucideIcon;
  tone?: 'gold' | 'brand' | 'blue' | 'teal' | 'emerald' | 'amber' | 'sky' | 'rose' | 'neutral';
  onClick?: () => void;
}

const TONE_VALUE_COLOR: Record<NonNullable<StatCardProps['tone']>, string> = {
  gold: 'text-[#1D4ED8]',
  brand: 'text-[#1D4ED8]',
  blue: 'text-[#1D4ED8]',
  teal: 'text-[#0F766E]',
  emerald: 'text-[#15803D]',
  amber: 'text-[#B45309]',
  sky: 'text-[#0369A1]',
  rose: 'text-[#DC2626]',
  neutral: 'text-[#0F172A]',
};

const TONE_ICON_BG: Record<NonNullable<StatCardProps['tone']>, string> = {
  gold: 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]',
  brand: 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]',
  blue: 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]',
  teal: 'bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4]',
  emerald: 'bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]',
  amber: 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]',
  sky: 'bg-[#F0F9FF] text-[#0369A1] border border-[#BAE6FD]',
  rose: 'bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]',
  neutral: 'bg-[#F1F5F9] text-[#475569] border border-[#E2E8F0]',
};

export function StatCard({
  label,
  value,
  sublabel,
  icon: Icon,
  tone = 'brand',
  onClick,
}: StatCardProps) {
  const interactiveClasses = onClick
    ? 'hover:border-[#93C5FD] hover:shadow-sm transition-all cursor-pointer text-left w-full'
    : '';

  const content = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold text-[#475569] leading-snug">{label}</p>
        {Icon && (
          <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${TONE_ICON_BG[tone]}`}>
            <Icon className="w-4 h-4" />
          </span>
        )}
      </div>
      <p className={`font-mono-tabular text-2xl sm:text-[1.7rem] font-bold leading-tight ${TONE_VALUE_COLOR[tone]}`}>
        {value}
      </p>
      {sublabel && <p className="text-xs text-[#64748B] truncate">{sublabel}</p>}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`surface-card p-4 sm:p-5 space-y-2 ${interactiveClasses}`}
      >
        {content}
      </button>
    );
  }

  return <div className="surface-card p-4 sm:p-5 space-y-2">{content}</div>;
}

export const MetricCard = StatCard;

interface SectionHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}

export function SectionHeader({ eyebrow, title, description, actions }: SectionHeaderProps) {
  return (
    <header className="border-b border-[#E2E8F0] pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
      <div className="space-y-1 min-w-0">
        {eyebrow && (
          <p className="text-xs uppercase tracking-wider text-[#1D4ED8] font-bold leading-snug">
            {eyebrow}
          </p>
        )}
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] leading-tight">
          {title}
        </h1>
        {description && (
          <p className="text-xs sm:text-sm text-[#475569] max-w-2xl leading-relaxed">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </header>
  );
}

export const PageHeader = SectionHeader;

export function SectionCard({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return <section className={`surface-card p-5 sm:p-6 ${className}`}>{children}</section>;
}

export function HelpBanner({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-start gap-2.5 min-w-0">
        <Info className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" />
        <div className="text-xs leading-relaxed text-[#334155]">
          <p className="font-semibold text-[#0F172A]">{title}</p>
          <p className="text-[#475569] mt-0.5">{description}</p>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="py-10 px-6 text-center space-y-3">
      <div className="mx-auto w-11 h-11 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] flex items-center justify-center text-[#1D4ED8]">
        <Icon className="w-5 h-5" />
      </div>
      <div className="space-y-1 max-w-sm mx-auto">
        <p className="text-sm font-semibold text-[#0F172A]">{title}</p>
        <p className="text-xs text-[#64748B] leading-relaxed">{description}</p>
      </div>
      {action && (
        <div className="pt-1">
          <button
            type="button"
            onClick={action.onClick}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] cursor-pointer whitespace-nowrap"
          >
            {action.label}
          </button>
        </div>
      )}
    </div>
  );
}

export function SkeletonBlock({ lines = 3 }: { lines?: number }) {
  return (
    <div className="surface-card p-6 space-y-3 animate-pulse" aria-busy="true">
      <div className="h-4 w-40 rounded bg-[#E2E8F0]" />
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className="h-3 rounded bg-[#F1F5F9]"
          style={{ width: `${Math.max(45, 92 - idx * 14)}%` }}
        />
      ))}
    </div>
  );
}

interface ToastBannerProps {
  variant: 'success' | 'error' | 'info';
  message: string;
  onDismiss?: () => void;
}

export function ToastBanner({ variant, message, onDismiss }: ToastBannerProps) {
  const palette =
    variant === 'success'
      ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
      : variant === 'error'
        ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
        : 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]';

  const Icon =
    variant === 'success' ? CheckCircle2 : variant === 'error' ? AlertTriangle : Info;

  return (
    <div
      role="status"
      className={`border rounded-xl px-4 py-3 text-xs sm:text-sm font-medium flex items-center justify-between gap-3 ${palette}`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Icon className="w-4 h-4 shrink-0" />
        <span className="leading-relaxed">{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="p-1 opacity-75 hover:opacity-100 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="surface-card w-full max-w-md p-6 space-y-4 shadow-xl border-[#CBD5E1]">
        <div className="space-y-1.5">
          <h3 id="confirm-dialog-title" className="font-display text-xl font-bold text-[#0F172A]">
            {title}
          </h3>
          <p className="text-xs sm:text-sm text-[#475569] leading-relaxed whitespace-pre-line">
            {description}
          </p>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E2E8F0]">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[40px] px-4 py-2 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer whitespace-nowrap ${
              danger
                ? 'bg-[#DC2626] hover:bg-[#B91C1C]'
                : 'bg-[#1D4ED8] hover:bg-[#1E40AF]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function HorizontalProgressMetric({
  label,
  valueLabel,
  percent,
  color = 'brand',
}: {
  label: string;
  valueLabel: string;
  percent: number;
  color?: 'gold' | 'brand' | 'emerald' | 'amber' | 'sky' | 'teal';
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const barColor =
    color === 'emerald'
      ? 'bg-[#16A34A]'
      : color === 'amber'
        ? 'bg-[#D97706]'
        : color === 'teal'
          ? 'bg-[#0D9488]'
          : 'bg-[#2563EB]';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-[#0F172A] font-medium truncate">{label}</span>
        <span className="font-mono-tabular text-[#64748B] shrink-0">{valueLabel}</span>
      </div>
      <div className="h-2 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

export function RevenueBarChart({
  data,
  currencyCode,
}: {
  data: MonthlyRevenuePoint[];
  currencyCode: string;
}) {
  if (data.length === 0) {
    return (
      <div className="py-10 text-center text-xs text-[#64748B]">
        Create fee invoices to see monthly collection and pending fee trends.
      </div>
    );
  }

  const maxVal = Math.max(
    1,
    ...data.map((d) => Math.max(d.billed, d.collected + d.pending))
  );
  const svgW = 540;
  const svgH = 210;
  const padL = 16;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const slotW = plotW / data.length;
  const barW = Math.min(28, Math.max(12, slotW * 0.36));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#1D4ED8] inline-block" />
            <span>Collected</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#E2E8F0] border border-[#CBD5E1] inline-block" />
            <span>Pending</span>
          </span>
        </div>
        <span className="font-mono-tabular font-semibold text-[#0F172A]">
          Peak {formatCurrency(maxVal, currencyCode)}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="w-full h-48 overflow-visible"
        role="img"
        aria-label="Monthly fee revenue bar chart"
      >
        {[0.25, 0.5, 0.75, 1].map((step) => {
          const y = padT + plotH * (1 - step);
          return (
            <line
              key={step}
              x1={padL}
              x2={svgW - padR}
              y1={y}
              y2={y}
              stroke="#E2E8F0"
              strokeDasharray="3 4"
              strokeWidth={1}
            />
          );
        })}

        {data.map((point, idx) => {
          const cx = padL + idx * slotW + slotW / 2;
          const collectedH = Math.max(3, (point.collected / maxVal) * plotH);
          const pendingH = Math.max(0, (point.pending / maxVal) * plotH);
          const yCollected = padT + plotH - collectedH;
          const yPending = yCollected - pendingH;

          return (
            <g key={point.monthKey}>
              {pendingH > 0 && (
                <rect
                  x={cx - barW / 2}
                  y={yPending}
                  width={barW}
                  height={pendingH}
                  rx={4}
                  fill="#E2E8F0"
                  stroke="#CBD5E1"
                  strokeWidth={0.75}
                >
                  <title>{`${point.label} Pending: ${formatCurrency(point.pending, currencyCode)}`}</title>
                </rect>
              )}
              <rect
                x={cx - barW / 2}
                y={yCollected}
                width={barW}
                height={collectedH}
                rx={4}
                fill="#1D4ED8"
              >
                <title>{`${point.label} Collected: ${formatCurrency(point.collected, currencyCode)}`}</title>
              </rect>
              <text
                x={cx}
                y={svgH - 10}
                textAnchor="middle"
                fill="#64748B"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                {point.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function AttendanceDonutChart({ summary }: { summary: AttendanceAnalyticsSummary }) {
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const total = Math.max(1, summary.total);

  const segments = [
    { label: 'Present', count: summary.present, color: '#16A34A' },
    { label: 'Late', count: summary.late, color: '#D97706' },
    { label: 'Absent', count: summary.absent, color: '#DC2626' },
    { label: 'Excused', count: summary.excused, color: '#2563EB' },
  ];

  let cumulativeOffset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 112 112" className="w-full h-full -rotate-90" role="img" aria-label="Attendance distribution ring">
          <circle cx="56" cy="56" r={radius} fill="none" stroke="#E2E8F0" strokeWidth="10" />
          {summary.total > 0 &&
            segments.map((seg) => {
              if (seg.count === 0) return null;
              const segLen = (seg.count / total) * circumference;
              const dashArray = `${segLen} ${circumference - segLen}`;
              const offset = -cumulativeOffset;
              cumulativeOffset += segLen;
              return (
                <circle
                  key={seg.label}
                  cx="56"
                  cy="56"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="10"
                  strokeDasharray={dashArray}
                  strokeDashoffset={offset}
                  strokeLinecap="butt"
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono-tabular text-xl font-bold text-[#0F172A]">
            {summary.total > 0 ? `${summary.overallRate}%` : '—'}
          </span>
          <span className="text-[10px] uppercase tracking-wider text-[#64748B] font-semibold">Present</span>
        </div>
      </div>

      <div className="flex-1 w-full grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
        {segments.map((seg) => (
          <div key={seg.label} className="flex items-center justify-between border-b border-[#E2E8F0] pb-1.5">
            <span className="inline-flex items-center gap-2 text-[#475569]">
              <span
                className="w-2.5 h-2.5 rounded-full inline-block"
                style={{ backgroundColor: seg.color }}
              />
              <span>{seg.label}</span>
            </span>
            <span className="font-mono-tabular font-semibold text-[#0F172A]">{seg.count}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ExamComparisonChart({ points }: { points: ExamComparisonPoint[] }) {
  if (points.length === 0) {
    return (
      <div className="py-8 text-center text-xs text-[#64748B]">
        Record two or more exam marks to view progression and previous examination comparison.
      </div>
    );
  }

  const sliced = points.slice(-8);
  const svgW = 540;
  const svgH = 200;
  const padL = 26;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const slotW = plotW / sliced.length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#2563EB] inline-block" />
            <span>Current Exam %</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#CBD5E1] inline-block" />
            <span>Previous Exam %</span>
          </span>
        </div>
        <span className="font-mono-tabular text-[#1D4ED8] font-semibold">
          Latest: {sliced[sliced.length - 1].percent}%
          {sliced[sliced.length - 1].deltaPercent !== null &&
            ` (${sliced[sliced.length - 1].deltaPercent! >= 0 ? '+' : ''}${sliced[sliced.length - 1].deltaPercent}% vs prev)`}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="w-full h-44 overflow-visible"
        role="img"
        aria-label="Examination comparison chart"
      >
        {[25, 50, 75, 100].map((pct) => {
          const y = padT + plotH * (1 - pct / 100);
          return (
            <g key={pct}>
              <line
                x1={padL}
                x2={svgW - padR}
                y1={y}
                y2={y}
                stroke="#E2E8F0"
                strokeDasharray="3 4"
                strokeWidth={1}
              />
              <text x={2} y={y + 3} fill="#64748B" fontSize="9" fontFamily="JetBrains Mono, monospace">
                {pct}%
              </text>
            </g>
          );
        })}

        {sliced.map((pt, idx) => {
          const cx = padL + idx * slotW + slotW / 2;
          const barW = Math.min(20, Math.max(10, slotW * 0.28));
          const curH = Math.max(4, (pt.percent / 100) * plotH);
          const prevH = pt.previousPercent !== null ? Math.max(4, (pt.previousPercent / 100) * plotH) : 0;

          return (
            <g key={pt.id}>
              {pt.previousPercent !== null && (
                <rect
                  x={cx - barW - 2}
                  y={padT + plotH - prevH}
                  width={barW}
                  height={prevH}
                  rx={3}
                  fill="#CBD5E1"
                >
                  <title>{`Previous Exam: ${pt.previousPercent}%`}</title>
                </rect>
              )}
              <rect
                x={pt.previousPercent !== null ? cx + 2 : cx - barW / 2}
                y={padT + plotH - curH}
                width={barW}
                height={curH}
                rx={3}
                fill="#2563EB"
              >
                <title>{`${pt.label} (${pt.subject}): ${pt.score}/${pt.maxScore} (${pt.percent}%)`}</title>
              </rect>
              <text
                x={cx}
                y={svgH - 10}
                textAnchor="middle"
                fill="#64748B"
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
              >
                {pt.subject.slice(0, 6)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function MonthlyAttendanceBarChart({ data }: { data: MonthlyAttendancePoint[] }) {
  if (data.length === 0) {
    return (
      <div className="py-6 text-center text-xs text-[#64748B]">
        Attendance records across sessions will appear as a monthly trend chart here.
      </div>
    );
  }

  const sliced = data.slice(-6);
  const svgW = 520;
  const svgH = 180;
  const padL = 26;
  const padR = 14;
  const padT = 16;
  const padB = 30;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const slotW = plotW / sliced.length;
  const barW = Math.min(28, Math.max(12, slotW * 0.42));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
        <span>Monthly Attendance Rate (%)</span>
        <span className="font-mono-tabular font-semibold text-[#15803D]">
          Latest: {sliced[sliced.length - 1].rate}% ({sliced[sliced.length - 1].present + sliced[sliced.length - 1].late}/{sliced[sliced.length - 1].total})
        </span>
      </div>
      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="w-full h-40 overflow-visible"
        role="img"
        aria-label="Monthly attendance bar chart"
      >
        {[25, 50, 75, 100].map((pct) => {
          const y = padT + plotH * (1 - pct / 100);
          return (
            <g key={pct}>
              <line x1={padL} x2={svgW - padR} y1={y} y2={y} stroke="#E2E8F0" strokeDasharray="3 4" strokeWidth={1} />
              <text x={2} y={y + 3} fill="#64748B" fontSize="9" fontFamily="JetBrains Mono, monospace">
                {pct}%
              </text>
            </g>
          );
        })}
        {sliced.map((pt, idx) => {
          const cx = padL + idx * slotW + slotW / 2;
          const h = Math.max(4, (pt.rate / 100) * plotH);
          const color = pt.rate >= 75 ? '#16A34A' : pt.rate >= 50 ? '#D97706' : '#DC2626';
          return (
            <g key={pt.monthKey}>
              <rect
                x={cx - barW / 2}
                y={padT + plotH - h}
                width={barW}
                height={h}
                rx={4}
                fill={color}
              >
                <title>{`${pt.label}: ${pt.rate}% (${pt.present} present, ${pt.absent} absent)`}</title>
              </rect>
              <text x={cx} y={padT + plotH - h - 4} textAnchor="middle" fill="#0F172A" fontSize="9" fontFamily="JetBrains Mono, monospace">
                {pt.rate}%
              </text>
              <text x={cx} y={svgH - 8} textAnchor="middle" fill="#64748B" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                {pt.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function MonthlyProgressTrendChart({ data }: { data: MonthlyProgressPoint[] }) {
  if (data.length === 0) {
    return (
      <div className="py-6 text-center text-xs text-[#64748B]">
        Monthly progress trends appear once attendance or exam marks are recorded.
      </div>
    );
  }

  const sliced = data.slice(-6);
  const svgW = 520;
  const svgH = 180;
  const padL = 26;
  const padR = 14;
  const padT = 16;
  const padB = 30;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const slotW = plotW / sliced.length;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#1D4ED8] inline-block" />
            <span>Overall Progress %</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#0D9488] inline-block" />
            <span>Exam Average %</span>
          </span>
        </div>
        <span className="font-mono-tabular font-semibold text-[#1D4ED8]">
          Latest Overall: {sliced[sliced.length - 1].overallScore}%
        </span>
      </div>
      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="w-full h-40 overflow-visible"
        role="img"
        aria-label="Monthly student progress chart"
      >
        {[25, 50, 75, 100].map((pct) => {
          const y = padT + plotH * (1 - pct / 100);
          return (
            <g key={pct}>
              <line x1={padL} x2={svgW - padR} y1={y} y2={y} stroke="#E2E8F0" strokeDasharray="3 4" strokeWidth={1} />
              <text x={2} y={y + 3} fill="#64748B" fontSize="9" fontFamily="JetBrains Mono, monospace">
                {pct}%
              </text>
            </g>
          );
        })}
        {sliced.map((pt, idx) => {
          const cx = padL + idx * slotW + slotW / 2;
          const barW = Math.min(18, Math.max(9, slotW * 0.25));
          const overallH = Math.max(4, (pt.overallScore / 100) * plotH);
          const examVal = pt.examAverage ?? 0;
          const examH = pt.examAverage !== null ? Math.max(4, (examVal / 100) * plotH) : 0;

          return (
            <g key={pt.monthKey}>
              <rect
                x={pt.examAverage !== null ? cx - barW - 2 : cx - barW / 2}
                y={padT + plotH - overallH}
                width={barW}
                height={overallH}
                rx={3}
                fill="#1D4ED8"
              >
                <title>{`${pt.label} Overall Score: ${pt.overallScore}%`}</title>
              </rect>
              {pt.examAverage !== null && (
                <rect
                  x={cx + 2}
                  y={padT + plotH - examH}
                  width={barW}
                  height={examH}
                  rx={3}
                  fill="#0D9488"
                >
                  <title>{`${pt.label} Exam Avg: ${pt.examAverage}%`}</title>
                </rect>
              )}
              <text x={cx} y={svgH - 8} textAnchor="middle" fill="#64748B" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                {pt.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
