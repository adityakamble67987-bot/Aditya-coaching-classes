import { BRAND_LOGO_PATH, BRAND_NAME, BRAND_SLOGAN } from '../utils/branding';

export { BRAND_LOGO_PATH, BRAND_NAME, BRAND_SLOGAN };

interface BrandLogoProps {
  logoUrl?: string;
  alt?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'hero';
  className?: string;
  bordered?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  xs: 'w-8 h-8 p-0.5',
  sm: 'w-10 h-10 p-0.5',
  md: 'w-12 h-12 p-1',
  lg: 'w-16 h-16 p-1',
  xl: 'w-20 h-20 p-1.5',
  hero: 'w-28 h-28 sm:w-32 sm:h-32 p-2',
};

/**
 * Displays the official Aditya Coaching Classes emblem strictly uncropped
 * and unstretched (`object-contain` inside a square white frame).
 */
export function BrandLogo({
  logoUrl,
  alt = BRAND_NAME,
  size = 'sm',
  className = '',
  bordered = true,
}: BrandLogoProps) {
  const safeCustomUrl =
    logoUrl && (logoUrl.startsWith('https://') || logoUrl.startsWith('/'))
      ? logoUrl
      : undefined;
  const src = safeCustomUrl || BRAND_LOGO_PATH;

  return (
    <div
      className={`aspect-square rounded-xl bg-white flex items-center justify-center shrink-0 overflow-hidden ${
        bordered ? 'border border-[#CBD5E1]/90 shadow-xs' : ''
      } ${SIZE_CLASSES[size]} ${className}`}
    >
      <img
        src={src}
        alt={alt}
        className="w-full h-full object-contain select-none"
        draggable={false}
      />
    </div>
  );
}
