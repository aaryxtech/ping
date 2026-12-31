import { useEffect, useState } from 'react';
import {
  fetchUserPresenceOnce,
  resolvePresenceStatus,
  subscribeToUserPresence,
} from '../services/presenceService';
import type { PresenceState } from '../types/ping';

const EXPIRY_CHECK_INTERVAL_MS = 60_000;

interface UsePresenceOptions {
  /**
   * Use a live Firestore onSnapshot listener (true) only for the active conversation header.
   * For chat lists & search results, default to cached one-time reads (false) to conserve Spark quota.
   */
  live?: boolean;
}

export function usePresence(
  uid: string | undefined,
  options: UsePresenceOptions = {},
): PresenceState {
  const { live = false } = options;
  const [presence, setPresence] = useState<PresenceState>({
    state: 'unknown',
    lastChanged: null,
  });

  useEffect(() => {
    if (!uid) {
      setPresence({ state: 'unknown', lastChanged: null });
      return;
    }

    if (live) {
      const unsubscribe = subscribeToUserPresence(uid, setPresence);
      return unsubscribe;
    }

    let active = true;
    void fetchUserPresenceOnce(uid).then((result) => {
      if (active) setPresence(result);
    });

    return () => {
      active = false;
    };
  }, [uid, live]);

  // Locally expire stale 'online' heartbeats without extra Firestore reads
  useEffect(() => {
    if (presence.state !== 'online' || !presence.lastChanged) return;

    const timer = window.setInterval(() => {
      setPresence((prev) => {
        if (prev.state !== 'online' || !prev.lastChanged) return prev;
        const nextState = resolvePresenceStatus('online', prev.lastChanged);
        return nextState === prev.state ? prev : { ...prev, state: nextState };
      });
    }, EXPIRY_CHECK_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [presence.state, presence.lastChanged]);

  return presence;
}
