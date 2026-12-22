import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { User } from '../../types.ts';
import { api } from '../../services/api.ts';
import { messageService, Conversation, Message, ActivityItem } from '../../services/messageService.ts';
import { Page, SignInGate, inputCls, btnPrimary } from './Page.tsx';
import { ArrowLeftIcon, SendIcon, BellIcon, MessageSquareIcon, CalendarIcon, BriefcaseIcon, UserCircleIcon, CheckBadgeIcon } from '../icons.tsx';

interface Props { user: User | null; isLoading: boolean; onSignIn: () => void; onOpenApplications: () => void }

export const ACTIVITY_SEEN_KEY = 'surveyorScout_activitySeen';

const ago = (iso?: string | null) => {
  if (!iso) return '';
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 604800) return `${Math.floor(s / 86400)}d`;
  return new Date(iso).toLocaleDateString();
};

export const InboxPage: React.FC<Props> = (props) => (
  <SignInGate user={props.user} loading={props.isLoading} title="Inbox" reason="Sign in to see messages from mentors and firms, and updates on your applications." onSignIn={props.onSignIn}>
    <Inbox {...props} />
  </SignInGate>
);

const Inbox: React.FC<Props> = ({ onOpenApplications }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const openId = new URLSearchParams(location.search).get('c');
  const [tab, setTab] = useState<'messages' | 'activity'>('messages');
  const [convs, setConvs] = useState<Conversation[] | null>(null);
  const [activity, setActivity] = useState<ActivityItem[] | null>(null);
  const [error, setError] = useState('');

  const loadConvs = useCallback(() => messageService.list().then((r) => setConvs(r.conversations)).catch((e) => setError(e.message)), []);
  useEffect(() => { loadConvs(); const t = window.setInterval(loadConvs, 20000); return () => window.clearInterval(t); }, [loadConvs]);
  useEffect(() => {
    if (tab !== 'activity') return;
    messageService.activity().then((r) => {
      setActivity(r.items);
      try { localStorage.setItem(ACTIVITY_SEEN_KEY, new Date().toISOString()); } catch { /* ignore */ }
      window.dispatchEvent(new Event('scout:inbox'));
    }).catch((e) => setError(e.message));
  }, [tab]);

  const open = (id: string | null) => navigate(id ? `/inbox?c=${encodeURIComponent(id)}` : '/inbox');

  const icon = (t: ActivityItem['type']) =>
    t === 'message' ? MessageSquareIcon : t === 'interview' ? CalendarIcon : t === 'applicant' ? UserCircleIcon : t === 'claim' ? CheckBadgeIcon : BriefcaseIcon;

  return (
    <Page wide title="Inbox">
      <div className="grid grid-cols-1 md:grid-cols-[320px_1fr] gap-4 md:h-[calc(100dvh-180px)] md:min-h-[420px]">
        <div className={`bg-brand-secondary border border-gray-800 rounded-2xl flex flex-col min-h-0 ${openId ? 'hidden md:flex' : 'flex'}`}>
          <div className="flex border-b border-gray-800 p-1 gap-1">
            {(['messages', 'activity'] as const).map((t) => (
              <button key={t} onClick={() => setTab(t)} className={`flex-1 py-2 rounded-lg text-sm font-bold capitalize ${tab === t ? 'bg-gray-800 text-white' : 'text-gray-400 hover:text-white'}`}>
                {t}{t === 'messages' && convs?.some((c) => c.unread) ? ` (${convs.filter((c) => c.unread).length})` : ''}
              </button>
            ))}
          </div>
          <div className="flex-1 overflow-y-auto min-h-[200px]">
            {error && <p className="p-4 text-sm text-red-400">{error}</p>}
            {tab === 'messages' && (
              !convs ? <p className="p-4 text-sm text-gray-400" role="status">Loading…</p>
              : convs.length === 0 ? <p className="p-6 text-sm text-gray-400 text-center">No messages yet. Ask a mentor for help, or message applicants and talent from your firm's pages.</p>
              : convs.map((c) => (
                <button key={c.id} onClick={() => open(c.id)} className={`w-full text-left px-4 py-3 border-b border-gray-800/60 hover:bg-white/5 ${openId === c.id ? 'bg-white/5' : ''}`}>
                  <div className="flex items-center justify-between gap-2">
                    <p className={`truncate text-sm ${c.unread ? 'font-black text-white' : 'font-semibold text-gray-200'}`}>{c.otherName}</p>
                    <span className="text-xs text-gray-400 shrink-0">{ago(c.lastAt)}</span>
                  </div>
                  {c.topic && <p className="text-xs text-brand-accent truncate">{c.topic}</p>}
                  <p className={`text-xs truncate ${c.unread ? 'text-gray-200' : 'text-gray-400'}`}>{c.lastFromMe && 'You: '}{c.lastText}</p>
                </button>
              ))
            )}
            {tab === 'activity' && (
              !activity ? <p className="p-4 text-sm text-gray-400" role="status">Loading…</p>
              : activity.length === 0 ? <p className="p-6 text-sm text-gray-400 text-center">Nothing new. Application updates, interviews, new applicants and messages show up here.</p>
              : activity.map((a) => {
                const Icon = icon(a.type);
                return (
                  <button key={a.id} onClick={() => (a.conversationId ? (setTab('messages'), open(a.conversationId)) : a.type === 'applicant' ? navigate('/employer') : onOpenApplications())}
                    className="w-full text-left px-4 py-3 border-b border-gray-800/60 hover:bg-white/5 flex gap-3">
                    <Icon className="w-4 h-4 text-brand-accent mt-0.5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-white truncate">{a.title}</p>
                      {(a.body || a.when) && <p className="text-xs text-gray-400 truncate">{[a.body, a.when && !isNaN(Date.parse(a.when)) ? new Date(a.when).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : a.when].filter(Boolean).join(' · ')}</p>}
                    </div>
                    <span className="text-xs text-gray-400 shrink-0">{ago(a.at)}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className={`bg-brand-secondary border border-gray-800 rounded-2xl flex-col min-h-[60dvh] md:min-h-0 ${openId ? 'flex' : 'hidden md:flex'}`}>
          {openId ? <Thread key={openId} id={openId} onBack={() => open(null)} onSent={loadConvs} /> : (
            <div className="m-auto text-center p-8 text-gray-400">
              <BellIcon className="w-10 h-10 mx-auto mb-2 text-gray-700" />
              <p className="text-sm">Pick a conversation.</p>
            </div>
          )}
        </div>
      </div>
    </Page>
  );
};

/** Block or report the recruiting agency on the other side of a conversation. */
const RecruiterSafety: React.FC<{ conv: Conversation; onDone: (msg: string) => void }> = ({ conv, onDone }) => {
  const [open, setOpen] = useState(false);
  const r = conv.recruiter!;
  const act = async (kind: 'block' | 'report') => {
    try {
      if (kind === 'block') {
        if (!window.confirm(`Block ${r.name}? Nobody from this agency can message or invite you.`)) return;
        await api('/api/me/partner-blocks', { body: { orgId: r.orgId } });
        onDone(`You blocked ${r.name}.`);
      } else {
        const reason = window.prompt(`What happened with ${r.name}?`);
        if (!reason) return;
        await api('/api/me/partner-reports', { body: { orgId: r.orgId, conversationId: conv.id, reason } });
        onDone('Thanks. Our team will review it.');
      }
    } catch (e: any) { onDone(e.message); }
    setOpen(false);
  };
  return (
    <div className="ml-auto relative">
      <button type="button" onClick={() => setOpen((o) => !o)} className="text-xs font-bold text-gray-400 hover:text-white px-2 min-h-[36px]" aria-expanded={open}>Recruiter · {r.name}</button>
      {open && <div className="absolute right-0 mt-1 w-44 rounded-lg border border-gray-700 bg-gray-900 shadow-xl z-10 py-1">
        <button type="button" className="block w-full text-left px-3 py-2 text-sm text-gray-200 hover:bg-gray-800" onClick={() => act('block')}>Block this agency</button>
        <button type="button" className="block w-full text-left px-3 py-2 text-sm text-gray-200 hover:bg-gray-800" onClick={() => act('report')}>Report</button>
      </div>}
    </div>
  );
};

const Thread: React.FC<{ id: string; onBack: () => void; onSent: () => void }> = ({ id, onBack, onSent }) => {
  const [conv, setConv] = useState<Conversation | null>(null);
  const [msgs, setMsgs] = useState<Message[]>([]);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const load = useCallback(() => messageService.open(id).then((r) => { setConv(r.conversation); setMsgs(r.messages); }).catch((e) => setError(e.message)), [id]);
  useEffect(() => { load(); const t = window.setInterval(load, 12000); return () => window.clearInterval(t); }, [load]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [msgs.length]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try {
      await messageService.reply(id, text.trim());
      setText('');
      await load();
      onSent();
    } catch (err: any) {
      setError(err?.message || 'Could not send.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-800">
        <button onClick={onBack} className="md:hidden text-gray-400 hover:text-white" aria-label="Back to inbox"><ArrowLeftIcon className="w-5 h-5" /></button>
        <div className="min-w-0">
          <p className="font-bold text-white truncate">{conv?.otherName || '…'}</p>
          {conv?.topic && <p className="text-xs text-brand-accent truncate">{conv.topic}</p>}
        </div>
        {conv?.recruiter && <RecruiterSafety conv={conv} onDone={setError} />}
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-2 min-h-0">
        {error && <p className="text-sm text-red-400">{error}</p>}
        {msgs.map((m) => (
          <div key={m.id} className={`flex ${m.fromMe ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap break-words ${m.fromMe ? 'bg-brand-accent text-black rounded-br-md' : 'bg-gray-800 text-gray-100 rounded-bl-md'}`}>
              {m.text}
              <span className={`block text-xs mt-0.5 ${m.fromMe ? 'text-black/60' : 'text-gray-400'}`}>{ago(m.at)}</span>
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>
      <form onSubmit={send} className="p-3 border-t border-gray-800 flex gap-2">
        <textarea
          className={`${inputCls} resize-none`} rows={1} maxLength={4000} placeholder="Write a reply…" value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); (e.currentTarget.form as HTMLFormElement).requestSubmit(); } }}
        />
        <button className={btnPrimary} disabled={busy || !text.trim()} aria-label="Send"><SendIcon className="w-4 h-4" /></button>
      </form>
    </>
  );
};
