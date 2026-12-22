import React, { useState, useRef, useEffect, useCallback } from 'react';
import Markdown from 'react-markdown';
import { useNavigate, useLocation } from 'react-router-dom';
import { Camera, Mic, Square, History, ThumbsUp, ThumbsDown, FileText, Trash2, X, Plus, BookOpen, Briefcase, Building2, CalendarDays, ShoppingCart, Scale, Link2 } from 'lucide-react';
import { MarvinIcon } from './icons.tsx';
import { useDialog } from '../hooks/useDialog.ts';
import { streamMarvin, type MarvinSource } from './marvin/stream.ts';
import { TemplatePanel } from './marvin/TemplatePanel.tsx';
import { MarvinContext, contextStarters, contextForServer } from './marvin/context.ts';
import { splitAnswer, answerText } from './marvin/blocks.ts';
import { ActionCard } from './marvin/ActionCard.tsx';
import { personaFor, savedPersona, savePersona, onPersonaHint, PERSONA_CHOICES, PERSONA_STARTERS, WELCOME, type Persona } from './marvin/persona.ts';
import { photoToDataUrl, voiceSupported, startVoice } from './marvin/media.ts';
import { chatsApi, loadLocal, saveLocal, currentChatId, setCurrentChatId, newId, type ChatMessage, type ChatSummary } from './marvin/chats.ts';

interface AIAssistantProps {
  isOpen: boolean;
  onClose: () => void;
  userRole?: string;
  userId?: string | null;
  onBackgroundResponse?: () => void;
  /** Set when Marvin is opened from a page ("Ask Marvin" on a job, firm or the job form). */
  openRequest?: { context: MarvinContext | null; at: number } | null;
  onSignIn?: () => void;
}

// The page attached to the conversation, saved alongside it.
const ctxKey = (userId?: string | null) => `marvin-ctx:${userId || 'guest'}`;
function loadContext(userId?: string | null): MarvinContext | null {
  try {
    const c = JSON.parse(localStorage.getItem(ctxKey(userId)) || 'null');
    return c && (c.kind === 'job' || c.kind === 'firm' || c.kind === 'jobDraft') && typeof c.label === 'string' ? c : null;
  } catch { return null; }
}
function saveContext(userId: string | null | undefined, c: MarvinContext | null) {
  try {
    if (c) localStorage.setItem(ctxKey(userId), JSON.stringify(c));
    else localStorage.removeItem(ctxKey(userId));
  } catch { /* ignore */ }
}
const CONTEXT_NAMES = { job: 'Job', firm: 'Firm', jobDraft: 'Draft', resume: 'Résumé' } as const;

const DESKTOP = '(min-width: 1024px)';
function useDesktop() {
  const [desktop, setDesktop] = useState(() => typeof window !== 'undefined' && window.matchMedia(DESKTOP).matches);
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP);
    const on = () => setDesktop(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return desktop;
}

const Avatar: React.FC = () => (
  <span className="w-8 h-8 rounded-full bg-amber-400 text-black flex items-center justify-center flex-shrink-0" aria-hidden="true">
    <MarvinIcon className="w-5 h-5" />
  </span>
);

const SOURCE_ICONS: Record<string, React.FC<{ className?: string }>> = {
  lecture: BookOpen, source: Link2, job: Briefcase, firm: Building2, event: CalendarDays, item: ShoppingCart, rule: Scale,
};

const iconBtn = 'min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-gray-400 hover:text-white hover:bg-white/5';
const chip = 'text-sm text-gray-100 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-full px-3.5 py-2 text-left';

const CopyButton: React.FC<{ text: string }> = ({ text }) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* clipboard blocked */ }
  };
  return (
    <button type="button" onClick={copy} className="text-xs font-semibold text-gray-400 hover:text-white px-2 py-1 rounded-md hover:bg-white/5">
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
};

export const AIAssistant: React.FC<AIAssistantProps> = ({
  isOpen,
  onClose,
  userRole,
  userId,
  onBackgroundResponse,
  openRequest,
  onSignIn,
}) => {
  const navigate = useNavigate();
  // The page the person is on (and on the search page, the place and project) so Marvin can use it.
  const location = useLocation();
  const pageRef = useRef<Record<string, string>>({});
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    pageRef.current = { path: location.pathname || '/', where: q.get('where') || '', project: q.get('project') || '', as: q.get('as') || '', firm: location.pathname === '/org' ? q.get('firm') || '' : '' };
  }, [location.pathname, location.search]);
  const desktop = useDesktop();
  const dialogRef = useDialog(onClose);
  const signedIn = !!userId;

  const [persona, setPersona] = useState<Persona | null>(() => personaFor(userRole) || savedPersona());
  useEffect(() => { const p = personaFor(userRole); if (p) setPersona(p); }, [userRole]);
  // The landing page's surveyor / need-a-surveyor choice counts only when the account has no type of its own.
  useEffect(() => onPersonaHint((p) => { if (!personaFor(userRole)) setPersona(p); }), [userRole]);

  const [chatId, setChatId] = useState(() => currentChatId(userId));
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadLocal(userId));
  const [prompt, setPrompt] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [needSignIn, setNeedSignIn] = useState(false);
  const [view, setView] = useState<'chat' | 'templates' | 'history'>('chat');
  const [history, setHistory] = useState<ChatSummary[] | null>(null);
  const [historyError, setHistoryError] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [attached, setAttached] = useState<MarvinContext | null>(() => loadContext(userId));
  // True until the first question after a page is attached: shows suggestions for that page.
  const [contextFresh, setContextFresh] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState('');
  const [listening, setListening] = useState(false);
  const [guestLeft, setGuestLeft] = useState<number | null>(null);
  const [votes, setVotes] = useState<Record<string, 'up' | 'down'>>({});
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [note, setNote] = useState('');

  const isOpenRef = useRef(isOpen);
  // The request in flight; aborted by "New chat" or an account switch so a late reply can't land in the wrong conversation.
  const inFlight = useRef<AbortController | null>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const stopVoice = useRef<(() => void) | null>(null);
  const voiceBase = useRef('');
  // Follow the reply as it's written, unless the reader has scrolled up.
  const stickToBottom = useRef(true);

  useEffect(() => { isOpenRef.current = isOpen; }, [isOpen]);

  // Docked on desktop: the page makes room for the panel instead of being covered.
  useEffect(() => {
    const docked = isOpen && desktop;
    document.body.classList.toggle('marvin-docked', docked);
    return () => document.body.classList.remove('marvin-docked');
  }, [isOpen, desktop]);

  // Save after each change. Runs before the switch below, so on an account switch the
  // previous account's messages are never written under the new account's key.
  const loadedFor = useRef(userId);
  useEffect(() => { if (loadedFor.current === userId) saveLocal(userId, messages); }, [messages, userId]);
  useEffect(() => { if (loadedFor.current === userId) saveContext(userId, attached); }, [attached, userId]);

  // Opened from a page: attach it to the conversation.
  useEffect(() => {
    if (!openRequest?.context) return;
    setAttached(openRequest.context);
    setContextFresh(true);
    setView('chat');
    setError('');
  }, [openRequest?.at]);

  // Another account signed in: show that account's conversation.
  useEffect(() => {
    if (loadedFor.current === userId) return;
    loadedFor.current = userId;
    inFlight.current?.abort();
    inFlight.current = null;
    setMessages(loadLocal(userId));
    setChatId(currentChatId(userId));
    setAttached(loadContext(userId));
    setHistory(null);
    setContextFresh(false);
    setIsLoading(false);
    setNeedSignIn(false);
    setError('');
  }, [userId]);

  // A member opening Marvin on a new device picks up their latest saved chat.
  const restored = useRef<string | null>(null);
  useEffect(() => {
    if (!isOpen || !userId || restored.current === userId) return;
    restored.current = userId;
    if (messages.length) return;
    chatsApi.list().then((list) => {
      setHistory(list);
      const latest = list[0];
      if (!latest || loadedFor.current !== userId) return;
      return chatsApi.get(latest.id).then((c) => {
        if (loadedFor.current !== userId) return;
        setMessages((now) => (now.length ? now : c.messages));
        setChatId(setCurrentChatId(userId, c.id));
      });
    }).catch(() => { /* offline: start fresh */ });
  }, [isOpen, userId]);

  useEffect(() => () => { inFlight.current?.abort(); stopVoice.current?.(); }, []);

  useEffect(() => {
    const el = threadRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages, isLoading, error, isOpen, view]);

  // Grow the message box with its text, up to a cap.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [prompt, isOpen, view]);

  // Desktop: the panel isn't modal, so Escape closes it only while focus is inside.
  const panelRef = useRef<HTMLDivElement | null>(null);
  // Phones: a full-screen sheet with the usual dialog behaviour (focus trap, Back closes it).
  const sheetRef = useCallback((node: HTMLDivElement | null) => { panelRef.current = node; dialogRef(node); }, [dialogRef]);
  useEffect(() => {
    if (!isOpen || !desktop) return;
    const t = window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 50);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && panelRef.current?.contains(document.activeElement)) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => { window.clearTimeout(t); window.removeEventListener('keydown', onKey); };
  }, [isOpen, desktop, onClose]);

  const go = (path: string) => {
    navigate(path);
    if (!desktop) onClose();
  };

  const send = useCallback(async (thread: ChatMessage[], context: MarvinContext | null, photoData: string | null) => {
    inFlight.current?.abort();
    const ctrl = new AbortController();
    inFlight.current = ctrl;
    const replyId = newId();
    const forUser = loadedFor.current;
    const forChat = chatId;
    stickToBottom.current = true;
    setMessages([...thread, { id: replyId, role: 'assistant', text: '', pending: true }]);
    setIsLoading(true);
    setError('');
    setAnnouncement('');
    let sources: MarvinSource[] | undefined;
    try {
      const text = await streamMarvin(
        thread.map(({ role, text, photo: p }) => ({ role, text: p && !text.trim() ? '(photo)' : text })),
        (soFar) => {
          if (ctrl.signal.aborted) return;
          setMessages((list) => list.map((m) => (m.id === replyId ? { ...m, text: soFar } : m)));
        },
        ctrl.signal,
        { context: contextForServer(context), persona: persona || undefined, page: pageRef.current, ...(photoData ? { photo: photoData } : {}) },
        (meta) => {
          if (ctrl.signal.aborted) return;
          if (meta.sources) {
            sources = meta.sources;
            setMessages((list) => list.map((m) => (m.id === replyId ? { ...m, sources: meta.sources } : m)));
          }
          if (typeof meta.guestLeft === 'number') setGuestLeft(meta.guestLeft);
        },
      );
      if (ctrl.signal.aborted) return;
      if (!text.trim()) throw new Error('Empty answer');
      const final: ChatMessage[] = [...thread, { id: replyId, role: 'assistant', text, ...(sources?.length ? { sources } : {}) }];
      setMessages(final);
      setAnnouncement('Marvin replied.');
      if (forUser) chatsApi.save(forChat, final).then(() => setHistory(null)).catch(() => { /* kept in this browser */ });
      // If the user minimized Marvin while waiting for a response, bump the unread indicator badge!
      if (!isOpenRef.current) onBackgroundResponse?.();
    } catch (e) {
      if (ctrl.signal.aborted) return;
      console.error(e);
      // Drop the half-written reply; "Try again" asks for a fresh one.
      setMessages(thread);
      const status = (e as any)?.status;
      if ((e as any)?.details?.signIn) {
        setNeedSignIn(true);
        setAnnouncement((e as Error).message);
        return;
      }
      const msg = status === 401 || status === 429 || status === 413 || status === 502
        ? (e as Error).message
        : 'Something went wrong getting an answer. Please try again.';
      setError(msg);
      setAnnouncement(msg);
    } finally {
      if (inFlight.current === ctrl) {
        inFlight.current = null;
        setIsLoading(false);
      }
    }
  }, [onBackgroundResponse, persona, chatId]);

  const ask = (text: string, withPhoto: string | null = null) => {
    const t = text.trim();
    if ((!t && !withPhoto) || isLoading) return;
    setView('chat');
    setContextFresh(false);
    setPhoto(null);
    const msg: ChatMessage = { id: newId(), role: 'user', text: t || 'What can you tell me from this photo?', ...(withPhoto ? { photo: true, photoPreview: withPhoto } : {}) };
    send([...messages.filter((m) => !m.pending), msg], attached, withPhoto);
  };

  const handleSubmit = () => {
    if ((!prompt.trim() && !photo) || isLoading) return;
    stopVoice.current?.();
    const t = prompt;
    setPrompt('');
    ask(t, photo);
  };

  const handleRetry = () => {
    if (!isLoading && messages[messages.length - 1]?.role === 'user') send(messages, attached, null);
  };

  const startNewChat = () => {
    inFlight.current?.abort();
    inFlight.current = null;
    setMessages([]);
    setChatId(setCurrentChatId(userId, newId()));
    setIsLoading(false);
    setError('');
    setPrompt('');
    setPhoto(null);
    setView('chat');
    inputRef.current?.focus();
  };

  const openHistory = () => {
    setView('history');
    setHistoryError('');
    chatsApi.list().then(setHistory).catch((e) => setHistoryError(e?.message || 'Could not load your chats.'));
  };
  const openChat = async (id: string) => {
    try {
      const c = await chatsApi.get(id);
      inFlight.current?.abort();
      setMessages(c.messages);
      setChatId(setCurrentChatId(userId, c.id));
      setError('');
      setView('chat');
    } catch (e: any) { setHistoryError(e?.message || 'Could not open that chat.'); }
  };
  const deleteChat = async (id: string) => {
    if (!window.confirm('Delete this chat?')) return;
    try {
      await chatsApi.remove(id);
      setHistory((h) => (h || []).filter((c) => c.id !== id));
      if (id === chatId) startNewChat();
    } catch (e: any) { setHistoryError(e?.message || 'Could not delete that chat.'); }
  };

  const pickPhoto = async (file?: File | null) => {
    setPhotoError('');
    if (!file) return;
    try { setPhoto(await photoToDataUrl(file)); } catch (e: any) { setPhotoError(e?.message || "That image couldn't be used."); }
  };

  const toggleVoice = () => {
    if (listening) { stopVoice.current?.(); return; }
    voiceBase.current = prompt ? `${prompt.trimEnd()} ` : '';
    try {
      stopVoice.current = startVoice(
        (heard) => setPrompt(voiceBase.current + heard),
        (err) => { setListening(false); stopVoice.current = null; if (err) setError(err); },
      );
      setListening(true);
    } catch { setError('Voice typing is not available in this browser.'); }
  };

  const vote = (m: ChatMessage, v: 'up' | 'down', noteText?: string) => {
    const i = messages.findIndex((x) => x.id === m.id);
    const question = [...messages.slice(0, i)].reverse().find((x) => x.role === 'user')?.text || '';
    setVotes((s) => ({ ...s, [m.id]: v }));
    chatsApi.feedback({ vote: v, answerId: m.id, question, answer: m.text, ...(noteText ? { note: noteText } : {}) }).catch(() => { /* best effort */ });
  };

  if (!isOpen) return null;

  const canRetry = !!error && messages[messages.length - 1]?.role === 'user';
  const starters = attached ? contextStarters(attached) : persona ? PERSONA_STARTERS[persona] : [];
  const knows = [signedIn ? 'your profile' : '', attached ? `this ${CONTEXT_NAMES[attached.kind].toLowerCase()}` : '', 'Survey Academy', 'live listings'].filter(Boolean);

  const mdComponents = {
    a: ({ href = '', children, ...rest }: any) => (href.startsWith('/') && !href.startsWith('//')
      ? <a {...rest} href={`#${href}`} onClick={(e) => { e.preventDefault(); go(href); }}>{children}</a>
      : <a {...rest} href={href} target="_blank" rel="noopener noreferrer">{children}</a>),
  };

  const panel = (
    <div
      ref={desktop ? panelRef : sheetRef}
      role="dialog"
      aria-modal={desktop ? 'false' : 'true'}
      aria-label="Marvin, your surveying mentor"
      className={desktop
        ? 'fixed top-0 right-0 h-full w-[420px] z-[60] bg-brand-secondary border-l border-amber-400/20 shadow-2xl flex flex-col'
        : 'fixed inset-0 z-[60] bg-brand-secondary flex flex-col animate-fade-in-up'}
    >
      <div className="px-3 py-2.5 flex-shrink-0 border-b border-gray-700 flex items-center gap-2">
        <span className="w-9 h-9 rounded-full bg-amber-400 text-black flex items-center justify-center flex-shrink-0" aria-hidden="true">
          <MarvinIcon className="w-6 h-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-amber-300 leading-tight">Marvin</h2>
          <p className="text-xs text-gray-400 truncate" title={`Marvin reads ${knows.join(', ')}`}>Reads {knows.join(' · ')}</p>
        </div>
        {signedIn && (
          <button type="button" onClick={() => (view === 'history' ? setView('chat') : openHistory())} aria-pressed={view === 'history'} aria-label="Your chats" title="Your chats" className={iconBtn}>
            <History className="w-5 h-5" />
          </button>
        )}
        {(messages.length > 0 || view !== 'chat') && (
          <button type="button" onClick={startNewChat} aria-label="New chat" title="New chat" className={iconBtn}>
            <Plus className="w-5 h-5" />
          </button>
        )}
        <button type="button" onClick={onClose} aria-label="Close Marvin" className={iconBtn}>
          <X className="w-5 h-5" />
        </button>
      </div>

      <p className="sr-only" role="status" aria-live="polite">{announcement}</p>

      {view === 'templates' ? (
        <div className="flex-grow overflow-y-auto">
          <TemplatePanel defaultCategory={persona === 'employer' ? 'For Employers' : 'For Job Seekers'} onSubmit={(t) => ask(t)} onClose={() => setView('chat')} />
        </div>
      ) : view === 'history' ? (
        <div className="flex-grow overflow-y-auto p-3 space-y-1">
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 px-2 pb-1">Your chats</h3>
          {historyError && <p className="text-sm text-red-400 px-2">{historyError}</p>}
          {!history && !historyError && <p className="text-sm text-gray-400 px-2">Loading…</p>}
          {history?.length === 0 && <p className="text-sm text-gray-400 px-2">No saved chats yet.</p>}
          {history?.map((c) => (
            <div key={c.id} className={`flex items-center gap-1 rounded-lg ${c.id === chatId ? 'bg-white/5' : ''}`}>
              <button type="button" onClick={() => openChat(c.id)} className="flex-1 min-w-0 text-left px-2 py-2 rounded-lg hover:bg-white/5">
                <span className="block text-sm text-gray-100 truncate">{c.title}</span>
                <span className="block text-xs text-gray-400">{new Date(c.updatedAt).toLocaleDateString()} · {c.count} messages</span>
              </button>
              <button type="button" onClick={() => deleteChat(c.id)} aria-label={`Delete ${c.title}`} className={iconBtn}>
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div
          ref={threadRef}
          className="flex-grow overflow-y-auto p-3 space-y-4"
          aria-busy={isLoading}
          onScroll={(e) => {
            const el = e.currentTarget;
            stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
          }}
        >
          {messages.length === 0 && (
            <>
              <div className="flex gap-3">
                <Avatar />
                <div className="bg-gray-900/80 border border-gray-700 rounded-2xl rounded-tl-sm px-4 py-3 text-sm leading-relaxed text-gray-100 min-w-0">
                  {WELCOME[persona || 'unknown']}
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pl-11">
                {!persona && !attached
                  ? PERSONA_CHOICES.map((p) => (
                    <button key={p.id} type="button" className={chip} onClick={() => { savePersona(p.id); setPersona(p.id); }}>{p.label}</button>
                  ))
                  : (
                    <>
                      {starters.map((s) => <button key={s} type="button" onClick={() => ask(s)} className={chip}>{s}</button>)}
                      {persona !== 'public' && (
                        <button type="button" onClick={() => setView('templates')} className="text-sm font-semibold text-amber-300 hover:text-amber-200 rounded-full px-3.5 py-2">
                          More templates →
                        </button>
                      )}
                    </>
                  )}
              </div>
              {!signedIn && (
                <p className="pl-11 text-xs text-gray-400">
                  You can ask a few questions without an account.{' '}
                  {onSignIn && <button type="button" onClick={onSignIn} className="font-semibold text-amber-300 underline underline-offset-2">Sign in</button>} to save chats and keep going.
                </p>
              )}
            </>
          )}
          {messages.map((m) =>
            m.role === 'user' ? (
              <div key={m.id} className="flex flex-col items-end gap-1.5">
                {m.photoPreview
                  ? <img src={m.photoPreview} alt="Photo sent to Marvin" className="max-h-40 rounded-xl border border-gray-700" />
                  : m.photo && <span className="text-xs text-gray-400">Photo sent</span>}
                <div className="bg-gray-700 text-white rounded-2xl rounded-tr-sm px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words max-w-[85%]">
                  {m.text}
                </div>
              </div>
            ) : m.pending && !m.text ? (
              <div key={m.id} className="flex gap-3 items-center">
                <Avatar />
                <div className="bg-gray-900/80 border border-gray-700 rounded-2xl rounded-tl-sm px-4 py-3 flex gap-1" aria-label="Marvin is writing">
                  <span className="w-2 h-2 rounded-full bg-gray-400 animate-bounce" />
                  <span className="w-2 h-2 rounded-full bg-gray-400 animate-bounce [animation-delay:150ms]" />
                  <span className="w-2 h-2 rounded-full bg-gray-400 animate-bounce [animation-delay:300ms]" />
                </div>
              </div>
            ) : (
              <div key={m.id} className="flex gap-3">
                <Avatar />
                <div className="min-w-0 flex-1 space-y-2">
                  {splitAnswer(m.text).map((seg, i) => seg.type === 'text' ? (
                    <div key={i} className="bg-gray-900/80 border border-gray-700 rounded-2xl rounded-tl-sm px-4 py-3 text-sm leading-relaxed text-gray-100 prose prose-invert prose-sm max-w-none break-words prose-headings:text-white prose-headings:mt-3 prose-headings:mb-1.5 prose-p:my-2 prose-ul:my-2 prose-ol:my-2 prose-li:my-0.5 prose-strong:text-white prose-a:text-amber-300 first:prose-headings:mt-0">
                      <Markdown components={mdComponents}>{seg.text}</Markdown>
                    </div>
                  ) : seg.type === 'action' ? (
                    <ActionCard key={i} action={seg.action} onNavigate={go} />
                  ) : (
                    <p key={i} className="text-xs text-gray-400">Preparing a card…</p>
                  ))}
                  {!m.pending && !!m.sources?.length && (
                    <div className="flex flex-wrap gap-1.5" aria-label="What Marvin read">
                      {m.sources.map((s, i) => {
                        const Icon = SOURCE_ICONS[s.kind] || Link2;
                        const body = <><Icon className="w-3.5 h-3.5 flex-shrink-0 text-amber-300" /><span className="truncate">{s.title}</span></>;
                        const cls = 'inline-flex max-w-full items-center gap-1.5 rounded-md border border-gray-700 bg-gray-900/60 px-2 py-1 text-xs text-gray-300';
                        return !s.url ? <span key={i} className={cls}>{body}</span>
                          : s.url.startsWith('/') ? <button key={i} type="button" onClick={() => go(s.url!)} className={`${cls} hover:border-amber-400/50`}>{body}</button>
                          : <a key={i} href={s.url} target="_blank" rel="noopener noreferrer" className={`${cls} hover:border-amber-400/50`}>{body}</a>;
                      })}
                    </div>
                  )}
                  {!m.pending && (
                    <div className="flex items-center gap-0.5">
                      <CopyButton text={answerText(m.text)} />
                      {signedIn && (
                        <>
                          <button type="button" onClick={() => vote(m, 'up')} aria-label="Helpful" aria-pressed={votes[m.id] === 'up'}
                            className={`p-1.5 rounded-md hover:bg-white/5 ${votes[m.id] === 'up' ? 'text-amber-300' : 'text-gray-400 hover:text-white'}`}>
                            <ThumbsUp className="w-4 h-4" />
                          </button>
                          <button type="button" onClick={() => { vote(m, 'down'); setNoteFor(m.id); setNote(''); }} aria-label="Not helpful" aria-pressed={votes[m.id] === 'down'}
                            className={`p-1.5 rounded-md hover:bg-white/5 ${votes[m.id] === 'down' ? 'text-amber-300' : 'text-gray-400 hover:text-white'}`}>
                            <ThumbsDown className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  )}
                  {noteFor === m.id && (
                    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (note.trim()) vote(m, 'down', note.trim()); setNoteFor(null); }}>
                      <input autoFocus value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="What was wrong? (optional)"
                        className="flex-1 min-w-0 bg-gray-900 px-3 py-2 rounded-lg text-sm text-white border border-gray-700 focus:border-amber-400 focus:outline-none" />
                      <button className="px-3 rounded-lg text-sm font-semibold text-gray-200 border border-gray-700 hover:bg-white/5">{note.trim() ? 'Send' : 'Skip'}</button>
                    </form>
                  )}
                </div>
              </div>
            ),
          )}
          {error && (
            <div className="flex items-center gap-3 text-sm text-red-400 pl-11">
              <span>{error}</span>
              {canRetry && (
                <button type="button" onClick={handleRetry} className="font-semibold text-white underline underline-offset-2">Try again</button>
              )}
            </div>
          )}
        </div>
      )}

      {attached && view === 'chat' && (
        <div className="flex-shrink-0 border-t border-gray-700 px-3 pt-2.5 space-y-2">
          {contextFresh && messages.length > 0 && !isLoading && (
            <div className="flex flex-wrap gap-2">
              {contextStarters(attached).map((s) => <button key={s} type="button" onClick={() => ask(s)} className={chip}>{s}</button>)}
            </div>
          )}
          <div className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-amber-400/10 border border-amber-400/30 pl-2.5 pr-1 py-1 text-xs text-amber-100">
            <span className="font-semibold text-amber-300 flex-shrink-0">{CONTEXT_NAMES[attached.kind]}:</span>
            <span className="truncate">{attached.label}</span>
            <button type="button" onClick={() => { setAttached(null); setContextFresh(false); }} aria-label={`Stop using ${attached.label} in this chat`} className="flex-shrink-0 p-1 rounded hover:bg-white/10 text-amber-200">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {needSignIn ? (
        <div className="flex-shrink-0 border-t border-gray-700 p-3 flex items-center gap-3">
          <p className="flex-1 text-sm text-gray-200">{guestLeft === 0 || messages.length ? "You've used your free questions. Sign in to keep chatting and save this conversation." : 'Sign in to chat with Marvin.'}</p>
          {onSignIn && <button type="button" onClick={onSignIn} className="min-h-[44px] px-5 rounded-xl bg-amber-400 text-black font-extrabold text-sm hover:bg-amber-300">Sign in</button>}
        </div>
      ) : (
        <form
          className={`flex-shrink-0 p-3 ${attached && view === 'chat' ? '' : 'border-t border-gray-700'}`}
          onSubmit={(e) => { e.preventDefault(); handleSubmit(); }}
        >
          {(photo || photoError || (guestLeft !== null && !signedIn)) && (
            <div className="flex items-center gap-2 mb-2 text-xs">
              {photo && (
                <span className="relative inline-block">
                  <img src={photo} alt="Photo to send" className="h-14 rounded-lg border border-gray-700" />
                  <button type="button" onClick={() => setPhoto(null)} aria-label="Remove photo" className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-gray-800 border border-gray-600 flex items-center justify-center text-gray-200">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              )}
              {photoError && <span className="text-red-400">{photoError}</span>}
              {guestLeft !== null && !signedIn && <span className="ml-auto text-gray-400">{guestLeft} free question{guestLeft === 1 ? '' : 's'} left</span>}
            </div>
          )}
          <div className="flex items-end gap-1.5">
            <button type="button" onClick={() => setView((v) => (v === 'templates' ? 'chat' : 'templates'))} aria-pressed={view === 'templates'} aria-label="Templates" title="Templates"
              className={`${iconBtn} min-h-[44px] ${view === 'templates' ? 'bg-gray-700 text-white' : ''}`}>
              <FileText className="w-5 h-5" />
            </button>
            <button type="button" onClick={() => fileRef.current?.click()} aria-label="Add a photo (plat, deed, field notes)" title="Add a photo" className={`${iconBtn} min-h-[44px]`}>
              <Camera className="w-5 h-5" />
            </button>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = ''; }} />
            {voiceSupported() && (
              <button type="button" onClick={toggleVoice} aria-pressed={listening} aria-label={listening ? 'Stop voice typing' : 'Voice typing'} title={listening ? 'Stop' : 'Voice typing'}
                className={`${iconBtn} min-h-[44px] ${listening ? 'text-red-400 bg-red-500/10' : ''}`}>
                {listening ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-5 h-5" />}
              </button>
            )}
            <textarea
              ref={inputRef}
              rows={1}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              aria-label="Message Marvin"
              placeholder={listening ? 'Listening…' : messages.length ? 'Reply to Marvin…' : 'Ask Marvin…'}
              className="flex-1 min-w-0 bg-gray-900 px-3.5 py-2.5 rounded-xl text-sm text-white border border-gray-700 focus:border-amber-400 focus:outline-none resize-none"
            />
            <button
              type="submit"
              disabled={isLoading || (!prompt.trim() && !photo)}
              className="min-h-[44px] bg-amber-400 text-black font-extrabold px-4 rounded-xl hover:bg-amber-300 disabled:opacity-50 text-sm flex-shrink-0"
            >
              Send
            </button>
          </div>
        </form>
      )}
    </div>
  );

  return panel;
};
