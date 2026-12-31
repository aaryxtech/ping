import { Bell, X } from 'lucide-react';
import type { ForegroundNotificationPayload } from '../services/notificationService';

interface PushNotificationBannerProps {
  payload: ForegroundNotificationPayload;
  onOpen: (url: string) => void;
  onDismiss: () => void;
}

export function PushNotificationBanner({
  payload,
  onOpen,
  onDismiss,
}: PushNotificationBannerProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[min(calc(100vw-24px),420px)] safe-top ping-enter-fast"
    >
      <div className="rounded-[20px] bg-white/95 backdrop-blur-md border border-[#efedf6] ping-pill-shadow p-3 flex items-center gap-3">
        <button
          type="button"
          onClick={() => onOpen(payload.url)}
          className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
        >
          <span className="w-9 h-9 rounded-full bg-[#f2effa] text-[#4328c8] flex items-center justify-center shrink-0">
            <Bell className="w-4.5 h-4.5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[12.5px] font-bold text-[#0b0b0f] truncate">
              {payload.title}
            </span>
            <span className="block text-[13px] text-[#63636e] truncate">{payload.body}</span>
          </span>
        </button>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="w-8 h-8 rounded-full hover:bg-[#f2effa] text-[#63636e] flex items-center justify-center shrink-0 cursor-pointer ping-press"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
