import { memo, useRef, useState, type TouchEvent } from 'react';
import { AlertCircle, Check, CheckCheck, Clock, Reply, RotateCcw } from 'lucide-react';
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
  onReply?: (message: ChatMessage) => void;
  onJumpToMessage?: (messageId: string) => void;
  onRetry?: (messageId: string) => void;
}

const SWIPE_TRIGGER_PX = 44;
const SWIPE_MAX_PX = 60;

export const MessageBubble = memo(function MessageBubble({
  message,
  isOwn,
  currentUid,
  partnerName = 'PING user',
  receiptStatus,
  seenAt,
  isLatestOwn = false,
  highlighted = false,
  onReply,
  onJumpToMessage,
  onRetry,
}: MessageBubbleProps) {
  const timeText = formatTimeShort(message.createdAt ?? message.localCreatedAtMs);
  const resolvedStatus: ReceiptStatus = receiptStatus ?? message.status;
  const seenTimeText = isLatestOwn && resolvedStatus === 'seen' ? formatTimeShort(seenAt) : '';

  const [dragX, setDragX] = useState(0);
  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const isSwipingRef = useRef(false);

  const canReply = Boolean(onReply && message.status !== 'failed');

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (!canReply || e.touches.length !== 1) return;
    startXRef.current = e.touches[0].clientX;
    startYRef.current = e.touches[0].clientY;
    isSwipingRef.current = false;
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (!canReply || startXRef.current === null || startYRef.current === null) return;
    const dx = e.touches[0].clientX - startXRef.current;
    const dy = Math.abs(e.touches[0].clientY - startYRef.current);

    if (!isSwipingRef.current) {
      if (dy > 14) {
        startXRef.current = null;
        return;
      }
      if (dx > 8) {
        isSwipingRef.current = true;
      }
    }

    if (isSwipingRef.current) {
      setDragX(Math.max(0, Math.min(SWIPE_MAX_PX, dx)));
    }
  };

  const handleTouchEnd = () => {
    if (isSwipingRef.current && dragX >= SWIPE_TRIGGER_PX && onReply) {
      onReply(message);
    }
    startXRef.current = null;
    startYRef.current = null;
    isSwipingRef.current = false;
    setDragX(0);
  };

  const replyAuthorLabel = message.replyTo
    ? message.replyTo.senderId === currentUid
      ? 'You'
      : partnerName
    : '';

  const swipeProgress = Math.min(1, dragX / SWIPE_TRIGGER_PX);

  return (
    <div
      id={`msg-${message.id}`}
      className={`group relative flex flex-col ping-msg-in px-1 py-0.5 -mx-1 ${
        isOwn ? 'items-end' : 'items-start'
      } ${highlighted ? 'ping-msg-highlight' : ''}`}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      {/* Subtle reply icon peeking in during swipe-to-reply on touch screens */}
      {dragX > 4 && (
        <div
          aria-hidden="true"
          style={{
            opacity: swipeProgress,
            transform: `translate3d(${Math.min(18, dragX * 0.3)}px, -50%, 0) scale(${0.75 + swipeProgress * 0.25})`,
          }}
          className="pointer-events-none absolute left-0 top-1/2 w-8 h-8 rounded-full bg-[#efecfa] text-[#4328c8] flex items-center justify-center"
        >
          <Reply className="w-4 h-4" />
        </div>
      )}

      <div
        style={{
          transform: dragX > 0 ? `translate3d(${dragX}px, 0, 0)` : undefined,
          transition: dragX === 0 ? 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
        }}
        className={`max-w-[88%] sm:max-w-[76%] lg:max-w-[70%] flex items-center gap-1.5 ${
          isOwn ? 'flex-row' : 'flex-row-reverse'
        }`}
      >
        {canReply && (
          <button
            type="button"
            onClick={() => onReply?.(message)}
            aria-label="Reply to message"
            title="Reply"
            className="w-8 h-8 min-w-[32px] min-h-[32px] rounded-full bg-white/90 border border-[#ecebf3] text-[#63636e] hover:text-[#4328c8] hover:bg-[#f2effa] flex items-center justify-center shrink-0 cursor-pointer transition-[opacity,background-color,color,transform] duration-150 opacity-55 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 ping-press"
          >
            <Reply className="w-3.5 h-3.5" />
          </button>
        )}

        <div
          className={`min-w-0 px-3.5 sm:px-4 py-2.5 text-[14.5px] sm:text-[15px] leading-[1.45] break-words whitespace-pre-wrap ${
            isOwn
              ? 'bg-[#0b0b0e] text-white rounded-[20px] rounded-br-[6px]'
              : 'bg-white text-[#111116] border border-[#ecebf3] rounded-[20px] rounded-bl-[6px] ping-card-shadow'
          }`}
        >
          {message.replyTo && (
            <button
              type="button"
              onClick={() => onJumpToMessage?.(message.replyTo!.messageId)}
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
        </div>
      </div>

      <div className="mt-1 px-1 flex items-center gap-1.5 text-[11.5px] text-[#767682] tabular-nums">
        {timeText && <span>{timeText}</span>}

        {isOwn && resolvedStatus === 'sending' && (
          <span className="inline-flex items-center gap-1 text-[#767682]">
            <Clock className="w-3 h-3" />
            <span>Sending</span>
          </span>
        )}

        {isOwn && resolvedStatus === 'sent' && (
          <span className="inline-flex items-center gap-0.5 text-[#8a8a96]" aria-label="Sent">
            <Check className="w-3.5 h-3.5" strokeWidth={2} />
            <span>Sent</span>
          </span>
        )}

        {isOwn && resolvedStatus === 'delivered' && (
          <span className="inline-flex items-center gap-0.5 text-[#767682]" aria-label="Delivered">
            <CheckCheck className="w-3.5 h-3.5" strokeWidth={2} />
            <span>Delivered</span>
          </span>
        )}

        {isOwn && resolvedStatus === 'seen' && (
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
                onClick={() => onRetry(message.id)}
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
