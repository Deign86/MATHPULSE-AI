import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
  type QuerySnapshot,
} from 'firebase/firestore';
import { z } from 'zod';
import { db } from '../lib/firebase';
import { getUserProgress } from './progressService';

export interface Peer {
  uid: string;
  name: string;
  photo: string;
  level: number;
  totalXP: number;
  weeklyXP: number;
}

export interface FriendRequest {
  id: string;
  senderId: string;
  receiverId: string;
  status: 'pending' | 'accepted' | 'declined';
}

export interface FriendLists {
  friends: { requestId: string; uid: string }[];
  incoming: { requestId: string; uid: string }[];
  outgoing: { requestId: string; uid: string }[];
}

const requestContract = z.object({
  senderId: z.string(),
  receiverId: z.string(),
  status: z.enum(['pending', 'accepted', 'declined']),
});

const peerContract = z.object({
  name: z.string().catch('Student'),
  photo: z.string().catch(''),
  level: z.number().catch(1),
  totalXP: z.number().catch(0),
  weeklyXP: z.number().catch(0),
});

/** Sort requests into the three lists the page shows. A declined request stays "sent" for its sender. */
export const groupFriendRequests = (requests: readonly FriendRequest[], userId: string): FriendLists => {
  const lists: FriendLists = { friends: [], incoming: [], outgoing: [] };
  const friendIds = new Set<string>();
  for (const request of requests) {
    const sentByUser = request.senderId === userId;
    const entry = { requestId: request.id, uid: sentByUser ? request.receiverId : request.senderId };
    if (request.status === 'accepted') {
      if (friendIds.has(entry.uid)) continue;
      friendIds.add(entry.uid);
      lists.friends.push(entry);
    } else if (sentByUser) {
      lists.outgoing.push(entry);
    } else if (request.status === 'pending') {
      lists.incoming.push(entry);
    }
  }
  lists.incoming = lists.incoming.filter((entry) => !friendIds.has(entry.uid));
  lists.outgoing = lists.outgoing.filter((entry) => !friendIds.has(entry.uid));
  return lists;
};

export const subscribeToFriendRequests = (
  userId: string,
  onChange: (lists: FriendLists) => void,
  onError: (error: Error) => void,
): (() => void) => {
  const received = new Map<string, FriendRequest[]>();
  const listen = (field: 'senderId' | 'receiverId') =>
    onSnapshot(
      query(collection(db, 'friendRequests'), where(field, '==', userId)),
      (snapshot: QuerySnapshot<DocumentData>) => {
        received.set(field, snapshot.docs.flatMap((entry) => {
          const parsed = requestContract.safeParse(entry.data());
          return parsed.success ? [{ id: entry.id, ...parsed.data }] : [];
        }));
        if (received.size === 2) onChange(groupFriendRequests([...received.values()].flat(), userId));
      },
      onError,
    );
  const stopListening = [listen('senderId'), listen('receiverId')];
  return () => stopListening.forEach((stop) => stop());
};

/** Public profile stats of all students, from the server-written leaderboard. */
export const getPeers = async (): Promise<Peer[]> => {
  const snapshot = await getDocs(query(collection(db, 'leaderboard'), where('role', '==', 'student')));
  return snapshot.docs.map((entry) => ({ uid: entry.id, ...peerContract.parse(entry.data()) }));
};

export const sendFriendRequest = async (senderId: string, receiverId: string): Promise<void> => {
  await setDoc(doc(db, 'friendRequests', `${senderId}_${receiverId}`), {
    senderId,
    receiverId,
    status: 'pending',
    createdAt: serverTimestamp(),
  });
};

export const respondToFriendRequest = async (requestId: string, status: 'accepted' | 'declined'): Promise<void> => {
  await updateDoc(doc(db, 'friendRequests', requestId), { status, respondedAt: serverTimestamp() });
};

/** Cancels a sent request or ends a friendship. */
export const removeFriendRequest = async (requestId: string): Promise<void> => {
  await deleteDoc(doc(db, 'friendRequests', requestId));
};

/** Friend achievements read `friendsAdded` from the student's own progress record. */
export const syncFriendCount = async (userId: string, count: number): Promise<void> => {
  const progress = await getUserProgress(userId);
  if (!progress) return;
  await updateDoc(doc(db, 'progress', userId), { friendsAdded: count });
};
