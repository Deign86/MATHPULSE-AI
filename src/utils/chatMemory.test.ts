import { describe, expect, it } from 'vitest';
import type { ChatSession } from '../contexts/ChatContext';
import { buildPastChats, PAST_CHATS_MAX_CHARS } from './chatMemory';

const NOW = new Date(2026, 11, 28, 9, 0);
const daysAgo = (days: number) => new Date(2026, 11, 28 - days, 15, 0);

/** Alternating user and tutor messages, user first. */
const chat = (id: string, title: string, days: number, ...texts: string[]): ChatSession => ({
  id,
  title,
  date: '',
  messageCount: texts.length,
  preview: '',
  topics: [],
  createdAt: daysAgo(days),
  updatedAt: daysAgo(days),
  messages: texts.map((text, index) => ({ id: `${id}-${index}`, sender: index % 2 === 0 ? 'user' : 'ai', text, timestamp: '' })),
});

const recall = (sessions: ChatSession[], message: string, currentSessionId = 'open') =>
  buildPastChats({ sessions, currentSessionId, message, now: NOW });

describe('buildPastChats', () => {
  it('is empty when there is nothing to remember', () => {
    expect(recall([], 'hi')).toBe('');
    expect(recall([chat('open', 'Now', 0, 'hi', 'Hello!')], 'hi')).toBe('');
  });

  it('ignores chats where only the tutor spoke', () => {
    const welcomeOnly = chat('w', 'New Chat', 0, 'Welcome!');
    welcomeOnly.messages[0].sender = 'ai';
    expect(recall([welcomeOnly], 'hi')).toBe('');
  });

  it('dates recent chats so the tutor can answer "what did we do yesterday?"', () => {
    const digest = recall([
      chat('b', 'Limits', 5, 'What is a limit?', 'A value approached.'),
      chat('a', 'Annuities', 1, 'How do annuities work?', 'Equal payments.'),
    ], 'what did we do yesterday?');

    expect(digest).toContain('Today is 2026-12-28.');
    expect(digest).toContain('- "Annuities" (2026-12-27, yesterday), started with: How do annuities work?');
    expect(digest).toContain('- "Limits" (2026-12-23, 5 days ago), started with: What is a limit?');
    expect(digest.indexOf('"Annuities"')).toBeLessThan(digest.indexOf('"Limits"'));
    expect(digest).toContain('You: Equal payments.');
  });

  it('remembers by name the files a message came with', () => {
    const withPhoto = chat('a', 'Quiz review', 1, '', 'Your second step is wrong.');
    withPhoto.messages[0].files = [{ id: 'photo-0001', name: 'quiz-3.jpg', type: 'image/jpeg', parts: 1 }];
    const digest = recall([withPhoto], 'what was wrong in quiz-3?');
    expect(digest).toContain('started with: [attached quiz-3.jpg]');
    expect(digest).toContain('User: [attached quiz-3.jpg]\nYou: Your second step is wrong.');
  });

  it('counts calendar days, not 24-hour periods', () => {
    const lateLastNight = chat('a', 'Limits', 0, 'What is a limit?', 'A value.');
    lateLastNight.updatedAt = new Date(2026, 11, 27, 23, 59);
    expect(recall([lateLastNight], 'hi')).toContain('2026-12-27, yesterday');
  });

  it('finds an old exchange on the same subject behind many newer chats', () => {
    const newer = Array.from({ length: 30 }, (_, index) => chat(`n${index}`, `Fractions ${index}`, index + 1, 'Add 1/2 and 1/3', '5/6'));
    const old = chat('old', 'Business math', 90, 'My loan problem has a principal of 12000', 'Then the annuity payment is 1066.19.');
    const digest = recall([...newer, old], 'what was the annuity loan answer again?');

    expect(digest).toContain('Then the annuity payment is 1066.19.');
    expect(digest).toContain('90 days ago');
  });

  it('matches singular and plural forms', () => {
    const digest = recall([
      chat('new', 'Fractions', 1, 'Add 1/2 and 1/3', '5/6'),
      chat('old', 'Calculus', 9, 'Explain the derivative', 'It is a slope.'),
    ], 'more derivatives please');
    expect(digest).toContain('You: It is a slope.');
  });

  it('keeps what the user said about themselves, whatever the message is', () => {
    const digest = recall([
      chat('new', 'Fractions', 1, 'Add 1/2 and 1/3', '5/6'),
      chat('mid', 'Exam', 3, 'I have a calculus exam on Friday', 'Let us review.'),
      chat('old', 'Hello', 20, 'My name is Rai and I prefer short answers', 'Got it!'),
    ], 'solve 2x = 4');

    expect(digest).toContain('- I have a calculus exam on Friday ["Exam" (2026-12-25, 3 days ago)]');
    expect(digest).toContain('- My name is Rai and I prefer short answers');
  });

  it('does not list ordinary questions as facts about the user', () => {
    const digest = recall([chat('a', 'Algebra', 1, "I'm stuck on 2x = 4", 'Divide by 2.')], 'hi');
    expect(digest).not.toContain('Things the user said about themselves');
  });

  it('recalls the start of a long open chat, but not turns that are sent anyway', () => {
    const turns = Array.from({ length: 60 }, (_, index) => `filler ${index}`);
    turns[0] = 'My name is Rai and we are solving the ferris wheel problem';
    turns[1] = 'The ferris wheel radius is 20 m.';
    turns[58] = 'ferris wheel question at the end';
    const digest = recall([chat('open', 'Trig', 0, ...turns)], 'what was the ferris wheel radius?');

    expect(digest).toContain('[Earlier in this same chat]');
    expect(digest).toContain('The ferris wheel radius is 20 m.');
    expect(digest).toContain('- My name is Rai');
    expect(digest).not.toContain('question at the end');
  });

  it('never exceeds what the backend accepts', () => {
    const long = 'annuity '.repeat(2000);
    const sessions = Array.from({ length: 200 }, (_, index) => chat(`c${index}`, long, index, `My name is ${long}`, long, long, long));
    const digest = recall(sessions, 'annuity');
    expect(digest.length).toBeLessThanOrEqual(PAST_CHATS_MAX_CHARS);
    expect(digest).toContain('Recent chats, newest first:');
    expect(digest).toContain('Earlier exchanges related');
  });

  it('copes with messages that have no words to search for', () => {
    const sessions = [chat('a', 'Limits', 1, 'What is a limit?', 'A value.')];
    for (const message of ['', '???', '😀', 'ok']) {
      expect(recall(sessions, message)).toContain('"Limits"');
    }
  });

  it('leaves the given sessions in their order', () => {
    const sessions = [chat('b', 'B', 5, 'x', 'y'), chat('a', 'A', 1, 'x', 'y')];
    recall(sessions, 'x');
    expect(sessions.map(({ id }) => id)).toEqual(['b', 'a']);
  });
});
