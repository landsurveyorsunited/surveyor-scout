import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { User } from '../../types.ts';
import { api } from '../../services/api.ts';
import { US_STATES } from '../../utils/usStates.ts';
import { SignInGate, inputCls, btnPrimary, btnGhost } from './Page.tsx';
import { MessageDialog } from './MessageDialog.tsx';
import { TalentMap, type TalentPin, type TalentOrigin } from './TalentMap.tsx';
import { CheckBadgeIcon, MapPinIcon, SearchIcon, SendIcon, XIcon } from '../icons.tsx';

interface Talent {
  userId: string; username: string; name: string; avatarUrl: string; isVerified: boolean;
  headline: string; summary: string; skills: string[]; licenses: string[];
  city: string; state: string; experienceYears: number; lookingFor: string; openToWork?: boolean; updatedAt: string;
  willingToRelocate?: boolean; preferredStates?: string[]; lat: number | null; lng: number | null;
}
interface Origin extends TalentOrigin { id: string; city?: string; state?: string }
type Relocation = { level: string; amount?: number; note?: string };
interface TalentResponse { talent: Talent[]; origins: Origin[]; near: { label: string; lat: number; lng: number; state?: string; error?: string } | null; relocation: Relocation | null }

interface Props { user: User | null; isLoading: boolean; onSignIn: () => void; ownsFirm: boolean; isAdmin: boolean; onListFirm: () => void }

export const TalentPage: React.FC<Props> = (props) => (
  <SignInGate user={props.user} loading={props.isLoading} title="Find talent" reason="Firm owners can sign in to find surveyors who are looking for work." onSignIn={props.onSignIn}>
    {props.ownsFirm || props.isAdmin ? <TalentFinder /> : (
      <div className="m-auto p-8 text-center max-w-sm">
        <h1 className="text-xl font-bold text-white mb-2">Find talent is for firm owners</h1>
        <p className="text-sm text-gray-300 mb-4">Claim or list your firm. Once an admin approves it, you can browse surveyors seeking employment and message them.</p>
        <button className={btnPrimary} onClick={props.onListFirm}>List your firm</button>
      </div>
    )}
  </SignInGate>
);

// Years of experience; 0 means the surveyor didn't say.
const EXPERIENCE = [
  { key: '0-2', label: 'Up to 2 years', min: 1, max: 2 },
  { key: '3-5', label: '3–5 years', min: 3, max: 5 },
  { key: '6-10', label: '6–10 years', min: 6, max: 10 },
  { key: '10+', label: 'More than 10 years', min: 11, max: 99 },
];
const RADII = [25, 50, 100, 250];
const stateName = (abbr: string) => US_STATES.find((s) => s.abbr === abbr)?.name || abbr;
const licType = (l: string) => l.split('-')[0].trim().toUpperCase();

/** Filters live in the address so a search can be bookmarked or shared with a colleague. */
interface Filters { q: string; state: string; city: string; exp: string; lic: string; from: string; near: string; within: string; seeking: string; relocate: string; farMovers: string }
const DEFAULTS: Filters = { q: '', state: '', city: '', exp: '', lic: '', from: '', near: '', within: '', seeking: '1', relocate: '', farMovers: '1' };
const readFilters = (search: string): Filters => {
  const p = new URLSearchParams(search);
  const f = { ...DEFAULTS };
  for (const k of Object.keys(DEFAULTS) as (keyof Filters)[]) { const v = p.get(k); if (v !== null) f[k] = v.slice(0, 120); }
  return f;
};

function milesBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 3958.8, rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function relocationLine(r: Relocation | null) {
  if (!r) return null;
  const upTo = r.amount ? ` up to $${r.amount.toLocaleString('en-US')}` : '';
  if (r.level === 'full') return `We'd pay for your relocation${upTo}.`;
  if (r.level === 'partial') return `We offer relocation assistance${upTo}.`;
  if (r.level === 'negotiable') return 'Relocation support is open to discussion.';
  return null;
}

const TalentFinder: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const urlSearch = window.location.hash ? location.search : window.location.search;
  const [f, setF] = useState<Filters>(() => readFilters(urlSearch));
  const [data, setData] = useState<TalentResponse | null>(null);
  const [error, setError] = useState('');
  const [nearInput, setNearInput] = useState(f.near);
  const [nearError, setNearError] = useState('');
  const [messaging, setMessaging] = useState<(Talent & { miles: number | null }) | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [showMap, setShowMap] = useState(false);

  const update = (patch: Partial<Filters>) => {
    const next = { ...f, ...patch };
    setF(next);
    const p = new URLSearchParams();
    for (const k of Object.keys(DEFAULTS) as (keyof Filters)[]) if (next[k] !== DEFAULTS[k]) p.set(k, next[k]);
    navigate(`/talent${p.toString() ? `?${p}` : ''}`, { replace: true });
  };

  // The list (and the firm's offices) load once; a typed place is looked up by the server.
  const nearQuery = f.from === 'near' ? f.near : '';
  useEffect(() => {
    api<TalentResponse>(`/api/talent${nearQuery ? `?near=${encodeURIComponent(nearQuery)}` : ''}`)
      .then((r) => { setData(r); setNearError(r.near?.error || ''); })
      .catch((e) => setError(e.message || 'Could not load talent.'));
  }, [nearQuery]);

  const origin: Origin | null = useMemo(() => {
    if (!data) return null;
    if (f.from === 'near') return data.near && !data.near.error ? { id: 'near', ...data.near } : null;
    return data.origins.find((o) => o.id === f.from) || null;
  }, [data, f.from]);
  const radius = origin && f.within ? Number(f.within) : 0;

  const withDistance = useMemo(() => (data?.talent || []).map((t) => ({
    ...t, miles: origin && t.lat !== null && t.lng !== null ? Math.round(milesBetween(origin, { lat: t.lat, lng: t.lng! })) : null,
  })), [data, origin]);

  // Each facet counts people who pass every other filter, so the numbers say what clicking would show.
  const passes = (t: (typeof withDistance)[number], skip: keyof Filters | null) => {
    const q = f.q.trim().toLowerCase();
    if (skip !== 'q' && q && ![t.name, t.headline, t.summary, t.lookingFor, t.city, ...t.skills, ...t.licenses].join(' ').toLowerCase().includes(q)) return false;
    if (skip !== 'state' && f.state && t.state !== f.state) return false;
    if (skip !== 'city' && skip !== 'state' && f.city && t.city.toLowerCase() !== f.city.toLowerCase()) return false;
    if (skip !== 'exp' && f.exp) { const b = EXPERIENCE.find((e) => e.key === f.exp); if (b && !(t.experienceYears >= b.min && t.experienceYears <= b.max)) return false; }
    if (skip !== 'lic' && f.lic) { if (f.lic === 'any' ? !t.licenses.length : !t.licenses.some((l) => licType(l) === f.lic)) return false; }
    if (skip !== 'seeking' && f.seeking === '1' && !t.openToWork) return false;
    if (skip !== 'relocate' && f.relocate === '1' && !t.willingToRelocate) return false;
    if (skip !== 'within' && radius) {
      const inside = t.miles !== null && t.miles <= radius;
      // People farther away still count when they'd move here (and haven't ruled out this state).
      const wouldMove = f.farMovers === '1' && t.willingToRelocate && (!t.preferredStates?.length || !origin?.state || t.preferredStates.includes(origin.state));
      if (!inside && !wouldMove) return false;
    }
    return true;
  };

  const shown = useMemo(() => withDistance.filter((t) => passes(t, null))
    .sort((a, b) => (origin ? (a.miles ?? 1e9) - (b.miles ?? 1e9) : 0) || b.updatedAt.localeCompare(a.updatedAt)),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [withDistance, f, radius, origin]);

  const facets = useMemo(() => {
    const count = (skip: keyof Filters, keyOf: (t: (typeof withDistance)[number]) => string | string[] | null) => {
      const m = new Map<string, number>();
      for (const t of withDistance) {
        if (!passes(t, skip)) continue;
        const k = keyOf(t);
        for (const x of Array.isArray(k) ? k : k ? [k] : []) m.set(x, (m.get(x) || 0) + 1);
      }
      return m;
    };
    return {
      states: [...count('state', (t) => t.state || null)].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
      cities: f.state ? [...count('city', (t) => (t.state === f.state && t.city ? t.city : null))].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])) : [],
      exp: count('exp', (t) => EXPERIENCE.find((e) => t.experienceYears >= e.min && t.experienceYears <= e.max)?.key || null),
      lic: count('lic', (t) => [...new Set(t.licenses.map(licType))]),
      licensed: withDistance.filter((t) => passes(t, 'lic') && t.licenses.length).length,
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [withDistance, f, radius, origin]);

  const pins: TalentPin[] = useMemo(() => {
    const m = new Map<string, TalentPin>();
    for (const t of shown) {
      if (t.lat === null || t.lng === null) continue;
      const key = `${t.city}|${t.state}`.toLowerCase();
      const p = m.get(key);
      if (p) p.count++; else m.set(key, { key, city: t.city, state: t.state, lat: t.lat, lng: t.lng, count: 1 });
    }
    return [...m.values()];
  }, [shown]);

  const activeCount = (Object.keys(DEFAULTS) as (keyof Filters)[]).filter((k) => k !== 'near' && k !== 'farMovers' && f[k] !== DEFAULTS[k]).length;
  const reloc = relocationLine(data?.relocation || null);

  const sidebar = (
    <div className="space-y-5 text-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-black text-white">Surveyors seeking employment</h2>
        <button className="md:hidden text-gray-400 hover:text-white" aria-label="Close filters" onClick={() => setFiltersOpen(false)}><XIcon className="w-5 h-5" /></button>
      </div>

      <section aria-labelledby="tf-dist" className="space-y-2">
        <h3 id="tf-dist" className="text-xs font-bold uppercase tracking-wider text-gray-400">Distance</h3>
        <select className={inputCls} aria-label="Distance from" value={f.from} onChange={(e) => update({ from: e.target.value, within: e.target.value && !f.within ? '100' : e.target.value ? f.within : '' })}>
          <option value="">Anywhere</option>
          {data?.origins.map((o) => <option key={o.id} value={o.id}>From {o.label}</option>)}
          <option value="near">From a city…</option>
        </select>
        {f.from === 'near' && (
          <form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); update({ near: nearInput.trim() }); }}>
            <input className={inputCls} value={nearInput} onChange={(e) => setNearInput(e.target.value)} placeholder="Denver, CO" aria-label="City, state" aria-invalid={!!nearError} />
            <button className={btnGhost}>Go</button>
          </form>
        )}
        {nearError && <p className="text-xs text-red-400">{nearError}</p>}
        {f.from && (
          <div className="flex flex-wrap gap-1" role="group" aria-label="Radius">
            {RADII.map((r) => (
              <button key={r} aria-pressed={f.within === String(r)} onClick={() => update({ within: String(r) })}
                className={`px-2.5 py-1 rounded-full text-xs font-bold border ${f.within === String(r) ? 'bg-brand-accent text-black border-brand-accent' : 'border-gray-700 text-gray-300 hover:text-white'}`}>{r} mi</button>
            ))}
            <button aria-pressed={!f.within} onClick={() => update({ within: '' })}
              className={`px-2.5 py-1 rounded-full text-xs font-bold border ${!f.within ? 'bg-brand-accent text-black border-brand-accent' : 'border-gray-700 text-gray-300 hover:text-white'}`}>Any</button>
          </div>
        )}
        {radius > 0 && (
          <label className="flex items-start gap-2 text-xs text-gray-300">
            <input type="checkbox" className="accent-brand-accent mt-0.5" checked={f.farMovers === '1'} onChange={(e) => update({ farMovers: e.target.checked ? '1' : '' })} />
            Also show people farther away who would relocate
          </label>
        )}
      </section>

      <section aria-labelledby="tf-exp" className="space-y-1">
        <h3 id="tf-exp" className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-1">Experience</h3>
        {[{ key: '', label: 'Any experience' }, ...EXPERIENCE].map((e) => (
          <label key={e.key} className="flex items-center gap-2 text-gray-200 cursor-pointer py-0.5">
            <input type="radio" name="tf-exp" className="accent-brand-accent" checked={f.exp === e.key} onChange={() => update({ exp: e.key })} />
            <span className="flex-1">{e.label}</span>
            {e.key && <span className="text-xs text-gray-400 tabular-nums">{facets.exp.get(e.key) || 0}</span>}
          </label>
        ))}
        <select className={`${inputCls} mt-2`} aria-label="License" value={f.lic} onChange={(e) => update({ lic: e.target.value })}>
          <option value="">Any license or none</option>
          <option value="any">Licensed ({facets.licensed})</option>
          {[...facets.lic].sort((a, b) => b[1] - a[1]).map(([k, n]) => <option key={k} value={k}>{k} ({n})</option>)}
        </select>
      </section>

      <section aria-labelledby="tf-avail" className="space-y-1.5">
        <h3 id="tf-avail" className="text-xs font-bold uppercase tracking-wider text-gray-400">Availability</h3>
        <label className="flex items-center gap-2 text-gray-200"><input type="checkbox" className="accent-brand-accent" checked={f.seeking === '1'} onChange={(e) => update({ seeking: e.target.checked ? '1' : '' })} /> Actively seeking (open to work)</label>
        <label className="flex items-center gap-2 text-gray-200"><input type="checkbox" className="accent-brand-accent" checked={f.relocate === '1'} onChange={(e) => update({ relocate: e.target.checked ? '1' : '' })} /> Willing to relocate</label>
      </section>

      <section aria-labelledby="tf-loc" className="space-y-1">
        <h3 id="tf-loc" className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-1">Location</h3>
        {f.state ? (
          <>
            <button className="flex items-center gap-1 text-brand-accent font-bold hover:underline" onClick={() => update({ state: '', city: '' })}>← All states</button>
            <p className="font-bold text-white pt-1">{stateName(f.state)}</p>
            {facets.cities.map(([c, n]) => (
              <button key={c} aria-pressed={f.city.toLowerCase() === c.toLowerCase()} onClick={() => update({ city: f.city.toLowerCase() === c.toLowerCase() ? '' : c })}
                className={`w-full flex items-center justify-between px-2 py-1 rounded-md text-left ${f.city.toLowerCase() === c.toLowerCase() ? 'bg-brand-accent/15 text-white' : 'text-gray-300 hover:bg-white/5'}`}>
                <span className="truncate">{c}</span><span className="text-xs text-gray-400 tabular-nums">{n}</span>
              </button>
            ))}
          </>
        ) : facets.states.length ? facets.states.map(([s, n]) => (
          <button key={s} onClick={() => update({ state: s, city: '' })} className="w-full flex items-center justify-between px-2 py-1 rounded-md text-left text-gray-300 hover:bg-white/5">
            <span className="truncate">{stateName(s)}</span><span className="text-xs text-gray-400 tabular-nums">{n}</span>
          </button>
        )) : <p className="text-xs text-gray-400">No locations match.</p>}
      </section>

      {activeCount > 0 && <button className={`${btnGhost} w-full`} onClick={() => { setNearInput(''); update({ ...DEFAULTS }); }}>Reset all</button>}
    </div>
  );

  return (
    <div className="w-full h-full flex min-h-0 relative">
      {/* Sidebar: a column on wider screens, a sheet on phones. */}
      <aside aria-label="Talent filters" className={`${filtersOpen ? 'fixed inset-0 z-[60] block bg-brand-primary p-4 overflow-y-auto' : 'hidden'} md:static md:block md:w-64 lg:w-72 shrink-0 md:border-r md:border-gray-800 md:p-4 md:overflow-y-auto`}>
        {sidebar}
        <button className={`${btnPrimary} w-full mt-5 md:hidden`} onClick={() => setFiltersOpen(false)}>Show {shown.length} surveyor{shown.length === 1 ? '' : 's'}</button>
      </aside>

      <div className={`flex-1 min-w-0 overflow-y-auto pb-24 md:pb-8 ${showMap ? 'max-lg:hidden' : ''}`}>
        <div className="px-4 py-4 md:py-6">
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <h1 className="text-2xl font-black text-white mr-auto">Find talent</h1>
            {data && <span className="text-sm text-gray-400 tabular-nums">{shown.length} of {data.talent.length} surveyors</span>}
          </div>
          <div className="flex gap-2 mb-4">
            <div className="relative flex-1">
              <SearchIcon className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input className={`${inputCls} pl-9`} placeholder="Skill, license, equipment, name…" value={f.q} onChange={(e) => update({ q: e.target.value })} aria-label="Search talent" />
            </div>
            <button className={`${btnGhost} md:hidden`} onClick={() => setFiltersOpen(true)}>Filters{activeCount ? ` (${activeCount})` : ''}</button>
            <button className={`${btnGhost} lg:hidden`} onClick={() => setShowMap(true)}>Map</button>
          </div>

          {error && <p className="text-sm text-red-400">{error}</p>}
          {!data && !error && <p className="text-sm text-gray-400" role="status">Loading…</p>}
          {data && shown.length === 0 && (
            <div className="p-6 rounded-2xl border border-dashed border-gray-700 text-center text-sm text-gray-400">
              {data.talent.length ? 'Nobody matches these filters.' : 'No surveyors have opened their profile to employers yet.'}
              {data.talent.length > 0 && activeCount > 0 && <div className="mt-3"><button className={btnGhost} onClick={() => update({ ...DEFAULTS })}>Reset filters</button></div>}
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
            {shown.map((t) => {
              const far = radius > 0 && (t.miles === null || t.miles > radius);
              return (
                <article key={t.userId} className="bg-brand-secondary border border-gray-800 rounded-2xl p-4 flex flex-col">
                  <div className="flex items-start gap-3">
                    <img src={t.avatarUrl} alt="" className="w-11 h-11 rounded-full bg-gray-700 object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-white truncate flex items-center gap-1">
                        <Link to={`/?profile=${encodeURIComponent(t.username)}`} className="truncate hover:underline">{t.name}</Link>
                        {t.isVerified && <CheckBadgeIcon className="w-4 h-4 text-brand-accent shrink-0" />}
                      </p>
                      {t.headline && <p className="text-sm text-brand-accent truncate">{t.headline}</p>}
                      {(t.city || t.state) && <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5"><MapPinIcon className="w-3 h-3 shrink-0" /><span className="truncate">{[t.city, t.state].filter(Boolean).join(', ')}</span></p>}
                      {(t.miles !== null || t.experienceYears > 0) && (
                        <p className="text-xs text-gray-400 mt-0.5">
                          {t.miles !== null && <span className={far ? 'text-sky-300' : 'text-gray-200'}>{t.miles} mi away</span>}
                          {t.miles !== null && t.experienceYears > 0 && ' · '}
                          {t.experienceYears > 0 && `${t.experienceYears} yrs experience`}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1 mt-2">
                    {t.openToWork && <span className="text-xs font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300">Open to work</span>}
                    {t.willingToRelocate && <span className="text-xs font-bold px-1.5 py-0.5 rounded-full bg-sky-500/15 text-sky-200">Will relocate{t.preferredStates?.length ? `: ${t.preferredStates.join(', ')}` : ''}</span>}
                  </div>
                  {t.lookingFor && <p className="text-xs text-gray-300 mt-2"><span className="text-gray-400">Looking for:</span> {t.lookingFor}</p>}
                  {t.summary && <p className="text-sm text-gray-300 mt-2 line-clamp-3">{t.summary}</p>}
                  <div className="flex flex-wrap gap-1 mt-3">
                    {t.licenses.map((l) => <span key={l} className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-xs font-semibold">{l}</span>)}
                    {t.skills.slice(0, 8).map((s) => <span key={s} className="px-2 py-0.5 rounded-full bg-gray-800 text-gray-300 text-xs">{s}</span>)}
                  </div>
                  <div className="mt-4 flex items-center gap-3">
                    <button className={btnPrimary} onClick={() => setMessaging(t)}><SendIcon className="w-4 h-4" /> Message</button>
                    <Link to={`/?profile=${encodeURIComponent(t.username)}`} className="text-sm font-bold text-brand-accent hover:underline">Profile</Link>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>

      <div className={`${showMap ? 'flex' : 'hidden'} lg:flex flex-col w-full lg:w-[40%] xl:w-[44%] shrink-0 lg:border-l lg:border-gray-800 max-lg:absolute max-lg:inset-0 max-lg:z-30 max-lg:pb-16`}>
        <button className={`${btnGhost} lg:hidden m-2 self-start`} onClick={() => setShowMap(false)}>← List</button>
        <div className="flex-1 min-h-0">
          <TalentMap pins={pins} origin={origin} radiusMiles={radius || undefined}
            onPick={(p) => { update({ state: p.state, city: p.city }); setShowMap(false); }} />
        </div>
      </div>

      {messaging && (
        <MessageDialog toId={messaging.userId} toName={messaging.name} topic="A role at our firm" placeholder="Introduce your firm and the role you have in mind."
          quickLines={reloc && (messaging.willingToRelocate || (messaging.miles ?? 0) > 50 || (origin && messaging.miles === null)) ? [reloc] : []}
          onClose={() => setMessaging(null)} />
      )}
    </div>
  );
};
