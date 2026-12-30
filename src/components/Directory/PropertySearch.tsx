import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '../../services/api.ts';
import { directoryV2, COVERAGE_GROUPS, daysAgo, type FirmResult, type Place, type AreaStats } from '../../services/directoryV2.ts';
import { Notice, StatusChip, btnPrimary as btnPrimaryBase, btnSecondary as btnSecondaryBase, inputCls } from '../Org/ui.tsx';
import { tap, ScrollFade } from '../Admin/ResponsiveTable.tsx';
import { QuoteRequestDialog } from './QuoteRequestDialog.tsx';
import { ScoutRequestDialog } from './ScoutRequestDialog.tsx';
import { HalfGlobe, type GlobePin } from '../Landing/HalfGlobe.tsx';
import { ModeToggle, SurveyorPanel, useDirectoryFirms, type LandingMode } from '../Landing/SurveyorMode.tsx';
import { hintPersona } from '../marvin/persona.ts';
import { previewFromText, targetFromPlace, targetFromCoords, stateCode, STATES } from '../../utils/globeTarget.js';
import { StateSelect } from '../Landing/StateSelect.tsx';
import { rememberRole } from '../../services/door.ts';
import { AreaCard } from '../Landing/AreaCard.tsx';
import { ToolButtons } from '../Landing/ToolButtons.tsx';
import { shortDate } from '../../services/shortlists.ts';
import { sameTarget } from '../../utils/globeTarget.js';
import type { GlobeTarget } from '../Landing/HalfGlobe.tsx';
const ResultsMap = lazy(() => import('./ResultsMap.tsx').then((m) => ({ default: m.ResultsMap })));

type State = { status: 'idle' | 'loading' | 'error' | 'done'; place?: Place; results: FirmResult[]; counts?: Record<string, number>; areaStats?: AreaStats; error?: string; filterEffects?: any; fallback?: any; sanitized?: any; scoutReach?: number };
const CACHE = 'surveyorScoutFindCache';
const FALLBACK_PROJECTS = [{ key: 'not_sure', label: "I'm not sure yet" }];
// Phones get 44px tap targets; md+ keeps the shared sizes.
const btnPrimary = `${btnPrimaryBase} ${tap}`, btnSecondary = `${btnSecondaryBase} ${tap}`;

export const PropertySearch: React.FC<{ onSignIn: () => void; signedIn?: boolean }> = ({ onSignIn, signedIn }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const params = useMemo(() => new URLSearchParams(window.location.hash ? location.search : window.location.search), [location.search]);
  const urlWhere = params.get('where') || '', urlProject = params.get('project') || 'not_sure';
  const accepting = params.get('accepting') === '1', verified = params.get('verified') === '1';
  const view = params.get('view') === 'map' ? 'map' : 'list';
  const selected = params.get('sel');
  const lat = params.get('lat'), lng = params.get('lng');
  const radius = Number(params.get('radius')) || undefined;
  const [where, setWhere] = useState(urlWhere);
  const [projects, setProjects] = useState(FALLBACK_PROJECTS);
  const [state, setState] = useState<State>({ status: 'idle', results: [] });
  const [geoMsg, setGeoMsg] = useState('');
  const [mapFailed, setMapFailed] = useState('');
  const [compare, setCompare] = useState<string[]>([]);
  const [quoteFor, setQuoteFor] = useState<FirmResult | null>(null);
  const [findMe, setFindMe] = useState(false);
  // "I Need a Surveyor" (default) or "I Am a Surveyor": the switch above the globe. It's in the link (as=surveyor).
  const mode: LandingMode = params.get('as') === 'surveyor' ? 'surveyor' : 'need';
  const [crewFirm, setCrewFirm] = useState<string | null>(null);
  const directory = useDirectoryFirms(mode === 'surveyor');
  const chooseMode = (m: LandingMode | 'owner') => {
    if (m === 'owner') {
      hintPersona('employer');
      rememberRole('Company Owner / Manager');
      navigate('/list');
      return;
    }
    hintPersona(m === 'surveyor' ? 'surveyor' : 'public');
    rememberRole(m === 'surveyor' ? 'Land Surveyor' : 'client');
    setParams({ as: m === 'surveyor' ? 'surveyor' : null, sel: null }, true);
  };
  // Marvin's "Find me a surveyor" arrives with scout=1: open the request form once the nearby firms are known.
  const scoutAsked = useRef(params.get('scout') === '1');
  useEffect(() => {
    if (scoutAsked.current && state.status === 'done' && (state.scoutReach || 0) > 0) { scoutAsked.current = false; setFindMe(true); }
  }, [state.status, state.scoutReach]);
  const [showOutside, setShowOutside] = useState(false);
  const cardRefs = useRef(new Map<string, HTMLElement>());
  const scroller = useRef<HTMLDivElement>(null);
  const [watchMsg, setWatchMsg] = useState('');
  // Coming back from a company page: reuse the same results and scroll position for this exact search.
  const restored = useRef(false);
  const rememberScroll = () => { try { sessionStorage.setItem(`${CACHE}:scroll`, JSON.stringify({ key: location.search, top: scroller.current?.scrollTop || 0 })); } catch { /* ignore */ } };

  useEffect(() => { directoryV2.projects().then((r) => setProjects(r.projects)).catch(() => { /* chooser falls back to "not sure" */ }); }, []);
  useEffect(() => setWhere(urlWhere), [urlWhere]);

  // Every filter lives in the URL, so a search can be shared or bookmarked and Back works.
  const setParams = useCallback((patch: Record<string, string | null>, replace = false) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) { if (v) p.set(k, v); else p.delete(k); }
    navigate(`/find?${p.toString()}`, { replace });
  }, [params, navigate]);

  useEffect(() => {
    if (!urlWhere && !(lat && lng)) { setState({ status: 'idle', results: [] }); return; }
    let live = true;
    try {
      const c = JSON.parse(sessionStorage.getItem(CACHE) || 'null');
      if (c?.key === location.search && Date.now() - c.at < 10 * 60000) { setState(c.state); restored.current = true; return () => { live = false; }; }
    } catch { /* ignore */ }
    setState((s) => ({ ...s, status: 'loading' }));
    directoryV2.search({ where: urlWhere, project: urlProject, accepting, verified, radius, ...(lat && lng && !urlWhere ? { lat: Number(lat), lng: Number(lng) } : {}) })
      .then((r) => {
        if (!live) return;
        const next: State = { status: 'done', place: r.place, results: r.results, counts: r.counts, areaStats: r.areaStats, filterEffects: r.filterEffects, fallback: r.fallback, sanitized: r.sanitized, scoutReach: r.scoutReach || 0 };
        setState(next);
        // A street address typed into search never stays in the shareable link.
        if (r.sanitized) setParams({ where: r.sanitized.where }, true);
        else try { sessionStorage.setItem(CACHE, JSON.stringify({ key: location.search, at: Date.now(), state: next })); } catch { /* storage full */ }
      })
      .catch((e) => live && setState({ status: 'error', results: [], error: e instanceof ApiError ? e.message : 'Search is not responding. Check your connection and try again.' }));
    return () => { live = false; };
  }, [urlWhere, urlProject, accepting, verified, lat, lng, radius]);
  useEffect(() => {
    if (state.status !== 'done' || !restored.current) return;
    restored.current = false;
    try {
      const sc = JSON.parse(sessionStorage.getItem(`${CACHE}:scroll`) || 'null');
      if (sc?.key === location.search && scroller.current) requestAnimationFrame(() => { if (scroller.current) scroller.current.scrollTop = sc.top; });
    } catch { /* ignore */ }
  }, [state.status]);
  const watchArea = async () => {
    if (!signedIn) { onSignIn(); return; }
    setWatchMsg('');
    try { await directoryV2.watch(state.place?.label?.split(' · ')[0] || urlWhere, urlProject); setWatchMsg('Saved. We will tell you when a firm lists this area.'); }
    catch (e: any) { setWatchMsg(e.message); }
  };

  // The State picker supplies the state part: "Phoenix" + AZ searches "Phoenix, AZ". A ZIP or text that already
  // names its state is sent as typed. A state on its own can't be searched, so we ask for a place within it.
  const [stateChoice, setStateChoice] = useState<string>(() => previewFromText(urlWhere)?.state || '');
  const stateName = (code: string) => ((STATES as any)[code]?.[2] as string) || code;
  const submit = (e: React.FormEvent) => {
    e.preventDefault(); setGeoMsg('');
    const t = where.trim();
    const isZip = /^\d{5}(-\d{4})?$/.test(t);
    const namesState = !!previewFromText(t) && t.includes(',');
    const onlyState = !t.includes(',') && !isZip && !!stateCode(t);
    if (onlyState) { setStateChoice(stateCode(t)!); setWhere(''); setGeoMsg(`Type a city, county or ZIP code in ${stateName(stateCode(t)!)}.`); return; }
    if (!t && stateChoice) { setGeoMsg(`Type a city, county or ZIP code in ${stateName(stateChoice)}.`); return; }
    const full = t && !isZip && !namesState && stateChoice ? `${t}, ${stateChoice}` : t;
    if (full !== t) setWhere(full);
    setParams({ where: full || null, lat: null, lng: null, sel: null });
  };
  // Picking a state rewrites a typed state ("Phoenix, AZ" → "Phoenix, TX") and drops a ZIP from another state.
  const chooseState = (code: string) => {
    setStateChoice(code); setGeoMsg('');
    const t = where.trim();
    const zipState = previewFromText(t)?.state;
    if (/^\d{5}(-\d{4})?$/.test(t)) { if (code && zipState !== code) setWhere(''); }
    else if (code && t.includes(',') && previewFromText(t)) setWhere(`${t.slice(0, t.lastIndexOf(',')).trim()}, ${code}`);
    else if (!code && t.includes(',') && previewFromText(t)) setWhere(t.slice(0, t.lastIndexOf(',')).trim());
    if (code) requestAnimationFrame(() => document.getElementById('where')?.focus());
  };
  const useMyLocation = () => {
    setGeoMsg('');
    if (!('geolocation' in navigator)) { setGeoMsg('This browser cannot share a location. Type a ZIP code instead.'); return; }
    setGeoMsg('Finding your location…');
    navigator.geolocation.getCurrentPosition(
      (pos) => { setGeoMsg(''); setParams({ where: null, lat: pos.coords.latitude.toFixed(4), lng: pos.coords.longitude.toFixed(4), sel: null }); },
      (err) => setGeoMsg(err.code === err.PERMISSION_DENIED ? 'Location access was declined. That is fine: type the ZIP code, city or county instead.' : 'We could not get your location. Type the ZIP code, city or county instead.'),
      { timeout: 10000, maximumAge: 600000 });
  };
  const select = (id: string) => {
    setParams({ sel: id }, true);
    cardRefs.current.get(id)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  const toggleCompare = (id: string) => setCompare((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= 3 ? c : [...c, id]));

  const groups = useMemo(() => {
    const g: Record<string, FirmResult[]> = { covered: [], uncertain: [], unknown: [], outside: [] };
    for (const r of state.results) g[r.coverage.group].push(r);
    return g;
  }, [state.results]);
  const mapResults = useMemo(() => state.results.filter((r) => r.coverage.group !== 'outside' || showOutside), [state.results, showOutside]);
  const showMap = view === 'map' && !mapFailed;

  // Globe: turns toward what's being typed (debounced, local guess) and flies to the place a search confirms.
  const [typed, setTyped] = useState(where);
  useEffect(() => { const t = window.setTimeout(() => setTyped(where), 400); return () => window.clearTimeout(t); }, [where]);
  const editing = where.trim() !== urlWhere.trim();
  // Keep the picker in step with a state that's typed, or that a search matched.
  useEffect(() => { const s = previewFromText(typed)?.state; if (s) setStateChoice(s); }, [typed]);
  useEffect(() => { const s = stateCode(state.place?.state); if (s) setStateChoice(s); }, [state.place]);
  const fromSearch = !editing && state.status === 'done';
  const globeTarget = useMemo(() => {
    if (fromSearch) {
      if (lat && lng && !urlWhere) return targetFromCoords(lat, lng);
      const t = targetFromPlace(state.place);
      if (t) return t;
    }
    return stateChoice ? targetFromPlace({ kind: 'state', state: stateChoice, label: stateName(stateChoice) }) : null;
  }, [fromSearch, state.place, lat, lng, urlWhere, stateChoice]);

  // Area card: appears when the globe lands on the chosen place. A search brings its own numbers;
  // a state picked on its own fetches statewide numbers (cached per state).
  const [arrived, setArrived] = useState<GlobeTarget | null>(null);
  const [dismissed, setDismissed] = useState<string>('');
  const [stateStats, setStateStats] = useState<Record<string, AreaStats>>({});
  const cardForState = !(fromSearch && state.areaStats) && !!stateChoice && globeTarget?.precision === 'state';
  useEffect(() => {
    if (!cardForState || stateStats[stateChoice]) return;
    let live = true;
    directoryV2.areaStats(stateChoice).then((r) => { if (live) setStateStats((m) => ({ ...m, [stateChoice]: r.areaStats })); }).catch(() => { /* card just doesn't show */ });
    return () => { live = false; };
  }, [cardForState, stateChoice]);
  const cardStats = cardForState ? stateStats[stateChoice] : fromSearch ? state.areaStats : undefined;
  const cardKey = globeTarget ? `${globeTarget.label}|${globeTarget.lat}|${globeTarget.lng}` : '';
  const showCard = !!(globeTarget && cardStats && arrived && sameTarget(arrived, globeTarget) && dismissed !== cardKey);
  const showResults = () => document.getElementById('find-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const globePreview = useMemo(() => previewFromText(typed), [typed]);
  const globePins = useMemo<GlobePin[]>(() => mapResults
    .filter((r) => r.office && Number.isFinite(r.office.lat) && Number.isFinite(r.office.lng))
    .map((r) => ({ id: r.id, lat: r.office!.lat, lng: r.office!.lng, label: r.name })), [mapResults]);

  return (
    <div ref={scroller} className="w-full h-full overflow-y-auto flex flex-col scroll-pb-[240px] md:scroll-pb-[280px]">
      <div className="max-w-6xl w-full mx-auto px-3 sm:px-4 py-5 pb-6 flex-1">
        {/* First screen: what the site is, the three doors, then the one form. */}
        <p className="text-sm sm:text-base text-gray-300 mb-3">Surveyor Scout connects property owners with licensed land surveyors, and surveyors with their next job.</p>
        <div className="mb-5"><ModeToggle mode={mode} onChange={chooseMode} /></div>
        {mode === 'surveyor' ? (
          <SurveyorPanel firms={directory.firms} error={directory.error} selectedId={crewFirm} onSelect={setCrewFirm} onSignIn={onSignIn} />
        ) : (<>
        <form onSubmit={submit} className="space-y-3" role="search" aria-label="Find a surveyor for a property">
          <label htmlFor="where" className="block text-2xl sm:text-3xl font-black text-white">Where is the property?</label>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="flex gap-2 sm:flex-1 min-w-0">
            <StateSelect value={stateChoice} onChange={chooseState} className="shrink-0 w-32 sm:w-48" />
            <input id="where" className={`${inputCls} text-base flex-1 min-w-0`} value={where} onChange={(e) => setWhere(e.target.value)} placeholder={stateChoice ? `City, county or ZIP in ${stateName(stateChoice)}` : 'ZIP code, city and state, or county'}
              autoComplete="postal-code" aria-describedby="where-help" aria-invalid={state.status === 'error'} />
            </div>
            <div className="flex gap-2"><button className={`${btnPrimary} flex-1 sm:flex-none`}>Find surveyors</button>
              <button type="button" className={btnSecondary} onClick={useMyLocation}>Use my location</button></div>
          </div>
          <p id="where-help" className="text-xs text-gray-400">For example 85004, Phoenix, AZ, or Maricopa County, AZ. No account needed.
            {' '}Outside the US? <a href="https://surveyacademy.on.websim.com/index.html" target="_blank" rel="noopener noreferrer" className="underline text-brand-accent">Notify me</a></p>
          {geoMsg && <p className="text-sm text-amber-200" role="status">{geoMsg}</p>}
          {state.status !== 'idle' && <>
          <fieldset>
            <legend className="text-sm font-semibold text-gray-300 mb-2">What do you need?</legend>
            <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 snap-x" role="radiogroup" aria-label="Project">
              {projects.map((p) => (
                <button type="button" key={p.key} role="radio" aria-checked={urlProject === p.key} onClick={() => setParams({ project: p.key === 'not_sure' ? null : p.key })}
                  className={`snap-start shrink-0 min-h-[40px] ${tap} px-3 rounded-full text-sm border focus-visible:ring-2 focus-visible:ring-brand-accent outline-none ${urlProject === p.key ? 'bg-brand-accent text-black border-brand-accent font-bold' : 'border-gray-600 text-gray-200 hover:border-gray-400'}`}>{p.label}</button>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-gray-300">
            <label className={`flex items-center gap-2 ${tap}`}><input type="checkbox" className="accent-[#ff9900] w-4 h-4" checked={accepting} onChange={(e) => setParams({ accepting: e.target.checked ? '1' : null })} />Taking new projects</label>
            <label className={`flex items-center gap-2 ${tap}`}><input type="checkbox" className="accent-[#ff9900] w-4 h-4" checked={verified} onChange={(e) => setParams({ verified: e.target.checked ? '1' : null })} />License checked in the last year</label>
          </div>
          </>}
        </form>

        {state.status !== 'idle' && (
          <div id="find-results" className="mt-5 flex flex-wrap items-center gap-2 scroll-mt-4">
            <p className="flex-1 text-sm text-gray-300" aria-live="polite">
              {state.status === 'loading' ? 'Searching…' : state.status === 'done' ? <>Results for <b className="text-white">{state.place?.label}</b></> : ''}
            </p>
            <div role="group" aria-label="View" className="inline-flex rounded-lg border border-gray-700 overflow-hidden">
              {(['list', 'map'] as const).map((v) => (
                <button key={v} type="button" aria-pressed={view === v} disabled={v === 'map' && !!mapFailed} onClick={() => setParams({ view: v === 'map' ? 'map' : null }, true)}
                  className={`px-4 min-h-[38px] ${tap} text-sm font-bold capitalize focus-visible:ring-2 focus-visible:ring-brand-accent outline-none ${view === v ? 'bg-brand-accent text-black' : 'text-gray-300'} disabled:opacity-40`}>{v}</button>
              ))}
            </div>
            <button type="button" className={btnSecondary} onClick={() => navigator.clipboard?.writeText(window.location.href).catch(() => {})}>Copy link</button>
          </div>
        )}
        {mapFailed && <div className="mt-3"><Notice tone="warn">The map isn't available ({mapFailed}). Every result is in the list below.</Notice></div>}
        {state.status === 'done' && state.sanitized && <div className="mt-3"><Notice>{state.sanitized.note}</Notice></div>}
        {state.status === 'done' && state.filterEffects?.accepting?.hidden > 0 && <p className="mt-2 text-xs text-amber-200">“Taking new projects” hides {state.filterEffects.accepting.hidden} firm{state.filterEffects.accepting.hidden > 1 ? 's' : ''}{state.filterEffects.accepting.unknownAvailability ? `, including ${state.filterEffects.accepting.unknownAvailability} that haven't said whether they're taking work` : ''}. <button className="max-md:inline-flex max-md:items-center max-md:min-h-[44px] underline" onClick={() => setParams({ accepting: null })}>Show them</button></p>}
        {state.status === 'done' && state.filterEffects?.verified?.hidden > 0 && <p className="mt-1 text-xs text-amber-200">“License checked” hides {state.filterEffects.verified.hidden} firm{state.filterEffects.verified.hidden > 1 ? 's' : ''}: {state.filterEffects.verified.noEvidence} with no license on file, {state.filterEffects.verified.lapsedOrUnchecked} not checked in the last year. <button className="max-md:inline-flex max-md:items-center max-md:min-h-[44px] underline" onClick={() => setParams({ verified: null })}>Show them</button></p>}
        {state.status === 'done' && state.fallback && <p className="mt-2 text-xs text-gray-400">Firms that list this area are shown however far their office is. Other nearby offices are shown within {state.fallback.radius} mi{state.fallback.hiddenBeyondRadius ? ` (${state.fallback.hiddenBeyondRadius} more farther away)` : ''}.
          {state.fallback.nextRadius && <> <button className="max-md:inline-flex max-md:items-center max-md:min-h-[44px] underline text-brand-accent" onClick={() => setParams({ radius: String(state.fallback.nextRadius) })}>Expand search to {state.fallback.nextRadius} mi</button></>}</p>}

        {state.status === 'loading' && <div className="mt-4 space-y-3" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-32 rounded-xl bg-gray-800/70 animate-pulse" />)}</div>}
        {state.status === 'error' && <div className="mt-4"><Notice tone="error">{state.error}</Notice></div>}
        {state.status === 'idle' && <p className="mt-6 text-sm text-gray-400">Surveyors are matched by the areas they say they serve, not just by how close their office is. <Link to="/directory" className="max-md:inline-flex max-md:items-center max-md:min-h-[44px] underline text-brand-accent">Browse every firm</Link></p>}

        {state.status === 'done' && (
          <div className={`mt-4 ${showMap ? 'md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-4' : ''}`}>
            <div className={showMap ? 'hidden md:block' : ''}>
              {(state.scoutReach || 0) > 0 && (
                <div className="mb-4 p-4 rounded-xl border border-brand-accent/50 bg-gradient-to-r from-brand-accent/15 to-transparent flex flex-wrap items-center gap-3">
                  <div className="flex-1 min-w-[14rem]">
                    <p className="font-black text-white">Let Surveyor Scout find one for you</p>
                    <p className="text-sm text-gray-300">Send one request to the {state.scoutReach} nearest firm{state.scoutReach === 1 ? '' : 's'}. The first to claim it contacts you. Or contact a firm below directly.</p>
                  </div>
                  <button className={btnPrimary} onClick={() => setFindMe(true)}>Find me a surveyor</button>
                </div>
              )}
              {groups.covered.length === 0 && (
                <div className="p-4 rounded-xl border border-dashed border-gray-600 mb-4">
                  <p className="font-bold text-white">No firm on Surveyor Scout lists {state.place?.label} in its service area yet.</p>
                  {(() => {
                    const callable = [...groups.uncertain, ...groups.unknown].find((r) => r.contact.callable);
                    return (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {callable && <a className={btnPrimary} href={`tel:${callable.contact.phone.replace(/[^\d+]/g, '')}`}>Call {callable.name}{callable.office?.distanceMiles !== undefined ? ` (~${callable.office.distanceMiles} mi)` : ''}</a>}
                        {state.fallback?.nextRadius && <button className={btnSecondary} onClick={() => setParams({ radius: String(state.fallback.nextRadius) })}>Expand search to {state.fallback.nextRadius} mi</button>}
                        {(accepting || verified) && <button className={btnSecondary} onClick={() => setParams({ accepting: null, verified: null })}>Remove filters</button>}
                        {state.place?.county && state.place.kind !== 'county' && <button className={btnSecondary} onClick={() => setParams({ where: `${state.place!.county} County, ${state.place!.state}`, lat: null, lng: null })}>Search all of {state.place.county} County</button>}
                        <button className={btnSecondary} onClick={watchArea}>Tell me when a firm covers this area</button>
                      </div>
                    );
                  })()}
                  {watchMsg && <p className="text-xs text-gray-300 mt-2" role="status">{watchMsg}</p>}
                  {callableNote(groups)}
                </div>
              )}
              {(['covered', 'uncertain', 'unknown'] as const).map((g) => groups[g].length > 0 && (
                <section key={g} className="mb-5" aria-labelledby={`grp-${g}`}>
                  <h2 id={`grp-${g}`} className="text-sm font-bold text-white">{COVERAGE_GROUPS[g].title} <span className="text-gray-400 font-normal">({groups[g].length})</span></h2>
                  <p className="text-xs text-gray-400 mb-2">{COVERAGE_GROUPS[g].note}</p>
                  <ul className="space-y-3">{groups[g].map((r) => <FirmCard key={r.id} r={r} placeState={stateCode(state.place?.state)} selected={selected === r.id} compared={compare.includes(r.id)} onSelect={() => select(r.id)}
                    onCompare={() => toggleCompare(r.id)} onQuote={() => setQuoteFor(r)} onOpen={() => { setParams({ sel: r.id }, true); rememberScroll(); }} refFn={(el) => { if (el) cardRefs.current.set(r.id, el); }} />)}</ul>
                </section>
              ))}
              {groups.outside.length > 0 && (
                <section className="mb-5">
                  <button type="button" className="max-md:inline-flex max-md:items-center max-md:min-h-[44px] text-sm font-bold text-gray-300 underline" aria-expanded={showOutside} onClick={() => setShowOutside(!showOutside)}>
                    {showOutside ? 'Hide' : 'Show'} {groups.outside.length} nearby firm{groups.outside.length > 1 ? 's' : ''} outside their stated area
                  </button>
                  {showOutside && <ul className="mt-2 space-y-3">{groups.outside.map((r) => <FirmCard key={r.id} r={r} placeState={stateCode(state.place?.state)} selected={selected === r.id} compared={compare.includes(r.id)} onSelect={() => select(r.id)}
                    onCompare={() => toggleCompare(r.id)} onQuote={() => setQuoteFor(r)} onOpen={() => { setParams({ sel: r.id }, true); rememberScroll(); }} refFn={(el) => { if (el) cardRefs.current.set(r.id, el); }} />)}</ul>}
                </section>
              )}
            </div>
            {showMap && (
              <div className="h-[50dvh] md:h-[calc(100dvh-12rem-260px)] md:min-h-[300px] md:sticky md:top-2">
                <Suspense fallback={<div className="h-full rounded-xl bg-gray-800/60 animate-pulse" role="status" aria-label="Loading map" />}>
                  <MapBoundary onFail={setMapFailed}><ResultsMap results={mapResults} place={state.place || null} selectedId={selected} onSelect={select} onFail={setMapFailed} /></MapBoundary>
                </Suspense>
                {selected && <div className="md:hidden mt-2">{(() => { const r = state.results.find((x) => x.id === selected); return r ? <FirmCard r={r} placeState={stateCode(state.place?.state)} selected compared={compare.includes(r.id)} onSelect={() => {}} onCompare={() => toggleCompare(r.id)} onQuote={() => setQuoteFor(r)} refFn={() => {}} /> : null; })()}</div>}
              </div>
            )}
          </div>
        )}
        </>)}
      </div>
      {/* The globe sits below the first screen, after the form and results. */}
      <div className="shrink-0 w-full mt-8">
        {mode === 'need' && !showCard && <ToolButtons placement="row" />}
        <HalfGlobe target={mode === 'surveyor' ? null : globeTarget} preview={mode === 'surveyor' ? null : globePreview} pins={mode === 'surveyor' ? directory.pins : globePins}
          selectedId={mode === 'surveyor' ? crewFirm : selected} onPinSelect={mode === 'surveyor' ? setCrewFirm : select} compact={mode === 'need' && state.status !== 'idle'} onArrive={setArrived}>
          {mode === 'need' && showCard && globeTarget && cardStats && (
            <AreaCard key={cardKey} label={globeTarget.label} state={cardForState ? stateChoice : stateCode(state.place?.state)} stats={cardStats}
              stateName={cardForState ? stateName(stateChoice) : undefined} onShowResults={cardForState ? undefined : showResults} onClose={() => setDismissed(cardKey)} />
          )}
          {mode === 'need' && !showCard && <ToolButtons placement="sides" />}
        </HalfGlobe>
      </div>
      <div className="md:hidden shrink-0 h-[calc(4rem+env(safe-area-inset-bottom))]" aria-hidden="true" />
      {compare.length > 0 && <CompareTray firms={state.results.filter((r) => compare.includes(r.id))} onClear={() => setCompare([])} onRemove={toggleCompare} onQuote={setQuoteFor} />}
      {findMe && <ScoutRequestDialog reach={state.scoutReach || 0} onClose={() => setFindMe(false)} onSignIn={onSignIn}
        defaults={{ project: urlProject, zip: state.place?.zip, city: state.place?.city, county: state.place?.county, state: state.place?.state }} />}
      {quoteFor && <QuoteRequestDialog firm={{ id: quoteFor.id, name: quoteFor.name }} onClose={() => setQuoteFor(null)} onSignIn={onSignIn}
        defaults={{ project: urlProject, zip: state.place?.zip, city: state.place?.city, county: state.place?.county, state: state.place?.state }} />}
    </div>
  );
};

class MapBoundary extends React.Component<{ onFail: (why: string) => void; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: any) { this.props.onFail(e?.message || 'map error'); }
  render() { return this.state.failed ? null : this.props.children; }
}

const coverageTone = (g: string) => (g === 'covered' ? 'good' : g === 'uncertain' ? 'warn' : 'neutral') as 'good' | 'warn' | 'neutral';
const evidenceTone = (e: string) => (e === 'current' ? 'good' : e === 'unverified' ? 'neutral' : 'bad') as 'good' | 'neutral' | 'bad';
const fullStateName = (code: string) => ((STATES as any)[(code || '').toUpperCase()]?.[2] as string) || code;
const FirmCard: React.FC<{ r: FirmResult; placeState?: string | null; selected: boolean; compared: boolean; onSelect: () => void; onCompare: () => void; onQuote: () => void; refFn: (el: HTMLElement | null) => void; onOpen?: () => void }> = ({ r, placeState, selected, compared, onSelect, onCompare, onQuote, refFn, onOpen }) => {
  // The searched place's state leads; other states collapse into "+N".
  const lists = [...(r.shortlist || [])].sort((a, b) => Number(b.state.toUpperCase() === placeState) - Number(a.state.toUpperCase() === placeState));
  const check = r.credentialCheck && shortDate(r.credentialCheck.checkedAt) ? r.credentialCheck : null;
  const tel = r.contact.phone && r.contact.callable !== false ? `tel:${r.contact.phone.replace(/[^\d+]/g, '')}` : '';
  const site = r.contact.website ? (/^https?:/i.test(r.contact.website) ? r.contact.website : `https://${r.contact.website}`) : '';
  return (
    <li ref={refFn} className={`p-3 sm:p-4 rounded-xl border bg-gray-900/60 transition-colors ${selected ? 'border-brand-accent' : 'border-gray-700'}`} onClick={onSelect}>
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <Link to={`/?company=${encodeURIComponent(r.slug || r.id)}`} state={{ returnTo: 'property-search' }} className="text-base font-bold text-white hover:underline break-words" onClick={(e) => { e.stopPropagation(); onOpen?.(); }}>{r.name}</Link>
          <p className="mt-1"><StatusChip tone={coverageTone(r.coverage.group)}>{r.coverage.group === 'uncertain' ? 'Unconfirmed coverage' : r.coverage.group === 'covered' ? 'Serves this area' : r.coverage.group === 'outside' ? 'Outside their area' : 'Coverage not listed'}</StatusChip>
            <span className="ml-2 text-xs text-gray-300">{r.coverage.label}{r.coverage.updatedAt ? ` · updated ${daysAgo(r.coverage.updatedAt)}` : ''}{r.coverage.stale ? ' · may be out of date' : ''}</span></p>
          {(lists.length > 0 || r.managed) && (
            <p className="mt-1 flex flex-wrap items-center gap-x-1.5" onClick={(e) => e.stopPropagation()}>
              {lists.length > 0 && <Link to={`/shortlist/${lists[0].state.toLowerCase()}`} className={`inline-flex items-center gap-1 ${tap}`} title={lists.length > 1 ? `Also on the shortlist in ${lists.slice(1).map((l) => fullStateName(l.state)).join(', ')}` : undefined}>
                <span className="inline-block px-2 py-0.5 rounded-full text-xs font-bold bg-brand-accent/15 text-brand-accent hover:underline">State Shortlist · {fullStateName(lists[0].state)}</span>
                {lists.length > 1 && <span className="text-xs font-bold text-gray-400">+{lists.length - 1}</span>}</Link>}
              {r.managed && <StatusChip>Managed by company</StatusChip>}
            </p>
          )}
        </div>
        <label className={`shrink-0 flex items-center gap-1 text-xs text-gray-400 ${tap} max-md:-my-2 max-md:pl-2`} onClick={(e) => e.stopPropagation()}><input type="checkbox" className="accent-[#ff9900] w-4 h-4" checked={compared} onChange={onCompare} />Compare</label>
      </div>
      <p className="mt-2 text-sm text-gray-300">
        {r.fit.level === 'offers' ? <>Offers {r.fit.matched.join(', ')}</> : r.fit.level === 'not_listed' ? <span className="text-gray-400">Doesn't list this kind of survey: ask before booking</span> : r.fit.level === 'unknown' ? <span className="text-gray-400">Services not listed</span> : r.services.slice(0, 3).join(' · ') || <span className="text-gray-400">Services not listed</span>}
      </p>
      <p className="mt-1 text-xs text-gray-400">
        <span className={r.intake.status === 'accepting' ? 'text-emerald-300' : r.intake.status === 'not_accepting' ? 'text-red-300' : ''}>{r.intake.label}</span>
        {r.intake.leadTimeDays ? ` · about ${r.intake.leadTimeDays} days lead time` : ''}{r.intake.updatedAt ? ` · updated ${daysAgo(r.intake.updatedAt)}` : ''}{r.intake.stale ? ' (may be out of date)' : ''}
        {r.office && <> · {r.office.distanceMiles !== undefined ? `office about ${r.office.distanceMiles} mi away` : `office in ${r.office.city}`}{r.office.precision !== 'address' ? <span title={r.office.approximateReason || ''}> (approximate location)</span> : ''}</>}
      </p>
      {(r.credentials.length > 0 || check) && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {check && <li><StatusChip tone="good">Credential checked in {fullStateName(check.state)} on {shortDate(check.checkedAt)}</StatusChip></li>}
          {r.credentials.map((c) => {
            // The dated check above already says when this state's credential was checked.
            const dup = !!check && c.evidence === 'current' && stateCode(c.jurisdiction) === check.state.toUpperCase();
            return (
              <li key={`${c.jurisdiction}${c.identifier}`}><a href={c.sourceUrl || undefined} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-xs underline-offset-2 hover:underline">
                <StatusChip tone={evidenceTone(c.evidence)}>{c.jurisdiction} {c.identifier}: {c.evidenceLabel}{c.lastCheckedAt && !dup ? ` · checked ${daysAgo(c.lastCheckedAt)}` : ''}</StatusChip></a></li>
            );
          })}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
        {tel && <a href={tel} className={btnSecondary}>Call {r.contact.phone}</a>}
        {site && <a href={site} target="_blank" rel="noopener noreferrer" className={btnSecondary}>Website</a>}
        {r.contact.canRequestQuote ? <button type="button" className={btnPrimary} onClick={onQuote}>Request a quote</button>
          : <span className="self-center text-xs text-gray-400">{tel ? 'Call to ask about your project' : site ? 'Contact through their website' : 'No contact details on file'}</span>}
      </div>
    </li>
  );
};

const CompareTray: React.FC<{ firms: FirmResult[]; onClear: () => void; onRemove: (id: string) => void; onQuote: (r: FirmResult) => void }> = ({ firms, onClear, onRemove, onQuote }) => (
  <section aria-label="Compare firms" className="fixed bottom-16 md:bottom-0 inset-x-0 z-40 bg-brand-secondary/95 backdrop-blur border-t border-gray-700 max-h-[60dvh] overflow-auto">
    <div className="max-w-6xl mx-auto p-3">
      <div className="flex items-center gap-2 mb-2"><h2 className="flex-1 text-sm font-bold text-white">Compare ({firms.length}/3)</h2><button className={`text-xs underline text-gray-300 ${tap} max-md:px-2`} onClick={onClear}>Clear</button></div>
      <ul className="md:hidden space-y-2">{firms.map((f) => (
        <li key={f.id} className="p-3 rounded-xl border border-gray-700 bg-gray-900/60">
          <div className="flex items-start gap-2"><p className="flex-1 min-w-0 text-sm font-bold text-white break-words self-center">{f.name}</p>
            <button className="shrink-0 w-11 h-11 -m-2 text-gray-400" aria-label={`Remove ${f.name}`} onClick={() => onRemove(f.id)}>✕</button></div>
          <dl className="mt-2 grid grid-cols-[minmax(5.5rem,auto)_1fr] gap-x-3 gap-y-1 text-xs">{compareRows(onQuote).map(([label, fn]) => (
            <React.Fragment key={label}><dt className="text-gray-400 font-semibold">{label}</dt><dd className="text-gray-300 min-w-0 break-words [&_a]:inline-flex [&_a]:items-center [&_a]:min-h-[44px] [&_button]:min-h-[44px]">{fn(f)}</dd></React.Fragment>
          ))}</dl>
        </li>
      ))}</ul>
      <ScrollFade className="hidden md:block" fadeFrom="from-brand-secondary">
        <table className="min-w-[36rem] w-full text-xs text-left align-top">
          <thead><tr>{['', ...firms.map((f) => f.name)].map((h, i) => <th key={i} className="pr-3 pb-1 text-white">{h}{i > 0 && <button className="ml-1 text-gray-400" aria-label={`Remove ${h}`} onClick={() => onRemove(firms[i - 1].id)}>✕</button>}</th>)}</tr></thead>
          <tbody className="text-gray-300">
            {compareRows(onQuote).map(([label, fn]) => (
              <tr key={label} className="border-t border-gray-800"><th className="py-1 pr-3 text-gray-400 font-semibold">{label}</th>{firms.map((f) => <td key={f.id} className="py-1 pr-3">{fn(f)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </ScrollFade>
    </div>
  </section>
);

/** The compared attributes: rows of the desktop table, label/value lines of the phone cards. */
const compareRows = (onQuote: (r: FirmResult) => void) => ([
  ['Coverage', (f: FirmResult) => f.coverage.label],
  ['Matching services', (f: FirmResult) => f.fit.matched.length ? f.fit.matched.join(', ') : f.fit.level === 'unknown' ? 'Services not listed' : f.fit.level === 'not_listed' ? 'Not listed for this project' : '—'],
  ['Availability', (f: FirmResult) => `${f.intake.label}${f.intake.updatedAt ? ` (updated ${daysAgo(f.intake.updatedAt)})` : ''}`],
  ['Phone', (f: FirmResult) => f.contact.phone && f.contact.callable !== false ? <a className="underline" href={`tel:${f.contact.phone.replace(/[^\d+]/g, '')}`}>Call {f.contact.phone}</a> : f.contact.phone || '—'],
  ['Website', (f: FirmResult) => f.contact.website ? <a className="underline" href={/^https?:/i.test(f.contact.website) ? f.contact.website : `https://${f.contact.website}`} target="_blank" rel="noopener noreferrer">{f.contact.website.replace(/^https?:\/\//, '')}</a> : '—'],
  ['Email', (f: FirmResult) => f.contact.email || '—'],
  ['Credentials', (f: FirmResult) => f.credentials.length ? f.credentials.map((c) => <div key={c.identifier}>{c.jurisdiction} {c.identifier}: {c.evidenceLabel}{c.lastCheckedAt ? `, checked ${daysAgo(c.lastCheckedAt)}` : ''}{c.sourceUrl && <> · <a className="underline" href={c.sourceUrl} target="_blank" rel="noopener noreferrer">source</a></>}</div>) : 'None on file'],
  ['Office', (f: FirmResult) => f.office ? `${f.office.city || ''}${f.office.distanceMiles !== undefined ? ` · ${f.office.distanceMiles} mi` : ''}${f.office.precision !== 'address' ? ' (approx.)' : ''}` : '—'],
  ['Request', (f: FirmResult) => f.contact.canRequestQuote ? <button className="underline text-brand-accent font-bold" onClick={() => onQuote(f)}>Request a quote</button> : 'Call or visit website'],
] as [string, (f: FirmResult) => React.ReactNode][]);

function callableNote(groups: Record<string, FirmResult[]>) {
  const n = [...groups.uncertain, ...groups.unknown].length;
  return n ? <p className="text-xs text-gray-400 mt-2">{n} nearby firm{n > 1 ? 's' : ''} below {n > 1 ? "haven't" : "hasn't"} confirmed coverage here. They may still take your project.</p> : null;
}
