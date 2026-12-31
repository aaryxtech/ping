import { MessageCircleMore } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export function BottomDock({ active = true }: { active?: boolean }) {
  const navigate = useNavigate();

  return (
    <div className="shrink-0 px-4 pt-2 pb-[max(12px,env(safe-area-inset-bottom))] bg-white/95 border-t border-[#f0eff5]">
      <div className="flex items-center justify-center">
        <button
          type="button"
          onClick={() => navigate('/chats')}
          aria-current={active ? 'page' : undefined}
          className={`ping-press min-w-[148px] sm:min-w-[168px] h-[52px] sm:h-[54px] px-7 sm:px-8 rounded-full flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
            active
              ? 'bg-[#efecfa] text-[#191750]'
              : 'bg-transparent text-[#63636e] hover:bg-[#f6f4fc]'
          }`}
        >
          <MessageCircleMore className="w-5 h-5" strokeWidth={2.2} />
          <span className="text-[12px] font-semibold leading-none tracking-[-0.01em]">Chats</span>
        </button>
      </div>
    </div>
  );
}
