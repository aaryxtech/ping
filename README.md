# PING — Just chat. Nothing else.

PING is a minimal, mobile-first real-time one-to-one private messaging app built with React, Vite, Tailwind CSS, Firebase Authentication (Google Sign-In), and Cloud Firestore (**Firestore-only architecture** — no Realtime Database, Storage, or Cloud Messaging required).

## Routes

| Route | Purpose |
|---|---|
| `/` | Google Sign-In / Welcome |
| `/username` | Unique username creation (atomic Firestore transaction) |
| `/chats` | Real-time conversation list + inline username search |
| `/search` | Find Friends by username |
| `/chat/:conversationId` | One-to-one private conversation with pagination & retry |
| `/settings` | Minimal profile info, private Google email notice, and logout |

## Firestore Data Model

- `users/{uid}` — Public profile (`username`, `usernameLower`, `displayName`, `photoURL`, `usePhoto`, `isActive`, `createdAt`, `updatedAt`). Contains **no email or PII**.
- `usernames/{usernameLower}` — Atomic unique reservation lock (`uid`, `username`, `createdAt`). Immutable once claimed.
- `conversations/{sortedUidA_sortedUidB}` — Deterministic 1-to-1 conversation (`participants`, `lastMessage`, `lastMessageAt`, `lastMessageSenderId`, `unreadFor`, `createdAt`, `updatedAt`).
- `conversations/{conversationId}/messages/{messageId}` — Ordered immutable messages (`senderId`, `text`, `type`, `status`, `createdAt`).
- `presence/{uid}` — Best-effort presence heartbeat (`state`: `'online' | 'offline'`, `lastChanged`: server timestamp).

## Presence & Spark Plan Efficiency

PING uses a Firestore-only, best-effort heartbeat for presence so it works cleanly on the Firebase **Spark** free tier:
- Writes `presence/{uid}` every **2 minutes** only while the tab is visible and online (throttled to avoid rapid-toggle write spikes), and marks `offline` on hide/offline/pagehide/sign-out.
- Treats heartbeats older than **3 minutes** as `offline`, and explicitly surfaces **`unknown`** when a user has no presence record or status cannot be read (rather than guessing online/offline).
- Uses a live `onSnapshot` listener only for the **currently open chat partner**; chat list rows and search results use a cached one-time `getDoc` read (60s TTL) to minimize Spark read and listener consumption.
- Note: Firestore heartbeat presence is best-effort and cannot detect abrupt disconnects instantaneously like socket-based presence.

## Local Development

```bash
npm install
npm run dev
```

## Firebase Setup (for standalone / Vercel deployments)

Inside AI Studio, `firebase-applet-config.json` is already provisioned and loaded automatically — no `.env` edits are needed.

For standalone or Vercel deployments:
1. Create a Firebase project at https://console.firebase.google.com.
2. Register a Web App and copy only these variables into `.env` (matching `.env.example`):
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_APP_ID`
   - `VITE_FIREBASE_FIRESTORE_DATABASE_ID` *(only if using a named Firestore database)*
3. Enable **Authentication → Sign-in method → Google** and add your local/Vercel domains to **Authorized domains**.
4. Create a **Cloud Firestore** database and deploy `firestore.rules`:
   ```bash
   firebase deploy --only firestore:rules
   ```

## Deploy to Vercel

1. Push this repository to GitHub.
2. Import the repository in Vercel.
3. Add the `VITE_FIREBASE_*` environment variables listed above.
4. Deploy. `vercel.json` already configures SPA fallback rewrites for client-side routing.

## Security Rules Review

`firestore.rules` enforces authenticated access, participant isolation, atomic username locking, strict field validation, size bounds, and server timestamps. Review and test the rules against your production Firebase project using the emulator test matrix in `firestore.rules.test.ts` before launching broadly.
