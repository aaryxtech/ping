import { memo, useEffect, useRef, type MouseEvent, type TouchEvent } from 'react';
import { Check, CheckCheck, ChevronRight } from 'lucide-react';
import { UserAvatar } from './UserAvatar';
import { usePresence } from '../hooks/usePresence';
import { usePartnerTyping } from '../hooks/useTyping';
import { formatChatListTime } from '../utils/dateFormatter';
import type { ConversationWithPartner } from '../types/ping';

const LONG_PRESS_MS = 460;

interface ChatListItemProps {
  item: ConversationWithPartner;
  isActive?: boolean;
  onSelect: (conversationId: string) => void;
  onLongPress?: (item: ConversationWithPartner) => void;
}

export const ChatListItem = memo(function ChatListItem({
  item,
  isActive = false,
  onSelect,
  onLongPress,
}: ChatListItemProps) {
  const { conversation, partner, partnerUid, isUnread, isLastFromSelf, lastMessageReceipt } = item;
  const presence = usePresence(partnerUid, { live: false });
  const isPartnerTyping = usePartnerTyping(conversation, partnerUid);

  const title = partner?.displayName || partner?.username || 'PING user';
  const preview = conversation.lastMessage || 'Say hello to start chatting';
  const timeText = formatChatListTime(conversation.lastMessageAt ?? conversation.updatedAt);

  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const didLongPressRef = useRef(false);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearLongPress();
  }, []);

  const handleTouchStart = (e: TouchEvent<HTMLButtonElement>) => {
    if (!onLongPress || e.touches.length !== 1) return;
    startXRef.current = e.touches[0].clientX;
    startYRef.current = e.touches[0].clientY;
    didLongPressRef.current = false;

    clearLongPress();
    longPressTimerRef.current = window.setTimeout(() => {
      didLongPressRef.current = true;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(14);
      }
      onLongPress(item);
    }, LONG_PRESS_MS);
  };

  const handleTouchMove = (e: TouchEvent<HTMLButtonElement>) => {
    if (startXRef.current === null || startYRef.current === null) return;
    const dx = Math.abs(e.touches[0].clientX - startXRef.current);
    const dy = Math.abs(e.touches[0].clientY - startYRef.current);
    if (dx > 10 || dy > 10) {
      clearLongPress();
    }
  };

  const handleTouchEnd = () => {
    clearLongPress();
    startXRef.current = null;
    startYRef.current = null;
  };

  const handleContextMenu = (e: MouseEvent<HTMLButtonElement>) => {
    if (!onLongPress) return;
    e.preventDefault();
    onLongPress(item);
  };

  const handleClick = () => {
    if (didLongPressRef.current) {
      didLongPressRef.current = false;
      return;
    }
    onSelect(conversation.id);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      onContextMenu={handleContextMenu}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className={`ping-list-item-perf ping-press select-none w-full min-h-[72px] sm:min-h-[76px] px-3 sm:px-3.5 py-2.5 sm:py-3 rounded-[20px] flex items-center gap-3 sm:gap-3.5 text-left cursor-pointer border ${
        isActive
          ? 'bg-[#f4f1fc] border-[#dcd3f6]'
          : 'bg-white border-[#f1f0f6] hover:bg-[#fbfaff] ping-card-shadow'
      }`}
    >
      <UserAvatar
        name={title}
        seed={partner?.usernameLower || partnerUid}
        photoURL={partner?.photoURL}
        usePhoto={partner?.usePhoto ?? true}
        size="md"
        showPresence
        status={presence.state}
      />

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`truncate text-[15.5px] sm:text-[16px] tracking-[-0.015em] ${
              isUnread ? 'font-bold text-[#0b0b0f]' : 'font-semibold text-[#111116]'
            }`}
          >
            {title}
          </span>
          {timeText && (
            <span
              className={`shrink-0 text-[12px] sm:text-[12.5px] tabular-nums whitespace-nowrap ${
                isUnread ? 'font-semibold text-[#4328c8]' : 'text-[#767682]'
              }`}
            >
              {timeText}
            </span>
          )}
        </div>

        <div className="mt-0.5 flex items-center justify-between gap-2">
          {isPartnerTyping ? (
            <p className="truncate text-[13.5px] sm:text-[14px] font-medium text-[#4328c8]">
              Typing...
            </p>
          ) : (
            <div className="min-w-0 flex items-center gap-1">
              {isLastFromSelf && lastMessageReceipt === 'seen' && (
                <CheckCheck
                  className="w-3.5 h-3.5 text-[#4328c8] shrink-0"
                  strokeWidth={2.2}
                  aria-label="Seen"
                />
              )}
              {isLastFromSelf && lastMessageReceipt === 'delivered' && (
                <CheckCheck
                  className="w-3.5 h-3.5 text-[#8c8c98] shrink-0"
                  strokeWidth={2}
                  aria-label="Delivered"
                />
              )}
              {isLastFromSelf && lastMessageReceipt === 'sent' && (
                <Check
                  className="w-3.5 h-3.5 text-[#8c8c98] shrink-0"
                  strokeWidth={2}
                  aria-label="Sent"
                />
              )}
              <p
                className={`truncate text-[13.5px] sm:text-[14px] ${
                  isUnread
                    ? 'font-semibold text-[#1c1c24]'
                    : conversation.lastMessage
                      ? 'text-[#63636e]'
                      : 'text-[#8b8b96]'
                }`}
              >
                {preview}
              </p>
            </div>
          )}
          <div className="flex items-center gap-1.5 shrink-0">
            {isUnread && (
              <span
                aria-label="Unread message"
                className="w-2.5 h-2.5 rounded-full bg-[#4328c8]"
              />
            )}
            <ChevronRight className="w-4 h-4 text-[#8c8c98]" />
          </div>
        </div>
      </div>
    </button>
  );
});
