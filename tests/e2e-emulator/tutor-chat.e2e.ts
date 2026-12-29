import { expect } from 'e2e';
import type { Browser } from '@e2e-dev/web';
import { z } from 'zod';
import { test } from './fixtures.ts';
import { composer, writeChat } from './tutorChat.ts';

const chatFile = z.strictObject({ id: z.string(), name: z.string(), type: z.string(), parts: z.number() });
const chatRequest = z.object({
  message: z.string(),
  files: z.array(chatFile).default([]),
  history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string(), files: z.array(chatFile).optional() })),
  pastChats: z.string().default(''),
});

/** Answers every tutor request with "Reply N." and collects what the app sent. */
const answerChat = async (browser: Browser): Promise<z.infer<typeof chatRequest>[]> => {
  const sent: z.infer<typeof chatRequest>[] = [];
  await browser.route('**/api/chat/stream', async (route) => {
    if (route.request.method !== 'POST') {
      await route.fallback();
      return;
    }
    sent.push(chatRequest.parse(JSON.parse(route.request.postData ?? '{}')));
    await route.fulfill({
      status: 200,
      headers: { 'content-type': 'text/event-stream', 'access-control-allow-origin': '*' },
      body: `event: chunk\ndata: {"chunk":"Reply ${sent.length}."}\n\nevent: end\ndata: done\n\n`,
    });
  });
  return sent;
};

const annuities = { id: 'loan', userId: 'ana', title: 'Annuities', daysAgo: 1, messages: ['Call me Annie. How do I find a jeepney loan payment?', 'Use the annuity formula.', 'I got 1066.19', 'That is right.'] };

test.describe('tutor chat', { session: 'ana', tags: ['student', 'chat'] }, () => {
  for (const message of ['hello', 'I am nervous about tomorrow', 'What did we talk about yesterday?', 'di ko gets']) {
    test(`the tutor itself answers "${message}"`, async ({ app, screen, browser }) => {
      const sent = await answerChat(browser);
      await app.open('/chat');
      await screen.getByPlaceholder(composer).fill(message);
      await screen.getByRole('button', 'Send message').tap();

      await expect(screen.getByText('Reply 1.', { exact: true }).last()).toBeVisible();
      expect(sent.map((request) => request.message)).toEqual([message]);
    });
  }

  test('a new chat remembers this student\'s earlier chats and nobody else\'s', async ({ app, screen, browser, db }) => {
    await writeChat(db, annuities);
    await writeChat(db, { id: 'bens', userId: 'ben', title: 'Private to Ben', daysAgo: 0, messages: ['Ben asks about matrices', 'Matrices are grids.'] });
    const sent = await answerChat(browser);
    await app.open('/chat');
    await screen.getByRole('button', 'New chat').tap();
    await screen.getByPlaceholder(composer).fill('What was my loan answer?');
    await screen.getByRole('button', 'Send message').tap();
    await screen.getByText('Reply 1.', { exact: true }).last().waitFor();

    expect(sent[0].pastChats).toContain('I got 1066.19');
    expect(sent[0].pastChats).toContain('- Call me Annie.');
    expect(sent[0].pastChats).toContain('yesterday');
    expect(sent[0].pastChats).not.toContain('Ben');
    expect(sent[0].history.map(({ role }) => role)).toEqual(['assistant']);
  });

  test('an earlier chat can be reopened and continued', async ({ app, screen, browser, db }) => {
    await writeChat(db, annuities);
    const sent = await answerChat(browser);
    await app.open('/chat');
    await screen.getByText('Annuities', { exact: true }).first().tap();
    await screen.getByPlaceholder(composer).fill('yes');
    await screen.getByRole('button', 'Send message').tap();
    await screen.getByText('Reply 1.', { exact: true }).last().waitFor();

    expect(sent[0].message).toBe('yes');
    expect(sent[0].history.map(({ content }) => content)).toEqual(annuities.messages);
    await expect.poll(async () => (await db.list('chatMessages')).filter(({ sessionId }) => sessionId === 'loan').length).toBe(6);
  });

  test('a conversation survives a reload and stays one chat', async ({ app, screen, browser, db }) => {
    const sent = await answerChat(browser);
    await app.open('/chat');
    for (const [index, message] of ['What is a limit?', 'why?'].entries()) {
      await screen.getByPlaceholder(composer).fill(message);
      await screen.getByRole('button', 'Send message').tap();
      await screen.getByText(`Reply ${index + 1}.`, { exact: true }).last().waitFor();
    }
    expect(sent[1].history.slice(-2)).toEqual([{ role: 'user', content: 'What is a limit?' }, { role: 'assistant', content: 'Reply 1.' }]);
    await expect.poll(async () => (await db.list('chatMessages')).length).toBe(5);
    await browser.reload();

    await screen.getByRole('button', 'New chat').tap();
    await screen.getByPlaceholder(composer).fill('hi again');
    await screen.getByRole('button', 'Send message').tap();
    await screen.getByText('Reply 3.', { exact: true }).last().waitFor();
    expect(sent[2].pastChats.match(/started with: What is a limit\?/g)).toHaveLength(1);
    expect((await db.list('chatSessions')).length).toBe(2);
  });

  test('deleting a chat makes the tutor forget it', async ({ app, screen, browser, db }) => {
    await writeChat(db, annuities);
    await writeChat(db, { id: 'kept', userId: 'ana', title: 'Limits', daysAgo: 3, messages: ['What is a limit?', 'A value approached.'] });
    const sent = await answerChat(browser);
    await app.open('/chat');
    await screen.getByRole('button', 'Delete conversation: Annuities').tap();
    await screen.getByRole('button', 'Delete', { exact: true }).tap();
    await screen.getByRole('button', 'Delete conversation: Annuities').waitFor({ state: 'hidden' });
    await expect.poll(async () => (await db.read('chatSessions/loan'))?.isActive).toBe(false);
    await browser.reload();
    await screen.getByRole('button', 'New chat').tap();
    await screen.getByPlaceholder(composer).fill('What was my loan answer?');
    await screen.getByRole('button', 'Send message').tap();
    await screen.getByText('Reply 1.', { exact: true }).last().waitFor();

    expect(sent[0].pastChats).toContain('What is a limit?');
    expect(sent[0].pastChats).not.toContain('loan');
  });

  test('the floating tutor remembers too', async ({ app, screen, browser, db }) => {
    await writeChat(db, annuities);
    const sent = await answerChat(browser);
    await app.open('/');
    await screen.getByRole('button', 'Open AI tutor chat').tap();
    const panel = screen.getByRole('dialog', 'AI tutor chat');
    await panel.getByRole('textbox').fill('hello');
    await panel.getByRole('textbox').press('Enter');
    await panel.getByText('Reply 1.', { exact: true }).last().waitFor();

    expect(sent[0].pastChats).toContain('"Annuities"');
  });

  test('trying again replaces the reply, on screen and in storage', async ({ app, screen, browser, db }) => {
    await writeChat(db, annuities);
    const sent = await answerChat(browser);
    await app.open('/chat');
    await screen.getByText('Annuities', { exact: true }).first().tap();
    await screen.getByRole('button', 'Try again').tap();
    await screen.getByText('Reply 1.', { exact: true }).last().waitFor();

    expect(sent[0].message).toBe('I got 1066.19');
    expect(sent[0].history).toHaveLength(2);
    await expect(screen.getByText('That is right.', { exact: true })).toHaveCount(0);
    await expect.poll(async () => (await db.list('chatMessages')).map(({ content }) => String(content)).sort())
      .toEqual([...annuities.messages.slice(0, 3), 'Reply 1.'].sort());
  });

  test('editing a message replaces what followed it, on screen and in storage', async ({ app, screen, browser, db }) => {
    await writeChat(db, annuities);
    const sent = await answerChat(browser);
    await app.open('/chat');
    await screen.getByText('Annuities', { exact: true }).first().tap();
    await screen.getByText('I got 1066.19', { exact: true }).last().hover();
    await screen.getByRole('button', 'Edit message').last().tap();
    await screen.getByRole('textbox', 'Edit your message').press('Escape');
    await expect(screen.getByText('I got 1066.19', { exact: true }).last()).toBeVisible();

    await screen.getByRole('button', 'Edit message').first().tap();
    await screen.getByRole('textbox', 'Edit your message').fill('How do I find a tricycle loan payment?');
    await screen.getByRole('textbox', 'Edit your message').press('Enter');
    await screen.getByText('Reply 1.', { exact: true }).last().waitFor();

    expect(sent.map(({ message, history }) => [message, history])).toEqual([['How do I find a tricycle loan payment?', []]]);
    await expect(screen.getByText('I got 1066.19', { exact: true })).toHaveCount(0);
    await expect.poll(async () => (await db.list('chatMessages')).map(({ content }) => String(content)).sort())
      .toEqual(['How do I find a tricycle loan payment?', 'Reply 1.']);
  });

  test('a renamed chat keeps its name and its place', async ({ app, screen, browser, db }) => {
    await writeChat(db, annuities);
    await writeChat(db, { id: 'newer', userId: 'ana', title: 'Limits', daysAgo: 0, messages: ['What is a limit?', 'A value approached.'] });
    const sent = await answerChat(browser);
    await app.open('/chat');
    const rename = screen.getByRole('button', 'Rename conversation: Annuities');
    const name = screen.getByRole('textbox', 'Conversation name');
    await rename.tap();
    await name.fill('Never mind');
    await name.press('Escape');
    await rename.tap();
    await name.fill('Jeepney loan');
    await name.press('Enter');
    await expect.poll(async () => (await db.read('chatSessions/loan'))?.title).toBe('Jeepney loan');
    await browser.reload();

    const chats = screen.getByRole('button', /^Open conversation/);
    await expect(chats).toHaveCount(2);
    await expect(chats.first()).toContainText('Limits');
    await chats.last().tap();
    await screen.getByPlaceholder(composer).fill('thanks');
    await screen.getByRole('button', 'Send message').tap();
    await screen.getByText('Reply 1.', { exact: true }).last().waitFor();
    expect(sent).toHaveLength(1);
    await expect(chats.first()).toContainText('Jeepney loan');
  });

  test('a photo and a document are sent, kept after a reload, and removed with the chat', async ({ app, screen, browser, db }) => {
    const sent = await answerChat(browser);
    await app.open('/chat');
    const picker = browser.locator('input[type="file"][accept*=".pdf"]').first();
    await picker.setInputFiles('tests/e2e-live-ai/files/my-solution.jpg');
    await picker.setInputFiles('tests/e2e-live-ai/files/worksheet.pdf');
    await picker.setInputFiles({ name: 'old.doc', mimeType: 'application/msword', buffer: Buffer.from('x') });
    await expect(screen.getByRole('alert')).toContainText(/old\.doc can't be read here/);
    await screen.getByRole('button', 'Remove worksheet.pdf').waitFor();
    await screen.getByRole('button', 'Send message').tap();
    await screen.getByText('Reply 1.', { exact: true }).last().waitFor();

    const [{ message, files }] = sent;
    expect([message, files.map(({ name, type }) => [name, type])]).toEqual(['', [['my-solution.jpg', 'image/jpeg'], ['worksheet.pdf', 'application/pdf']]]);
    const parts = async () => (await db.list('chatMessages')).filter((entry) => !entry.sessionId);
    expect((await parts()).map(({ userId }) => userId)).toEqual(['ana', 'ana']);

    await browser.reload();
    await screen.getByText('my-solution.jpg', { exact: true }).first().tap();
    // The phone stored this photo sideways, so an upright one is wider than it is tall.
    const photo = browser.locator('img[alt="my-solution.jpg"]');
    await photo.waitFor();
    expect(await browser.evaluate(() => {
      const image = document.querySelector<HTMLImageElement>('img[alt="my-solution.jpg"]');
      return [image?.naturalWidth, image?.naturalHeight];
    })).toEqual([1200, 900]);
    await screen.getByRole('button', 'Download worksheet.pdf').waitFor();
    await screen.getByPlaceholder(composer).fill('and the next step?');
    await screen.getByRole('button', 'Send message').tap();
    await screen.getByText('Reply 2.', { exact: true }).last().waitFor();
    expect(sent[1].history.flatMap((turn) => turn.files ?? [])).toEqual(files);

    await screen.getByRole('button', 'Delete conversation: my-solution.jpg').tap();
    await screen.getByRole('button', 'Delete', { exact: true }).tap();
    await expect.poll(async () => (await parts()).length).toBe(0);
  });

  test('the floating tutor takes files and edits too', async ({ app, screen, browser }) => {
    const sent = await answerChat(browser);
    await app.open('/');
    await screen.getByRole('button', 'Open AI tutor chat').tap();
    const panel = screen.getByRole('dialog', 'AI tutor chat');
    await browser.locator('[role="dialog"] input[type="file"]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('f(x) = 2x') });
    await panel.getByRole('button', 'Remove notes.txt').waitFor();
    await panel.getByRole('textbox').fill('Explain this');
    await panel.getByRole('button', 'Send message').tap();
    await panel.getByText('Reply 1.', { exact: true }).last().waitFor();
    await panel.getByText('Explain this', { exact: true }).hover();
    await panel.getByRole('button', 'Edit message').tap();
    await panel.getByRole('textbox', 'Edit your message').press('Escape');
    await expect(panel).toBeVisible();
    await panel.getByRole('button', 'Edit message').tap();
    await panel.getByRole('textbox', 'Edit your message').fill('Explain it simply');
    await panel.getByRole('button', 'Send edit').tap();
    await panel.getByText('Reply 2.', { exact: true }).last().waitFor();

    expect(sent.map(({ message, files }) => [message, files.map(({ name }) => name)])).toEqual([['Explain this', ['notes.txt']], ['Explain it simply', ['notes.txt']]]);
  });

  test('Shift+Enter writes a second line and Enter sends both', async ({ app, screen, browser }) => {
    const sent = await answerChat(browser);
    await app.open('/chat');
    const input = screen.getByPlaceholder(composer);
    await input.fill('x + y = 5');
    await input.press('Shift+Enter');
    await browser.keyboard.type('x - y = 1');
    await input.press('Enter');
    await screen.getByText('Reply 1.', { exact: true }).last().waitFor();

    expect(sent.map(({ message }) => message)).toEqual(['x + y = 5\nx - y = 1']);
    await expect(input).toHaveValue('');
  });

  test('a reply can be stopped before it arrives', async ({ app, screen, browser }) => {
    let release = () => {};
    const released = new Promise<void>((resolve) => { release = resolve; });
    await browser.route('**/api/chat/stream', async (route) => {
      await released;
      await route.abort();
    });
    await app.open('/chat');
    await screen.getByPlaceholder(composer).fill('hello');
    await screen.getByRole('button', 'Send message').tap();
    await screen.getByRole('button', 'Stop reply').tap();

    await expect(screen.getByRole('button', 'Try again')).toBeVisible();
    await expect(screen.getByRole('button', 'Send message')).toBeVisible();
    release();
  });

  test('says the tutor is unavailable when the service fails', async ({ app, screen, browser }) => {
    await browser.route('**/api/chat**', (route) => route.fulfill({ status: 400, headers: { 'access-control-allow-origin': '*' }, json: { detail: 'unavailable' } }));
    await app.open('/chat');
    await screen.getByPlaceholder(composer).fill('What did we do yesterday?');
    await screen.getByRole('button', 'Send message').tap();

    await expect(screen.getByText(/can't reach the AI tutor right now/).last()).toBeVisible();
    await expect(screen.getByText(/math scope|math-only/)).toHaveCount(0);
  });
});
