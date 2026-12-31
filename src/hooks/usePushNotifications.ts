import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  getNotificationPermission,
  isPushOptedOutLocally,
  subscribeForegroundMessages,
  syncExistingNotificationToken,
  type ForegroundNotificationPayload,
} from '../services/notificationService';

const BANNER_AUTO_HIDE_MS = 5200;

export function usePushNotifications(uid: string | undefined) {
  const location = useLocation();
  const pathnameRef = useRef(location.pathname);
  const [banner, setBanner] = useState<ForegroundNotificationPayload | null>(null);
  const dismissTimerRef = useRef<number | null>(null);
  const seenMessageIdsRef = useRef<Set<string>>(new Set());
  const [subRevision, setSubRevision] = useState(0);

  useEffect(() => {
    pathnameRef.current = location.pathname;
  }, [location.pathname]);

  useEffect(() => {
    const onPushChanged = () => setSubRevision((prev) => prev + 1);
    window.addEventListener('ping:push-changed', onPushChanged);
    return () => window.removeEventListener('ping:push-changed', onPushChanged);
  }, []);

  const dismissBanner = useCallback(() => {
    if (dismissTimerRef.current) {
      window.clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    setBanner(null);
  }, []);

  useEffect(() => {
    return () => {
      if (dismissTimerRef.current) {
        window.clearTimeout(dismissTimerRef.current);
      }
    };
  }, []);

  // Silent refresh of existing FCM token once per signed-in session (never prompts)
  useEffect(() => {
    if (!uid) return;
    if (getNotificationPermission() !== 'granted') return;
    void syncExistingNotificationToken(uid);
  }, [uid]);

  // Foreground FCM message handler
  useEffect(() => {
    if (!uid) return;
    if (getNotificationPermission() !== 'granted') return;
    if (isPushOptedOutLocally(uid)) return;

    let cancelled = false;
    let unsubscribe: (() => void) | null = null;

    void subscribeForegroundMessages((payload) => {
      if (cancelled) return;

      // Deduplicate identical foreground messages inside this tab session
      if (payload.messageId) {
        if (seenMessageIdsRef.current.has(payload.messageId)) return;
        seenMessageIdsRef.current.add(payload.messageId);
        if (seenMessageIdsRef.current.size > 50) {
          const oldest = seenMessageIdsRef.current.values().next().value;
          if (oldest) seenMessageIdsRef.current.delete(oldest);
        }
      }

      // Suppress notification if the user is actively viewing this exact conversation
      const isViewingChat =
        document.visibilityState === 'visible' && pathnameRef.current === payload.url;
      if (isViewingChat) return;

      if (dismissTimerRef.current) {
        window.clearTimeout(dismissTimerRef.current);
      }
      setBanner(payload);
      dismissTimerRef.current = window.setTimeout(() => {
        setBanner(null);
        dismissTimerRef.current = null;
      }, BANNER_AUTO_HIDE_MS);
    }).then((unsub) => {
      if (cancelled) {
        unsub();
      } else {
        unsubscribe = unsub;
      }
    });

    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
  }, [uid, subRevision]);

  return { banner, dismissBanner };
}
