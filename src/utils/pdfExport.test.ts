import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createClassReportPdf, createGradesPdf, createWorksheetPdf } from './pdfExport';

const countPdfPages = (pdfBytes: Uint8Array): number => {
  const pdfText = new TextDecoder().decode(pdfBytes);
  return pdfText.match(/\/Type\s*\/Page\b/g)?.length ?? 0;
};

const readPdfText = async (pdf: Blob): Promise<string> => {
  const pdfBytes = new Uint8Array(await pdf.arrayBuffer());
  return new TextDecoder().decode(pdfBytes);
};

describe('createGradesPdf', () => {
  it('creates multiple pages with numbered footers for long quiz lists', async () => {
    const quizRows = Array.from({ length: 80 }, (_unused, index) => ({
      title: `Quiz ${index + 1}`,
      subject: 'General Mathematics',
      score: 80 + (index % 20),
      date: '2026-09-21',
      type: 'Practice',
      status: 'Completed',
    }));

    const pdf = await createGradesPdf({
      studentName: 'Ada Lovelace',
      exportDate: '2026-09-21',
      subjectFilter: 'all',
      typeFilter: 'all',
      subjectRows: [{ subject: 'General Mathematics', average: 92 }],
      quizRows,
    });
    const pdfBytes = new Uint8Array(await pdf.arrayBuffer());
    const pageCount = countPdfPages(pdfBytes);
    const pdfText = new TextDecoder().decode(pdfBytes);

    expect(pageCount).toBeGreaterThan(1);
    expect(pdfText).toContain(`Page 1 of ${pageCount}`);
    expect(pdfText).toContain(`Page ${pageCount} of ${pageCount}`);
  });

  it('creates one empty-state page when both row sets are empty', async () => {
    const pdf = await createGradesPdf({
      studentName: 'Ada Lovelace',
      exportDate: '2026-09-21',
      subjectFilter: 'all',
      typeFilter: 'all',
      subjectRows: [],
      quizRows: [],
    });
    const pdfText = await readPdfText(pdf);
    const pdfBytes = new Uint8Array(await pdf.arrayBuffer());

    expect(countPdfPages(pdfBytes)).toBe(1);
    expect(pdfText).toContain('No grade data available for the selected filters.');
  });

  it('renders LaTeX in text and table cells as plain text', async () => {
    const pdf = await createGradesPdf({
      studentName: 'Ada Lovelace',
      exportDate: '2026-09-21',
      subjectFilter: '$G = r \\times d$',
      typeFilter: 'all',
      subjectRows: [],
      quizRows: [
        {
          title: '$\\frac{1}{2}$ Fractions',
          subject: 'General Mathematics',
          score: 90,
          date: '2026-09-21',
          type: 'Practice',
          status: 'Completed',
        },
      ],
    });
    const pdfText = await readPdfText(pdf);

    expect(pdfText).toContain('Subject Filter: G = r');
    expect(pdfText).toContain('1/2 Fractions');
    expect(pdfText).not.toContain('\\times');
    expect(pdfText).not.toContain('\\frac');
  });

  it('keeps jsPDF and AutoTable out of the initial module imports', () => {
    const source = readFileSync(new URL('./pdfExport.ts', import.meta.url), 'utf8');

    expect(source).toContain("Promise.all([import('jspdf'), import('jspdf-autotable')])");
    expect(source).not.toMatch(/from\s+['"]jspdf(?:-autotable)?['"]/);
  });
});

describe('createClassReportPdf', () => {
  it('lists every student with their risk label and the class average', async () => {
    const pdfText = await readPdfText(await createClassReportPdf({
      className: 'Grade 11 - STEM A',
      teacherName: 'Ms. Cruz',
      exportDate: '2026-12-28',
      classAverage: 71.6,
      students: [
        { name: 'Ada Lovelace', lrn: '123456789012', score: 91, risk: 'Low Risk', weakestTopic: 'Logic' },
        { name: 'Alan Turing', score: null, risk: 'High Risk', weakestTopic: 'Functions' },
      ],
      topics: [{ name: 'Annuities', average: 48 }],
    }));

    for (const text of ['Class Report', '72%', 'Ada Lovelace', '123456789012', 'Alan Turing', 'No scores', 'High Risk', 'Annuities', '48%']) {
      expect(pdfText).toContain(text);
    }
  });
});

describe('createWorksheetPdf', () => {
  it('keeps the answers on a separate key after the questions', async () => {
    const pdf = await createWorksheetPdf({
      title: 'Functions Quiz',
      gradeLevel: 'Grade 11',
      exportDate: '2026-12-28',
      questions: [
        { question: 'Evaluate $f(2)$', options: ['A. 4', 'B. 6'], correctAnswer: 'KEY-ONE', points: 2 },
        { question: 'State the domain.', correctAnswer: 'KEY-TWO', points: 3 },
      ],
    });
    const pdfText = await readPdfText(pdf);

    expect(countPdfPages(new Uint8Array(await pdf.arrayBuffer()))).toBe(2);
    expect(pdfText.indexOf('State the domain.')).toBeLessThan(pdfText.indexOf('Answer Key'));
    expect(pdfText.indexOf('KEY-ONE')).toBeGreaterThan(pdfText.indexOf('Answer Key'));
    expect(pdfText).toContain('B. 6');
  });
});
