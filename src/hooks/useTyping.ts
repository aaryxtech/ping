import { useCallback, useEffect, useRef, useState } from 'react';
import { setConversationTyping } from '../services/chatService';
import { timestampToMillis } from '../utils/readReceipts';
import type { Conversation } from '../types/ping';

const TYPING_HEARTBEAT_MS = 3800;
const TYPING_STOP_DEBOUNCE_MS = 2200;
const TYPING_STALE_MS = 6500;

/**
 * Throttled typing publisher using Firestore server timestamps.
 * Minimizes Spark-plan writes while keeping partner indicators responsive.
 */
export function useTypingPublisher(conversationId: string | undefined, currentUid: string | undefined) {
  const isTypingRef = useRef(false);
  const lastWriteMsRef = useRef(0);
  const stopTimerRef = useRef<number | null>(null);

  const clearStopTimer = useCallback(() => {
    if (stopTimerRef.current !== null) {
      window.clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
    }
  }, []);

  const stopTyping = useCallback(
    (forceServerClear = true) => {
      clearStopTimer();
      const wasTyping = isTypingRef.current;
      isTypingRef.current = false;
      lastWriteMsRef.current = 0;
      if (forceServerClear && wasTyping && conversationId && currentUid) {
        void setConversationTyping(conversationId, currentUid, false);
      }
    },
    [clearStopTimer, conversationId, currentUid],
  );

  const notifyTyping = useCallback(
    (hasText: boolean) => {
      if (!conversationId || !currentUid) return;

      if (!hasText) {
        stopTyping(true);
        return;
      }

      const now = Date.now();
      if (!isTypingRef.current || now - lastWriteMsRef.current >= TYPING_HEARTBEAT_MS) {
        isTypingRef.current = true;
        lastWriteMsRef.current = now;
        void setConversationTyping(conversationId, currentUid, true);
      }

      clearStopTimer();
      stopTimerRef.current = window.setTimeout(() => {
        stopTyping(true);
      }, TYPING_STOP_DEBOUNCE_MS);
    },
    [clearStopTimer, conversationId, currentUid, stopTyping],
  );

  // Clear typing status on conversation switch, tab hide, or unmount
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        stopTyping(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stopTyping(true);
    };
  }, [stopTyping]);

  return { notifyTyping, stopTyping };
}

/**
 * Reactive partner typing detector backed by Firestore server timestamps.
 * Automatically clears when stale or right after the partner sends a message.
 */
export function usePartnerTyping(
  conversation: Conversation | null,
  partnerUid: string,
): boolean {
  const [nowMs, setNowMs] = useState(() => Date.now());

  const partnerTypingMs = partnerUid
    ? timestampToMillis(conversation?.typingAt?.[partnerUid])
    : null;
  const lastMessageAtMs = timestampToMillis(conversation?.lastMessageAt);
  const partnerJustSent = Boolean(
    partnerUid &&
      conversation?.lastMessageSenderId === partnerUid &&
      partnerTypingMs !== null &&
      lastMessageAtMs !== null &&
      lastMessageAtMs >= partnerTypingMs,
  );

  const isFresh =
    partnerTypingMs !== null && !partnerJustSent && nowMs - partnerTypingMs < TYPING_STALE_MS;

  useEffect(() => {
    if (partnerTypingMs === null || partnerJustSent) return;
    const remainingMs = TYPING_STALE_MS - (Date.now() - partnerTypingMs);
    if (remainingMs <= 0) return;

    const timer = window.setTimeout(() => {
      setNowMs(Date.now());
    }, remainingMs + 100);

    return () => window.clearTimeout(timer);
  }, [partnerTypingMs, partnerJustSent]);

  useEffect(() => {
    if (partnerTypingMs !== null && !partnerJustSent) {
      setNowMs(Date.now());
    }
  }, [partnerTypingMs, partnerJustSent]);

  return isFresh;
}
