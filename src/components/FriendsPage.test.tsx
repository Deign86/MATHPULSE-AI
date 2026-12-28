/** @vitest-environment jsdom */
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as friendServiceNs from '../services/friendService';
import * as gamificationServiceNs from '../services/gamificationService';
import FriendsPage from './FriendsPage';

const peer = (uid: string, name: string, totalXP: number) => ({ uid, name, photo: '', level: 3, totalXP, weeklyXP: 0 });

const send = vi.spyOn(friendServiceNs, 'sendFriendRequest');
const respond = vi.spyOn(friendServiceNs, 'respondToFriendRequest');
const syncCount = vi.spyOn(friendServiceNs, 'syncFriendCount');

beforeEach(() => {
  send.mockReset().mockResolvedValue();
  respond.mockReset().mockResolvedValue();
  syncCount.mockReset().mockResolvedValue();
  vi.spyOn(gamificationServiceNs, 'checkAchievements').mockResolvedValue([]);
  vi.spyOn(friendServiceNs, 'getPeers').mockResolvedValue([
    peer('ana', 'Ana Cruz', 500), peer('ben', 'Ben Dela', 900), peer('cai', 'Cai Santos', 100), peer('dee', 'Dee Santos', 200),
  ]);
  vi.spyOn(friendServiceNs, 'subscribeToFriendRequests').mockImplementation((_userId, onChange) => {
    onChange({ friends: [{ requestId: 'ana_ben', uid: 'ben' }], incoming: [{ requestId: 'cai_ana', uid: 'cai' }], outgoing: [] });
    return () => {};
  });
});
afterEach(cleanup);

const renderPage = () => render(
  <QueryClientProvider client={new QueryClient()}><FriendsPage userId="ana" /></QueryClientProvider>,
);

describe('FriendsPage', () => {
  it('shows friends with their stats and records the count for achievements', async () => {
    renderPage();
    const friends = await screen.findByRole('region', { name: 'Your friends' });
    expect(await within(friends).findByText('Ben Dela')).toBeInTheDocument();
    expect(within(friends).getByText(/Level 3 · 900 XP/)).toBeInTheDocument();
    await waitFor(() => expect(syncCount).toHaveBeenCalledWith('ana', 1));
  });

  it('finds only students who are not already connected, and sends a request', async () => {
    renderPage();
    await screen.findByText('Ben Dela');
    fireEvent.change(screen.getByLabelText('Search students by name'), { target: { value: 'santos' } });
    const finder = screen.getByRole('region', { name: 'Find friends' });
    expect(within(finder).getByText('Dee Santos')).toBeInTheDocument();
    expect(within(finder).queryByText('Cai Santos')).not.toBeInTheDocument();
    fireEvent.click(within(finder).getByRole('button', { name: /Add friend/ }));
    await waitFor(() => expect(send).toHaveBeenCalledWith('ana', 'dee'));
  });

  it('accepts a received request', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Accept/ }));
    await waitFor(() => expect(respond).toHaveBeenCalledWith('cai_ana', 'accepted'));
  });
});
