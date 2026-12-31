import { useEffect, useMemo, useState } from 'react';
import { Check, Forward, Loader2, Search, Send, X } from 'lucide-react';
import { UserAvatar } from './UserAvatar';
import { ErrorMessage } from './ErrorMessage';
import { useChats } from '../hooks/useChats';
import { getOrCreateConversation } from '../services/chatService';
import { forwardMessageToConversation } from '../services/messageService';
import { searchUsersByUsername } from '../services/userService';
import { getReadableErrorMessage } from '../services/firebase';
import type { UserProfile } from '../types/ping';

export interface ForwardTarget {
  partnerUid: string;
  conversationId?: string;
  name: string;
  username: string;
  photoURL?: string;
  usePhoto?: boolean;
  isCurrentChat?: boolean;
}

export interface ForwardResult {
  count: number;
  singleTarget?: { conversationId: string; name: string };
}

interface ForwardModalProps {
  open: boolean;
  messageText: string;
  currentUid: string;
  currentConversationId?: string;
  onClose: () => void;
  onForwarded: (result: ForwardResult) => void;
}

export function ForwardModal({
  open,
  messageText,
  currentUid,
  currentConversationId,
  onClose,
  onForwarded,
}: ForwardModalProps) {
  const { chats, loading: chatsLoading } = useChats(open ? currentUid : undefined);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<UserProfile[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedMap, setSelectedMap] = useState<Map<string, ForwardTarget>>(new Map());
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setSearchQuery('');
      setSearchResults([]);
      setSearching(false);
      setSelectedMap(new Map());
      setSending(false);
      setError(null);
    }
  }, [open]);

  // Debounced username search for forwarding to people outside existing chats
  useEffect(() => {
    if (!open) return;
    const trimmed = searchQuery.trim().replace(/^@+/, '');
    if (trimmed.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(() => {
      void searchUsersByUsername(trimmed, currentUid)
        .then((users) => {
          if (!cancelled) {
            setSearchResults(users);
            setSearching(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setSearchResults([]);
            setSearching(false);
          }
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, searchQuery, currentUid]);

  const existingTargets = useMemo<ForwardTarget[]>(() => {
    const items = chats
      .filter((c) => c.partnerUid && c.partnerUid !== currentUid)
      .map<ForwardTarget>((c) => ({
        partnerUid: c.partnerUid,
        conversationId: c.conversation.id,
        name: c.partner?.displayName || c.partner?.username || 'PING user',
        username: c.partner?.username || '',
        photoURL: c.partner?.photoURL,
        usePhoto: c.partner?.usePhoto ?? true,
        isCurrentChat: Boolean(currentConversationId && c.conversation.id === currentConversationId),
      }));

    // Prioritize other chats before the current conversation
    items.sort((a, b) => Number(Boolean(a.isCurrentChat)) - Number(Boolean(b.isCurrentChat)));
    return items;
  }, [chats, currentUid, currentConversationId]);

  const filteredExisting = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^@+/, '');
    if (!q) return existingTargets;
    return existingTargets.filter(
      (t) => t.name.toLowerCase().includes(q) || t.username.toLowerCase().includes(q),
    );
  }, [existingTargets, searchQuery]);

  const extraUsers = useMemo<ForwardTarget[]>(() => {
    const existingUids = new Set(existingTargets.map((t) => t.partnerUid));
    return searchResults
      .filter((u) => !existingUids.has(u.uid) && u.uid !== currentUid)
      .map((u) => ({
        partnerUid: u.uid,
        name: u.displayName || u.username,
        username: u.username,
        photoURL: u.photoURL,
        usePhoto: u.usePhoto,
      }));
  }, [existingTargets, searchResults, currentUid]);

  const toggleTarget = (target: ForwardTarget) => {
    setError(null);
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (next.has(target.partnerUid)) {
        next.delete(target.partnerUid);
      } else {
        next.set(target.partnerUid, target);
      }
      return next;
    });
  };

  const handleConfirmForward = async () => {
    if (selectedMap.size === 0 || sending) return;
    setSending(true);
    setError(null);

    const targets = Array.from(selectedMap.values());
    let successCount = 0;
    let firstTarget: { conversationId: string; name: string } | undefined;

    try {
      for (const target of targets) {
        const convId =
          target.conversationId || (await getOrCreateConversation(currentUid, target.partnerUid));
        await forwardMessageToConversation(convId, currentUid, target.partnerUid, messageText);
        successCount += 1;
        if (!firstTarget && convId !== currentConversationId) {
          firstTarget = { conversationId: convId, name: target.name };
        }
      }

      onForwarded({
        count: successCount,
        singleTarget: targets.length === 1 ? firstTarget : undefined,
      });
    } catch (err) {
      if (successCount > 0) {
        setError(
          `Forwarded to ${successCount} of ${targets.length}. ${getReadableErrorMessage(
            err,
            'Could not send to everyone.',
          )}`,
        );
      } else {
        setError(getReadableErrorMessage(err, 'Could not forward this message.'));
      }
    } finally {
      setSending(false);
    }
  };

  if (!open) return null;

  const selectedCount = selectedMap.size;

  const renderTargetRow = (target: ForwardTarget) => {
    const isSelected = selectedMap.has(target.partnerUid);
    return (
      <button
        key={target.partnerUid}
        type="button"
        onClick={() => toggleTarget(target)}
        disabled={sending}
        className={`w-full px-3 py-2.5 rounded-[18px] flex items-center gap-3 text-left transition-colors cursor-pointer disabled:opacity-60 ${
          isSelected ? 'bg-[#f1ecfc]' : 'hover:bg-[#f7f6fb]'
        }`}
      >
        <UserAvatar
          name={target.name}
          seed={target.username.toLowerCase() || target.partnerUid}
          photoURL={target.photoURL}
          usePhoto={target.usePhoto ?? true}
          size="sm"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="truncate text-[14.5px] font-semibold text-[#111116]">
              {target.name}
            </span>
            {target.isCurrentChat && (
              <span className="shrink-0 text-[11px] font-medium text-[#767682]">
                (This chat)
              </span>
            )}
          </div>
          {target.username && (
            <p className="truncate text-[12.5px] text-[#6a6a76]">@{target.username}</p>
          )}
        </div>
        <span
          aria-hidden="true"
          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
            isSelected
              ? 'bg-[#4328c8] text-white'
              : 'border-2 border-[#d4d1e2] bg-white'
          }`}
        >
          {isSelected && <Check className="w-3.5 h-3.5" strokeWidth={2.8} />}
        </span>
      </button>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="forward-modal-title"
      onClick={() => {
        if (!sending) onClose();
      }}
      className="fixed inset-0 z-50 bg-[#0b0b0f]/35 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-5 ping-enter-fast"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[420px] max-h-[85dvh] rounded-t-[28px] sm:rounded-[28px] bg-white border border-[#efedf6] shadow-[0_20px_50px_-14px_rgba(17,16,40,0.28)] flex flex-col overflow-hidden ping-page-in"
      >
        {/* Header */}
        <div className="shrink-0 px-5 pt-5 pb-3.5 border-b border-[#f0eef6] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#f2effa] text-[#4328c8] flex items-center justify-center shrink-0">
              <Forward className="w-4.5 h-4.5" />
            </span>
            <h2
              id="forward-modal-title"
              className="text-[18px] font-bold tracking-[-0.02em] text-[#0b0b0f] truncate"
            >
              Forward message
            </h2>
          </div>
          <button
            type="button"
            disabled={sending}
            onClick={onClose}
            aria-label="Close forward dialog"
            className="w-9 h-9 rounded-full flex items-center justify-center text-[#5e5e6a] hover:bg-[#f2effa] cursor-pointer disabled:opacity-50 ping-press"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Message preview */}
        <div className="shrink-0 px-5 pt-3">
          <div className="px-3.5 py-2 rounded-[14px] bg-[#f6f4fb] border-l-[3px] border-[#4328c8] text-[13px] text-[#3f3f4a] line-clamp-2 break-words">
            {messageText}
          </div>
        </div>

        {/* Search */}
        <div className="shrink-0 px-5 pt-3 pb-2">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-[#807f8d] absolute left-3.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats or @username"
              className="w-full h-10 pl-10 pr-9 rounded-full bg-[#f4f3f9] border border-transparent focus:border-[#c8baf0] focus:bg-white text-[14px] text-[#111116] placeholder:text-[#807f8d] outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 w-6 h-6 rounded-full flex items-center justify-center text-[#6e6d7a] hover:bg-[#e7e4f2] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="shrink-0 px-5 pb-2">
            <ErrorMessage message={error} />
          </div>
        )}

        {/* Recipient list */}
        <div className="flex-1 min-h-0 overflow-y-auto ping-scroll px-3 py-1.5">
          {chatsLoading && filteredExisting.length === 0 && (
            <div className="py-10 flex items-center justify-center gap-2 text-sm text-[#63636e]">
              <Loader2 className="w-4 h-4 animate-spin text-[#4328c8]" />
              <span>Loading chats...</span>
            </div>
          )}

          {!chatsLoading && filteredExisting.length === 0 && extraUsers.length === 0 && !searching && (
            <div className="py-10 px-4 text-center">
              <p className="text-[14.5px] font-semibold text-[#111116]">No chats found</p>
              <p className="mt-1 text-[13px] text-[#63636e]">
                {searchQuery.trim()
                  ? 'Try another name or @username.'
                  : 'Search a @username above to send to anyone on PING.'}
              </p>
            </div>
          )}

          {filteredExisting.length > 0 && (
            <div className="space-y-0.5">
              <p className="px-3 pt-1 pb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#807f8d]">
                Recent chats
              </p>
              {filteredExisting.map(renderTargetRow)}
            </div>
          )}

          {searching && (
            <div className="py-4 flex items-center justify-center gap-2 text-[13px] text-[#63636e]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4328c8]" />
              <span>Searching users...</span>
            </div>
          )}

          {extraUsers.length > 0 && (
            <div className="space-y-0.5 mt-3">
              <p className="px-3 pt-1 pb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#807f8d]">
                More on PING
              </p>
              {extraUsers.map(renderTargetRow)}
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="shrink-0 px-5 pt-3 pb-[max(16px,env(safe-area-inset-bottom))] border-t border-[#f0eef6] flex items-center gap-2.5">
          <button
            type="button"
            disabled={sending}
            onClick={onClose}
            className="h-11 px-5 rounded-full bg-white hover:bg-[#f6f5fa] border border-[#e7e5f0] text-[#111116] text-[14px] font-semibold cursor-pointer disabled:opacity-60 ping-press"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={selectedCount === 0 || sending}
            onClick={() => void handleConfirmForward()}
            className="h-11 flex-1 rounded-full bg-[#0b0b0e] hover:bg-[#1e1c38] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ping-press"
          >
            {sending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Forwarding...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>
                  {selectedCount === 0
                    ? 'Select a chat'
                    : selectedCount === 1
                      ? 'Forward to 1 chat'
                      : `Forward to ${selectedCount} chats`}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
