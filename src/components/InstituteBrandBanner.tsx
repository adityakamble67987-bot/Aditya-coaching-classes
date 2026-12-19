import type { ReactNode } from 'react';
import { BrandLogo, BRAND_NAME, BRAND_SLOGAN } from './BrandLogo';

interface InstituteBrandBannerProps {
  logoUrl?: string;
  instituteName?: string;
  tagline?: string;
  portalLabel: string;
  greeting?: string;
  subtitle?: string;
  rightSlot?: ReactNode;
}

/**
 * Clean Navy Blue, Orange & White institute header banner displayed on
 * Student, Teacher, Parent, and Owner dashboards. Keeps the official logo
 * proportions and original design strictly intact.
 */
export function InstituteBrandBanner({
  logoUrl,
  instituteName,
  tagline,
  portalLabel,
  greeting,
  subtitle,
  rightSlot,
}: InstituteBrandBannerProps) {
  const displayName = instituteName?.trim() || BRAND_NAME;
  const displaySlogan =
    tagline && tagline.trim() && !tagline.toLowerCase().includes('excellence in science')
      ? tagline.trim()
      : BRAND_SLOGAN;

  return (
    <section
      aria-label={`${displayName} ${portalLabel}`}
      className="relative overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white shadow-xs"
    >
      <div className="h-1.5 w-full brand-accent-bar" aria-hidden="true" />
      <div className="px-4 py-4 sm:px-6 sm:py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
          <BrandLogo logoUrl={logoUrl} alt={displayName} size="lg" className="border-[#CBD5E1]" />
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#EA580C]">
                {portalLabel}
              </span>
              <span aria-hidden="true" className="text-[#CBD5E1]">
                •
              </span>
              <span className="text-xs font-semibold text-[#0B2545] truncate">
                {displayName}
              </span>
            </div>
            {greeting && (
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#0B2545] leading-tight truncate">
                {greeting}
              </h2>
            )}
            <p className="text-xs sm:text-[13px] text-[#475569] italic leading-snug">
              {displaySlogan}
            </p>
            {subtitle && (
              <p className="text-[11px] sm:text-xs text-[#64748B] truncate pt-0.5">
                {subtitle}
              </p>
            )}
          </div>
        </div>
        {rightSlot && <div className="flex flex-wrap items-center gap-2 shrink-0">{rightSlot}</div>}
      </div>
    </section>
  );
}
