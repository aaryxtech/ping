import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Loader2, Search } from 'lucide-react';
import { SearchBar } from '../components/SearchBar';
import { UserSearchResultRow } from '../components/UserSearchResultRow';
import { ErrorMessage } from '../components/ErrorMessage';
import { useAuth } from '../hooks/useAuth';
import { searchUsersByUsername } from '../services/userService';
import { getOrCreateConversation } from '../services/chatService';
import { getReadableErrorMessage } from '../services/firebase';
import type { UserProfile } from '../types/ping';

export function SearchPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [queryText, setQueryText] = useState('');
  const [results, setResults] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openingUid, setOpeningUid] = useState<string | null>(null);

  const trimmed = queryText.trim();

  useEffect(() => {
    if (!trimmed || !user?.uid) {
      setResults([]);
      setLoading(false);
      setSearched(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    const timer = window.setTimeout(() => {
      void searchUsersByUsername(trimmed, user.uid)
        .then((users) => {
          if (cancelled) return;
          setResults(users);
          setSearched(true);
        })
        .catch((err) => {
          if (cancelled) return;
          setError(getReadableErrorMessage(err, 'Unable to search users right now.'));
          setSearched(true);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [trimmed, user?.uid]);

  const handleStartChat = async (targetUid: string) => {
    if (!user?.uid || openingUid) return;
    if (targetUid === user.uid) {
      setError('You cannot start a conversation with yourself.');
      return;
    }

    setOpeningUid(targetUid);
    setError(null);
    try {
      const conversationId = await getOrCreateConversation(user.uid, targetUid);
      navigate(`/chat/${conversationId}`);
    } catch (err) {
      setError(getReadableErrorMessage(err, 'Failed to open conversation.'));
    } finally {
      setOpeningUid(null);
    }
  };

  return (
    <main className="min-h-dvh ping-backdrop ping-backdrop-chats flex flex-col safe-top safe-bottom">
      <header className="sticky top-0 z-20 shrink-0 bg-white/85 backdrop-blur-md border-b border-[#efedf6]/80">
        <div className="w-full max-w-2xl mx-auto px-4 sm:px-6 pt-3 pb-3 flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/chats')}
            aria-label="Back to chats"
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-white border border-[#ecebf3] flex items-center justify-center text-[#111116] hover:bg-[#f2effa] cursor-pointer shrink-0 ping-press"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-[19px] sm:text-[20px] font-bold tracking-[-0.02em] text-[#0b0b0f] truncate">
              Find Friends
            </h1>
            <p className="text-[12.5px] sm:text-[13px] text-[#63636e] truncate">
              Search by unique PING username
            </p>
          </div>
        </div>
      </header>

      <div className="w-full max-w-2xl mx-auto px-4 sm:px-6 pt-4 pb-10 flex-1 ping-enter">
        <SearchBar
          value={queryText}
          onChange={setQueryText}
          placeholder="Search username..."
          autoFocus
        />

        {error && <ErrorMessage message={error} className="mt-4" />}

        <div className="mt-6">
          {!trimmed && (
            <div className="py-16 px-6 text-center flex flex-col items-center">
              <div className="w-14 h-14 rounded-full bg-[#efeafd] flex items-center justify-center text-[#4328c8]">
                <Search className="w-6 h-6" />
              </div>
              <h2 className="mt-4 text-[17px] font-bold text-[#0b0b0f]">
                Discover people on PING
              </h2>
              <p className="mt-1.5 max-w-[270px] text-[14px] leading-relaxed text-[#63636e]">
                Enter someone&apos;s username to start a private one-to-one conversation.
              </p>
            </div>
          )}

          {trimmed && loading && (
            <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#63636e]">
              <Loader2 className="w-4 h-4 animate-spin text-[#4328c8]" />
              <span>Searching users...</span>
            </div>
          )}

          {trimmed && !loading && searched && results.length === 0 && !error && (
            <div className="py-12 px-6 rounded-[22px] bg-white border border-[#f1f0f6] ping-card-shadow text-center">
              <h2 className="text-[16.5px] font-bold text-[#0b0b0f]">No matching users</h2>
              <p className="mt-1.5 text-[14px] text-[#63636e]">
                No account matched &ldquo;{trimmed}&rdquo;. Usernames are case-insensitive.
              </p>
            </div>
          )}

          {!loading && results.length > 0 && (
            <div className="space-y-3">
              {results.map((result) => (
                <UserSearchResultRow
                  key={result.uid}
                  profile={result}
                  opening={openingUid === result.uid}
                  disabled={Boolean(openingUid)}
                  onMessage={handleStartChat}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
