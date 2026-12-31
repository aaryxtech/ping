import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';

export type ThemeMode = 'light' | 'dark';

const STORAGE_KEY = 'ping_theme';
const THEME_COLOR_LIGHT = '#fcfcfe';
const THEME_COLOR_DARK = '#0c0c11';
const FALLBACK_TRANSITION_MS = 420;

interface ThemeContextValue {
  theme: ThemeMode;
  isDark: boolean;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: (event?: MouseEvent<HTMLElement>) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage read errors in restricted contexts
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyThemeToDocument(mode: ThemeMode) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', mode === 'dark');
  root.dataset.theme = mode;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', mode === 'dark' ? THEME_COLOR_DARK : THEME_COLOR_LIGHT);
  }
}

function prefersReducedMotion(): boolean {
  return Boolean(
    typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
}

type ViewTransitionDoc = Document & {
  startViewTransition?: (update: () => void) => {
    ready: Promise<void>;
    finished: Promise<void>;
  };
};

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(getInitialTheme);
  const transitionTimerRef = useRef<number | null>(null);

  useEffect(() => {
    applyThemeToDocument(theme);
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors
    }
  }, [theme]);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  const triggerFallbackTransition = useCallback(() => {
    const root = document.documentElement;
    root.classList.add('ping-theme-transitioning');
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
    }
    transitionTimerRef.current = window.setTimeout(() => {
      root.classList.remove('ping-theme-transitioning');
      transitionTimerRef.current = null;
    }, FALLBACK_TRANSITION_MS);
  }, []);

  const applyWithAnimation = useCallback(
    (next: ThemeMode, event?: MouseEvent<HTMLElement>) => {
      if (next === theme) return;

      if (prefersReducedMotion() || typeof document === 'undefined') {
        applyThemeToDocument(next);
        setThemeState(next);
        return;
      }

      const doc = document as ViewTransitionDoc;
      if (typeof doc.startViewTransition === 'function') {
        const x =
          event && typeof event.clientX === 'number' && event.clientX > 0
            ? event.clientX
            : window.innerWidth / 2;
        const y =
          event && typeof event.clientY === 'number' && event.clientY > 0
            ? event.clientY
            : 40;
        const endRadius = Math.hypot(
          Math.max(x, window.innerWidth - x),
          Math.max(y, window.innerHeight - y),
        );

        const root = document.documentElement;
        root.classList.add('ping-vt-theme');

        const transition = doc.startViewTransition(() => {
          flushSync(() => {
            applyThemeToDocument(next);
            setThemeState(next);
          });
        });

        transition.ready
          .then(() => {
            document.documentElement.animate(
              {
                clipPath: [
                  `circle(0px at ${x}px ${y}px)`,
                  `circle(${endRadius}px at ${x}px ${y}px)`,
                ],
              },
              {
                duration: 460,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                pseudoElement: '::view-transition-new(root)',
              },
            );
          })
          .catch(() => {});

        transition.finished
          .catch(() => {})
          .finally(() => {
            root.classList.remove('ping-vt-theme');
          });
        return;
      }

      triggerFallbackTransition();
      applyThemeToDocument(next);
      setThemeState(next);
    },
    [theme, triggerFallbackTransition],
  );

  const setTheme = useCallback(
    (mode: ThemeMode) => {
      applyWithAnimation(mode);
    },
    [applyWithAnimation],
  );

  const toggleTheme = useCallback(
    (event?: MouseEvent<HTMLElement>) => {
      const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
      applyWithAnimation(next, event);
    },
    [theme, applyWithAnimation],
  );

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isDark: theme === 'dark',
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider.');
  }
  return ctx;
}
