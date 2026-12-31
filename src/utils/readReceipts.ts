import type { Timestamp } from 'firebase/firestore';
import type { ChatMessage, Conversation, ReceiptStatus } from '../types/ping';

export function timestampToMillis(value: Timestamp | null | undefined): number | null {
  if (!value || typeof value.toMillis !== 'function') return null;
  return value.toMillis();
}

/**
 * Computes the delivery/read receipt state of an outgoing message using
 * Firestore server watermark timestamps on the parent conversation document.
 */
export function getMessageReceiptStatus(
  message: Pick<ChatMessage, 'status' | 'createdAt'>,
  conversation: Conversation | null,
  partnerUid: string,
): ReceiptStatus {
  if (message.status === 'sending') return 'sending';
  if (message.status === 'failed') return 'failed';

  const msgMs = timestampToMillis(message.createdAt);
  if (!msgMs || !conversation || !partnerUid) return 'sent';

  const partnerReadMs = timestampToMillis(conversation.lastReadAt?.[partnerUid]);
  if (partnerReadMs !== null && partnerReadMs >= msgMs) {
    return 'seen';
  }

  const partnerDeliveredMs = timestampToMillis(conversation.deliveredAt?.[partnerUid]);
  if (partnerDeliveredMs !== null && partnerDeliveredMs >= msgMs) {
    return 'delivered';
  }

  return 'sent';
}

/**
 * Computes the receipt state for the conversation preview snippet when the
 * signed-in user sent the latest message.
 */
export function getConversationLastReceiptStatus(
  conversation: Conversation,
  currentUid: string,
  partnerUid: string,
): ReceiptStatus | null {
  if (!conversation.lastMessage || conversation.lastMessageSenderId !== currentUid) {
    return null;
  }

  const lastMsgMs = timestampToMillis(conversation.lastMessageAt);
  if (!lastMsgMs || !partnerUid) return 'sent';

  const partnerReadMs = timestampToMillis(conversation.lastReadAt?.[partnerUid]);
  if (partnerReadMs !== null && partnerReadMs >= lastMsgMs) {
    return 'seen';
  }

  const partnerDeliveredMs = timestampToMillis(conversation.deliveredAt?.[partnerUid]);
  if (partnerDeliveredMs !== null && partnerDeliveredMs >= lastMsgMs) {
    return 'delivered';
  }

  return 'sent';
}
