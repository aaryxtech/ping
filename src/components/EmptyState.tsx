import { type ReactNode } from 'react';
import { MessageCircle } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6">
      <div className="w-14 h-14 rounded-full bg-[#f0ecfa] flex items-center justify-center text-[#4328c8]">
        <MessageCircle className="w-6 h-6" />
      </div>
      <h3 className="mt-4 text-[17px] font-bold tracking-[-0.015em] text-[#0b0b0f]">{title}</h3>
      <p className="mt-1.5 max-w-[260px] text-[14px] leading-relaxed text-[#63636e]">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
