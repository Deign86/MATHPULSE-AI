import { expect } from 'e2e';
import { z } from 'zod';
import { test } from '../e2e-emulator/fixtures.ts';

const generatedQuiz = z.object({
  questions: z.array(z.object({
    question: z.string().min(1),
    correctAnswer: z.string().min(1),
    options: z.array(z.string().min(1)).length(4),
    explanation: z.string().min(1),
  }).refine((question) => question.options.includes(question.correctAnswer), 'the answer is not one of the options')).length(5),
});

test.describe('teacher AI generation', { session: 'teacher', tags: ['teacher', 'live-ai'] }, () => {
  test('a generated quiz is complete and every multiple choice answer is one of its options', async ({ app, screen, db }) => {
    await app.open('/');
    await screen.getByRole('button', 'AI Quiz Maker').tap();
    await screen.getByRole('button', 'Next: Select Topics').tap();
    await screen.getByRole('button', /^General Mathematics - Financial Mathematics/).tap();
    await screen.getByText('Simple and Compound Interest').tap();
    await screen.getByRole('button', 'Next: Question Style').tap();
    await screen.getByRole('button', /^Next: Preview/).tap();
    await screen.getByRole('button', 'Generate Quiz').tap();
    await expect.poll(() => db.list('generatedQuizzes'), { timeout: 180_000 }).toHaveLength(1);

    const [quiz] = await db.list('generatedQuizzes');
    expect(generatedQuiz.safeParse(quiz).error?.issues ?? []).toEqual([]);
  });
});
