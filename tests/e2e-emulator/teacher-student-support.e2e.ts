import { readFile } from 'node:fs/promises';
import { expect, type Screen } from 'e2e';
import { test } from './fixtures.ts';

test.describe('teacher student support', { session: 'teacher', tags: ['teacher', 'intervention'] }, () => {
  const openClass = async (screen: Screen) => {
    await screen.getByText('Manage Class').tap();
    await screen.getByRole('button', 'Class report (PDF)').waitFor();
  };
  const openStudent = async (screen: Screen, name: string) => {
    await openClass(screen);
    await screen.getByRole('main').getByText(name).first().tap(); // the class list comes before the summary cards
    await screen.getByRole('region', 'Risk label').waitFor();
  };

  test.beforeEach(async ({ app }) => {
    await app.open('/');
  });

  test('a changed risk label is saved and shown again after a reload', async ({ screen, browser, db }) => {
    await openStudent(screen, 'Ana Reyes');
    await screen.getByRole('region', 'Risk label').getByRole('combobox').selectOption('Low Risk');
    await screen.getByText('You set this label. The AI says High Risk.').waitFor();
    await browser.reload();
    await openStudent(screen, 'Ana Reyes');

    await expect(screen.getByRole('heading', 'Risk label: Low Risk')).toBeVisible();
    expect(await db.read('riskOverrides/teacher_ana')).toMatchObject({ level: 'low' });
    expect(await db.list('riskOverrides')).toHaveLength(1);
  });

  test('an assigned task is stored for that student with the teacher as its author', async ({ screen, db }) => {
    await openStudent(screen, 'Ana Reyes');
    const tasks = screen.getByRole('region', 'Tasks');
    await tasks.getByLabel('Task title').fill('Redo item 3');
    await tasks.getByRole('button', 'Assign task').tap();
    await screen.getByText('Task assigned to Ana Reyes').waitFor();

    await expect(tasks.getByText('Redo item 3')).toBeVisible();
    const stored = await db.list('tasks');
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ userId: 'ana', title: 'Redo item 3', status: 'todo', assignedBy: 'teacher', assignedByName: 'Ms. Cruz' });
  });

  test('acknowledging resumes a paused student', async ({ screen, db }) => {
    const paused = await db.read('users/ana');
    if (!paused) throw new Error('Ana was not seeded');
    await db.write('users/ana', { ...paused, teacherAckRequired: true });
    await openStudent(screen, 'Ana Reyes');
    await screen.getByRole('button', 'Acknowledge & resume').tap();
    await screen.getByText('Progress resumed for this student.').waitFor();

    await expect(screen.getByRole('button', 'Acknowledge & resume')).toHaveCount(0);
    expect(await db.read('users/ana')).toMatchObject({ teacherAckRequired: false, teacherAcknowledged: true });
  });

  test('downloads the class report as a PDF', async ({ screen, browser }) => {
    await openClass(screen);
    const report = await browser.waitForDownload(() => screen.getByRole('button', 'Class report (PDF)').tap());

    expect(report.suggestedFilename).toMatch(/^class-report-stem-a-.*\.pdf$/);
    expect((await readFile(report.absolutePath)).subarray(0, 5).toString()).toBe('%PDF-');
  });
});
