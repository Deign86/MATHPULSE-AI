import type * as emulator from './firebaseEmulators.ts';

interface PastChat {
  id: string;
  userId: string;
  title: string;
  daysAgo: number;
  /** Alternating user and tutor messages, user first. */
  messages: string[];
}

/** Stores a finished conversation the way the app does. */
export const writeChat = async (db: Pick<typeof emulator, 'write'>, { id, userId, title, daysAgo, messages }: PastChat): Promise<void> => {
  const start = Date.now() - daysAgo * 86_400_000;
  await db.write(`chatSessions/${id}`, { id, userId, title, messages: [], isActive: true, createdAt: new Date(start), updatedAt: new Date(start + messages.length * 1000) });
  // Written newest first, so a screen that relied on storage order would show them backwards.
  for (const [index, content] of [...messages.entries()].reverse()) {
    await db.write(`chatMessages/${id}-${index}`, { id: `${id}-${index}`, sessionId: id, userId, role: index % 2 === 0 ? 'user' : 'assistant', content, timestamp: new Date(start + index * 1000) });
  }
};

export const composer = 'Ask me anything about math...';
