import { useEffect, useState } from 'react';
import { PingMark } from './PingLogo';

interface SplashScreenProps {
  ready: boolean;
  onFinish: () => void;
}

const MIN_SPLASH_MS = 1800;
const MAX_SPLASH_MS = 4500;
const EXIT_DURATION_MS = 320;

export function SplashScreen({ ready, onFinish }: SplashScreenProps) {
  const [minElapsed, setMinElapsed] = useState(false);
  const [forceReady, setForceReady] = useState(false);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const minTimer = window.setTimeout(() => {
      setMinElapsed(true);
    }, MIN_SPLASH_MS);

    const maxTimer = window.setTimeout(() => {
      setForceReady(true);
    }, MAX_SPLASH_MS);

    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
    };
  }, []);

  useEffect(() => {
    if ((!ready && !forceReady) || !minElapsed) return;
    setExiting(true);
  }, [ready, forceReady, minElapsed]);

  useEffect(() => {
    if (!exiting) return;
    const doneTimer = window.setTimeout(() => {
      onFinish();
    }, EXIT_DURATION_MS);
    return () => window.clearTimeout(doneTimer);
  }, [exiting, onFinish]);

  return (
    <main
      role="status"
      aria-label="Loading PING"
      className={`min-h-screen min-h-dvh w-full overflow-hidden ping-backdrop ping-backdrop-login flex flex-col items-center justify-between px-5 sm:px-8 pt-[max(20px,env(safe-area-inset-top))] pb-[max(28px,env(safe-area-inset-bottom))] select-none transform-gpu transition-[opacity,transform] duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        exiting ? 'opacity-0 scale-[1.015]' : 'opacity-100 scale-100'
      }`}
    >
      {/* Top optical spacer adapts gracefully on short landscape screens */}
      <div className="h-[clamp(8px,4vh,40px)] shrink-0" aria-hidden="true" />

      {/* Fluidly scaled brand lockup compatible across tiny phones, landscape, tablets & desktops */}
      <div className="relative flex flex-col items-center justify-center text-center my-auto py-4">
        <div className="relative flex items-center justify-center w-[clamp(96px,min(30vw,22vh),144px)] h-[clamp(96px,min(30vw,22vh),144px)]">
          <div
            aria-hidden="true"
            className="ping-splash-ripple absolute inset-0 rounded-full bg-[#e4def6]/75"
          />

          <div className="relative ping-splash-logo flex items-center justify-center w-full h-full rounded-full bg-[#e9e5f5] ring-[clamp(3px,0.8vw,4px)] ring-white shadow-[0_8px_28px_-10px_rgba(32,24,80,0.14)]">
            <PingMark className="w-[53%] h-[47%] -mt-0.5" />
          </div>
        </div>

        <span className="mt-[clamp(14px,3vh,24px)] text-[clamp(2rem,min(9vw,6.5vh),2.75rem)] leading-none font-extrabold tracking-[-0.03em] text-[#0b0b0f] ping-splash-logo">
          PING
        </span>

        <p className="mt-[clamp(8px,1.5vh,14px)] max-w-[280px] text-[clamp(0.9rem,min(4vw,2.6vh),1.0625rem)] leading-[1.4] font-medium tracking-[-0.01em] text-[#5c5c68] ping-splash-tagline">
          Just chat. Nothing else.
        </p>
      </div>

      {/* Bottom minimalist loading indicator */}
      <div
        className="pt-2 pb-[clamp(4px,2vh,16px)] flex items-center justify-center gap-2 shrink-0 ping-splash-tagline"
        aria-hidden="true"
      >
        <span className="ping-splash-dot w-2 h-2 rounded-full bg-[#4328c8]/80" />
        <span className="ping-splash-dot ping-splash-dot-2 w-2 h-2 rounded-full bg-[#4328c8]/80" />
        <span className="ping-splash-dot ping-splash-dot-3 w-2 h-2 rounded-full bg-[#4328c8]/80" />
      </div>
    </main>
  );
}
