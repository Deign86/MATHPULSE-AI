import { expect } from 'e2e';
import { test } from './fixtures.ts';

test.describe('teacher content tools', { session: 'teacher', tags: ['teacher', 'content'] }, () => {
  const question = (text: string, options: string[], correctAnswer: string) => ({
    questionType: 'multiple_choice', question: text, options, correctAnswer, bloomLevel: 'remember', difficulty: 'easy',
    topic: 'Simple and Compound Interest', points: 1, explanation: 'Because.',
  });

  test('an edited quiz question replaces only that question in the saved quiz', async ({ app, screen, browser, db }) => {
    await browser.route('**/api/quiz/generate-async', (route) => route.fulfill({ status: 404, json: { detail: 'not available' } }));
    await browser.route('**/api/quiz/generate', (route) => route.fulfill({
      json: {
        questions: [question('First question?', ['1', '2'], '1'), question('Second question?', ['3', '4'], '3')],
        totalPoints: 2,
        metadata: {
          topicsCovered: {}, difficultyBreakdown: {}, bloomTaxonomyDistribution: {}, questionTypeBreakdown: {}, gradeLevel: 'Grade 11', totalQuestions: 2,
          includesGraphQuestions: false, supplementalPurpose: '', bloomTaxonomyRationale: '', recommendedTeacherActions: [],
        },
      },
    }));
    await app.open('/');
    await screen.getByRole('button', 'AI Quiz Maker').tap();
    await screen.getByRole('button', 'Next: Select Topics').tap();
    await screen.getByRole('button', /^General Mathematics - Financial Mathematics/).tap();
    await screen.getByText('Simple and Compound Interest').tap();
    await screen.getByRole('button', 'Next: Question Style').tap();
    await screen.getByRole('button', /^Next: Preview/).tap();
    await screen.getByRole('button', 'Generate Quiz').tap();
    await screen.getByText('Second question?').tap();
    await screen.getByRole('button', 'Edit question 2').tap();
    await screen.getByLabel('Option 1', { exact: true }).fill('three');
    await screen.getByRole('button', 'Save question').tap();

    await expect.poll(() => db.list('generatedQuizzes')).toMatchObject([{
      questions: [
        { question: 'First question?', options: ['1', '2'], correctAnswer: '1' },
        { question: 'Second question?', options: ['three', '4'], correctAnswer: 'three' },
      ],
    }]);
  });

  test('a Word class record can be chosen and is sent for import', async ({ app, screen, browser }) => {
    await browser.route('**/api/upload/class-records', (route) => route.fulfill({
      json: { success: false, students: [], warnings: ['No class record table found in the Word file'] },
    }));
    await app.open('/');
    await screen.getByRole('button', 'Data Import').tap();
    await screen.getByRole('heading', 'Upload Class Record').waitFor();
    await browser.locator('input[type="file"][accept*=".xlsx"][accept*=".docx"]').setInputFiles({
      name: 'records.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from('word file'),
    });
    await screen.getByRole('heading', 'Confirm Class Records Upload').waitFor();
    const sent = browser.waitForRequest('**/api/upload/class-records');
    await screen.getByRole('button', 'Proceed & Process').tap();
    await sent;

    await expect(screen.getByText('No class record table found in the Word file').first()).toBeVisible(); // the toast and the panel both show it
  });
});
