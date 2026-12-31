import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  initializeAuth,
  getAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  browserPopupRedirectResolver,
  type Auth,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  type Firestore,
} from 'firebase/firestore';
interface FirebaseResolvedConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  messagingSenderId?: string;
  vapidKey?: string;
  firestoreDatabaseId?: string;
}

const env = import.meta.env;

const resolvedConfig: FirebaseResolvedConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY?.trim() || '',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || '',
  projectId: env.VITE_FIREBASE_PROJECT_ID?.trim() || '',
  appId: env.VITE_FIREBASE_APP_ID?.trim() || '',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || undefined,
  vapidKey: env.VITE_FIREBASE_VAPID_KEY?.trim() || undefined,
  firestoreDatabaseId: env.VITE_FIREBASE_FIRESTORE_DATABASE_ID?.trim() || undefined,
};

export function getFirebaseMessagingConfig(): {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  messagingSenderId: string;
  vapidKey: string;
} {
  return {
    apiKey: resolvedConfig.apiKey,
    authDomain: resolvedConfig.authDomain,
    projectId: resolvedConfig.projectId,
    appId: resolvedConfig.appId,
    messagingSenderId: resolvedConfig.messagingSenderId || '',
    vapidKey: resolvedConfig.vapidKey || '',
  };
}

const requiredEntries: Array<[string, string]> = [
  ['VITE_FIREBASE_API_KEY', resolvedConfig.apiKey],
  ['VITE_FIREBASE_AUTH_DOMAIN', resolvedConfig.authDomain],
  ['VITE_FIREBASE_PROJECT_ID', resolvedConfig.projectId],
  ['VITE_FIREBASE_APP_ID', resolvedConfig.appId],
];

export const missingFirebaseVars: string[] = requiredEntries
  .filter(([, value]) => !value.trim())
  .map(([key]) => key);

export const isFirebaseConfigured = missingFirebaseVars.length === 0;

export const firebaseConfigSource: 'env' | 'missing' = isFirebaseConfigured ? 'env' : 'missing';

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

if (isFirebaseConfigured) {
  app = initializeApp({
    apiKey: resolvedConfig.apiKey,
    authDomain: resolvedConfig.authDomain,
    projectId: resolvedConfig.projectId,
    appId: resolvedConfig.appId,
    ...(resolvedConfig.messagingSenderId
      ? { messagingSenderId: resolvedConfig.messagingSenderId }
      : {}),
  });

  // Lock in durable persistence before any listener or sign-in call so Chrome never drops sessions
  try {
    auth = initializeAuth(app, {
      persistence: [
        indexedDBLocalPersistence,
        browserLocalPersistence,
        browserSessionPersistence,
      ],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    auth = getAuth(app);
  }

  // Explicitly pass named firestoreDatabaseId when configured
  db = resolvedConfig.firestoreDatabaseId
    ? getFirestore(app, resolvedConfig.firestoreDatabaseId)
    : getFirestore(app);
} else if (import.meta.env.DEV) {
  console.warn(
    `[PING] Firebase is missing required variables: ${missingFirebaseVars.join(', ')}. Add them in .env or configure firebase-applet-config.json.`,
  );
}

export { app, auth, db };

export function requireAuth(): Auth {
  if (!auth) {
    throw new Error('FIREBASE_NOT_CONFIGURED');
  }
  return auth;
}

export function requireDb(): Firestore {
  if (!db) {
    throw new Error('FIREBASE_NOT_CONFIGURED');
  }
  return db;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerIds: string[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const currentUser = auth?.currentUser ?? null;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerIds: currentUser?.providerData?.map((provider) => provider.providerId) || [],
    },
    operationType,
    path,
  };
  if (import.meta.env.DEV) {
    console.error('Firestore Error: ', JSON.stringify(errInfo));
  }
  throw new Error(JSON.stringify(errInfo));
}

export function getReadableErrorMessage(error: unknown, fallback: string): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('FIREBASE_NOT_CONFIGURED')) {
    return 'Firebase is not configured yet. Check your environment variables.';
  }
  if (raw.includes('Quota exceeded')) {
    return 'Daily database limit reached. Please try again after midnight Pacific.';
  }
  if (raw.includes('permission-denied') || raw.includes('Missing or insufficient permissions')) {
    return 'Permission denied. Please sign in again and verify your account.';
  }
  if (raw.includes('network') || raw.includes('offline') || raw.includes('unavailable')) {
    return 'Network unavailable. Check your connection and try again.';
  }
  if (raw.includes('USERNAME_TAKEN')) {
    return 'Username already taken.';
  }
  if (raw.includes('PROFILE_EXISTS')) {
    return 'Your account already has a username registered.';
  }
  if (raw.includes('CANNOT_CHAT_SELF')) {
    return 'You cannot start a conversation with yourself.';
  }
  return fallback;
}

async function testConnection() {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      import.meta.env.DEV &&
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
