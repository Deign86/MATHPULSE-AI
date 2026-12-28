import { expect } from 'e2e';
import { z } from 'zod';
import { test } from '../e2e-emulator/fixtures.ts';
import { composer, writeChat } from '../e2e-emulator/tutorChat.ts';

const practiceSession = z.object({
  questions: z.array(z.object({
    question: z.string().min(1),
    options: z.array(z.string().min(1)).length(4).refine((options) => new Set(options).size === 4, 'an option is repeated'),
    correct_index: z.number().int().min(0).max(3),
    explanation: z.string().min(1),
  })).length(5),
});

/** Markup that shows up on screen when a reply was not turned into formatted text. */
const rawMarkup = /\*\*|\\\(|\\\[|\\frac|<think|```/;

test.describe('student AI generation', { session: 'ana', tags: ['student', 'live-ai'] }, () => {
  test('flashcards are written for the chosen topic', async ({ app, screen }) => {
    await app.open('/modules');
    await screen.getByRole('button', 'Practice').tap();
    await screen.getByRole('button', 'Flashcards for Simple and Compound Interest').tap();
    await screen.getByText(/^Card 1 of \d+\./).waitFor({ timeout: 120_000 });
    await screen.getByRole('button', 'Show answer').tap();

    const answer = screen.getByRole('button', 'Show question');
    await expect(answer).toContainText(/^answer\s+\S.{3,}\s+tap to flip$/is);
    await expect(answer).not.toContainText(rawMarkup);
  });

  test('a practice quiz has five answerable questions', async ({ app, screen, db }) => {
    await app.open('/modules');
    await screen.getByRole('button', 'Practice').tap();
    await screen.getByRole('heading', 'Simple and Compound Interest').tap();
    await screen.getByText('Q1 of 5').waitFor({ timeout: 120_000 });

    const [session] = await db.list('practice_sessions');
    expect(practiceSession.safeParse(session).error?.issues ?? []).toEqual([]);
  });

  test('the tutor explains a definition', async ({ app, screen, browser }) => {
    await app.open('/chat');
    await screen.getByRole('button', 'New chat').tap();
    const composer = screen.getByPlaceholder('Ask me anything about math...');
    await composer.fill('What does the principal mean in simple interest?');
    await screen.getByRole('button', 'Send message').tap();
    const reply = browser.locator('.chat-markdown').last();

    // Neither the question nor the canned text shown when the service fails explains what the principal is.
    await expect(reply).toContainText(/principal.*(amount|money|borrow|invest)/is, { timeout: 120_000 });
    await expect(reply).not.toContainText(rawMarkup);
  });

  test('the tutor recalls an earlier chat and what the student said in it', async ({ app, screen, browser, db }) => {
    await writeChat(db, { id: 'loan', userId: 'ana', title: 'Loan help', daysAgo: 1, messages: ['Please call me Kulas. How do I find the monthly payment on a jeepney loan?', 'Use the annuity formula with the monthly rate.'] });
    await app.open('/chat');
    await screen.getByRole('button', 'New chat').tap();
    await screen.getByPlaceholder(composer).fill('What did we work on yesterday, and what did I ask you to call me?');
    await screen.getByRole('button', 'Send message').tap();
    await browser.locator('.chat-markdown').nth(1).waitFor({ timeout: 120_000 });

    // The question holds neither word, so they can only come from memory.
    const reply = browser.locator('.chat-markdown').last();
    await expect(reply).toContainText(/jeepney|loan/i, { timeout: 60_000 });
    await expect(reply).toContainText(/Kulas/);
  });

  test('the tutor keeps the thread of a chat and helps beyond pure math', async ({ app, screen, browser }) => {
    await app.open('/chat');
    await screen.getByRole('button', 'New chat').tap();
    const replies = browser.locator('.chat-markdown');
    const ask = async (message: string, replyNumber: number) => {
      await screen.getByPlaceholder(composer).fill(message);
      await screen.getByRole('button', 'Send message').tap();
      await replies.nth(replyNumber).waitFor({ timeout: 120_000 });
      await screen.getByText(message, { exact: true }).last().waitFor();
    };

    await ask('Hi! I have three exams on Friday, my locker code is 4271, and I am so nervous', 1);
    await expect(replies.last()).not.toContainText(/temporarily unavailable|can't reach the AI tutor/i);
    await ask('How should I split my study time?', 2);
    await expect(replies.last()).toContainText(/exam|friday|study|review/i, { timeout: 60_000 });
    await ask('what was my locker code again?', 3);
    await expect(replies.last()).toContainText(/4271/, { timeout: 60_000 });
  });

  for (const { kind, told, asked, answer } of [
    { kind: 'a birthday', told: "My lola's birthday is March 14 and I want to surprise her", asked: "when is my lola's birthday?", answer: /March 14/ },
    { kind: 'a number', told: 'My student number is 20-1187. Can you help me review functions later?', asked: 'whats my student number', answer: /20-1187/ },
    { kind: 'a combination', told: 'My padlock combination is 18-32-6 and I always forget it', asked: 'I forgot my padlock combination, what is it?', answer: /18-32-6/ },
  ].flatMap((detail) => [1, 2, 3, 4, 5, 6].map((round) => ({ ...detail, kind: `${detail.kind} (${round})` })))) {
    test(`the tutor gives back ${kind} the student told it`, async ({ app, screen, browser }) => {
      await app.open('/chat');
      await screen.getByRole('button', 'New chat').tap();
      const replies = browser.locator('.chat-markdown');
      await screen.getByPlaceholder(composer).fill(told);
      await screen.getByRole('button', 'Send message').tap();
      await replies.nth(1).waitFor({ timeout: 120_000 });
      await screen.getByPlaceholder(composer).fill(asked);
      await screen.getByRole('button', 'Send message').tap();
      await replies.nth(2).waitFor({ timeout: 120_000 });
      await expect(replies.last()).toContainText(answer, { timeout: 60_000 });
    });
  }

  test('the tutor reads a photo and a document, and still has them on the next message', async ({ app, screen, browser }) => {
    await app.open('/chat');
    await screen.getByRole('button', 'New chat').tap();
    const replies = browser.locator('.chat-markdown');
    await browser.locator('input[type="file"][accept*=".pdf"]').first().setInputFiles(['tests/e2e-live-ai/files/my-solution.jpg', 'tests/e2e-live-ai/files/worksheet.pdf']);
    await screen.getByRole('button', 'Remove worksheet.pdf').waitFor();
    await screen.getByPlaceholder(composer).fill('What equation did I start with in the photo, and which line has my first mistake?');
    await screen.getByRole('button', 'Send message').tap();
    await replies.nth(1).waitFor({ timeout: 120_000 });
    await expect(replies.last()).toContainText(/3x\s*\+\s*7\s*=\s*22/, { timeout: 60_000 });
    await screen.getByRole('button', 'Try again').waitFor({ timeout: 60_000 });

    await screen.getByPlaceholder(composer).fill('How much does the fisher borrow in the worksheet?');
    await screen.getByRole('button', 'Send message').tap();
    await replies.nth(2).waitFor({ timeout: 120_000 });
    await expect(replies.last()).toContainText(/48,?\s?250/, { timeout: 60_000 });
  });

  test('a lesson is generated from the curriculum', { timeout: 420_000 }, async ({ app, screen, browser }) => {
    // Opening a lesson also writes the next one in the background, which would double the cost of this test.
    await browser.route('**/api/rag/lesson/prefetch', (route) => route.fulfill({ status: 202, json: { status: 'skipped' } }));
    const intro = screen.getByRole('button', 'Go to Intro section');
    await app.open('/modules');
    await screen.getByRole('button', /^Patterns, Sequences, and Series/).tap();
    await screen.getByRole('button', /^(Study Materials|Review)$/).first().tap();
    await intro.waitFor({ timeout: 360_000 });
    await intro.tap();

    await expect(screen.getByText('Lesson Mission & Overview')).toBeVisible();
    // A reply that is too thin or fails the fact check is replaced with an introduction that says this.
    await expect(screen.getByText(/grounded in the DepEd Senior High School curriculum/)).toHaveCount(0);
  });
});
