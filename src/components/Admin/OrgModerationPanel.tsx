import { OperatorTools } from './OperatorTools.tsx';
import { FailedDeliveries } from './FailedDeliveries.tsx';
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { orgService } from '../../services/orgService.ts';
import { Notice, StatusChip, LoadingBlock, btnPrimary, btnSecondary, btnDanger, credentialKindLabel, fmtDate } from '../Org/ui.tsx';

/** New listings, likely duplicates, competing claims and credential checks. */
export const OrgModerationPanel: React.FC<{ onDataChange?: () => void }> = ({ onDataChange }) => {
  const [data, setData] = useState<Awaited<ReturnType<typeof orgService.moderation>> | null>(null);
  const [migration, setMigration] = useState<Awaited<ReturnType<typeof orgService.migration>> | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const load = useCallback(async () => {
    setError('');
    try { const [d, m] = await Promise.all([orgService.moderation(), orgService.migration()]); setData(d); setMigration(m); }
    catch (e: any) { setError(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const act = async (key: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(key); setMsg(null);
    try { await fn(); setMsg({ tone: 'success', text: done }); await load(); onDataChange?.(); }
    catch (e: any) { setMsg({ tone: 'error', text: e.message }); }
    finally { setBusy(null); }
  };

  if (error && !data) return <Notice tone="error">Could not load the queue: {error} <button className="underline font-bold" onClick={load}>Retry</button></Notice>;
  if (!data) return <LoadingBlock label="Loading organization queue" />;
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-xl font-bold text-white">Organizations</h2>
        <p className="text-sm text-gray-400">New listings, possible duplicates, competing claims and license checks. Approving a listing or claim never marks a credential as checked.</p>
      </header>
      {msg && <div aria-live="polite"><Notice tone={msg.tone}>{msg.text}</Notice></div>}

      <section aria-labelledby="mod-items">
        <h3 id="mod-items" className="text-sm font-bold uppercase tracking-wider text-gray-400 mb-2">Listings and conflicts ({data.items.length})</h3>
        {data.items.length === 0 ? <p className="text-sm text-gray-400">Nothing waiting.</p> : (
          <ul className="space-y-3">
            {data.items.map((i) => (
              <li key={i.id} className="p-4 rounded-xl bg-gray-900/60 border border-gray-700 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusChip tone={i.kind === 'claim_conflict' ? 'bad' : 'warn'}>{i.kind === 'claim_conflict' ? 'Competing claims' : i.duplicates?.length ? 'New listing · possible duplicate' : 'New listing'}</StatusChip>
                  <span className="font-bold text-white">{i.firm.name}</span>
                  <span className="text-xs text-gray-400">{[i.firm.city, i.firm.state].filter(Boolean).join(', ')} · by @{i.username} · {fmtDate(i.createdAt)}</span>
                </div>
                {i.kind === 'new_listing' && <p className="text-xs text-gray-400">{[i.firm.phone, i.firm.website].filter(Boolean).join(' · ') || 'No phone or website given'} · source: {i.firm.provenance?.source || 'unknown'}</p>}
                {i.note && <p className="text-sm text-gray-300">{i.note}</p>}
                {i.duplicates?.length > 0 && (
                  <div className="text-sm">
                    <p className="text-gray-300">Similar existing firms:</p>
                    <ul className="mt-1 space-y-1">
                      {i.duplicates.map((d: any) => (
                        <li key={d.id} className="flex flex-wrap items-center gap-2">
                          <span className="text-white">{d.name}</span><span className="text-xs text-gray-400">{d.city}, {d.state} · {d.claimed ? 'managed' : 'unclaimed'}</span>
                          <button className={btnSecondary} disabled={!!busy} onClick={() => act(i.id, () => orgService.decideModeration(i.id, { decision: 'merge', targetId: d.id }), `Merged into ${d.name}; old links now lead there.`)}>Merge into this</button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="flex flex-wrap gap-2 pt-1">
                  {i.kind === 'new_listing' ? (
                    <>
                      <button className={btnPrimary} disabled={!!busy} onClick={() => act(i.id, () => orgService.decideModeration(i.id, { decision: 'approve' }), 'Listing published and submitter made owner.')}>Approve listing</button>
                      <button className={btnDanger} disabled={!!busy} onClick={() => { const reason = prompt('Reason shown to the submitter') || ''; act(i.id, () => orgService.decideModeration(i.id, { decision: 'reject', reason }), 'Listing rejected.'); }}>Reject</button>
                    </>
                  ) : (
                    <>
                      <Link className={btnSecondary} to="/admin/queue">Open claims queue</Link>
                      <button className={btnSecondary} disabled={!!busy} onClick={() => act(i.id, () => orgService.decideModeration(i.id, { decision: 'dismiss' }), 'Dismissed.')}>Dismiss</button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="mod-creds">
        <h3 id="mod-creds" className="text-sm font-bold uppercase tracking-wider text-gray-400 mb-2">Credentials to check ({data.credentials.length})</h3>
        {data.credentials.length === 0 ? <p className="text-sm text-gray-400">Nothing waiting.</p> : (
          <ul className="space-y-2">
            {data.credentials.map((c) => (
              <li key={c.id} className="p-3 rounded-xl bg-gray-900/60 border border-gray-700 flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-white">{c.firmName} · {c.jurisdiction} {c.identifier}</p>
                  <p className="text-xs text-gray-400">{credentialKindLabel(c.kind)} · check at {c.sourceUrl ? <a className="underline" href={c.sourceUrl} target="_blank" rel="noopener noreferrer">{c.source}</a> : c.source}{c.holderName ? ` · holder ${c.holderName}` : ''}</p>
                </div>
                <button className={btnPrimary} disabled={!!busy} onClick={() => act(c.id, () => orgService.checkCredential(c.id, 'verified'), 'Marked as checked and valid.')}>Valid</button>
                <button className={btnSecondary} disabled={!!busy} onClick={() => act(c.id, () => orgService.checkCredential(c.id, 'expired'), 'Marked expired.')}>Expired</button>
                <button className={btnDanger} disabled={!!busy} onClick={() => { const note = prompt('What did the board record show?') || ''; act(c.id, () => orgService.checkCredential(c.id, 'rejected', note), 'Marked as not confirmed.'); }}>Not found</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <FailedDeliveries />

      <OperatorTools />

      {migration && (
        <section aria-labelledby="mod-mig" className="p-4 rounded-xl border border-gray-800">
          <h3 id="mod-mig" className="text-sm font-bold uppercase tracking-wider text-gray-400">Organization migration</h3>
          <p className="text-sm text-gray-300 mt-2">
            {migration.counts.companies} firms · {migration.counts.aliases} link aliases · {migration.counts.offices} offices ({migration.counts.primaryOffices} main) · {migration.counts.claims} claims · {migration.counts.members} members
          </p>
          <p className="text-xs text-gray-400 mt-1">{migration.runs.length ? `Last run ${fmtDate(migration.runs[0].ranAt)}. Re-running only fills gaps; it never changes or removes records.` : 'Not run yet.'}</p>
          <button className={`${btnSecondary} mt-3`} disabled={!!busy} onClick={() => act('migration', () => orgService.runMigration(), 'Migration re-run. Counts above are current.')}>Re-run migration</button>
        </section>
      )}
    </div>
  );
};
