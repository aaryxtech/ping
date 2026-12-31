import { useState } from 'react';
import { sanitizeHttpsUrl } from '../utils/urlValidation';
import type { PresenceStatus } from '../types/ping';

interface UserAvatarProps {
  name: string;
  seed?: string;
  photoURL?: string;
  usePhoto?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showPresence?: boolean;
  status?: PresenceStatus;
  online?: boolean;
  className?: string;
}

const AVATAR_TONES = [
  { bg: 'bg-[#0c0c10]', text: 'text-white' },
  { bg: 'bg-[#a99bee]', text: 'text-white' },
  { bg: 'bg-[#f0eff5]', text: 'text-[#18181f]' },
  { bg: 'bg-[#2a245f]', text: 'text-white' },
];

function getToneIndex(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % AVATAR_TONES.length;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'w-8 h-8 text-xs',
  sm: 'w-10 h-10 text-sm',
  md: 'w-[50px] h-[50px] text-[19px]',
  lg: 'w-14 h-14 text-xl',
  xl: 'w-[120px] h-[120px] text-4xl',
};

const DOT_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'w-2.5 h-2.5 border-[1.5px]',
  sm: 'w-3 h-3 border-2',
  md: 'w-3.5 h-3.5 border-2',
  lg: 'w-4 h-4 border-2',
  xl: 'w-5 h-5 border-[3px]',
};

export function UserAvatar({
  name,
  seed = name,
  photoURL,
  usePhoto = true,
  size = 'md',
  showPresence = false,
  status,
  online = false,
  className = '',
}: UserAvatarProps) {
  const [imageError, setImageError] = useState(false);
  const safePhotoUrl = sanitizeHttpsUrl(photoURL);
  const showImage = Boolean(safePhotoUrl && usePhoto && !imageError);
  const initial = (name.trim()[0] || 'P').toUpperCase();
  const tone = AVATAR_TONES[getToneIndex(seed || name || 'ping')];

  const resolvedStatus: PresenceStatus = status ?? (online ? 'online' : 'offline');
  const dotColor =
    resolvedStatus === 'online'
      ? 'bg-[#22c55e] border-white'
      : resolvedStatus === 'offline'
        ? 'bg-[#d4d4dc] border-white'
        : 'bg-[#f4f3f8] border-white ring-1 ring-[#b8b7c4]';

  const dotLabel =
    resolvedStatus === 'online'
      ? 'Online (best-effort)'
      : resolvedStatus === 'offline'
        ? 'Offline'
        : 'Status unknown';

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {showImage ? (
        <img
          src={safePhotoUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImageError(true)}
          className={`${SIZE_CLASSES[size]} rounded-full object-cover bg-[#efeff5]`}
        />
      ) : (
        <div
          aria-label={name}
          className={`${SIZE_CLASSES[size]} ${tone.bg} ${tone.text} rounded-full flex items-center justify-center font-semibold select-none`}
        >
          {initial}
        </div>
      )}

      {showPresence && (
        <span
          title={dotLabel}
          aria-label={dotLabel}
          className={`${DOT_CLASSES[size]} ${dotColor} absolute -bottom-0.5 -right-0.5 rounded-full`}
        />
      )}
    </div>
  );
}
