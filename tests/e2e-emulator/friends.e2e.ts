import { expect } from 'e2e';
import { test } from './fixtures.ts';

test.describe('friends', { tags: ['student', 'friends'] }, () => {
  test('sends a request to the student found by name', { session: 'ana' }, async ({ app, screen, db }) => {
    await app.open('/friends');
    await screen.getByLabel('Search students by name').fill('cai');
    await screen.getByRole('region', 'Find friends').getByRole('button', 'Add friend').tap();
    await screen.getByRole('region', 'Find friends').getByText('No other student matches that name.').waitFor();

    expect(await db.read('friendRequests/ana_cai')).toMatchObject({ senderId: 'ana', receiverId: 'cai', status: 'pending' });
  });

  test('accepting a request makes both students friends and earns the first-friend badge', { session: 'ben' }, async ({ app, screen, db }) => {
    await db.write('friendRequests/ana_ben', { senderId: 'ana', receiverId: 'ben', status: 'pending', createdAt: new Date() });
    await app.open('/friends');
    await screen.getByRole('region', 'Friend requests').getByRole('button', 'Accept').tap();

    await expect(screen.getByRole('region', 'Your friends').getByText('Ana Reyes')).toBeVisible();
    await expect(screen.getByRole('region', 'Friend requests')).toHaveCount(0);
    expect(await db.read('friendRequests/ana_ben')).toMatchObject({ status: 'accepted' });
    await expect.poll(async () => JSON.stringify(await db.read('achievements/ben'))).toContain('social_first_friend');
  });

  test('declining a request adds no friend', { session: 'ben' }, async ({ app, screen, browser, db }) => {
    await db.write('friendRequests/ana_ben', { senderId: 'ana', receiverId: 'ben', status: 'pending', createdAt: new Date() });
    await app.open('/friends');
    await screen.getByRole('button', 'Decline').tap();
    await screen.getByRole('region', 'Friend requests').waitFor({ state: 'hidden' });
    await browser.reload();

    await expect(screen.getByRole('region', 'Your friends')).toBeVisible();
    await expect(screen.getByText('Ana Reyes')).toHaveCount(0);
  });
});
