import { memo, useEffect, useRef, useState, type MouseEvent, type TouchEvent } from 'react';
import { AlertCircle, Ban, Check, CheckCheck, Clock, Forward, Reply, RotateCcw } from 'lucide-react';
import type { Timestamp } from 'firebase/firestore';
import { formatTimeShort } from '../utils/dateFormatter';
import type { ChatMessage, ReceiptStatus } from '../types/ping';

interface MessageBubbleProps {
  message: ChatMessage;
  isOwn: boolean;
  currentUid?: string;
  partnerName?: string;
  receiptStatus?: ReceiptStatus;
  seenAt?: Timestamp | null;
  isLatestOwn?: boolean;
  highlighted?: boolean;
  selected?: boolean;
  selectionActive?: boolean;
  onLongPress?: (message: ChatMessage) => void;
  onSelectToggle?: (message: ChatMessage) => void;
  onReply?: (message: ChatMessage) => void;
  onJumpToMessage?: (messageId: string) => void;
  onRetry?: (messageId: string) => void;
}

const SWIPE_TRIGGER_PX = 44;
const SWIPE_MAX_PX = 60;
const LONG_PRESS_MS = 460;
const DOUBLE_TAP_MS = 320;
const DOUBLE_TAP_MAX_DIST_PX = 36;

export const MessageBubble = memo(function MessageBubble({
  message,
  isOwn,
  currentUid,
  partnerName = 'PING user',
  receiptStatus,
  seenAt,
  isLatestOwn = false,
  highlighted = false,
  selected = false,
  selectionActive = false,
  onLongPress,
  onSelectToggle,
  onReply,
  onJumpToMessage,
  onRetry,
}: MessageBubbleProps) {
  const timeText = formatTimeShort(message.createdAt ?? message.localCreatedAtMs);
  const resolvedStatus: ReceiptStatus = receiptStatus ?? message.status;
  const seenTimeText = isLatestOwn && resolvedStatus === 'seen' ? formatTimeShort(seenAt) : '';
  const isDeletedForAll = message.deletedForEveryone === true;

  const [dragX, setDragX] = useState(0);
  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const isSwipingRef = useRef(false);
  const didTouchMoveRef = useRef(false);
  const longPressTimerRef = useRef<number | null>(null);
  const didLongPressRef = useRef(false);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const didDoubleTapRef = useRef(false);

  const canReply = Boolean(onReply && message.status !== 'failed' && !isDeletedForAll && !selectionActive);
  const canSelect = Boolean((onLongPress || onSelectToggle) && message.status === 'sent');

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearLongPress();
  }, []);

  const isInteractiveChild = (target: EventTarget | null): boolean => {
    return target instanceof Element && Boolean(target.closest('button, a, input, textarea'));
  };

  const triggerSelect = () => {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(12);
    }
    if (selected && onSelectToggle) {
      onSelectToggle(message);
    } else if (onLongPress) {
      onLongPress(message);
    } else if (onSelectToggle) {
      onSelectToggle(message);
    }
  };

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    startXRef.current = e.touches[0].clientX;
    startYRef.current = e.touches[0].clientY;
    isSwipingRef.current = false;
    didTouchMoveRef.current = false;
    didLongPressRef.current = false;

    if (canSelect && onLongPress && !selectionActive && !isInteractiveChild(e.target)) {
      clearLongPress();
      longPressTimerRef.current = window.setTimeout(() => {
        didLongPressRef.current = true;
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(14);
        }
        onLongPress(message);
      }, LONG_PRESS_MS);
    }
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (startXRef.current === null || startYRef.current === null) return;
    const dx = e.touches[0].clientX - startXRef.current;
    const dy = Math.abs(e.touches[0].clientY - startYRef.current);

    if (Math.abs(dx) > 10 || dy > 10) {
      didTouchMoveRef.current = true;
      clearLongPress();
    }

    if (!canReply) return;

    const validDirection = isOwn ? dx > 0 : dx < 0;

    if (!isSwipingRef.current) {
      if (dy > 14) {
        startXRef.current = null;
        return;
      }
      if (validDirection && Math.abs(dx) > 8) {
        isSwipingRef.current = true;
      }
    }

    if (isSwipingRef.current) {
      if (isOwn) {
        setDragX(Math.max(0, Math.min(SWIPE_MAX_PX, dx)));
      } else {
        setDragX(Math.min(0, Math.max(-SWIPE_MAX_PX, dx)));
      }
    }
  };

  const handleTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    clearLongPress();
    const wasSwiping = isSwipingRef.current;
    const moved = didTouchMoveRef.current;
    const longPressed = didLongPressRef.current;
    const tapX = startXRef.current;
    const tapY = startYRef.current;

    if (wasSwiping && Math.abs(dragX) >= SWIPE_TRIGGER_PX && onReply) {
      onReply(message);
    } else if (
      canSelect &&
      !wasSwiping &&
      !moved &&
      !longPressed &&
      !isInteractiveChild(e.target) &&
      tapX !== null &&
      tapY !== null
    ) {
      const now = Date.now();
      const prev = lastTapRef.current;
      if (
        prev &&
        now - prev.time <= DOUBLE_TAP_MS &&
        Math.hypot(tapX - prev.x, tapY - prev.y) <= DOUBLE_TAP_MAX_DIST_PX
      ) {
        didDoubleTapRef.current = true;
        lastTapRef.current = null;
        triggerSelect();
      } else {
        lastTapRef.current = { time: now, x: tapX, y: tapY };
      }
    } else {
      lastTapRef.current = null;
    }

    startXRef.current = null;
    startYRef.current = null;
    isSwipingRef.current = false;
    didTouchMoveRef.current = false;
    setDragX(0);
  };

  const handleDoubleClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!canSelect || isInteractiveChild(e.target)) return;
    if (typeof window !== 'undefined') {
      window.getSelection?.()?.removeAllRanges();
    }
    triggerSelect();
  };

  const handleContextMenu = (e: MouseEvent<HTMLDivElement>) => {
    if (!canSelect || !onLongPress) return;
    e.preventDefault();
    onLongPress(message);
  };

  const handleRowClick = () => {
    if (didLongPressRef.current) {
      didLongPressRef.current = false;
      return;
    }
    if (didDoubleTapRef.current) {
      didDoubleTapRef.current = false;
      return;
    }
    if (selectionActive && canSelect && onSelectToggle) {
      onSelectToggle(message);
    }
  };

  const replyAuthorLabel = message.replyTo
    ? message.replyTo.senderId === currentUid
      ? 'You'
      : partnerName
    : '';

  const dragAbs = Math.abs(dragX);
  const swipeProgress = Math.min(1, dragAbs / SWIPE_TRIGGER_PX);

  return (
    <div
      id={`msg-${message.id}`}
      onClick={handleRowClick}
      onDoubleClick={handleDoubleClick}
      onContextMenu={handleContextMenu}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className={`group relative flex flex-col ping-msg-in px-2 py-1 -mx-2 rounded-[18px] transition-colors duration-150 ${
        isOwn ? 'items-end' : 'items-start'
      } ${
        selected
          ? 'bg-[#e7e1fa]/80 dark:bg-[#3a2f6e]/55'
          : selectionActive
            ? 'cursor-pointer hover:bg-[#f2effa]/60 dark:hover:bg-[#231f3b]/50'
            : ''
      } ${highlighted ? 'ping-msg-highlight' : ''}`}
    >
      {/* Subtle reply icon peeking in during directional swipe-to-reply */}
      {dragAbs > 4 && (
        <div
          aria-hidden="true"
          style={{
            opacity: swipeProgress,
            transform: `translate3d(${
              isOwn ? Math.min(18, dragAbs * 0.3) : -Math.min(18, dragAbs * 0.3)
            }px, -50%, 0) scale(${0.75 + swipeProgress * 0.25})`,
          }}
          className={`pointer-events-none absolute top-1/2 w-8 h-8 rounded-full bg-[#efecfa] dark:bg-[#292347] text-[#4328c8] dark:text-[#c7baff] flex items-center justify-center ${
            isOwn ? 'left-1' : 'right-1'
          }`}
        >
          <Reply className="w-4 h-4" />
        </div>
      )}

      <div
        style={{
          transform: dragX !== 0 ? `translate3d(${dragX}px, 0, 0)` : undefined,
          transition: dragX === 0 ? 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
        }}
        className="max-w-[85%] sm:max-w-[72%] lg:max-w-[66%] flex items-center"
      >

        <div
          className={`min-w-0 px-3.5 sm:px-4 py-2.5 text-[14.5px] sm:text-[15px] leading-[1.45] break-words whitespace-pre-wrap select-none sm:select-text ${
            isDeletedForAll
              ? 'bg-[#f4f3f8] dark:bg-[#191824] text-[#7c7c88] dark:text-[#8f8ea3] border border-[#e7e5f0] dark:border-[#2a293a] italic rounded-[20px]'
              : isOwn
                ? 'bg-[#0b0b0e] dark:bg-[#523dd4] text-white rounded-[20px] rounded-br-[6px]'
                : 'bg-white dark:bg-[#191924] text-[#111116] dark:text-[#f2f1f8] border border-[#ecebf3] dark:border-[#2a293a] rounded-[20px] rounded-bl-[6px] ping-card-shadow'
          } ${selected ? 'ring-2 ring-[#4328c8]/50 dark:ring-[#9f8ee8]/70' : ''}`}
        >
          {isDeletedForAll ? (
            <span className="inline-flex items-center gap-1.5 text-[13.5px] sm:text-[14px]">
              <Ban className="w-3.5 h-3.5 shrink-0" />
              <span>This message was deleted</span>
            </span>
          ) : (
            <>
              {message.forwarded && (
                <div
                  className={`mb-1 inline-flex items-center gap-1 text-[11px] font-medium italic leading-none ${
                    isOwn ? 'text-white/65' : 'text-[#767682]'
                  }`}
                >
                  <Forward className="w-3 h-3 shrink-0" />
                  <span>Forwarded</span>
                </div>
              )}

              {message.replyTo && (
                <button
                  type="button"
                  onClick={(e) => {
                    if (selectionActive) return;
                    e.stopPropagation();
                    onJumpToMessage?.(message.replyTo!.messageId);
                  }}
                  className={`w-full mb-2 px-2.5 py-1.5 rounded-[12px] border-l-[3px] text-left cursor-pointer transition-colors ${
                    isOwn
                      ? 'bg-white/12 hover:bg-white/18 border-[#c8baf0]'
                      : 'bg-[#f4f1fc] hover:bg-[#ebe6f9] border-[#4328c8]'
                  }`}
                >
                  <span
                    className={`block text-[11.5px] font-semibold leading-tight truncate ${
                      isOwn ? 'text-[#dcd4fb]' : 'text-[#4328c8]'
                    }`}
                  >
                    {replyAuthorLabel}
                  </span>
                  <span
                    className={`block mt-0.5 text-[12.5px] leading-snug line-clamp-2 ${
                      isOwn ? 'text-white/75' : 'text-[#5e5e6a]'
                    }`}
                  >
                    {message.replyTo.text}
                  </span>
                </button>
              )}

              {message.text}
            </>
          )}
        </div>
      </div>

      <div className="mt-1 px-1 flex items-center gap-1.5 text-[11.5px] text-[#767682] tabular-nums">
        {timeText && <span>{timeText}</span>}

        {isOwn && !isDeletedForAll && resolvedStatus === 'sending' && (
          <span className="inline-flex items-center gap-1 text-[#767682]">
            <Clock className="w-3 h-3" />
            <span>Sending</span>
          </span>
        )}

        {isOwn && !isDeletedForAll && resolvedStatus === 'sent' && (
          <span className="inline-flex items-center gap-0.5 text-[#8a8a96]" aria-label="Sent">
            <Check className="w-3.5 h-3.5" strokeWidth={2} />
            <span>Sent</span>
          </span>
        )}

        {isOwn && !isDeletedForAll && resolvedStatus === 'delivered' && (
          <span className="inline-flex items-center gap-0.5 text-[#767682]" aria-label="Delivered">
            <CheckCheck className="w-3.5 h-3.5" strokeWidth={2} />
            <span>Delivered</span>
          </span>
        )}

        {isOwn && !isDeletedForAll && resolvedStatus === 'seen' && (
          <span
            className="inline-flex items-center gap-0.5 text-[#4328c8] font-medium"
            aria-label={seenTimeText ? `Seen at ${seenTimeText}` : 'Seen'}
          >
            <CheckCheck className="w-3.5 h-3.5" strokeWidth={2.2} />
            <span>{seenTimeText ? `Seen ${seenTimeText}` : 'Seen'}</span>
          </span>
        )}

        {isOwn && resolvedStatus === 'failed' && (
          <div className="inline-flex items-center gap-1.5 text-[#c62828]">
            <AlertCircle className="w-3 h-3" />
            <span>Failed</span>
            {onRetry && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRetry(message.id);
                }}
                className="inline-flex items-center gap-1 font-semibold underline underline-offset-2 hover:text-[#991b1b] cursor-pointer ping-press"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Retry</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
