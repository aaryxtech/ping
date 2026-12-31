import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Bell, BellOff, LogOut, Moon, Pencil, ShieldCheck, Sun } from 'lucide-react';
import { UserAvatar } from '../components/UserAvatar';
import { OnlineIndicator } from '../components/OnlineIndicator';
import { ErrorMessage } from '../components/ErrorMessage';
import { EditUsernameModal } from '../components/EditUsernameModal';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../context/ThemeContext';
import { formatMemberSince } from '../utils/dateFormatter';
import { getReadableErrorMessage } from '../services/firebase';
import {
  disablePushNotifications,
  enablePushNotifications,
  getNotificationDeviceStatus,
  type NotificationDeviceStatus,
} from '../services/notificationService';
import type { UserProfile } from '../types/ping';

export function SettingsPage() {
  const { user, profile, isOnlineSelf, logout, setProfile, togglePhotoPreference } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [loggingOut, setLoggingOut] = useState(false);
  const [updatingPhoto, setUpdatingPhoto] = useState(false);
  const [editUsernameOpen, setEditUsernameOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notifStatus, setNotifStatus] = useState<NotificationDeviceStatus | null>(null);
  const [notifBusy, setNotifBusy] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!user?.uid) {
      setNotifStatus(null);
      return;
    }
    let cancelled = false;
    void getNotificationDeviceStatus(user.uid).then((status) => {
      if (!cancelled) {
        setNotifStatus(status);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user?.uid]);

  const showToast = (msg: string) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToastMessage(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2600);
  };

  const handleUsernameSaved = (updated: UserProfile) => {
    setProfile(updated);
    setEditUsernameOpen(false);
    showToast(`Username updated to @${updated.username}`);
  };

  const handleLogout = async () => {
    setError(null);
    setLoggingOut(true);
    try {
      await logout();
      navigate('/', { replace: true });
    } catch {
      setError('Unable to sign out right now. Please try again.');
      setLoggingOut(false);
    }
  };

  const handleTogglePhoto = async () => {
    if (!profile?.photoURL || updatingPhoto) return;
    setError(null);
    setUpdatingPhoto(true);
    try {
      await togglePhotoPreference();
    } catch (err) {
      setError(getReadableErrorMessage(err, 'Could not update avatar setting.'));
    } finally {
      setUpdatingPhoto(false);
    }
  };

  const handleEnableNotifications = async () => {
    if (!user?.uid || notifBusy) return;
    setError(null);
    setNotifBusy(true);
    try {
      const next = await enablePushNotifications(user.uid);
      setNotifStatus(next);
      if (next.registered) {
        showToast('Notifications enabled on this device');
      } else if (next.permission === 'denied') {
        showToast('Notification permission blocked in browser');
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not enable push notifications on this device.',
      );
    } finally {
      setNotifBusy(false);
    }
  };

  const handleDisableNotifications = async () => {
    if (!user?.uid || notifBusy) return;
    setError(null);
    setNotifBusy(true);
    try {
      const next = await disablePushNotifications(user.uid);
      setNotifStatus(next);
      showToast('Notifications disabled on this device');
    } catch (err) {
      setError(getReadableErrorMessage(err, 'Could not disable notifications.'));
    } finally {
      setNotifBusy(false);
    }
  };

  const permissionLabel = !notifStatus
    ? 'Checking...'
    : notifStatus.permission === 'granted'
      ? 'Allowed'
      : notifStatus.permission === 'denied'
        ? 'Blocked'
        : notifStatus.permission === 'unsupported'
          ? 'Unsupported'
          : 'Not requested';

  const registrationLabel = !notifStatus
    ? 'Checking...'
    : notifStatus.registered
      ? `Registered · ${notifStatus.deviceLabel}`
      : 'Not registered';

  return (
    <main className="min-h-dvh ping-backdrop ping-backdrop-chats flex flex-col safe-top safe-bottom">
      <header className="sticky top-0 z-20 shrink-0 bg-white/85 backdrop-blur-md border-b border-[#efedf6]/80">
        <div className="w-full max-w-xl mx-auto px-4 sm:px-6 pt-3 pb-3 flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/chats')}
            aria-label="Back to chats"
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-white border border-[#ecebf3] flex items-center justify-center text-[#111116] hover:bg-[#f2effa] cursor-pointer shrink-0 ping-press"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-[19px] sm:text-[20px] font-bold tracking-[-0.02em] text-[#0b0b0f]">
            Settings
          </h1>
        </div>
      </header>

      <div className="w-full max-w-xl mx-auto px-4 sm:px-6 pt-5 pb-12 space-y-5 ping-enter">
        {error && <ErrorMessage message={error} />}

        {/* Profile summary card */}
        <section className="rounded-[24px] bg-white border border-[#efedf6] ping-card-shadow p-6 flex flex-col items-center text-center">
          <UserAvatar
            name={profile?.displayName || profile?.username || 'PING'}
            seed={profile?.usernameLower || user?.uid || 'ping'}
            photoURL={profile?.photoURL}
            usePhoto={profile?.usePhoto ?? true}
            size="xl"
            showPresence
            online={isOnlineSelf}
          />
          <h2 className="mt-4 text-[22px] font-bold tracking-[-0.02em] text-[#0b0b0f]">
            {profile?.displayName || profile?.username}
          </h2>
          <p className="mt-0.5 text-[15px] font-medium text-[#4328c8]">
            @{profile?.username}
          </p>
          <OnlineIndicator online={isOnlineSelf} className="mt-2.5" />

          {profile?.photoURL && (
            <button
              type="button"
              onClick={handleTogglePhoto}
              disabled={updatingPhoto}
              className="mt-4 h-9 px-4 rounded-full bg-[#f2effa] hover:bg-[#e7e1f7] text-[#352299] text-[13px] font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              {profile.usePhoto ? 'Switch to initial avatar' : 'Show Google photo'}
            </button>
          )}
        </section>

        {/* Account details */}
        <section className="rounded-[22px] bg-white border border-[#efedf6] ping-card-shadow divide-y divide-[#f2f1f7]">
          <div className="px-5 py-4 flex items-center justify-between gap-4">
            <span className="text-[14px] text-[#63636e]">Username</span>
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[14.5px] font-semibold text-[#111116] truncate">
                @{profile?.username}
              </span>
              <button
                type="button"
                onClick={() => setEditUsernameOpen(true)}
                aria-label="Edit username"
                className="h-8 px-3 rounded-full bg-[#f2effa] hover:bg-[#e5defb] text-[#4328c8] text-[12.5px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 ping-press"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
            </div>
          </div>
          <div className="px-5 py-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[14px] text-[#63636e]">Google account</p>
              <p className="text-[12px] text-[#868692]">Private · Visible only to you</p>
            </div>
            <span className="truncate text-[14px] font-medium text-[#111116] max-w-[55%]">
              {user?.email || 'Connected'}
            </span>
          </div>
          <div className="px-5 py-4 flex items-center justify-between gap-4">
            <span className="text-[14px] text-[#63636e]">Member since</span>
            <span className="text-[14px] font-medium text-[#111116] tabular-nums">
              {formatMemberSince(profile?.createdAt)}
            </span>
          </div>
        </section>

        {/* Appearance */}
        <section className="rounded-[22px] bg-white border border-[#efedf6] ping-card-shadow px-5 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#f2effa] text-[#4328c8] flex items-center justify-center shrink-0">
              {isDark ? (
                <Moon key="moon" className="w-4.5 h-4.5 ping-theme-icon" />
              ) : (
                <Sun key="sun" className="w-4.5 h-4.5 ping-theme-icon" />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-[14.5px] font-semibold text-[#111116]">Dark mode</p>
              <p className="text-[12px] text-[#868692]">
                {isDark ? 'On · Obsidian lavender' : 'Off · Light lavender'}
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={isDark}
            aria-label="Toggle dark mode"
            onClick={(e) => toggleTheme(e)}
            className={`relative w-12 h-7 rounded-full transition-colors duration-300 cursor-pointer shrink-0 ${
              isDark ? 'bg-[#5c46e0]' : 'bg-[#dcdbe6]'
            }`}
          >
            <span
              className={`block w-5.5 h-5.5 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.2)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isDark ? 'translate-x-[23px]' : 'translate-x-[3px]'
              }`}
            />
          </button>
        </section>

        {/* Notifications */}
        <section className="rounded-[22px] bg-white border border-[#efedf6] ping-card-shadow px-5 py-4 space-y-3.5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-full bg-[#f2effa] text-[#4328c8] flex items-center justify-center shrink-0">
                {notifStatus?.registered ? (
                  <Bell className="w-4.5 h-4.5" />
                ) : (
                  <BellOff className="w-4.5 h-4.5" />
                )}
              </span>
              <div className="min-w-0">
                <p className="text-[14.5px] font-semibold text-[#111116]">Notifications</p>
                <p className="text-[12px] text-[#868692]">Browser push alerts for new messages</p>
              </div>
            </div>

            {notifStatus?.registered ? (
              <button
                type="button"
                onClick={() => void handleDisableNotifications()}
                disabled={notifBusy}
                className="h-9 px-3.5 rounded-full bg-[#f2effa] hover:bg-[#e5defb] text-[#352299] text-[13px] font-semibold shrink-0 cursor-pointer disabled:opacity-60 ping-press"
              >
                {notifBusy ? 'Saving...' : 'Disable'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleEnableNotifications()}
                disabled={
                  notifBusy ||
                  !notifStatus ||
                  !notifStatus.supported ||
                  !notifStatus.configured ||
                  notifStatus.permission === 'denied'
                }
                className="h-9 px-3.5 rounded-full bg-[#0b0b0e] hover:bg-[#1e1e27] text-white text-[13px] font-semibold shrink-0 cursor-pointer disabled:bg-[#d5d4de] disabled:cursor-not-allowed ping-press"
              >
                {notifBusy ? 'Enabling...' : 'Enable'}
              </button>
            )}
          </div>

          <div className="pt-2.5 border-t border-[#f2f1f7] space-y-1.5 text-[13px]">
            <div className="flex items-center justify-between gap-4">
              <span className="text-[#63636e]">Permission</span>
              <span
                className={`font-semibold ${
                  notifStatus?.permission === 'granted'
                    ? 'text-[#15803d]'
                    : notifStatus?.permission === 'denied'
                      ? 'text-[#c62828]'
                      : 'text-[#111116]'
                }`}
              >
                {permissionLabel}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-[#63636e]">Device status</span>
              <span className="font-medium text-[#111116] truncate max-w-[65%]">
                {registrationLabel}
              </span>
            </div>
          </div>

          {notifStatus?.permission === 'denied' && (
            <p className="text-[12.5px] leading-relaxed text-[#c62828]">
              Notifications are blocked in your browser settings. Allow notifications for this site
              and reload to enable alerts. You will still receive messages live inside PING.
            </p>
          )}

          {notifStatus && !notifStatus.configured && notifStatus.missingReason && (
            <p className="text-[12.5px] leading-relaxed text-[#63636e]">
              {notifStatus.missingReason}
            </p>
          )}
        </section>

        {/* Privacy note */}
        <section className="rounded-[22px] bg-white border border-[#efedf6] ping-card-shadow p-5 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-[#4328c8] shrink-0 mt-0.5" />
          <div>
            <h3 className="text-[14.5px] font-bold text-[#0b0b0f]">Your privacy on PING</h3>
            <p className="mt-1 text-[13.5px] leading-relaxed text-[#63636e]">
              Other users can only discover you by your unique username and view your public name
              and avatar. Your email address is never shared or searchable.
            </p>
          </div>
        </section>

        {/* Sign out */}
        <button
          type="button"
          onClick={() => void handleLogout()}
          disabled={loggingOut}
          className="w-full h-[54px] rounded-full bg-[#0b0b0e] text-white text-[15.5px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#1e1e27] active:scale-[0.985] transition-all disabled:opacity-65 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>{loggingOut ? 'Signing out...' : 'Sign out'}</span>
        </button>
      </div>

      {user && profile && (
        <EditUsernameModal
          open={editUsernameOpen}
          uid={user.uid}
          currentProfile={profile}
          onClose={() => setEditUsernameOpen(false)}
          onSaved={handleUsernameSaved}
        />
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 -translate-x-1/2 bottom-8 z-50 max-w-[calc(100vw-32px)] px-4 py-2.5 rounded-full bg-[#111118]/95 text-white text-[13.5px] font-medium shadow-[0_12px_30px_-8px_rgba(11,11,18,0.45)] truncate ping-enter-fast"
        >
          {toastMessage}
        </div>
      )}
    </main>
  );
}
