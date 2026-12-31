import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type DocumentData,
} from 'firebase/firestore';
import { requireDb, handleFirestoreError, OperationType } from './firebase';
import { normalizeUsername } from '../utils/usernameValidation';
import { sanitizeHttpsUrl } from '../utils/urlValidation';
import type { UserProfile } from '../types/ping';

function mapUserProfile(uid: string, data: DocumentData): UserProfile {
  const photoURL = typeof data.photoURL === 'string' ? sanitizeHttpsUrl(data.photoURL) : '';
  return {
    uid,
    username: String(data.username || ''),
    usernameLower: String(data.usernameLower || ''),
    displayName: String(data.displayName || data.username || ''),
    photoURL,
    usePhoto: typeof data.usePhoto === 'boolean' ? data.usePhoto : Boolean(photoURL),
    isActive: Boolean(data.isActive),
    createdAt: data.createdAt ?? null,
    updatedAt: data.updatedAt ?? null,
  };
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  if (!uid) return null;
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(requireDb(), 'users', uid));
    if (!snap.exists()) return null;
    return mapUserProfile(snap.id, snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updateUserPhotoPreference(
  uid: string,
  usePhoto: boolean,
  photoURL?: string,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      usePhoto,
      updatedAt: serverTimestamp(),
    };
    if (typeof photoURL === 'string') {
      const sanitized = photoURL === '' ? '' : sanitizeHttpsUrl(photoURL);
      if (photoURL === '' || sanitized) {
        payload.photoURL = sanitized;
      }
    }
    await updateDoc(doc(requireDb(), 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function searchUsersByUsername(
  rawQuery: string,
  currentUid: string,
): Promise<UserProfile[]> {
  const normalized = normalizeUsername(rawQuery).replace(/^@+/, '');
  if (!normalized) return [];

  const results = new Map<string, UserProfile>();

  // 1. Exact username lookup via usernames/{normalized} (instant, zero composite index)
  if (/^[a-z0-9_]{3,20}$/.test(normalized)) {
    try {
      const lockSnap = await getDoc(doc(requireDb(), 'usernames', normalized));
      if (lockSnap.exists()) {
        const targetUid = String(lockSnap.data().uid || '');
        if (targetUid && targetUid !== currentUid) {
          const profile = await getUserProfile(targetUid);
          if (profile && profile.isActive) {
            results.set(profile.uid, profile);
          }
        }
      }
    } catch {
      // Continue to prefix query below
    }
  }

  // 2. Bounded prefix query on public users collection
  try {
    const q = query(
      collection(requireDb(), 'users'),
      where('isActive', '==', true),
      where('usernameLower', '>=', normalized),
      where('usernameLower', '<=', `${normalized}\uf8ff`),
      limit(20),
    );
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      if (d.id === currentUid) continue;
      if (!results.has(d.id)) {
        results.set(d.id, mapUserProfile(d.id, d.data()));
      }
    }
  } catch (error) {
    // Gracefully keep exact match results if Firestore needs a composite index for prefix search
    if (results.size === 0) {
      const message = error instanceof Error ? error.message : String(error);
      if (!message.toLowerCase().includes('index') && !message.includes('failed-precondition')) {
        handleFirestoreError(error, OperationType.LIST, 'users');
      }
    }
  }

  return Array.from(results.values()).sort((a, b) =>
    a.usernameLower.localeCompare(b.usernameLower),
  );
}
