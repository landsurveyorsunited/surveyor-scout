import React, { useEffect, useMemo, useState } from 'react';
import type { Review } from '../../types.ts';
import { reviewService } from '../../services/reviewService.ts';
import { ownerHub } from '../../services/ownerHub.ts';
import { inputCls, btnPrimary, btnSecondary, Notice, StatusChip, fmtDate, LoadingBlock } from './ui.tsx';

const Stars: React.FC<{ value: number; className?: string }> = ({ value, className = '' }) => (
  <span className={`text-brand-accent tracking-tight ${className}`} role="img" aria-label={`${value.toFixed(1).replace(/\.0$/, '')} out of 5 stars`}>
    {'★'.repeat(Math.round(value))}<span className="text-gray-600">{'★'.repeat(5 - Math.round(value))}</span>
  </span>
);

const ReplyBox: React.FC<{ review: Review; onSaved: (reply: Review['ownerReply'] | null) => void; onCancel: () => void }> = ({ review, onSaved, onCancel }) => {
  const [text, setText] = useState(review.ownerReply?.text || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async () => {
    setBusy(true); setError('');
    try { onSaved(await reviewService.replyToReview(review.id, text.trim())); }
    catch (e: any) { setError(e.message || 'Could not save the reply.'); }
    finally { setBusy(false); }
  };
  return (
    <div className="mt-2 space-y-2">
      <textarea className={`${inputCls} min-h-[80px]`} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000}
        aria-label={`Reply to @${review.author}`} placeholder="Thank them, or explain what happened. Leave empty to remove your reply." autoFocus />
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex gap-2">
        <button className={btnPrimary} disabled={busy} onClick={save}>{busy ? 'Saving…' : text.trim() ? 'Post reply' : review.ownerReply ? 'Remove reply' : 'Save'}</button>
        <button className={btnSecondary} disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
};

/** Owner Hub: the firm's reviews with replies, plus ways to get more (review requests, website badge). */
export const ReviewsTab: React.FC<{ firmId: string; slug: string; canReply: boolean }> = ({ firmId, slug, canReply }) => {
  const [reviews, setReviews] = useState<Review[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let live = true;
    setReviews(null);
    reviewService.getReviews(firmId).then((r) => live && setReviews(r));
    return () => { live = false; };
  }, [firmId]);

  const published = useMemo(() => (reviews || []).filter((r) => r.status !== 'pending_manual_review'), [reviews]);
  const summary = useMemo(() => {
    const count = published.length;
    const average = count ? published.reduce((s, r) => s + r.rating, 0) / count : null;
    const since = Date.now() - 30 * 864e5;
    const last30 = published.filter((r) => new Date(r.createdAt || r.date).getTime() >= since).length;
    const dist = [5, 4, 3, 2, 1].map((n) => ({ n, c: published.filter((r) => Math.round(r.rating) === n).length }));
    return { count, average, last30, dist };
  }, [published]);

  const badge = ownerHub.badgeUrl(slug);
  const snippet = `<a href="${location.origin}/?company=${slug}"><img src="${badge}" alt="Verified on Surveyor Scout" height="40"></a>`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(snippet); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* user can select the text */ }
  };

  if (!reviews) return <LoadingBlock label="Loading reviews…" />;

  return (
    <div className="space-y-4">
      <section aria-labelledby="rv-sum" className="p-4 rounded-xl border border-gray-700 bg-gray-900/50 flex flex-wrap gap-6 items-center">
        <h2 id="rv-sum" className="sr-only">Review summary</h2>
        <div>
          <p className="text-3xl font-black text-white tabular-nums">{summary.average == null ? '—' : summary.average.toFixed(1)}</p>
          {summary.average != null && <Stars value={summary.average} className="text-sm" />}
          <p className="text-xs text-gray-400 mt-1">{summary.count} review{summary.count === 1 ? '' : 's'} · {summary.last30} in the last 30 days</p>
        </div>
        {summary.count > 0 && (
          <ul className="flex-1 min-w-[10rem] max-w-xs space-y-1" aria-label="Star distribution">
            {summary.dist.map(({ n, c }) => (
              <li key={n} className="flex items-center gap-2 text-xs text-gray-400">
                <span className="w-6 tabular-nums">{n}★</span>
                <span className="flex-1 h-2 rounded-full bg-gray-800 overflow-hidden"><span className="block h-full bg-brand-accent" style={{ width: `${(c / summary.count) * 100}%` }} /></span>
                <span className="w-6 text-right tabular-nums">{c}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="rv-list">
        <h2 id="rv-list" className="text-sm font-bold text-white mb-2">Reviews</h2>
        {!published.length ? <p className="text-sm text-gray-400">No reviews yet.</p> : (
          <ul className="divide-y divide-gray-800">
            {published.map((r) => (
              <li key={r.id} className="py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <img src={`https://images.websim.com/avatar/${r.author}`} alt="" className="w-7 h-7 rounded-full bg-gray-800" />
                  <a href={`https://websim.com/@${r.author}`} target="_blank" rel="noopener noreferrer" className="text-sm text-white font-semibold hover:underline">@{r.author}</a>
                  <Stars value={r.rating} className="text-xs" />
                  {r.verifiedClient && <StatusChip tone="good">Verified client</StatusChip>}
                  <span className="ml-auto text-xs text-gray-400">{fmtDate(r.createdAt || r.date)}</span>
                </div>
                <p className="text-sm text-gray-200 mt-1 whitespace-pre-wrap break-words">{r.text}</p>
                {r.ownerReply && editing !== r.id && (
                  <div className="mt-2 ml-4 pl-3 border-l-2 border-brand-accent/50">
                    <p className="text-xs text-gray-400">Owner reply{r.ownerReply.date && ` · ${fmtDate(r.ownerReply.date)}`}</p>
                    <p className="text-sm text-gray-300 whitespace-pre-wrap break-words">{r.ownerReply.text}</p>
                  </div>
                )}
                {canReply && (editing === r.id ? (
                  <ReplyBox review={r} onCancel={() => setEditing(null)} onSaved={(reply) => {
                    setReviews((rs) => rs && rs.map((x) => (x.id === r.id ? { ...x, ownerReply: reply || undefined } : x)));
                    setEditing(null);
                  }} />
                ) : (
                  <button className="mt-1 text-xs font-bold text-brand-accent hover:underline min-h-[32px]" onClick={() => setEditing(r.id)}>
                    {r.ownerReply ? 'Edit reply' : 'Reply'}
                  </button>
                ))}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="rv-more" className="p-4 rounded-xl border border-gray-700 space-y-3">
        <h2 id="rv-more" className="text-sm font-bold text-white">Get more reviews</h2>
        <p className="text-sm text-gray-400">Ask happy clients for a review from any Won request in Leads — their review gets a Verified client mark.</p>
        <div className="space-y-2">
          <h3 className="text-xs font-bold text-gray-300">Embed your badge</h3>
          <img src={badge} alt="Verified on Surveyor Scout badge preview" height={40} className="h-10" />
          <textarea readOnly className={`${inputCls} font-mono text-xs min-h-[72px]`} value={snippet} aria-label="Badge HTML for your website" onFocus={(e) => e.currentTarget.select()} />
          <button className={btnSecondary} onClick={copy}>{copied ? 'Copied' : 'Copy HTML'}</button>
          <span className="sr-only" role="status">{copied ? 'Copied to clipboard' : ''}</span>
        </div>
      </section>
    </div>
  );
};
