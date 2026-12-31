import { UserPlus } from 'lucide-react';
import { ChatListItem } from './ChatListItem';
import { EmptyState } from './EmptyState';
import { ErrorMessage } from './ErrorMessage';
import type { ConversationWithPartner } from '../types/ping';

interface ChatListProps {
  chats: ConversationWithPartner[];
  loading: boolean;
  error: string | null;
  activeConversationId?: string;
  onSelectChat: (conversationId: string) => void;
  onLongPressChat?: (item: ConversationWithPartner) => void;
  onFindFriends: () => void;
}

export function ChatList({
  chats,
  loading,
  error,
  activeConversationId,
  onSelectChat,
  onLongPressChat,
  onFindFriends,
}: ChatListProps) {
  if (error) {
    return <ErrorMessage message={error} />;
  }

  if (loading) {
    return (
      <div className="space-y-3" aria-label="Loading conversations">
        {[1, 2, 3].map((row) => (
          <div
            key={row}
            className="h-[76px] rounded-[20px] bg-white border border-[#f1f0f6] px-3.5 py-3 flex items-center gap-3.5 animate-pulse"
          >
            <div className="w-[50px] h-[50px] rounded-full bg-[#efedf6] shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-3.5 w-28 rounded-full bg-[#efedf6]" />
              <div className="h-3 w-44 rounded-full bg-[#f5f3fa]" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (chats.length === 0) {
    return (
      <div className="rounded-[22px] bg-white/80 border border-[#efedf6] ping-card-shadow">
        <EmptyState
          title="No conversations yet."
          description="Find someone on PING and start chatting."
          action={
            <button
              type="button"
              onClick={onFindFriends}
              className="h-11 px-5 rounded-full bg-[#0b0b0e] text-white text-[14px] font-semibold inline-flex items-center gap-2 hover:bg-[#1e1e26] active:scale-[0.98] transition-all cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Find Friends</span>
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {chats.map((item) => (
        <ChatListItem
          key={item.conversation.id}
          item={item}
          isActive={item.conversation.id === activeConversationId}
          onSelect={onSelectChat}
          onLongPress={onLongPressChat}
        />
      ))}
    </div>
  );
}
