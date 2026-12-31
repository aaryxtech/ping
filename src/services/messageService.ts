import {
  collection,
  deleteField,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  updateDoc,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { requireDb, handleFirestoreError, OperationType } from './firebase';
import { triggerMessagePushNotification } from './notificationService';
import type { ChatMessage, MessageReplyPreview } from '../types/ping';

export const MESSAGES_PAGE_SIZE = 30;
export const MAX_MESSAGE_LENGTH = 2000;
export const MAX_REPLY_PREVIEW_LENGTH = 160;

function mapReplyTo(raw: unknown): MessageReplyPreview | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const messageId = typeof obj.messageId === 'string' ? obj.messageId.trim() : '';
  const senderId = typeof obj.senderId === 'string' ? obj.senderId.trim() : '';
  const text = typeof obj.text === 'string' ? obj.text.trim() : '';
  if (!messageId || !senderId || !text) return null;
  return { messageId, senderId, text };
}

function mapDeletedFor(raw: unknown): Record<string, boolean> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v === true) result[k] = true;
  }
  return result;
}

function mapMessage(id: string, data: DocumentData): ChatMessage {
  return {
    id,
    senderId: String(data.senderId || ''),
    text: String(data.text || ''),
    type: 'text',
    status: 'sent',
    createdAt: data.createdAt ?? null,
    replyTo: mapReplyTo(data.replyTo),
    forwarded: data.forwarded === true,
    deletedFor: mapDeletedFor(data.deletedFor),
    deletedForEveryone: data.deletedForEveryone === true,
    deletedAt: data.deletedAt ?? null,
  };
}

export async function sendMessage(
  conversationId: string,
  senderId: string,
  partnerUid: string,
  rawText: string,
  clientMessageId?: string,
  replyTo?: MessageReplyPreview | null,
  options?: { forwarded?: boolean },
): Promise<string> {
  const text = rawText.trim();
  if (!text) {
    throw new Error('Message cannot be empty.');
  }
  if (text.length > MAX_MESSAGE_LENGTH) {
    throw new Error(`Message must be ${MAX_MESSAGE_LENGTH} characters or fewer.`);
  }
  if (!partnerUid || partnerUid === senderId) {
    throw new Error('Invalid conversation recipient.');
  }

  const messagesCol = collection(requireDb(), 'conversations', conversationId, 'messages');
  const messageRef = clientMessageId ? doc(messagesCol, clientMessageId) : doc(messagesCol);
  const convRef = doc(requireDb(), 'conversations', conversationId);
  const preview = text.length > 140 ? `${text.slice(0, 137)}...` : text;

  const messagePayload: Record<string, unknown> = {
    senderId,
    text,
    type: 'text',
    status: 'sent',
    createdAt: serverTimestamp(),
  };

  if (options?.forwarded === true) {
    messagePayload.forwarded = true;
  }

  if (replyTo && replyTo.messageId && replyTo.senderId && replyTo.text.trim()) {
    const cleanReply = replyTo.text.trim();
    messagePayload.replyTo = {
      messageId: replyTo.messageId,
      senderId: replyTo.senderId,
      text:
        cleanReply.length > MAX_REPLY_PREVIEW_LENGTH
          ? `${cleanReply.slice(0, MAX_REPLY_PREVIEW_LENGTH - 3)}...`
          : cleanReply,
    };
  }

  try {
    const batch = writeBatch(requireDb());
    batch.set(messageRef, messagePayload);
    batch.update(convRef, {
      lastMessage: preview,
      lastMessageAt: serverTimestamp(),
      lastMessageSenderId: senderId,
      unreadFor: partnerUid,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    void triggerMessagePushNotification(conversationId, messageRef.id);
    return messageRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${conversationId}/messages`);
  }
}

export async function forwardMessageToConversation(
  conversationId: string,
  senderId: string,
  partnerUid: string,
  text: string,
): Promise<string> {
  return sendMessage(conversationId, senderId, partnerUid, text, undefined, null, {
    forwarded: true,
  });
}

export function subscribeToLatestMessages(
  conversationId: string,
  onData: (messages: ChatMessage[], oldestDoc: QueryDocumentSnapshot | null, hasMore: boolean) => void,
  onError: (error: unknown) => void,
): Unsubscribe {
  const q = query(
    collection(requireDb(), 'conversations', conversationId, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(MESSAGES_PAGE_SIZE),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => mapMessage(d.id, d.data())).reverse();
      const oldestDoc = snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null;
      const hasMore = snapshot.docs.length === MESSAGES_PAGE_SIZE;
      onData(items, oldestDoc, hasMore);
    },
    (error) => {
      onError(error);
    },
  );
}

export async function loadOlderMessages(
  conversationId: string,
  cursorDoc: QueryDocumentSnapshot,
): Promise<{
  messages: ChatMessage[];
  oldestDoc: QueryDocumentSnapshot | null;
  hasMore: boolean;
}> {
  const path = `conversations/${conversationId}/messages`;
  try {
    const q = query(
      collection(requireDb(), 'conversations', conversationId, 'messages'),
      orderBy('createdAt', 'desc'),
      startAfter(cursorDoc),
      limit(MESSAGES_PAGE_SIZE),
    );
    const snapshot = await getDocs(q);
    const messages = snapshot.docs.map((d) => mapMessage(d.id, d.data())).reverse();
    const oldestDoc = snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null;
    return {
      messages,
      oldestDoc,
      hasMore: snapshot.docs.length === MESSAGES_PAGE_SIZE,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteMessageForMe(
  conversationId: string,
  messageId: string,
  currentUid: string,
): Promise<void> {
  if (!conversationId || !messageId || !currentUid) return;
  const path = `conversations/${conversationId}/messages/${messageId}`;
  try {
    await updateDoc(doc(requireDb(), 'conversations', conversationId, 'messages', messageId), {
      [`deletedFor.${currentUid}`]: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMessageForEveryone(
  conversationId: string,
  messageId: string,
  updateConversationPreview = false,
): Promise<void> {
  if (!conversationId || !messageId) return;
  const path = `conversations/${conversationId}/messages/${messageId}`;
  const db = requireDb();
  const msgRef = doc(db, 'conversations', conversationId, 'messages', messageId);

  try {
    if (updateConversationPreview) {
      const batch = writeBatch(db);
      batch.update(msgRef, {
        deletedForEveryone: true,
        deletedAt: serverTimestamp(),
        text: '',
        replyTo: deleteField(),
      });
      batch.update(doc(db, 'conversations', conversationId), {
        lastMessage: 'This message was deleted',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } else {
      await updateDoc(msgRef, {
        deletedForEveryone: true,
        deletedAt: serverTimestamp(),
        text: '',
        replyTo: deleteField(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
