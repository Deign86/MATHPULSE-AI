import { describe, expect, it } from 'vitest';
import { groupFriendRequests, type FriendRequest } from './friendService';

const request = (senderId: string, receiverId: string, status: FriendRequest['status']): FriendRequest =>
  ({ id: `${senderId}_${receiverId}`, senderId, receiverId, status });

describe('groupFriendRequests', () => {
  it('sorts requests into friends, received and sent', () => {
    const lists = groupFriendRequests([
      request('ana', 'ben', 'accepted'),
      request('cai', 'ana', 'accepted'),
      request('dee', 'ana', 'pending'),
      request('ana', 'eli', 'pending'),
    ], 'ana');

    expect(lists.friends.map((entry) => entry.uid)).toEqual(['ben', 'cai']);
    expect(lists.incoming).toEqual([{ requestId: 'dee_ana', uid: 'dee' }]);
    expect(lists.outgoing).toEqual([{ requestId: 'ana_eli', uid: 'eli' }]);
  });

  it('hides a request the student declined, but the sender still sees it as sent', () => {
    const declined = [request('dee', 'ana', 'declined')];
    expect(groupFriendRequests(declined, 'ana').incoming).toEqual([]);
    expect(groupFriendRequests(declined, 'dee').outgoing).toHaveLength(1);
  });

  it('lists a friend once when both students sent a request', () => {
    const lists = groupFriendRequests([request('ana', 'ben', 'accepted'), request('ben', 'ana', 'pending')], 'ana');
    expect(lists.friends).toHaveLength(1);
    expect(lists.incoming).toEqual([]);
  });
});
