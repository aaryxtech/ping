import { MessageCircleMore } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export function BottomDock({ active = true }: { active?: boolean }) {
  const navigate = useNavigate();

  return (
    <div className="pointer-events-none fixed bottom-0 left-0 right-0 md:right-auto md:w-[350px] lg:w-[400px] xl:w-[430px] z-40 px-4 pt-2 pb-[max(14px,env(safe-area-inset-bottom))] bg-transparent transform-gpu">
      <div className="flex items-center justify-center">
        <button
          type="button"
          onClick={() => navigate('/chats')}
          aria-current={active ? 'page' : undefined}
          className={`pointer-events-auto ping-press w-[160px] h-[54px] px-7 rounded-full flex flex-col items-center justify-center gap-0.5 cursor-pointer backdrop-blur-xl backdrop-saturate-150 transition-[background-color,box-shadow,transform] duration-200 ${
            active
              ? 'bg-[#efecfa]/60 hover:bg-[#efecfa]/75 dark:bg-[#231f3b]/75 dark:hover:bg-[#2c274a]/85 border border-white/80 dark:border-[#494270]/60 text-[#191750] dark:text-[#ece8ff] shadow-[0_12px_32px_-8px_rgba(32,24,80,0.22),0_2px_8px_rgba(25,23,80,0.06),inset_0_1px_1px_rgba(255,255,255,0.92)] dark:shadow-[0_12px_32px_-8px_rgba(0,0,0,0.55),inset_0_1px_1px_rgba(255,255,255,0.1)]'
              : 'bg-white/45 hover:bg-white/65 dark:bg-[#191826]/70 dark:hover:bg-[#222033]/85 border border-white/70 dark:border-[#35334a]/70 text-[#585666] dark:text-[#b2b0c4] shadow-[0_10px_26px_-8px_rgba(32,24,80,0.16),inset_0_1px_1px_rgba(255,255,255,0.8)]'
          }`}
        >
          <MessageCircleMore className="w-5 h-5" strokeWidth={2.2} />
          <span className="text-[12px] font-semibold leading-none tracking-[-0.01em]">Chats</span>
        </button>
      </div>
    </div>
  );
}
