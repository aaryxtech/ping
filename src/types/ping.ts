import type { Timestamp } from 'firebase/firestore';

export interface UserProfile {
  uid: string;
  username: string;
  usernameLower: string;
  displayName: string;
  photoURL: string;
  usePhoto: boolean;
  isActive: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type ReceiptStatus = 'sending' | 'sent' | 'delivered' | 'seen' | 'failed';

export interface PinnedMessage {
  messageId: string;
  senderId: string;
  text: string;
  pinnedBy: string;
  pinnedAt: Timestamp | null;
}

export interface Conversation {
  id: string;
  participants: [string, string];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
  lastMessage: string;
  lastMessageAt: Timestamp | null;
  lastMessageSenderId: string;
  unreadFor: string;
  deliveredAt?: Record<string, Timestamp | null>;
  lastReadAt?: Record<string, Timestamp | null>;
  typingAt?: Record<string, Timestamp | null>;
  pinnedMessage?: PinnedMessage | null;
  deletedAt?: Record<string, Timestamp | null>;
}

export type MessageDeliveryStatus = 'sending' | 'sent' | 'failed';

export interface MessageReplyPreview {
  messageId: string;
  senderId: string;
  text: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  text: string;
  type: 'text';
  status: MessageDeliveryStatus;
  createdAt: Timestamp | null;
  replyTo?: MessageReplyPreview | null;
  forwarded?: boolean;
  deletedFor?: Record<string, boolean>;
  deletedForEveryone?: boolean;
  deletedAt?: Timestamp | null;
  localCreatedAtMs?: number;
  errorMessage?: string;
}

export type PresenceStatus = 'online' | 'offline' | 'unknown';

export interface PresenceState {
  state: PresenceStatus;
  lastChanged: number | null;
}

export interface ConversationWithPartner {
  conversation: Conversation;
  partner: UserProfile | null;
  partnerUid: string;
  isUnread: boolean;
  isLastFromSelf: boolean;
  lastMessageReceipt: ReceiptStatus | null;
}
