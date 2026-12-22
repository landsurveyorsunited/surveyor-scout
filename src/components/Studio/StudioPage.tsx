/** /studio/recruiter and /studio/vendor: picks the right partner org, checks access, then shows that studio. */
import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { User } from '../../types.ts';
import { btnPrimary, btnSecondary, LoadingBlock, Notice } from '../Org/ui.tsx';
import { studioApi, STUDIO_LABEL, type PartnerOrg, type StudioKind, type StudioOverview } from './studioApi.ts';

const RecruiterStudio = lazy(() => import('./RecruiterStudio.tsx').then((m) => ({ default: m.RecruiterStudio })));
const VendorStudio = lazy(() => import('./VendorStudio.tsx').then((m) => ({ default: m.VendorStudio })));

interface Props { slug?: string; user: User | null; isLoading: boolean; realIsAdmin: boolean; onSignIn: () => void }

export const StudioPage: React.FC<Props> = ({ slug, user, isLoading, realIsAdmin, onSignIn }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const kind: StudioKind | null = slug === 'vendor' || slug === 'vendors' ? 'vendor' : slug === 'recruiter' || slug === 'recruiters' ? 'recruiter' : null;
  const [mine, setMine] = useState<{ orgs: PartnerOrg[]; programs: Record<StudioKind, boolean> } | null>(null);
  const [adminOrgs, setAdminOrgs] = useState<PartnerOrg[] | null>(null);
  const [ov, setOv] = useState<StudioOverview | null>(null);
  const [error, setError] = useState('');
  const setParam = useCallback((k: string, v: string | null) => {
    const p = new URLSearchParams(location.search);
    if (v) p.set(k, v); else p.delete(k);
    if (k === 'org') p.delete('tab');
    navigate(`${location.pathname}?${p.toString()}`, { replace: k === 'tab' ? false : true, state: location.state });
  }, [location.pathname, location.search, location.state, navigate]);

  useEffect(() => {
    if (!user) return;
    let live = true;
    studioApi.mine().then((r) => live && setMine(r)).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const own = mine?.orgs.filter((o) => !kind || o.kind === kind) || [];
  // With no kind in the address, go to the person's only studio.
  useEffect(() => {
    if (!kind && mine && mine.orgs.length) navigate(`/studio/${mine.orgs[0].kind}`, { replace: true });
  }, [kind, mine, navigate]);
  useEffect(() => {
    if (!realIsAdmin || !kind) return;
    studioApi.adminOrgs(kind).then((r) => setAdminOrgs(r.orgs)).catch(() => setAdminOrgs([]));
  }, [realIsAdmin, kind]);

  const orgId = params.get('org') || own[0]?.id || (realIsAdmin ? adminOrgs?.[0]?.id : undefined);
  const load = useCallback(async () => {
    if (!orgId) return;
    setError('');
    try { setOv(await studioApi.overview(orgId)); } catch (e: any) { setOv(null); setError(e.message); }
  }, [orgId]);
  useEffect(() => { setOv(null); load(); }, [load]);

  const wrap = (body: React.ReactNode) => <div className="w-full h-full overflow-y-auto pb-24 md:pb-10"><div className="max-w-6xl mx-auto px-4 py-6">{body}</div></div>;
  if (isLoading) return wrap(<LoadingBlock label="Loading studio" />);
  if (!user) return wrap(
    <div className="max-w-md mx-auto text-center py-10">
      <h1 className="text-2xl font-black text-white mb-2">{kind ? STUDIO_LABEL[kind] : 'Partner studios'}</h1>
      <p className="text-gray-400 mb-4">Sign in to open your studio.</p>
      <button className={btnPrimary} onClick={onSignIn}>Sign in</button>
    </div>);
  if (!kind) return wrap(mine ? (
    <div className="max-w-md mx-auto text-center py-10">
      <h1 className="text-2xl font-black text-white mb-2">Partner studios</h1>
      <p className="text-gray-400 mb-4">Studios are for approved recruiters and vendors.</p>
      <div className="flex justify-center gap-2"><Link className={btnSecondary} to="/join/recruiters">Recruiters</Link><Link className={btnSecondary} to="/join/vendors">Vendors</Link></div>
    </div>) : <LoadingBlock label="Loading studio" />);
  if (!mine || (realIsAdmin && !own.length && !adminOrgs)) return wrap(<LoadingBlock label="Loading studio" />);
  if (!orgId) return wrap(
    <div className="max-w-md mx-auto text-center py-10">
      <h1 className="text-2xl font-black text-white mb-2">{STUDIO_LABEL[kind]}</h1>
      <p className="text-gray-400 mb-4">{realIsAdmin ? `No ${kind}s have been approved yet. Approve an application in Admin → Recruiters & vendors to create one.` : `The ${STUDIO_LABEL[kind]} is for approved ${kind}s.`}</p>
      {!realIsAdmin && <Link className={btnPrimary} to={`/join/${kind}s`}>Apply to become a {kind}</Link>}
    </div>);
  const picker = (realIsAdmin && adminOrgs && adminOrgs.length > 1) || own.length > 1 ? (
    <label className="flex flex-wrap items-center gap-2 text-xs text-gray-400 mb-4">
      {realIsAdmin && !own.some((o) => o.id === orgId) ? 'Admin view of' : 'Studio'}
      <select className="h-8 px-2 rounded bg-gray-900 border border-gray-700 text-white text-sm" value={orgId} onChange={(e) => setParam('org', e.target.value)}>
        {(realIsAdmin && adminOrgs ? adminOrgs : own).map((o) => <option key={o.id} value={o.id}>{o.name}{o.status === 'suspended' ? ' (suspended)' : ''}</option>)}
      </select>
    </label>) : null;
  if (error && !ov) return wrap(<>{picker}<Notice tone={/launched/.test(error) ? 'info' : 'error'}>{error}</Notice>
    {/launched/.test(error) && <p className="text-sm text-gray-400 mt-3">You're approved. We'll notify you when the {kind} program opens.</p>}</>);
  if (!ov) return wrap(<>{picker}<LoadingBlock label="Loading studio" /></>);
  const tab = params.get('tab');
  const setTab = (t: string) => setParam('tab', t);
  const props = { ov, reload: load, tab, setTab, onSignIn };
  return wrap(<>
    {picker}
    <Suspense fallback={<LoadingBlock label="Loading studio" />}>
      {ov.org.kind === 'recruiter' ? <RecruiterStudio {...props} /> : <VendorStudio {...props} />}
    </Suspense>
  </>);
};
