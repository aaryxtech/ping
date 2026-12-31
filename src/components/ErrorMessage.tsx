import { AlertCircle } from 'lucide-react';

export function ErrorMessage({
  message,
  className = '',
}: {
  message: string | null;
  className?: string;
}) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className={`flex items-start gap-2 rounded-2xl bg-[#fef2f2] border border-[#f8d7da] px-4 py-3 text-[13.5px] leading-snug text-[#991b1b] ${className}`}
    >
      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-[#c62828]" />
      <span>{message}</span>
    </div>
  );
}
