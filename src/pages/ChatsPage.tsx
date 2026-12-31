import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Moon, Sun, User, UserPlus } from 'lucide-react';
import { PingLogo, PingMark } from '../components/PingLogo';
import { OnlineIndicator } from '../components/OnlineIndicator';
import { SearchBar } from '../components/SearchBar';
import { ChatList } from '../components/ChatList';
import { BottomDock } from '../components/BottomDock';
import { UserSearchResultRow } from '../components/UserSearchResultRow';
import { ErrorMessage } from '../components/ErrorMessage';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../context/ThemeContext';
import { useChats } from '../hooks/useChats';
import { searchUsersByUsername } from '../services/userService';
import { deleteConversationForMe, getOrCreateConversation } from '../services/chatService';
import { getReadableErrorMessage } from '../services/firebase';
import { sanitizeHttpsUrl } from '../utils/urlValidation';
import type { ConversationWithPartner, UserProfile } from '../types/ping';

export function ChatsSidebar({ activeConversationId }: { activeConversationId?: string }) {
  const { user, profile, isOnlineSelf } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const { chats, loading, error } = useChats(user?.uid);

  const [avatarError, setAvatarError] = useState(false);
  const [headerScrolled, setHeaderScrolled] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<UserProfile[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [openingUid, setOpeningUid] = useState<string | null>(null);
  const [chatToDelete, setChatToDelete] = useState<ConversationWithPartner | null>(null);
  const [deletingChat, setDeletingChat] = useState(false);
  const [deleteChatError, setDeleteChatError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const trimmedQuery = searchQuery.trim();
  const safeAvatarUrl = sanitizeHttpsUrl(profile?.photoURL);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let ticking = false;

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        setHeaderScrolled(el.scrollTop > 8);
        ticking = false;
      });
    };

    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!trimmedQuery || !user?.uid) {
      setSearchResults([]);
      setSearching(false);
      setSearchError(null);
      return;
    }

    let cancelled = false;
    setSearching(true);
    setSearchError(null);

    const timer = window.setTimeout(() => {
      void searchUsersByUsername(trimmedQuery, user.uid)
        .then((results) => {
          if (cancelled) return;
          setSearchResults(results);
        })
        .catch((err) => {
          if (cancelled) return;
          setSearchError(getReadableErrorMessage(err, 'Unable to search users right now.'));
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [trimmedQuery, user?.uid]);

  const handleOpenChatWithUser = async (targetUid: string) => {
    if (!user?.uid || openingUid) return;
    setOpeningUid(targetUid);
    setSearchError(null);
    try {
      const conversationId = await getOrCreateConversation(user.uid, targetUid);
      setSearchQuery('');
      navigate(`/chat/${conversationId}`);
    } catch (err) {
      setSearchError(getReadableErrorMessage(err, 'Could not start this conversation.'));
    } finally {
      setOpeningUid(null);
    }
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!chatToDelete) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deletingChat) {
        setChatToDelete(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [chatToDelete, deletingChat]);

  const showToast = (msg: string) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToastMessage(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2400);
  };

  const handleRequestDeleteChat = (item: ConversationWithPartner) => {
    setDeleteChatError(null);
    setChatToDelete(item);
  };

  const handleConfirmDeleteChat = async () => {
    if (!user?.uid || !chatToDelete || deletingChat) return;
    setDeletingChat(true);
    setDeleteChatError(null);
    const target = chatToDelete;
    try {
      await deleteConversationForMe(target.conversation.id, user.uid, target.isUnread);
      setChatToDelete(null);
      if (activeConversationId === target.conversation.id) {
        navigate('/chats');
      }
      showToast('Chat deleted');
    } catch (err) {
      setDeleteChatError(getReadableErrorMessage(err, 'Could not delete this chat.'));
    } finally {
      setDeletingChat(false);
    }
  };

  return (
    <div className="relative h-full min-h-0 flex flex-col ping-backdrop-chats">
      {/* Focused header: responsive across 320px phones to wide desktops, smooth scroll elevation */}
      <header
        className={`shrink-0 sticky top-0 z-20 px-4 sm:px-5 pt-[max(12px,env(safe-area-inset-top))] pb-2.5 sm:pb-3 flex items-center justify-between gap-2 sm:gap-3 border-b transition-[background-color,border-color,backdrop-filter] duration-200 ${
          headerScrolled
            ? 'bg-white/90 backdrop-blur-md border-[#ecebf3]'
            : 'bg-transparent border-transparent'
        }`}
      >
        <button
          type="button"
          onClick={() => navigate('/chats')}
          className="min-h-[44px] flex items-center rounded-full cursor-pointer ping-press shrink-0 focus-visible:outline-offset-4"
          aria-label="PING home"
        >
          <PingLogo size="sm" showWordmark />
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <OnlineIndicator online={isOnlineSelf} className="whitespace-nowrap" />
          <button
            type="button"
            onClick={(e) => toggleTheme(e)}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Light mode' : 'Dark mode'}
            className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full bg-[#e9e6f3] hover:bg-[#ded9ee] flex items-center justify-center text-[#585666] cursor-pointer shrink-0 ping-press"
          >
            {isDark ? (
              <Sun key="sun" className="w-[18px] h-[18px] ping-theme-icon" />
            ) : (
              <Moon key="moon" className="w-[18px] h-[18px] ping-theme-icon" />
            )}
          </button>
          <button
            type="button"
            onClick={() => navigate('/settings')}
            aria-label="Account settings"
            className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full bg-[#e9e6f3] hover:bg-[#ded9ee] flex items-center justify-center overflow-hidden cursor-pointer shrink-0 ping-press"
          >
            {safeAvatarUrl && profile?.usePhoto && !avatarError ? (
              <img
                src={safeAvatarUrl}
                alt={profile.displayName || profile.username}
                referrerPolicy="no-referrer"
                onError={() => setAvatarError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-5 h-5 text-[#585666] fill-[#585666]" strokeWidth={1.5} />
            )}
          </button>
        </div>
      </header>

      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto ping-scroll px-4 sm:px-5 pb-24">
        <section className="pt-3 sm:pt-4 pb-5 sm:pb-6 text-center ping-enter">
          <h1 className="text-[clamp(1.85rem,7.2vw,2.15rem)] leading-[1.1] font-bold tracking-[-0.03em] text-[#0b0b0f] text-balance">
            Just chat.
            <br />
            Nothing else.
          </h1>
          <p className="mt-2.5 sm:mt-3 mx-auto max-w-[300px] text-[14px] sm:text-[14.5px] leading-[1.45] text-[#5e5e6a]">
            Connect with anyone, start a chat, and stay in touch — instantly.
          </p>
        </section>

        <div className="ping-enter-fast">
          <SearchBar
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search users..."
          />
        </div>

        {trimmedQuery ? (
          <section className="mt-5 sm:mt-6 ping-enter-fast">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[18px] font-bold tracking-[-0.02em] text-[#0b0b0f]">
                Results
              </h2>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="min-h-[36px] px-2 text-[13px] font-medium text-[#4328c8] hover:underline cursor-pointer ping-press"
              >
                Clear
              </button>
            </div>

            {searchError && <ErrorMessage message={searchError} className="mb-3" />}

            {searching ? (
              <p className="py-6 text-center text-sm text-[#63636e]">Searching users...</p>
            ) : searchResults.length === 0 ? (
              <div className="py-8 px-4 rounded-[20px] bg-white border border-[#f1f0f6] text-center">
                <p className="text-[14.5px] font-semibold text-[#111116]">No users found</p>
                <p className="mt-1 text-[13.5px] text-[#63636e]">
                  Check the exact username and try again.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 sm:space-y-3">
                {searchResults.map((result) => (
                  <UserSearchResultRow
                    key={result.uid}
                    profile={result}
                    opening={openingUid === result.uid}
                    disabled={Boolean(openingUid)}
                    onMessage={handleOpenChatWithUser}
                  />
                ))}
              </div>
            )}
          </section>
        ) : (
          <section className="mt-6 sm:mt-7 ping-enter-fast">
            <div className="flex items-center justify-between gap-2 mb-3.5">
              <h2 className="text-[20px] sm:text-[22px] font-bold tracking-[-0.02em] text-[#0b0b0f]">
                Chats
              </h2>

              <button
                type="button"
                onClick={() => navigate('/search')}
                className="h-9 min-h-[36px] px-3.5 rounded-full bg-[#efeafd] hover:bg-[#e5defb] text-[#4328c8] text-[13px] sm:text-[13.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ping-press"
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                <span>Find Friends</span>
              </button>
            </div>

            <ChatList
              chats={chats}
              loading={loading}
              error={error}
              activeConversationId={activeConversationId}
              onSelectChat={(conversationId) => navigate(`/chat/${conversationId}`)}
              onLongPressChat={handleRequestDeleteChat}
              onFindFriends={() => navigate('/search')}
            />
          </section>
        )}
      </div>

      <BottomDock active />

      {/* Delete chat confirmation dialog */}
      {chatToDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-chat-title"
          onClick={() => {
            if (!deletingChat) setChatToDelete(null);
          }}
          className="fixed inset-0 z-50 bg-[#0b0b0f]/35 backdrop-blur-xs flex items-center justify-center p-5 ping-enter-fast"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[330px] rounded-[28px] bg-white border border-[#efedf6] shadow-[0_20px_50px_-14px_rgba(17,16,40,0.28)] p-6 ping-page-in"
          >
            <h2
              id="delete-chat-title"
              className="text-[19px] font-bold tracking-[-0.02em] text-[#0b0b0f]"
            >
              Delete chat?
            </h2>
            <p className="mt-1.5 text-[13.5px] leading-[1.45] text-[#63636e]">
              Remove your conversation with{' '}
              <span className="font-semibold text-[#111116]">
                {chatToDelete.partner?.displayName || chatToDelete.partner?.username || 'this user'}
              </span>{' '}
              from your chat list? It will reappear if you send or receive a new message.
            </p>

            {deleteChatError && <ErrorMessage message={deleteChatError} className="mt-3" />}

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                disabled={deletingChat}
                onClick={() => void handleConfirmDeleteChat()}
                className="h-11 w-full rounded-full bg-[#c62828] hover:bg-[#b71c1c] text-white text-[14px] font-semibold flex items-center justify-center cursor-pointer disabled:opacity-60 ping-press"
              >
                {deletingChat ? 'Deleting...' : 'Delete chat'}
              </button>

              <button
                type="button"
                disabled={deletingChat}
                onClick={() => setChatToDelete(null)}
                className="h-11 w-full rounded-full bg-white hover:bg-[#f6f5fa] border border-[#e7e5f0] text-[#111116] text-[14px] font-semibold flex items-center justify-center cursor-pointer disabled:opacity-60 ping-press"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 -translate-x-1/2 bottom-24 z-50 px-4 py-2.5 rounded-full bg-[#111118]/95 text-white text-[13.5px] font-medium shadow-[0_12px_30px_-8px_rgba(11,11,18,0.45)] ping-enter-fast"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export function ChatsPage() {
  const navigate = useNavigate();

  return (
    <div className="h-dvh w-full flex overflow-hidden bg-[#fafafd]">
      <div className="w-full md:w-[350px] lg:w-[400px] xl:w-[430px] md:shrink-0 md:border-r md:border-[#ecebf3] h-full min-h-0">
        <ChatsSidebar />
      </div>

      <main className="hidden md:flex flex-1 min-w-0 flex-col items-center justify-center ping-backdrop-login px-8 lg:px-12 text-center ping-enter-fast">
        <div className="w-24 h-24 rounded-full bg-[#ebe7f6] ring-4 ring-white shadow-[0_8px_28px_-10px_rgba(32,24,80,0.14)] flex items-center justify-center">
          <PingMark className="w-12 h-11" />
        </div>
        <h2 className="mt-6 text-[24px] lg:text-[26px] font-bold tracking-[-0.025em] text-[#0b0b0f] text-balance">
          Just chat. Nothing else.
        </h2>
        <p className="mt-2 max-w-sm text-[15px] leading-relaxed text-[#63636e]">
          Select a conversation on the left or find someone by username to start a private chat.
        </p>
        <button
          type="button"
          onClick={() => navigate('/search')}
          className="mt-6 h-11 px-6 rounded-full bg-[#0b0b0e] text-white text-[14px] font-semibold inline-flex items-center gap-2 hover:bg-[#1e1e26] cursor-pointer ping-press"
        >
          <UserPlus className="w-4 h-4" />
          <span>Find Friends</span>
        </button>
      </main>
    </div>
  );
}
