import { memo } from 'react';
import { AlertCircle, Check, CheckCheck, Clock, RotateCcw } from 'lucide-react';
import type { Timestamp } from 'firebase/firestore';
import { formatTimeShort } from '../utils/dateFormatter';
import type { ChatMessage, ReceiptStatus } from '../types/ping';

interface MessageBubbleProps {
  message: ChatMessage;
  isOwn: boolean;
  receiptStatus?: ReceiptStatus;
  seenAt?: Timestamp | null;
  isLatestOwn?: boolean;
  onRetry?: (messageId: string) => void;
}

export const MessageBubble = memo(function MessageBubble({
  message,
  isOwn,
  receiptStatus,
  seenAt,
  isLatestOwn = false,
  onRetry,
}: MessageBubbleProps) {
  const timeText = formatTimeShort(message.createdAt ?? message.localCreatedAtMs);
  const resolvedStatus: ReceiptStatus = receiptStatus ?? message.status;
  const seenTimeText = isLatestOwn && resolvedStatus === 'seen' ? formatTimeShort(seenAt) : '';

  return (
    <div className={`flex flex-col ping-msg-in ${isOwn ? 'items-end' : 'items-start'}`}>
      <div
        className={`max-w-[85%] sm:max-w-[72%] lg:max-w-[66%] px-3.5 sm:px-4 py-2.5 text-[14.5px] sm:text-[15px] leading-[1.45] break-words whitespace-pre-wrap ${
          isOwn
            ? 'bg-[#0b0b0e] text-white rounded-[20px] rounded-br-[6px]'
            : 'bg-white text-[#111116] border border-[#ecebf3] rounded-[20px] rounded-bl-[6px] ping-card-shadow'
        }`}
      >
        {message.text}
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
          <span
            className="inline-flex items-center gap-0.5 text-[#8a8a96]"
            aria-label="Sent"
          >
            <Check className="w-3.5 h-3.5" strokeWidth={2} />
            <span>Sent</span>
          </span>
        )}

        {isOwn && resolvedStatus === 'delivered' && (
          <span
            className="inline-flex items-center gap-0.5 text-[#767682]"
            aria-label="Delivered"
          >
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
