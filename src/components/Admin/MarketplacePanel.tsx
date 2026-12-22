import React, { useEffect, useState } from 'react';
import { api } from '../../services/api.ts';
import { AdminPanel } from '../AdminDashboard.tsx';
import { useToast } from '../Toast.tsx';
import { FeedHealthSection } from './FeedHealthSection.tsx';

interface MarketSettings {
  campaignId: string; customId: string; defaultCampaignId: string; updatedAt: string | null;
  feeds: number; ebayFeeds: number; sample: string;
}

const input = 'w-full h-10 px-3 rounded-lg bg-gray-900 border border-gray-700 text-sm text-white placeholder-gray-500 focus:border-brand-accent outline-none tabular-nums';
const btn = 'h-9 px-3 rounded-lg text-xs font-bold disabled:opacity-50';

interface EbayApi { configured: boolean; appId: string; certIdHint: string; updatedAt: string | null; callsToday: number; dailyBudget: number; described: number }

/** eBay developer keys for full item descriptions (Browse API). */
const EbayApiSection: React.FC = () => {
  const { showToast } = useToast();
  const [e, setE] = useState<EbayApi | null>(null);
  const [appId, setAppId] = useState('');
  const [certId, setCertId] = useState('');
  const [busy, setBusy] = useState(false);
  const load = (v: EbayApi) => { setE(v); setAppId(v.appId); setCertId(''); };
  useEffect(() => { api<EbayApi>('/api/admin/ebay').then(load).catch((x) => showToast(x.message, 'error')); }, [showToast]);
  const save = async (body: { appId: string; certId: string }) => {
    setBusy(true);
    try { load(await api<EbayApi>('/api/admin/ebay', { method: 'PUT', body })); showToast(body.appId ? 'eBay connected. Item pages now show full descriptions.' : 'eBay keys removed.', 'success'); }
    catch (x: any) { showToast(x.message, 'error'); } finally { setBusy(false); }
  };
  if (!e) return null;
  return (
    <section className="space-y-3 max-w-xl mt-8 pt-6 border-t border-gray-800">
      <h4 className="text-sm font-bold text-gray-200 flex items-center gap-2">
        eBay item descriptions
        <span className={`text-xs font-black px-2 py-0.5 rounded-full ${e.configured ? 'bg-emerald-500/15 text-emerald-300' : 'bg-gray-800 text-gray-400'}`}>{e.configured ? 'CONNECTED' : 'OFF'}</span>
      </h4>
      <p className="text-xs text-gray-400">
        Create a free keyset at developer.ebay.com (Production → Application Keys) and paste the App ID and Cert ID. Each eBay item page then shows the full description, item specifics and all photos, fetched once and refreshed weekly.
      </p>
      <form className="space-y-2" onSubmit={(ev) => { ev.preventDefault(); save({ appId: appId.trim(), certId: certId.trim() }); }}>
        <label className="block"><span className="text-xs font-semibold text-gray-400">App ID (Client ID)</span>
          <input className={input} value={appId} onChange={(ev) => setAppId(ev.target.value.trim())} spellCheck={false} autoComplete="off" placeholder="YourName-App-PRD-…" /></label>
        <label className="block"><span className="text-xs font-semibold text-gray-400">Cert ID (Client Secret){e.certIdHint && ` — saved ${e.certIdHint}`}</span>
          <input className={input} type="password" value={certId} onChange={(ev) => setCertId(ev.target.value.trim())} spellCheck={false} autoComplete="off" placeholder={e.certIdHint ? 'Leave empty to keep the saved one' : 'PRD-…'} /></label>
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy || !appId || (!certId && !e.certIdHint)} className={`${btn} bg-brand-accent text-black`}>{busy ? 'Checking…' : 'Save and test'}</button>
          {e.configured && <button type="button" disabled={busy} onClick={() => save({ appId: '', certId: '' })} className={`${btn} bg-gray-700 text-white`}>Disconnect</button>}
        </div>
      </form>
      {e.configured && <p className="text-xs text-gray-400 tabular-nums">{e.described.toLocaleString()} items described · {e.callsToday.toLocaleString()} of {e.dailyBudget.toLocaleString()} eBay calls used today</p>}
    </section>
  );
};

export const MarketplacePanel: React.FC = () => {
  const { showToast } = useToast();
  const [s, setS] = useState<MarketSettings | null>(null);
  const [campaignId, setCampaignId] = useState('');
  const [customId, setCustomId] = useState('');
  const [busy, setBusy] = useState(false);

  const load = (v: MarketSettings) => { setS(v); setCampaignId(v.campaignId); setCustomId(v.customId); };
  useEffect(() => {
    api<MarketSettings>('/api/admin/market').then(load).catch((e) => showToast(e.message || 'Could not load settings.', 'error'));
  }, [showToast]);

  const save = async (body: { campaignId: string; customId: string }) => {
    setBusy(true);
    try {
      load(await api<MarketSettings>('/api/admin/market', { method: 'PUT', body }));
      showToast(`Campaign ID ${body.campaignId} now applies to all ${s?.ebayFeeds} eBay feeds.`, 'success');
    } catch (e: any) { showToast(e.message, 'error'); } finally { setBusy(false); }
  };

  if (!s) return <AdminPanel title="Marketplace"><p className="text-sm text-gray-400" role="status">Loading…</p></AdminPanel>;

  const valid = /^\d{10}$/.test(campaignId.trim());
  const dirty = campaignId.trim() !== s.campaignId || customId.trim() !== s.customId;

  return (
    <AdminPanel title="Marketplace">
      <section className="space-y-3 max-w-xl">
        <h4 className="text-sm font-bold text-gray-200">eBay Partner Network campaign</h4>
        <p className="text-xs text-gray-400">
          Every eBay link in all {s.ebayFeeds} eBay feeds ({s.feeds} feeds total) gets this campaign ID when the marketplace is shown. Changes take effect within a couple of minutes, with no feed edits needed.
        </p>
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (valid && dirty) save({ campaignId: campaignId.trim(), customId: customId.trim() }); }}>
          <div className="grid sm:grid-cols-[1fr_12rem] gap-2">
            <label className="block">
              <span className="text-xs font-semibold text-gray-400">Campaign ID (campid)</span>
              <input className={input} value={campaignId} onChange={(e) => setCampaignId(e.target.value.replace(/\D/g, '').slice(0, 10))} inputMode="numeric" placeholder="10 digits" spellCheck={false} autoComplete="off" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-gray-400">Custom ID (optional)</span>
              <input className={input} value={customId} onChange={(e) => setCustomId(e.target.value.replace(/[^\w-]/g, '').slice(0, 64))} placeholder="e.g. smarketplace" spellCheck={false} autoComplete="off" />
            </label>
          </div>
          {campaignId && !valid && <p className="text-xs text-amber-400">A campaign ID is 10 digits.</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy || !valid || !dirty} className={`${btn} bg-brand-accent text-black`}>Apply to all feeds</button>
            {s.campaignId !== s.defaultCampaignId && (
              <button type="button" disabled={busy} onClick={() => save({ campaignId: s.defaultCampaignId, customId: '' })} className={`${btn} bg-gray-700 text-white`}>
                Restore original ({s.defaultCampaignId})
              </button>
            )}
          </div>
        </form>
        <div className="text-xs text-gray-400 space-y-1">
          <p>Example link as visitors get it now:</p>
          <code className="block p-2 rounded bg-gray-900 border border-gray-800 text-xs text-gray-300 break-all">{s.sample}</code>
          {s.updatedAt && <p>Last changed {new Date(s.updatedAt).toLocaleString()}. Each change is recorded in the Activity log.</p>}
        </div>
      </section>
      <EbayApiSection />
      <FeedHealthSection />
    </AdminPanel>
  );
};
