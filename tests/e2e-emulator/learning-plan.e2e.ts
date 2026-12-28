import { expect } from 'e2e';
import { test } from './fixtures.ts';

test.describe('learning plan notice', { session: 'ana', tags: ['student', 'learning-plan'] }, () => {
  const plan = (assignedTo: string, summary: string) => ({ assignedTo, assignedBy: 'teacher', moduleType: 'intervention', title: 'Plan', summary, createdAt: new Date() });

  test('shows the plan made for this student and opens it', async ({ app, screen, browser, db }) => {
    await db.write('modules/plan-ana', plan('ana', 'Review annuities first.'));
    await db.write('modules/plan-ben', plan('ben', 'For Ben only.'));
    await app.open('/');
    const notice = screen.getByRole('region', 'Learning plan from your teacher');
    await notice.getByText('Review annuities first.').waitFor();
    await notice.getByRole('button', 'Open my plan').tap();

    await expect(browser).toHaveURL(/\/modules/);
    await expect(screen.getByText('For Ben only.')).toHaveCount(0);
  });

  test('stays dismissed after a reload', async ({ app, screen, browser, db }) => {
    await db.write('modules/plan-ana', plan('ana', 'Review annuities first.'));
    await app.open('/');
    await screen.getByRole('button', 'Dismiss learning plan notice').tap();
    await browser.reload();
    await screen.getByRole('button', 'Continue Learning').waitFor();

    await expect(screen.getByRole('region', 'Learning plan from your teacher')).toHaveCount(0);
  });
});
