/** Layout and tabs shared by the Recruiter and Vendor Studios, plus their Plan and Profile tabs. */
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { btnPrimary, btnSecondary, inputCls, Field, Notice, StatusChip, fmtDate } from '../Org/ui.tsx';
import { studioApi, STUDIO_LABEL, money, type PartnerOrg, type StudioOverview } from './studioApi.ts';
import { US_STATES } from '../../utils/usStates.ts';

export interface StudioTab { id: string; label: string; count?: number }
export interface StudioProps { ov: StudioOverview; reload: () => Promise<void>; tab: string | null; setTab: (t: string) => void; onSignIn?: () => void }

export const StudioShell: React.FC<{ ov: StudioOverview; tabs: StudioTab[]; active: string; setTab: (t: string) => void; publicPath?: string; children: React.ReactNode }> = ({ ov, tabs, active, setTab, publicPath, children }) => {
  const o = ov.org;
  const onKey = (e: React.KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.id === active);
    const next = e.key === 'ArrowRight' ? tabs[(i + 1) % tabs.length] : e.key === 'ArrowLeft' ? tabs[(i - 1 + tabs.length) % tabs.length] : null;
    if (next) { e.preventDefault(); setTab(next.id); document.getElementById(`studio-tab-${next.id}`)?.focus(); }
  };
  return (
    <div>
      <div className="flex flex-wrap items-start gap-3">
        {o.logoUrl && <img src={o.logoUrl} alt="" className="w-12 h-12 rounded-lg object-cover bg-white/5" />}
        <div className="flex-1 min-w-0">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-[#e8c766]">{STUDIO_LABEL[o.kind]}</p>
          <h1 className="text-2xl font-black text-white break-words">{o.name}</h1>
          <p className="text-sm text-gray-400">
            {[o.city, o.state].filter(Boolean).join(', ')}{o.city || o.state ? ' · ' : ''}<span className="capitalize">{o.role === 'admin' ? 'Admin view' : o.role}</span>
            {' · '}{ov.limits.paid ? <span className="capitalize">{o.plan} plan</span> : 'Free beta'}
          </p>
        </div>
        {publicPath && <Link to={publicPath} className={btnSecondary}>View public page</Link>}
      </div>
      {o.status === 'suspended' && <div className="mt-4"><Notice tone="error">This studio is suspended. Contact Surveyor Scout support.</Notice></div>}
      <div role="tablist" aria-label={STUDIO_LABEL[o.kind]} className="mt-5 flex gap-1 overflow-x-auto border-b border-gray-700" onKeyDown={onKey}>
        {tabs.map((t) => (
          <button key={t.id} id={`studio-tab-${t.id}`} role="tab" aria-selected={active === t.id} aria-controls={`studio-panel-${t.id}`} tabIndex={active === t.id ? 0 : -1}
            onClick={() => setTab(t.id)}
            className={`shrink-0 px-3 py-2 text-sm font-bold border-b-2 -mb-px focus-visible:ring-2 focus-visible:ring-brand-accent outline-none ${active === t.id ? 'border-brand-accent text-white' : 'border-transparent text-gray-400 hover:text-white'}`}>
            {t.label}{t.count ? <span className="ml-1 text-xs font-black text-black bg-brand-accent rounded-full px-1.5 tabular-nums">{t.count}</span> : null}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`studio-panel-${active}`} aria-labelledby={`studio-tab-${active}`} className="pt-5">{children}</div>
    </div>
  );
};

/** Small number tile for studio home pages. */
export const Stat: React.FC<{ label: string; value: React.ReactNode; onClick?: () => void; hint?: string }> = ({ label, value, onClick, hint }) => {
  const body = (<><span className="block text-2xl font-black text-white tabular-nums">{value}</span><span className="block text-xs text-gray-400">{label}</span>{hint && <span className="block text-xs text-gray-400 mt-0.5">{hint}</span>}</>);
  return onClick
    ? <button type="button" onClick={onClick} className="text-left rounded-xl border border-gray-700 bg-gray-900/60 p-3 hover:border-brand-accent/60 focus-visible:ring-2 focus-visible:ring-brand-accent outline-none">{body}</button>
    : <div className="rounded-xl border border-gray-700 bg-gray-900/60 p-3">{body}</div>;
};

/** Free beta limits now; paid plans appear once an admin sets a price and Stripe is connected. */
export const PlanTab: React.FC<{ ov: StudioOverview; checkoutSeen?: boolean }> = ({ ov, checkoutSeen }) => {
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const o = ov.org, s = ov.program.settings, canChange = o.role === 'owner' || o.role === 'admin';
  const go = async (fn: () => Promise<{ url: string }>, key: string) => {
    setBusy(key); setErr('');
    try { window.location.href = (await fn()).url; } catch (e: any) { setErr(e.message); setBusy(''); }
  };
  const rows: [string, React.ReactNode, React.ReactNode][] = o.kind === 'recruiter'
    ? [['Live jobs', s.liveJobs, s.proLiveJobs], ['First messages to surveyors, per week', s.firstMessagesPerWeek, s.proMessagesPerWeek]]
    : [['Live products', s.products, s.proProducts], ['Sponsored products (Featured plan)', '—', s.sponsoredSlots]];
  return (
    <div className="space-y-4 max-w-2xl">
      {checkoutSeen && <Notice tone="success">Thanks. Your plan updates as soon as the payment is confirmed (usually within a minute).</Notice>}
      <div className="rounded-xl border border-gray-700 p-4">
        <p className="text-sm text-gray-300">Current plan</p>
        <p className="text-xl font-black text-white capitalize">{ov.limits.paid ? o.plan : 'Free beta'} {o.planStatus === 'past_due' && <StatusChip tone="warn">Payment due</StatusChip>}</p>
        {o.planPeriodEnd && ov.limits.paid && <p className="text-xs text-gray-400">Renews {fmtDate(o.planPeriodEnd)}</p>}
        <table className="w-full text-sm mt-3">
          <thead><tr className="text-left text-gray-400 text-xs"><th className="font-semibold py-1">Limit</th><th className="font-semibold">Beta</th><th className="font-semibold">Paid</th></tr></thead>
          <tbody>{rows.map(([l, b, p]) => <tr key={l} className="border-t border-gray-800"><td className="py-1.5 text-gray-200">{l}</td><td className="tabular-nums">{b}</td><td className="tabular-nums">{p}</td></tr>)}</tbody>
        </table>
      </div>
      {!ov.billing.enabled ? (
        <Notice>Paid plans aren't on sale yet. The free beta stays on until they are, and we'll tell you before anything changes.</Notice>
      ) : canChange && (
        <div className="flex flex-wrap gap-2">
          {!ov.limits.paid && <button className={btnPrimary} disabled={!!busy} onClick={() => go(() => studioApi.checkout(o.id, 'pro'), 'pro')}>{busy === 'pro' ? 'Opening…' : `Upgrade to Pro · ${money(ov.billing.priceCents)}/mo`}</button>}
          {o.kind === 'vendor' && ov.billing.featuredPriceCents > 0 && o.plan !== 'featured' && (
            <button className={btnSecondary} disabled={!!busy} onClick={() => go(() => studioApi.checkout(o.id, 'featured'), 'featured')}>{busy === 'featured' ? 'Opening…' : `Featured · ${money(ov.billing.featuredPriceCents)}/mo`}</button>
          )}
          {ov.billing.hasCustomer && <button className={btnSecondary} disabled={!!busy} onClick={() => go(() => studioApi.billingPortal(o.id), 'portal')}>Manage billing</button>}
        </div>
      )}
      {err && <Notice tone="error">{err}</Notice>}
    </div>
  );
};

/** Name, logo, contact and location fields both studios share; `extra` adds the kind's own fields. */
export const ProfileForm: React.FC<{ ov: StudioOverview; reload: () => Promise<void>; extra?: (v: Record<string, any>, set: (k: string, val: any) => void) => React.ReactNode }> = ({ ov, reload, extra }) => {
  const o = ov.org;
  const [v, setV] = useState<Record<string, any>>(() => ({ ...o, regions: o.regions.join(', '), specialties: o.specialties.join(', '), categories: o.categories.join(', '), brands: o.brands.join(', ') }));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const set = (k: string, val: any) => setV((x) => ({ ...x, [k]: val }));
  const canEdit = o.role === 'owner' || o.role === 'admin';
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      const keys = ['name', 'about', 'website', 'email', 'phone', 'city', 'state', 'logoUrl', 'linkedin', 'recruiterType', 'vendorType', 'shipsTo', 'regions', 'specialties', 'categories', 'brands'];
      await studioApi.saveProfile(o.id, Object.fromEntries(keys.filter((k) => v[k] !== undefined).map((k) => [k, v[k]])));
      await reload(); setMsg({ tone: 'success', text: 'Saved.' });
    } catch (x: any) { setMsg({ tone: 'error', text: x.message }); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={save} className="space-y-3 max-w-2xl">
      {!canEdit && <Notice>Only the owner can edit the profile.</Notice>}
      <fieldset disabled={!canEdit} className="space-y-3">
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Name"><input className={inputCls} value={v.name || ''} onChange={(e) => set('name', e.target.value)} required minLength={2} /></Field>
          <Field label="Logo image address" hint="A link to a square image (https://…)"><input className={inputCls} value={v.logoUrl || ''} onChange={(e) => set('logoUrl', e.target.value)} /></Field>
          <Field label="Website"><input className={inputCls} value={v.website || ''} onChange={(e) => set('website', e.target.value)} placeholder="https://" /></Field>
          <Field label="Public email"><input type="email" className={inputCls} value={v.email || ''} onChange={(e) => set('email', e.target.value)} /></Field>
          <Field label="Phone"><input type="tel" className={inputCls} value={v.phone || ''} onChange={(e) => set('phone', e.target.value)} /></Field>
          <div className="grid grid-cols-[1fr_7rem] gap-2">
            <Field label="City"><input className={inputCls} value={v.city || ''} onChange={(e) => set('city', e.target.value)} /></Field>
            <Field label="State"><select className={inputCls} value={v.state || ''} onChange={(e) => set('state', e.target.value)}>
              <option value="">—</option>{US_STATES.map((s) => <option key={s.abbr} value={s.abbr}>{s.abbr}</option>)}</select></Field>
          </div>
        </div>
        <Field label="About"><textarea rows={4} className={`${inputCls} h-auto`} value={v.about || ''} onChange={(e) => set('about', e.target.value)} /></Field>
        {extra?.(v, set)}
      </fieldset>
      {canEdit && <button className={btnPrimary} disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button>}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
    </form>
  );
};

export type { PartnerOrg };
