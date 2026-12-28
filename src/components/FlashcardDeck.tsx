import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react';
import type { Flashcard } from '../services/practiceService';
import MathText from './MathText';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';

interface FlashcardDeckProps {
  topic: string;
  cards: readonly Flashcard[];
  onClose: () => void;
}

const FlashcardDeck: React.FC<FlashcardDeckProps> = ({ topic, cards, onClose }) => {
  const [cardIndex, setCardIndex] = useState(0);
  const [showBack, setShowBack] = useState(false);
  const card = cards[cardIndex];

  const goTo = (nextIndex: number) => {
    setCardIndex(nextIndex);
    setShowBack(false);
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogTitle className="pr-8">{topic}</DialogTitle>
        <DialogDescription>Card {cardIndex + 1} of {cards.length}. Answer in your head, then flip.</DialogDescription>
        <button
          type="button"
          aria-label={showBack ? 'Show question' : 'Show answer'}
          onClick={() => setShowBack((shown) => !shown)}
          className={`w-full min-h-56 rounded-2xl border-2 p-6 flex flex-col items-center justify-center gap-3 text-center transition-colors ${
            showBack ? 'bg-emerald-50 border-emerald-300' : 'bg-indigo-50 border-indigo-200'
          }`}
        >
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">{showBack ? 'Answer' : 'Question'}</span>
          <span className="text-base font-semibold text-[#0a1628] break-words max-w-full"><MathText>{showBack ? card.back : card.front}</MathText></span>
          <span className="inline-flex items-center gap-1 text-xs text-slate-500"><RotateCcw size={12} /> Tap to flip</span>
        </button>
        <div className="flex justify-between gap-2">
          <Button variant="outline" disabled={cardIndex === 0} onClick={() => goTo(cardIndex - 1)}><ArrowLeft size={14} /> Previous</Button>
          {cardIndex === cards.length - 1
            ? <Button onClick={onClose}>Finish</Button>
            : <Button onClick={() => goTo(cardIndex + 1)}>Next <ArrowRight size={14} /></Button>}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default FlashcardDeck;
