/** @vitest-environment jsdom */
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FlashcardDeck from './FlashcardDeck';

afterEach(cleanup);

describe('FlashcardDeck', () => {
  it('hides the answer until flipped, and again on the next card', () => {
    const close = vi.fn();
    render(<FlashcardDeck topic="Annuities" cards={[{ front: 'First question', back: 'First answer' }, { front: 'Second question', back: 'Second answer' }]} onClose={close} />);
    expect(screen.queryByText('First answer')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show answer' }));
    expect(screen.getByText('First answer')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    expect(screen.getByText('Second question')).toBeInTheDocument();
    expect(screen.queryByText('Second answer')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    expect(close).toHaveBeenCalledOnce();
  });
});
