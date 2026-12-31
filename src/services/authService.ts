import {
  GoogleAuthProvider,
  browserPopupRedirectResolver,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  type User,
} from 'firebase/auth';
import { requireAuth } from './firebase';

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

let signInInFlight = false;

export function resolveAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in was cancelled. Please try again.';
    case 'auth/popup-blocked':
      return 'Pop-up was blocked by your browser. Allow pop-ups or try again.';
    case 'auth/network-request-failed':
      return 'Network unavailable. Check your internet connection and try again.';
    case 'auth/account-exists-with-different-credential':
      return 'This account uses a different sign-in method.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized for Google Sign-In in Firebase.';
    default:
      return 'Unable to sign in with Google. Please try again.';
  }
}

export async function consumePendingRedirectResult(): Promise<User | null> {
  try {
    const authInstance = requireAuth();
    await authInstance.authStateReady();
    const result = await getRedirectResult(authInstance, browserPopupRedirectResolver);
    return result?.user ?? null;
  } catch {
    return null;
  }
}

export async function signInWithGoogle(): Promise<User> {
  if (signInInFlight) {
    throw new Error('SIGN_IN_IN_PROGRESS');
  }
  signInInFlight = true;
  try {
    const credential = await signInWithPopup(
      requireAuth(),
      googleProvider,
      browserPopupRedirectResolver,
    );
    return credential.user;
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';

    // Only attempt redirect fallback when popups are explicitly blocked outside an embedded iframe
    if (code === 'auth/popup-blocked' && window.self === window.top) {
      await signInWithRedirect(requireAuth(), googleProvider, browserPopupRedirectResolver);
      throw new Error('REDIRECT_STARTED');
    }
    throw error;
  } finally {
    signInInFlight = false;
  }
}

export async function signOutUser(): Promise<void> {
  await signOut(requireAuth());
}
