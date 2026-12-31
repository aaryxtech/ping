import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, LogOut, Pencil, User } from 'lucide-react';
import { PingLogo } from '../components/PingLogo';
import { UsernameInput, type AvailabilityStatus } from '../components/UsernameInput';
import { PrimaryButton } from '../components/PrimaryButton';
import { ErrorMessage } from '../components/ErrorMessage';
import { useAuth } from '../hooks/useAuth';
import {
  checkUsernameAvailability,
  claimUsernameAndCreateProfile,
} from '../services/usernameService';
import { validateUsername } from '../utils/usernameValidation';
import { sanitizeHttpsUrl } from '../utils/urlValidation';
import { getReadableErrorMessage } from '../services/firebase';

export function UsernamePage() {
  const { user, setProfile, logout } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const safeUserPhotoUrl = sanitizeHttpsUrl(user?.photoURL);
  const [usePhoto, setUsePhoto] = useState(Boolean(safeUserPhotoUrl));
  const [photoLoadError, setPhotoLoadError] = useState(false);
  const [status, setStatus] = useState<AvailabilityStatus>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const hasGooglePhoto = Boolean(safeUserPhotoUrl && !photoLoadError);

  useEffect(() => {
    const trimmed = username.trim();
    if (!trimmed) {
      setStatus('idle');
      setMessage(null);
      return;
    }

    const validation = validateUsername(trimmed);
    if (!validation.valid) {
      setStatus('invalid');
      setMessage(validation.error);
      return;
    }

    let cancelled = false;
    setStatus('checking');
    setMessage('Checking availability...');

    const timer = window.setTimeout(() => {
      void checkUsernameAvailability(trimmed)
        .then((result) => {
          if (cancelled) return;
          if (result.available) {
            setStatus('available');
            setMessage('Username available.');
          } else {
            setStatus('taken');
            setMessage(result.error || 'Username already taken.');
          }
        })
        .catch(() => {
          if (cancelled) return;
          setStatus('invalid');
          setMessage('Unable to verify username right now.');
        });
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username]);

  const handleSubmit = async () => {
    if (!user || status !== 'available' || submitting) return;
    setSubmitError(null);
    setSubmitting(true);

    try {
      const created = await claimUsernameAndCreateProfile(
        user,
        username,
        hasGooglePhoto && usePhoto,
      );
      setProfile(created);
      navigate('/chats', { replace: true });
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      if (raw.includes('USERNAME_TAKEN')) {
        setStatus('taken');
        setMessage('Username already taken.');
      } else if (raw.includes('PROFILE_EXISTS')) {
        navigate('/chats', { replace: true });
      } else {
        setSubmitError(getReadableErrorMessage(err, 'Could not create your profile. Please try again.'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-dvh ping-backdrop ping-backdrop-username flex flex-col safe-top safe-bottom">
      <header className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-4 sm:pt-5 pb-2 flex items-center justify-between gap-3">
        <PingLogo size="sm" showWordmark />
        <button
          type="button"
          onClick={() => void logout()}
          className="h-10 min-h-[40px] px-3.5 rounded-full text-[13.5px] font-medium text-[#5e5e6a] hover:bg-[#efecf8] hover:text-[#0b0b0f] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ping-press"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign out</span>
        </button>
      </header>

      <div className="flex-1 flex flex-col items-center justify-center px-5 sm:px-6 py-6 sm:py-8">
        <div className="w-full max-w-[390px] flex flex-col items-center text-center ping-enter">
          <div className="relative">
            <div className="w-[128px] h-[128px] rounded-full bg-[#e9e5f5] ring-4 ring-white shadow-[0_8px_28px_-10px_rgba(32,24,80,0.14)] overflow-hidden flex items-center justify-center">
              {hasGooglePhoto && usePhoto && safeUserPhotoUrl ? (
                <img
                  src={safeUserPhotoUrl}
                  alt={user?.displayName || 'Your avatar'}
                  referrerPolicy="no-referrer"
                  onError={() => setPhotoLoadError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-16 h-16 text-[#25252b] fill-[#25252b]" strokeWidth={1.2} />
              )}
            </div>

            {hasGooglePhoto && (
              <button
                type="button"
                onClick={() => setUsePhoto((prev) => !prev)}
                title={usePhoto ? 'Use minimalist avatar instead' : 'Use Google profile photo'}
                aria-label={usePhoto ? 'Switch to minimalist avatar' : 'Use Google profile photo'}
                className="w-10 h-10 rounded-full bg-white shadow-[0_4px_14px_rgba(17,16,40,0.16)] border border-[#efedf6] flex items-center justify-center text-[#16161c] hover:bg-[#f6f4fc] active:scale-95 transition-all absolute bottom-0 right-0 cursor-pointer"
              >
                <Pencil className="w-4 h-4" />
              </button>
            )}
          </div>

          <h1 className="mt-8 sm:mt-9 text-[clamp(1.8rem,7vw,2.15rem)] leading-[1.12] font-bold tracking-[-0.03em] text-[#0b0b0f] text-balance">
            Choose your username.
          </h1>

          <p className="mt-3 max-w-[290px] text-[15px] sm:text-[16px] leading-[1.5] text-[#5c5c68]">
            Pick a unique username to get started with PING.
          </p>

          <div className="mt-9 w-full">
            <UsernameInput
              value={username}
              onChange={(val) => {
                setUsername(val);
                setSubmitError(null);
              }}
              status={status}
              message={message}
              disabled={submitting}
              onEnter={handleSubmit}
            />
          </div>

          {submitError && <ErrorMessage message={submitError} className="mt-4 w-full text-left" />}

          <div className="mt-6 w-full">
            <PrimaryButton
              type="button"
              onClick={handleSubmit}
              loading={submitting}
              disabled={status !== 'available'}
            >
              <span>Continue</span>
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </PrimaryButton>
          </div>
        </div>
      </div>
    </main>
  );
}
