/** @vitest-environment jsdom */
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { QuizQuestionGenerated } from '../services/apiService';
import QuestionEditor from './QuestionEditor';

const question: QuizQuestionGenerated = {
  questionType: 'multiple_choice', question: 'What is 2 + 2?', correctAnswer: '4', options: ['3', '4', '5'],
  bloomLevel: 'remember', difficulty: 'easy', topic: 'Arithmetic', points: 1, explanation: 'Add.',
};

afterEach(cleanup);

describe('QuestionEditor', () => {
  it('keeps the correct answer equal to the selected option when its text changes', () => {
    const save = vi.fn();
    render(<QuestionEditor question={question} onSave={save} onCancel={() => {}} />);
    fireEvent.change(screen.getByLabelText('Option 2'), { target: { value: 'four' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save question' }));
    expect(save).toHaveBeenCalledWith({ ...question, options: ['3', 'four', '5'], correctAnswer: 'four' });
  });

  it('requires a correct option when the AI answer matches none', () => {
    const save = vi.fn();
    render(<QuestionEditor question={{ ...question, correctAnswer: '7' }} onSave={save} onCancel={() => {}} />);
    expect(screen.getByRole('button', { name: 'Save question' })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Select the correct option.');
    fireEvent.click(screen.getByLabelText('Option 3 is correct'));
    fireEvent.click(screen.getByRole('button', { name: 'Save question' }));
    expect(save.mock.calls[0][0].correctAnswer).toBe('5');
  });

  it('rejects duplicate options and edits written answers', () => {
    const { unmount } = render(<QuestionEditor question={question} onSave={() => {}} onCancel={() => {}} />);
    fireEvent.change(screen.getByLabelText('Option 1'), { target: { value: '4 ' } });
    expect(screen.getByRole('status')).toHaveTextContent('Two options are the same.');
    unmount();

    const save = vi.fn();
    render(<QuestionEditor question={{ ...question, options: null }} onSave={save} onCancel={() => {}} />);
    fireEvent.change(screen.getByLabelText('Correct answer'), { target: { value: 'four' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save question' }));
    expect(save.mock.calls[0][0]).toMatchObject({ correctAnswer: 'four', options: null });
  });
});
