import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Search, Star, ShieldCheck, Trash2, ChevronDown, ExternalLink } from 'lucide-react';
import { adminService, AdminUserSummary, AdminUserDetail, UserFilter } from '../../services/adminService.ts';
import { useToast } from '../Toast.tsx';
import { AdminPanel, ConfirmAction } from '../AdminDashboard.tsx';

const FILTERS: { id: UserFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'License check waiting' },
  { id: 'verified', label: 'Verified' },
  { id: 'featured', label: 'Featured' },
  { id: 'owners', label: 'Firm owners' },
  { id: 'reviewers', label: 'Reviewers' },
];
const REJECT_PRESETS = ['License not found', 'Name mismatch', 'License expired', 'Need a document'];
const date = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString() : '—');

/** Search members, see their firms, claims and reviews, and feature, verify or remove them. */
export const UsersPanel: React.FC<{ onDataChange: () => void; confirmAction: ConfirmAction }> = ({ onDataChange, confirmAction }) => {
  const { showToast } = useToast();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<UserFilter>('all');
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const reqId = useRef(0);

  const search = useCallback(async (offset = 0) => {
    const id = ++reqId.current;
    setLoading(true);
    try {
      const res = await adminService.searchUsers(query.trim(), filter, offset);
      if (id !== reqId.current) return;
      setUsers((prev) => (offset ? [...prev, ...res.users] : res.users));
      setTotal(res.total);
    } catch (err: any) {
      showToast(err.message || 'Could not load users.', 'error');
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [query, filter, showToast]);

  useEffect(() => {
    const t = setTimeout(() => search(0), 250);
    return () => clearTimeout(t);
  }, [search]);

  const loadDetail = useCallback(async (id: string) => {
    try {
      setDetail(await adminService.userDetail(id));
    } catch (err: any) {
      showToast(err.message || 'Could not load this user.', 'error');
    }
  }, [showToast]);

  const toggle = (u: AdminUserSummary) => {
    if (openId === u.id) { setOpenId(null); return; }
    setOpenId(u.id);
    setDetail(null);
    loadDetail(u.id);
  };

  // Runs an action, then refreshes the row, the open detail and the rest of the app.
  const act = async (u: AdminUserSummary, body: Parameters<typeof adminService.userAction>[1], done: string) => {
    try {
      await adminService.userAction(u.id, body);
      showToast(done, 'success');
      onDataChange();
      if (body.action === 'remove') {
        setUsers((list) => list.filter((x) => x.id !== u.id));
        setTotal((n) => n - 1);
        setOpenId(null);
      } else {
        const fresh = await adminService.userDetail(u.id);
        setDetail(fresh);
        setUsers((list) => list.map((x) => (x.id === u.id ? { ...x, ...fresh.user, firms: x.firms, claims: x.claims, reviews: x.reviews } : x)));
      }
    } catch (err: any) {
      showToast(err.message || 'Could not update this user.', 'error');
    }
  };

  const feature = (u: AdminUserSummary) =>
    act(u, { action: 'feature', value: !u.isFeatured }, u.isFeatured ? `@${u.username} is no longer featured.` : `@${u.username} is featured.`);

  const verify = (u: AdminUserSummary) =>
    confirmAction({
      title: `Mark @${u.username} license-verified?`,
      message: 'They get the verified badge on their profile. Check the license with the state board first.',
      confirmLabel: 'Verify',
      onConfirm: () => act(u, { action: 'verify', status: 'approved' }, `@${u.username} is license-verified.`),
    });

  const reject = (u: AdminUserSummary) =>
    confirmAction({
      title: `Reject @${u.username}'s license check?`,
      message: 'They are notified with your reason and can submit again.',
      isDestructive: true,
      confirmLabel: 'Reject',
      reason: { required: true, presets: REJECT_PRESETS },
      onConfirm: (reason) => act(u, { action: 'verify', status: 'rejected', reason }, 'License check rejected.'),
    });

  const revoke = (u: AdminUserSummary) =>
    confirmAction({
      title: `Remove @${u.username}'s verified badge?`,
      message: 'You can undo this from the Activity log.',
      isDestructive: true,
      confirmLabel: 'Remove badge',
      reason: { required: true, presets: ['License expired', 'License not found', 'Name mismatch'] },
      onConfirm: (reason) => act(u, { action: 'verify', status: 'revoked', reason }, 'Verified badge removed.'),
    });

  const remove = (u: AdminUserSummary) =>
    confirmAction({
      title: `Remove @${u.username}?`,
      message: 'Deletes their profile and private files (résumé, license uploads). Files cannot be restored; the profile and reviews can be, from the Activity log.',
      isDestructive: true,
      confirmLabel: 'Remove user',
      reason: { presets: ['Spam account', 'Fake reviews', 'Requested by the user'] },
      option: { label: `Also remove their ${u.reviews} review${u.reviews === 1 ? '' : 's'}`, defaultChecked: u.reviews > 0 },
      onConfirm: (reason, purgeReviews) => act(u, { action: 'remove', reason, purgeReviews: !!purgeReviews }, `@${u.username} removed.`),
    });

  const removeReview = (u: AdminUserSummary, r: AdminUserDetail['reviews'][number]) =>
    confirmAction({
      title: 'Remove this review?',
      message: `The ${r.rating}★ review on ${r.companyName} will be deleted. You can restore it from the Activity log.`,
      isDestructive: true,
      confirmLabel: 'Remove review',
      onConfirm: async () => {
        try {
          await adminService.removeReview(r.id);
          showToast('Review removed.', 'success');
          onDataChange();
          loadDetail(u.id);
        } catch (err: any) {
          showToast(err.message || 'Could not remove the review.', 'error');
        }
      },
    });

  const btn = 'h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors';

  const renderDetail = (u: AdminUserSummary) => {
    if (!detail || detail.user.id !== u.id) return <p className="text-xs text-gray-400 p-4">Loading…</p>;
    const v = detail.user.verification;
    return (
      <div className="p-4 pt-0 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <button onClick={() => feature(u)} className={`${btn} ${u.isFeatured ? 'bg-brand-accent text-black' : 'bg-gray-800 hover:bg-gray-700 text-white'}`}>
            <Star className="w-3.5 h-3.5" /> {u.isFeatured ? 'Featured' : 'Feature'}
          </button>
          {u.verificationStatus === 'pending' ? (
            <>
              <button onClick={() => verify(u)} className={`${btn} bg-emerald-600 hover:bg-emerald-500 text-white`}><ShieldCheck className="w-3.5 h-3.5" /> Verify license</button>
              <button onClick={() => reject(u)} className={`${btn} bg-gray-800 hover:bg-gray-700 text-white`}>Reject check</button>
            </>
          ) : u.isVerified ? (
            <button onClick={() => revoke(u)} className={`${btn} bg-gray-800 hover:bg-gray-700 text-yellow-300`}>Remove verified badge</button>
          ) : (
            <button onClick={() => verify(u)} className={`${btn} bg-gray-800 hover:bg-gray-700 text-white`}><ShieldCheck className="w-3.5 h-3.5" /> Mark verified</button>
          )}
          <a href={`https://websim.com/@${u.username}`} target="_blank" rel="noopener noreferrer" className={`${btn} bg-gray-800 hover:bg-gray-700 text-white`}>
            websim profile <ExternalLink className="w-3 h-3" />
          </a>
          <button onClick={() => remove(u)} className={`${btn} ml-auto bg-red-600/80 hover:bg-red-600 text-white`}><Trash2 className="w-3.5 h-3.5" /> Remove user</button>
        </div>

        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2">
          <div><dt className="text-gray-400">Email</dt><dd className="text-gray-200 break-all">{u.email || '—'}</dd></div>
          <div><dt className="text-gray-400">Type</dt><dd className="text-gray-200">{u.userType || '—'}</dd></div>
          <div><dt className="text-gray-400">Joined</dt><dd className="text-gray-200">{date(u.createdAt)}</dd></div>
          <div><dt className="text-gray-400">Applications</dt><dd className="text-gray-200">{detail.applications}</dd></div>
          {v?.details?.licenseNumber && (
            <div className="col-span-2">
              <dt className="text-gray-400">License</dt>
              <dd className="text-gray-200">
                {v.details.state} #{v.details.licenseNumber} · {v.status}{v.reason ? ` (${v.reason})` : ''}
                {v.licenseUrl && <> · <a href={v.licenseUrl} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">document</a></>}
              </dd>
            </div>
          )}
        </dl>

        {detail.firms.length > 0 && (
          <section>
            <h5 className="font-bold text-gray-300 mb-1">Firms</h5>
            <ul className="space-y-1">
              {detail.firms.map((f) => (
                <li key={f.id} className="text-gray-300">
                  <a href={`#/surveyor/${encodeURIComponent(f.slug)}`} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">{f.name}</a>
                  {' '}<span className="text-gray-400">{f.city}, {f.state}</span>{f.isVerified && <span className="text-emerald-400"> · verified</span>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {detail.claims.length > 0 && (
          <section>
            <h5 className="font-bold text-gray-300 mb-1">Claims</h5>
            <ul className="space-y-1">
              {detail.claims.map((c) => (
                <li key={c.id} className="text-gray-300">
                  {c.companyName} · <span className={c.status === 'approved' ? 'text-emerald-400' : c.status === 'rejected' ? 'text-red-400' : 'text-amber-300'}>{c.status}</span>
                  <span className="text-gray-400"> · {date(c.createdAt)}{c.reason ? ` · ${c.reason}` : ''}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {detail.reviews.length > 0 && (
          <section>
            <h5 className="font-bold text-gray-300 mb-1">Reviews</h5>
            <ul className="space-y-2">
              {detail.reviews.map((r) => (
                <li key={r.id} className="flex items-start gap-2 bg-gray-950/60 border border-gray-800 rounded-lg p-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-gray-300">
                      <span className="text-brand-accent">{r.rating}★</span> on {r.companyName}
                      <span className="text-gray-400"> · {r.date}{r.status !== 'published' ? ` · ${r.status}` : ''}{r.reports ? ` · reported ${r.reports}×` : ''}</span>
                    </p>
                    <p className="text-gray-400 line-clamp-2">{r.text}</p>
                  </div>
                  <button onClick={() => removeReview(u, r)} aria-label="Remove review" className="p-1 text-gray-400 hover:text-red-400 shrink-0"><Trash2 className="w-4 h-4" /></button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {detail.log.length > 0 && (
          <section>
            <h5 className="font-bold text-gray-300 mb-1">Admin history</h5>
            <ul className="space-y-0.5 text-gray-400">
              {detail.log.map((e) => (
                <li key={e.id}>{new Date(e.createdAt).toLocaleString()} · @{e.admin} · {e.action}{e.detail.reason ? ` · ${e.detail.reason}` : ''}{e.undoneAt ? ' · undone' : ''}</li>
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  };

  return (
    <AdminPanel title={`Users${total ? ` (${total.toLocaleString()})` : ''}`}>
      <div className="relative mb-3">
        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name, @username or email"
          aria-label="Search users"
          className="w-full bg-gray-900 border border-gray-700 rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:border-brand-accent outline-none"
        />
      </div>
      <div className="flex flex-wrap gap-1.5 mb-4">
        {FILTERS.map((f) => (
          <button key={f.id} onClick={() => setFilter(f.id)}
            className={`px-3 py-1 rounded-full text-xs border transition-colors ${filter === f.id ? 'bg-brand-accent text-black border-brand-accent font-bold' : 'border-gray-700 text-gray-300 hover:border-gray-500'}`}>
            {f.label}
          </button>
        ))}
      </div>

      <div className="divide-y divide-gray-800 border border-gray-800 rounded-xl overflow-hidden">
        {users.map((u) => (
          <div key={u.id} className={openId === u.id ? 'bg-gray-900/70' : ''}>
            <button onClick={() => toggle(u)} aria-expanded={openId === u.id} className="w-full flex items-center gap-3 p-3 text-left hover:bg-white/5">
              <img src={u.avatarUrl} alt="" className="w-9 h-9 rounded-full bg-gray-800 shrink-0" loading="lazy" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white truncate">
                  {u.name} <span className="text-gray-400 font-normal">@{u.username}</span>
                </p>
                <p className="text-xs text-gray-400 flex flex-wrap gap-x-2">
                  {u.isVerified && <span className="text-emerald-400">verified</span>}
                  {u.verificationStatus === 'pending' && <span className="text-amber-300">license check waiting</span>}
                  {u.isFeatured && <span className="text-brand-accent">featured</span>}
                  <span>{u.firms} firm{u.firms === 1 ? '' : 's'} · {u.claims} claim{u.claims === 1 ? '' : 's'} · {u.reviews} review{u.reviews === 1 ? '' : 's'}</span>
                  <span>joined {date(u.createdAt)}</span>
                </p>
              </div>
              <ChevronDown className={`w-4 h-4 text-gray-400 shrink-0 transition-transform ${openId === u.id ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {openId === u.id && renderDetail(u)}
          </div>
        ))}
        {!loading && users.length === 0 && <p className="p-6 text-center text-sm text-gray-400">No users match.</p>}
      </div>
      {loading && <p className="text-center text-xs text-gray-400 mt-3">Loading…</p>}
      {!loading && users.length < total && (
        <button onClick={() => search(users.length)} className="mt-3 w-full py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-xs font-bold text-white">
          Show more ({total - users.length} left)
        </button>
      )}
    </AdminPanel>
  );
};
