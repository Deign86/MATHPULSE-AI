import React, { lazy, Suspense, useState, useRef, useEffect } from 'react';
import { Bot, X, Send, Maximize2, Minus, RotateCcw, Square } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useChatContext, Message } from '../contexts/ChatContext';
import { useAuth } from '../contexts/AuthContext';
import ChatUserMessage from './ChatUserMessage';
import { AttachFilesButton, DraftFileList, useChatDraft } from './ChatDraft';
import { subscribeToTutorNudges, consumeNudge, requestNudgeCheck, type TutorNudge } from '../services/tutorNudgeService';

export function isObjectVal<T>(value: T): value is T & object {
  return typeof value === "object";
}

const ChatMarkdown = lazy(() => import('./ChatMarkdown.tsx'));

const hasWindow = 'window' in globalThis;

interface FloatingAITutorProps {
  constraintsRef: React.RefObject<HTMLDivElement | null>;
  onFullScreen: () => void;
}

/** Safely convert a Date or Firestore Timestamp to a time string */
function safeTimestamp(ts: string | number | Date | { toDate(): Date } | null | undefined): string {
  if (!ts) return '';
  if (ts instanceof Date) return ts.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (isObjectVal(ts) && 'toDate' in ts) {
    // SAFETY: the 'toDate' in-guard above verified the Firestore timestamp shape.
    return (ts as { toDate(): Date }).toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return String(ts);
}

const FloatingAITutor: React.FC<FloatingAITutorProps> = ({ constraintsRef, onFullScreen }) => {
  const { activeSessionId, setActiveSessionId, createNewSession, getActiveSession, sendMessage, stopReply, retryReply, editMessage, isLoading, loadingSessionId } = useChatContext();
  const { currentUser, userRole } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(() => {
    if (!hasWindow) return false;
    return window.localStorage.getItem('floating_ai_tutor_minimized') === '1';
  });
  const draft = useChatDraft();
  const [pendingNudge, setPendingNudge] = useState<TutorNudge | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const nudgeConsumedRef = useRef<string | null>(null);
  const fabRef = useRef<HTMLButtonElement>(null);
  const reduceMotion = useReducedMotion();

  // Subscribe to tutor nudges for students
  useEffect(() => {
    if (!currentUser?.uid || userRole !== 'student') return;
    let checkedOnce = false;
    return subscribeToTutorNudges(currentUser.uid, (nudge) => {
      if (nudge && nudge.id !== nudgeConsumedRef.current) {
        setPendingNudge(nudge);
      } else {
        setPendingNudge(null);
        // If no nudge exists on first check, ask backend to generate one
        if (!checkedOnce) {
          checkedOnce = true;
          requestNudgeCheck(currentUser.uid);
        }
      }
    });
  }, [currentUser?.uid, userRole]);

  useEffect(() => {
    if (!hasWindow) return;
    window.localStorage.setItem('floating_ai_tutor_minimized', isMinimized ? '1' : '0');
  }, [isMinimized]);

  // Escape closes the panel and returns focus to the launcher
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        fabRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  // Warm up the backend when chat is opened
  useEffect(() => {
    if (isOpen) {
      import('../services/apiService.ts')
        .then(({ warmupBackend }) => {
          warmupBackend();
        })
        .catch((error) => {
          console.warn('Floating tutor warmup skipped:', error);
        });
    }
  }, [isOpen]);

  // Initialize with a new session if none exists
  useEffect(() => {
    if (isOpen && !activeSessionId) {
      // Use nudge message if available, otherwise default welcome
      const text = pendingNudge
        ? pendingNudge.message
        : 'Hi! I\'m your AI math tutor. What would you like to learn about today?';
      const welcomeMessage: Message = {
        id: pendingNudge ? `nudge-${pendingNudge.id}` : '1',
        sender: 'ai',
        text,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      const newSessionId = createNewSession(welcomeMessage);
      setActiveSessionId(newSessionId);
    }
  }, [isOpen]);

  // Consume nudge when tutor is opened and nudge is visible
  useEffect(() => {
    if (isOpen && pendingNudge && currentUser?.uid) {
      nudgeConsumedRef.current = pendingNudge.id;
      // Issue #159: nudge consume is best-effort — the nudge is already
      // cleared locally above, so a failed write only means it may reappear.
      consumeNudge(currentUser.uid, pendingNudge.id).catch((err) => {
        console.debug('[FloatingAITutor] nudge consume failed (non-blocking):', err);
      });
      setPendingNudge(null);
    }
  }, [isOpen, pendingNudge]);

  const activeSession = getActiveSession();
  const messages = activeSession?.messages || [];
  const isReplying = isLoading && loadingSessionId === activeSessionId;

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSendMessage = async () => {
    if (!draft.canSend || !activeSessionId || isLoading) return;
    const outgoing = await draft.take();
    if (outgoing) await sendMessage(activeSessionId, outgoing.text, outgoing.files);
  };

  const handleFullScreenClick = () => {
    onFullScreen();
  };

  const handleMinimizeLauncher = () => {
    setIsOpen(false);
    setIsMinimized(true);
  };

  const handleRestoreLauncher = () => {
    setIsMinimized(false);
  };

  return (
    <div className="pointer-events-none flex flex-col items-end">
      {/* Chat Window (Popup) - unmounted when closed so it leaves tab order */}
      <AnimatePresence>
      {isOpen && (
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 40 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 40 }}
        transition={{ duration: reduceMotion ? 0 : 0.25, ease: 'easeOut' }}
        className="pointer-events-auto mb-4 w-[calc(100vw-2rem)] max-w-sm sm:w-[380px] max-h-[80dvh] bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-purple-100/80 dark:border-purple-900/40 flex flex-col overflow-hidden origin-bottom-right select-none"
        role="dialog"
        aria-label="AI tutor chat"
      >
        {/* Chat Header - Fixed */}
        <div className="bg-gradient-to-r from-[#7C3AED] via-[#6366F1] to-[#1FA7E1] px-4 py-3 sm:px-4 sm:py-3.5 flex items-center justify-between flex-shrink-0 text-white gap-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-sm border border-white/30 shadow-inner shrink-0">
              <img src="/avatar/avatar_icon.png" alt="AI Tutor" className="w-9 h-9 object-contain drop-shadow-md" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-white font-display font-black text-sm tracking-tight leading-tight truncate">L.O.L.I. AI Tutor</h3>
              <p className="text-white/85 text-[10px] font-medium leading-tight truncate">Senior High Math Assistant</p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={handleFullScreenClick}
              type="button"
              aria-label="Open fullscreen"
              className="p-1.5 hover:bg-white/20 active:bg-white/30 rounded-lg transition-colors h-8 w-8 flex items-center justify-center text-white"
              title="Open fullscreen"
            >
              <Maximize2 size={15} className="text-white" />
            </button>
            <button
              type="button"
              aria-label="Minimize AI tutor launcher"
              onClick={handleMinimizeLauncher}
              className="p-1.5 hover:bg-white/20 active:bg-white/30 rounded-lg transition-colors h-8 w-8 flex items-center justify-center text-white"
              title="Minimize"
            >
              <Minus size={15} className="text-white" />
            </button>
            <button
              type="button"
              aria-label="Close chat"
              onClick={() => setIsOpen(false)}
              className="p-1.5 hover:bg-white/20 active:bg-white/30 rounded-lg transition-colors h-8 w-8 flex items-center justify-center text-white"
              title="Close"
            >
              <X size={15} className="text-white" />
            </button>
          </div>
        </div>

        {/* Messages Area - Scrollable */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3 bg-slate-50 dark:bg-slate-950/60 max-h-[50dvh] sm:max-h-[350px]">
          {messages.map((message) => (
            <div
              key={message.id}
              className={`flex ${message.sender === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {message.sender === 'user' ? (
                <div className="group relative max-w-[80%]">
                  <ChatUserMessage
                    message={message}
                    time={safeTimestamp(message.timestamp)}
                    canEdit={!isLoading && !draft.isUploading}
                    onEdit={(text) => { if (activeSessionId) void editMessage(activeSessionId, message.id, text); }}
                    className="px-4 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 shadow-xs"
                  />
                </div>
              ) : (
                <div className="max-w-[80%] rounded-2xl px-4 py-2.5 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs border border-slate-200/80 dark:border-slate-700">
                  <Suspense fallback={<p className="text-sm whitespace-pre-wrap">{message.text}</p>}>
                    <ChatMarkdown>{message.text}</ChatMarkdown>
                  </Suspense>
                  <p className="text-[10px] mt-1 text-slate-400">{safeTimestamp(message.timestamp)}</p>
                </div>
              )}
            </div>
          ))}
          
          {!isLoading && activeSessionId && messages.some(({ sender }) => sender === 'user') && (
            <button
              type="button"
              onClick={() => retryReply(activeSessionId)}
              className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-purple-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <RotateCcw size={12} />
              Try again
            </button>
          )}

          {isReplying && messages.at(-1)?.sender === 'user' && (
            <div className="flex justify-start">
              <div className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs border border-slate-200/80 dark:border-slate-700 rounded-2xl px-4 py-2.5 max-w-[75%]">
                <div className="flex gap-1" aria-hidden="true">
                  <div className={`w-2 h-2 bg-purple-500 rounded-full ${reduceMotion ? '' : 'animate-bounce'}`}></div>
                  <div className={`w-2 h-2 bg-purple-500 rounded-full ${reduceMotion ? '' : 'animate-bounce [animation-delay:150ms]'}`}></div>
                  <div className={`w-2 h-2 bg-purple-500 rounded-full ${reduceMotion ? '' : 'animate-bounce [animation-delay:300ms]'}`}></div>
                </div>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Area - Fixed */}
        <div className="p-3 sm:p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex-shrink-0">
          <DraftFileList draft={draft} />
          <div {...draft.dropTarget} className="flex gap-2 items-end">
            <AttachFilesButton draft={draft} className="min-w-[44px] min-h-[44px] rounded-xl" />
            <textarea
              id="ai-tutor-input"
              name="ai-tutor-input"
              aria-label="Ask AI tutor a question"
              rows={1}
              value={draft.text}
              readOnly={draft.isUploading}
              onChange={(e) => draft.setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
                e.preventDefault();
                handleSendMessage();
              }}
              placeholder="Ask me anything..."
              className="flex-1 min-w-0 resize-none field-sizing-content max-h-32 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-purple-500 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 min-h-[44px]"
            />
            {isReplying ? (
              <button
                type="button"
                aria-label="Stop reply"
                onClick={stopReply}
                className="p-2.5 bg-slate-900 hover:bg-slate-700 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 rounded-xl transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center shadow-xs"
              >
                <Square size={14} fill="currentColor" />
              </button>
            ) : (
              <button
                type="button"
                aria-label="Send message"
                onClick={handleSendMessage}
                className="p-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed min-w-[44px] min-h-[44px] flex items-center justify-center shadow-xs"
                disabled={!draft.canSend || isLoading}
              >
                <Send size={18} />
              </button>
            )}
          </div>
        </div>
      </motion.div>
      )}
      </AnimatePresence>

      {/* Floating Button - Refined Dimensional with Hover-Only Minimize */}
      <div className="pointer-events-auto relative self-end">
        {isMinimized ? (
          <motion.button
            type="button"
            onClick={handleRestoreLauncher}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-gradient-to-br from-sky-500 to-sky-600 text-white shadow-md shadow-slate-900/10 border border-white/20 flex items-center justify-center cursor-pointer"
            aria-label="Restore AI tutor launcher"
            title="Show AI tutor"
            style={{ willChange: 'transform' }}
          >
            <Bot size={18} />
          </motion.button>
        ) : (
          <div className="relative group">
            {/* Tooltip on Hover */}
            {!isOpen && (
              <div className="hidden sm:block absolute right-full mr-3.5 top-1/2 -translate-y-1/2 px-3.5 py-1.5 bg-slate-900/90 backdrop-blur-sm text-white text-xs font-semibold rounded-xl border border-white/10 shadow-lg opacity-0 group-hover:opacity-100 transition-all duration-200 pointer-events-none whitespace-nowrap z-50">
                Hello! I'm L.O.L.I., how may I help you?
                <div className="absolute top-1/2 -translate-y-1/2 -right-1 w-2.5 h-2.5 bg-slate-900/90 rotate-45 border-r border-t border-white/10" />
              </div>
            )}

            {/* Hover-Only Minimize Button */}
            {!isOpen && (
              <button
                type="button"
                aria-label="Minimize AI tutor launcher"
                title="Minimize"
                onClick={handleMinimizeLauncher}
                className="absolute -top-1.5 -left-1.5 z-20 h-6 w-6 rounded-full bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 shadow-sm hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 transition-all duration-150 flex items-center justify-center cursor-pointer opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto scale-90 group-hover:scale-100"
              >
                <Minus size={12} className="stroke-[2.5]" />
              </button>
            )}

            {/* Dimensional Button Body - Noticeable & Clean */}
            <motion.button
              ref={fabRef}
              type="button"
              onClick={() => setIsOpen(!isOpen)}
              drag
              dragConstraints={constraintsRef}
              dragElastic={0.2}
              dragMomentum={false}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center text-white cursor-pointer relative transition-all duration-200 border-2 ${
                isOpen
                  ? 'bg-gradient-to-br from-rose-500 to-rose-600 border-white/60 shadow-xl shadow-slate-900/20'
                  : 'bg-gradient-to-br from-[#9956DE] via-[#7274ED] to-[#1FA7E1] border-white/80 shadow-xl shadow-purple-950/20 hover:shadow-2xl hover:shadow-purple-950/25'
              }`}
              aria-label={isOpen ? 'Close AI tutor chat' : 'Open AI tutor chat'}
              style={{ willChange: 'transform' }}
            >
              {/* Icon / Avatar content */}
              {isOpen ? (
                <X size={26} className="text-white drop-shadow-xs stroke-[2.4]" />
              ) : (
                <>
                  <img
                    src="/avatar/avatar_icon.png"
                    alt="AI Tutor"
                    className="w-12 h-12 sm:w-14 sm:h-14 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.2)] transition-transform duration-200 group-hover:scale-105"
                  />
                  {/* Subtle AI label badge */}
                  <span className="absolute -bottom-1.5 px-2 py-0.5 rounded-full bg-white text-purple-700 text-[10px] font-black tracking-wider shadow-xs border border-purple-100 uppercase pointer-events-none select-none">
                    AI
                  </span>
                </>
              )}

              {/* Nudge / Radar Ping indicator */}
              {!isOpen && pendingNudge && (
                <span className="absolute -top-1 -right-1 flex h-4 w-4 z-20">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-4 w-4 bg-amber-400 border-2 border-white shadow-xs" />
                </span>
              )}
            </motion.button>
          </div>
        )}
      </div>
    </div>
  );
};

export default FloatingAITutor;