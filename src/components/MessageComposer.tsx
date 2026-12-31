import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { SendHorizontal, X } from 'lucide-react';
import { MAX_MESSAGE_LENGTH } from '../services/messageService';
import type { MessageReplyPreview } from '../types/ping';

interface MessageComposerProps {
  onSend: (text: string) => Promise<void> | void;
  disabled?: boolean;
  replyTo?: MessageReplyPreview | null;
  replyAuthorLabel?: string;
  onCancelReply?: () => void;
  onTypingChange?: (isTyping: boolean) => void;
}

export function MessageComposer({
  onSend,
  disabled = false,
  replyTo = null,
  replyAuthorLabel = '',
  onCancelReply,
  onTypingChange,
}: MessageComposerProps) {
  const [text, setText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const trimmed = text.trim();
  const canSend = !disabled && trimmed.length > 0 && trimmed.length <= MAX_MESSAGE_LENGTH;

  useEffect(() => {
    if (replyTo) {
      textareaRef.current?.focus();
    }
  }, [replyTo]);

  const submit = () => {
    if (!canSend) return;
    const payload = trimmed;
    setText('');
    onTypingChange?.(false);
    void onSend(payload);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
    if (e.key === 'Escape' && replyTo && onCancelReply) {
      onCancelReply();
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="shrink-0 bg-white/95 backdrop-blur-md border-t border-[#ecebf3] px-3 sm:px-5 pt-2.5 pb-[max(12px,env(safe-area-inset-bottom))]"
    >
      <div className="max-w-3xl mx-auto">
        {replyTo && (
          <div className="mb-2 px-3 py-2 rounded-[16px] bg-[#f4f1fc] border-l-[3px] border-[#4328c8] flex items-center justify-between gap-2.5 ping-enter-fast">
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-semibold text-[#4328c8] leading-tight truncate">
                Replying to {replyAuthorLabel}
              </p>
              <p className="mt-0.5 text-[13px] text-[#5e5e6a] leading-snug truncate">
                {replyTo.text}
              </p>
            </div>
            <button
              type="button"
              onClick={onCancelReply}
              aria-label="Cancel reply"
              className="w-7 h-7 min-w-[28px] min-h-[28px] rounded-full hover:bg-[#e5defb] text-[#5a5870] flex items-center justify-center shrink-0 cursor-pointer ping-press"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="flex items-end gap-2.5">
          <div className="flex-1 min-h-[48px] max-h-32 px-4 py-2.5 rounded-[24px] bg-[#f7f6fb] border border-[#e7e5f0] focus-within:border-[#b9aceb] focus-within:bg-white transition-colors flex items-center">
            <textarea
              ref={textareaRef}
              value={text}
              onChange={(e) => {
                const next = e.target.value;
                setText(next);
                onTypingChange?.(Boolean(next.trim()));
              }}
              onBlur={() => onTypingChange?.(false)}
              onKeyDown={handleKeyDown}
              rows={1}
              maxLength={MAX_MESSAGE_LENGTH}
              disabled={disabled}
              placeholder={replyTo ? 'Write your reply...' : 'Type a message...'}
              aria-label={replyTo ? 'Write your reply' : 'Type a message'}
              className="w-full resize-none bg-transparent text-[15.5px] leading-[1.4] text-[#0b0b0f] placeholder:text-[#7c7c88] focus:outline-none max-h-24 disabled:opacity-60"
            />
          </div>

          <button
            type="submit"
            disabled={!canSend}
            aria-label="Send message"
            className="ping-press w-12 h-12 min-w-[48px] min-h-[48px] rounded-full bg-[#0b0b0e] text-white flex items-center justify-center shrink-0 hover:bg-[#1f1f27] disabled:bg-[#d5d4de] disabled:cursor-not-allowed cursor-pointer"
          >
            <SendHorizontal className="w-5 h-5" />
          </button>
        </div>
      </div>
    </form>
  );
}
