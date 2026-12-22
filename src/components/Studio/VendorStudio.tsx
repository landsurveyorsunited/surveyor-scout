/** Vendor Studio: Home · Products · Storefront · Inquiries · Promotions · Insights · Team · Plan. */
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { StudioShell, PlanTab, ProfileForm, Stat, type StudioProps } from './StudioShell.tsx';
import { btnSecondary, inputCls, Field, Notice, fmtDate } from '../Org/ui.tsx';
import { studioApi, type StudioOverview } from './studioApi.ts';
import { vendorApi, type Product } from './vendor/vendorApi.ts';
import { ProductsTab } from './vendor/ProductsTab.tsx';
import { InquiriesTab, InsightsTab, TeamTab } from './vendor/InquiriesTab.tsx';
import { PromotionsTab } from './vendor/PromotionsTab.tsx';

const VENDOR_TYPES = ['Manufacturer', 'Authorized dealer', 'Reseller of used equipment', 'Software company', 'Service provider (calibration, repair, training)'];

export const VendorStudio: React.FC<StudioProps> = ({ ov, reload, tab, setTab }) => {
  const canOwn = ov.org.role === 'owner' || ov.org.role === 'admin';
  const tabs = [
    { id: 'home', label: 'Home' }, { id: 'products', label: 'Products' }, { id: 'storefront', label: 'Storefront' },
    { id: 'inquiries', label: 'Inquiries', count: ov.home?.newInquiries || 0 }, { id: 'promotions', label: 'Promotions' },
    { id: 'insights', label: 'Insights' }, { id: 'team', label: 'Team' }, { id: 'plan', label: 'Plan' },
  ];
  const active = tabs.some((t) => t.id === tab) ? tab! : 'home';
  const checkout = new URLSearchParams(window.location.search).has('checkout');
  return (
    <StudioShell ov={ov} tabs={tabs} active={active} setTab={setTab} publicPath={`/vendors/${encodeURIComponent(ov.org.slug)}`}>
      {active === 'home' && <Home ov={ov} go={setTab} />}
      {active === 'products' && <ProductsTab orgId={ov.org.id} canOwn={canOwn} onChange={reload} />}
      {active === 'storefront' && <Storefront ov={ov} reload={reload} />}
      {active === 'inquiries' && <InquiriesTab orgId={ov.org.id} onChange={reload} />}
      {active === 'promotions' && <PromotionsTab ov={ov} reload={reload} />}
      {active === 'insights' && <InsightsTab orgId={ov.org.id} />}
      {active === 'team' && <TeamTab orgId={ov.org.id} canOwn={canOwn} />}
      {active === 'plan' && <PlanTab ov={ov} checkoutSeen={checkout} />}
    </StudioShell>
  );
};

const Home: React.FC<{ ov: StudioOverview; go: (t: string) => void }> = ({ ov, go }) => {
  const h = ov.home || {}, w = h.week || {};
  const [products, setProducts] = useState<Product[]>([]);
  useEffect(() => { vendorApi.products(ov.org.id).then((r) => setProducts(r.products)).catch(() => {}); }, [ov.org.id]);
  const soon = Date.now() + 7 * 864e5;
  const ending = products.filter((p) => p.status === 'active' && p.deal?.endsAt && Date.parse(p.deal.endsAt) <= soon);
  const noPhoto = products.filter((p) => p.status === 'active' && !p.photos.length).length;
  const todo: [string, string][] = [
    ...(h.newInquiries ? [[`Answer ${h.newInquiries} new inquir${h.newInquiries === 1 ? 'y' : 'ies'}`, 'inquiries'] as [string, string]] : []),
    ...(!h.liveProducts ? [['Add your first product, or upload a spreadsheet', 'products'] as [string, string]] : []),
    ...(noPhoto ? [[`Add photos to ${noPhoto} live product${noPhoto === 1 ? '' : 's'}`, 'products'] as [string, string]] : []),
    ...(!ov.org.locations.length ? [['Add your store or service locations so nearby surveyors find you', 'storefront'] as [string, string]] : []),
    ...(!ov.org.about || !ov.org.logoUrl ? [['Finish your storefront: logo and about', 'storefront'] as [string, string]] : []),
    ...ending.map((p) => [`Deal on "${p.title}" ends ${fmtDate(p.deal!.endsAt)}`, 'promotions'] as [string, string]),
  ];
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Live products" value={`${h.liveProducts || 0} / ${h.productLimit ?? ov.limits.products}`} hint={h.drafts ? `${h.drafts} drafts` : undefined} onClick={() => go('products')} />
        <Stat label="New inquiries" value={h.newInquiries || 0} onClick={() => go('inquiries')} />
        <Stat label="Views this week" value={w.views || 0} onClick={() => go('insights')} />
        <Stat label="Store clicks this week" value={w.clicks || 0} hint={`${w.saves || 0} saves`} onClick={() => go('insights')} />
      </div>
      <section>
        <h3 className="text-sm font-bold text-white mb-2">Do next</h3>
        {!todo.length ? <p className="text-sm text-gray-400">You're all caught up.</p> : (
          <ul className="space-y-1.5">{todo.map(([text, t], i) => (
            <li key={i}><button type="button" onClick={() => go(t)} className="text-left text-sm text-gray-200 hover:text-brand-accent">→ {text}</button></li>
          ))}</ul>
        )}
      </section>
    </div>
  );
};

const Storefront: React.FC<{ ov: StudioOverview; reload: () => Promise<void> }> = ({ ov, reload }) => {
  const o = ov.org, canOwn = o.role === 'owner' || o.role === 'admin';
  const [locs, setLocs] = useState(() => o.locations.map((l) => `${l.city}, ${l.state}`).join('\n'));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error' | 'warn'; text: string } | null>(null);
  const saveLocs = async () => {
    setBusy(true); setMsg(null);
    try {
      const lines = locs.split('\n').map((x) => x.trim()).filter(Boolean);
      const r = await studioApi.saveProfile(o.id, { locations: lines });
      await reload();
      const missed = lines.length - r.org.locations.length, unplaced = r.org.locations.filter((l) => l.lat == null).length;
      setMsg(missed || unplaced ? { tone: 'warn', text: `${missed ? `${missed} line${missed === 1 ? ' was' : 's were'} not "City, ST" and skipped. ` : ''}${unplaced ? `${unplaced} could not be placed on the map.` : ''}` } : { tone: 'success', text: 'Saved.' });
    } catch (e: any) { setMsg({ tone: 'error', text: e.message }); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap gap-2 text-xs">
        {o.badges.verified ? <span className="px-2 py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-bold">✓ Verified vendor</span>
          : <span className="px-2 py-1 rounded-full bg-gray-800 text-gray-400">Not verified yet</span>}
        {!!o.badges.authorizedDealer?.length && <span className="px-2 py-1 rounded-full bg-sky-500/20 text-sky-200 font-bold">Authorized dealer: {o.badges.authorizedDealer.join(', ')}</span>}
        <Link to={`/vendors/${encodeURIComponent(o.slug)}`} className="ml-auto text-brand-accent hover:underline">View your storefront</Link>
      </div>
      <ProfileForm ov={ov} reload={reload} extra={(v, set) => (
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="You are a"><select className={inputCls} value={v.vendorType || ''} onChange={(e) => set('vendorType', e.target.value)}>
            <option value="">Choose…</option>{VENDOR_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Ships to / serves"><input className={inputCls} value={v.shipsTo || ''} onChange={(e) => set('shipsTo', e.target.value)} placeholder="Nationwide, or a list of states" /></Field>
          <Field label="What you sell" hint="Separate with commas"><input className={inputCls} value={v.categories || ''} onChange={(e) => set('categories', e.target.value)} placeholder="GNSS / GPS, Total stations, Calibration" /></Field>
          <Field label="Brands you carry" hint="Separate with commas"><input className={inputCls} value={v.brands || ''} onChange={(e) => set('brands', e.target.value)} placeholder="Trimble, Leica, Topcon" /></Field>
        </div>
      )} />
      <section className="space-y-2 max-w-2xl">
        <h3 className="text-sm font-bold text-white">Store and service locations</h3>
        <p className="text-xs text-gray-400">One per line as "City, ST" (up to 10). Surveyors using "Near me" in the Marketplace find your products from any of these.</p>
        <textarea rows={4} className={`${inputCls} h-auto`} value={locs} disabled={!canOwn} onChange={(e) => setLocs(e.target.value)} placeholder={'Austin, TX\nDenver, CO'} aria-label="Locations" />
        {canOwn && <button className={btnSecondary} disabled={busy} onClick={saveLocs}>{busy ? 'Saving…' : 'Save locations'}</button>}
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      </section>
      {!o.badges.verified && <p className="text-xs text-gray-400">"Verified vendor" and "Authorized dealer" badges are added by Surveyor Scout after we check your business. Send proof of dealer status to support.</p>}
    </div>
  );
};
