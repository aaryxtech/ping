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

    let active = true;
    void consumePendingRedirectResult();

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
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

      setProfileLoading(true);
      try {
        const fetched = await getUserProfile(firebaseUser.uid);
        if (!active) return;
        setProfileState(fetched);
        if (fetched) {
          presenceCleanupRef.current = startPresenceTracking(firebaseUser.uid);
        }
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error('Failed to load user profile:', err);
        }
        if (!active) return;
        setProfileState(null);
      } finally {
        if (active) {
          setProfileLoading(false);
          setAuthReady(true);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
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
    clearPresenceCache();
    setProfileState(null);
    setUser(null);
  }, []);

  const setProfile = useCallback(
    (newProfile: UserProfile) => {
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
