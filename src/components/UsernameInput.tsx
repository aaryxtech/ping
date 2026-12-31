import { CheckCircle2, Loader2, User, AlertCircle } from 'lucide-react';

export type AvailabilityStatus = 'idle' | 'checking' | 'available' | 'taken' | 'invalid';

interface UsernameInputProps {
  value: string;
  onChange: (value: string) => void;
  status: AvailabilityStatus;
  message: string | null;
  disabled?: boolean;
  onEnter?: () => void;
}

export function UsernameInput({
  value,
  onChange,
  status,
  message,
  disabled = false,
  onEnter,
}: UsernameInputProps) {
  const borderClass =
    status === 'available'
      ? 'border-[#86efac] focus-within:border-[#22c55e]'
      : status === 'taken' || status === 'invalid'
        ? 'border-[#fca5a5] focus-within:border-[#ef4444]'
        : 'border-[#dcdbe5] focus-within:border-[#9e8de6]';

  return (
    <div className="w-full">
      <div
        className={`w-full h-[58px] px-5 rounded-full bg-white border ${borderClass} flex items-center gap-3.5 transition-colors duration-150 shadow-[0_2px_10px_-4px_rgba(17,16,40,0.06)]`}
      >
        <User className="w-5 h-5 text-[#6e6e7a] shrink-0" />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && onEnter) {
              e.preventDefault();
              onEnter();
            }
          }}
          placeholder="Enter username..."
          disabled={disabled}
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={20}
          aria-label="Username"
          className="w-full bg-transparent text-[16px] text-[#0b0b0f] placeholder:text-[#868692] focus:outline-none disabled:opacity-60"
        />
        {status === 'checking' && (
          <Loader2 className="w-4 h-4 animate-spin text-[#7c6cc9] shrink-0" />
        )}
        {status === 'available' && (
          <CheckCircle2 className="w-5 h-5 text-[#16a34a] shrink-0" />
        )}
        {(status === 'taken' || status === 'invalid') && (
          <AlertCircle className="w-5 h-5 text-[#dc2626] shrink-0" />
        )}
      </div>

      <div className="mt-3 min-h-[20px] flex items-center justify-center text-center text-[13.5px]">
        {status === 'checking' && (
          <span className="text-[#63636e]">Checking availability...</span>
        )}
        {status === 'available' && (
          <span className="text-[#15803d] font-medium">Username available.</span>
        )}
        {(status === 'taken' || status === 'invalid') && message && (
          <span className="text-[#c62828] font-medium">{message}</span>
        )}
        {status === 'idle' && (
          <span className="text-[#686873]">Use letters, numbers or underscores.</span>
        )}
      </div>
    </div>
  );
}
