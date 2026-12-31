# PING — Security Specification

## 1. Data Invariants

1. **Identity Isolation**: Every account is keyed permanently by Firebase UID (`request.auth.uid`). Public `users/{uid}` documents never store `email`, phone numbers, or authentication tokens.
2. **Atomic Username Uniqueness**: `usernames/{usernameLower}` cannot be updated or deleted once created. Creating a `users/{uid}` profile requires the matching `usernames/{usernameLower}` document to belong to `request.auth.uid` in the same transaction (`getAfter`).
3. **Deterministic 1-to-1 Conversations**: `conversationId` must equal `participants[0] + '_' + participants[1]`, where `participants` has length 2, sorted ascending, both UIDs exist in `/users`, and `request.auth.uid` is one of them.
4. **Participant Isolation**: Only the two participants of a conversation can read the conversation document, list/read its messages, or write messages to it.
5. **Sender Integrity & Atomicity**: A message's `senderId` must equal `request.auth.uid`, `createdAt` must equal `request.time`, and the parent conversation's `lastMessageSenderId` must be atomically updated in the same batch (`getAfter`).
6. **Immutable History**: Messages and username reservations cannot be edited or deleted by clients.
7. **Strict Keys & Bounds**: Every string field enforces `.size()`, every document enforces `hasAll` + `hasOnly`, and updates use `affectedKeys().hasOnly(...)` wrapped by `isValid[Entity]()`.
8. **Temporal Integrity**: `createdAt`, `updatedAt`, `lastMessageAt`, and `lastChanged` must equal `request.time`.

## 2. The "Dirty Dozen" Attack Payloads

1. **Unauthenticated read of `/users/alice`**: Expected `PERMISSION_DENIED`.
2. **Spoofed UID on profile creation (`users/bob` created by `alice`)**: Expected `PERMISSION_DENIED`.
3. **Email/PII shadow field injection (`{ ..., email: "leak@example.com" }`)**: Expected `PERMISSION_DENIED`.
4. **Duplicate username hijack (`usernames/aarya` overwritten by `bob`)**: Expected `PERMISSION_DENIED`.
5. **Unreserved username profile creation (`users/bob` with `usernameLower: "aarya"` without matching `usernames/aarya` lock)**: Expected `PERMISSION_DENIED`.
6. **Invalid username format (`"aarya raj"` or `"ab"`)**: Expected `PERMISSION_DENIED`.
7. **Non-participant reading `/conversations/alice_bob`**: Expected `PERMISSION_DENIED`.
8. **Non-participant reading `/conversations/alice_bob/messages/msg1`**: Expected `PERMISSION_DENIED`.
9. **Sender spoofing (`senderId: "alice"` written by `bob`)**: Expected `PERMISSION_DENIED`.
10. **Oversized message payload (`text` length 5000)**: Expected `PERMISSION_DENIED`.
11. **Conversation participant tampering (`update` changing `participants` array)**: Expected `PERMISSION_DENIED`.
12. **Forged client timestamp (`createdAt` != `request.time`)**: Expected `PERMISSION_DENIED`.
