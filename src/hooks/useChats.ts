import { useEffect, useRef, useState } from 'react';
import { markConversationDelivered, subscribeToUserConversations } from '../services/chatService';
import { getUserProfile } from '../services/userService';
import { getPartnerUid } from '../utils/conversationId';
import { getConversationLastReceiptStatus, timestampToMillis } from '../utils/readReceipts';
import type { Conversation, ConversationWithPartner, UserProfile } from '../types/ping';

export function useChats(uid: string | undefined) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [partners, setPartners] = useState<Record<string, UserProfile>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const fetchingRef = useRef<Set<string>>(new Set());
  const deliveredSentRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    deliveredSentRef.current.clear();

    if (!uid) {
      setConversations([]);
      setPartners({});
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    const unsubscribe = subscribeToUserConversations(
      uid,
      (items) => {
        setConversations(items);
        setLoading(false);
        setError(null);

        for (const conv of items) {
          const partnerUid = getPartnerUid(conv.participants, uid);
          if (partnerUid && !fetchingRef.current.has(partnerUid)) {
            fetchingRef.current.add(partnerUid);
            void getUserProfile(partnerUid)
              .then((profile) => {
                if (profile) {
                  setPartners((prev) => ({ ...prev, [partnerUid]: profile }));
                }
              })
              .catch(() => {
                fetchingRef.current.delete(partnerUid);
              });
          }

          // Mark newly received partner messages as delivered once per server timestamp
          if (conv.lastMessage && conv.lastMessageSenderId && conv.lastMessageSenderId !== uid) {
            const lastMsgMs = timestampToMillis(conv.lastMessageAt);
            const myDeliveredMs = timestampToMillis(conv.deliveredAt?.[uid]) ?? 0;
            const lastSentMs = deliveredSentRef.current.get(conv.id) ?? 0;
            if (lastMsgMs && lastMsgMs > myDeliveredMs && lastMsgMs > lastSentMs) {
              deliveredSentRef.current.set(conv.id, lastMsgMs);
              void markConversationDelivered(conv.id, uid);
            }
          }
        }
      },
      () => {
        setError('Unable to load your conversations right now.');
        setLoading(false);
      },
    );

    return () => {
      unsubscribe();
    };
  }, [uid]);

  const visibleConversations = uid
    ? conversations.filter((conv) => {
        const myDeletedMs = timestampToMillis(conv.deletedAt?.[uid]);
        if (myDeletedMs === null) return true;
        const lastActivityMs =
          timestampToMillis(conv.lastMessageAt) ?? timestampToMillis(conv.createdAt) ?? 0;
        return lastActivityMs > myDeletedMs;
      })
    : conversations;

  const items: ConversationWithPartner[] = visibleConversations.map((conversation) => {
    const partnerUid = uid ? getPartnerUid(conversation.participants, uid) : '';
    const isLastFromSelf = Boolean(
      uid && conversation.lastMessage && conversation.lastMessageSenderId === uid,
    );
    return {
      conversation,
      partner: partnerUid ? partners[partnerUid] ?? null : null,
      partnerUid,
      isUnread: Boolean(uid && conversation.unreadFor === uid),
      isLastFromSelf,
      lastMessageReceipt: uid
        ? getConversationLastReceiptStatus(conversation, uid, partnerUid)
        : null,
    };
  });

  return { chats: items, loading, error };
}
