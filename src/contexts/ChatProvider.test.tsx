// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import type { User } from 'firebase/auth';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiServiceModule from '../services/apiService.ts';
import * as chatFileService from '../services/chatFileService.ts';
import * as chatService from '../services/chatService.ts';
import type { ChatFile, ChatMessage, ChatSession } from '../types/models';
import AuthContext, { type AuthContextType } from './AuthContext';
import { ChatProvider, useChatContext } from './ChatContext';

// SAFETY: the provider reads only the uid of the signed-in user.
const userWith = (uid: string) => ({ uid }) as User;
const ANA = userWith('ana');
const BEN = userWith('ben');

const storedChat = (userId: string): ChatSession => ({
  id: `${userId}-chat`, userId, title: `Chat of ${userId}`, messages: [], createdAt: new Date(), updatedAt: new Date(), isActive: true,
});
const storedMessage = (userId: string): ChatMessage => ({
  id: `${userId}-m`, userId, role: 'user', content: `Question from ${userId}`, timestamp: new Date(),
});

/** The tutor's side of a request the test answers by hand. */
interface PendingReply {
  write: (chunk: string) => void;
  finish: () => void;
  fail: () => void;
}

const auth: AuthContextType = { currentUser: ANA, userProfile: null, loading: false, isLoggedIn: true, userRole: 'student', refreshProfile: async () => undefined };
let signedIn = ANA;
const wrapper = ({ children }: { children: ReactNode }) => (
  <AuthContext.Provider value={{ ...auth, currentUser: signedIn }}><ChatProvider>{children}</ChatProvider></AuthContext.Provider>
);

/** Holds a user's history back until the test releases it. */
const holdHistory = () => {
  const release = new Map<string, () => void>();
  vi.spyOn(chatService, 'getUserChatSessions').mockImplementation((userId) => new Promise((resolve) => {
    release.set(userId, () => resolve([storedChat(userId)]));
  }));
  return async (userId: string) => {
    await waitFor(() => expect(release.has(userId)).toBe(true));
    await act(async () => release.get(userId)?.());
  };
};

describe('ChatProvider', () => {
  const chat = vi.fn(async (..._request: Parameters<typeof apiServiceModule.apiService.chat>) => ({ response: 'Sure!' }));
  const pastChatsSent = () => chat.mock.calls.map(([, , , options]) => options?.pastChats ?? '');

  beforeEach(() => {
    signedIn = ANA;
    chat.mockClear();
    vi.spyOn(apiServiceModule.apiService, 'chat').mockImplementation(chat);
    vi.spyOn(chatService, 'getSessionMessages').mockImplementation(async (_id, userId) => [storedMessage(userId)]);
    vi.spyOn(chatService, 'createChatSession').mockImplementation(async (userId, _title, id) => ({ ...storedChat(userId), id: id ?? 'x' }));
    vi.spyOn(chatService, 'addMessageToSession').mockImplementation(async (_id, role, content) => ({ ...storedMessage('ana'), role, content }));
    vi.spyOn(chatService, 'updateSessionTitle').mockResolvedValue();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('waits for the history before answering a message sent right after sign-in, and keeps that chat', async () => {
    const releaseHistory = holdHistory();
    const { result } = renderHook(useChatContext, { wrapper });
    let id = '';
    act(() => { id = result.current.createNewSession(); });
    let sending: Promise<void> = Promise.resolve();
    act(() => { sending = result.current.sendMessage(id, 'What is a limit?'); });
    expect(chat).not.toHaveBeenCalled();

    await releaseHistory('ana');
    await act(() => sending);

    expect(pastChatsSent()).toEqual([expect.stringContaining('Question from ana')]);
    expect(chat.mock.calls[0][1]).toEqual([]);
    expect(result.current.sessions.map((session) => session.id)).toEqual([id, 'ana-chat']);
    expect(result.current.sessions[0].messages.map(({ text }) => text)).toEqual(['What is a limit?', 'Sure!']);
  });

  it('answers without memory when the history never arrives', async () => {
    holdHistory();
    const { result } = renderHook(useChatContext, { wrapper });
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 200 });
    let id = '';
    act(() => { id = result.current.createNewSession(); });
    await act(async () => {
      const sending = result.current.sendMessage(id, 'What is a limit?');
      await vi.advanceTimersByTimeAsync(6_000);
      await sending;
    });

    expect(pastChatsSent()).toEqual(['']);
    expect(result.current.sessions[0].messages.at(-1)?.text).toBe('Sure!');
  });

  /** Opens a chat with one question that the tutor is still answering. */
  const startReply = async () => {
    vi.spyOn(chatService, 'getUserChatSessions').mockResolvedValue([]);
    const reply: PendingReply = { write: () => {}, finish: () => {}, fail: () => {} };
    chat.mockImplementationOnce((_message, _history, onChunk, options) => new Promise((resolve, reject) => {
      let text = '';
      reply.write = (chunk) => { text += chunk; onChunk?.(chunk); };
      reply.finish = () => resolve({ response: text });
      reply.fail = () => reject(new Error('connection lost'));
      options?.signal?.addEventListener('abort', () => reject(new DOMException('stopped', 'AbortError')));
    }));
    const { result } = renderHook(useChatContext, { wrapper });
    await waitFor(() => expect(result.current.sessionsLoaded).toBe(true));
    let id = '';
    act(() => { id = result.current.createNewSession(); });
    let sending: Promise<void> = Promise.resolve();
    act(() => { sending = result.current.sendMessage(id, 'Explain the derivative step-by-step'); });
    await waitFor(() => expect(chat).toHaveBeenCalledTimes(1));
    const texts = () => result.current.sessions[0].messages.map(({ text }) => text);
    return { result, id, reply, texts, settled: () => act(() => sending) };
  };

  it('shows a math reply while it is written and leaves it as the tutor wrote it', async () => {
    const { reply, texts, settled } = await startReply();
    act(() => reply.write('Which function'));
    expect(texts()).toEqual(['Explain the derivative step-by-step', 'Which function']);
    act(() => reply.write(' do you mean?'));
    reply.finish();
    await settled();

    expect(texts()).toEqual(['Explain the derivative step-by-step', 'Which function do you mean?']);
    expect(chat).toHaveBeenCalledTimes(1);
  });

  it('keeps what was written when the reply is stopped', async () => {
    const { result, reply, texts, settled } = await startReply();
    act(() => reply.write('First, recall'));
    act(() => result.current.stopReply());
    await settled();

    expect(texts()).toEqual(['Explain the derivative step-by-step', 'First, recall']);
    expect(chatService.addMessageToSession).toHaveBeenLastCalledWith(expect.any(String), 'assistant', 'First, recall', expect.any(String), undefined);
    expect(result.current.isLoading).toBe(false);
    expect(chat).toHaveBeenCalledTimes(1);
  });

  it('adds nothing when stopped before the first word', async () => {
    const { result, texts, settled } = await startReply();
    act(() => result.current.stopReply());
    await settled();
    expect(texts()).toEqual(['Explain the derivative step-by-step']);
    expect(chat).toHaveBeenCalledTimes(1);
  });

  it('replaces the reply when asked to try again', async () => {
    const deleteMessage = vi.spyOn(chatService, 'deleteMessage').mockResolvedValue();
    const { result, id, reply, texts, settled } = await startReply();
    act(() => reply.write('Bad reply'));
    reply.finish();
    await settled();
    const replacedId = result.current.sessions[0].messages[1].id;
    await act(() => result.current.retryReply(id));

    expect(texts()).toEqual(['Explain the derivative step-by-step', 'Sure!']);
    expect(chat.mock.calls[1].slice(0, 2)).toEqual(['Explain the derivative step-by-step', []]);
    await waitFor(() => expect(deleteMessage.mock.calls).toEqual([[replacedId]]));
  });

  const photo: ChatFile = { id: 'photo-0001', name: 'work.jpg', type: 'image/jpeg', parts: 1 };

  it('answers an edited message anew and forgets what came after it', async () => {
    const deleteMessage = vi.spyOn(chatService, 'deleteMessage').mockResolvedValue();
    const updateMessageContent = vi.spyOn(chatService, 'updateMessageContent').mockResolvedValue();
    const deleteChatFile = vi.spyOn(chatFileService, 'deleteChatFile').mockResolvedValue();
    const { result, id, reply, texts, settled } = await startReply();
    act(() => reply.write('First reply'));
    reply.finish();
    await settled();
    await act(() => result.current.sendMessage(id, 'And this one?', [photo]));
    const [first, ...later] = result.current.sessions[0].messages;
    await act(() => result.current.editMessage(id, first.id, '  Explain the integral  '));

    expect(texts()).toEqual(['Explain the integral', 'Sure!']);
    expect(chat.mock.calls.at(-1)?.slice(0, 2)).toEqual(['Explain the integral', []]);
    expect(updateMessageContent.mock.calls).toEqual([[first.id, 'Explain the integral']]);
    await waitFor(() => expect(deleteMessage.mock.calls.flat().sort()).toEqual(later.map((message) => message.id).sort()));
    await waitFor(() => expect(deleteChatFile.mock.calls.map(([file]) => file.id)).toEqual([photo.id]));
  });

  it('does not edit a reply, or empty a message, or edit while a reply is being written', async () => {
    const update = vi.spyOn(chatService, 'updateMessageContent').mockResolvedValue();
    const { result, id, reply, texts, settled } = await startReply();
    act(() => reply.write('First reply'));
    const [question] = result.current.sessions[0].messages;
    await act(() => result.current.editMessage(id, question.id, 'Changed'));
    reply.finish();
    await settled();
    const [, answer] = result.current.sessions[0].messages;
    await act(() => result.current.editMessage(id, answer.id, 'Changed'));
    await act(() => result.current.editMessage(id, question.id, '   '));

    expect(texts()).toEqual(['Explain the derivative step-by-step', 'First reply']);
    expect(update).not.toHaveBeenCalled();
  });

  it('sends files with their message and again with the next one, and stores them', async () => {
    vi.spyOn(chatService, 'getUserChatSessions').mockResolvedValue([]);
    const { result } = renderHook(useChatContext, { wrapper });
    await waitFor(() => expect(result.current.sessionsLoaded).toBe(true));
    let id = '';
    act(() => { id = result.current.createNewSession(); });
    await act(() => result.current.sendMessage(id, '', [photo]));
    await act(() => result.current.sendMessage(id, 'Give me a hint'));

    expect(chat.mock.calls[0][3]?.files).toEqual([photo]);
    expect(chat.mock.calls[1][1][0]).toEqual({ role: 'user', content: '', files: [photo] });
    expect(chat.mock.calls[1][3]?.files).toBeUndefined();
    expect(chatService.addMessageToSession).toHaveBeenCalledWith(id, 'user', '', expect.any(String), [photo]);
    expect(result.current.sessions[0].title).toBe('work.jpg');
  });

  it('names a chat after its first message but never replaces a chosen name', async () => {
    vi.spyOn(chatService, 'getUserChatSessions').mockResolvedValue([]);
    const { result } = renderHook(useChatContext, { wrapper });
    await waitFor(() => expect(result.current.sessionsLoaded).toBe(true));
    let named = '';
    let renamed = '';
    act(() => { named = result.current.createNewSession(); renamed = result.current.createNewSession(); });
    act(() => result.current.updateSessionTitle(renamed, 'Finals review'));
    await act(() => result.current.sendMessage(named, 'What is sin 30?'));
    await act(() => result.current.sendMessage(renamed, 'What is sin 30?'));

    const titles = Object.fromEntries(result.current.sessions.map((session) => [session.id, session.title]));
    expect(titles).toEqual({ [named]: 'Trigonometry Help', [renamed]: 'Finals review' });
    await waitFor(() => expect(vi.mocked(chatService.updateSessionTitle).mock.calls).toEqual(
      expect.arrayContaining([[renamed, 'Finals review'], [named, 'Trigonometry Help']]),
    ));
    expect(chatService.updateSessionTitle).toHaveBeenCalledTimes(2);
  });

  it('asks once more without streaming when the connection drops, without repeating text', async () => {
    const { reply, texts, settled } = await startReply();
    act(() => reply.write('Half an ans'));
    reply.fail();
    await settled();
    expect(texts()).toEqual(['Explain the derivative step-by-step', 'Sure!']);
  });

  it('says the tutor cannot be reached when every attempt fails', async () => {
    const { reply, texts, settled } = await startReply();
    chat.mockRejectedValue(new Error('offline'));
    reply.fail();
    await settled();
    expect(texts()[1]).toMatch(/can't reach the AI tutor right now/);
    chat.mockImplementation(async () => ({ response: 'Sure!' }));
  });

  it('moves a continued chat to the top', async () => {
    const releaseHistory = holdHistory();
    const { result } = renderHook(useChatContext, { wrapper });
    await releaseHistory('ana');
    act(() => { result.current.createNewSession(); });
    expect(result.current.sessions[0].id).not.toBe('ana-chat');
    await act(() => result.current.sendMessage('ana-chat', 'more'));
    expect(result.current.sessions[0].id).toBe('ana-chat');
  });

  it('never carries one account\'s chats into the next', async () => {
    const releaseHistory = holdHistory();
    const { result, rerender } = renderHook(useChatContext, { wrapper });
    await releaseHistory('ana');
    await waitFor(() => expect(result.current.sessions).toHaveLength(1));
    act(() => result.current.setActiveSessionId('ana-chat'));

    signedIn = BEN;
    rerender();
    expect(result.current.sessions).toEqual([]);
    expect(result.current.activeSessionId).toBeNull();
    await releaseHistory('ben');
    let id = '';
    act(() => { id = result.current.createNewSession(); });
    await act(() => result.current.sendMessage(id, 'Who am I?'));

    expect(pastChatsSent()[0]).toContain('Question from ben');
    expect(pastChatsSent()[0]).not.toContain('ana');
  });

  it('ignores a history that arrives after its owner signed out', async () => {
    const releaseHistory = holdHistory();
    const { result, rerender } = renderHook(useChatContext, { wrapper });
    await waitFor(() => expect(chatService.getUserChatSessions).toHaveBeenCalledWith('ana'));
    signedIn = BEN;
    rerender();
    await releaseHistory('ben');
    await releaseHistory('ana');

    await waitFor(() => expect(result.current.sessions.map((session) => session.id)).toEqual(['ben-chat']));
  });
});
