import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Search, UserPlus, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import { checkAchievements } from '../services/gamificationService';
import {
  getPeers,
  removeFriendRequest,
  respondToFriendRequest,
  sendFriendRequest,
  subscribeToFriendRequests,
  syncFriendCount,
  type FriendLists,
  type Peer,
} from '../services/friendService';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Skeleton } from './ui/skeleton';
import UserAvatar from './UserAvatar';

const MAX_SEARCH_MATCHES = 10;
const PEERS_STALE_MS = 5 * 60 * 1000;

interface FriendsPageProps {
  userId: string;
}

const PeerRow: React.FC<{ peer: Peer; children: React.ReactNode }> = ({ peer, children }) => (
  <li className="flex flex-wrap items-center gap-3 py-3">
    <UserAvatar src={peer.photo} name={peer.name} className="w-10 h-10 shrink-0" />
    <div className="flex-1 min-w-32">
      <p className="text-sm font-bold text-[#0a1628] break-words">{peer.name}</p>
      <p className="text-xs text-[#5a6578] tabular-nums">
        Level {peer.level} · {peer.totalXP.toLocaleString()} XP
        {peer.weeklyXP > 0 && ` · ${peer.weeklyXP.toLocaleString()} this week`}
      </p>
    </div>
    <div className="flex gap-2 shrink-0">{children}</div>
  </li>
);

const FriendsPage: React.FC<FriendsPageProps> = ({ userId }) => {
  const peersQuery = useQuery({ queryKey: ['peers'], queryFn: getPeers, staleTime: PEERS_STALE_MS });
  const [lists, setLists] = useState<FriendLists | null>(null);
  const [listsFailed, setListsFailed] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return undefined;
    return subscribeToFriendRequests(userId, setLists, () => setListsFailed(true));
  }, [userId]);

  const friendCount = lists?.friends.length ?? 0;
  useEffect(() => {
    if (!friendCount) return;
    void syncFriendCount(userId, friendCount)
      .then(() => checkAchievements(userId))
      .catch((error) => console.warn('[FriendsPage] friend achievements not updated:', error));
  }, [userId, friendCount]);

  const peersById = useMemo(() => new Map((peersQuery.data ?? []).map((peer) => [peer.uid, peer])), [peersQuery.data]);
  const peerFor = (uid: string): Peer =>
    peersById.get(uid) ?? { uid, name: 'Student', photo: '', level: 1, totalXP: 0, weeklyXP: 0 };

  const knownIds = new Set([
    userId,
    ...(lists ? [...lists.friends, ...lists.incoming, ...lists.outgoing].map((entry) => entry.uid) : []),
  ]);
  const search = searchTerm.trim().toLowerCase();
  const matches = search.length < 2
    ? []
    : (peersQuery.data ?? [])
      .filter((peer) => !knownIds.has(peer.uid) && peer.name.toLowerCase().includes(search))
      .slice(0, MAX_SEARCH_MATCHES);

  const run = async (id: string, action: () => Promise<void>) => {
    setBusyId(id);
    try {
      await action();
    } catch (error) {
      console.error('[FriendsPage] action failed:', error);
      toast.error('That did not work. Please try again.');
    } finally {
      setBusyId(null);
    }
  };

  const you = peersById.get(userId);
  const ranking = [...(lists?.friends ?? []).map((friend) => ({ ...peerFor(friend.uid), requestId: friend.requestId }))]
    .sort((a, b) => b.totalXP - a.totalXP);

  return (
    <div className="px-5 sm:px-8 xl:px-12 py-4 sm:py-6 max-w-4xl mx-auto w-full space-y-5">
      <header>
        <h1 className="text-xl sm:text-2xl font-display font-bold text-[#0a1628]">Friends</h1>
        <p className="text-sm text-[#5a6578]">
          Find classmates and compare progress.
          {you && ` You are level ${you.level} with ${you.totalXP.toLocaleString()} XP.`}
        </p>
      </header>

      {(listsFailed || peersQuery.isError) && (
        <p role="alert" className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3">
          Friends could not be loaded. Check your connection and reopen this page.
        </p>
      )}

      <section aria-label="Find friends" data-tour="friends-search" className="bg-white border border-[#dde3eb] rounded-2xl p-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            aria-label="Search students by name"
            placeholder="Search students by name"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            className="pl-9"
          />
        </div>
        {search.length >= 2 && (
          matches.length === 0 && !peersQuery.isLoading ? (
            <p className="text-sm text-[#5a6578] pt-3">No other student matches that name.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {matches.map((peer) => (
                <PeerRow key={peer.uid} peer={peer}>
                  <Button
                    size="sm"
                    disabled={!lists || busyId === peer.uid}
                    onClick={() => void run(peer.uid, () => sendFriendRequest(userId, peer.uid))}
                  >
                    <UserPlus size={14} /> Add friend
                  </Button>
                </PeerRow>
              ))}
            </ul>
          )
        )}
      </section>

      {lists && lists.incoming.length > 0 && (
        <section aria-label="Friend requests" className="bg-sky-50 border border-sky-200 rounded-2xl p-4">
          <h2 className="text-sm font-bold text-[#0a1628]">Friend requests</h2>
          <ul className="divide-y divide-sky-100">
            {lists.incoming.map((entry) => (
              <PeerRow key={entry.requestId} peer={peerFor(entry.uid)}>
                <Button size="sm" disabled={busyId === entry.requestId} onClick={() => void run(entry.requestId, () => respondToFriendRequest(entry.requestId, 'accepted'))}>
                  <Check size={14} /> Accept
                </Button>
                <Button size="sm" variant="outline" disabled={busyId === entry.requestId} onClick={() => void run(entry.requestId, () => respondToFriendRequest(entry.requestId, 'declined'))}>
                  <X size={14} /> Decline
                </Button>
              </PeerRow>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Your friends" data-tour="friends-list" className="bg-white border border-[#dde3eb] rounded-2xl p-4">
        <h2 className="flex items-center gap-2 text-sm font-bold text-[#0a1628]">
          <Users size={16} /> Your friends <span className="text-[#5a6578] tabular-nums">{ranking.length}</span>
        </h2>
        {!lists && !listsFailed ? (
          <Skeleton className="h-12 w-full rounded-xl mt-3" />
        ) : ranking.length === 0 ? (
          <p className="text-sm text-[#5a6578] pt-3">No friends yet. Search for a classmate above to send your first request.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {ranking.map((friend) => (
              <PeerRow key={friend.uid} peer={friend}>
                <Button size="sm" variant="ghost" aria-label={`Remove ${friend.name} from friends`} disabled={busyId === friend.requestId} onClick={() => void run(friend.requestId, () => removeFriendRequest(friend.requestId))}>
                  Remove
                </Button>
              </PeerRow>
            ))}
          </ul>
        )}
      </section>

      {lists && lists.outgoing.length > 0 && (
        <section aria-label="Sent requests" className="bg-white border border-[#dde3eb] rounded-2xl p-4">
          <h2 className="text-sm font-bold text-[#0a1628]">Sent requests</h2>
          <ul className="divide-y divide-slate-100">
            {lists.outgoing.map((entry) => (
              <PeerRow key={entry.requestId} peer={peerFor(entry.uid)}>
                <Button size="sm" variant="outline" disabled={busyId === entry.requestId} onClick={() => void run(entry.requestId, () => removeFriendRequest(entry.requestId))}>
                  Cancel
                </Button>
              </PeerRow>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

export default FriendsPage;
