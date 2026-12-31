import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, isFirebaseConfigured } from '../services/firebase';
import {
  consumePendingRedirectResult,
  signInWithGoogle,
  signOutUser,
} from '../services/authService';
import { getUserProfile, updateUserPhotoPreference } from '../services/userService';
import {
  clearPresenceCache,
  setPresenceOffline,
  startPresenceTracking,
} from '../services/presenceService';
import type { UserProfile } from '../types/ping';

const PROFILE_CACHE_PREFIX = 'ping_cached_profile_';

function readCachedProfile(uid: string): UserProfile | null {
  try {
    const raw = window.localStorage.getItem(`${PROFILE_CACHE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    if (parsed.uid !== uid || !parsed.username || !parsed.usernameLower) return null;
    return {
      uid: parsed.uid,
      username: String(parsed.username),
      usernameLower: String(parsed.usernameLower),
      displayName: String(parsed.displayName || parsed.username),
      photoURL: typeof parsed.photoURL === 'string' ? parsed.photoURL : '',
      usePhoto: Boolean(parsed.usePhoto),
      isActive: parsed.isActive !== false,
      createdAt: null,
      updatedAt: null,
    };
  } catch {
    return null;
  }
}

function writeCachedProfile(profile: UserProfile): void {
  try {
    window.localStorage.setItem(
      `${PROFILE_CACHE_PREFIX}${profile.uid}`,
      JSON.stringify({
        uid: profile.uid,
        username: profile.username,
        usernameLower: profile.usernameLower,
        displayName: profile.displayName,
        photoURL: profile.photoURL,
        usePhoto: profile.usePhoto,
        isActive: profile.isActive,
      }),
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function clearCachedProfile(uid?: string): void {
  try {
    if (uid) {
      window.localStorage.removeItem(`${PROFILE_CACHE_PREFIX}${uid}`);
    }
  } catch {
    // Ignore storage errors
  }
}

export interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  profileLoading: boolean;
  isSigningIn: boolean;
  isOnlineSelf: boolean;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  setProfile: (profile: UserProfile) => void;
  refreshProfile: () => Promise<UserProfile | null>;
  togglePhotoPreference: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfileState] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isOnlineSelf, setIsOnlineSelf] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  const presenceCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const handleOnline = () => setIsOnlineSelf(true);
    const handleOffline = () => setIsOnlineSelf(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setProfileLoading(false);
      setAuthReady(true);
      return;
    }

    const authInstance = auth;
    let active = true;
    let unsubscribe: (() => void) | null = null;

    const loadProfileForUser = async (firebaseUser: User) => {
      setProfileLoading(true);
      try {
        const fetched = await getUserProfile(firebaseUser.uid);
        if (!active) return;
        setProfileState(fetched);
        if (fetched) {
          writeCachedProfile(fetched);
          presenceCleanupRef.current = startPresenceTracking(firebaseUser.uid);
        } else {
          clearCachedProfile(firebaseUser.uid);
        }
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error('Failed to load user profile:', err);
        }
        if (!active) return;
        // Keep cached non-sensitive profile on transient offline/network errors so the user is never dropped to /username
        const fallback = readCachedProfile(firebaseUser.uid);
        setProfileState((prev) => (prev?.uid === firebaseUser.uid ? prev : fallback));
      } finally {
        if (active) {
          setProfileLoading(false);
          setAuthReady(true);
        }
      }
    };

    const boot = async () => {
      try {
        await authInstance.authStateReady();
      } catch {
        // Proceed to listener even if storage readiness check threw
      }
      if (!active) return;
      void consumePendingRedirectResult();

      unsubscribe = onAuthStateChanged(authInstance, async (firebaseUser) => {
        if (!active) return;

        if (presenceCleanupRef.current) {
          presenceCleanupRef.current();
          presenceCleanupRef.current = null;
        }

        setUser(firebaseUser);

        if (!firebaseUser) {
          setProfileState(null);
          setProfileLoading(false);
          setAuthReady(true);
          return;
        }

        await loadProfileForUser(firebaseUser);
      });
    };

    void boot();

    const retryOnOnline = () => {
      const current = authInstance.currentUser;
      if (current && active) {
        void loadProfileForUser(current);
      }
    };
    window.addEventListener('online', retryOnOnline);

    return () => {
      active = false;
      window.removeEventListener('online', retryOnOnline);
      unsubscribe?.();
      if (presenceCleanupRef.current) {
        presenceCleanupRef.current();
        presenceCleanupRef.current = null;
      }
    };
  }, []);

  const loginWithGoogle = useCallback(async () => {
    setIsSigningIn(true);
    try {
      await signInWithGoogle();
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const logout = useCallback(async () => {
    const currentUid = auth?.currentUser?.uid;
    if (presenceCleanupRef.current) {
      presenceCleanupRef.current();
      presenceCleanupRef.current = null;
    }
    if (currentUid) {
      await setPresenceOffline(currentUid);
    }
    if (auth) {
      await signOutUser();
    }
    clearCachedProfile(currentUid);
    clearPresenceCache();
    setProfileState(null);
    setUser(null);
  }, []);

  const setProfile = useCallback(
    (newProfile: UserProfile) => {
      writeCachedProfile(newProfile);
      setProfileState(newProfile);
      if (presenceCleanupRef.current) {
        presenceCleanupRef.current();
        presenceCleanupRef.current = null;
      }
      if (newProfile.uid) {
        presenceCleanupRef.current = startPresenceTracking(newProfile.uid);
      }
    },
    [],
  );

  const refreshProfile = useCallback(async () => {
    const currentUid = auth?.currentUser?.uid;
    if (!currentUid) return null;
    const fetched = await getUserProfile(currentUid);
    if (fetched) {
      writeCachedProfile(fetched);
    }
    setProfileState(fetched);
    return fetched;
  }, []);

  const togglePhotoPreference = useCallback(async () => {
    if (!user || !profile || !profile.photoURL) return;
    const nextValue = !profile.usePhoto;
    setProfileState({ ...profile, usePhoto: nextValue });
    try {
      await updateUserPhotoPreference(user.uid, nextValue);
    } catch (error) {
      // Roll back on failure
      setProfileState(profile);
      throw error;
    }
  }, [user, profile]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      authReady,
      profileLoading,
      isSigningIn,
      isOnlineSelf,
      loginWithGoogle,
      logout,
      setProfile,
      refreshProfile,
      togglePhotoPreference,
    }),
    [
      user,
      profile,
      authReady,
      profileLoading,
      isSigningIn,
      isOnlineSelf,
      loginWithGoogle,
      logout,
      setProfile,
      refreshProfile,
      togglePhotoPreference,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
