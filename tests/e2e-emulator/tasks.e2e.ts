import { expect } from 'e2e';
import { test } from './fixtures.ts';

test.describe('student task board', { session: 'ana', tags: ['student', 'tasks'] }, () => {
  const day = 24 * 60 * 60 * 1000;
  const task = (title: string, status: string, createdMinutesAgo: number) => ({
    userId: 'ana', title, description: '', priority: 'medium', category: 'custom', status,
    dueDate: new Date(Date.now() + 3 * day), createdAt: new Date(Date.now() - createdMinutesAgo * 60_000), updatedAt: new Date(),
  });

  test('adds a task that is still there after a reload', async ({ app, screen, browser }) => {
    await app.open('/tasks');
    await screen.getByLabel('New task').fill('Read module 2');
    await screen.getByRole('button', 'Add task').tap();
    await screen.getByRole('region', 'To do').getByText('Read module 2').waitFor();
    await browser.reload();

    await expect(screen.getByRole('region', 'To do').getByText('Read module 2')).toBeVisible();
  });

  test('moves only the chosen task to In progress, and keeps it there', async ({ app, screen, browser, db }) => {
    await db.write('tasks/newer', task('Shown first', 'todo', 1));
    await db.write('tasks/older', task('Shown second', 'todo', 9));
    await app.open('/tasks');
    await screen.getByRole('button', 'Move "Shown second" to In progress').tap();
    await screen.getByRole('region', 'In progress').getByText('Shown second').waitFor();
    await browser.reload();

    await expect(screen.getByRole('region', 'In progress').getByRole('listitem')).toContainText(['Shown second']);
    await expect(screen.getByRole('region', 'To do').getByRole('listitem')).toHaveCount(1);
    await expect(screen.getByRole('region', 'To do')).toContainText('Shown first');
  });

  test('deletes only the chosen task', async ({ app, screen, browser, db }) => {
    await db.write('tasks/newer', task('Shown first', 'todo', 1));
    await db.write('tasks/older', task('Shown second', 'todo', 9));
    await app.open('/tasks');
    await screen.getByRole('button', 'Delete "Shown second"').tap();
    await screen.getByText('Shown second').waitFor({ state: 'hidden' });
    await browser.reload();

    await expect(screen.getByRole('region', 'To do').getByRole('listitem')).toHaveCount(1);
    await expect(screen.getByText('Shown first')).toBeVisible();
    expect(await db.read('tasks/older')).toBeNull();
  });

  test('a task from the teacher shows their name and cannot be deleted', async ({ app, screen, db }) => {
    await db.write('tasks/homework', { ...task('Worksheet 3', 'todo', 1), assignedBy: 'teacher', assignedByName: 'Ms. Cruz' });
    await app.open('/tasks');

    await expect(screen.getByRole('region', 'To do').getByText('Ms. Cruz')).toBeVisible();
    await expect(screen.getByRole('button', 'Move "Worksheet 3" to In progress')).toBeVisible();
    await expect(screen.getByRole('button', 'Delete "Worksheet 3"')).toHaveCount(0);
  });

  test('marks an unfinished late task as overdue', async ({ app, screen, db }) => {
    await db.write('tasks/late', { ...task('Late work', 'in_progress', 1), dueDate: new Date(Date.now() - 2 * day) });
    await db.write('tasks/done', { ...task('Done late', 'completed', 1), dueDate: new Date(Date.now() - 2 * day) });
    await app.open('/tasks');

    await expect(screen.getByRole('region', 'In progress')).toContainText('Overdue: ');
    await expect(screen.getByRole('region', 'Done')).toContainText('Done late');
    await expect(screen.getByRole('region', 'Done')).not.toContainText('Overdue');
  });

  test('does not add a task without a title', async ({ app, screen }) => {
    await app.open('/tasks');
    await screen.getByLabel('New task').fill('   ');

    await expect(screen.getByRole('button', 'Add task')).toBeDisabled();
  });
});
