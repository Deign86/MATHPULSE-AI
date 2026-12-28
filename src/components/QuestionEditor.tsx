import React, { useId, useState } from 'react';
import type { QuizQuestionGenerated } from '../services/apiService';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';

const MAX_POINTS = 100;

const sameText = (left: string, right: string) => left.trim().toLowerCase() === right.trim().toLowerCase();

interface QuestionEditorProps {
  question: QuizQuestionGenerated;
  onSave: (question: QuizQuestionGenerated) => void;
  onCancel: () => void;
}

const QuestionEditor: React.FC<QuestionEditorProps> = ({ question, onSave, onCancel }) => {
  const fieldId = useId();
  const [text, setText] = useState(question.question);
  const [choices, setChoices] = useState(question.options ?? []);
  const [correctChoice, setCorrectChoice] = useState(() =>
    (question.options ?? []).findIndex((choice) => sameText(choice, question.correctAnswer)));
  const [answer, setAnswer] = useState(question.correctAnswer);
  const [explanation, setExplanation] = useState(question.explanation);
  const [points, setPoints] = useState(String(question.points));

  const hasChoices = choices.length > 0;
  const correctAnswer = (hasChoices ? choices[correctChoice] ?? '' : answer).trim();
  const pointValue = Number(points);

  let problem = '';
  if (!text.trim()) problem = 'Write the question.';
  else if (choices.some((choice) => !choice.trim())) problem = 'Fill in every option.';
  else if (choices.some((choice, index) => choices.findIndex((other) => sameText(other, choice)) !== index)) problem = 'Two options are the same.';
  else if (!correctAnswer) problem = hasChoices ? 'Select the correct option.' : 'Write the correct answer.';
  else if (!Number.isInteger(pointValue) || pointValue < 1 || pointValue > MAX_POINTS) problem = `Points must be a whole number from 1 to ${MAX_POINTS}.`;

  return (
    <form
      className="p-3.5 sm:p-5 space-y-3 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        if (problem) return;
        onSave({
          ...question,
          question: text.trim(),
          options: hasChoices ? choices.map((choice) => choice.trim()) : question.options,
          correctAnswer,
          explanation: explanation.trim(),
          points: pointValue,
        });
      }}
    >
      <label className="block space-y-1 font-semibold text-slate-700">
        Question
        <Textarea value={text} rows={3} onChange={(event) => setText(event.target.value)} className="font-normal" />
      </label>

      {hasChoices ? (
        <fieldset className="space-y-2">
          <legend className="font-semibold text-slate-700 mb-1">Options (select the correct one)</legend>
          {choices.map((choice, index) => (
            <div key={index} className="flex items-center gap-2">
              <input
                type="radio"
                name={`${fieldId}-correct`}
                aria-label={`Option ${index + 1} is correct`}
                checked={correctChoice === index}
                onChange={() => setCorrectChoice(index)}
                className="w-4 h-4 accent-emerald-600 shrink-0"
              />
              <Input
                aria-label={`Option ${index + 1}`}
                value={choice}
                onChange={(event) => setChoices(choices.map((current, position) => (position === index ? event.target.value : current)))}
              />
            </div>
          ))}
        </fieldset>
      ) : (
        <label className="block space-y-1 font-semibold text-slate-700">
          Correct answer
          <Input value={answer} onChange={(event) => setAnswer(event.target.value)} className="font-normal" />
        </label>
      )}

      <label className="block space-y-1 font-semibold text-slate-700">
        Explanation
        <Textarea value={explanation} rows={2} onChange={(event) => setExplanation(event.target.value)} className="font-normal" />
      </label>
      <label className="block space-y-1 font-semibold text-slate-700 w-28">
        Points
        <Input type="number" min={1} max={MAX_POINTS} value={points} onChange={(event) => setPoints(event.target.value)} className="font-normal" />
      </label>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" disabled={Boolean(problem)}>Save question</Button>
        <Button type="button" size="sm" variant="outline" onClick={onCancel}>Cancel</Button>
        {problem && <p role="status" className="text-xs text-rose-700">{problem}</p>}
      </div>
    </form>
  );
};

export default QuestionEditor;
