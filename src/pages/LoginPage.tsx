import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Info } from 'lucide-react';
import { PingLogo } from '../components/PingLogo';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { ErrorMessage } from '../components/ErrorMessage';
import { LoadingState } from '../components/LoadingState';
import { useAuth } from '../hooks/useAuth';
import { resolveAuthError } from '../services/authService';
import { isFirebaseConfigured, missingFirebaseVars } from '../services/firebase';

export function LoginPage() {
  const { user, profile, authReady, profileLoading, isSigningIn, loginWithGoogle } = useAuth();
  const [error, setError] = useState<string | null>(null);

  if (!authReady || profileLoading) {
    return <LoadingState fullScreen label="Loading PING..." />;
  }

  if (user && profile) {
    return <Navigate to="/chats" replace />;
  }

  if (user && !profile) {
    return <Navigate to="/username" replace />;
  }

  const handleGoogleSignIn = async () => {
    setError(null);
    if (!isFirebaseConfigured) {
      setError(
        import.meta.env.DEV
          ? `Missing Firebase variables: ${missingFirebaseVars.join(', ')}.`
          : 'Sign-in is temporarily unavailable. Please try again later.',
      );
      return;
    }
    try {
      await loginWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'SIGN_IN_IN_PROGRESS' || msg === 'REDIRECT_STARTED') {
        return;
      }
      setError(resolveAuthError(err));
    }
  };

  return (
    <main className="min-h-dvh ping-backdrop ping-backdrop-login flex flex-col items-center justify-center px-5 sm:px-6 py-6 sm:py-10 safe-top safe-bottom">
      <div className="w-full max-w-[390px] flex flex-col items-center text-center ping-enter">
        <PingLogo size="hero" showWordmark />

        <p className="mt-3 text-[16px] sm:text-[17px] font-medium tracking-[-0.01em] text-[#5c5c68]">
          Just chat. Nothing else.
        </p>

        <div className="mt-10 sm:mt-14 w-full">
          <h1 className="text-[clamp(1.55rem,6vw,1.75rem)] leading-[1.2] font-bold tracking-[-0.025em] text-[#0b0b0f] text-balance">
            Welcome to PING
          </h1>
          <p className="mt-2 text-[15px] sm:text-[16px] text-[#5c5c68]">
            Connect and chat with people.
          </p>
        </div>

        <div className="mt-9 w-full">
          <GoogleSignInButton onClick={handleGoogleSignIn} loading={isSigningIn} />
          {import.meta.env.DEV && !isFirebaseConfigured && (
            <ErrorMessage
              message={`Development setup: Missing ${missingFirebaseVars.join(', ')} in .env or firebase-applet-config.json.`}
              className="mt-4 text-left"
            />
          )}
          {error && <ErrorMessage message={error} className="mt-4 text-left" />}
        </div>

        <div className="mt-9 w-full flex items-center gap-4">
          <span className="h-px flex-1 bg-[#e9e8f0]" aria-hidden="true" />
          <span className="text-[14px] font-medium text-[#666672]">or</span>
          <span className="h-px flex-1 bg-[#e9e8f0]" aria-hidden="true" />
        </div>

        <div className="mt-7 w-full flex items-start justify-center gap-2.5 text-left px-1">
          <Info className="w-4 h-4 mt-0.5 text-[#5e5e6a] shrink-0" aria-hidden="true" />
          <p className="text-[13.5px] leading-[1.5] text-[#61616c]">
            New to PING? Create your account with Google.
            <br />
            Already registered? Sign in with your existing account.
          </p>
        </div>
      </div>
    </main>
  );
}
