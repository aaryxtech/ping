import { memo } from 'react';
import { AlertCircle, Check, Clock, RotateCcw } from 'lucide-react';
import { formatTimeShort } from '../utils/dateFormatter';
import type { ChatMessage } from '../types/ping';

interface MessageBubbleProps {
  message: ChatMessage;
  isOwn: boolean;
  onRetry?: (messageId: string) => void;
}

export const MessageBubble = memo(function MessageBubble({
  message,
  isOwn,
  onRetry,
}: MessageBubbleProps) {
  const timeText = formatTimeShort(message.createdAt ?? message.localCreatedAtMs);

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

        {isOwn && message.status === 'sending' && (
          <span className="inline-flex items-center gap-1 text-[#767682]">
            <Clock className="w-3 h-3" />
            <span>Sending</span>
          </span>
        )}

        {isOwn && message.status === 'sent' && (
          <span className="inline-flex items-center gap-0.5 text-[#767682]">
            <Check className="w-3 h-3" />
            <span>Sent</span>
          </span>
        )}

        {isOwn && message.status === 'failed' && (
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
