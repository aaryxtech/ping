import { doc, getDoc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import type { PresenceState, PresenceStatus } from '../types/ping';

/**
 * Spark-plan-tuned best-effort Firestore presence constants.
 * - Writes every 2 minutes ONLY while tab is visible and online (0 writes when hidden/offline).
 * - Throttles duplicate 'online' writes within 30s to prevent rapid visibility-toggle spikes.
 * - Marks heartbeats older than 3 minutes as stale ('offline').
 * - Returns 'unknown' when no presence document exists or reads fail.
 */
export const PRESENCE_HEARTBEAT_INTERVAL_MS = 120_000;
export const PRESENCE_ONLINE_FRESHNESS_MS = 180_000;
const MIN_ONLINE_WRITE_GAP_MS = 30_000;
const LIST_CACHE_TTL_MS = 60_000;

interface PresenceCacheEntry {
  value: PresenceState;
  fetchedAt: number;
}

const presenceCache = new Map<string, PresenceCacheEntry>();

export function resolvePresenceStatus(
  rawState: unknown,
  lastChangedMs: number | null,
  nowMs: number = Date.now(),
): PresenceStatus {
  if (rawState !== 'online' && rawState !== 'offline') {
    return 'unknown';
  }
  if (!lastChangedMs) {
    return 'unknown';
  }
  if (rawState === 'offline') {
    return 'offline';
  }
  // Best-effort: stale 'online' heartbeat means we cannot confirm the user is still active
  return nowMs - lastChangedMs <= PRESENCE_ONLINE_FRESHNESS_MS ? 'online' : 'offline';
}

function parsePresenceSnapshot(
  exists: boolean,
  data: Record<string, unknown> | undefined,
): PresenceState {
  if (!exists || !data) {
    return { state: 'unknown', lastChanged: null };
  }
  const rawTimestamp = data.lastChanged as { toMillis?: () => number } | undefined;
  const lastMs =
    typeof rawTimestamp?.toMillis === 'function' ? rawTimestamp.toMillis() : null;
  const state = resolvePresenceStatus(data.state, lastMs);
  return { state, lastChanged: lastMs };
}

export function clearPresenceCache(): void {
  presenceCache.clear();
}

/**
 * Starts best-effort presence heartbeat tracking in Cloud Firestore.
 * Does not claim instant disconnect detection like socket-based presence.
 */
export function startPresenceTracking(uid: string): () => void {
  if (!uid || !db) return () => {};

  const presenceDocRef = doc(db, 'presence', uid);
  let stopped = false;
  let lastOnlineWriteAt = 0;

  const writePresence = (state: 'online' | 'offline', force = false) => {
    if (stopped && state === 'online') return;

    const now = Date.now();
    if (state === 'online' && !force && now - lastOnlineWriteAt < MIN_ONLINE_WRITE_GAP_MS) {
      return;
    }
    if (state === 'online') {
      lastOnlineWriteAt = now;
    }

    void setDoc(presenceDocRef, {
      state,
      lastChanged: serverTimestamp(),
    }).catch(() => {
      // Ignore transient offline/network races during best-effort heartbeats
    });
  };

  if (document.visibilityState === 'visible' && navigator.onLine) {
    writePresence('online', true);
  } else {
    writePresence('offline', true);
  }

  const heartbeat = window.setInterval(() => {
    if (document.visibilityState === 'visible' && navigator.onLine) {
      writePresence('online');
    }
  }, PRESENCE_HEARTBEAT_INTERVAL_MS);

  const handleVisibility = () => {
    if (document.visibilityState === 'visible' && navigator.onLine) {
      writePresence('online');
    } else {
      writePresence('offline', true);
    }
  };

  const handleOnline = () => {
    if (document.visibilityState === 'visible') {
      writePresence('online');
    }
  };

  const handleOffline = () => writePresence('offline', true);
  const handlePageHide = () => writePresence('offline', true);

  document.addEventListener('visibilitychange', handleVisibility);
  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  window.addEventListener('pagehide', handlePageHide);

  return () => {
    stopped = true;
    window.clearInterval(heartbeat);
    document.removeEventListener('visibilitychange', handleVisibility);
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    window.removeEventListener('pagehide', handlePageHide);
    void setDoc(presenceDocRef, {
      state: 'offline',
      lastChanged: serverTimestamp(),
    }).catch(() => {});
  };
}

export async function setPresenceOffline(uid: string): Promise<void> {
  if (!uid || !db) return;
  await setDoc(doc(db, 'presence', uid), {
    state: 'offline',
    lastChanged: serverTimestamp(),
  }).catch(() => {});
}

/**
 * One-time cached presence read for chat lists & search results (minimizes Spark reads/listeners).
 */
export async function fetchUserPresenceOnce(uid: string): Promise<PresenceState> {
  if (!uid || !db) {
    return { state: 'unknown', lastChanged: null };
  }

  const cached = presenceCache.get(uid);
  if (cached && Date.now() - cached.fetchedAt < LIST_CACHE_TTL_MS) {
    const refreshedState =
      cached.value.state === 'online'
        ? resolvePresenceStatus('online', cached.value.lastChanged)
        : cached.value.state;
    return { state: refreshedState, lastChanged: cached.value.lastChanged };
  }

  try {
    const snap = await getDoc(doc(db, 'presence', uid));
    const parsed = parsePresenceSnapshot(snap.exists(), snap.data());
    presenceCache.set(uid, { value: parsed, fetchedAt: Date.now() });
    return parsed;
  } catch {
    return { state: 'unknown', lastChanged: null };
  }
}

/**
 * Real-time Firestore listener reserved for the active open conversation partner only.
 */
export function subscribeToUserPresence(
  uid: string,
  onChange: (presence: PresenceState) => void,
): () => void {
  if (!uid || !db) {
    onChange({ state: 'unknown', lastChanged: null });
    return () => {};
  }

  const presenceDocRef = doc(db, 'presence', uid);
  return onSnapshot(
    presenceDocRef,
    (snap) => {
      const parsed = parsePresenceSnapshot(snap.exists(), snap.data());
      presenceCache.set(uid, { value: parsed, fetchedAt: Date.now() });
      onChange(parsed);
    },
    () => {
      onChange({ state: 'unknown', lastChanged: null });
    },
  );
}
