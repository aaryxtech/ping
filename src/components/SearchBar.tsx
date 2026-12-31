import { Search, X } from 'lucide-react';

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  onFocus?: () => void;
  className?: string;
}

export function SearchBar({
  value,
  onChange,
  placeholder = 'Search users...',
  autoFocus = false,
  onFocus,
  className = '',
}: SearchBarProps) {
  return (
    <div
      className={`w-full h-[52px] px-4 rounded-full bg-white border border-[#f0eff5] ping-pill-shadow flex items-center gap-3 transition-all duration-150 focus-within:border-[#c8baf0] ${className}`}
    >
      <Search className="w-5 h-5 text-[#6b6b76] shrink-0" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={onFocus}
        autoFocus={autoFocus}
        placeholder={placeholder}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        aria-label={placeholder}
        className="w-full bg-transparent text-[15.5px] text-[#0b0b0f] placeholder:text-[#7c7c88] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="w-8 h-8 -mr-1 rounded-full flex items-center justify-center text-[#767682] hover:bg-[#f2effa] hover:text-[#0b0b0f] transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
