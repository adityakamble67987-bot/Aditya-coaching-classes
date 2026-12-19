import { useRef, useState, type ChangeEvent } from 'react';
import { Camera, RotateCcw } from 'lucide-react';
import type { AvatarType, UserGender, UserProfile, UserRole } from '../types/meridian';
import {
  getInitials,
  resizeImageFileToDataUrl,
  resolveAvatarInfo,
  resolveDefaultAvatarType,
} from '../utils/avatars';

interface UserAvatarProps {
  user?: Pick<UserProfile, 'uid' | 'role' | 'gender' | 'avatarType' | 'photoURL' | 'displayName'> | null;
  roleFallback?: UserRole;
  genderFallback?: UserGender;
  nameFallback?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  canEdit?: boolean;
  onUploadPhoto?: (payload: { photoURL: string; avatarType: AvatarType }) => Promise<void>;
  onResetPhoto?: () => Promise<void>;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-[10px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-16 h-16 text-base',
  xl: 'w-20 h-20 text-lg',
};

export function UserAvatar({
  user,
  roleFallback = 'student',
  genderFallback,
  nameFallback,
  size = 'md',
  className = '',
  canEdit = false,
  onUploadPhoto,
  onResetPhoto,
}: UserAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const effectiveProfile = user || {
    role: roleFallback,
    gender: genderFallback,
    displayName: nameFallback || '',
  };

  const info = resolveAvatarInfo(effectiveProfile);
  const displayName = user?.displayName || nameFallback || 'User';

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUploadPhoto) return;
    setUploadError(null);
    setBusy(true);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file);
      setFailedSrc(null);
      await onUploadPhoto({ photoURL: dataUrl, avatarType: 'custom' });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to upload profile photo.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReset() {
    if (!onResetPhoto) return;
    setUploadError(null);
    setBusy(true);
    try {
      setFailedSrc(null);
      await onResetPhoto();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to reset profile photo.');
    } finally {
      setBusy(false);
    }
  }

  const defaultType = resolveDefaultAvatarType(
    effectiveProfile.role,
    effectiveProfile.gender,
    effectiveProfile.displayName
  );

  return (
    <div className={`inline-flex flex-col items-center gap-1.5 shrink-0 ${className}`}>
      <div className="relative inline-flex shrink-0">
        <div
          className={`${SIZE_CLASSES[size]} rounded-full overflow-hidden border border-[#CBD5E1] bg-[#EFF6FF] flex items-center justify-center shadow-2xs`}
        >
          {failedSrc !== info.src ? (
            <img
              key={info.src}
              src={info.src}
              alt={`${displayName} (${info.isCustom ? 'profile photo' : `${defaultType} avatar`})`}
              onError={() => setFailedSrc(info.src)}
              className={`w-full h-full object-cover ${info.needsCircleZoom ? 'scale-[1.12]' : ''}`}
            />
          ) : (
            <span className="font-display font-bold text-[#1D4ED8]">{getInitials(displayName)}</span>
          )}
        </div>

        {canEdit && onUploadPhoto && (
          <>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => void handleFileChange(e)}
              className="sr-only"
              aria-label={`Upload profile photo for ${displayName}`}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
              title="Upload Profile Photo"
              aria-label={`Upload profile photo for ${displayName}`}
              className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#1D4ED8] text-white border-2 border-white flex items-center justify-center hover:bg-[#1E40AF] disabled:opacity-50 cursor-pointer shadow-xs"
            >
              <Camera className="w-3.5 h-3.5" />
            </button>
          </>
        )}
      </div>

      {canEdit && onResetPhoto && info.isCustom && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleReset()}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer disabled:opacity-50"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Use Default Avatar</span>
        </button>
      )}

      {uploadError && (
        <p role="alert" className="text-[11px] text-[#DC2626] max-w-[180px] text-center leading-tight">
          {uploadError}
        </p>
      )}
    </div>
  );
}
