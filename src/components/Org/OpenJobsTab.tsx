import React, { useCallback, useEffect, useState } from 'react';
import { directoryV2, TIMING_LABELS, type ScoutOffer } from '../../services/directoryV2.ts';
import { Notice, StatusChip, LoadingBlock, btnPrimary, btnSecondary, fmtDate } from './ui.tsx';

const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 6e4));
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : fmtDate(iso);
};
const took = (m: number | null) => (m === null ? '' : m < 1 ? 'in under a minute' : m < 60 ? `in ${m} min` : `in ${Math.round(m / 60)} h`);
const STATUS: Record<ScoutOffer['offerStatus'], { tone: 'good' | 'warn' | 'bad' | 'neutral'; label: string }> = {
  sent: { tone: 'warn', label: 'Open: first to claim wins' },
  claimed: { tone: 'good', label: 'You claimed it' },
  too_slow: { tone: 'bad', label: 'Too slow' },
  passed: { tone: 'neutral', label: 'You passed' },
  expired: { tone: 'neutral', label: 'Closed unclaimed' },
  withdrawn: { tone: 'neutral', label: 'Withdrawn by customer' },
};

/**
 * Find-me requests Surveyor Scout sent to this firm and its neighbours. The first firm to claim one gets the customer's
 * details as a quote request; the others see that it went to someone faster.
 */
export const OpenJobsTab: React.FC<{ firmId: string; openRequests: () => void }> = ({ firmId, openRequests }) => {
  const [offers, setOffers] = useState<ScoutOffer[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error' | 'warn'; text: React.ReactNode } | null>(null);
  const load = useCallback(() => { setError(''); directoryV2.scoutOffers(firmId).then((r) => setOffers(r.offers)).catch((e) => setError(e.message)); }, [firmId]);
  useEffect(load, [load]);
  // New jobs go to several firms at once, so keep the list fresh while it's open.
  useEffect(() => { const t = window.setInterval(() => { if (document.visibilityState === 'visible') load(); }, 30000); return () => window.clearInterval(t); }, [load]);

  const claim = async (o: ScoutOffer) => {
    setBusy(o.requestId); setMsg(null);
    try {
      await directoryV2.claimScout(o.requestId, firmId);
      setMsg({ tone: 'success', text: <>You got it. {o.reference} is now in your quote requests with the customer's contact details. <button className="underline font-bold" onClick={openRequests}>Open it</button></> });
    } catch (e: any) {
      setMsg({ tone: e?.details?.tooSlow ? 'warn' : 'error', text: e?.details?.tooSlow ? 'Too slow: another company claimed this job first.' : e.message });
    } finally { setBusy(null); load(); }
  };
  const pass = async (o: ScoutOffer) => {
    setBusy(o.requestId); setMsg(null);
    try { await directoryV2.passScout(o.requestId, firmId); } catch (e: any) { setMsg({ tone: 'error', text: e.message }); } finally { setBusy(null); load(); }
  };

  if (error) return <Notice tone="error">{error} <button className="underline font-bold" onClick={load}>Retry</button></Notice>;
  if (!offers) return <LoadingBlock label="Loading open jobs" />;
  const open = offers.filter((o) => o.offerStatus === 'sent');
  const rest = offers.filter((o) => o.offerStatus !== 'sent');
  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-300">When someone nearby asks Surveyor Scout to find them a surveyor, we send the job to the closest firms at once. <b className="text-white">The first firm to claim it gets the customer's contact details.</b></p>
      {msg && <div aria-live="polite"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      {!offers.length && <p className="text-sm text-gray-400">No jobs yet. They're sent to firms whose coverage includes the property, so keep Coverage &amp; availability up to date and turn on notifications.</p>}
      {open.length > 0 && (
        <ul className="space-y-3">{open.map((o) => (
          <li key={o.requestId} className="p-4 rounded-xl border-2 border-brand-accent/60 bg-brand-accent/5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="flex-1 min-w-0 font-black text-white">{o.projectLabel} · {o.siteArea}</p>
              <StatusChip tone="warn">Sent to {o.sentTo} firm{o.sentTo === 1 ? '' : 's'}</StatusChip>
            </div>
            <p className="text-xs text-gray-400 mt-1">{ago(o.offeredAt)} · {TIMING_LABELS[o.timing] || o.timing}{o.distanceMiles !== null ? ` · ~${o.distanceMiles} mi from your nearest office` : ''} · {o.coverageLabel}</p>
            <p className="text-sm text-gray-100 mt-2 whitespace-pre-line break-words">“{o.message}”</p>
            {o.siteNotes && <p className="text-xs text-gray-400 mt-1">Site notes: {o.siteNotes}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              <button className={btnPrimary} disabled={busy === o.requestId} onClick={() => claim(o)}>{busy === o.requestId ? 'Claiming…' : 'Claim this job'}</button>
              <button className={btnSecondary} disabled={busy === o.requestId} onClick={() => pass(o)}>Pass</button>
            </div>
          </li>
        ))}</ul>
      )}
      {rest.length > 0 && (
        <section>
          <h3 className="text-xs font-bold uppercase tracking-wide text-gray-400 mb-2">Earlier</h3>
          <ul className="space-y-2">{rest.map((o) => (
            <li key={o.requestId} className="p-3 rounded-xl bg-gray-900/60 border border-gray-700">
              <div className="flex flex-wrap items-center gap-2">
                <p className="flex-1 min-w-0 font-bold text-white text-sm">{o.projectLabel} · {o.siteArea}</p>
                <StatusChip tone={STATUS[o.offerStatus].tone}>{STATUS[o.offerStatus].label}</StatusChip>
              </div>
              <p className="text-xs text-gray-400 mt-1">{o.reference} · {fmtDate(o.offeredAt)}
                {o.wonBy === 'another' && ` · another company claimed it ${took(o.claimMinutes)}`}
                {o.wonBy === 'you' && <> · <button className="underline text-brand-accent" onClick={openRequests}>Open in quote requests</button></>}</p>
            </li>
          ))}</ul>
        </section>
      )}
    </div>
  );
};
