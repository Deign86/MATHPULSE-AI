import { expect } from 'e2e';
import { z } from 'zod';
import { test } from '../e2e-emulator/fixtures.ts';

const written = { question: z.string().min(1), correctAnswer: z.string().min(1), explanation: z.string().min(1) };
const multipleChoice = z.object({ ...written, questionType: z.literal('multiple_choice'), options: z.array(z.string().min(1)).length(4) })
  .refine((question) => question.options.includes(question.correctAnswer), 'the answer is not one of the options');
const wordProblem = z.object({ ...written, questionType: z.literal('word_problem') });
const identification = z.object({ ...written, questionType: z.literal('identification') });
// The Quiz Maker starts with these three types selected and the backend asks for them in turn. It turns a
// multiple choice question without usable options into an identification one, so the order shows that too.
const generatedQuiz = z.object({
  questions: z.tuple([multipleChoice, wordProblem, identification, multipleChoice, wordProblem]),
});

test.describe('teacher AI generation', { session: 'teacher', tags: ['teacher', 'live-ai'] }, () => {
  test('a generated quiz has the chosen question types, each with a usable answer', async ({ app, screen, db }) => {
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
