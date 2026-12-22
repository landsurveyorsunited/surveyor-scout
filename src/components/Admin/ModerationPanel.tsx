import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ExternalLink } from 'lucide-react';
import { CheckCircleIcon, TrashIcon, StarIcon } from '../icons.tsx';
import { adminService, QueuedReview, AdminLogEntry } from '../../services/adminService.ts';
import { useToast } from '../Toast.tsx';
import { AdminPanel, ConfirmAction } from '../AdminDashboard.tsx';

const ago = (iso: string) => {
  const d = Math.floor((Date.now() - Date.parse(iso)) / 864e5);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
};

/** Held and reported reviews, from the server only. Decisions are recorded in the activity log. */
export const ModerationPanel: React.FC<{ onDataChange: () => void; confirmAction: ConfirmAction }> = ({ onDataChange, confirmAction }) => {
  const { showToast } = useToast();
  const [queue, setQueue] = useState<QueuedReview[]>([]);
  const [history, setHistory] = useState<AdminLogEntry[]>([]);
  const [publishedCount, setPublishedCount] = useState(0);
  const [view, setView] = useState<'pending' | 'history'>('pending');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [q, h] = await Promise.all([adminService.moderationQueue(), adminService.log({ type: 'review', limit: 100 })]);
      setQueue(q.reviews);
      setPublishedCount(q.publishedCount);
      setHistory(h.entries);
    } catch (err: any) {
      showToast(err.message || 'Could not load the moderation queue.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const approve = async (r: QueuedReview) => {
    setBusy(r.id);
    try {
      await adminService.approveReview(r.id);
      showToast(`Review by @${r.author} is published.`, 'success');
      onDataChange();
      await load();
    } catch (err: any) {
      showToast(err.message || 'Could not approve the review.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const remove = (r: QueuedReview) =>
    confirmAction({
      title: 'Remove this review?',
      message: `The ${r.rating}★ review by @${r.author} on ${r.companyName} will be deleted and the firm's rating recalculated. You can restore it from the Activity log.`,
      isDestructive: true,
      confirmLabel: 'Remove review',
      onConfirm: async () => {
        setBusy(r.id);
        try {
          await adminService.removeReview(r.id);
          showToast('Review removed.', 'success');
          onDataChange();
          await load();
        } catch (err: any) {
          showToast(err.message || 'Could not remove the review.', 'error');
        } finally {
          setBusy(null);
        }
      },
    });

  const held = queue.filter((r) => r.held).length;
  const reported = queue.length - held;

  const tile = (label: string, value: number, color: string) => (
    <div className="bg-gray-900/70 border border-gray-800 rounded-xl p-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">{label}</p>
      <p className={`text-2xl font-black mt-1 tabular-nums ${color}`}>{value.toLocaleString()}</p>
    </div>
  );
  const pill = (id: 'pending' | 'history', label: string) => (
    <button
      type="button"
      onClick={() => setView(id)}
      className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${view === id ? 'bg-brand-accent text-black' : 'text-gray-400 hover:text-white hover:bg-gray-800'}`}
    >
      {label}
    </button>
  );

  return (
    <AdminPanel
      title="Reviews"
      actions={
        <button type="button" onClick={load} aria-label="Refresh" className="h-9 px-3 rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-700 text-xs font-semibold text-gray-200 inline-flex items-center gap-1.5">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      }
    >
      <div className="grid grid-cols-3 gap-3 mb-6">
        {tile('Held by spam check', held, 'text-red-400')}
        {tile('Reported by members', reported, 'text-amber-400')}
        {tile('Published', publishedCount, 'text-emerald-400')}
      </div>

      <div className="flex items-center gap-2 border-b border-gray-800 pb-2 mb-4">
        {pill('pending', `Waiting (${queue.length})`)}
        {pill('history', 'History')}
      </div>

      {loading ? (
        <p className="py-10 text-center text-sm text-gray-400">Loading…</p>
      ) : view === 'pending' ? (
        queue.length === 0 ? (
          <div className="py-10 text-center">
            <CheckCircleIcon className="w-10 h-10 text-emerald-400 mx-auto mb-2" />
            <p className="text-sm text-gray-400">Nothing waiting.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {queue.map((r) => (
              <div key={r.id} className="bg-gray-900/70 border border-gray-800 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold text-white text-sm">{r.companyName}</span>
                      <span className={`font-semibold ${r.held ? 'text-red-400' : 'text-amber-400'}`}>
                        {r.held ? 'Held by spam check' : `Reported ${r.reports}×`}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-brand-accent tabular-nums">
                        {r.rating}
                        <StarIcon className="w-3 h-3 fill-brand-accent" />
                      </span>
                    </div>
                    <p className="text-xs text-gray-400 mt-1">
                      <a href={`https://websim.com/@${r.author}`} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">@{r.author}</a>
                      {' · '}written {ago(r.date)}
                      {r.reasons.length > 0 && <> · <span className="text-gray-200">{r.reasons.join(' · ')}</span></>}
                    </p>
                  </div>
                  {r.companySlug && (
                    <a href={`#/surveyor/${encodeURIComponent(r.companySlug)}`} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-400 hover:underline inline-flex items-center gap-1">
                      Firm page <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <blockquote className="text-sm text-gray-300 bg-gray-950/70 border border-gray-800 rounded-lg p-3 whitespace-pre-wrap">“{r.text}”</blockquote>
                <div className="flex flex-wrap justify-end gap-2">
                  <button type="button" disabled={busy === r.id} onClick={() => approve(r)}
                    className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50">
                    <CheckCircleIcon className="w-4 h-4" /> {r.held ? 'Approve & publish' : 'Keep (clear reports)'}
                  </button>
                  <button type="button" disabled={busy === r.id} onClick={() => remove(r)}
                    className="h-9 px-3.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50">
                    <TrashIcon className="w-4 h-4" /> Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : history.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-400">No decisions yet.</p>
      ) : (
        <div className="divide-y divide-gray-800 border border-gray-800 rounded-xl bg-gray-900/50">
          {history.map((e) => (
            <div key={e.id} className="p-3 flex items-start justify-between gap-3 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-white truncate">{e.label}</p>
                {e.detail.text && <p className="text-gray-400 truncate mt-0.5">{e.detail.text}</p>}
                <p className="text-gray-400 mt-0.5">@{e.admin} · {new Date(e.createdAt).toLocaleString()}{e.undoneAt ? ` · undone by @${e.undoneBy}` : ''}</p>
              </div>
              <span className={`font-bold uppercase tracking-wider shrink-0 ${e.action === 'review.delete' ? 'text-red-400' : e.action === 'undo' ? 'text-gray-400' : 'text-emerald-400'}`}>
                {e.action === 'review.delete' ? 'Removed' : e.action === 'undo' ? 'Undo' : 'Approved'}
              </span>
            </div>
          ))}
        </div>
      )}
    </AdminPanel>
  );
};
