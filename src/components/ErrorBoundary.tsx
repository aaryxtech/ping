import { Component, type ErrorInfo, type ReactNode } from 'react';
import { PingLogo } from './PingLogo';

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (import.meta.env.DEV) {
      console.error('PING application error:', error, info);
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh ping-backdrop-login flex flex-col items-center justify-center px-6 text-center">
          <PingLogo size="md" showWordmark />
          <h1 className="mt-8 text-2xl font-bold tracking-tight text-[#0b0b0f]">
            Something went wrong
          </h1>
          <p className="mt-2 max-w-xs text-sm text-[#63636e]">
            Please reload PING to reconnect safely. Your chats are saved in your account.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 h-12 px-8 rounded-full bg-[#0b0b0f] text-white text-sm font-semibold hover:bg-[#1e1e26] active:scale-[0.98] transition-all cursor-pointer"
          >
            Reload PING
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
