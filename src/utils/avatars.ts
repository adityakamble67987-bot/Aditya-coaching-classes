import type { AvatarType, InvitationStatus, UserGender, UserProfile, UserRole } from '../types/meridian';

export const DEFAULT_AVATAR_IMAGES: Record<Exclude<AvatarType, 'custom'>, string> = {
  boy: '/avatars/boy.jpg',
  girl: '/avatars/girl.jpg',
  teacher: '/avatars/teacher.jpg',
  parent: '/avatars/parent.jpg',
  owner: '/avatars/owner.jpg',
};

export const SAFE_PHOTO_URL_REGEX = /^(https:\/\/.*|data:image\/(jpeg|png|webp);base64,.*)$/;
export const MAX_PHOTO_URL_CHARS = 45000;

export const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const KNOWN_FEMALE_FIRST_NAMES = new Set([
  'ananya', 'diya', 'aadhya', 'nisha', 'meera', 'priya', 'sneha', 'pooja', 'neha',
  'kavya', 'ishita', 'tanvi', 'shruti', 'sakshi', 'riya', 'divya', 'aditi', 'swati',
  'rutuja', 'sayali', 'vaishnavi', 'pranali', 'shreya', 'akanksha', 'komal', 'nikita',
  'sonali', 'aarti', 'anita', 'sunita', 'rekha', 'seema', 'suman', 'radha', 'maya',
  'geeta', 'meena', 'deepa', 'kiran', 'asha', 'usha', 'shobha', 'jyoti', 'archana',
  'varsha', 'pallavi', 'sujata', 'madhuri', 'rashmi', 'manisha', 'shilpa', 'sheetal',
]);

const KNOWN_MALE_FIRST_NAMES = new Set([
  'aarav', 'vivaan', 'reyansh', 'arjun', 'ishaan', 'pranav', 'siddharth', 'rohan',
  'aditya', 'rahul', 'amit', 'rohit', 'nikhil', 'sumit', 'yash', 'omkar', 'kunal',
  'sahil', 'akash', 'prasad', 'atharva', 'vedant', 'varun', 'tanmay', 'harsh',
  'abhishek', 'mayur', 'shubham', 'sanket', 'vikas', 'deepak', 'suresh', 'rajesh',
  'mahesh', 'ramesh', 'sanjay', 'vijay', 'ajay', 'anil', 'sunil', 'manoj', 'ashok',
  'santosh', 'ganesh', 'prakash', 'dinesh', 'kishore', 'sachin', 'nitin', 'gaurav',
]);

export function inferStudentGender(displayName?: string, explicit?: UserGender): UserGender {
  if (explicit === 'boy' || explicit === 'girl' || explicit === 'other') {
    return explicit;
  }
  const first = (displayName || '')
    .trim()
    .toLowerCase()
    .split(/\s+/)[0]
    ?.replace(/[^a-z]/g, '');
  if (!first) return 'boy';
  if (KNOWN_FEMALE_FIRST_NAMES.has(first)) return 'girl';
  if (KNOWN_MALE_FIRST_NAMES.has(first)) return 'boy';
  return 'boy';
}

export function resolveDefaultAvatarType(
  role: UserRole,
  gender?: UserGender,
  displayName?: string
): Exclude<AvatarType, 'custom'> {
  if (role === 'owner') return 'owner';
  if (role === 'teacher') return 'teacher';
  if (role === 'parent') return 'parent';
  const resolvedGender = inferStudentGender(displayName, gender);
  return resolvedGender === 'girl' ? 'girl' : 'boy';
}

export function isSafePhotoUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > MAX_PHOTO_URL_CHARS) return false;
  return SAFE_PHOTO_URL_REGEX.test(trimmed);
}

export function resolveAvatarInfo(
  user?: Pick<UserProfile, 'role' | 'gender' | 'avatarType' | 'photoURL' | 'displayName'> | null
): { src: string; avatarType: AvatarType; isCustom: boolean; needsCircleZoom: boolean } {
  if (!user) {
    return {
      src: DEFAULT_AVATAR_IMAGES.boy,
      avatarType: 'boy',
      isCustom: false,
      needsCircleZoom: true,
    };
  }

  if (isSafePhotoUrl(user.photoURL)) {
    return {
      src: user.photoURL!.trim(),
      avatarType: 'custom',
      isCustom: true,
      needsCircleZoom: false,
    };
  }

  const defaultType: Exclude<AvatarType, 'custom'> =
    user.avatarType && user.avatarType !== 'custom'
      ? user.avatarType
      : resolveDefaultAvatarType(user.role, user.gender, user.displayName);

  // Override student avatar dynamically if explicit gender is set
  const effectiveType: Exclude<AvatarType, 'custom'> =
    user.role === 'student' && (user.gender === 'boy' || user.gender === 'girl')
      ? user.gender
      : defaultType;

  return {
    src: DEFAULT_AVATAR_IMAGES[effectiveType],
    avatarType: effectiveType,
    isCustom: false,
    // boy & parent generated illustrations have a soft circle inside square canvas
    needsCircleZoom: effectiveType === 'boy' || effectiveType === 'parent',
  };
}

export function getInitials(name?: string): string {
  const parts = (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'AC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function canEditUserAvatar(
  actor: Pick<UserProfile, 'uid' | 'role'> | null | undefined,
  targetUid: string
): boolean {
  if (!actor || !targetUid) return false;
  if (actor.role === 'owner') return true;
  return actor.uid === targetUid;
}

export type ParentInviteDisplayStatus =
  | 'Not Sent'
  | 'Sent'
  | 'Activated'
  | 'Expired'
  | 'Revoked';

export function computeParentInviteDisplayStatus(
  status?: InvitationStatus | 'expired',
  expiresAtIso?: string,
  nowMs: number = Date.now()
): ParentInviteDisplayStatus {
  if (status === 'activated') return 'Activated';
  if (status === 'revoked') return 'Revoked';
  if (status === 'expired') return 'Expired';
  if (expiresAtIso) {
    const expMs = Date.parse(expiresAtIso);
    if (Number.isFinite(expMs) && expMs < nowMs) {
      return 'Expired';
    }
  }
  if (status === 'sent') return 'Sent';
  return 'Not Sent';
}

export async function resizeImageFileToDataUrl(
  file: File,
  maxSizePx = 160,
  quality = 0.8
): Promise<string> {
  if (!ALLOWED_UPLOAD_MIME_TYPES.has(file.type)) {
    throw new Error('Please upload a JPG, PNG, or WebP image file.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Profile photo must be smaller than 5 MB.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read the selected image.'));
    };
    reader.onerror = () => reject(new Error('Failed to read the selected image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Selected file is not a valid image.'));
    el.src = dataUrl;
  });

  const canvas = document.createElement('canvas');
  const side = Math.min(img.width, img.height);
  const sx = Math.max(0, Math.floor((img.width - side) / 2));
  const sy = Math.max(0, Math.floor((img.height - side) / 2));
  canvas.width = maxSizePx;
  canvas.height = maxSizePx;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas is unavailable for image resizing.');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, maxSizePx, maxSizePx);
  ctx.drawImage(img, sx, sy, side, side, 0, 0, maxSizePx, maxSizePx);

  let encoded = canvas.toDataURL('image/jpeg', quality);
  if (encoded.length > MAX_PHOTO_URL_CHARS) {
    encoded = canvas.toDataURL('image/jpeg', 0.55);
  }
  if (encoded.length > MAX_PHOTO_URL_CHARS) {
    throw new Error('Compressed photo is still too large. Please try a simpler image.');
  }
  return encoded;
}
