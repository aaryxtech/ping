/**
 * Firestore Security Rules Specification & Verification Matrix for PING.
 *
 * Run with the Firebase Rules Emulator once @firebase/rules-unit-testing is installed:
 *   npx firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"
 *
 * Each case maps directly to the Dirty Dozen payloads documented in security_spec.md.
 */

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Unauthenticated read of /users/alice', path: 'users/alice', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Spoofed UID on profile creation', path: 'users/bob (auth=alice)', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Email/PII shadow field injection', path: 'users/alice (+email)', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Duplicate username hijack', path: 'usernames/aarya (update by bob)', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Unreserved username profile creation', path: 'users/bob (no usernames/aarya lock)', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Invalid username format', path: 'usernames/aarya raj', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Non-participant reading conversation', path: 'conversations/alice_bob (auth=mallory)', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Non-participant reading messages', path: 'conversations/alice_bob/messages/m1 (auth=mallory)', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Sender spoofing on message create', path: 'messages/m1 (senderId=alice, auth=bob)', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Oversized message payload (>2000 chars)', path: 'messages/m1 (text.length=5000)', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Conversation participant tampering', path: 'conversations/alice_bob (update participants)', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Forged client timestamp', path: 'messages/m1 (createdAt != request.time)', expected: 'PERMISSION_DENIED' },
] as const;
