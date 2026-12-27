import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api.ts';
import { AdminPanel } from '../AdminDashboard.tsx';
import { useToast } from '../Toast.tsx';
import { tap, phoneText, cardActions } from './ResponsiveTable.tsx';

interface Source {
  id: string; title: string; url: string | null; kind: 'url' | 'text'; status: 'ready' | 'error'; error: string | null;
  chars: number; passages: number; createdBy: string | null; createdAt: string; updatedAt: string;
}
interface Academy { lectures: number; passages: number; courses: number; updatedAt: string | null }
interface FeedbackItem {
  id: string; vote: 'up' | 'down'; question: string; answer: string; note: string | null;
  username: string | null; createdAt: string; reviewedAt: string | null;
}
interface Passage { title: string; heading: string; text: string; url: string | null }
interface TestResult { academy: Passage[]; knowledge: Passage[]; searches: string[] }

type Section = 'knowledge' | 'feedback' | 'test';
const SECTIONS: { id: Section; label: string }[] = [
  { id: 'knowledge', label: 'Knowledge' },
  { id: 'feedback', label: 'Feedback' },
  { id: 'test', label: 'Test' },
];

const input = `w-full h-10 px-3 rounded-lg bg-gray-900 border border-gray-700 text-sm text-white placeholder-gray-500 focus:border-brand-accent outline-none ${phoneText}`;
const btn = `h-8 px-3 rounded-lg text-xs font-bold disabled:opacity-50 ${tap}`;
const date = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const ago = (iso: string | null) => {
  if (!iso) return 'never';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} d ago`;
  return date(iso);
};
const n = (x: number) => x.toLocaleString();

const Segmented = <T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) => (
  <div role="tablist" aria-label={label} className="inline-flex p-1 rounded-lg bg-gray-900 border border-gray-800">
    {options.map((o) => (
      <button key={o.id} type="button" role="tab" aria-selected={value === o.id} onClick={() => onChange(o.id)}
        className={`px-3 h-8 rounded-md text-xs font-bold transition-colors ${tap} ${value === o.id ? 'bg-brand-accent text-black' : 'text-gray-400 hover:text-white'}`}>
        {o.label}
      </button>
    ))}
  </div>
);

/** Text clamped to a few lines with a toggle to expand. */
const Clamp: React.FC<{ text: string; lines?: 2 | 4; pre?: boolean }> = ({ text, lines = 2, pre }) => {
  const [open, setOpen] = useState(false);
  const long = text.length > (lines === 2 ? 160 : 400) || text.split('\n').length > lines;
  return (
    <div>
      <p className={`text-sm text-gray-200 break-words ${pre ? 'whitespace-pre-wrap' : ''} ${open ? '' : lines === 2 ? 'line-clamp-2' : 'line-clamp-4'}`}>{text}</p>
      {long && <button type="button" onClick={() => setOpen(!open)} className="text-xs text-brand-accent hover:underline mt-1">{open ? 'Show less' : 'Show more'}</button>}
    </div>
  );
};

const KnowledgeSection: React.FC = () => {
  const { showToast } = useToast();
  const [data, setData] = useState<{ sources: Source[]; academy: Academy } | null>(null);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState<'url' | 'text'>('url');
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');
  const [formError, setFormError] = useState('');

  const load = useCallback(() => {
    setLoadError('');
    api<{ sources: Source[]; academy: Academy }>('/api/admin/marvin/knowledge').then(setData).catch((e) => setLoadError(e.message));
  }, []);
  useEffect(load, [load]);

  const sync = async () => {
    setBusy('academy');
    try {
      const r = await api<{ academy: Academy }>('/api/admin/marvin/academy/refresh', { body: {} });
      setData((d) => d && { ...d, academy: r.academy });
      showToast('Survey Academy synced.', 'success');
    } catch (e: any) { showToast(e.message, 'error'); } finally { setBusy(null); }
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(''); setBusy('add');
    try {
      const body = mode === 'url' ? { title: title.trim(), url: url.trim() } : { title: title.trim(), text };
      const r = await api<{ source: Source }>('/api/admin/marvin/knowledge', { body });
      setData((d) => d && { ...d, sources: [r.source, ...d.sources.filter((s) => s.id !== r.source.id)] });
      setTitle(''); setUrl(''); setText('');
      showToast(r.source.status === 'error' ? `Added with an error: ${r.source.error}` : 'Source added.', r.source.status === 'error' ? 'error' : 'success');
    } catch (e: any) { setFormError(e.message); } finally { setBusy(null); }
  };

  const refresh = async (s: Source) => {
    setBusy(s.id);
    try {
      const r = await api<{ source: Source }>(`/api/admin/marvin/knowledge/${encodeURIComponent(s.id)}/refresh`, { body: {} });
      setData((d) => d && { ...d, sources: d.sources.map((x) => (x.id === s.id ? r.source : x)) });
      showToast(r.source.status === 'error' ? `Failed: ${r.source.error}` : 'Source refreshed.', r.source.status === 'error' ? 'error' : 'success');
    } catch (e: any) { showToast(e.message, 'error'); } finally { setBusy(null); }
  };

  const remove = async (s: Source) => {
    if (!window.confirm(`Remove "${s.title}"? Marvin will stop using it.`)) return;
    setBusy(s.id);
    try {
      await api(`/api/admin/marvin/knowledge/${encodeURIComponent(s.id)}`, { method: 'DELETE' });
      setData((d) => d && { ...d, sources: d.sources.filter((x) => x.id !== s.id) });
      showToast('Source removed.', 'success');
    } catch (e: any) { showToast(e.message, 'error'); } finally { setBusy(null); }
  };

  if (loadError) return <p className="text-sm text-red-300" role="alert">{loadError} <button type="button" onClick={load} className="underline">Retry</button></p>;
  if (!data) return <p className="text-sm text-gray-400" role="status">Loading…</p>;
  const a = data.academy;
  const canAdd = !!title.trim() && (mode === 'url' ? !!url.trim() : !!text.trim());

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-gray-800 bg-gray-900/60 p-3">
        <p className="text-xs text-gray-300 flex-1 min-w-[12rem]">
          <b className="text-gray-100">Survey Academy:</b> {n(a.lectures)} lectures · {n(a.passages)} passages · {n(a.courses)} courses · synced {ago(a.updatedAt)}
        </p>
        <button type="button" onClick={sync} disabled={!!busy} className={`${btn} bg-gray-800 text-gray-200 hover:bg-gray-700`}>{busy === 'academy' ? 'Syncing…' : 'Sync now'}</button>
      </div>

      <form onSubmit={add} className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="text-sm font-bold text-gray-200 flex-1">Add source</h4>
          <Segmented label="Source type" value={mode} onChange={(m) => { setMode(m); setFormError(''); }} options={[{ id: 'url', label: 'Link' }, { id: 'text', label: 'Text' }]} />
        </div>
        <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" aria-label="Title" required />
        {mode === 'url' ? (
          <input className={input} type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" aria-label="URL" spellCheck={false} autoComplete="off" />
        ) : (
          <textarea className={`${input} h-40 py-2 resize-y`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste text" aria-label="Text" />
        )}
        {formError && <p className="text-xs text-red-300" role="alert">{formError}</p>}
        <button type="submit" disabled={!canAdd || !!busy} className={`${btn} bg-brand-accent text-black`}>{busy === 'add' ? 'Adding…' : 'Add source'}</button>
      </form>

      {data.sources.length === 0 ? (
        <p className="text-sm text-gray-400">No sources yet.</p>
      ) : (
        <ul className="space-y-2">
          {data.sources.map((s) => (
            <li key={s.id} className="rounded-lg border border-gray-800 bg-gray-900/40 p-3 space-y-2">
              <div className="flex flex-wrap items-start gap-2">
                <div className="flex-1 min-w-0">
                  {s.url
                    ? <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-sm font-bold text-white hover:text-brand-accent break-words">{s.title}</a>
                    : <p className="text-sm font-bold text-white break-words">{s.title}</p>}
                  <p className="text-xs text-gray-400 mt-0.5">
                    {s.kind === 'url' ? 'Link' : 'Text'} · {n(s.passages)} passages · {n(s.chars)} chars · added {s.createdBy ? `by @${s.createdBy} ` : ''}{date(s.createdAt)}
                  </p>
                </div>
                <span className={`shrink-0 text-xs font-bold px-2 py-0.5 rounded-full ${s.status === 'ready' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'}`}>
                  {s.status === 'ready' ? 'Ready' : 'Error'}
                </span>
              </div>
              {s.status === 'error' && s.error && <p className="text-xs text-red-300 break-words">{s.error}</p>}
              <div className={`flex flex-wrap gap-2 ${cardActions}`}>
                {s.kind === 'url' && (
                  <button type="button" onClick={() => refresh(s)} disabled={!!busy} className={`${btn} bg-gray-800 text-gray-200 hover:bg-gray-700`}>{busy === s.id ? 'Working…' : 'Refresh'}</button>
                )}
                <button type="button" onClick={() => remove(s)} disabled={!!busy} className={`${btn} bg-gray-800 text-red-300 hover:bg-gray-700`}>Remove</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

type VoteFilter = 'down' | 'up' | 'all';

const FeedbackSection: React.FC = () => {
  const { showToast } = useToast();
  const [vote, setVote] = useState<VoteFilter>('down');
  const [showReviewed, setShowReviewed] = useState(false);
  const [data, setData] = useState<{ items: FeedbackItem[]; counts: { up: number; down: number } } | null>(null);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    setData(null); setLoadError('');
    api<{ items: FeedbackItem[]; counts: { up: number; down: number } }>(`/api/admin/marvin/feedback?vote=${vote}&reviewed=${showReviewed ? 1 : 0}`)
      .then(setData).catch((e) => setLoadError(e.message));
  }, [vote, showReviewed]);
  useEffect(load, [load]);

  const markReviewed = async (item: FeedbackItem) => {
    setBusy(item.id);
    try {
      await api(`/api/admin/marvin/feedback/${encodeURIComponent(item.id)}`, { body: { reviewed: true } });
      setData((d) => d && {
        ...d,
        items: showReviewed ? d.items.map((x) => (x.id === item.id ? { ...x, reviewedAt: new Date().toISOString() } : x)) : d.items.filter((x) => x.id !== item.id),
      });
    } catch (e: any) { showToast(e.message, 'error'); } finally { setBusy(null); }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented label="Vote" value={vote} onChange={setVote}
          options={[{ id: 'down', label: 'Not helpful' }, { id: 'up', label: 'Helpful' }, { id: 'all', label: 'All' }]} />
        <label className={`flex items-center gap-1.5 text-xs text-gray-300 ${tap}`}>
          <input type="checkbox" checked={showReviewed} onChange={(e) => setShowReviewed(e.target.checked)} className="accent-orange-500" /> Show reviewed
        </label>
        {data && <span className="text-xs text-gray-400 sm:ml-auto">Helpful <b className="text-emerald-300">{n(data.counts.up)}</b> · Not helpful <b className="text-red-300">{n(data.counts.down)}</b></span>}
      </div>

      {loadError ? (
        <p className="text-sm text-red-300" role="alert">{loadError} <button type="button" onClick={load} className="underline">Retry</button></p>
      ) : !data ? (
        <p className="text-sm text-gray-400" role="status">Loading…</p>
      ) : data.items.length === 0 ? (
        <p className="text-sm text-gray-400">Nothing to review.</p>
      ) : (
        <ul className="space-y-2">
          {data.items.map((f) => (
            <li key={f.id} className="rounded-lg border border-gray-800 bg-gray-900/40 p-3 space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className={`font-bold px-2 py-0.5 rounded-full ${f.vote === 'up' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'}`}>
                  {f.vote === 'up' ? 'Helpful' : 'Not helpful'}
                </span>
                <span className="text-gray-300">{f.username ? `@${f.username}` : 'Guest'}</span>
                <span className="text-gray-400">{date(f.createdAt)}</span>
                {f.reviewedAt && <span className="text-gray-400">· reviewed</span>}
              </div>
              <div>
                <p className="text-xs uppercase tracking-wider text-gray-400 mb-0.5">Question</p>
                <Clamp text={f.question} />
              </div>
              <div>
                <p className="text-xs uppercase tracking-wider text-gray-400 mb-0.5">Answer</p>
                <Clamp text={f.answer} lines={4} pre />
              </div>
              {f.note && <p className="text-sm text-amber-200 border-l-2 border-amber-500/50 pl-2 break-words whitespace-pre-wrap">{f.note}</p>}
              {!f.reviewedAt && (
                <div className={`flex flex-wrap gap-2 ${cardActions}`}>
                  <button type="button" onClick={() => markReviewed(f)} disabled={!!busy} className={`${btn} bg-gray-800 text-gray-200 hover:bg-gray-700`}>{busy === f.id ? 'Saving…' : 'Mark reviewed'}</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const PassageList: React.FC<{ title: string; items: Passage[] }> = ({ title, items }) => (
  <div className="space-y-2">
    <h4 className="text-sm font-bold text-gray-200">{title} <span className="text-gray-400 font-normal">{items.length}</span></h4>
    <ul className="space-y-2">
      {items.map((p, i) => {
        const head = p.heading ? `${p.title} — ${p.heading}` : p.title;
        const preview = p.text.length > 200 ? `${p.text.slice(0, 200).trimEnd()}…` : p.text;
        return (
          <li key={i} className="rounded-lg border border-gray-800 bg-gray-900/40 p-3">
            {p.url
              ? <a href={p.url} target="_blank" rel="noopener noreferrer" className="text-sm font-bold text-white hover:text-brand-accent break-words">{head}</a>
              : <p className="text-sm font-bold text-white break-words">{head}</p>}
            <p className="text-xs text-gray-400 mt-1 break-words">{preview}</p>
          </li>
        );
      })}
    </ul>
  </div>
);

const TestSection: React.FC = () => {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<TestResult | null>(null);

  const check = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    if (!q.trim()) return;
    setBusy(true); setError('');
    try { setResult(await api<TestResult>(`/api/admin/marvin/test?q=${encodeURIComponent(q.trim())}`)); }
    catch (e: any) { setError(e.message); setResult(null); }
    finally { setBusy(false); }
  };

  const empty = result && !result.academy.length && !result.knowledge.length && !result.searches.length;

  return (
    <div className="space-y-4">
      <form onSubmit={check} className="space-y-2">
        <h4 className="text-sm font-bold text-gray-200">What would Marvin read?</h4>
        <textarea className={`${input} h-20 py-2 resize-y`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask a question as a member would" aria-label="Question"
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) check(e); }} />
        <button type="submit" disabled={busy || !q.trim()} className={`${btn} bg-brand-accent text-black`}>{busy ? 'Checking…' : 'Check'}</button>
      </form>
      {error && <p className="text-sm text-red-300" role="alert">{error}</p>}
      {empty && <p className="text-sm text-gray-400">Nothing matched; Marvin would answer from general knowledge.</p>}
      {result && !empty && (
        <div className="space-y-5">
          {result.searches.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-gray-400 mr-1">Site searches</span>
              {result.searches.map((s) => <span key={s} className="text-xs px-2 py-1 rounded-full bg-gray-800 text-[#e8c766]">{s}</span>)}
            </div>
          )}
          {result.academy.length > 0 && <PassageList title="Academy lectures" items={result.academy} />}
          {result.knowledge.length > 0 && <PassageList title="Knowledge base" items={result.knowledge} />}
        </div>
      )}
    </div>
  );
};

/** The server's AI prompts live in data/server-text.json; this pushes that file to the backend. */
const AiInstructions: React.FC = () => {
  const [missing, setMissing] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    api<{ missing: string[] }>('/api/admin/server-text').then((r) => setMissing(r.missing || [])).catch((e) => setResult({ ok: false, text: e.message }));
  }, []);
  const update = async () => {
    setBusy(true); setResult(null);
    try {
      const res = await fetch('./data/server-text.json', { cache: 'no-store' });
      if (!res.ok) throw new Error(`Could not read data/server-text.json (${res.status}).`);
      const r = await api<{ missing: string[] }>('/api/admin/server-text', { method: 'PUT', body: { text: await res.json() } });
      setMissing(r.missing || []);
      setResult(r.missing?.length ? { ok: false, text: `Updated, but still missing: ${r.missing.join(', ')}.` } : { ok: true, text: 'AI instructions updated.' });
    } catch (e: any) { setResult({ ok: false, text: e.message }); } finally { setBusy(false); }
  };
  return (
    <div className="mb-6 rounded-lg border border-gray-800 bg-gray-900/60 p-3 space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-xs text-gray-300 flex-1 min-w-[12rem]"><b className="text-gray-100">AI instructions:</b> {missing === null ? 'checking…' : missing.length ? 'missing' : 'loaded'}</p>
        <button type="button" onClick={update} disabled={busy} className={`${btn} bg-gray-800 text-gray-200 hover:bg-gray-700`}>{busy ? 'Updating…' : 'Update AI instructions from project file'}</button>
      </div>
      {missing && missing.length > 0 && <p className="text-xs text-amber-300" role="status">Marvin is running without its instructions ({missing.join(', ')}). Update them from the project file.</p>}
      {result && <p className={`text-xs ${result.ok ? 'text-emerald-300' : 'text-red-300'}`} role={result.ok ? 'status' : 'alert'}>{result.text}</p>}
    </div>
  );
};

/** Admin home for Marvin: knowledge sources, answer feedback, and a retrieval test. */
export const MarvinPanel: React.FC = () => {
  const [section, setSection] = useState<Section>('knowledge');
  return (
    <AdminPanel title="Marvin" actions={<Segmented label="Marvin sections" value={section} onChange={setSection} options={SECTIONS} />}>
      <AiInstructions />
      {section === 'knowledge' && <KnowledgeSection />}
      {section === 'feedback' && <FeedbackSection />}
      {section === 'test' && <TestSection />}
    </AdminPanel>
  );
};
