import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2, Reply, Trash2, X } from 'lucide-react';
import { ChatsSidebar } from './ChatsPage';
import { UserAvatar } from '../components/UserAvatar';
import { MessageBubble } from '../components/MessageBubble';
import { MessageComposer } from '../components/MessageComposer';
import { ErrorMessage } from '../components/ErrorMessage';
import { useAuth } from '../hooks/useAuth';
import { useMessages } from '../hooks/useMessages';
import { usePresence } from '../hooks/usePresence';
import { usePartnerTyping, useTypingPublisher } from '../hooks/useTyping';
import { markConversationRead, subscribeToConversation } from '../services/chatService';
import { getUserProfile } from '../services/userService';
import { getPartnerUid } from '../utils/conversationId';
import { formatLastSeen, formatMessageDateLabel, getMessageDateKey } from '../utils/dateFormatter';
import { getMessageReceiptStatus, timestampToMillis } from '../utils/readReceipts';
import { getReadableErrorMessage } from '../services/firebase';
import { MAX_REPLY_PREVIEW_LENGTH } from '../services/messageService';
import type { ChatMessage, Conversation, MessageReplyPreview, UserProfile } from '../types/ping';

export function ChatPage() {
  const { conversationId } = useParams<{ conversationId: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [partner, setPartner] = useState<UserProfile | null>(null);
  const [convLoading, setConvLoading] = useState(true);
  const [convError, setConvError] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<MessageReplyPreview | null>(null);
  const [selectedMessage, setSelectedMessage] = useState<ChatMessage | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

  const partnerUid =
    conversation && user?.uid ? getPartnerUid(conversation.participants, user.uid) : '';
  const presence = usePresence(partnerUid || undefined, { live: true });
  const isPartnerTyping = usePartnerTyping(conversation, partnerUid);
  const { notifyTyping, stopTyping } = useTypingPublisher(conversationId, user?.uid);
  const {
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
  } = useMessages(conversationId, user?.uid);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const prevMessageCountRef = useRef(0);
  const isInitialScrollDoneRef = useRef(false);
  const readSentMarkerRef = useRef<string>('');
  const [isTabVisible, setIsTabVisible] = useState(() =>
    typeof document !== 'undefined' ? document.visibilityState === 'visible' : true,
  );

  useEffect(() => {
    const onVisibilityChange = () => {
      setIsTabVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  // Subscribe to conversation metadata
  useEffect(() => {
    setConversation(null);
    setPartner(null);
    setConvError(null);
    setReplyTo(null);
    setSelectedMessage(null);
    setDeleteModalOpen(false);
    setDeleteError(null);
    setHighlightedId(null);
    isInitialScrollDoneRef.current = false;
    prevMessageCountRef.current = 0;
    readSentMarkerRef.current = '';

    if (!conversationId || !user?.uid) {
      setConvLoading(false);
      return;
    }

    setConvLoading(true);
    const unsub = subscribeToConversation(
      conversationId,
      (conv) => {
        if (!conv) {
          setConvError('Conversation not found.');
          setConversation(null);
          setConvLoading(false);
          return;
        }
        if (!conv.participants.includes(user.uid)) {
          setConvError('You do not have access to this conversation.');
          setConversation(null);
          setConvLoading(false);
          return;
        }
        setConversation(conv);
        setConvError(null);
        setConvLoading(false);
      },
      (err) => {
        setConvError(getReadableErrorMessage(err, 'Unable to open this conversation.'));
        setConvLoading(false);
      },
    );

    return () => unsub();
  }, [conversationId, user?.uid]);

  // Fetch partner public profile
  useEffect(() => {
    if (!partnerUid) return;
    let active = true;
    void getUserProfile(partnerUid)
      .then((profile) => {
        if (active) setPartner(profile);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [partnerUid]);

  // Mark conversation read with Firestore server timestamp when actively viewing it
  useEffect(() => {
    if (!conversationId || !user?.uid || !conversation || !isTabVisible) return;

    const isUnreadForMe = conversation.unreadFor === user.uid;
    const isPartnerLast = Boolean(
      conversation.lastMessage &&
        conversation.lastMessageSenderId &&
        conversation.lastMessageSenderId !== user.uid,
    );
    const lastMsgMs = timestampToMillis(conversation.lastMessageAt) ?? 0;
    const myReadMs = timestampToMillis(conversation.lastReadAt?.[user.uid]) ?? 0;
    const needsReadTimestamp = isPartnerLast && lastMsgMs > myReadMs;

    if (!isUnreadForMe && !needsReadTimestamp) return;

    const marker = `${conversationId}:${lastMsgMs}:${isUnreadForMe ? 1 : 0}`;
    if (readSentMarkerRef.current === marker) return;
    readSentMarkerRef.current = marker;

    void markConversationRead(conversationId, user.uid, isUnreadForMe);
  }, [conversationId, user?.uid, conversation, isTabVisible]);

  // Smart auto-scroll to latest message
  useEffect(() => {
    if (loading || messages.length === 0) return;

    const container = scrollContainerRef.current;
    const isNewMessageAdded = messages.length > prevMessageCountRef.current;
    const lastMessage = messages[messages.length - 1];
    const isOwnLast = lastMessage?.senderId === user?.uid;

    if (!isInitialScrollDoneRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'auto' });
      isInitialScrollDoneRef.current = true;
    } else if (isNewMessageAdded) {
      const distanceFromBottom = container
        ? container.scrollHeight - container.scrollTop - container.clientHeight
        : 0;
      if (isOwnLast || distanceFromBottom < 180) {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      }
    }

    prevMessageCountRef.current = messages.length;
  }, [messages, loading, user?.uid]);

  const partnerName = partner?.displayName || partner?.username || 'PING user';
  const presenceText =
    presence.state === 'online'
      ? 'Online'
      : presence.state === 'offline'
        ? formatLastSeen(presence.lastChanged)
        : 'Status unknown';
  const partnerSubtitle = isPartnerTyping
    ? 'Typing...'
    : presence.state === 'online'
      ? 'Online'
      : partner?.username
        ? `@${partner.username} · ${presenceText}`
        : presenceText;

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const handleSelectReply = (message: ChatMessage) => {
    const snippet = message.text.trim();
    if (!snippet) return;
    setReplyTo({
      messageId: message.id,
      senderId: message.senderId,
      text:
        snippet.length > MAX_REPLY_PREVIEW_LENGTH
          ? `${snippet.slice(0, MAX_REPLY_PREVIEW_LENGTH - 3)}...`
          : snippet,
    });
  };

  const handleJumpToMessage = (messageId: string) => {
    const el = document.getElementById(`msg-${messageId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedId(messageId);
    if (highlightTimerRef.current) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedId((prev) => (prev === messageId ? null : prev));
    }, 1150);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (deleteModalOpen) {
        setDeleteModalOpen(false);
      } else if (selectedMessage) {
        setSelectedMessage(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleteModalOpen, selectedMessage]);

  const handleLongPressMessage = (message: ChatMessage) => {
    setDeleteError(null);
    setSelectedMessage(message);
  };

  const handleSelectToggle = (message: ChatMessage) => {
    setDeleteError(null);
    setSelectedMessage((prev) => (prev?.id === message.id ? null : message));
  };

  const handleDeleteForMe = async () => {
    if (!selectedMessage || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteForMe(selectedMessage.id);
      if (replyTo?.messageId === selectedMessage.id) {
        setReplyTo(null);
      }
      setDeleteModalOpen(false);
      setSelectedMessage(null);
    } catch (err) {
      setDeleteError(getReadableErrorMessage(err, 'Could not delete this message.'));
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteForEveryone = async () => {
    if (!selectedMessage || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    const latestMsg = messages[messages.length - 1];
    const isLatest = Boolean(latestMsg && latestMsg.id === selectedMessage.id);
    try {
      await deleteForEveryone(selectedMessage.id, isLatest);
      if (replyTo?.messageId === selectedMessage.id) {
        setReplyTo(null);
      }
      setDeleteModalOpen(false);
      setSelectedMessage(null);
    } catch (err) {
      setDeleteError(getReadableErrorMessage(err, 'Could not delete message for everyone.'));
    } finally {
      setDeleting(false);
    }
  };

  const handleSend = async (text: string) => {
    if (!partnerUid) return;
    stopTyping(false);
    const currentReply = replyTo;
    setReplyTo(null);
    await send(partnerUid, text, currentReply);
  };

  const handleRetry = (messageId: string) => {
    if (!partnerUid) return;
    void retry(messageId, partnerUid);
  };

  return (
    <div className="h-dvh w-full flex overflow-hidden bg-[#fafafd]">
      <div className="hidden md:block md:w-[350px] lg:w-[400px] xl:w-[430px] md:shrink-0 md:border-r md:border-[#ecebf3] h-full min-h-0">
        <ChatsSidebar activeConversationId={conversationId} />
      </div>

      <section
        key={conversationId}
        className="flex-1 min-w-0 h-full min-h-0 flex flex-col ping-backdrop-chats ping-page-in"
      >
        {/* Conversation Header (transforms into selection action bar on message long-press) */}
        {selectedMessage ? (
          <header className="shrink-0 bg-[#f4f1fc]/95 backdrop-blur-md border-b border-[#dfd7f7] px-3 sm:px-5 pt-[max(12px,env(safe-area-inset-top))] pb-3 flex items-center justify-between gap-3 ping-enter-fast">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => {
                  setSelectedMessage(null);
                  setDeleteModalOpen(false);
                }}
                aria-label="Cancel selection"
                className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#191750] hover:bg-[#e5defb] cursor-pointer shrink-0 ping-press"
              >
                <X className="w-5 h-5" />
              </button>
              <span className="text-[16px] font-bold tracking-[-0.015em] text-[#191750] truncate">
                1 selected
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {!selectedMessage.deletedForEveryone && (
                <button
                  type="button"
                  onClick={() => {
                    handleSelectReply(selectedMessage);
                    setSelectedMessage(null);
                  }}
                  aria-label="Reply to selected message"
                  title="Reply"
                  className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#191750] hover:bg-[#e5defb] cursor-pointer ping-press"
                >
                  <Reply className="w-5 h-5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setDeleteError(null);
                  setDeleteModalOpen(true);
                }}
                aria-label="Delete selected message"
                title="Delete"
                className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#c62828] hover:bg-[#fdecec] cursor-pointer ping-press"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            </div>
          </header>
        ) : (
          <header className="shrink-0 bg-white/95 backdrop-blur-md border-b border-[#ecebf3] px-3 sm:px-5 pt-[max(12px,env(safe-area-inset-top))] pb-3 flex items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => navigate('/chats')}
              aria-label="Back to chats"
              className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#111116] hover:bg-[#f2effa] cursor-pointer shrink-0 ping-press"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            {convLoading ? (
              <div className="flex items-center gap-3 flex-1 animate-pulse">
                <div className="w-10 h-10 rounded-full bg-[#efedf6]" />
                <div className="space-y-1.5">
                  <div className="h-3.5 w-28 rounded-full bg-[#efedf6]" />
                  <div className="h-2.5 w-20 rounded-full bg-[#f4f2fa]" />
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <UserAvatar
                  name={partnerName}
                  seed={partner?.usernameLower || partnerUid}
                  photoURL={partner?.photoURL}
                  usePhoto={partner?.usePhoto ?? true}
                  size="sm"
                  showPresence
                  status={presence.state}
                />
                <div className="min-w-0 flex-1">
                  <h1 className="truncate text-[16px] font-bold tracking-[-0.015em] text-[#0b0b0f] leading-tight">
                    {partnerName}
                  </h1>
                  <p
                    className={`truncate text-[12.5px] leading-tight mt-0.5 ${
                      isPartnerTyping
                        ? 'text-[#4328c8] font-medium'
                        : presence.state === 'online'
                          ? 'text-[#15803d] font-medium'
                          : 'text-[#63636e]'
                    }`}
                  >
                    {partnerSubtitle}
                  </p>
                </div>
              </div>
            )}
          </header>
        )}

        {/* Messages Feed */}
        <div
          ref={scrollContainerRef}
          className="flex-1 min-h-0 overflow-y-auto ping-scroll px-3.5 sm:px-6 py-4 sm:py-5"
        >
          <div className="max-w-3xl mx-auto">
            {convError && <ErrorMessage message={convError} className="mb-4" />}
            {error && <ErrorMessage message={error} className="mb-4" />}

            {!convError && hasMore && (
              <div className="flex justify-center mb-5">
                <button
                  type="button"
                  onClick={() => void loadMore()}
                  disabled={loadingMore}
                  className="h-9 px-4 rounded-full bg-white border border-[#e6e4ef] text-[13px] font-medium text-[#4328c8] hover:bg-[#f4f1fc] transition-colors inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{loadingMore ? 'Loading...' : 'Load earlier messages'}</span>
                </button>
              </div>
            )}

            {(loading || convLoading) && !convError && (
              <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#63636e]">
                <Loader2 className="w-4 h-4 animate-spin text-[#4328c8]" />
                <span>Loading messages...</span>
              </div>
            )}

            {!loading && !convLoading && !convError && messages.length === 0 && (
              <div className="py-16 text-center">
                <p className="text-[16px] font-semibold text-[#111116]">
                  Say hello to {partnerName}
                </p>
                <p className="mt-1 text-[13.5px] text-[#63636e]">
                  Your messages are private and update in real time.
                </p>
              </div>
            )}

            {!convError && messages.length > 0 && (() => {
              let latestOwnId = '';
              for (let i = messages.length - 1; i >= 0; i -= 1) {
                if (messages[i].senderId === user?.uid) {
                  latestOwnId = messages[i].id;
                  break;
                }
              }
              const partnerReadAt = partnerUid
                ? conversation?.lastReadAt?.[partnerUid] ?? null
                : null;

              let prevDateKey = '';

              return (
                <div className="space-y-3">
                  {messages.map((message) => {
                    const isOwn = message.senderId === user?.uid;
                    const receiptStatus = isOwn
                      ? getMessageReceiptStatus(message, conversation, partnerUid)
                      : undefined;
                    const msgTime = message.createdAt ?? message.localCreatedAtMs;
                    const dateKey = getMessageDateKey(msgTime);
                    const showDateDivider = Boolean(dateKey && dateKey !== prevDateKey);
                    if (dateKey) prevDateKey = dateKey;
                    const dateLabel = showDateDivider ? formatMessageDateLabel(msgTime) : '';

                    return (
                      <div key={message.id}>
                        {showDateDivider && dateLabel && (
                          <div className="flex justify-center my-4">
                            <span className="px-3.5 py-1 rounded-full bg-[#efecf8]/95 backdrop-blur-sm border border-white/80 text-[11.5px] sm:text-[12px] font-semibold text-[#5a5870] shadow-[0_1px_6px_rgba(25,23,80,0.06)]">
                              {dateLabel}
                            </span>
                          </div>
                        )}
                        <MessageBubble
                          message={message}
                          isOwn={isOwn}
                          currentUid={user?.uid}
                          partnerName={partnerName}
                          receiptStatus={receiptStatus}
                          seenAt={isOwn ? partnerReadAt : null}
                          isLatestOwn={isOwn && message.id === latestOwnId}
                          highlighted={highlightedId === message.id}
                          selected={selectedMessage?.id === message.id}
                          selectionActive={Boolean(selectedMessage)}
                          onLongPress={handleLongPressMessage}
                          onSelectToggle={handleSelectToggle}
                          onReply={handleSelectReply}
                          onJumpToMessage={handleJumpToMessage}
                          onRetry={handleRetry}
                        />
                      </div>
                    );
                  })}
                </div>
              );
            })()}

            {!convError && isPartnerTyping && (
              <div className="mt-3 flex items-start ping-msg-in" aria-live="polite">
                <div
                  aria-label={`${partnerName} is typing`}
                  className="px-4 py-3 rounded-[20px] rounded-bl-[6px] bg-white border border-[#ecebf3] ping-card-shadow inline-flex items-center gap-1.5"
                >
                  <span className="ping-typing-dot w-2 h-2 rounded-full bg-[#7d6cd6]" />
                  <span className="ping-typing-dot ping-typing-dot-2 w-2 h-2 rounded-full bg-[#7d6cd6]" />
                  <span className="ping-typing-dot ping-typing-dot-3 w-2 h-2 rounded-full bg-[#7d6cd6]" />
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        </div>

        {/* Message Input Bar */}
        {!convError && (
          <MessageComposer
            onSend={handleSend}
            disabled={convLoading || !partnerUid}
            replyTo={replyTo}
            replyAuthorLabel={replyTo?.senderId === user?.uid ? 'You' : partnerName}
            onCancelReply={() => setReplyTo(null)}
            onTypingChange={notifyTyping}
          />
        )}
      </section>

      {/* Delete message confirmation dialog */}
      {deleteModalOpen && selectedMessage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-msg-title"
          onClick={() => {
            if (!deleting) setDeleteModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-[#0b0b0f]/35 backdrop-blur-xs flex items-center justify-center p-5 ping-enter-fast"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[330px] rounded-[28px] bg-white border border-[#efedf6] shadow-[0_20px_50px_-14px_rgba(17,16,40,0.28)] p-6 ping-page-in"
          >
            <h2
              id="delete-msg-title"
              className="text-[19px] font-bold tracking-[-0.02em] text-[#0b0b0f]"
            >
              Delete message?
            </h2>
            <p className="mt-1.5 text-[13.5px] leading-[1.45] text-[#63636e]">
              Choose how you would like to remove this message.
            </p>

            {deleteError && <ErrorMessage message={deleteError} className="mt-3" />}

            <div className="mt-5 flex flex-col gap-2.5">
              {selectedMessage.senderId === user?.uid && !selectedMessage.deletedForEveryone && (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleDeleteForEveryone()}
                  className="h-11 w-full rounded-full bg-[#c62828] hover:bg-[#b71c1c] text-white text-[14px] font-semibold flex items-center justify-center cursor-pointer disabled:opacity-60 ping-press"
                >
                  {deleting ? 'Deleting...' : 'Delete for everyone'}
                </button>
              )}

              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDeleteForMe()}
                className="h-11 w-full rounded-full bg-[#f4f1fc] hover:bg-[#e8e2fa] text-[#c62828] text-[14px] font-semibold flex items-center justify-center cursor-pointer disabled:opacity-60 ping-press"
              >
                {deleting ? 'Deleting...' : 'Delete for me'}
              </button>

              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteModalOpen(false)}
                className="h-11 w-full rounded-full bg-white hover:bg-[#f6f5fa] border border-[#e7e5f0] text-[#111116] text-[14px] font-semibold flex items-center justify-center cursor-pointer disabled:opacity-60 ping-press"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
