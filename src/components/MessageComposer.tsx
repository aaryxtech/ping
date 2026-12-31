import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { SendHorizontal } from 'lucide-react';
import { MAX_MESSAGE_LENGTH } from '../services/messageService';

interface MessageComposerProps {
  onSend: (text: string) => Promise<void> | void;
  disabled?: boolean;
}

export function MessageComposer({ onSend, disabled = false }: MessageComposerProps) {
  const [text, setText] = useState('');
  const trimmed = text.trim();
  const canSend = !disabled && trimmed.length > 0 && trimmed.length <= MAX_MESSAGE_LENGTH;

  const submit = () => {
    if (!canSend) return;
    const payload = trimmed;
    setText('');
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
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="shrink-0 bg-white/95 backdrop-blur-md border-t border-[#ecebf3] px-3 sm:px-5 pt-2.5 pb-[max(12px,env(safe-area-inset-bottom))]"
    >
      <div className="max-w-3xl mx-auto flex items-end gap-2.5">
        <div className="flex-1 min-h-[48px] max-h-32 px-4 py-2.5 rounded-[24px] bg-[#f7f6fb] border border-[#e7e5f0] focus-within:border-[#b9aceb] focus-within:bg-white transition-colors flex items-center">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            maxLength={MAX_MESSAGE_LENGTH}
            disabled={disabled}
            placeholder="Type a message..."
            aria-label="Type a message"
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
    </form>
  );
}
