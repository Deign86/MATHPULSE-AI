import React, { createContext, useContext, useState, useCallback, useEffect, useRef, ReactNode } from 'react';
import { useAuth } from './AuthContext.tsx';
import { toChatPreviewText } from '../utils/chatPreview';
import { formatAssistantResponseForStorage, formatAssistantResponseForStreaming, normalizeChatMarkdownForRender } from '../utils/chatMessageFormatting';
import type { ChatFile } from '../types/models';
import { buildPastChats } from '../utils/chatMemory';
import { buildChatHintCacheKey, getHintCacheResponse, isHintPrompt, setHintCacheResponse } from '../utils/hintCache';


const UNTITLED = 'New Chat';

export function generateTitleFromMessages(messages: Pick<Message, 'sender' | 'text' | 'files'>[]): string {
  const firstMessage = messages.find(m => m.sender === 'user');
  const firstUserMessage = (firstMessage?.text || firstMessage?.files?.[0]?.name || '').trim();
  if (!firstUserMessage) return UNTITLED;
  const lower = firstUserMessage.toLowerCase();

  if (/\bquadratic\b/.test(lower) || lower.includes('ax² + bx + c')) return 'Quadratic Equations Help';
  if (/\b(?:derivatives?|calculus)\b/.test(lower)) return 'Derivatives & Calculus';
  if (lower.includes('pythagor') || lower.includes('right triangle')) return 'Pythagorean Theorem';
  if (/\b(?:trig\w*|sin|cos|tan|sine|cosine|tangent)\b/.test(lower)) return 'Trigonometry Help';
  if (/\b(?:areas?|perimeters?)\b/.test(lower)) return 'Geometry - Area & Perimeter';
  if (/\balgebra/.test(lower) || (/\bsolve\b/.test(lower) && /\bx\b/.test(lower))) return 'Algebra Problem Solving';
  if (/\bfactor/.test(lower)) return 'Factoring Practice';
  if (/\b(?:graph|plot)/.test(lower)) return 'Graphing Functions';
  if (/\b(?:matrix|matrices)\b/.test(lower)) return 'Matrix Operations';
  if (/\bintegra(?:l|te)/.test(lower)) return 'Integration Problems';
  if (/\blimits?\b/.test(lower)) return 'Limits in Calculus';
  if (/\b(?:statistic|probability)/.test(lower)) return 'Statistics & Probability';

  const truncated = firstUserMessage.slice(0, 40);
  return truncated.length < firstUserMessage.length ? truncated + '...' : truncated;
}

export interface Message {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  timestamp: string;
  files?: ChatFile[];
}

export interface ChatSession {
  id: string;
  title: string;
  date: string;
  messageCount: number;
  preview: string;
  topics: string[];
  messages: Message[];
  createdAt: Date;
  updatedAt: Date;
}

interface ChatContextType {
  sessions: ChatSession[];
  activeSessionId: string | null;
  isLoading: boolean;
  loadingSessionId: string | null;
  sessionsLoaded: boolean;
  sessionsLoadError: string | null;
  retrySessionsLoad: () => void;
  setActiveSessionId: (id: string | null) => void;
  createNewSession: (firstMessage?: Message) => string;
  addMessageToSession: (sessionId: string, message: Message) => void;
  /** The files must be stored already. */
  sendMessage: (sessionId: string, userText: string, files?: ChatFile[]) => Promise<void>;
  /** Ends the reply being written and keeps what has arrived. */
  stopReply: () => void;
  /** Replaces the reply to the user's last message with a new one. */
  retryReply: (sessionId: string) => Promise<void>;
  /** Rewrites a message the user sent and answers it anew. What came after it is removed. */
  editMessage: (sessionId: string, messageId: string, text: string) => Promise<void>;
  updateSessionTitle: (sessionId: string, title: string) => void;
  deleteSession: (sessionId: string) => void;
  getActiveSession: () => ChatSession | null;
  generateTitleFromMessages: (messages: Message[]) => string;
}

const ChatContext = createContext<ChatContextType | undefined>(undefined);

type ApiServiceModule = typeof import('../services/apiService.ts');
type ChatServiceModule = typeof import('../services/chatService.ts');
type ChatFileServiceModule = typeof import('../services/chatFileService.ts');

let apiServiceModulePromise: Promise<ApiServiceModule> | null = null;
let chatServiceModulePromise: Promise<ChatServiceModule> | null = null;

const loadApiService = (): Promise<ApiServiceModule> => {
  if (!apiServiceModulePromise) {
    apiServiceModulePromise = import('../services/apiService.ts');
  }

  return apiServiceModulePromise;
};

const loadChatService = (): Promise<ChatServiceModule> => {
  if (!chatServiceModulePromise) {
    chatServiceModulePromise = import('../services/chatService.ts');
  }

  return chatServiceModulePromise;
};

const loadChatFileService = (): Promise<ChatFileServiceModule> => import('../services/chatFileService.ts');

/** Removes the stored files of messages that no longer exist. */
const deleteFilesOf = (messages: Message[]): void => {
  const files = messages.flatMap(message => message.files ?? []);
  if (files.length === 0) return;
  loadChatFileService()
    .then(({ deleteChatFile }) => Promise.all(files.map(deleteChatFile)))
    .catch(err => console.error('Error deleting chat files:', err));
};

const previewOf = ({ text, files }: Message): string => toChatPreviewText(text) || (files?.[0]?.name ?? '');

const HISTORY_LOAD_WAIT_MS = 5_000;

const TUTOR_UNREACHABLE = "I can't reach the AI tutor right now. Your message is saved in this chat, so you can try again in a moment.";

const newId = (): string => (crypto !== undefined && (crypto.randomUUID instanceof Function)
  ? crypto.randomUUID()
  : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

const timeNow = (): string => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export const useChatContext = () => {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error('useChatContext must be used within ChatProvider');
  }
  return context;
};

interface ChatProviderProps {
  children: ReactNode;
}

export const ChatProvider: React.FC<ChatProviderProps> = ({ children }) => {
  const { currentUser } = useAuth();
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingSessionId, setLoadingSessionId] = useState<string | null>(null);
  const [sessionsLoaded, setSessionsLoaded] = useState(false);
  // Issue #159: chat history load failure is surfaced distinctly from an
  // empty history so offline users see an error with retry, not a blank list.
  const [sessionsLoadError, setSessionsLoadError] = useState<string | null>(null);
  const [sessionsRetryCount, setSessionsRetryCount] = useState(0);
  const retrySessionsLoad = useCallback(() => {
    setSessionsLoadError(null);
    setSessionsRetryCount((count) => count + 1);
  }, []);
  // Map of tempId → Promise<firebaseId> for sessions being created
  const pendingSessionsRef = useRef<Map<string, Promise<string>>>(new Map());

  const sessionsRef = useRef<ChatSession[]>(sessions);
  useEffect(() => {
    sessionsRef.current = sessions;
  }, [sessions]);
  const replyAbortRef = useRef<{ sessionId: string; controller: AbortController } | null>(null);
  const sessionsOwnerRef = useRef<string | null>(null);
  const historyLoadRef = useRef<Promise<void>>(Promise.resolve());

  // Load sessions from Firebase on mount / user change
  useEffect(() => {
    const ownerId = currentUser?.uid ?? null;
    if (sessionsOwnerRef.current !== null && sessionsOwnerRef.current !== ownerId) {
      // Another account on this device must neither see these chats nor have the tutor recall them.
      replyAbortRef.current?.controller.abort();
      sessionsRef.current = [];
      setSessions([]);
      setActiveSessionId(null);
      setSessionsLoaded(false);
    }
    sessionsOwnerRef.current = ownerId;
    if (!currentUser) {
      return;
    }

    const loadSessions = async () => {
      try {
        const chatService = await loadChatService();
        const firebaseSessions = await chatService.getUserChatSessions(currentUser.uid);
        const loadedSessions: ChatSession[] = await Promise.all(
          firebaseSessions.map(async (s) => {
            const msgs = await chatService.getSessionMessages(s.id, currentUser.uid);
            const messages: Message[] = msgs.map((m) => ({
              id: m.id,
              sender: m.role === 'user' ? 'user' : 'ai',
              text: m.role === 'assistant'
                ? formatAssistantResponseForStorage(m.content)
                : m.content,
              timestamp: m.timestamp instanceof Date
                ? m.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              files: m.files,
            }));
            return {
              id: s.id,
              title: s.title,
              date: s.updatedAt instanceof Date
                ? s.updatedAt.toLocaleDateString()
                : new Date(s.updatedAt).toLocaleDateString(),
              messageCount: messages.length,
              preview: messages.length > 0
                ? (previewOf(messages[messages.length - 1]) || 'No messages yet')
                : 'No messages yet',
              topics: [],
              messages,
              createdAt: s.createdAt instanceof Date ? s.createdAt : new Date(s.createdAt),
              updatedAt: s.updatedAt instanceof Date ? s.updatedAt : new Date(s.updatedAt),
            };
          })
        );
        if (sessionsOwnerRef.current !== currentUser.uid) return;
        // A chat started while the history was loading is kept, as is a copy that has newer messages.
        const loadedIds = new Set(loadedSessions.map(session => session.id));
        const mergeLoaded = (known: ChatSession[]): ChatSession[] => [
          ...known.filter(session => !loadedIds.has(session.id)),
          ...loadedSessions.map(loaded => {
            const local = known.find(session => session.id === loaded.id);
            return local && local.messages.length > loaded.messages.length ? local : loaded;
          }),
        ];
        // A message waiting on this load reads the ref before React commits the state.
        sessionsRef.current = mergeLoaded(sessionsRef.current);
        setSessions(mergeLoaded);
        setSessionsLoadError(null);
      } catch (err) {
        if (sessionsOwnerRef.current !== currentUser.uid) return;
        console.error('Error loading chat sessions:', err);
        const message = err instanceof Error ? err.message : 'Unable to load chat history.';
        setSessionsLoadError(message);
      } finally {
        if (sessionsOwnerRef.current === currentUser.uid) setSessionsLoaded(true);
      }
    };

    historyLoadRef.current = loadSessions();
  }, [currentUser, sessionsRetryCount]);

  const createNewSession = useCallback((firstMessage?: Message): string => {
    const tempId = newId();
    const now = new Date();

    const newSession: ChatSession = {
      id: tempId,
      title: firstMessage ? generateTitleFromMessages([firstMessage]) : UNTITLED,
      date: 'Just now',
      messageCount: firstMessage ? 1 : 0,
      preview: firstMessage
        ? (toChatPreviewText(firstMessage.text) || 'Start a new conversation...')
        : 'Start a new conversation...',
      topics: [],
      messages: firstMessage ? [firstMessage] : [],
      createdAt: now,
      updatedAt: now,
    };

    setSessions(prev => [newSession, ...prev]);

    // Persist to Firebase in background, storing the promise so addMessageToSession can await it
    if (currentUser) {
      const title = firstMessage ? generateTitleFromMessages([firstMessage]) : UNTITLED;
      const firebasePromise = loadChatService()
        .then(async (chatService) => {
          const firebaseSession = await chatService.createChatSession(currentUser.uid, title, tempId);
          // Track chat session activity
          import('../services/trackingService').then(({ logChatSession }) => 
            logChatSession(currentUser.uid, firebaseSession.id, firstMessage ? 1 : 0).catch(() => {})
          );

          // If there was a first message, persist it
          if (firstMessage) {
            await chatService.addMessageToSession(
              firebaseSession.id,
              firstMessage.sender === 'user' ? 'user' : 'assistant',
              firstMessage.text,
              newId(),
            );
          }
          return firebaseSession.id;
        })
        .catch(err => {
          console.error('Error creating Firebase session:', err);
          return tempId; // fallback to tempId on error
        });
      // Store the promise so addMessageToSession can resolve temp IDs to real Firebase IDs
      pendingSessionsRef.current.set(tempId, firebasePromise);
    }

    return tempId;
  }, [currentUser]);

  // Pending writes by message id, so that removing a message cannot overtake storing it.
  const messageWritesRef = useRef<Map<string, Promise<void>>>(new Map());
  const stopReply = useCallback(() => replyAbortRef.current?.controller.abort(), []);

  const addMessageToSession = useCallback((sessionId: string, message: Message) => {
    setSessions(prev => {
      const session = prev.find(s => s.id === sessionId);
      if (!session) return prev;
      // A reply that was shown while it streamed is already in the list under the same id.
      const updatedMessages = [...session.messages.filter(m => m.id !== message.id), message];
      const updated: ChatSession = {
        ...session,
        date: 'Just now',
        messages: updatedMessages,
        messageCount: updatedMessages.length,
        preview: previewOf(message) || session.preview,
        updatedAt: new Date(),
        title: session.title === UNTITLED ? generateTitleFromMessages(updatedMessages) : session.title,
      };
      return [updated, ...prev.filter(s => s.id !== sessionId)];
    });

    // Resolve temp ID to real Firebase ID before persisting
    const resolveFirebaseId = async (sid: string): Promise<string> => {
      const pending = pendingSessionsRef.current.get(sid);
      if (pending) {
        return await pending;
      }
      return sid;
    };

    // Persist message to Firebase in background (awaiting real session ID if needed)
    const write = resolveFirebaseId(sessionId)
      .then(async (realId) => {
        const chatService = await loadChatService();
        await chatService.addMessageToSession(
          realId,
          message.sender === 'user' ? 'user' : 'assistant',
          message.text,
          message.id,
          message.files,
        );
      })
      .catch(err => console.error('Error persisting message:', err));
    messageWritesRef.current.set(message.id, write);

    // The first message names an untitled chat; a name the user chose is never replaced.
    const stored = sessionsRef.current.find(s => s.id === sessionId);
    const isUntitled = (stored?.title ?? UNTITLED) === UNTITLED;
    const newTitle = generateTitleFromMessages([...(stored?.messages ?? []), message]);
    if (isUntitled && newTitle !== UNTITLED) {
      resolveFirebaseId(sessionId)
        .then(async (realId) => {
          const chatService = await loadChatService();
          await chatService.updateSessionTitle(realId, newTitle);
        })
        .catch(err => console.error('Error updating title:', err));
    }
  }, []);

  /** Shows, streams and stores the tutor's reply to a user message that is already in the chat. */
  const requestReply = useCallback(async (sessionId: string, question: Message, isRetry: boolean) => {
    const controller = new AbortController();
    const { signal } = controller;
    replyAbortRef.current = { sessionId, controller };
    setLoadingSessionId(sessionId);
    setIsLoading(true);

    const replyId = newId();
    const timestamp = timeNow();
    const finish = (text: string) => addMessageToSession(sessionId, { id: replyId, sender: 'ai', text, timestamp });
    const showPartialReply = (text: string) => {
      if (!text.trim()) return;
      setSessions(prev => prev.map(chatSession => (chatSession.id === sessionId
        ? {
            ...chatSession,
            messages: [...chatSession.messages.filter(m => m.id !== replyId), { id: replyId, sender: 'ai', text, timestamp }],
          }
        : chatSession)));
    };

    let streamedText = '';
    try {
      const stopped = new Promise<void>(resolve => signal.addEventListener('abort', () => resolve(), { once: true }));
      // Right after sign-in the history may still be loading; the tutor waits briefly to remember it.
      await Promise.race([
        historyLoadRef.current,
        stopped,
        new Promise(resolve => setTimeout(resolve, HISTORY_LOAD_WAIT_MS)),
      ]);

      // Build history from prior turns only; the backend appends the current message.
      const knownSessions = sessionsRef.current;
      const priorMessages = knownSessions.find(s => s.id === sessionId)?.messages ?? [];
      const askedAt = priorMessages.findIndex(m => m.id === question.id);
      const history = (askedAt >= 0 ? priorMessages.slice(0, askedAt) : priorMessages).map(m => ({
        role: m.sender === 'user' ? 'user' as const : 'assistant' as const,
        content: m.text,
        // Left out of the request when undefined.
        files: m.files,
      }));

      // The cache compares only text, and the same words can come with another photo.
      const hasFiles = [question, ...priorMessages].some(m => m.files?.length);
      const hintCacheKey = !hasFiles && isHintPrompt(question.text)
        ? buildChatHintCacheKey({ userId: currentUser?.uid || 'anonymous', prompt: question.text, history })
        : null;
      const cachedHint = hintCacheKey && !isRetry ? getHintCacheResponse(hintCacheKey) : null;
      if (cachedHint) {
        finish(cachedHint);
        return;
      }

      const options = {
        sessionId,
        pastChats: buildPastChats({ sessions: knownSessions, currentSessionId: sessionId, message: question.text }),
        files: question.files,
        signal,
      };
      const { apiService } = await loadApiService();
      let reply = '';
      try {
        if (!signal.aborted) {
          const { response } = await apiService.chat(question.text, history, (chunk: string) => {
            streamedText += chunk;
            showPartialReply(formatAssistantResponseForStreaming(streamedText));
          }, options);
          reply = formatAssistantResponseForStorage(response || streamedText).trim();
        }
      } catch (streamError) {
        if (!signal.aborted) {
          console.warn('Streaming failed, falling back to non-streaming chat:', streamError);
          const retried = await Promise.race([apiService.chatSafe(question.text, history, options), stopped]);
          reply = retried ? formatAssistantResponseForStorage(retried.data.response).trim() : '';
          if (retried?.fromFallback) {
            finish(TUTOR_UNREACHABLE);
            return;
          }
        }
      }

      if (signal.aborted) {
        const partial = formatAssistantResponseForStorage(streamedText).trim();
        if (partial) finish(partial);
        return;
      }
      if (reply && hintCacheKey) setHintCacheResponse(hintCacheKey, reply);
      finish(reply || TUTOR_UNREACHABLE);
    } catch (chatError) {
      console.error('Chat request failed:', chatError);
      finish(TUTOR_UNREACHABLE);
    } finally {
      if (replyAbortRef.current?.controller === controller) {
        replyAbortRef.current = null;
        setIsLoading(false);
        setLoadingSessionId(null);
      }
    }
  }, [addMessageToSession, currentUser]);

  const sendMessage = useCallback(async (sessionId: string, userText: string, files: ChatFile[] = []) => {
    const question: Message = { id: newId(), sender: 'user', text: userText.trim(), timestamp: timeNow() };
    if (files.length > 0) question.files = files;
    addMessageToSession(sessionId, question);
    await requestReply(sessionId, question, false);
  }, [addMessageToSession, requestReply]);

  /** Answers a message that is already in the chat again, dropping everything that came after it. */
  const askAgain = useCallback(async (sessionId: string, question: Message) => {
    const messages = sessionsRef.current.find(s => s.id === sessionId)?.messages ?? [];
    const askedAt = messages.findIndex(m => m.id === question.id);
    const kept = [...messages.slice(0, askedAt), question];
    const dropped = messages.slice(askedAt + 1);

    setSessions(prev => prev.map(session => (session.id === sessionId
      ? { ...session, messages: kept, messageCount: kept.length, preview: previewOf(question) }
      : session)));
    for (const { id } of dropped) {
      Promise.all([loadChatService(), messageWritesRef.current.get(id)])
        .then(([chatService]) => chatService.deleteMessage(id))
        .catch(err => console.error('Error deleting replaced message:', err));
    }
    deleteFilesOf(dropped);
    await requestReply(sessionId, question, true);
  }, [requestReply]);

  const retryReply = useCallback(async (sessionId: string) => {
    if (replyAbortRef.current) return;
    const question = sessionsRef.current.find(s => s.id === sessionId)?.messages.filter(m => m.sender === 'user').at(-1);
    if (question) await askAgain(sessionId, question);
  }, [askAgain]);

  const editMessage = useCallback(async (sessionId: string, messageId: string, text: string) => {
    if (replyAbortRef.current) return;
    const original = sessionsRef.current.find(s => s.id === sessionId)?.messages.find(m => m.id === messageId);
    const content = text.trim();
    if (!original || original.sender !== 'user' || (!content && !original.files?.length)) return;

    const write = Promise.all([loadChatService(), messageWritesRef.current.get(messageId)])
      .then(([chatService]) => chatService.updateMessageContent(messageId, content))
      .catch(err => console.error('Error storing the edited message:', err));
    messageWritesRef.current.set(messageId, write);
    await askAgain(sessionId, { ...original, text: content });
  }, [askAgain]);

  const updateSessionTitle = useCallback((sessionId: string, title: string) => {
    setSessions(prev =>
      prev.map(session => (session.id === sessionId ? { ...session, title } : session))
    );
    // Persist to Firebase (resolve temp ID if needed)
    const pending = pendingSessionsRef.current.get(sessionId);
    const realIdPromise = pending ? pending : Promise.resolve(sessionId);
    realIdPromise
      .then(async (realId) => {
        const chatService = await loadChatService();
        await chatService.updateSessionTitle(realId, title);
      })
      .catch(err => console.error('Error updating session title:', err));
  }, []);

  const deleteSession = useCallback((sessionId: string) => {
    deleteFilesOf(sessionsRef.current.find(session => session.id === sessionId)?.messages ?? []);
    setSessions(prev => prev.filter(session => session.id !== sessionId));
    if (activeSessionId === sessionId) {
      setActiveSessionId(null);
    }
    if (replyAbortRef.current?.sessionId === sessionId) stopReply();
    // Persist to Firebase (soft delete, resolve temp ID if needed)
    const pending = pendingSessionsRef.current.get(sessionId);
    const realIdPromise = pending ? pending : Promise.resolve(sessionId);
    realIdPromise
      .then(async (realId) => {
        const chatService = await loadChatService();
        await chatService.deleteSession(realId);
      })
      .catch(err => console.error('Error deleting session:', err));
    // Clean up the pending map entry
    pendingSessionsRef.current.delete(sessionId);
  }, [activeSessionId, stopReply]);

  const getActiveSession = useCallback((): ChatSession | null => {
    return sessions.find(s => s.id === activeSessionId) || null;
  }, [sessions, activeSessionId]);

  return (
    <ChatContext.Provider
      value={{
        sessions,
        activeSessionId,
        isLoading,
        loadingSessionId,
        sessionsLoaded,
        sessionsLoadError,
        retrySessionsLoad,
        setActiveSessionId,
        createNewSession,
        addMessageToSession,
        sendMessage,
        stopReply,
        retryReply,
        editMessage,
        updateSessionTitle,
        deleteSession,
        getActiveSession,
        generateTitleFromMessages,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
};
