import { memo } from 'react';
import { Loader2, MessageCircle } from 'lucide-react';
import { UserAvatar } from './UserAvatar';
import { usePresence } from '../hooks/usePresence';
import type { UserProfile } from '../types/ping';

interface UserSearchResultRowProps {
  profile: UserProfile;
  onMessage: (targetUid: string) => void;
  opening?: boolean;
  disabled?: boolean;
}

export const UserSearchResultRow = memo(function UserSearchResultRow({
  profile,
  onMessage,
  opening = false,
  disabled = false,
}: UserSearchResultRowProps) {
  const presence = usePresence(profile.uid, { live: false });
  const statusLabel =
    presence.state === 'online'
      ? 'Online'
      : presence.state === 'offline'
        ? 'Offline'
        : 'Status unknown';
  const statusColor =
    presence.state === 'online'
      ? 'text-[#15803d] font-medium'
      : presence.state === 'offline'
        ? 'text-[#767682]'
        : 'text-[#8a8a98]';

  return (
    <div className="ping-list-item-perf ping-enter-fast w-full min-h-[72px] px-3 sm:px-3.5 py-2.5 sm:py-3 rounded-[20px] bg-white border border-[#f1f0f6] ping-card-shadow flex items-center gap-3 sm:gap-3.5">
      <UserAvatar
        name={profile.displayName || profile.username}
        seed={profile.usernameLower}
        photoURL={profile.photoURL}
        usePhoto={profile.usePhoto}
        size="md"
        showPresence
        status={presence.state}
      />

      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] sm:text-[15.5px] font-semibold text-[#111116]">
          {profile.displayName || profile.username}
        </p>
        <div className="mt-0.5 flex items-center gap-1.5 text-[12.5px] sm:text-[13px] text-[#63636e]">
          <span className="truncate">@{profile.username}</span>
          <span aria-hidden="true">·</span>
          <span className={`whitespace-nowrap ${statusColor}`}>{statusLabel}</span>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onMessage(profile.uid)}
        disabled={disabled || opening}
        className="h-10 min-h-[40px] px-3.5 sm:px-4 rounded-full bg-[#0b0b0e] text-white text-[13px] sm:text-[13.5px] font-semibold inline-flex items-center gap-1.5 hover:bg-[#1f1f28] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer shrink-0 whitespace-nowrap ping-press"
      >
        {opening ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <MessageCircle className="w-3.5 h-3.5" />
        )}
        <span>Message</span>
      </button>
    </div>
  );
});
