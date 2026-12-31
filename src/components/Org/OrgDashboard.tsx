import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { User } from '../../types.ts';
import { ApiError, api } from '../../services/api.ts';
import { jobsV2 } from '../../services/jobsV2.ts';
import { directoryV2 } from '../../services/directoryV2.ts';
import { LeadsTab } from './LeadsTab.tsx';
import { OwnerHome } from './OwnerHome.tsx';
import { PlanTab } from './PlanTab.tsx';
import { PaymentsTab } from './PaymentsTab.tsx';
import { ReviewsTab } from './ReviewsTab.tsx';
import { TalentDesk } from './TalentDesk.tsx';
import { CrewSection } from './CrewSection.tsx';
import { RelocationDefault } from './RelocationDefault.tsx';
import { ExchangeSummary } from '../Exchange/ExchangeSummary.tsx';
import { TeamInvitations } from '../Employer/FirmManagement.tsx';
import type { HubTab } from '../Employer/EmployerDashboard.tsx';
import { loadCompany } from '../../services/database.ts';
import type { Company } from '../../types.ts';
import { orgService, STATES, type Workspace, type Office, type OnboardingStatus } from '../../services/orgService.ts';
import { Field, Notice, StatusChip, LoadingBlock, btnPrimary, btnSecondary, btnDanger, inputCls, useCredentialRule,
  credentialKindLabel, credentialTone, credentialStatusLabel, fmtDate } from './ui.tsx';

/** Renders one section of the classic employer tools (activity, applicants, team, listing details) for a firm. */
export type LegacyRenderer = (company: Company, section: HubTab, goTo: (tab: string) => void) => React.ReactNode;
interface Props { user: User | null; authLoading: boolean; onSignIn: () => void; companies?: Company[]; renderLegacy?: LegacyRenderer }

// One hub for everything a company does on Surveyor Scout. A tab shows when the member's role has any of its capabilities.
const TABS = [
  { id: 'home', label: 'Home', caps: ['stats', 'inquiries', 'profile', 'job_drafts', 'access'] },
  { id: 'leads', label: 'Leads', caps: ['inquiries'] },
  { id: 'hiring', label: 'Jobs & hiring', caps: ['job_drafts', 'jobs', 'applicants'] },
  { id: 'talent', label: 'Talent Desk', caps: ['jobs'] },
  { id: 'team', label: 'Team & crew', caps: ['access'] },
  { id: 'profile', label: 'Profile', caps: ['profile'] },
  { id: 'offices', label: 'Offices', caps: ['offices'] },
  { id: 'areas', label: 'Coverage', caps: ['areas'] },
  { id: 'credentials', label: 'Credentials', caps: ['credentials'] },
  { id: 'reviews', label: 'Reviews', caps: ['reviews'] },
  { id: 'payments', label: 'Payments', caps: ['inquiries'] },
  { id: 'plan', label: 'Plan', caps: ['stats'] },
] as const;
type TabId = typeof TABS[number]['id'];
// Older links: tab=requests was the quote inbox, tab=jobs the job list.
const TAB_ALIASES: Record<string, TabId> = { requests: 'leads', jobs: 'hiring', applicants: 'hiring', overview: 'home' };
const LeadsCtx = React.createContext<{ companies: Company[]; renderLegacy?: LegacyRenderer }>({ companies: [] });

// A classic section needs the firm's full record (with this member's capabilities); load it once.
const forced = new Set<string>();
const Legacy: React.FC<{ firmId: string; section: HubTab; goTo: (tab: string) => void }> = ({ firmId, section, goTo }) => {
  const { companies, renderLegacy } = React.useContext(LeadsCtx);
  const company = companies.find((c) => c.id === firmId);
  const [error, setError] = useState('');
  useEffect(() => {
    if (forced.has(firmId) && company) return;
    forced.add(firmId);
    loadCompany(firmId, true).catch((e) => setError(e.message));
  }, [firmId, !!company]);
  if (!renderLegacy) return null;
  if (error && !company) return <Notice tone="error">Could not load this section: {error}</Notice>;
  if (!company) return <LoadingBlock label="Loading" />;
  return <>{renderLegacy(company, section, goTo)}</>;
};

export const OrgDashboard: React.FC<Props> = ({ user, authLoading, onSignIn, companies = [], renderLegacy }) => {
  const location = useLocation();
  const navigate = useNavigate();
  // Hash routes carry their own query; notification links arrive as /?mode=org&firm=… on the real URL.
  const params = new URLSearchParams(window.location.hash ? location.search : window.location.search);
  const firmId = params.get('firm');
  const setParam = (k: string, v: string | null) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v); else p.delete(k);
    navigate(`/org?${p.toString()}`, { replace: k === 'tab' });
  };

  if (!user) {
    if (authLoading) return <div className="m-auto p-8 w-full max-w-3xl"><LoadingBlock label="Checking your account" /></div>;
    return (
      <div className="m-auto p-8 text-center max-w-sm">
        <h1 className="text-xl font-bold text-white mb-2">Company workspace</h1>
        <p className="text-sm text-gray-300 mb-4">Sign in to manage your company's profile, offices, team and jobs. You'll come right back here.</p>
        <button onClick={onSignIn} className={btnPrimary}>Sign in</button>
      </div>
    );
  }
  return (
    <div className="w-full h-full overflow-y-auto">
      <div className="max-w-4xl mx-auto px-4 py-6 md:py-8 pb-28">
        <LeadsCtx.Provider value={{ companies, renderLegacy }}>
        {firmId ? <FirmWorkspace key={firmId} firmId={firmId} tab={params.get('tab')} view={params.get('leads')} checkout={params.get('checkout')} clearCheckout={() => setParam('checkout', null)} setTab={(t) => {
            const p = new URLSearchParams(params); p.set('tab', t); p.delete('leads'); p.delete('offer');
            navigate(`/org?${p.toString()}`, { replace: true });
          }} />
          : <FirmPicker />}
        </LeadsCtx.Provider>
      </div>
    </div>
  );
};

const FirmPicker: React.FC = () => {
  const [data, setData] = useState<OnboardingStatus | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => { setError(''); setData(null); orgService.status().then(setData).catch((e) => setError(e.message)); }, []);
  useEffect(load, [load]);
  if (error) return <Notice tone="error">Could not load your companies: {error} <button className="underline font-bold" onClick={load}>Retry</button></Notice>;
  if (!data) return <LoadingBlock label="Loading your companies" />;
  const firms = [
    ...data.organizations.map((o) => ({ id: o.id, name: o.name, sub: `${o.role} · ${[o.city, o.state].filter(Boolean).join(', ')}` })),
    ...data.claims.filter((c) => c.status === 'pending' && !data.organizations.some((o) => o.id === c.firm.id))
      .map((c) => ({ id: c.firm.id, name: c.firm.name, sub: `${c.kind === 'new_listing' ? 'New listing' : 'Claim'} under review` })),
  ];
  return (
    <section>
      <h1 className="text-2xl font-black text-white">Your companies</h1>
      <div className="mt-3"><TeamInvitations /></div>
      {firms.length ? (
        <ul className="mt-4 space-y-2">
          {firms.map((f) => (
            <li key={f.id}><Link to={`/org?firm=${encodeURIComponent(f.id)}`} className="block p-4 rounded-xl bg-gray-900/60 border border-gray-700 hover:border-gray-500 focus-visible:ring-2 focus-visible:ring-brand-accent outline-none">
              <span className="block font-bold text-white">{f.name}</span><span className="block text-xs text-gray-400 capitalize">{f.sub}</span>
            </Link></li>
          ))}
        </ul>
      ) : (
        <div className="mt-4 p-6 rounded-xl border border-dashed border-gray-600 text-center">
          <p className="text-white font-bold">You don't manage a company yet</p>
          <p className="text-sm text-gray-400 mt-1">Claim your firm's listing, request access to it, or add it.</p>
          <Link to="/list" className={`${btnPrimary} mt-4`}>List a company or post a job</Link>
        </div>
      )}
    </section>
  );
};

const FirmWorkspace: React.FC<{ firmId: string; tab: string | null; view: string | null; setTab: (t: TabId) => void; checkout?: string | null; clearCheckout?: () => void }> = ({ firmId, tab: rawTab, view, setTab, checkout, clearCheckout }) => {
  const tab = (rawTab && TAB_ALIASES[rawTab]) || (rawTab as TabId | null);
  // Old quote-inbox links open the pipeline; Scout job alerts open "Open jobs".
  const leadsView = view === 'open' || view === 'clients' || view === 'settings' ? view : rawTab === 'requests' ? 'pipeline' : view === 'pipeline' ? 'pipeline' : undefined;
  const [ws, setWs] = useState<Workspace | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(null);
  const load = useCallback(async () => {
    setError(null);
    try { setWs(await orgService.workspace(firmId)); }
    catch (e: any) { setError({ status: e instanceof ApiError ? e.status : 0, message: e.message }); }
  }, [firmId]);
  useEffect(() => { load(); }, [load]);

  if (error && !ws) {
    return error.status === 403 || error.status === 404 ? (
      <div className="p-6 rounded-xl border border-gray-700 text-center">
        <p className="text-white font-bold">{error.status === 404 ? 'Company not found' : "You don't have access to this company"}</p>
        <p className="text-sm text-gray-400 mt-1">Claim it or ask its team for access.</p>
        <Link to="/list" className={`${btnPrimary} mt-4`}>Find your company</Link>
      </div>
    ) : <Notice tone="error">Could not load this company: {error.message} <button className="underline font-bold" onClick={load}>Retry</button></Notice>;
  }
  if (!ws) return <LoadingBlock label="Loading company workspace" />;

  const tabs = TABS.filter((t) => t.caps.some((c) => ws.access.caps.includes(c)));
  const active: TabId = tabs.some((t) => t.id === tab) ? tab! : tabs[0]?.id || 'hiring';
  const staff = ['owner', 'manager', 'admin', 'recruiter', 'branch_recruiter', 'quote_handler', 'moderator'].includes(ws.access.role || '');
  const goTo = (t: string) => setTab(((TAB_ALIASES[t] || t) as TabId));
  const o = ws.organization;
  const onKeyTabs = (e: React.KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.id === active);
    const next = e.key === 'ArrowRight' ? tabs[(i + 1) % tabs.length] : e.key === 'ArrowLeft' ? tabs[(i - 1 + tabs.length) % tabs.length] : null;
    if (next) { e.preventDefault(); setTab(next.id); document.getElementById(`org-tab-${next.id}`)?.focus(); }
  };
  return (
    <div>
      <Link to="/org" className="text-sm text-gray-400 hover:text-white underline">← All your companies</Link>
      <div className="mt-2 flex flex-wrap items-start gap-3">
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-black text-white break-words">{o.name}</h1>
          <p className="text-sm text-gray-400">{[o.address.city, o.address.state].filter(Boolean).join(', ')} · <span className="capitalize">{ws.access.role?.replace('_', ' ')}</span></p>
        </div>
        {!o.hiddenFromDirectory && <Link to={`/?company=${encodeURIComponent(o.slug)}`} className={btnSecondary}>View public profile</Link>}
      </div>
      <StatusBanner ws={ws} />
      {active !== 'home' && !staff && <ActivationCard ws={ws} reload={load} goTo={setTab} />}
      <div role="tablist" aria-label="Company settings" className="mt-5 flex gap-1 overflow-x-auto border-b border-gray-700" onKeyDown={onKeyTabs}>
        {tabs.map((t) => (
          <button key={t.id} id={`org-tab-${t.id}`} role="tab" aria-selected={active === t.id} aria-controls={`org-panel-${t.id}`} tabIndex={active === t.id ? 0 : -1}
            onClick={() => setTab(t.id)}
            className={`shrink-0 px-3 py-2 text-sm font-bold border-b-2 -mb-px focus-visible:ring-2 focus-visible:ring-brand-accent outline-none ${active === t.id ? 'border-brand-accent text-white' : 'border-transparent text-gray-400 hover:text-white'}`}>
            {t.label}{t.id === 'team' && ws.team.accessRequests.length ? ` (${ws.team.accessRequests.length})` : ''}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`org-panel-${active}`} aria-labelledby={`org-tab-${active}`} className="pt-5">
        {active === 'home' && <div className="space-y-6">
          <ActivationCard ws={ws} reload={load} goTo={setTab} />
          {staff && <OwnerHome firmId={o.id} caps={ws.access.caps} goTo={goTo} />}
          {staff && ws.access.caps.includes('stats') && <Legacy firmId={o.id} section="overview" goTo={goTo} />}
          {['owner', 'manager'].includes(ws.access.role || '') && <ExchangeSummary firm={o.id} />}
        </div>}
        {active === 'leads' && <LeadsTab key={leadsView || 'pipeline'} ws={ws} view={leadsView as any}
          extraSettings={<p className="text-sm text-gray-400">Email alerts, the weekly summary and your automatic first reply are on <button type="button" className="underline text-brand-accent" onClick={() => goTo('home')}>Home</button>.</p>}
          olderMessages={ws.access.caps.includes('leads') ? <Legacy firmId={o.id} section="leads" goTo={goTo} /> : undefined} />}
        {active === 'hiring' && <div className="space-y-6">
          <JobsTab ws={ws} reload={load} />
          {ws.access.caps.includes('jobs') && <RelocationDefault ws={ws} />}
          {staff && ws.access.caps.includes('jobs') && <details className="rounded-xl border border-gray-700 p-3">
            <summary className="cursor-pointer text-sm font-bold text-white">Imported jobs to approve and quick posting</summary>
            <div className="mt-3"><Legacy firmId={o.id} section="jobs" goTo={goTo} /></div>
          </details>}
          {staff && ws.access.caps.includes('applicants') && <section aria-labelledby="hub-applicants" className="space-y-3">
            <div className="flex flex-wrap items-center gap-2"><h3 id="hub-applicants" className="text-sm font-bold text-white flex-1">Applicants</h3>
              <Link to="/talent" className={btnSecondary}>Find talent</Link></div>
            <Legacy firmId={o.id} section="applicants" goTo={goTo} />
          </section>}
        </div>}
        {active === 'talent' && <TalentDesk ws={ws} />}
        {active === 'team' && <TeamTab ws={ws} reload={load} />}
        {active === 'profile' && <div className="space-y-6">
          <ProfileTab ws={ws} reload={load} />
          {staff && <details className="rounded-xl border border-gray-700 p-3">
            <summary className="cursor-pointer text-sm font-bold text-white">More listing details (tagline, contact person, years, certifications, availability)</summary>
            <div className="mt-3"><Legacy firmId={o.id} section="profile" goTo={goTo} /></div>
          </details>}
        </div>}
        {active === 'offices' && <OfficesTab ws={ws} reload={load} />}
        {active === 'areas' && <AreasTab ws={ws} reload={load} />}
        {active === 'credentials' && <CredentialsTab ws={ws} reload={load} />}
        {active === 'reviews' && <ReviewsTab firmId={o.id} slug={o.slug} canReply={ws.access.caps.includes('reviews')} />}
        {active === 'payments' && <PaymentsTab firmId={o.id} />}
        {active === 'plan' && <PlanTab firmId={o.id} firmName={o.name} defaultEmail={o.email || ''} checkoutId={checkout} onCheckoutSeen={clearCheckout} />}
      </div>
    </div>
  );
};

const StatusBanner: React.FC<{ ws: Workspace }> = ({ ws }) => {
  const o = ws.organization;
  if (o.listingStatus === 'pending_review') return <div className="mt-4"><Notice tone="warn"><b>New listing under review.</b> Finish the profile and offices now; it appears in the directory once a moderator approves it.</Notice></div>;
  if (o.listingStatus === 'rejected') return <div className="mt-4"><Notice tone="error"><b>This listing was not approved.</b> {ws.myClaim?.reason || ''}</Notice></div>;
  if (ws.access.role === 'pending_claimant') return <div className="mt-4"><Notice tone="warn"><b>Your claim is under review</b> (submitted {fmtDate(ws.myClaim?.createdAt)}). You can prepare job drafts now; they can be published once the claim is approved.</Notice></div>;
  return null;
};

// Approved owners: a short activation checklist. Firms under review: what must happen before publication.
const ActivationCard: React.FC<{ ws: Workspace; reload: () => Promise<void>; goTo: (t: TabId) => void }> = ({ ws, reload, goTo }) => {
  const w = ws as any;
  const { busy, save, view } = useSaver(reload);
  if (w.checklist && w.checklist.some((s: any) => !s.done) && ws.access.caps.includes('profile')) {
    const target: Record<string, TabId> = { details: 'profile', coverage: 'areas', services: 'areas', preview: 'profile' };
    return (
      <section className="mt-4 p-4 rounded-xl border border-brand-accent/40 bg-brand-accent/5" aria-labelledby="act-h">
        <h2 id="act-h" className="text-sm font-bold text-white">Get your listing ready ({w.checklist.filter((s: any) => s.done).length}/{w.checklist.length})</h2>
        <ol className="mt-2 space-y-1.5">{w.checklist.map((s: any) => (
          <li key={s.key} className="flex flex-wrap items-center gap-2 text-sm">
            <span aria-hidden="true" className={s.done ? 'text-emerald-300' : 'text-gray-400'}>{s.done ? '✓' : '○'}</span>
            <span className={s.done ? 'text-gray-400 line-through' : 'text-gray-100'}>{s.label}</span>
            {!s.done && s.key === 'details' && <button className="text-xs underline text-brand-accent" disabled={busy} onClick={() => save(() => orgService.activation(ws.organization.id, 'details'), 'Business details confirmed')}>They're correct</button>}
            {!s.done && s.key === 'preview' && <Link className="text-xs underline text-brand-accent" to={`/?company=${encodeURIComponent(ws.organization.slug)}`} onClick={() => { orgService.activation(ws.organization.id, 'preview').catch(() => {}); }}>Open public listing</Link>}
            {!s.done && ['coverage', 'services'].includes(s.key) && <button className="text-xs underline text-brand-accent" onClick={() => goTo(target[s.key])}>Go</button>}
          </li>))}</ol>
        {view}
      </section>
    );
  }
  if (w.beforePublication?.length && ['draft_creator', 'pending_claimant'].includes(ws.access.role || '')) return (
    <section className="mt-4 p-4 rounded-xl border border-gray-700" aria-labelledby="pub-h">
      <h2 id="pub-h" className="text-sm font-bold text-white">Before your listing is published</h2>
      <ul className="mt-2 space-y-1 text-sm">{w.beforePublication.map((p: any) => (
        <li key={p.step}><StatusChip tone={p.status === 'done' ? 'good' : p.status === 'missing' ? 'bad' : 'warn'}>{p.status}</StatusChip> <b className="text-white">{p.step}</b> <span className="text-gray-400">{p.note}</span></li>))}</ul>
      <p className="text-xs text-gray-400 mt-2">You can prepare job drafts now; they publish once the listing or claim is approved.</p>
    </section>
  );
  return null;
};

function useSaver(reload: () => Promise<void> | void) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const save = async (fn: () => Promise<unknown>, done = 'Saved') => {
    setBusy(true); setMsg(null);
    try { await fn(); await reload(); setMsg({ tone: 'success', text: done }); return true; }
    catch (e: any) { setMsg({ tone: 'error', text: e.message || 'Could not save' }); return false; }
    finally { setBusy(false); }
  };
  const view = msg ? <div className="mt-3" aria-live="polite"><Notice tone={msg.tone}>{msg.text}</Notice></div> : null;
  return { busy, save, view };
}

const ProfileTab: React.FC<{ ws: Workspace; reload: () => Promise<void> }> = ({ ws, reload }) => {
  const o = ws.organization;
  const [f, setF] = useState({ name: o.name, phone: o.phone, website: o.website, email: o.email, description: o.description, services: o.services.join(', ') });
  const { busy, save, view } = useSaver(reload);
  const canRename = ws.access.role === 'draft_creator' || ws.access.role === 'admin';
  const bind = (k: keyof typeof f) => ({ value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value }) });
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(() => orgService.updateProfile(o.id, { ...(canRename ? { name: f.name } : {}), phone: f.phone, website: f.website, email: f.email, description: f.description, services: f.services.split(',').map((s) => s.trim()).filter(Boolean) })); }}>
      <Field label="Company name" hint={canRename ? undefined : 'Renaming goes through a moderator. Contact support to change it.'}>
        <input className={inputCls} {...bind('name')} disabled={!canRename} />
      </Field>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Phone"><input className={inputCls} type="tel" {...bind('phone')} /></Field>
        <Field label="Email"><input className={inputCls} type="email" {...bind('email')} /></Field>
        <Field label="Website" className="sm:col-span-2"><input className={inputCls} type="url" {...bind('website')} /></Field>
      </div>
      <Field label="Services" hint="Separate with commas."><input className={inputCls} {...bind('services')} /></Field>
      <Field label="About the company"><textarea className={`${inputCls} min-h-[120px]`} maxLength={4000} {...bind('description')} /></Field>
      {o.provenance?.source && <p className="text-xs text-gray-400">Record source: {o.provenance.source}{o.provenance.submittedAt ? ` · ${fmtDate(o.provenance.submittedAt)}` : ''}</p>}
      <button className={btnPrimary} disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button>
      {view}
    </form>
  );
};

const emptyOffice = { label: '', street: '', city: '', state: '', zip: '', phone: '' };
const OfficeForm: React.FC<{ initial?: Partial<Office>; submitLabel: string; busy: boolean; onSubmit: (v: typeof emptyOffice) => void; onCancel?: () => void }> = ({ initial, submitLabel, busy, onSubmit, onCancel }) => {
  const [v, setV] = useState({ ...emptyOffice, ...Object.fromEntries(Object.entries(initial || {}).filter(([k]) => k in emptyOffice)) } as typeof emptyOffice);
  const bind = (k: keyof typeof v) => ({ value: v[k] || '', onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value }) });
  return (
    <form className="grid grid-cols-1 sm:grid-cols-6 gap-3" onSubmit={(e) => { e.preventDefault(); onSubmit(v); }}>
      <Field label="Office name" className="sm:col-span-2"><input className={inputCls} placeholder="Houston office" {...bind('label')} /></Field>
      <Field label="Street" className="sm:col-span-4"><input className={inputCls} {...bind('street')} /></Field>
      <Field label="City" className="sm:col-span-2"><input className={inputCls} required {...bind('city')} /></Field>
      <Field label="State"><select className={inputCls} required {...bind('state')}><option value="">—</option>{STATES.map((s) => <option key={s}>{s}</option>)}</select></Field>
      <Field label="ZIP"><input className={inputCls} inputMode="numeric" autoComplete="postal-code" {...bind('zip')} /></Field>
      <Field label="Phone" className="sm:col-span-2"><input className={inputCls} type="tel" {...bind('phone')} /></Field>
      <div className="sm:col-span-6 flex gap-2">
        <button className={btnPrimary} disabled={busy}>{busy ? 'Saving…' : submitLabel}</button>
        {onCancel && <button type="button" className={btnSecondary} onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
};

const OfficesTab: React.FC<{ ws: Workspace; reload: () => Promise<void> }> = ({ ws, reload }) => {
  const { busy, save, view } = useSaver(reload);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(ws.offices.length === 0);
  const id = ws.organization.id;
  return (
    <div className="space-y-3">
      {ws.offices.length === 0 && !adding && <p className="text-sm text-gray-400">No offices yet.</p>}
      <ul className="space-y-2">
        {ws.offices.map((o) => (
          <li key={o.id} className="p-3 rounded-xl bg-gray-900/60 border border-gray-700">
            {editing === o.id ? (
              <OfficeForm initial={o} submitLabel="Save office" busy={busy} onCancel={() => setEditing(null)}
                onSubmit={async (v) => { if (await save(() => orgService.updateOffice(id, o.id, v), 'Office saved')) setEditing(null); }} />
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-white">{o.label} {o.isPrimary && <StatusChip tone="good">Main office</StatusChip>}</p>
                  <p className="text-xs text-gray-400">{[o.street, o.city, o.state, o.zip].filter(Boolean).join(', ')}{o.phone ? ` · ${o.phone}` : ''}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button className={btnSecondary} onClick={() => setEditing(o.id)} aria-label={`Edit ${o.label}`}>Edit</button>
                  {ws.access.caps.includes('jobs') && <Link className={btnSecondary} to={`/post-job?firm=${encodeURIComponent(ws.organization.id)}&office=${encodeURIComponent(o.id)}`}>Post a job here</Link>}
                  {!o.isPrimary && <button className={btnSecondary} disabled={busy} onClick={() => save(() => orgService.updateOffice(id, o.id, { isPrimary: true }), 'Main office changed')}>Make main</button>}
                  {!o.isPrimary && <button className={btnDanger} disabled={busy} onClick={() => { if (confirm(`Remove ${o.label}?`)) save(() => orgService.removeOffice(id, o.id), 'Office removed'); }}>Remove</button>}
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      {adding ? (
        <div className="p-3 rounded-xl border border-dashed border-gray-600">
          <h3 className="text-sm font-bold text-white mb-2">Add an office</h3>
          <OfficeForm submitLabel="Add office" busy={busy} onCancel={ws.offices.length ? () => setAdding(false) : undefined}
            onSubmit={async (v) => { if (await save(() => orgService.addOffice(id, v), 'Office added')) setAdding(false); }} />
        </div>
      ) : <button className={btnSecondary} onClick={() => setAdding(true)}>+ Add an office</button>}
      {view}
    </div>
  );
};

const COVERAGE_KINDS: Record<string, string> = { county: 'County', zip: 'ZIP code', state: 'Whole state', radius: 'Miles from an office' };
const PROJECT_OPTIONS: Record<string, string> = { boundary: 'Property lines', fence: 'Fence or addition', purchase: 'Buying or selling', build: 'Building or permit', flood: 'Flood / elevation certificate',
  split: 'Splitting land', dispute: 'Boundary disagreement', commercial: 'Commercial (ALTA)', topo: 'Topographic', construction: 'Construction staking' };
const covLabel = (c: any, offices: Office[]) => (c.kind === 'zip' ? `ZIP ${c.zip}` : c.kind === 'county' ? `${c.county} County, ${c.state}` : c.kind === 'state' ? `All of ${c.state}`
  : `${c.radiusMiles} mi from ${offices.find((o) => o.id === c.officeId)?.label || 'office'}`)
  + (c.kind !== 'radius' && c.officeId ? ` · ${offices.find((o) => o.id === c.officeId)?.label || 'office'}` : '') + (c.service ? ` · ${PROJECT_OPTIONS[c.service] || c.service} only` : '');
const AreasTab: React.FC<{ ws: Workspace; reload: () => Promise<void> }> = ({ ws, reload }) => {
  const initial = ((ws as any).coverage?.length ? (ws as any).coverage : ws.serviceAreas.map((a) => (a.county ? { kind: 'county', state: a.jurisdiction, county: a.county } : { kind: 'state', state: a.jurisdiction })));
  const [areas, setAreas] = useState<any[]>(initial);
  const [kind, setKind] = useState('county');
  const [st, setSt] = useState(ws.organization.address.state || '');
  const [val, setVal] = useState('');
  const [officeId, setOfficeId] = useState(ws.offices[0]?.id || '');
  const intake = (ws as any).intake || {};
  const [intakeStatus, setIntakeStatus] = useState(intake.status && intake.status !== 'unknown' ? intake.status : '');
  const [lead, setLead] = useState(intake.leadTimeDays ?? '');
  const [note, setNote] = useState(intake.note || '');
  const [accepting, setAccepting] = useState<string[]>(intake.acceptingProjects || []);
  const [service, setService] = useState('');
  const [covOffice, setCovOffice] = useState('');
  const [copy, setCopy] = useState({ from: ws.offices[0]?.id || '', to: ws.offices[1]?.id || '' });
  const [examples, setExamples] = useState<any[] | null>(null);
  const { busy, save, view } = useSaver(reload);
  const dirty = JSON.stringify(areas) !== JSON.stringify(initial);
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const extra = { ...(service ? { service } : {}), ...(kind !== 'radius' && covOffice ? { officeId: covOffice } : {}) };
    const entry = kind === 'zip' ? { kind, zip: val.trim(), state: st, ...extra } : kind === 'county' ? { kind, state: st, county: val.trim().replace(/\s+county$/i, ''), ...extra }
      : kind === 'radius' ? { kind, officeId, radiusMiles: Number(val), ...extra } : { kind, state: st, ...extra };
    setAreas([...areas, entry]); setVal('');
  };
  return (
    <div className="space-y-6">
      <section className="space-y-3" aria-labelledby="cov-h">
        <h3 id="cov-h" className="text-sm font-bold text-white">Service coverage</h3>
        <p className="text-xs text-gray-400">Homeowners find you by where their property is. List exactly where you take work; your office location alone is not used as coverage.</p>
        <form className="flex flex-wrap items-end gap-2" onSubmit={add}>
          <Field label="Type"><select className={inputCls} value={kind} onChange={(e) => { setKind(e.target.value); setVal(''); }}>{Object.entries(COVERAGE_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          {kind !== 'radius' && <Field label="State"><select className={inputCls} value={st} onChange={(e) => setSt(e.target.value)} required><option value="">—</option>{STATES.map((s) => <option key={s}>{s}</option>)}</select></Field>}
          {kind === 'county' && <Field label="County" className="flex-1 min-w-[10rem]"><input className={inputCls} required value={val} onChange={(e) => setVal(e.target.value)} placeholder="Maricopa" /></Field>}
          {kind === 'zip' && <Field label="ZIP"><input className={inputCls} required inputMode="numeric" pattern="\d{5}" maxLength={5} value={val} onChange={(e) => setVal(e.target.value)} /></Field>}
          {kind === 'radius' && <>
            <Field label="Office"><select className={inputCls} value={officeId} onChange={(e) => setOfficeId(e.target.value)} required>{ws.offices.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></Field>
            <Field label="Miles"><input className={inputCls} type="number" min={1} max={300} required value={val} onChange={(e) => setVal(e.target.value)} /></Field></>}
          {kind !== 'radius' && ws.offices.length > 1 && <Field label="Office (optional)"><select className={inputCls} value={covOffice} onChange={(e) => setCovOffice(e.target.value)}><option value="">Whole firm</option>{ws.offices.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></Field>}
          <Field label="Only for (optional)"><select className={inputCls} value={service} onChange={(e) => setService(e.target.value)}><option value="">All services</option>{Object.entries(PROJECT_OPTIONS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <button className={btnSecondary} disabled={kind === 'radius' && !ws.offices.length}>Add</button>
        </form>
        <p className="text-xs text-gray-400">Offices are where you work from; coverage is where you take projects; a job's reporting office and travel region are set on each job. They're stored separately.</p>
        {areas.length ? (
          <ul className="flex flex-wrap gap-2" aria-label="Coverage">{areas.map((a, i) => (
            <li key={i} className="inline-flex items-center gap-1 pl-3 pr-1 py-1 rounded-full bg-gray-800 text-sm text-white">{covLabel(a, ws.offices)}
              <button className="w-7 h-7 rounded-full hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-brand-accent outline-none" aria-label={`Remove ${covLabel(a, ws.offices)}`} onClick={() => setAreas(areas.filter((_, j) => j !== i))}>×</button></li>
          ))}</ul>
        ) : <p className="text-sm text-amber-200">No coverage listed: you appear under “Coverage not listed”, below firms that list the area.</p>}
        <div className="flex flex-wrap gap-2">
          <button className={btnPrimary} disabled={busy || !dirty} onClick={() => save(() => directoryV2.setCoverage(ws.organization.id, areas), 'Coverage saved')}>{busy ? 'Saving…' : 'Save coverage'}</button>
          <button className={btnSecondary} disabled={dirty} title={dirty ? 'Save first' : ''} onClick={() => orgService.coveragePreview(ws.organization.id).then((r) => setExamples(r.examples)).catch(() => setExamples([]))}>Preview example searches</button>
        </div>
        {examples && (examples.length ? (
          <ul className="text-xs space-y-0.5" aria-label="Example searches">{examples.map((e, i) => <li key={i} className={e.group === 'covered' ? 'text-emerald-300' : 'text-amber-200'}>
            A homeowner searching <b>{e.search}</b>{e.project && e.project !== "I'm not sure yet" ? ` for “${e.project}”` : ''} sees you under <b>{e.group === 'covered' ? 'Serve this property' : e.group}</b>: {e.label}</li>)}</ul>
        ) : <p className="text-xs text-gray-400">No saved coverage to preview yet.</p>)}
        {ws.offices.length > 1 && (
          <div className="flex flex-wrap items-end gap-2 pt-2 border-t border-gray-800">
            <Field label="Copy coverage from"><select className={inputCls} value={copy.from} onChange={(e) => setCopy({ ...copy, from: e.target.value })}>{ws.offices.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></Field>
            <Field label="to"><select className={inputCls} value={copy.to} onChange={(e) => setCopy({ ...copy, to: e.target.value })}>{ws.offices.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></Field>
            <button className={btnSecondary} disabled={busy || copy.from === copy.to} onClick={() => save(() => orgService.copyCoverage(ws.organization.id, copy.from, copy.to), 'Coverage copied')}>Copy</button>
          </div>
        )}
      </section>
      <form className="space-y-3 p-3 rounded-xl border border-gray-700" onSubmit={(e) => { e.preventDefault(); save(() => directoryV2.setIntake(ws.organization.id, { status: intakeStatus, leadTimeDays: lead === '' ? null : Number(lead), note, acceptingProjects: accepting }), 'Availability saved'); }}>
        <h3 className="text-sm font-bold text-white">Taking new work?</h3>
        <p className="text-xs text-gray-400">Shown with the date you last updated it. Update it when your backlog changes.{intake.updatedAt ? ` Last updated ${fmtDate(intake.updatedAt)}.` : ''}</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <Field label="Status"><select className={inputCls} required value={intakeStatus} onChange={(e) => setIntakeStatus(e.target.value)}><option value="">Choose…</option>
            <option value="accepting">Taking new projects</option><option value="limited">Limited availability</option><option value="waitlist">Waitlist</option><option value="not_accepting">Not taking new projects</option></select></Field>
          <Field label="Typical lead time (days)"><input className={inputCls} type="number" min={0} max={365} value={lead} onChange={(e) => setLead(e.target.value)} /></Field>
          <Field label="Note"><input className={inputCls} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Booking boundary surveys into March" /></Field>
        </div>
        <fieldset><legend className="text-xs font-semibold text-gray-300 mb-1">Work you're taking right now (leave all off for any)</legend>
          <div className="flex flex-wrap gap-2">{Object.entries(PROJECT_OPTIONS).map(([k, l]) => (
            <label key={k} className="flex items-center gap-1.5 text-xs text-gray-200"><input type="checkbox" className="accent-[#ff9900]" checked={accepting.includes(k)} onChange={(e) => setAccepting(e.target.checked ? [...accepting, k] : accepting.filter((x) => x !== k))} />{l}</label>))}</div>
        </fieldset>
        {(intake.leadTimeDays === null || intake.leadTimeDays === undefined) && intakeStatus !== 'not_accepting' && (
          <p className="text-xs text-brand-accent">Add your current wait time. It's shown to people searching your area.</p>
        )}
        {intake.stale && <p className="text-xs text-amber-300">Your availability is over 60 days old; homeowners see it marked as possibly out of date.</p>}
        <button className={btnSecondary} disabled={busy}>Save availability</button>
      </form>
      {view}
    </div>
  );
};

const TeamTab: React.FC<{ ws: Workspace; reload: () => Promise<void> }> = ({ ws, reload }) => {
  const { busy, save, view } = useSaver(reload);
  const canManageTeam = ws.access.caps.includes('team');
  return (
    <div className="space-y-5">
      {canManageTeam && (
        <section>
          <h3 className="text-sm font-bold text-white">Access requests</h3>
          {ws.team.accessRequests.length ? (
            <ul className="mt-2 space-y-2">
              {ws.team.accessRequests.map((r) => (
                <li key={r.id} className="p-3 rounded-xl bg-gray-900/60 border border-gray-700 flex flex-wrap items-center gap-3">
                  <img src={`https://images.websim.com/avatar/${r.username}`} alt="" className="w-8 h-8 rounded-full bg-gray-800" />
                  <div className="flex-1 min-w-0"><p className="text-white font-bold">@{r.username} <span className="text-xs text-gray-400 font-normal">wants {r.role} access</span></p>{r.message && <p className="text-xs text-gray-400 break-words">“{r.message}”</p>}</div>
                  <button className={btnPrimary} disabled={busy} onClick={() => save(() => orgService.decideAccess(ws.organization.id, r.id, 'approve'), `@${r.username} added`)}>Approve</button>
                  <button className={btnSecondary} disabled={busy} onClick={() => save(() => orgService.decideAccess(ws.organization.id, r.id, 'decline'), 'Request declined')}>Decline</button>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-gray-400 mt-1">No pending requests.</p>}
        </section>
      )}
      <section>
        <h3 className="text-sm font-bold text-white">Members</h3>
        {ws.team.members.length ? (
          <ul className="mt-2 divide-y divide-gray-800">
            {ws.team.members.map((m) => (
              <li key={m.userId} className="py-2 flex items-center gap-3">
                <img src={`https://images.websim.com/avatar/${m.username}`} alt="" className="w-8 h-8 rounded-full bg-gray-800" />
                <a href={`https://websim.com/@${m.username}`} target="_blank" rel="noopener noreferrer" className="text-white font-semibold hover:underline">@{m.username}</a>
                <StatusChip>{(ws as any).staff?.find((x: any) => x.userId === m.userId)?.roleLabel || m.role}</StatusChip>
                {canManageTeam && m.role !== 'owner' && <StaffEditor ws={ws} member={(ws as any).staff?.find((x: any) => x.userId === m.userId) || m} reload={reload} />}
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-gray-400 mt-1">No members yet.</p>}
      </section>
      {canManageTeam && <section aria-label="Invitations, seats and ownership"><Legacy firmId={ws.organization.id} section="team" goTo={() => {}} /></section>}
      <CrewSection firmId={ws.organization.id} canManage={canManageTeam} />
      {view}
    </div>
  );
};

const CredentialsTab: React.FC<{ ws: Workspace; reload: () => Promise<void> }> = ({ ws, reload }) => {
  const [st, setSt] = useState(ws.organization.address.state || '');
  const rule = useCredentialRule(st);
  const [kind, setKind] = useState<'firm' | 'individual'>('firm');
  const [identifier, setIdentifier] = useState('');
  const [holder, setHolder] = useState('');
  const { busy, save, view } = useSaver(reload);
  const firmKind = rule && rule.kind !== 'individual_license';
  const label = kind === 'firm' && firmKind ? rule!.label : `${st || 'State'} professional surveyor license`;
  return (
    <div className="space-y-5">
      <p className="text-sm text-gray-400">Managing this listing and holding a valid license are checked separately. Each credential below shows where it is checked and when it was last checked.</p>
      {ws.credentials.length ? (
        <ul className="space-y-2">
          {ws.credentials.map((c) => (
            <li key={c.id} className="p-3 rounded-xl bg-gray-900/60 border border-gray-700">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-bold text-white">{credentialKindLabel(c.kind)} · {c.jurisdiction} {c.identifier}</p>
                <StatusChip tone={credentialTone(c.status)}>{credentialStatusLabel(c.status)}</StatusChip>
              </div>
              <p className="text-xs text-gray-400 mt-1">
                Source: {c.sourceUrl ? <a className="underline" href={c.sourceUrl} target="_blank" rel="noopener noreferrer">{c.source}</a> : c.source}
                {' · '}{c.lastCheckedAt ? `Last checked ${fmtDate(c.lastCheckedAt)}` : 'Not checked yet'}{c.holderName ? ` · Holder: ${c.holderName}` : ''}
              </p>
              {c.note && <p className="text-xs text-gray-400 mt-1">{c.note}</p>}
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-gray-400">No credentials on file.</p>}
      <form className="p-3 rounded-xl border border-dashed border-gray-600 space-y-3" onSubmit={async (e) => {
        e.preventDefault();
        if (await save(() => orgService.addCredential(ws.organization.id, { jurisdiction: st, kind: kind === 'firm' && firmKind ? rule!.kind : 'individual_license', identifier, holderName: holder }), 'Credential added. It will be checked against the state board.')) { setIdentifier(''); setHolder(''); }
      }}>
        <h3 className="text-sm font-bold text-white">Add a credential</h3>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <Field label="Jurisdiction"><select className={inputCls} required value={st} onChange={(e) => setSt(e.target.value)}><option value="">—</option>{STATES.map((s) => <option key={s}>{s}</option>)}</select></Field>
          {firmKind && (
            <Field label="Type" className="sm:col-span-3">
              <select className={inputCls} value={kind} onChange={(e) => setKind(e.target.value as 'firm' | 'individual')}>
                <option value="firm">{rule!.label}</option><option value="individual">Individual surveyor license</option>
              </select>
            </Field>
          )}
          <Field label={label} className="sm:col-span-2" hint={kind === 'firm' && firmKind ? `Example: ${rule!.example}` : undefined}><input className={inputCls} required value={identifier} onChange={(e) => setIdentifier(e.target.value)} /></Field>
          <Field label="Holder name" className="sm:col-span-2"><input className={inputCls} value={holder} onChange={(e) => setHolder(e.target.value)} /></Field>
        </div>
        <button className={btnPrimary} disabled={busy}>{busy ? 'Adding…' : 'Add credential'}</button>
      </form>
      {view}
    </div>
  );
};

const JobsTab: React.FC<{ ws: Workspace; reload: () => Promise<void> }> = ({ ws, reload }) => {
  const canPublish = ws.access.caps.includes('jobs');
  const { busy, save, view } = useSaver(reload);
  const [f, setF] = useState({ title: '', location: [ws.organization.address.city, ws.organization.address.state].filter(Boolean).join(', '), employmentType: 'Full-time', salaryRange: '', description: '' });
  const bind = (k: keyof typeof f) => ({ value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value }) });
  return (
    <div className="space-y-5">
      {canPublish && <FirmJobs firmId={ws.organization.id} />}
      {canPublish && <JobStats firmId={ws.organization.id} />}
      {canPublish && ws.jobDrafts.length > 0 && <h3 className="text-sm font-bold text-white pt-2">Drafts prepared before approval</h3>}
      {!canPublish && <Notice>Drafts are saved privately. Publishing opens once your claim or listing is approved.</Notice>}
      {ws.jobDrafts.length ? (
        <ul className="space-y-2">
          {ws.jobDrafts.map((j) => (
            <li key={j.id} className="p-3 rounded-xl bg-gray-900/60 border border-gray-700 flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-0"><p className="font-bold text-white">{j.title}</p><p className="text-xs text-gray-400">{[j.location, j.employmentType].filter(Boolean).join(' · ')} · Draft saved {fmtDate(j.updatedAt)}</p></div>
              {canPublish && <button className={btnPrimary} disabled={busy} onClick={() => save(() => orgService.publishJobDraft(j.id), 'Job published to the board')}>Publish</button>}
              {(j.mine || canPublish) && <button className={btnDanger} disabled={busy} onClick={() => { if (confirm('Delete this draft?')) save(() => orgService.deleteJobDraft(j.id), 'Draft deleted'); }}>Delete</button>}
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-gray-400">No job drafts yet. Draft your first job below.</p>}
      <form className="p-3 rounded-xl border border-dashed border-gray-600 space-y-3" onSubmit={async (e) => {
        e.preventDefault();
        if (await save(() => orgService.addJobDraft(ws.organization.id, f), 'Draft saved')) setF({ ...f, title: '', description: '', salaryRange: '' });
      }}>
        <h3 className="text-sm font-bold text-white">{canPublish ? 'Quick draft' : ws.jobDrafts.length ? 'New job draft' : 'Draft your first job'}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Job title" className="sm:col-span-2"><input className={inputCls} required placeholder="Party Chief" {...bind('title')} /></Field>
          <Field label="Location"><input className={inputCls} required {...bind('location')} /></Field>
          <Field label="Type"><select className={inputCls} {...bind('employmentType')}>{['Full-time', 'Part-time', 'Contract', 'Temporary', 'Internship'].map((t) => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Pay range (optional)" className="sm:col-span-2"><input className={inputCls} placeholder="$60,000 – $75,000" {...bind('salaryRange')} /></Field>
          <Field label="Description" className="sm:col-span-2" hint="Required before publishing."><textarea className={`${inputCls} min-h-[120px]`} {...bind('description')} /></Field>
        </div>
        <button className={btnPrimary} disabled={busy}>{busy ? 'Saving…' : 'Save draft'}</button>
      </form>
      {view}
    </div>
  );
};

const ACTIONS: Record<string, [string, string][]> = {
  draft: [['publish', 'Publish']], active: [['pause', 'Pause'], ['renew', 'Renew'], ['fill', 'Mark filled'], ['close', 'Close']],
  paused: [['resume', 'Resume'], ['renew', 'Renew'], ['close', 'Close']], pending_owner: [['close', 'Close']],
};
const FirmJobs: React.FC<{ firmId: string }> = ({ firmId }) => {
  const [jobs, setJobs] = useState<any[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const load = useCallback(() => { setError(''); jobsV2.orgJobs(firmId).then((r) => setJobs(r.jobs)).catch((e) => setError(e.message)); }, [firmId]);
  useEffect(load, [load]);
  const act = async (id: string, action: string, label: string) => {
    if ((action === 'close' || action === 'fill') && !confirm(`${label}? The job leaves the board.`)) return;
    setBusy(id); setMsg(null);
    try { await jobsV2.transition(id, action); setMsg({ tone: 'success', text: `${label}: done.` }); load(); }
    catch (e: any) { setMsg({ tone: 'error', text: e.details?.problems ? `${e.message} Open the job to fix it.` : e.message }); }
    finally { setBusy(null); }
  };
  return (
    <section aria-labelledby="firm-jobs" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 id="firm-jobs" className="text-sm font-bold text-white flex-1">Jobs</h3>
        <Link to={`/post-job?firm=${encodeURIComponent(firmId)}`} className={btnPrimary}>Post a job</Link>
      </div>
      {msg && <div aria-live="polite"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      {error ? <Notice tone="error">Could not load jobs: {error} <button className="underline font-bold" onClick={load}>Retry</button></Notice>
        : !jobs ? <LoadingBlock label="Loading jobs" />
        : !jobs.length ? <p className="text-sm text-gray-400">No jobs yet. Post your first job: it appears on the Jobs board and your company profile.</p>
        : (
          <ul className="space-y-2">
            {jobs.map((j) => (
              <li key={j.id} className="p-3 rounded-xl bg-gray-900/60 border border-gray-700">
                <div className="flex flex-wrap items-center gap-2">
                  <Link to={`/post-job?firm=${encodeURIComponent(firmId)}&job=${encodeURIComponent(j.id)}`} className="font-bold text-white hover:underline flex-1 min-w-0 truncate">{j.title}</Link>
                  {j.imported && <StatusChip>Imported</StatusChip>}
                  <StatusChip tone={j.status === 'active' && !j.expired ? 'good' : ['draft', 'paused', 'pending_owner'].includes(j.status) || j.expired ? 'warn' : 'neutral'}>{j.expired ? 'expired' : j.status.replace('_', ' ')}</StatusChip>
                </div>
                <p className="text-xs text-gray-400 mt-1">{[j.location, `${j.applicants} applicant${j.applicants === 1 ? '' : 's'}`, j.expiresAt && j.status === 'active' ? `${j.expired ? 'expired' : 'listed until'} ${fmtDate(j.expiresAt)}` : '', `updated ${fmtDate(j.updatedAt)}`].filter(Boolean).join(' · ')}</p>
                {j.problems?.length > 0 && <p className="text-xs text-amber-200 mt-1">To publish: {j.problems.join(' ')}</p>}
                <div className="mt-2 flex flex-wrap gap-2">
                  {!j.imported && <Link to={`/post-job?firm=${encodeURIComponent(firmId)}&job=${encodeURIComponent(j.id)}`} className={btnSecondary}>Edit / preview</Link>}
                  {(j.imported ? [['close', 'Close']] : ACTIONS[j.status] || []).map(([a, l]) => (
                    <button key={a} className={a === 'close' ? btnDanger : a === 'publish' || a === 'resume' ? btnPrimary : btnSecondary} disabled={busy === j.id} onClick={() => act(j.id, a, l)}>{l}</button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
};

const SOURCE_LABELS: Record<string, string> = { alert: 'Job alert', www: 'Website', board: 'Jobs board', search: 'Search', email: 'Email', share: 'Shared link', google: 'Google', other: 'Other' };
// Per-job funnel for the last 30 days; hidden when this member can't see job stats.
const JobStats: React.FC<{ firmId: string }> = ({ firmId }) => {
  const [jobs, setJobs] = useState<any[] | null>(null);
  useEffect(() => {
    let live = true;
    api<{ jobs: any[] }>(`/api/org/${encodeURIComponent(firmId)}/job-stats?days=30`).then((r) => live && setJobs(r.jobs || [])).catch(() => live && setJobs([]));
    return () => { live = false; };
  }, [firmId]);
  if (!jobs?.length) return null;
  const top = (s: Record<string, number> = {}) => { const e = Object.entries(s).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])[0]; return e ? SOURCE_LABELS[e[0]] || e[0] : '—'; };
  return (
    <section aria-labelledby="job-stats-h" className="space-y-2">
      <h3 id="job-stats-h" className="text-sm font-bold text-white">Last 30 days</h3>
      <div className="overflow-x-auto rounded-xl border border-gray-700">
        <table className="w-full text-sm">
          <thead className="bg-gray-900/80 text-xs text-gray-400 text-left">
            <tr><th className="p-2">Job</th><th className="p-2 text-right">Views</th><th className="p-2 text-right">Apply clicks</th><th className="p-2 text-right">Applications</th><th className="p-2 text-right">Advanced</th><th className="p-2">Top source</th></tr>
          </thead>
          <tbody className="divide-y divide-gray-800">{jobs.map((j) => (
            <tr key={j.id} className="text-gray-100">
              <td className="p-2 font-bold text-white max-w-[14rem] truncate">{j.title}</td>
              <td className="p-2 text-right tabular-nums">{j.views || 0}</td>
              <td className="p-2 text-right tabular-nums">{j.applyOpened || 0}</td>
              <td className="p-2 text-right tabular-nums">{j.applications || 0}</td>
              <td className="p-2 text-right tabular-nums">{j.advanced || 0}</td>
              <td className="p-2 text-xs text-gray-300">{top(j.sources)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </section>
  );
};

const STAFF_OPTIONS: [string, string][] = [['manager', 'Manager'], ['recruiter', 'Recruiter (all offices)'], ['branch_recruiter', 'Branch recruiter'], ['quote_handler', 'Quote handler'], ['moderator', 'Moderator']];
const StaffEditor: React.FC<{ ws: Workspace; member: any; reload: () => Promise<void> }> = ({ ws, member, reload }) => {
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState(member.role || 'recruiter');
  const [offices, setOffices] = useState<string[]>(member.officeIds || []);
  const { busy, save, view } = useSaver(reload);
  if (!open) return <button className="ml-auto text-xs underline text-brand-accent" onClick={() => setOpen(true)}>Role &amp; offices</button>;
  return (
    <div className="w-full mt-2 p-3 rounded-lg border border-gray-700 space-y-2">
      <Field label="Role"><select className={inputCls} value={role} onChange={(e) => setRole(e.target.value)}>{STAFF_OPTIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
      <fieldset><legend className="text-xs font-semibold text-gray-300 mb-1">Offices {role === 'branch_recruiter' ? '(at least one)' : '(none = all offices)'}</legend>
        <div className="flex flex-wrap gap-3">{ws.offices.map((o) => <label key={o.id} className="flex items-center gap-1.5 text-sm text-gray-200"><input type="checkbox" className="accent-[#ff9900]" checked={offices.includes(o.id)} onChange={(e) => setOffices(e.target.checked ? [...offices, o.id] : offices.filter((x) => x !== o.id))} />{o.label}</label>)}</div>
      </fieldset>
      <p className="text-xs text-gray-400">{({ manager: 'Edits the profile, offices, coverage, jobs, applicants and quote requests.', recruiter: 'Posts jobs and reviews applicants.', branch_recruiter: 'Posts jobs and reviews applicants for the chosen offices only.', quote_handler: 'Reads and answers quote requests (only the chosen offices, if any).', moderator: 'Edits the profile and answers reviews.' } as Record<string, string>)[role]}</p>
      <div className="flex gap-2"><button className={btnPrimary} disabled={busy} onClick={async () => { if (await save(() => orgService.setStaff(ws.organization.id, member.userId, { role, officeIds: offices }), 'Role saved')) setOpen(false); }}>Save</button>
        <button className={btnSecondary} onClick={() => setOpen(false)}>Cancel</button></div>
      {view}
    </div>
  );
};

