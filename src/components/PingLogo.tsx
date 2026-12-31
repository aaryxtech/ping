interface PingLogoProps {
  size?: 'sm' | 'md' | 'hero';
  showWordmark?: boolean;
  className?: string;
}

export function PingMark({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 58"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`text-[#0A0A0D] dark:text-[#f4f3fa] ${className}`}
      aria-hidden="true"
    >
      <path
        d="M32 6C17.088 6 5 16.521 5 29.5C5 34.47 6.774 39.08 9.812 42.882C9.276 46.274 7.724 49.495 5.41 51.84C4.922 52.334 5.294 53.175 5.986 53.128C10.916 52.796 15.802 51.14 19.654 48.665C23.385 50.171 27.584 51 32 51C46.912 51 59 40.479 59 27.5C59 14.521 46.912 6 32 6Z"
        fill="currentColor"
      />
      <circle cx="23.5" cy="29.5" r="4.1" fill="var(--ping-mark-eye, #FFFFFF)" />
      <circle cx="39.5" cy="27.2" r="4.5" fill="var(--ping-mark-eye, #FFFFFF)" />
    </svg>
  );
}

export function PingLogo({ size = 'sm', showWordmark = false, className = '' }: PingLogoProps) {
  if (size === 'hero') {
    return (
      <div className={`flex flex-col items-center ${className}`}>
        <div className="relative flex items-center justify-center w-[136px] h-[136px] rounded-full bg-[#e9e5f5] dark:bg-[#231f3b] ring-4 ring-white dark:ring-[#2d2948] shadow-[0_8px_28px_-10px_rgba(32,24,80,0.14)]">
          <PingMark className="w-[72px] h-[64px] -mt-0.5" />
        </div>
        {showWordmark && (
          <span className="mt-6 text-[42px] leading-none font-extrabold tracking-[-0.03em] text-[#0b0b0f] dark:text-[#f4f4f8]">
            PING
          </span>
        )}
      </div>
    );
  }

  if (size === 'md') {
    return (
      <div className={`inline-flex items-center gap-3 ${className}`}>
        <PingMark className="w-10 h-9 shrink-0" />
        {showWordmark && (
          <span className="text-[28px] leading-none font-extrabold tracking-[-0.03em] text-[#0b0b0f] dark:text-[#f4f4f8]">
            PING
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      <PingMark className="w-9 h-8 shrink-0" />
      {showWordmark && (
        <span className="text-[22px] leading-none font-extrabold tracking-[-0.025em] text-[#0b0b0f] dark:text-[#f4f4f8] whitespace-nowrap">
          PING
        </span>
      )}
    </div>
  );
}
