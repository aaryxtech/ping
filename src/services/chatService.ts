import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { requireDb, handleFirestoreError, OperationType } from './firebase';
import { buildConversationId, sortParticipants } from '../utils/conversationId';
import type { Conversation, PinnedMessage } from '../types/ping';

export const MAX_PINNED_TEXT_LENGTH = 180;

function mapPinnedMessage(raw: unknown): PinnedMessage | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const messageId = typeof obj.messageId === 'string' ? obj.messageId.trim() : '';
  const senderId = typeof obj.senderId === 'string' ? obj.senderId.trim() : '';
  const text = typeof obj.text === 'string' ? obj.text.trim() : '';
  const pinnedBy = typeof obj.pinnedBy === 'string' ? obj.pinnedBy.trim() : '';
  if (!messageId || !senderId || !text || !pinnedBy) return null;
  const pinnedAt =
    obj.pinnedAt && typeof obj.pinnedAt === 'object' && 'toMillis' in obj.pinnedAt
      ? (obj.pinnedAt as Timestamp)
      : null;
  return { messageId, senderId, text, pinnedBy, pinnedAt };
}

function mapTimestampMap(raw: unknown): Record<string, Timestamp | null> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const result: Record<string, Timestamp | null> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (value && typeof value === 'object' && 'toMillis' in value) {
      result[key] = value as Timestamp;
    } else {
      result[key] = null;
    }
  }
  return result;
}

function mapConversation(id: string, data: DocumentData): Conversation {
  const participants = Array.isArray(data.participants)
    ? ([String(data.participants[0] || ''), String(data.participants[1] || '')] as [
        string,
        string,
      ])
    : (['', ''] as [string, string]);

  return {
    id,
    participants,
    createdAt: data.createdAt ?? null,
    updatedAt: data.updatedAt ?? null,
    lastMessage: typeof data.lastMessage === 'string' ? data.lastMessage : '',
    lastMessageAt: data.lastMessageAt ?? null,
    lastMessageSenderId:
      typeof data.lastMessageSenderId === 'string' ? data.lastMessageSenderId : '',
    unreadFor: typeof data.unreadFor === 'string' ? data.unreadFor : '',
    deliveredAt: mapTimestampMap(data.deliveredAt),
    lastReadAt: mapTimestampMap(data.lastReadAt),
    typingAt: mapTimestampMap(data.typingAt),
    pinnedMessage: mapPinnedMessage(data.pinnedMessage),
    deletedAt: mapTimestampMap(data.deletedAt),
  };
}

export async function getConversationById(conversationId: string): Promise<Conversation | null> {
  const path = `conversations/${conversationId}`;
  try {
    const snap = await getDoc(doc(requireDb(), 'conversations', conversationId));
    if (!snap.exists()) return null;
    return mapConversation(snap.id, snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function getOrCreateConversation(
  currentUid: string,
  partnerUid: string,
): Promise<string> {
  if (!currentUid || !partnerUid) {
    throw new Error('Missing participant identity.');
  }
  if (currentUid === partnerUid) {
    throw new Error('CANNOT_CHAT_SELF');
  }

  const conversationId = buildConversationId(currentUid, partnerUid);
  const convRef = doc(requireDb(), 'conversations', conversationId);
  const path = `conversations/${conversationId}`;

  try {
    const existingSnap = await getDoc(convRef);
    if (existingSnap.exists()) {
      return conversationId;
    }
  } catch {
    // Firestore denies `get` on non-existent docs whose rules evaluate `resource.data`.
    // Fall through to safe create when the doc does not exist yet.
  }

  try {
    const participants = sortParticipants(currentUid, partnerUid);
    await setDoc(convRef, {
      participants,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastMessage: '',
      lastMessageAt: serverTimestamp(),
      lastMessageSenderId: '',
      unreadFor: '',
    });
    return conversationId;
  } catch (error) {
    // If another tab/user created it simultaneously, verify existence and open it
    try {
      const retrySnap = await getDoc(convRef);
      if (retrySnap.exists()) {
        return conversationId;
      }
    } catch {
      // Ignore retry error and throw original
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function markConversationDelivered(
  conversationId: string,
  currentUid: string,
): Promise<void> {
  if (!conversationId || !currentUid) return;
  const convRef = doc(requireDb(), 'conversations', conversationId);
  try {
    await updateDoc(convRef, {
      [`deliveredAt.${currentUid}`]: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Best-effort delivery acknowledgement; ignore benign races
  }
}

export async function markConversationRead(
  conversationId: string,
  currentUid: string,
  clearUnread = true,
): Promise<void> {
  if (!conversationId || !currentUid) return;
  const convRef = doc(requireDb(), 'conversations', conversationId);
  const payload: Record<string, unknown> = {
    [`deliveredAt.${currentUid}`]: serverTimestamp(),
    [`lastReadAt.${currentUid}`]: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (clearUnread) {
    payload.unreadFor = '';
  }
  try {
    await updateDoc(convRef, payload);
  } catch {
    // Ignore benign race if already marked read or no longer unread for this user
  }
}

export async function setConversationTyping(
  conversationId: string,
  currentUid: string,
  isTyping: boolean,
): Promise<void> {
  if (!conversationId || !currentUid) return;
  const convRef = doc(requireDb(), 'conversations', conversationId);
  try {
    await updateDoc(convRef, {
      [`typingAt.${currentUid}`]: isTyping ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Best-effort typing indicator; ignore transient races/offline states
  }
}

export async function pinConversationMessage(
  conversationId: string,
  currentUid: string,
  message: { id: string; senderId: string; text: string },
): Promise<void> {
  if (!conversationId || !currentUid || !message.id || !message.senderId) return;
  const cleanText = message.text.trim();
  if (!cleanText) return;
  const truncated =
    cleanText.length > MAX_PINNED_TEXT_LENGTH
      ? `${cleanText.slice(0, MAX_PINNED_TEXT_LENGTH - 3)}...`
      : cleanText;
  const path = `conversations/${conversationId}`;
  try {
    await updateDoc(doc(requireDb(), 'conversations', conversationId), {
      pinnedMessage: {
        messageId: message.id,
        senderId: message.senderId,
        text: truncated,
        pinnedBy: currentUid,
        pinnedAt: serverTimestamp(),
      },
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function unpinConversationMessage(conversationId: string): Promise<void> {
  if (!conversationId) return;
  const path = `conversations/${conversationId}`;
  try {
    await updateDoc(doc(requireDb(), 'conversations', conversationId), {
      pinnedMessage: null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteConversationForMe(
  conversationId: string,
  currentUid: string,
  clearUnread = false,
): Promise<void> {
  if (!conversationId || !currentUid) return;
  const path = `conversations/${conversationId}`;
  const payload: Record<string, unknown> = {
    [`deletedAt.${currentUid}`]: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (clearUnread) {
    payload.unreadFor = '';
  }
  try {
    await updateDoc(doc(requireDb(), 'conversations', conversationId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToUserConversations(
  uid: string,
  onData: (conversations: Conversation[]) => void,
  onError: (error: unknown) => void,
): Unsubscribe {
  const q = query(
    collection(requireDb(), 'conversations'),
    where('participants', 'array-contains', uid),
    limit(50),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => mapConversation(d.id, d.data()));
      // Sort client-side by most recent activity to avoid composite index dependency
      items.sort((a, b) => {
        const timeA = a.lastMessageAt?.toMillis?.() ?? a.updatedAt?.toMillis?.() ?? 0;
        const timeB = b.lastMessageAt?.toMillis?.() ?? b.updatedAt?.toMillis?.() ?? 0;
        return timeB - timeA;
      });
      onData(items);
    },
    (error) => {
      onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, 'conversations');
      } catch {
        // Logged via handleFirestoreError; surfaced to UI via onError callback
      }
    },
  );
}

export function subscribeToConversation(
  conversationId: string,
  onData: (conversation: Conversation | null) => void,
  onError: (error: unknown) => void,
): Unsubscribe {
  const convRef = doc(requireDb(), 'conversations', conversationId);
  return onSnapshot(
    convRef,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(mapConversation(snap.id, snap.data()));
    },
    (error) => {
      onError(error);
    },
  );
}
