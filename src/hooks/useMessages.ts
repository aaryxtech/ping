import { useCallback, useEffect, useRef, useState } from 'react';
import type { QueryDocumentSnapshot } from 'firebase/firestore';
import {
  deleteMessageForEveryone as deleteForEveryoneOnServer,
  deleteMessageForMe as deleteForMeOnServer,
  loadOlderMessages,
  sendMessage as sendMessageToServer,
  subscribeToLatestMessages,
} from '../services/messageService';
import { getReadableErrorMessage } from '../services/firebase';
import type { ChatMessage, MessageReplyPreview } from '../types/ping';

function generateLocalId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 24);
  }
  return `m_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function mergeMessages(
  older: ChatMessage[],
  live: ChatMessage[],
  pending: ChatMessage[],
): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();

  for (const m of older) {
    byId.set(m.id, m);
  }
  for (const m of live) {
    byId.set(m.id, m);
  }
  for (const m of pending) {
    if (!byId.has(m.id)) {
      byId.set(m.id, m);
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    const aMs = a.createdAt?.toMillis?.() ?? a.localCreatedAtMs ?? Number.MAX_SAFE_INTEGER;
    const bMs = b.createdAt?.toMillis?.() ?? b.localCreatedAtMs ?? Number.MAX_SAFE_INTEGER;
    if (aMs !== bMs) return aMs - bMs;
    return a.id.localeCompare(b.id);
  });
}

export function useMessages(
  conversationId: string | undefined,
  currentUid: string | undefined,
  clearedBeforeMs: number | null = null,
) {
  const [liveMessages, setLiveMessages] = useState<ChatMessage[]>([]);
  const [olderMessages, setOlderMessages] = useState<ChatMessage[]>([]);
  const [pendingMessages, setPendingMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const oldestLiveCursorRef = useRef<QueryDocumentSnapshot | null>(null);
  const oldestOlderCursorRef = useRef<QueryDocumentSnapshot | null>(null);

  useEffect(() => {
    setLiveMessages([]);
    setOlderMessages([]);
    setPendingMessages([]);
    setHasMore(false);
    setError(null);
    oldestLiveCursorRef.current = null;
    oldestOlderCursorRef.current = null;

    if (!conversationId || !currentUid) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubscribe = subscribeToLatestMessages(
      conversationId,
      (items, oldestDoc, more) => {
        setLiveMessages(items);
        if (!oldestOlderCursorRef.current) {
          oldestLiveCursorRef.current = oldestDoc;
          setHasMore(more);
        }
        // Reconcile optimistic pending messages that are now persisted in Firestore
        const serverIds = new Set(items.map((m) => m.id));
        setPendingMessages((prev) => prev.filter((m) => !serverIds.has(m.id)));
        setLoading(false);
        setError(null);
      },
      (err) => {
        setError(getReadableErrorMessage(err, 'Could not load messages for this conversation.'));
        setLoading(false);
      },
    );

    return () => {
      unsubscribe();
    };
  }, [conversationId, currentUid]);

  const loadMore = useCallback(async () => {
    if (!conversationId || loadingMore || !hasMore) return;
    const cursor = oldestOlderCursorRef.current || oldestLiveCursorRef.current;
    if (!cursor) return;

    setLoadingMore(true);
    try {
      const result = await loadOlderMessages(conversationId, cursor);
      if (result.oldestDoc) {
        oldestOlderCursorRef.current = result.oldestDoc;
      }
      setHasMore(result.hasMore);
      setOlderMessages((prev) => {
        const map = new Map<string, ChatMessage>();
        for (const m of result.messages) map.set(m.id, m);
        for (const m of prev) map.set(m.id, m);
        return Array.from(map.values());
      });
    } catch (err) {
      setError(getReadableErrorMessage(err, 'Failed to load earlier messages.'));
    } finally {
      setLoadingMore(false);
    }
  }, [conversationId, loadingMore, hasMore]);

  const send = useCallback(
    async (partnerUid: string, rawText: string, replyTo?: MessageReplyPreview | null) => {
      if (!conversationId || !currentUid) return;
      const text = rawText.trim();
      if (!text) return;

      const tempId = generateLocalId();
      const optimistic: ChatMessage = {
        id: tempId,
        senderId: currentUid,
        text,
        type: 'text',
        status: 'sending',
        createdAt: null,
        replyTo: replyTo ?? null,
        localCreatedAtMs: Date.now(),
      };

      setPendingMessages((prev) => [...prev, optimistic]);
      setError(null);

      try {
        await sendMessageToServer(conversationId, currentUid, partnerUid, text, tempId, replyTo);
      } catch (err) {
        const msg = getReadableErrorMessage(err, 'Message failed to send.');
        setPendingMessages((prev) =>
          prev.map((m) => (m.id === tempId ? { ...m, status: 'failed', errorMessage: msg } : m)),
        );
      }
    },
    [conversationId, currentUid],
  );

  const retry = useCallback(
    async (messageId: string, partnerUid: string) => {
      if (!conversationId || !currentUid) return;
      const target = pendingMessages.find((m) => m.id === messageId);
      if (!target) return;

      setPendingMessages((prev) =>
        prev.map((m) =>
          m.id === messageId ? { ...m, status: 'sending', errorMessage: undefined } : m,
        ),
      );

      try {
        await sendMessageToServer(
          conversationId,
          currentUid,
          partnerUid,
          target.text,
          messageId,
          target.replyTo,
        );
      } catch (err) {
        const msg = getReadableErrorMessage(err, 'Message failed to send.');
        setPendingMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, status: 'failed', errorMessage: msg } : m)),
        );
      }
    },
    [conversationId, currentUid, pendingMessages],
  );

  const deleteForMe = useCallback(
    async (messageId: string) => {
      if (!conversationId || !currentUid) return;
      await deleteForMeOnServer(conversationId, messageId, currentUid);
    },
    [conversationId, currentUid],
  );

  const deleteForEveryone = useCallback(
    async (messageId: string, isLatestMessage: boolean) => {
      if (!conversationId || !currentUid) return;
      await deleteForEveryoneOnServer(conversationId, messageId, isLatestMessage);
    },
    [conversationId, currentUid],
  );

  const messages = mergeMessages(olderMessages, liveMessages, pendingMessages).filter((m) => {
    if (currentUid && m.deletedFor?.[currentUid]) return false;
    if (clearedBeforeMs !== null && m.createdAt) {
      const msgMs = m.createdAt.toMillis?.() ?? null;
      if (msgMs !== null && msgMs <= clearedBeforeMs) return false;
    }
    return true;
  });

  return {
    messages,
    loading,
    loadingMore,
    hasMore,
    error,
    loadMore,
    send,
    retry,
    deleteForMe,
    deleteForEveryone,
  };
}
