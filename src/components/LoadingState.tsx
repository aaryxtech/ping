import { Loader2 } from 'lucide-react';
import { PingLogo } from './PingLogo';

export function LoadingState({
  fullScreen = false,
  label = 'Loading...',
}: {
  fullScreen?: boolean;
  label?: string;
}) {
  if (fullScreen) {
    return (
      <div className="min-h-dvh ping-backdrop-login flex flex-col items-center justify-center px-6">
        <PingLogo size="md" showWordmark />
        <div className="mt-6 flex items-center gap-2 text-sm font-medium text-[#63636e]">
          <Loader2 className="w-4 h-4 animate-spin text-[#4328c8]" />
          <span>{label}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="py-10 flex items-center justify-center gap-2 text-sm text-[#63636e]">
      <Loader2 className="w-4 h-4 animate-spin text-[#4328c8]" />
      <span>{label}</span>
    </div>
  );
}
