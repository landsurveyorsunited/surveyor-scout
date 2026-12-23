import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { AdminPanel, ConfirmAction } from '../AdminDashboard.tsx';
import { Notice, StatusChip, btnPrimary, btnSecondary, inputCls, fmtDate, LoadingBlock } from '../Org/ui.tsx';
import { CardField, CardFields, tap } from './ResponsiveTable.tsx';
import { affiliateService, AffProvider, AffSettings, CAPABILITIES, ONBOARDING_LABEL, HEALTH_LABEL, PUBLISHING_LABEL, MODE_LABEL, healthTone, pubTone, onbTone, effectiveHealth } from '../../services/affiliateService.ts';
import { providerInfo } from '../../data/affiliateProviders.ts';
import { AffProviderDetail } from './AffProviderDetail.tsx';
import { AffReviewQueue } from './AffReviewQueue.tsx';
import { AffPerformance } from './AffPerformance.tsx';

type View = 'connections' | 'review' | 'performance';
const VIEWS: { id: View; label: string }[] = [{ id: 'connections', label: 'Connections' }, { id: 'review', label: 'Review queue' }, { id: 'performance', label: 'Performance' }];
const credText = (p: AffProvider) => (p.credential.status === 'set' ? `Set ${p.credential.hint || ''}` : p.credential.status === 'revoked' ? 'Revoked' : 'None');
const marketsText = (p: AffProvider, s: AffSettings) => (p.config.markets?.length ? p.config.markets : s.markets).join(', ');
/** Admin → Affiliate connections: publisher-program providers, their review queue and performance. */
export const AffiliatePanel: React.FC<{ confirmAction: ConfirmAction }> = ({ confirmAction }) => {
  const [view, setView] = useState<View>('connections');
  const [selected, setSelected] = useState<string | null>(null);
  const [data, setData] = useState<{ providers: AffProvider[]; settings: AffSettings } | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try { setData(await affiliateService.list()); } catch (e: any) { setError(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (selected && data) return <AffProviderDetail id={selected} settings={data.settings} onBack={() => { setSelected(null); load(); }} confirmAction={confirmAction} />;
  return (
    <AdminPanel title="Affiliate connections" actions={<button className={btnSecondary} onClick={load}><RefreshCw className="w-4 h-4 mr-1.5" />Refresh</button>}>
      <div role="tablist" aria-label="Affiliate views" className="flex gap-1 mb-4 overflow-x-auto">
        {VIEWS.map((v) => (
          <button key={v.id} role="tab" aria-selected={view === v.id} onClick={() => setView(v.id)}
            className={`${tap} shrink-0 px-3 py-1.5 rounded-lg text-sm font-bold ${view === v.id ? 'bg-brand-accent text-black' : 'bg-white/5 text-gray-300 hover:bg-white/10'}`}>{v.label}</button>
        ))}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {!data ? (!error && <LoadingBlock />) : view === 'review' ? <AffReviewQueue providers={data.providers} onChange={load} /> :
        view === 'performance' ? <AffPerformance providers={data.providers} settings={data.settings} /> : (
          <div className="space-y-4">
            <BackfillSettings settings={data.settings} liveProviders={data.providers.filter((p) => p.publishing === 'live').length} onSaved={load} confirmAction={confirmAction} />
            <details className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/5">
              <summary className="cursor-pointer font-bold text-amber-100 text-sm">Runtime limits ({CAPABILITIES.length})</summary>
              <ul className="mt-2 space-y-2 text-sm">
                {CAPABILITIES.map((c) => <li key={c.id}><StatusChip tone={c.status === 'missing' ? 'bad' : 'warn'}>{c.label}</StatusChip> <span className="text-gray-300">{c.detail}</span></li>)}
              </ul>
            </details>
            <ConnectionsTable providers={data.providers} settings={data.settings} onOpen={setSelected} />
          </div>
        )}
    </AdminPanel>
  );
};

const BackfillSettings: React.FC<{ settings: AffSettings; liveProviders: number; onSaved: () => void; confirmAction: ConfirmAction }> = ({ settings, liveProviders, onSaved, confirmAction }) => {
  const [form, setForm] = useState({ minDirect: String(settings.minDirect), partnerCap: String(settings.partnerCap), markets: settings.markets.join(', '), freshDays: String(settings.freshDays) });
  const [msg, setMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async (extra: Partial<AffSettings> = {}) => {
    setBusy(true); setMsg(null);
    try {
      await affiliateService.saveSettings({ minDirect: Number(form.minDirect), partnerCap: Number(form.partnerCap), freshDays: Number(form.freshDays), markets: form.markets.split(/[\s,]+/).filter(Boolean), ...extra });
      setMsg({ tone: 'success', text: 'Saved.' }); onSaved();
    } catch (e: any) { setMsg({ tone: 'error', text: e.message }); } finally { setBusy(false); }
  };
  const toggle = () => confirmAction({
    title: settings.backfillEnabled ? 'Turn off partner backfill?' : 'Turn on partner backfill?',
    message: settings.backfillEnabled
      ? 'All partner listings leave public search immediately. Direct employer jobs are not affected.'
      : `Approved listings from ${liveProviders} live provider${liveProviders === 1 ? '' : 's'} will fill searches with fewer than ${settings.minDirect} direct jobs, up to ${settings.partnerCap} per page, each with the commission disclosure.`,
    isDestructive: settings.backfillEnabled,
    confirmLabel: settings.backfillEnabled ? 'Turn off' : 'Turn on',
    onConfirm: () => save({ backfillEnabled: !settings.backfillEnabled }),
  });
  return (
    <section className="p-4 rounded-xl border border-gray-800 bg-gray-900/40" aria-label="Public backfill">
      <div className="flex flex-wrap items-center gap-3 mb-3">
        <h4 className="font-bold text-white">Public backfill</h4>
        <StatusChip tone={settings.backfillEnabled ? 'good' : 'neutral'}>{settings.backfillEnabled ? 'On' : 'Off'}</StatusChip>
        <button className={`${btnSecondary} ml-auto`} disabled={busy || (!settings.backfillEnabled && !liveProviders)} onClick={toggle}>{settings.backfillEnabled ? 'Turn off' : 'Turn on'}</button>
      </div>
      {!settings.backfillEnabled && !liveProviders && <p className="text-xs text-gray-400 mb-3">Stays off until at least one approved provider is published Live.</p>}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <label className="text-xs text-gray-300">Fill when direct jobs are fewer than<input className={`${inputCls} mt-1`} type="number" min={0} max={100} value={form.minDirect} onChange={(e) => setForm({ ...form, minDirect: e.target.value })} /></label>
        <label className="text-xs text-gray-300">Partner listings per page (cap)<input className={`${inputCls} mt-1`} type="number" min={1} max={50} value={form.partnerCap} onChange={(e) => setForm({ ...form, partnerCap: e.target.value })} /></label>
        <label className="text-xs text-gray-300">Hide listings not refreshed for (days)<input className={`${inputCls} mt-1`} type="number" min={1} max={120} value={form.freshDays} onChange={(e) => setForm({ ...form, freshDays: e.target.value })} /></label>
        <label className="text-xs text-gray-300">Default markets (states)<input className={`${inputCls} mt-1`} value={form.markets} onChange={(e) => setForm({ ...form, markets: e.target.value })} /></label>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button className={btnPrimary} disabled={busy} onClick={() => save()}>{busy ? 'Saving…' : 'Save settings'}</button>
        {msg && <span className={`text-sm ${msg.tone === 'error' ? 'text-red-300' : 'text-emerald-300'}`} role="status">{msg.text}</span>}
      </div>
    </section>
  );
};

const ConnectionsTable: React.FC<{ providers: AffProvider[]; settings: AffSettings; onOpen: (id: string) => void }> = ({ providers, settings, onOpen }) => (
  <>
    <div className="hidden lg:block overflow-x-auto rounded-xl border border-gray-800">
      <table className="w-full text-sm">
        <thead className="bg-gray-900/60 text-gray-400 text-xs uppercase">
          <tr>{['Provider', 'Onboarding', 'Health', 'Publishing', 'Markets', 'Credential', 'Last success', 'Available', 'Pending', ''].map((h) => <th key={h} className="text-left px-3 py-2 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody>
          {providers.map((p) => {
            const h = effectiveHealth(p);
            return (
              <tr key={p.id} className="border-t border-gray-800 hover:bg-white/5">
                <td className="px-3 py-2"><button className="font-bold text-white hover:underline text-left" onClick={() => onOpen(p.id)}>{p.name}</button>
                  <div className="text-xs text-gray-400">{MODE_LABEL[p.mode]}{providerInfo(p.id)?.lead ? ' · BD lead' : ''}</div></td>
                <td className="px-3 py-2"><StatusChip tone={onbTone(p.onboarding)}>{ONBOARDING_LABEL[p.onboarding]}</StatusChip></td>
                <td className="px-3 py-2"><StatusChip tone={healthTone(h)}>{HEALTH_LABEL[h]}</StatusChip></td>
                <td className="px-3 py-2"><StatusChip tone={pubTone(p.publishing)}>{PUBLISHING_LABEL[p.publishing]}</StatusChip></td>
                <td className="px-3 py-2 text-xs text-gray-300">{marketsText(p, settings)}</td>
                <td className="px-3 py-2 text-xs text-gray-300">{credText(p)}</td>
                <td className="px-3 py-2 text-xs text-gray-300">{p.lastSuccessAt ? fmtDate(p.lastSuccessAt) : '—'}</td>
                <td className="px-3 py-2 tabular-nums">{p.stats.available || 0}</td>
                <td className="px-3 py-2 tabular-nums">{p.stats.pending || 0}</td>
                <td className="px-3 py-2"><button className={btnSecondary} onClick={() => onOpen(p.id)}>Open</button></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    <div className="lg:hidden space-y-2">
      {providers.map((p) => {
        const h = effectiveHealth(p), info = providerInfo(p.id);
        return (
          <article key={p.id} className="p-3 rounded-xl border border-gray-800 bg-gray-900/40">
            <div className="flex items-start gap-2 mb-2">
              <div className="flex-1 min-w-0"><h4 className="font-bold text-white">{p.name}</h4><p className="text-xs text-gray-400">{MODE_LABEL[p.mode]}{info?.lead ? ' · BD lead' : ''}</p></div>
              <StatusChip tone={pubTone(p.publishing)}>{PUBLISHING_LABEL[p.publishing]}</StatusChip>
            </div>
            <CardFields>
              <CardField label="Onboarding"><StatusChip tone={onbTone(p.onboarding)}>{ONBOARDING_LABEL[p.onboarding]}</StatusChip></CardField>
              <CardField label="Health"><StatusChip tone={healthTone(h)}>{HEALTH_LABEL[h]}</StatusChip></CardField>
              <CardField label="Markets">{marketsText(p, settings)}</CardField>
              <CardField label="Credential">{credText(p)}</CardField>
              <CardField label="Last success">{p.lastSuccessAt ? fmtDate(p.lastSuccessAt) : '—'}</CardField>
              <CardField label="Available / pending">{p.stats.available || 0} / {p.stats.pending || 0}</CardField>
            </CardFields>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className={`${btnPrimary} flex-1 min-h-[44px]`} onClick={() => onOpen(p.id)}>Open</button>
              {info && <a className={`${btnSecondary} flex-1 min-h-[44px]`} href={info.signup.url} target="_blank" rel="noopener noreferrer">{info.signup.kind === 'contact' ? 'Contact partner team' : info.signup.kind === 'info' ? 'Partner information' : 'Apply for access'} ↗</a>}
            </div>
          </article>
        );
      })}
    </div>
  </>
);
