import type { PresenceStatus } from '../types/ping';

interface OnlineIndicatorProps {
  status?: PresenceStatus;
  online?: boolean;
  label?: string;
  className?: string;
}

export function OnlineIndicator({ status, online, label, className = '' }: OnlineIndicatorProps) {
  const resolved: PresenceStatus = status ?? (online ? 'online' : 'offline');

  const dotClass =
    resolved === 'online'
      ? 'bg-[#22c55e]'
      : resolved === 'offline'
        ? 'bg-[#c8c8d2]'
        : 'bg-transparent border-[1.5px] border-[#b6b6c4]';

  const text =
    label ??
    (resolved === 'online' ? 'Online' : resolved === 'offline' ? 'Offline' : 'Status unknown');

  return (
    <div className={`inline-flex items-center gap-1.5 shrink-0 ${className}`}>
      <span aria-hidden="true" className={`w-2 h-2 rounded-full ${dotClass}`} />
      <span className="text-[13.5px] font-medium text-[#5e5e6a] whitespace-nowrap">{text}</span>
    </div>
  );
}
