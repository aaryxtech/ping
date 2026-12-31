import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  deleteToken,
  getMessaging,
  getToken,
  isSupported,
  onMessage,
  type Messaging,
  type MessagePayload,
  type Unsubscribe,
} from 'firebase/messaging';
import {
  app,
  auth,
  getFirebaseMessagingConfig,
  handleFirestoreError,
  OperationType,
  requireDb,
} from './firebase';

const TOKEN_ID_STORAGE_PREFIX = 'ping_fcm_token_id:';
const OPT_OUT_STORAGE_PREFIX = 'ping_push_opt_out:';
const SW_PATH = '/firebase-messaging-sw.js';

export type PushPermissionState = 'default' | 'granted' | 'denied' | 'unsupported';

export interface NotificationDeviceStatus {
  supported: boolean;
  configured: boolean;
  permission: PushPermissionState;
  registered: boolean;
  optedOut: boolean;
  deviceLabel: string;
  missingReason: string | null;
}

export interface ForegroundNotificationPayload {
  conversationId: string;
  messageId: string;
  title: string;
  body: string;
  url: string;
}

let cachedMessaging: Messaging | null = null;
let cachedSupport: boolean | null = null;

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota/privacy failures
  }
}

function removeStorage(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage failures
  }
}

function tokenIdStorageKey(uid: string): string {
  return `${TOKEN_ID_STORAGE_PREFIX}${uid}`;
}

function optOutStorageKey(uid: string): string {
  return `${OPT_OUT_STORAGE_PREFIX}${uid}`;
}

export function getDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Web browser';
  const ua = navigator.userAgent;
  let browser = 'Browser';
  if (/Edg\//.test(ua)) browser = 'Edge';
  else if (/Chrome\//.test(ua) && !/Edg\//.test(ua)) browser = 'Chrome';
  else if (/Firefox\//.test(ua)) browser = 'Firefox';
  else if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) browser = 'Safari';

  let os = 'Web';
  if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return `${browser} · ${os}`.slice(0, 80);
}

function getPlatformName(): string {
  if (typeof navigator === 'undefined') return 'web';
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'web-android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'web-ios';
  return 'web-desktop';
}

export function isPushOptedOutLocally(uid: string): boolean {
  return readStorage(optOutStorageKey(uid)) === '1';
}

export function getNotificationPermission(): PushPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function isPushSupported(): Promise<boolean> {
  if (cachedSupport !== null) return cachedSupport;
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    !('serviceWorker' in navigator) ||
    !window.isSecureContext
  ) {
    cachedSupport = false;
    return false;
  }
  try {
    cachedSupport = await isSupported();
  } catch {
    cachedSupport = false;
  }
  return cachedSupport;
}

function isMessagingConfigComplete(): { ok: boolean; missingReason: string | null } {
  const cfg = getFirebaseMessagingConfig();
  if (!cfg.apiKey || !cfg.projectId || !cfg.appId) {
    return { ok: false, missingReason: 'Firebase is not configured yet.' };
  }
  if (!cfg.messagingSenderId) {
    return {
      ok: false,
      missingReason: 'Missing VITE_FIREBASE_MESSAGING_SENDER_ID in environment config.',
    };
  }
  if (!cfg.vapidKey) {
    return {
      ok: false,
      missingReason:
        'Add your Web Push VAPID public key (VITE_FIREBASE_VAPID_KEY) to enable browser push.',
    };
  }
  return { ok: true, missingReason: null };
}

async function getMessagingInstance(): Promise<Messaging | null> {
  if (!app) return null;
  const supported = await isPushSupported();
  if (!supported) return null;
  if (!cachedMessaging) {
    cachedMessaging = getMessaging(app);
  }
  return cachedMessaging;
}

function buildServiceWorkerUrl(): string {
  const cfg = getFirebaseMessagingConfig();
  const params = new URLSearchParams({
    apiKey: cfg.apiKey,
    authDomain: cfg.authDomain,
    projectId: cfg.projectId,
    messagingSenderId: cfg.messagingSenderId,
    appId: cfg.appId,
  });
  return `${SW_PATH}?${params.toString()}`;
}

async function registerMessagingServiceWorker(): Promise<ServiceWorkerRegistration> {
  const swUrl = buildServiceWorkerUrl();
  const registration = await navigator.serviceWorker.register(swUrl, { scope: '/' });
  // Ensure the worker is ready before requesting a push subscription token
  if (registration.installing || registration.waiting) {
    await new Promise<void>((resolve) => {
      const target = registration.installing || registration.waiting;
      if (!target) {
        resolve();
        return;
      }
      const onState = () => {
        if (target.state === 'activated' || target.state === 'redundant') {
          target.removeEventListener('statechange', onState);
          resolve();
        }
      };
      target.addEventListener('statechange', onState);
      // Safety cap so UI never hangs indefinitely
      window.setTimeout(() => {
        target.removeEventListener('statechange', onState);
        resolve();
      }, 4000);
    });
  }
  return registration;
}

export async function hashTokenToId(token: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(token);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
  }
  // Safe deterministic fallback if subtle crypto is unavailable
  let h1 = 0xdeadbeef ^ token.length;
  let h2 = 0x41c6ce57 ^ token.length;
  for (let i = 0; i < token.length; i += 1) {
    const ch = token.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `t_${(h2 >>> 0).toString(16)}${(h1 >>> 0).toString(16)}`;
}

async function saveTokenToFirestore(uid: string, token: string): Promise<string> {
  const tokenId = await hashTokenToId(token);
  const path = `users/${uid}/fcmTokens/${tokenId}`;
  const ref = doc(requireDb(), 'users', uid, 'fcmTokens', tokenId);
  const platform = getPlatformName();
  const deviceLabel = getDeviceLabel();

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        platform,
        deviceLabel,
        enabled: true,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        token,
        platform,
        deviceLabel,
        enabled: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  return tokenId;
}

async function deleteTokenDocSafe(uid: string, tokenId: string): Promise<void> {
  if (!tokenId) return;
  try {
    await deleteDoc(doc(requireDb(), 'users', uid, 'fcmTokens', tokenId));
  } catch {
    // Best-effort cleanup; ignore if doc was already removed
  }
}

export async function getNotificationDeviceStatus(uid: string): Promise<NotificationDeviceStatus> {
  const supported = await isPushSupported();
  const cfgCheck = isMessagingConfigComplete();
  const permission = supported ? getNotificationPermission() : 'unsupported';
  const optedOut = readStorage(optOutStorageKey(uid)) === '1';
  const deviceLabel = getDeviceLabel();

  if (!supported) {
    return {
      supported: false,
      configured: cfgCheck.ok,
      permission: 'unsupported',
      registered: false,
      optedOut,
      deviceLabel,
      missingReason: 'This browser or context does not support Web Push notifications.',
    };
  }

  if (!cfgCheck.ok) {
    return {
      supported: true,
      configured: false,
      permission,
      registered: false,
      optedOut,
      deviceLabel,
      missingReason: cfgCheck.missingReason,
    };
  }

  if (permission !== 'granted' || optedOut) {
    return {
      supported: true,
      configured: true,
      permission,
      registered: false,
      optedOut,
      deviceLabel,
      missingReason: null,
    };
  }

  const storedTokenId = readStorage(tokenIdStorageKey(uid));
  if (!storedTokenId) {
    return {
      supported: true,
      configured: true,
      permission,
      registered: false,
      optedOut,
      deviceLabel,
      missingReason: null,
    };
  }

  try {
    const snap = await getDoc(doc(requireDb(), 'users', uid, 'fcmTokens', storedTokenId));
    return {
      supported: true,
      configured: true,
      permission,
      registered: snap.exists() && snap.data()?.enabled === true,
      optedOut,
      deviceLabel,
      missingReason: null,
    };
  } catch {
    return {
      supported: true,
      configured: true,
      permission,
      registered: false,
      optedOut,
      deviceLabel,
      missingReason: null,
    };
  }
}

/**
 * Must ONLY be called from an explicit user action (button click).
 */
export async function enablePushNotifications(uid: string): Promise<NotificationDeviceStatus> {
  const supported = await isPushSupported();
  if (!supported) {
    throw new Error('This browser does not support push notifications.');
  }

  const cfgCheck = isMessagingConfigComplete();
  if (!cfgCheck.ok) {
    throw new Error(cfgCheck.missingReason || 'Push notifications are not configured yet.');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return getNotificationDeviceStatus(uid);
  }

  const messaging = await getMessagingInstance();
  if (!messaging) {
    throw new Error('Firebase Messaging could not be initialized on this device.');
  }

  const registration = await registerMessagingServiceWorker();
  const { vapidKey } = getFirebaseMessagingConfig();
  const token = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: registration,
  });

  if (!token) {
    throw new Error('Could not obtain a push notification token from this browser.');
  }

  const prevTokenId = readStorage(tokenIdStorageKey(uid));
  const nextTokenId = await saveTokenToFirestore(uid, token);

  // If the FCM token rotated, clean up the superseded doc for this device
  if (prevTokenId && prevTokenId !== nextTokenId) {
    await deleteTokenDocSafe(uid, prevTokenId);
  }

  writeStorage(tokenIdStorageKey(uid), nextTokenId);
  removeStorage(optOutStorageKey(uid));
  window.dispatchEvent(new Event('ping:push-changed'));

  return {
    supported: true,
    configured: true,
    permission: 'granted',
    registered: true,
    optedOut: false,
    deviceLabel: getDeviceLabel(),
    missingReason: null,
  };
}

export async function disablePushNotifications(uid: string): Promise<NotificationDeviceStatus> {
  const storedTokenId = readStorage(tokenIdStorageKey(uid));
  if (storedTokenId) {
    await deleteTokenDocSafe(uid, storedTokenId);
  }

  removeStorage(tokenIdStorageKey(uid));
  writeStorage(optOutStorageKey(uid), '1');

  // Best-effort revoke the browser's FCM token so stale tokens cannot receive pushes
  try {
    const messaging = await getMessagingInstance();
    if (messaging) {
      await deleteToken(messaging);
    }
  } catch {
    // Ignore revoke failures if SW or permission is already cleared
  }

  return getNotificationDeviceStatus(uid).then((status) => {
    window.dispatchEvent(new Event('ping:push-changed'));
    return status;
  });
}

/**
 * Silent token refresh on app boot when permission is ALREADY granted and user hasn't opted out.
 * Never prompts for permission.
 */
export async function syncExistingNotificationToken(uid: string): Promise<void> {
  if (!uid) return;
  if (readStorage(optOutStorageKey(uid)) === '1') return;
  if (getNotificationPermission() !== 'granted') return;

  const cfgCheck = isMessagingConfigComplete();
  if (!cfgCheck.ok) return;

  const supported = await isPushSupported();
  if (!supported) return;

  try {
    const messaging = await getMessagingInstance();
    if (!messaging) return;

    const registration = await registerMessagingServiceWorker();
    const { vapidKey } = getFirebaseMessagingConfig();
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: registration,
    });
    if (!token) return;

    const prevTokenId = readStorage(tokenIdStorageKey(uid));
    const nextTokenId = await saveTokenToFirestore(uid, token);
    if (prevTokenId && prevTokenId !== nextTokenId) {
      await deleteTokenDocSafe(uid, prevTokenId);
    }
    writeStorage(tokenIdStorageKey(uid), nextTokenId);
  } catch {
    // Silent background sync — never interrupt chat usage
  }
}

function parseForegroundPayload(payload: MessagePayload): ForegroundNotificationPayload | null {
  const data = payload.data || {};
  const conversationId = typeof data.conversationId === 'string' ? data.conversationId : '';
  const messageId = typeof data.messageId === 'string' ? data.messageId : '';
  const title =
    (typeof data.title === 'string' && data.title.trim()) ||
    payload.notification?.title?.trim() ||
    'PING · New message';
  const body =
    (typeof data.body === 'string' && data.body.trim()) ||
    payload.notification?.body?.trim() ||
    'New message';

  const safeUrl =
    typeof data.url === 'string' && /^\/chat\/[a-zA-Z0-9_-]{3,257}$/.test(data.url)
      ? data.url
      : conversationId && /^[a-zA-Z0-9_-]{3,257}$/.test(conversationId)
        ? `/chat/${conversationId}`
        : '/chats';

  if (!conversationId && !messageId && !body) {
    return null;
  }

  return {
    conversationId,
    messageId,
    title,
    body,
    url: safeUrl,
  };
}

export async function subscribeForegroundMessages(
  onPayload: (payload: ForegroundNotificationPayload) => void,
): Promise<Unsubscribe> {
  const messaging = await getMessagingInstance();
  if (!messaging) {
    return () => {};
  }
  return onMessage(messaging, (payload) => {
    const parsed = parseForegroundPayload(payload);
    if (parsed) {
      onPayload(parsed);
    }
  });
}

/**
 * Triggers the Vercel server-side API route (/api/send-notification) after a message is saved.
 * Fire-and-forget: never throws or blocks message sending if push isn't configured yet.
 */
export async function triggerMessagePushNotification(
  conversationId: string,
  messageId: string,
): Promise<void> {
  const currentUser = auth?.currentUser;
  if (!currentUser || !conversationId || !messageId) return;

  try {
    const idToken = await currentUser.getIdToken();
    await fetch('/api/send-notification', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ conversationId, messageId }),
    });
  } catch {
    // Non-blocking: chat messages remain saved and delivered in real time via Firestore
  }
}
