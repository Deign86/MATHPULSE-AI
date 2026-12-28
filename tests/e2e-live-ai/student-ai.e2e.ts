import { expect } from 'e2e';
import { z } from 'zod';
import { test } from '../e2e-emulator/fixtures.ts';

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
