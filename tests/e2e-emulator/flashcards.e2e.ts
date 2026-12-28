import { expect } from 'e2e';
import { test } from './fixtures.ts';

test.describe('flashcards', { session: 'ana', tags: ['student', 'flashcards'] }, () => {
  const topic = 'Simple and Compound Interest';

  test('shows an answer only after the card is flipped', async ({ app, screen, browser }) => {
    await browser.route('**/api/practice/flashcards', (route) => route.fulfill({
      json: { cards: [{ front: 'What is principal?', back: 'The starting amount.' }, { front: 'What is a rate?', back: 'Interest per period.' }] },
    }));
    await app.open('/modules');
    await screen.getByRole('button', 'Practice').tap();
    await screen.getByRole('button', `Flashcards for ${topic}`).tap();
    await screen.getByText('What is principal?').waitFor();
    await screen.getByRole('button', 'Next').tap();
    await screen.getByText('What is a rate?').waitFor();
    await screen.getByRole('button', 'Show answer').tap();

    await expect(screen.getByText('Interest per period.')).toBeVisible();
    await expect(screen.getByText('The starting amount.')).toHaveCount(0);
  });

  test('says so when the AI service fails', async ({ app, screen, browser }) => {
    await browser.route('**/api/practice/flashcards', (route) => route.fulfill({ status: 400, json: { detail: 'unavailable' } }));
    await app.open('/modules');
    await screen.getByRole('button', 'Practice').tap();
    await screen.getByRole('button', `Flashcards for ${topic}`).tap();

    await expect(screen.getByText('Flashcards could not be made right now. Please try again.')).toBeVisible();
  });
});
