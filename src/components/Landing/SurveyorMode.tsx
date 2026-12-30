import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api.ts';
import { useAuth } from '../../hooks/useAuth.ts';
import { session } from '../../services/session.ts';
import type { GlobePin } from './HalfGlobe.tsx';

export type LandingMode = 'need' | 'surveyor';

/**
 * The three doors on the first screen: "Find a surveyor" (default), "I'm a surveyor", or "I run a firm".
 * The firm door doesn't switch this page; it goes to the claim-or-list wizard.
 */
export const ModeToggle: React.FC<{ mode: LandingMode; onChange: (m: LandingMode | 'owner') => void }> = ({ mode, onChange }) => (
  <div role="radiogroup" aria-label="Who are you?" className="mode-split">
    {([['need', 'Find a surveyor'], ['surveyor', "I'm a surveyor"], ['owner', 'I run a firm']] as const).map(([id, label]) => (
      <button key={id} type="button" role="radio" aria-checked={mode === id} onClick={() => onChange(id)} className={mode === id ? 'is-on' : ''}>
        {label}
      </button>
    ))}
  </div>
);

type Firm = { id: string; name: string; slug: string; city: string; state: string; lat: number | null; lng: number | null; claimed: boolean };

/** Every firm in the directory, for the "Do you work for one of these?" picker and the globe pins. */
export function useDirectoryFirms(enabled: boolean) {
  const [firms, setFirms] = useState<Firm[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!enabled || firms) return;
    let live = true;
    (async () => {
      const out: Firm[] = [];
      let after = '';
      for (let page = 0; page < 10; page++) {
        const r = await api<{ companies: any[]; nextCursor: string | null }>(`/api/companies?limit=200${after ? `&after=${encodeURIComponent(after)}` : ''}`);
        for (const c of r.companies) {
          if (c.hiddenFromDirectory || c.employerType === 'recruiter') continue;
          out.push({ id: c.id, name: c.name, slug: c.slug || c.id, city: c.address?.city || '', state: c.address?.state || '',
            lat: Number.isFinite(c.location?.lat) ? c.location.lat : null, lng: Number.isFinite(c.location?.lng) ? c.location.lng : null, claimed: !!c.claimedByUserId });
        }
        if (!r.nextCursor) break;
        after = r.nextCursor;
      }
      if (live) setFirms(out.sort((a, b) => a.name.localeCompare(b.name)));
    })().catch((e) => live && setError(e?.message || 'The directory could not be loaded.'));
    return () => { live = false; };
  }, [enabled]);
  const pins = useMemo<GlobePin[]>(() => (firms || []).filter((f) => f.lat !== null && f.lng !== null).map((f) => ({ id: f.id, lat: f.lat!, lng: f.lng!, label: f.name })), [firms]);
  return { firms, pins, error };
}

const BENEFITS = [
  'Free to claim: the listing is already on Surveyor Scout',
  'Edit services, service areas and contact details',
  'Get "find me a surveyor" job requests from nearby property owners',
  'Post jobs and see surveyors who are looking for work',
  'Show your crew on your profile',
  'License-checked badge once your credentials are verified',
];

/** A QR code of the firm's claim link, drawn in the browser. */
const ClaimQr: React.FC<{ link: string }> = ({ link }) => {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let live = true;
    import('https://esm.sh/qrcode@1.5.4' as any)
      .then((m: any) => (m.default || m).toDataURL(link, { margin: 1, width: 360, color: { dark: '#111827', light: '#ffffff' } }))
      .then((url: string) => { if (live) setSrc(url); })
      .catch(() => { /* the link below still works */ });
    return () => { live = false; };
  }, [link]);
  return src
    ? <img src={src} alt="QR code that opens the claim form for this firm" className="w-44 h-44 rounded-lg bg-white p-1.5" />
    : <div className="w-44 h-44 rounded-lg bg-gray-800 animate-pulse" role="status" aria-label="Drawing QR code" />;
};

const gold = 'inline-flex items-center justify-center min-h-[44px] px-4 rounded-xl bg-gradient-to-b from-[#f3d77a] to-[#c9a227] text-black text-sm font-extrabold hover:brightness-105 disabled:opacity-60';
const plain = 'inline-flex items-center justify-center min-h-[44px] px-4 rounded-xl border border-gray-600 text-gray-100 text-sm font-semibold hover:bg-white/5';

/** "I Am a Surveyor": which firm do you work for? Join its crew, or get your boss to claim it. */
export const SurveyorPanel: React.FC<{ firms: Firm[] | null; error: string; selectedId: string | null; onSelect: (id: string | null) => void; onSignIn: () => void }> = ({ firms, error, selectedId, onSelect, onSignIn }) => {
  const { user } = useAuth();
  const [q, setQ] = useState('');
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [showQr, setShowQr] = useState(false);
  const firm = firms?.find((f) => f.id === selectedId) || null;
  const crewHere = !!firm && (user?.crew || []).some((c: any) => c.companyId === firm.id);
  const [joined, setJoined] = useState<string | null>(null);
  useEffect(() => { setShowQr(false); setMsg(''); }, [selectedId]);

  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    const list = firms || [];
    return (t ? list.filter((f) => `${f.name} ${f.city} ${f.state}`.toLowerCase().includes(t)) : list).slice(0, 200);
  }, [firms, q]);

  const claimLink = firm ? `${window.location.origin}${window.location.pathname}#/?claim=${encodeURIComponent(firm.id)}` : '';

  const joinCrew = async () => {
    if (!firm) return;
    if (!user) { onSignIn(); return; }
    setBusy(true); setMsg('');
    try {
      const r = await api<{ crew: NonNullable<typeof user>['crew'] }>('/api/crew', { body: { companyId: firm.id, title: title.trim() || undefined } });
      setJoined(firm.id);
      const current = session.get().user;
      if (current) session.setUser({ ...current, crew: r.crew });
    } catch (e: any) { setMsg(e?.message || 'That did not work. Please try again.'); }
    finally { setBusy(false); }
  };
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: `Claim ${firm!.name} on Surveyor Scout`, url: claimLink });
      else { await navigator.clipboard.writeText(claimLink); setMsg('Claim link copied.'); }
    } catch { /* share sheet closed */ }
  };

  return (
    <section aria-labelledby="crew-q" className="space-y-3">
      <h2 id="crew-q" className="text-2xl sm:text-3xl font-black text-white">Do you work for or own one of these companies?</h2>
      {error && <p className="text-sm text-red-400">{error}</p>}
      <div className="flex flex-col sm:flex-row gap-2">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by firm, city or state"
          aria-label="Filter companies" className="sm:w-64 bg-gray-900 px-3.5 py-2.5 rounded-xl text-base text-white border border-gray-700 focus:border-amber-400 focus:outline-none" />
        <select value={selectedId || ''} onChange={(e) => onSelect(e.target.value || null)} disabled={!firms} aria-label="Your company"
          className="flex-1 min-w-0 bg-gray-900 px-3 py-2.5 rounded-xl text-base text-white border border-gray-700 focus:border-amber-400 focus:outline-none">
          <option value="">{firms ? `Choose your company (${matches.length})` : 'Loading companies…'}</option>
          {matches.map((f) => (
            <option key={f.id} value={f.id}>{f.name}{f.city || f.state ? ` · ${[f.city, f.state].filter(Boolean).join(', ')}` : ''}{f.claimed ? '' : ' · waiting to be claimed'}</option>
          ))}
        </select>
      </div>
      <p className="text-xs text-gray-400">Or tap your firm's pin on the globe. Not listed? <Link to="/list" className="underline text-amber-300">Add your company</Link></p>

      {firm && (firm.claimed ? (
        <div className="rounded-xl border border-amber-400/40 bg-amber-400/5 p-4 space-y-3">
          {crewHere || joined === firm.id ? (
            <p className="text-white font-bold">You're part of the crew at <Link to={`/surveyor/${encodeURIComponent(firm.slug)}`} className="text-amber-300 underline">{firm.name}</Link>.</p>
          ) : (
            <>
              <p className="text-white font-bold">{firm.name} is on Surveyor Scout. Add yourself to its crew?</p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="Your role (optional), e.g. Party Chief"
                  className="flex-1 min-w-0 bg-gray-900 px-3.5 py-2.5 rounded-xl text-sm text-white border border-gray-700 focus:border-amber-400 focus:outline-none" />
                <button type="button" className={gold} onClick={joinCrew} disabled={busy}>{busy ? 'Adding…' : user ? `Join the crew at ${firm.name.length > 28 ? 'this firm' : firm.name}` : 'Sign in to join the crew'}</button>
              </div>
              <p className="text-xs text-gray-400">Your profile will show "Crew at {firm.name}", and the firm's owner is told. Managing the firm's listing or jobs needs the owner's approval: <Link to="/list" className="underline">request team access</Link>.</p>
            </>
          )}
          {msg && <p className="text-sm text-red-400">{msg}</p>}
        </div>
      ) : (
        <div className="rounded-xl border border-amber-400/40 bg-amber-400/5 p-4">
          <p className="text-white font-bold">{firm.name} hasn't been claimed yet.</p>
          <p className="text-sm text-gray-300 mt-1">If you own it, claim it now. If you work there, show this code to your boss: it opens the claim form for {firm.name}.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link to={`/?claim=${encodeURIComponent(firm.id)}`} className={gold}>I own it: claim it</Link>
            <button type="button" className={plain} onClick={() => setShowQr((v) => !v)} aria-expanded={showQr}>{showQr ? 'Hide QR code' : 'Show my boss a QR code'}</button>
          </div>
          {showQr && (
            <div className="mt-4 flex flex-col sm:flex-row gap-4 items-start">
              <div className="flex flex-col items-center gap-2">
                <ClaimQr link={claimLink} />
                <button type="button" className="text-xs font-semibold text-amber-300 underline" onClick={share}>Send the link instead</button>
              </div>
              <div>
                <p className="text-sm font-bold text-white">Why claim {firm.name}?</p>
                <ul className="mt-1.5 space-y-1 text-sm text-gray-300">
                  {BENEFITS.map((b) => <li key={b} className="flex gap-2"><span className="text-amber-300" aria-hidden="true">✓</span>{b}</li>)}
                </ul>
              </div>
            </div>
          )}
          {msg && <p className="mt-2 text-sm text-gray-300" role="status">{msg}</p>}
        </div>
      ))}
    </section>
  );
};
