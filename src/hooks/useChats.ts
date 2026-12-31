import { useEffect, useRef, useState } from 'react';
import { subscribeToUserConversations } from '../services/chatService';
import { getUserProfile } from '../services/userService';
import { getPartnerUid } from '../utils/conversationId';
import type { Conversation, ConversationWithPartner, UserProfile } from '../types/ping';

export function useChats(uid: string | undefined) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [partners, setPartners] = useState<Record<string, UserProfile>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const fetchingRef = useRef<Set<string>>(new Set());

  useEffect(() => {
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
          if (!partnerUid || fetchingRef.current.has(partnerUid)) continue;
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

  const items: ConversationWithPartner[] = conversations.map((conversation) => {
    const partnerUid = uid ? getPartnerUid(conversation.participants, uid) : '';
    return {
      conversation,
      partner: partnerUid ? partners[partnerUid] ?? null : null,
      partnerUid,
      isUnread: Boolean(uid && conversation.unreadFor === uid),
    };
  });

  return { chats: items, loading, error };
}
