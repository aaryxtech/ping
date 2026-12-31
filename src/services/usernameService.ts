import { doc, getDoc, runTransaction, serverTimestamp } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { requireDb, handleFirestoreError, OperationType } from './firebase';
import { validateUsername } from '../utils/usernameValidation';
import { sanitizeHttpsUrl } from '../utils/urlValidation';
import type { UserProfile } from '../types/ping';

export async function checkUsernameAvailability(rawUsername: string): Promise<{
  available: boolean;
  error: string | null;
}> {
  const validation = validateUsername(rawUsername);
  if (!validation.valid) {
    return { available: false, error: validation.error };
  }

  const path = `usernames/${validation.normalized}`;
  try {
    const snap = await getDoc(doc(requireDb(), 'usernames', validation.normalized));
    if (snap.exists()) {
      return { available: false, error: 'Username already taken.' };
    }
    return { available: true, error: null };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

function sanitizeDisplayName(user: User, fallbackUsername: string): string {
  const raw = (user.displayName || fallbackUsername).trim();
  const safe = raw.length > 0 ? raw : fallbackUsername;
  return safe.slice(0, 60);
}

export async function claimUsernameAndCreateProfile(
  user: User,
  rawUsername: string,
  usePhoto: boolean,
): Promise<UserProfile> {
  const validation = validateUsername(rawUsername);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid username.');
  }

  const trimmedUsername = rawUsername.trim();
  const usernameLower = validation.normalized;
  const usernameRef = doc(requireDb(), 'usernames', usernameLower);
  const userRef = doc(requireDb(), 'users', user.uid);

  const displayName = sanitizeDisplayName(user, trimmedUsername);
  const photoURL = sanitizeHttpsUrl(user.photoURL);

  try {
    await runTransaction(requireDb(), async (transaction) => {
      const existingUserSnap = await transaction.get(userRef);
      if (existingUserSnap.exists()) {
        throw new Error('PROFILE_EXISTS');
      }

      const existingUsernameSnap = await transaction.get(usernameRef);
      if (existingUsernameSnap.exists()) {
        throw new Error('USERNAME_TAKEN');
      }

      transaction.set(usernameRef, {
        uid: user.uid,
        username: trimmedUsername,
        createdAt: serverTimestamp(),
      });

      transaction.set(userRef, {
        username: trimmedUsername,
        usernameLower,
        displayName,
        photoURL,
        usePhoto: Boolean(photoURL) && usePhoto,
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    const createdSnap = await getDoc(userRef);
    if (!createdSnap.exists()) {
      throw new Error('Profile could not be loaded after creation.');
    }

    const data = createdSnap.data();
    return {
      uid: createdSnap.id,
      username: data.username,
      usernameLower: data.usernameLower,
      displayName: data.displayName,
      photoURL: data.photoURL,
      usePhoto: Boolean(data.usePhoto),
      isActive: Boolean(data.isActive),
      createdAt: data.createdAt ?? null,
      updatedAt: data.updatedAt ?? null,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg === 'USERNAME_TAKEN' || msg === 'PROFILE_EXISTS') {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `usernames/${usernameLower}`);
  }
}

export async function updateUsername(
  uid: string,
  currentProfile: UserProfile,
  rawNewUsername: string,
): Promise<UserProfile> {
  const validation = validateUsername(rawNewUsername);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid username.');
  }

  const trimmedUsername = rawNewUsername.trim();
  const newLower = validation.normalized;
  const oldLower = currentProfile.usernameLower;

  if (trimmedUsername === currentProfile.username && newLower === oldLower) {
    return currentProfile;
  }

  const db = requireDb();
  const userRef = doc(db, 'users', uid);
  const oldUsernameRef = doc(db, 'usernames', oldLower);
  const newUsernameRef = doc(db, 'usernames', newLower);

  try {
    await runTransaction(db, async (transaction) => {
      const userSnap = await transaction.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('PROFILE_NOT_FOUND');
      }

      if (newLower === oldLower) {
        // Casing-only update on existing lock
        transaction.update(oldUsernameRef, {
          username: trimmedUsername,
        });
        transaction.update(userRef, {
          username: trimmedUsername,
          updatedAt: serverTimestamp(),
        });
      } else {
        const existingNewLock = await transaction.get(newUsernameRef);
        if (existingNewLock.exists()) {
          throw new Error('USERNAME_TAKEN');
        }

        transaction.set(newUsernameRef, {
          uid,
          username: trimmedUsername,
          createdAt: serverTimestamp(),
        });
        transaction.delete(oldUsernameRef);
        transaction.update(userRef, {
          username: trimmedUsername,
          usernameLower: newLower,
          updatedAt: serverTimestamp(),
        });
      }
    });

    const updatedSnap = await getDoc(userRef);
    if (!updatedSnap.exists()) {
      throw new Error('Could not reload profile after updating username.');
    }

    const data = updatedSnap.data();
    return {
      uid: updatedSnap.id,
      username: String(data.username || trimmedUsername),
      usernameLower: String(data.usernameLower || newLower),
      displayName: String(data.displayName || trimmedUsername),
      photoURL: typeof data.photoURL === 'string' ? sanitizeHttpsUrl(data.photoURL) : '',
      usePhoto: Boolean(data.usePhoto),
      isActive: Boolean(data.isActive),
      createdAt: data.createdAt ?? null,
      updatedAt: data.updatedAt ?? null,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg === 'USERNAME_TAKEN' || msg === 'PROFILE_NOT_FOUND') {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `usernames/${newLower}`);
  }
}
