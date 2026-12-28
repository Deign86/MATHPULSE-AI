import { credentials, expect } from 'e2e';
import { test } from './fixtures.ts';

const landings = [
  { account: 'ana', role: 'button', name: 'Dashboard' },
  { account: 'ben', role: 'button', name: 'Dashboard' },
  { account: 'teacher', role: 'heading', name: 'Teacher Dashboard' },
] as const;

for (const { account, role, name } of landings) {
  test.setup(`sign in as ${account}`, { sessions: [account], timeout: 180_000 }, async ({ app, screen, session }) => {
    const user = credentials.user(account);
    await app.open('/');
    await screen.getByLabel('Email Address').fill(user.username);
    await screen.getByLabel('Password').fill(user.password);
    await screen.getByRole('button', 'Sign In').tap();

    await expect(screen.getByRole(role, name)).toBeVisible({ timeout: 60_000 });
    await session.save(account);
  });
}
