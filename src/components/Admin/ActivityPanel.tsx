import React, { useCallback, useEffect, useState } from 'react';
import { Undo2 } from 'lucide-react';
import { adminService, AdminLogEntry } from '../../services/adminService.ts';
import { useToast } from '../Toast.tsx';
import { AdminPanel, ConfirmAction } from '../AdminDashboard.tsx';

const TYPES = [
  { id: '', label: 'All' },
  { id: 'claim', label: 'Claims' },
  { id: 'firm', label: 'Firms' },
  { id: 'review', label: 'Reviews' },
  { id: 'user', label: 'Users' },
  { id: 'job', label: 'Jobs' },
  { id: 'import', label: 'Imports' },
  { id: 'settings', label: 'Settings' },
];

const VERBS: Record<string, string> = {
  'claim.approve': 'approved the claim',
  'claim.approve_verify': 'approved + license-verified',
  'claim.reject': 'rejected the claim',
  'firm.verify': 'verified',
  'firm.unverify': 'removed the badge from',
  'firm.feature': 'featured',
  'firm.unfeature': 'unfeatured',
  'firm.delete': 'deleted',
  'review.approve': 'approved the review',
  'review.delete': 'removed the review',
  'user.feature': 'featured',
  'user.unfeature': 'unfeatured',
  'user.verify': 'license-verified',
  'user.reject': 'rejected the license check of',
  'user.unverify': 'removed the badge from',
  'user.remove': 'removed',
  'job.delete': 'removed the job',
  'import.undo': 'undid',
  'members.undo': 'undid',
  'settings.keys': 'changed',
};
const COLORS: Record<string, string> = { delete: 'text-red-400', remove: 'text-red-400', reject: 'text-red-400', unverify: 'text-yellow-300', undo: 'text-gray-400' };
const colorOf = (action: string) => COLORS[action.split('.').pop()!] || 'text-emerald-400';

const when = (iso: string) => {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString();
};

const detailText = (e: AdminLogEntry) => {
  const d = e.detail || {};
  if (e.action === 'undo') return `undid “${VERBS[d.of] || d.of}”`;
  const bits: string[] = [];
  if (d.reason) bits.push(d.reason);
  if (d.until) bits.push(`until ${new Date(d.until).toLocaleDateString()}`);
  if (d.license) bits.push(d.license);
  if (d.reviewsRemoved) bits.push(`${d.reviewsRemoved} reviews removed`);
  if (Array.isArray(d.changed) && d.changed.length) bits.push(d.changed.join(', '));
  if (d.jobsRemoved !== undefined || d.firmsRemoved !== undefined) bits.push(`${d.jobsRemoved ?? 0} jobs and ${d.firmsRemoved ?? 0} firms removed`);
  if (d.text) bits.push(`“${String(d.text).slice(0, 140)}”`);
  return bits.join(' · ');
};

/** Every admin action: who did what, when, with undo where the change can be reversed. */
export const ActivityPanel: React.FC<{ onDataChange: () => void; confirmAction: ConfirmAction }> = ({ onDataChange, confirmAction }) => {
  const { showToast } = useToast();
  const [type, setType] = useState('');
  const [entries, setEntries] = useState<AdminLogEntry[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (before?: string) => {
    setLoading(true);
    try {
      const res = await adminService.log({ type, before, limit: 50 });
      setEntries((prev) => (before ? [...prev, ...res.entries] : res.entries));
      setHasMore(res.hasMore);
    } catch (err: any) {
      showToast(err.message || 'Could not load the activity log.', 'error');
    } finally {
      setLoading(false);
    }
  }, [type, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const undo = (e: AdminLogEntry) =>
    confirmAction({
      title: 'Undo this action?',
      message: `Reverses: @${e.admin} ${VERBS[e.action] || e.action} ${e.label}.`,
      confirmLabel: 'Undo',
      onConfirm: async () => {
        try {
          await adminService.undo(e.id);
          showToast('Undone.', 'success');
          onDataChange();
          await load();
        } catch (err: any) {
          showToast(err.message || 'Could not undo.', 'error');
        }
      },
    });

  return (
    <AdminPanel title="Activity log">
      <div className="flex flex-wrap gap-1.5 mb-4">
        {TYPES.map((t) => (
          <button key={t.id} onClick={() => setType(t.id)}
            className={`px-3 py-1 rounded-full text-xs border transition-colors ${type === t.id ? 'bg-brand-accent text-black border-brand-accent font-bold' : 'border-gray-700 text-gray-300 hover:border-gray-500'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {entries.length === 0 && !loading ? (
        <p className="py-10 text-center text-sm text-gray-400">No admin actions recorded yet.</p>
      ) : (
        <ol className="divide-y divide-gray-800 border border-gray-800 rounded-xl overflow-hidden">
          {entries.map((e) => {
            const extra = detailText(e);
            return (
              <li key={e.id} className={`p-3 flex items-start gap-3 text-sm ${e.undoneAt ? 'opacity-60' : ''}`}>
                <img src={`https://images.websim.com/avatar/${e.admin}`} alt="" className="w-7 h-7 rounded-full bg-gray-800 shrink-0 mt-0.5" loading="lazy" />
                <div className="min-w-0 flex-1">
                  <p className="text-gray-200">
                    <span className="font-semibold text-white">@{e.admin}</span>{' '}
                    <span className={colorOf(e.action)}>{e.action === 'undo' ? 'undid an action on' : VERBS[e.action] || e.action}</span>{' '}
                    <span className={`font-semibold text-white ${e.undoneAt ? 'line-through' : ''}`}>{e.label}</span>
                  </p>
                  {extra && <p className="text-xs text-gray-400 mt-0.5 break-words">{extra}</p>}
                  <p className="text-xs text-gray-400 mt-0.5" title={new Date(e.createdAt).toLocaleString()}>
                    {when(e.createdAt)}{e.undoneAt ? ` · undone by @${e.undoneBy} ${when(e.undoneAt)}` : ''}
                  </p>
                </div>
                {e.canUndo && (
                  <button onClick={() => undo(e)} className="h-8 px-2.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-xs font-bold text-white inline-flex items-center gap-1 shrink-0">
                    <Undo2 className="w-3.5 h-3.5" /> Undo
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {loading && <p className="text-center text-xs text-gray-400 mt-3">Loading…</p>}
      {!loading && hasMore && (
        <button onClick={() => load(entries[entries.length - 1]?.createdAt)} className="mt-3 w-full py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-xs font-bold text-white">
          Show older
        </button>
      )}
    </AdminPanel>
  );
};
