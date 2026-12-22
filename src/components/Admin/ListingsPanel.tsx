import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { api } from '../../services/api.ts';
import { money } from '../MarketCard.tsx';
import type { Listing } from '../../services/listingService.ts';
import { useToast } from '../Toast.tsx';
import { AdminPanel, ConfirmAction } from '../AdminDashboard.tsx';

type AdminListing = Listing & { reports: number; reasons: { reason: string; at: string }[] };

/** Member listings: reported ones first, with remove / restore / dismiss. Every action is logged. */
export const ListingsPanel: React.FC<{ onDataChange: () => void; confirmAction: ConfirmAction }> = ({ onDataChange, confirmAction }) => {
  const { showToast } = useToast();
  const [filter, setFilter] = useState<'reported' | 'all'>('reported');
  const [rows, setRows] = useState<AdminListing[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    setRows(null);
    api<{ listings: AdminListing[] }>(`/api/admin/listings?filter=${filter}`).then((r) => setRows(r.listings)).catch((e) => { showToast(e.message, 'error'); setRows([]); });
  }, [filter, showToast]);
  useEffect(load, [load]);

  const act = async (l: AdminListing, action: 'remove' | 'restore' | 'dismiss', reason?: string) => {
    setBusy(l.id);
    try {
      await api(`/api/admin/listings/${encodeURIComponent(l.id)}`, { body: { action, reason } });
      showToast(action === 'remove' ? 'Listing removed.' : action === 'restore' ? 'Listing restored.' : 'Reports dismissed.', 'success');
      onDataChange(); load();
    } catch (e: any) { showToast(e.message, 'error'); } finally { setBusy(null); }
  };
  const remove = (l: AdminListing) => confirmAction({
    title: 'Remove listing', message: `Hide "${l.title}" by @${l.seller.username} from the marketplace?`, isDestructive: true, confirmLabel: 'Remove',
    reason: { presets: ['Scam or fraud', 'Prohibited item', 'Spam', 'Misleading'], placeholder: 'Reason (kept in the activity log)' },
    onConfirm: (reason) => act(l, 'remove', reason),
  });

  const pill = (id: 'reported' | 'all', label: string) => (
    <button type="button" onClick={() => setFilter(id)}
      className={`px-3.5 py-1.5 rounded-lg text-xs font-bold ${filter === id ? 'bg-brand-accent text-black' : 'text-gray-400 hover:text-white hover:bg-gray-800'}`}>{label}</button>
  );

  return (
    <AdminPanel title="Member listings" actions={
      <button type="button" onClick={load} className="h-9 px-3 rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-700 text-xs font-semibold text-gray-200 inline-flex items-center gap-1.5">
        <RefreshCw className="w-3.5 h-3.5" /> Refresh
      </button>
    }>
      <div className="flex gap-2 border-b border-gray-800 pb-2 mb-4">{pill('reported', 'Reported')}{pill('all', 'Recent')}</div>
      {!rows ? <p className="py-10 text-center text-sm text-gray-400">Loading…</p> : !rows.length ? (
        <p className="py-10 text-center text-sm text-gray-400">{filter === 'reported' ? 'No reported listings.' : 'No member listings yet.'}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((l) => (
            <li key={l.id} className="flex gap-3 p-3 rounded-xl bg-gray-900/70 border border-gray-800">
              <div className="w-16 h-16 shrink-0 rounded-lg bg-white overflow-hidden">{l.photos[0] && <img src={l.photos[0]} alt="" className="w-full h-full object-contain" />}</div>
              <div className="min-w-0 flex-1">
                <Link to={`/item/${encodeURIComponent(l.slug)}`} className="font-bold text-white hover:text-brand-accent line-clamp-1">{l.title}</Link>
                <p className="text-xs text-gray-400">
                  {[l.priceText && money(l.priceText), `@${l.seller.username}`, [l.city, l.state].filter(Boolean).join(', '), l.status, l.visibility === 'followers' ? 'followers only' : ''].filter(Boolean).join(' · ')}
                </p>
                {l.reasons.length > 0 && (
                  <ul className="mt-1 text-xs text-amber-300 space-y-0.5">
                    {l.reasons.map((r, i) => <li key={i}>⚑ {r.reason} <span className="text-gray-400">{new Date(r.at).toLocaleDateString()}</span></li>)}
                  </ul>
                )}
              </div>
              <div className="flex flex-col gap-1.5 shrink-0">
                {l.status !== 'removed'
                  ? <button type="button" disabled={busy === l.id} onClick={() => remove(l)} className="h-8 px-3 rounded-lg bg-red-600/80 hover:bg-red-600 text-white text-xs font-bold">Remove</button>
                  : <button type="button" disabled={busy === l.id} onClick={() => act(l, 'restore')} className="h-8 px-3 rounded-lg bg-gray-700 text-white text-xs font-bold">Restore</button>}
                {l.reports > 0 && <button type="button" disabled={busy === l.id} onClick={() => act(l, 'dismiss')} className="h-8 px-3 rounded-lg bg-gray-800 border border-gray-700 text-gray-200 text-xs font-bold">Dismiss</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </AdminPanel>
  );
};
