import { type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

interface PrimaryButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  children: ReactNode;
}

export function PrimaryButton({
  loading = false,
  disabled,
  className = '',
  children,
  ...props
}: PrimaryButtonProps) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={`ping-press w-full h-[54px] sm:h-[56px] px-6 rounded-full bg-[#0b0b0e] text-white text-[15.5px] sm:text-[16px] font-semibold tracking-[-0.01em] inline-flex items-center justify-center gap-2.5 hover:bg-[#1c1c24] disabled:bg-[#c8c7d1] disabled:text-white/90 disabled:cursor-not-allowed cursor-pointer ${className}`}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
      {children}
    </button>
  );
}
