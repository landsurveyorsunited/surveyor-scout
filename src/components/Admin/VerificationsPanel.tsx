import React, { useCallback, useEffect, useState } from 'react';
import { User, RecruiterApplication } from '../../types.ts';
import { api } from '../../services/api.ts';
import { UserSearch } from 'lucide-react';
import { authService } from '../../services/authService.ts';
import { adminService } from '../../services/adminService.ts';
import { claimService, Claim } from '../../services/claimService.ts';
import { useToast } from '../Toast.tsx';
import { BriefcaseIcon, CheckBadgeIcon } from '../icons.tsx';
import { AdminPanel } from '../AdminDashboard.tsx';
import { tap, cardActions } from './ResponsiveTable.tsx';

const stateBoardSearch = (state?: string, license?: string) =>
  `https://www.google.com/search?q=${encodeURIComponent(`${state || ''} board of professional land surveyors license lookup ${license || ''}`)}`;

/**
 * Admin review queue: firm ownership claims, firm license checks, and personal
 * license checks. Check the license with the state board before approving.
 */
export const VerificationsPanel: React.FC<{ onDataChange: () => void; confirmAction?: (config: any) => void }> = ({ onDataChange }) => {
  const { showToast } = useToast();
  const [claims, setClaims] = useState<Claim[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [recruiters, setRecruiters] = useState<RecruiterApplication[]>([]);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // The server returns only what is waiting; no full user list comes to the browser.
      const [pendingClaims, pendingUsers, pendingRecruiters] = await Promise.all([claimService.listClaims('pending'), adminService.pendingVerifications(),
        api<{ applications: RecruiterApplication[] }>('/api/admin/recruiters').then((r) => r.applications).catch(() => [])]);
      setClaims(pendingClaims);
      setUsers(pendingUsers);
      setRecruiters(pendingRecruiters);
    } catch (err: any) {
      showToast(err.message || 'Could not load the review queue.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const decideClaim = async (claim: Claim, decision: 'approve' | 'approve_verify' | 'reject') => {
    setBusy(claim.id);
    try {
      await claimService.decide(claim.id, decision, reasons[claim.id]);
      showToast(
        decision === 'reject' ? 'Claim rejected.' : decision === 'approve' ? `@${claim.username} now manages ${claim.companyName}.` : `${claim.companyName} approved and license-verified.`,
        'success'
      );
      onDataChange();
      await load();
    } catch (err: any) {
      showToast(err.message || 'Could not save the decision.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const decideUser = async (u: User, status: 'approved' | 'rejected') => {
    setBusy(u.id);
    try {
      await authService.verifyUser(u.id, status, reasons[u.id]);
      showToast(status === 'approved' ? `${u.name} is now license-verified.` : 'Request rejected.', 'success');
      onDataChange();
      await load();
    } catch (err: any) {
      showToast(err.message || 'Could not save the decision.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const decideRecruiter = async (a: RecruiterApplication, decision: 'approve' | 'reject') => {
    setBusy(a.id);
    try {
      await api(`/api/admin/recruiters/${encodeURIComponent(a.id)}`, { body: { decision, reason: reasons[a.id] } });
      showToast(decision === 'approve' ? `${a.agencyName} can now list jobs.` : 'Application rejected.', 'success');
      onDataChange();
      await load();
    } catch (err: any) {
      showToast(err.message || 'Could not save the decision.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const reasonInput = (id: string) => (
    <input
      value={reasons[id] || ''}
      onChange={(e) => setReasons((r) => ({ ...r, [id]: e.target.value }))}
      placeholder="Reason, if rejecting"
      className="flex-1 min-w-[160px] max-md:!basis-full bg-gray-950 border border-gray-700 rounded px-2 py-1.5 text-base md:text-xs text-white focus:border-brand-accent outline-none"
    />
  );
  const btn = `px-3 py-1.5 ${tap} max-md:text-sm rounded text-xs font-bold disabled:opacity-50`;
  const linkTap = 'max-md:inline-flex max-md:items-center max-md:min-h-[44px]';

  return (
    <AdminPanel title="Review queue">
      {loading ? (
        <p className="text-gray-400 text-sm">Loading…</p>
      ) : (
        <div className="space-y-8">
          <section>
            <h4 className="text-brand-accent font-bold mb-3 flex items-center gap-2">
              <BriefcaseIcon className="w-5 h-5" /> Firm claims &amp; license checks ({claims.length})
            </h4>
            <div className="space-y-3">
              {claims.map((c) => (
                <div key={c.id} className="bg-gray-900 p-4 rounded-lg border border-gray-700 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-white">
                        {c.companyName} <span className="text-gray-400 font-normal text-xs">{c.companyLocation}</span>
                      </p>
                      <p className="text-xs text-gray-400">
                        {c.kind === 'verification' ? 'License check requested by the owner' : 'Ownership claim'} ·{' '}
                        <a href={`https://websim.com/@${c.username}`} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">
                          @{c.username}
                        </a>{' '}
                        · {new Date(c.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    {c.documentUrl && (
                      <a href={c.documentUrl} target="_blank" rel="noopener noreferrer" className={`text-xs text-blue-400 hover:underline ${linkTap}`}>
                        Open document
                      </a>
                    )}
                  </div>
                  <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1 text-xs">
                    <div><dt className="text-gray-400">Name</dt><dd className="text-gray-200">{c.contactName || '—'}{c.role ? ` (${c.role})` : ''}</dd></div>
                    <div>
                      <dt className="text-gray-400">License</dt>
                      <dd className="text-gray-200">
                        {c.licenseState} #{c.licenseNumber}{' '}
                        <a href={stateBoardSearch(c.licenseState, c.licenseNumber)} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">
                          look up
                        </a>
                      </dd>
                    </div>
                    <div><dt className="text-gray-400">Contact</dt><dd className="text-gray-200 break-all">{[c.phone, c.email].filter(Boolean).join(' · ') || '—'}</dd></div>
                  </dl>
                  {c.signals && (
                    <div className="flex flex-wrap gap-1.5">
                      {([['emailMatchesWebsite', 'Email matches firm website', true], ['emailMatchesListing', 'Email matches listing', true], ['phoneMatchesListing', 'Phone matches listing', true],
                        ['licenseStateMatches', 'License state matches firm', true], ['freeEmail', 'Free email provider', false]] as const)
                        .filter(([k]) => c.signals![k]).map(([k, text, good]) => (
                          <span key={k} className={`text-xs font-semibold px-2 py-0.5 rounded-full ${good ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}`}>{good ? '✓' : '!'} {text}</span>
                        ))}
                      {!c.signals.licenseStateMatches && <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300">! License state differs from firm</span>}
                    </div>
                  )}
                  <p className={`text-xs ${c.emailVerified?'text-emerald-300':'text-amber-300'}`}>{c.emailVerified?`Business email verified by code${c.emailVerifiedAt?' · '+new Date(c.emailVerifiedAt).toLocaleString():''}`:'Business email has not been verified by code'}</p>
                  {c.note && <p className="text-xs text-gray-400">“{c.note}”</p>}
                  {c.aiCheck && <p className="text-xs text-gray-400"><span className="font-bold text-amber-300">Self-reported check (from the claimant's browser, not verified by the server):</span> {c.aiCheck}</p>}
                  <div className={`flex flex-wrap gap-2 pt-1 ${cardActions}`}>
                    {reasonInput(c.id)}
                    <button disabled={busy === c.id} onClick={() => decideClaim(c, 'reject')} className={`${btn} bg-red-600/80 hover:bg-red-600 text-white`}>Reject</button>
                    {c.kind !== 'verification' && (
                      <button disabled={busy === c.id} onClick={() => decideClaim(c, 'approve')} className={`${btn} bg-gray-700 hover:bg-gray-600 text-white`}>
                        Approve owner
                      </button>
                    )}
                    <button disabled={busy === c.id} onClick={() => decideClaim(c, 'approve_verify')} className={`${btn} bg-emerald-600 hover:bg-emerald-500 text-white`}>
                      {c.kind === 'verification' ? 'License checked: verify' : 'Approve + license verified'}
                    </button>
                  </div>
                </div>
              ))}
              {claims.length === 0 && <p className="text-gray-400 text-sm italic">Nothing waiting.</p>}
            </div>
          </section>

          <section>
            <h4 className="text-blue-400 font-bold mb-3 flex items-center gap-2">
              <CheckBadgeIcon className="w-5 h-5" /> Personal license checks ({users.length})
            </h4>
            <div className="space-y-3">
              {users.map((u) => {
                const v = u.verificationRequest!;
                return (
                  <div key={u.id} className="bg-gray-900 p-4 rounded-lg border border-gray-700 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="font-bold text-white">
                        {u.name}{' '}
                        <a href={`https://websim.com/@${u.slug}`} target="_blank" rel="noopener noreferrer" className="text-xs font-normal text-blue-400 hover:underline">
                          @{u.slug}
                        </a>
                      </p>
                      {v.licenseUrl && (
                        <a href={v.licenseUrl} target="_blank" rel="noopener noreferrer" className={`text-xs text-blue-400 hover:underline ${linkTap}`}>Open document</a>
                      )}
                    </div>
                    <p className="text-xs text-gray-300">
                      {v.details?.state} #{v.details?.licenseNumber}
                      {v.details?.expiryDate ? ` · expires ${v.details.expiryDate}` : ''}{' '}
                      <a href={stateBoardSearch(v.details?.state, v.details?.licenseNumber)} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">
                        look up
                      </a>
                    </p>
                    <div className={`flex flex-wrap gap-2 ${cardActions}`}>
                      {reasonInput(u.id)}
                      <button disabled={busy === u.id} onClick={() => decideUser(u, 'rejected')} className={`${btn} bg-red-600/80 hover:bg-red-600 text-white`}>Reject</button>
                      <button disabled={busy === u.id} onClick={() => decideUser(u, 'approved')} className={`${btn} bg-emerald-600 hover:bg-emerald-500 text-white`}>Verify</button>
                    </div>
                  </div>
                );
              })}
              {users.length === 0 && <p className="text-gray-400 text-sm italic">Nothing waiting.</p>}
            </div>
          </section>

          <section>
            <h4 className="text-emerald-300 font-bold mb-3 flex items-center gap-2">
              <UserSearch className="w-5 h-5" /> Recruiter applications ({recruiters.length})
            </h4>
            <div className="space-y-3">
              {recruiters.map((a) => (
                <div key={a.id} className="bg-gray-900 p-4 rounded-lg border border-gray-700 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-white">{a.agencyName} <span className="text-gray-400 font-normal text-xs">{[a.city, a.state].filter(Boolean).join(', ')}</span></p>
                      <p className="text-xs text-gray-400">
                        <a href={`https://websim.com/@${a.username}`} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">@{a.username}</a>
                        {' '}· {new Date(a.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    {a.website && <a href={a.website} target="_blank" rel="noopener noreferrer" className={`text-xs text-blue-400 hover:underline ${linkTap}`}>Open website</a>}
                  </div>
                  <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1 text-xs">
                    <div><dt className="text-gray-400">Email</dt><dd className="text-gray-200 break-all">{a.email}</dd></div>
                    <div><dt className="text-gray-400">Phone</dt><dd className="text-gray-200">{a.phone || '—'}</dd></div>
                    <div><dt className="text-gray-400">LinkedIn</dt><dd className="text-gray-200 break-all">{a.linkedin ? <a href={/^https?:/.test(a.linkedin) ? a.linkedin : `https://${a.linkedin}`} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">profile</a> : '—'}</dd></div>
                  </dl>
                  {a.signals && (
                    <div className="flex flex-wrap gap-1.5">
                      {a.signals.emailMatchesWebsite && <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300">✓ Email matches website</span>}
                      {a.signals.freeEmail && <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300">! Free email provider</span>}
                    </div>
                  )}
                  {a.specialty && <p className="text-xs text-gray-300">Places: {a.specialty}</p>}
                  {a.note && <p className="text-xs text-gray-400">“{a.note}”</p>}
                  <div className={`flex flex-wrap gap-2 pt-1 ${cardActions}`}>
                    {reasonInput(a.id)}
                    <button disabled={busy === a.id} onClick={() => decideRecruiter(a, 'reject')} className={`${btn} bg-red-600/80 hover:bg-red-600 text-white`}>Reject</button>
                    <button disabled={busy === a.id} onClick={() => decideRecruiter(a, 'approve')} className={`${btn} bg-emerald-600 hover:bg-emerald-500 text-white`}>Approve recruiter</button>
                  </div>
                </div>
              ))}
              {recruiters.length === 0 && <p className="text-gray-400 text-sm italic">Nothing waiting.</p>}
            </div>
          </section>
        </div>
      )}
    </AdminPanel>
  );
};
