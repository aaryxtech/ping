import { useEffect, useState } from 'react';
import { Check, Loader2, Pencil, X } from 'lucide-react';
import { UsernameInput, type AvailabilityStatus } from './UsernameInput';
import { ErrorMessage } from './ErrorMessage';
import { checkUsernameAvailability, updateUsername } from '../services/usernameService';
import { validateUsername } from '../utils/usernameValidation';
import { getReadableErrorMessage } from '../services/firebase';
import type { UserProfile } from '../types/ping';

interface EditUsernameModalProps {
  open: boolean;
  uid: string;
  currentProfile: UserProfile;
  onClose: () => void;
  onSaved: (updated: UserProfile) => void;
}

export function EditUsernameModal({
  open,
  uid,
  currentProfile,
  onClose,
  onSaved,
}: EditUsernameModalProps) {
  const [username, setUsername] = useState(currentProfile.username);
  const [status, setStatus] = useState<AvailabilityStatus>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setUsername(currentProfile.username);
    setStatus('idle');
    setMessage(null);
    setSaving(false);
    setSubmitError(null);
  }, [open, currentProfile.username]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  useEffect(() => {
    if (!open) return;
    const trimmed = username.trim();

    if (!trimmed) {
      setStatus('idle');
      setMessage(null);
      return;
    }

    if (trimmed === currentProfile.username) {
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

    // Casing-only update of the user's own already-owned username
    if (validation.normalized === currentProfile.usernameLower) {
      setStatus('available');
      setMessage('Username available.');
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
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, username, currentProfile.username, currentProfile.usernameLower]);

  const trimmed = username.trim();
  const isUnchanged = trimmed === currentProfile.username;
  const canSave = !saving && !isUnchanged && status === 'available';

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    setSubmitError(null);
    try {
      const updated = await updateUsername(uid, currentProfile, trimmed);
      onSaved(updated);
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      if (raw.includes('USERNAME_TAKEN')) {
        setStatus('taken');
        setMessage('Username already taken.');
      } else {
        setSubmitError(getReadableErrorMessage(err, 'Could not update your username.'));
      }
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-username-title"
      onClick={() => {
        if (!saving) onClose();
      }}
      className="fixed inset-0 z-50 bg-[#0b0b0f]/35 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-5 ping-enter-fast"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[400px] rounded-t-[28px] sm:rounded-[28px] bg-white border border-[#efedf6] shadow-[0_20px_50px_-14px_rgba(17,16,40,0.28)] p-5 sm:p-6 pb-[max(20px,env(safe-area-inset-bottom))] ping-page-in"
      >
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#f2effa] text-[#4328c8] flex items-center justify-center shrink-0">
              <Pencil className="w-4 h-4" />
            </span>
            <h2
              id="edit-username-title"
              className="text-[18px] font-bold tracking-[-0.02em] text-[#0b0b0f] truncate"
            >
              Edit username
            </h2>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close edit username dialog"
            className="w-9 h-9 rounded-full flex items-center justify-center text-[#5e5e6a] hover:bg-[#f2effa] cursor-pointer disabled:opacity-50 ping-press"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-[13.5px] leading-[1.45] text-[#63636e] mb-4">
          Your current username is{' '}
          <span className="font-semibold text-[#111116]">@{currentProfile.username}</span>. People
          can find you by your new username right away.
        </p>

        <UsernameInput
          value={username}
          onChange={(val) => {
            setUsername(val);
            setSubmitError(null);
          }}
          status={status}
          message={message}
          disabled={saving}
          onEnter={() => void handleSave()}
        />

        {submitError && <ErrorMessage message={submitError} className="mt-3" />}

        <div className="mt-5 flex items-center gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="h-11 px-5 rounded-full bg-white hover:bg-[#f6f5fa] border border-[#e7e5f0] text-[#111116] text-[14px] font-semibold cursor-pointer disabled:opacity-60 ping-press"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canSave}
            onClick={() => void handleSave()}
            className="h-11 flex-1 rounded-full bg-[#0b0b0e] hover:bg-[#1e1c38] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ping-press"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Check className="w-4 h-4" />
                <span>Save username</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
