import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  applicationDefault,
  cert,
  getApp,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';

type ApiRequest = IncomingMessage & {
  body?: unknown;
  method?: string;
};

type ApiResponse = ServerResponse & {
  status?: (code: number) => ApiResponse;
  json?: (payload: Record<string, unknown>) => void;
};

const CONV_ID_RE = /^[a-zA-Z0-9_-]{3,257}$/;
const DOC_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);
const MAX_TOKENS_PER_USER = 20;
const MAX_PREVIEW_LEN = 120;
const MAX_SENDER_NAME_LEN = 60;
const MAX_BODY_BYTES = 8 * 1024;

function sendJson(res: ApiResponse, statusCode: number, payload: Record<string, unknown>): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(payload));
}

function isSameOriginAllowed(req: ApiRequest): boolean {
  const origin = req.headers.origin;
  if (!origin || typeof origin !== 'string') {
    // Non-browser or same-origin requests without Origin header
    return true;
  }
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (!host || typeof host !== 'string') {
    return false;
  }
  try {
    const parsed = new URL(origin);
    const primaryHost = host.split(',')[0].trim().toLowerCase();
    return parsed.host.toLowerCase() === primaryHost;
  } catch {
    return false;
  }
}

async function readJsonBody(req: ApiRequest): Promise<Record<string, unknown> | null> {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body) as unknown;
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }

  // Fallback raw stream reader for environments without body parsing middleware
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_BODY_BYTES) {
      return null;
    }
    chunks.push(buf);
  }
  if (total === 0) return null;
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function parseServiceAccountFromEnv(): {
  credential: ReturnType<typeof cert> | ReturnType<typeof applicationDefault> | null;
  projectId: string;
} {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  const explicitProjectId =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
    '';

  if (rawJson) {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    const projectId =
      typeof parsed.project_id === 'string' ? parsed.project_id.trim() : explicitProjectId;
    const clientEmail = typeof parsed.client_email === 'string' ? parsed.client_email.trim() : '';
    const privateKeyRaw = typeof parsed.private_key === 'string' ? parsed.private_key : '';
    const privateKey = privateKeyRaw.replace(/\\n/g, '\n');

    if (!projectId || !clientEmail || !privateKey) {
      throw new Error('INVALID_SERVICE_ACCOUNT_ENV');
    }

    const serviceAccount: ServiceAccount = { projectId, clientEmail, privateKey };
    return { credential: cert(serviceAccount), projectId };
  }

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim() || '';
  const privateKeyRaw = process.env.FIREBASE_PRIVATE_KEY || '';
  if (explicitProjectId && clientEmail && privateKeyRaw) {
    const privateKey = privateKeyRaw.replace(/\\n/g, '\n');
    const serviceAccount: ServiceAccount = {
      projectId: explicitProjectId,
      clientEmail,
      privateKey,
    };
    return { credential: cert(serviceAccount), projectId: explicitProjectId };
  }

  // Fallback for GCP runtimes using Application Default Credentials
  if (explicitProjectId && (process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.K_SERVICE)) {
    return { credential: applicationDefault(), projectId: explicitProjectId };
  }

  return { credential: null, projectId: explicitProjectId };
}

function getAdminApp(): App | null {
  if (getApps().length > 0) {
    return getApp();
  }
  const { credential, projectId } = parseServiceAccountFromEnv();
  if (!credential || !projectId) {
    return null;
  }
  return initializeApp({
    credential,
    projectId,
  });
}

function getAdminDb(app: App): Firestore {
  const dbId = (
    process.env.FIREBASE_FIRESTORE_DATABASE_ID ||
    process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID ||
    ''
  ).trim();
  if (dbId && dbId !== '(default)') {
    return getFirestore(app, dbId);
  }
  return getFirestore(app);
}

function extractBearerToken(req: ApiRequest): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== 'string') return null;
  const match = /^Bearer\s+([^\s]+)$/i.exec(authHeader.trim());
  return match ? match[1] : null;
}

function formatPreview(rawText: string): string {
  const collapsed = rawText.replace(/\s+/g, ' ').trim();
  if (!collapsed) return 'New message';
  if (collapsed.length <= MAX_PREVIEW_LEN) return collapsed;
  return `${collapsed.slice(0, MAX_PREVIEW_LEN - 3)}...`;
}

function isAlreadyExistsError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: unknown; message?: unknown };
  if (record.code === 6 || record.code === 'already-exists') return true;
  if (typeof record.message === 'string' && /already exists/i.test(record.message)) return true;
  return false;
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!isSameOriginAllowed(req)) {
    sendJson(res, 403, { error: 'Forbidden origin.' });
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  let adminApp: App | null = null;
  try {
    adminApp = getAdminApp();
  } catch {
    sendJson(res, 503, { error: 'Push notification service credentials are invalid.' });
    return;
  }

  if (!adminApp) {
    sendJson(res, 503, { error: 'Push notification service is not configured on the server.' });
    return;
  }

  const idToken = extractBearerToken(req);
  if (!idToken) {
    sendJson(res, 401, { error: 'Missing Authorization bearer token.' });
    return;
  }

  let senderUid = '';
  try {
    const decoded = await getAuth(adminApp).verifyIdToken(idToken);
    if (!decoded.uid || decoded.email_verified !== true) {
      sendJson(res, 403, { error: 'Verified account required.' });
      return;
    }
    senderUid = decoded.uid;
  } catch {
    sendJson(res, 401, { error: 'Invalid or expired authentication token.' });
    return;
  }

  const body = await readJsonBody(req);
  const conversationId =
    body && typeof body.conversationId === 'string' ? body.conversationId.trim() : '';
  const messageId = body && typeof body.messageId === 'string' ? body.messageId.trim() : '';

  if (!CONV_ID_RE.test(conversationId) || !DOC_ID_RE.test(messageId)) {
    sendJson(res, 400, { error: 'Invalid conversationId or messageId.' });
    return;
  }

  try {
    const db = getAdminDb(adminApp);
    const convRef = db.collection('conversations').doc(conversationId);
    const msgRef = convRef.collection('messages').doc(messageId);
    const [convSnap, msgSnap] = await Promise.all([convRef.get(), msgRef.get()]);

    if (!convSnap.exists) {
      sendJson(res, 404, { error: 'Conversation not found.' });
      return;
    }

    const convData = convSnap.data() ?? {};
    const participants = Array.isArray(convData.participants)
      ? convData.participants.filter((p): p is string => typeof p === 'string')
      : [];

    if (participants.length !== 2 || !participants.includes(senderUid)) {
      sendJson(res, 403, { error: 'Not a participant in this conversation.' });
      return;
    }

    const recipientUid = participants.find((uid) => uid !== senderUid);
    if (!recipientUid || recipientUid === senderUid) {
      sendJson(res, 200, { ok: true, sent: 0, skipped: 'invalid-recipient' });
      return;
    }

    if (!msgSnap.exists) {
      sendJson(res, 404, { error: 'Message not found.' });
      return;
    }

    const msgData = msgSnap.data() ?? {};
    if (msgData.senderId !== senderUid) {
      sendJson(res, 403, { error: 'Sender mismatch for message.' });
      return;
    }

    if (msgData.deletedForEveryone === true) {
      sendJson(res, 200, { ok: true, sent: 0, skipped: 'message-deleted' });
      return;
    }

    const tokensSnap = await db
      .collection('users')
      .doc(recipientUid)
      .collection('fcmTokens')
      .where('enabled', '==', true)
      .limit(MAX_TOKENS_PER_USER)
      .get();

    const activeTokens: Array<{ docId: string; token: string }> = [];
    tokensSnap.forEach((tokenDoc) => {
      const tokenValue = tokenDoc.data()?.token;
      if (typeof tokenValue === 'string' && tokenValue.length >= 20) {
        activeTokens.push({ docId: tokenDoc.id, token: tokenValue });
      }
    });

    if (activeTokens.length === 0) {
      sendJson(res, 200, { ok: true, sent: 0, skipped: 'no-active-tokens' });
      return;
    }

    // Atomic server-only deduplication lock so retries never send duplicate notifications
    const pushLogRef = db.collection('pushLogs').doc(messageId);
    try {
      await pushLogRef.create({
        conversationId,
        recipientUid,
        sentAt: FieldValue.serverTimestamp(),
      });
    } catch (err) {
      if (isAlreadyExistsError(err)) {
        sendJson(res, 200, { ok: true, sent: 0, skipped: 'duplicate' });
        return;
      }
      throw err;
    }

    const senderSnap = await db.collection('users').doc(senderUid).get();
    const senderData = senderSnap.data() ?? {};
    const rawSenderName =
      (typeof senderData.displayName === 'string' && senderData.displayName.trim()) ||
      (typeof senderData.username === 'string' && senderData.username.trim()) ||
      'Someone';
    const senderName = rawSenderName.slice(0, MAX_SENDER_NAME_LEN);
    const preview = formatPreview(typeof msgData.text === 'string' ? msgData.text : '');
    const title = 'PING · New message';
    const notificationBody = `${senderName}: ${preview}`;
    const targetUrl = `/chat/${conversationId}`;

    // Data-only payload prevents duplicate Chrome auto-notifications alongside firebase-messaging-sw.js
    const response = await getMessaging(adminApp).sendEachForMulticast({
      tokens: activeTokens.map((item) => item.token),
      data: {
        title,
        body: notificationBody,
        conversationId,
        messageId,
        url: targetUrl,
      },
      webpush: {
        headers: {
          Urgency: 'high',
          TTL: '86400',
        },
        fcmOptions: {
          link: targetUrl,
        },
      },
    });

    const staleDeletes: Array<Promise<unknown>> = [];
    response.responses.forEach((result, index) => {
      if (!result.success && result.error?.code && INVALID_TOKEN_CODES.has(result.error.code)) {
        const { docId } = activeTokens[index];
        staleDeletes.push(
          db.collection('users').doc(recipientUid).collection('fcmTokens').doc(docId).delete(),
        );
      }
    });

    if (staleDeletes.length > 0) {
      await Promise.allSettled(staleDeletes);
    }

    sendJson(res, 200, {
      ok: true,
      sent: response.successCount,
      failed: response.failureCount,
      removedStaleTokens: staleDeletes.length,
    });
  } catch {
    sendJson(res, 500, { error: 'Failed to process push notification.' });
  }
}
