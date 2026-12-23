import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { AdminPanel, ConfirmAction } from '../AdminDashboard.tsx';
import { Notice, StatusChip, btnPrimary, btnSecondary, btnDanger, inputCls, fmtDate, LoadingBlock } from '../Org/ui.tsx';
import { cardActions } from './ResponsiveTable.tsx';
import {
  affiliateService, affApi, AffProvider, AffSettings, ONBOARDING_LABEL, HEALTH_LABEL, PUBLISHING_LABEL, MODE_LABEL, PERM_LABEL, PERM_NOT_OFFERED, TERM_LABEL, COMMERCIAL_LABEL, healthTone, pubTone, onbTone, effectiveHealth,
} from '../../services/affiliateService.ts';
import { DEFAULT_MAP, readiness, testConnection, previewSample, runSync, reportRows } from '../../services/affiliateSync.ts';
import { providerInfo, AFTER_APPROVAL } from '../../data/affiliateProviders.ts';

const Section: React.FC<{ title: string; children: React.ReactNode; open?: boolean }> = ({ title, children, open }) => (
  <details open={open} className="rounded-xl border border-gray-800 bg-gray-900/40">
    <summary className="cursor-pointer px-4 py-3 font-bold text-white">{title}</summary>
    <div className="px-4 pb-4 space-y-3">{children}</div>
  </details>
);
const L: React.FC<{ label: string; hint?: string; children: React.ReactNode; wide?: boolean }> = ({ label, hint, children, wide }) => (
  <label className={`block text-xs text-gray-300 ${wide ? 'md:col-span-2' : ''}`}>{label}{children}{hint && <span className="block mt-1 text-gray-400">{hint}</span>}</label>
);
const linesToQuery = (s: string) => Object.fromEntries(s.split('\n').map((l) => l.split('=')).filter((p) => p[0]?.trim()).map(([k, ...v]) => [k.trim(), v.join('=').trim()]));
const queryToLines = (q: Record<string, string>) => Object.entries(q || {}).map(([k, v]) => `${k}=${v}`).join('\n');
const searchesToLines = (s: { keywords: string; location: string }[]) => (s || []).map((x) => `${x.keywords} | ${x.location}`).join('\n');
const linesToSearches = (s: string) => s.split('\n').map((l) => { const [k, ...loc] = l.split('|'); return { keywords: (k || '').trim(), location: loc.join('|').trim() }; }).filter((x) => x.keywords || x.location);

export const AffProviderDetail: React.FC<{ id: string; settings: AffSettings; onBack: () => void; confirmAction: ConfirmAction }> = ({ id, settings, onBack, confirmAction }) => {
  const [p, setP] = useState<AffProvider | null>(null);
  const [msg, setMsg] = useState<{ tone: 'error' | 'success' | 'warn' | 'info'; text: string } | null>(null);
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState<any>(null);
  const load = useCallback(async () => {
    try { setP((await affiliateService.detail(id)).provider); } catch (e: any) { setMsg({ tone: 'error', text: e.message }); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const act = async (label: string, fn: () => Promise<any>, done?: (r: any) => string | void) => {
    setBusy(label); setMsg(null);
    try {
      const r = await fn();
      if (r?.provider) setP(r.provider); else await load();
      const text = done?.(r);
      if (text) setMsg({ tone: r?.paused ? 'warn' : 'success', text });
      return r;
    } catch (e: any) { setMsg({ tone: 'error', text: e.message }); } finally { setBusy(''); }
  };
  const publish = async (body: { publishing?: string; action?: 'disconnect' }, title: string) => {
    setMsg(null);
    try {
      const pre = await affiliateService.publishing(id, body), im = pre.impact!;
      const n = (x: number) => `${x} listing${x === 1 ? '' : 's'}`;
      const message = body.publishing === 'live' ? `${n(im.approved)} approved become eligible for public search${im.backfillEnabled ? ' immediately' : ' once backfill is switched on'}. Staged listings stay private.`
        : body.publishing === 'preview' ? 'Listings stay private: nothing appears in public search while in preview.'
          : `${im.liveNow ? `Removes ${n(im.liveNow)} from public search immediately.` : `No ${p!.name} listings are public now, so search results do not change.`}${body.action === 'disconnect' ? ' The credential is erased and the connection must be set up again.' : ''}`;
      confirmAction({
        title, message, isDestructive: body.publishing !== 'live' && body.publishing !== 'preview', confirmLabel: title.replace(/\?$/, ''),
        onConfirm: async () => { await act(title, () => affiliateService.publishing(id, { ...body, confirm: true }), () => 'Publishing updated.'); },
      });
    } catch (e: any) { setMsg({ tone: 'error', text: e.message }); }
  };

  if (!p) return <AdminPanel title="Affiliate connection">{msg ? <Notice tone="error">{msg.text}</Notice> : <LoadingBlock />}</AdminPanel>;
  const info = providerInfo(p.id), r = readiness(p, info), health = effectiveHealth(p);
  const firstNeed = (...lists: string[][]) => lists.flat()[0] || '';
  const fail = (e: any) => { setResult({ ok: false, error: e.message }); load(); return undefined; };
  return (
    <AdminPanel title={p.name} actions={<button className={btnSecondary} onClick={onBack}><ArrowLeft className="w-4 h-4 mr-1.5" />All connections</button>}>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="text-gray-400">Onboarding</span><StatusChip tone={onbTone(p.onboarding)}>{ONBOARDING_LABEL[p.onboarding]}</StatusChip>
          <span className="text-gray-400 ml-2">Health</span><StatusChip tone={healthTone(health)}>{HEALTH_LABEL[health]}</StatusChip>
          <span className="text-gray-400 ml-2">Publishing</span><StatusChip tone={pubTone(p.publishing)}>{PUBLISHING_LABEL[p.publishing]}</StatusChip>
          <span className="text-gray-400 ml-2">Mode</span><span className="text-gray-200">{MODE_LABEL[p.mode]}</span>
        </div>
        {p.healthError && <Notice tone="error">Last error: {p.healthError}</Notice>}
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        {info && <p className="text-sm text-gray-300">{info.guidance}</p>}

        {/* Links: application / partner contact, credentials portal only when verified, docs, terms */}
        <div className="grid gap-2 md:grid-cols-2">
          {info && (
            <a href={info.signup.url} target="_blank" rel="noopener noreferrer" className="p-3 rounded-lg border border-gray-700 hover:border-brand-accent block">
              <span className="font-bold text-white">{info.signup.kind === 'contact' ? 'Contact partner team' : info.signup.kind === 'info' ? 'Partner information' : 'Apply for publisher access'} ↗</span>
              <span className="block text-xs text-gray-400">{info.signup.label}{info.signup.kind !== 'info' ? `. ${AFTER_APPROVAL}` : ''}</span>
            </a>
          )}
          {p.issuedPortalUrl ? (
            <a href={p.issuedPortalUrl} target="_blank" rel="noopener noreferrer" className="p-3 rounded-lg border border-gray-700 hover:border-brand-accent block">
              <span className="font-bold text-white">Get API credentials / Publisher portal ↗</span><span className="block text-xs text-gray-400">Link issued by {p.name}</span>
            </a>
          ) : <div className="p-3 rounded-lg border border-dashed border-gray-700 text-xs text-gray-400">No verified credentials portal yet. {p.name} issues it after approval; add it under Onboarding.</div>}
          {[...(info?.docs || []), ...(p.issuedDocsUrl ? [{ url: p.issuedDocsUrl, label: `Documentation issued by ${p.name}` }] : [])].map((l) => (
            <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="p-3 rounded-lg border border-gray-700 hover:border-brand-accent block">
              <span className="font-bold text-white">View API or feed documentation ↗</span><span className="block text-xs text-gray-400">{l.label}</span>
            </a>
          ))}
          {info?.terms && (
            <a href={info.terms.url} target="_blank" rel="noopener noreferrer" className="p-3 rounded-lg border border-gray-700 hover:border-brand-accent block">
              <span className="font-bold text-white">View publisher terms ↗</span><span className="block text-xs text-gray-400">{info.terms.label}</span>
            </a>
          )}
        </div>

        {/* Actions */}
        <div className={`flex flex-wrap gap-2 ${cardActions}`}>
          <button className={btnSecondary} disabled={!r.canTest || !!busy} title={firstNeed(r.needs.test)} onClick={() => act('test', () => testConnection(affApi, p).catch(fail), (x) => { if (!x) return; setResult({ kind: 'test', ok: true, ...x }); return `Connected: ${x.items} listing${x.items === 1 ? '' : 's'} in the first response.`; })}>
            {busy === 'test' ? 'Testing…' : 'Test credentials / feed'}</button>
          <button className={btnSecondary} disabled={!!busy} onClick={() => (r.canTest ? act('preview', () => previewSample(affApi, p, settings.markets).catch(fail), (x) => { if (x) setResult({ kind: 'preview', ok: true, ...x, empty: !x.samples.length, message: x.samples.length ? '' : 'The feed answered but returned no listings. Check the item tag or items path.' }); })
            : setResult({ empty: true, message: 'Preview requires an approved feed.', needs: r.needs.test }))}>
            {busy === 'preview' ? 'Loading…' : 'Preview real sample jobs'}</button>
          <button className={btnSecondary} disabled={!r.canSync || !!busy} title={firstNeed(r.needs.test, r.needs.sync)} onClick={() => act('sync', () => runSync(affApi, p, settings.markets, (m) => setMsg({ tone: 'info', text: m })), (x) => { setResult({ kind: 'sync', ...x }); return x.status === 'failed' ? undefined : `Sync ${x.status}: ${x.counts.received} received, ${x.counts.relevant} relevant, ${x.counts.invalid} invalid, ${x.removed} removed.${x.status === 'partial' ? ' Partial: nothing was removed.' : ''}`; })}>
            {busy === 'sync' ? 'Syncing…' : 'Sync now'}</button>
          {p.publishing !== 'preview' && p.publishing !== 'live' && <button className={btnSecondary} disabled={!r.canPreview || !!busy} title={firstNeed(r.needs.test, r.needs.sync, r.needs.preview)} onClick={() => publish({ publishing: 'preview' }, 'Enable preview?')}>Enable preview</button>}
          {p.publishing !== 'live' && <button className={btnPrimary} disabled={!r.canGoLive || !!busy} title={firstNeed(r.needs.test, r.needs.sync, r.needs.preview, r.needs.live)} onClick={() => publish({ publishing: 'live' }, 'Publish live?')}>Publish live</button>}
          {(p.publishing === 'live' || p.publishing === 'preview') && <button className={btnDanger} disabled={!!busy} onClick={() => publish({ publishing: 'paused' }, 'Pause this connection?')}>Pause</button>}
          {(p.publishing !== 'disabled' || p.credential.status === 'set') && <button className={btnDanger} disabled={!!busy} onClick={() => publish({ action: 'disconnect' }, 'Disconnect this provider?')}>Disconnect</button>}
        </div>
        <Checklist r={r} />
        {result && <Result result={result} />}

        <Section title="Onboarding and provider links" open={p.onboarding === 'not_started'}>
          <OnboardingForm p={p} busy={!!busy} onSave={(body) => act('save', () => affiliateService.update(id, body), (x) => (x.paused ? 'Saved. Publishing was paused because a requirement is no longer met.' : 'Saved.'))} />
        </Section>
        <Section title={`Credential (${p.credential.status === 'set' ? `set ${p.credential.hint}` : p.credential.status})`}>
          <CredentialForm p={p} busy={!!busy} onSave={(kind, value) => act('cred', () => affiliateService.setCredential(id, kind, value), () => 'Credential saved. It is kept server-side and is never shown again.')}
            onRevoke={() => confirmAction({ title: 'Revoke credential?', isDestructive: true, confirmLabel: 'Revoke', message: `The stored ${p.name} credential is erased. A live or preview connection is paused, which removes its listings from public search immediately.`,
              onConfirm: async () => { await act('revoke', () => affiliateService.revokeCredential(id), () => 'Credential revoked.'); } })} />
        </Section>
        <Section title="Connection settings">
          <ConnectionForm p={p} defaultMap={DEFAULT_MAP} staticIp={!!info?.staticIpForLive} busy={!!busy} onSave={(body) => act('save', () => affiliateService.update(id, body), (x) => (x.paused ? 'Saved. Publishing was paused because a requirement is no longer met.' : 'Saved. Test the connection again if you changed how it connects.'))} />
        </Section>
        <Section title="Publisher permissions and terms">
          <PermissionsForm p={p} busy={!!busy} onSave={(body) => act('save', () => affiliateService.update(id, body), (x) => (x.paused ? 'Saved. Publishing was paused because a permission is no longer granted.' : 'Saved.'))} />
        </Section>
        <Section title="Sync history">
          <p className="text-xs text-gray-400">Sync runs in this browser tab: the server fetches each page with the stored credential, and listings are checked here before they are staged.</p>
          {!p.runs.length ? <p className="text-sm text-gray-400">No syncs yet.</p> : (
            <ul className="space-y-2 text-sm">
              {p.runs.map((run) => (
                <li key={run.id} className="p-2 rounded-lg bg-black/30">
                  <StatusChip tone={run.status === 'success' ? 'good' : run.status === 'partial' ? 'warn' : 'bad'}>{run.status}</StatusChip>
                  <span className="ml-2 text-gray-300">{new Date(run.at).toLocaleString()}</span>
                  {run.counts?.received !== undefined && <span className="block text-xs text-gray-400">Received {run.counts.received} · relevant {run.counts.relevant || 0} · adjacent {run.counts.adjacent || 0} · rejected {run.counts.rejected || 0} · invalid {run.counts.invalid || 0} · outside markets {run.counts.outsideMarkets || 0} · copies of direct postings {run.counts.duplicateOfDirect || 0} · removed {run.counts.removed || 0}{run.status === 'partial' ? ' · partial (no removals)' : ''}</span>}
                  {run.error && <span className="block text-xs text-red-300">{run.error}</span>}
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Import a provider report">
          <ReportForm busy={!!busy} onImport={(body) => act('report', async () => { const { rows, hash } = await reportRows(body.csv, body.periodStart, body.periodEnd, body.currency); return affiliateService.importReport(id, { ...body, rows, hash }); }, (x) => (x.duplicate ? 'This report was already imported; nothing changed.' : `Imported ${x.rows} row${x.rows === 1 ? '' : 's'}${x.replaced ? ' (replaced the earlier import for this period)' : ''}.`))} />
        </Section>
      </div>
    </AdminPanel>
  );
};

const Checklist: React.FC<{ r: ReturnType<typeof readiness> }> = ({ r }) => {
  const steps: [string, boolean, string[]][] = [['Test', r.canTest, r.needs.test], ['Import', r.canSync, r.needs.sync], ['Preview', r.canPreview, r.needs.preview], ['Live', r.canGoLive, r.needs.live]];
  const open = steps.flatMap(([, , n]) => n);
  if (!open.length) return null;
  return (
    <div className="p-3 rounded-lg border border-gray-700 bg-black/20 text-sm">
      <p className="font-bold text-white mb-1">Still needed</p>
      <ul className="space-y-1">
        {steps.map(([label, okay, needs]) => needs.map((n) => <li key={label + n} className="text-gray-300"><span className={`text-xs font-bold mr-2 ${okay ? 'text-emerald-300' : 'text-amber-300'}`}>{label}</span>{n}</li>))}
      </ul>
    </div>
  );
};

const Result: React.FC<{ result: any }> = ({ result }) => {
  if (result.empty) return <Notice tone="info">{result.message || 'Preview requires an approved feed.'}{result.needs?.length ? ` ${result.needs[0]}` : ''}</Notice>;
  if (result.ok === false) return <Notice tone="error">{result.error}</Notice>;
  if (result.kind === 'sync') return result.status === 'failed' ? <Notice tone="error">Sync failed: {result.error}</Notice>
    : result.problems?.length ? <details className="text-xs text-gray-400"><summary>Invalid listings ({result.counts.invalid})</summary><ul className="list-disc ml-4">{result.problems.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></details> : null;
  return (
    <div className="p-3 rounded-lg border border-gray-700 bg-black/20 text-sm space-y-2">
      <p className="text-gray-300">{result.format?.toUpperCase()} · {Math.round((result.bytes || 0) / 1024)} KB · {result.items} listing{result.items === 1 ? '' : 's'}{result.itemTag ? ` · item tag <${result.itemTag}>` : ''}</p>
      {result.mapped && <p className="text-xs text-gray-400">Fields found: {Object.entries(result.mapped).map(([k, v]) => `${k} ${v ? '✓' : '✗'}`).join(' · ')}</p>}
      {result.fields?.length > 0 && <p className="text-xs text-gray-400">Source field names: {result.fields.join(', ')}</p>}
      {result.samples && (
        <div className="space-y-2">
          <p className="text-xs text-amber-200">Sample only: nothing is stored or shown publicly. Tracking links are shown as text so previewing does not create clicks.</p>
          {result.samples.map((s: any, i: number) => (
            <div key={i} className="p-2 rounded bg-gray-900/60">
              <div className="flex flex-wrap gap-2 items-center">
                <span className="font-bold text-white">{s.title || '(no title)'}</span>
                <StatusChip tone={s.relevance === 'relevant' ? 'good' : s.relevance === 'adjacent' ? 'warn' : 'bad'}>{s.relevance}{s.roleGroup ? ` · ${s.roleGroup}` : ''}</StatusChip>
                <span className="text-xs text-gray-400">quality {s.quality}</span>
              </div>
              <p className="text-xs text-gray-300">{s.employer || 'Employer not stated'} · {s.location || 'No location'}{s.precision !== 'city' ? ' (approximate)' : ''}{s.postedAt ? ` · posted ${fmtDate(s.postedAt)}` : ''}{s.expiresAt ? ` · expires ${fmtDate(s.expiresAt)}` : ''}</p>
              <p className="text-xs text-gray-400">{s.reason}</p>
              {s.problems?.length > 0 && <p className="text-xs text-red-300">{s.problems.join(' · ')}</p>}
              <code className="block text-[11px] text-gray-500 break-all select-all">{s.trackingUrl}</code>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const OnboardingForm: React.FC<{ p: AffProvider; busy: boolean; onSave: (b: any) => void }> = ({ p, busy, onSave }) => {
  const [f, setF] = useState({ onboarding: p.onboarding, issuedPortalUrl: p.issuedPortalUrl, issuedDocsUrl: p.issuedDocsUrl, notes: p.notes });
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <L label="Onboarding status"><select className={`${inputCls} mt-1`} value={f.onboarding} onChange={(e) => setF({ ...f, onboarding: e.target.value as any })}>
        {Object.entries(ONBOARDING_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></L>
      <div />
      <L label="Publisher portal URL (issued by the provider)" hint="HTTPS only. Never paste a signed feed URL or key here."><input className={`${inputCls} mt-1`} value={f.issuedPortalUrl} placeholder="https://" onChange={(e) => setF({ ...f, issuedPortalUrl: e.target.value })} /></L>
      <L label="Documentation URL (issued by the provider)" hint="HTTPS only."><input className={`${inputCls} mt-1`} value={f.issuedDocsUrl} placeholder="https://" onChange={(e) => setF({ ...f, issuedDocsUrl: e.target.value })} /></L>
      <L label="Notes" wide><textarea className={`${inputCls} mt-1 min-h-[80px]`} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></L>
      <div><button className={btnPrimary} disabled={busy} onClick={() => onSave(f)}>Save</button></div>
    </div>
  );
};

const CREDENTIAL_KIND: Record<string, string> = { api_key: 'API key', bearer: 'Bearer token', basic: 'Username:password', signed_feed_url: 'Signed feed URL' };
const CredentialForm: React.FC<{ p: AffProvider; busy: boolean; onSave: (kind: string, value: string) => void; onRevoke: () => void }> = ({ p, busy, onSave, onRevoke }) => {
  const [kind, setKind] = useState(p.credential.kind || (p.config.auth.placement === 'url' ? 'signed_feed_url' : p.config.auth.placement === 'bearer' ? 'bearer' : p.config.auth.placement === 'basic' ? 'basic' : 'api_key'));
  const [value, setValue] = useState('');
  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-300">Status: <b>{p.credential.status === 'set' ? `Set (${p.credential.hint})` : p.credential.status === 'revoked' ? 'Revoked' : 'None'}</b>
        {p.credential.rotatedAt ? ` · rotated ${fmtDate(p.credential.rotatedAt)}` : p.credential.createdAt ? ` · added ${fmtDate(p.credential.createdAt)}` : ''}</p>
      <p className="text-xs text-gray-400">Stored server-side only, used only for requests to the verified hosts, and never shown again, logged or exported. A feed URL with a token in it counts as a credential.</p>
      <div className="grid gap-3 md:grid-cols-[12rem_1fr]">
        <L label="Type"><select className={`${inputCls} mt-1`} value={kind} onChange={(e) => setKind(e.target.value)}>{Object.entries(CREDENTIAL_KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></L>
        <L label={p.credential.status === 'set' ? 'New value (rotates the credential)' : 'Value'}><input className={`${inputCls} mt-1`} type="password" autoComplete="off" value={value} onChange={(e) => setValue(e.target.value)} /></L>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className={btnPrimary} disabled={busy || !value.trim()} onClick={() => { onSave(kind, value); setValue(''); }}>{p.credential.status === 'set' ? 'Rotate credential' : 'Save credential'}</button>
        {p.credential.status === 'set' && <button className={btnDanger} disabled={busy} onClick={onRevoke}>Revoke</button>}
      </div>
    </div>
  );
};

const ConnectionForm: React.FC<{ p: AffProvider; defaultMap: Record<string, string>; staticIp: boolean; busy: boolean; onSave: (b: any) => void }> = ({ p, defaultMap, staticIp, busy, onSave }) => {
  const c = p.config;
  const [f, setF] = useState({
    mode: p.mode, hosts: c.hosts.join(', '), endpoint: c.endpoint, format: c.format, placement: c.auth.placement || 'none', authName: c.auth.name || '', method: c.method,
    requestBody: c.requestBody, query: queryToLines(c.query), itemTag: c.itemTag, itemsPath: c.itemsPath, map: { ...c.map } as Record<string, string>,
    pgType: c.pagination.type || 'none', pgParam: c.pagination.param || '', pgStart: String(c.pagination.start ?? 1), pgMax: String(c.pagination.maxPages || 1), cursorPath: c.pagination.cursorPath || '',
    snapshot: c.snapshot, searches: searchesToLines(c.searches), markets: (c.markets || []).join(', '), autoPublish: c.autoPublish, refreshHours: String(c.refreshHours || ''), maxAgeDays: String(c.maxAgeDays || ''),
  });
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const save = () => onSave({
    mode: f.mode,
    config: {
      hosts: f.hosts, endpoint: f.endpoint, format: f.format, auth: { placement: f.placement, name: f.authName }, method: f.method, requestBody: f.requestBody, query: linesToQuery(f.query),
      itemTag: f.itemTag, itemsPath: f.itemsPath, map: f.map, pagination: { type: f.pgType, param: f.pgParam, start: Number(f.pgStart), maxPages: Number(f.pgMax), cursorPath: f.cursorPath },
      snapshot: f.snapshot, searches: linesToSearches(f.searches), markets: f.markets.trim() ? f.markets : null, autoPublish: f.autoPublish,
      ...(f.refreshHours ? { refreshHours: Number(f.refreshHours) } : {}), ...(f.maxAgeDays ? { maxAgeDays: Number(f.maxAgeDays) } : {}),
    },
  });
  const usesFeed = ['xml', 'json'].includes(f.mode);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-2">
        <L label="Connection mode" hint={staticIp ? 'Live search for this provider needs a static outbound IP, which this runtime does not have.' : 'Use the method the provider approved in writing. Live search and widgets are recorded but not run here.'}>
          <select className={`${inputCls} mt-1`} value={f.mode} onChange={set('mode')}>{Object.entries(MODE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></L>
        <L label="Verified API / feed hosts" hint="Host names only, comma separated. Requests and redirects go nowhere else."><input className={`${inputCls} mt-1`} value={f.hosts} placeholder="feeds.provider.com" onChange={set('hosts')} /></L>
      </div>
      {usesFeed && <>
        <div className="grid gap-3 md:grid-cols-2">
          <L label="Authentication"><select className={`${inputCls} mt-1`} value={f.placement} onChange={set('placement')}>
            <option value="none">None</option><option value="query">API key in query parameter</option><option value="header">API key in header</option><option value="bearer">Bearer token</option>
            <option value="basic">Basic (username:password)</option><option value="path">Key in URL path ({'{credential}'})</option><option value="url">Signed feed URL (whole URL is the credential)</option></select></L>
          {['query', 'header'].includes(f.placement) && <L label={f.placement === 'query' ? 'Query parameter name' : 'Header name'}><input className={`${inputCls} mt-1`} value={f.authName} onChange={set('authName')} /></L>}
          {f.placement !== 'url' && <L label="Endpoint or feed URL (no secrets)" wide hint="Keys, tokens and signatures belong in the credential. Placeholders: {keywords} {location} {page} {credential}.">
            <input className={`${inputCls} mt-1`} value={f.endpoint} placeholder="https://" onChange={set('endpoint')} /></L>}
          <L label="Format"><select className={`${inputCls} mt-1`} value={f.format} onChange={set('format')}><option value="">Detect</option><option value="xml">XML</option><option value="json">JSON</option></select></L>
          <L label="Method"><select className={`${inputCls} mt-1`} value={f.method} onChange={set('method')}><option>GET</option><option>POST</option></select></L>
          {f.method === 'POST' && <L label="JSON request body" wide><textarea className={`${inputCls} mt-1 font-mono min-h-[70px]`} value={f.requestBody} placeholder='{"keywords":"{keywords}","location":"{location}","page":"{page}"}' onChange={set('requestBody')} /></L>}
          <L label="Extra query parameters (name=value per line)" hint="Approved sub-ID fields go here. No secrets."><textarea className={`${inputCls} mt-1 font-mono min-h-[60px]`} value={f.query} onChange={set('query')} /></L>
          <L label="Searches (keywords | location per line)" hint="For search APIs. Leave empty for a full feed."><textarea className={`${inputCls} mt-1 font-mono min-h-[60px]`} value={f.searches} placeholder={'land surveyor | Florida\nparty chief | Texas'} onChange={set('searches')} /></L>
          {f.format !== 'json' && <L label="XML item tag" hint="Detected when empty (job, item, entry…)."><input className={`${inputCls} mt-1`} value={f.itemTag} onChange={set('itemTag')} /></L>}
          {f.format !== 'xml' && <L label="JSON items path" hint="For example results or data.jobs."><input className={`${inputCls} mt-1`} value={f.itemsPath} onChange={set('itemsPath')} /></L>}
        </div>
        <fieldset className="grid gap-3 md:grid-cols-4">
          <legend className="text-xs font-bold text-gray-300 mb-1">Pagination</legend>
          <L label="Type"><select className={`${inputCls} mt-1`} value={f.pgType} onChange={set('pgType')}><option value="none">Single response</option><option value="page">Page number</option><option value="cursor">Cursor</option></select></L>
          {f.pgType !== 'none' && <L label="Parameter"><input className={`${inputCls} mt-1`} value={f.pgParam} onChange={set('pgParam')} /></L>}
          {f.pgType === 'page' && <L label="First page"><select className={`${inputCls} mt-1`} value={f.pgStart} onChange={set('pgStart')}><option value="1">1</option><option value="0">0</option></select></L>}
          {f.pgType === 'cursor' && <L label="Next-cursor path"><input className={`${inputCls} mt-1`} value={f.cursorPath} onChange={set('cursorPath')} /></L>}
          {f.pgType !== 'none' && <L label="Max pages (≤10)"><input className={`${inputCls} mt-1`} type="number" min={1} max={10} value={f.pgMax} onChange={set('pgMax')} /></L>}
        </fieldset>
        <fieldset className="grid gap-3 md:grid-cols-3">
          <legend className="text-xs font-bold text-gray-300 mb-1">Field mapping (alternatives separated by |)</legend>
          {Object.keys(defaultMap).map((k) => (
            <L key={k} label={k}><input className={`${inputCls} mt-1 font-mono`} value={f.map[k] || ''} placeholder={defaultMap[k]} onChange={(e) => setF({ ...f, map: { ...f.map, [k]: e.target.value } })} /></L>
          ))}
        </fieldset>
      </>}
      <div className="grid gap-3 md:grid-cols-2">
        <L label="Approved markets (states)" hint="Empty uses the default pilot markets."><input className={`${inputCls} mt-1`} value={f.markets} onChange={set('markets')} /></L>
        <L label="Refresh every (hours)"><input className={`${inputCls} mt-1`} type="number" min={1} max={168} value={f.refreshHours} placeholder="24" onChange={set('refreshHours')} /></L>
      </div>
      <label className="flex items-start gap-2 text-sm text-gray-300"><input type="checkbox" className="mt-1 accent-[#ff9900]" checked={f.snapshot} onChange={(e) => setF({ ...f, snapshot: e.target.checked })} />
        <span>The feed contract delivers a complete snapshot. Listings missing from a complete, successful sync are removed. Leave off for incremental or paged search results.</span></label>
      <label className="flex items-start gap-2 text-sm text-gray-300"><input type="checkbox" className="mt-1 accent-[#ff9900]" checked={f.autoPublish} disabled={!p.firstApprovedAt} onChange={(e) => setF({ ...f, autoPublish: e.target.checked })} />
        <span>Automatically approve high-confidence listings (relevant, quality ≥ 70, city-level location). {p.firstApprovedAt ? '' : 'Available after the first batch is approved.'}</span></label>
      <button className={btnPrimary} disabled={busy} onClick={save}>Save connection settings</button>
    </div>
  );
};

const PermissionsForm: React.FC<{ p: AffProvider; busy: boolean; onSave: (b: any) => void }> = ({ p, busy, onSave }) => {
  const [perms, setPerms] = useState({ ...p.permissions });
  const [terms, setTerms] = useState({ ...p.terms });
  return (
    <div className="space-y-4">
      <p className="text-xs text-gray-400">Each surface is authorized separately. Anything not marked Allowed is treated as not permitted.</p>
      <div className="grid gap-2 md:grid-cols-2">
        {Object.keys(PERM_LABEL).map((k) => (
          <label key={k} className="flex items-center gap-2 text-sm text-gray-300">
            <select className={`${inputCls} w-32 shrink-0`} value={perms[k] || 'pending'} onChange={(e) => setPerms({ ...perms, [k]: e.target.value as any })}>
              <option value="pending">Pending</option><option value="allowed">Allowed</option><option value="denied">Denied</option></select>
            <span>{PERM_LABEL[k]}{PERM_NOT_OFFERED.has(k) && <span className="block text-xs text-gray-400">Surveyor Scout does not place partner jobs here yet.</span>}</span>
          </label>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {Object.keys(TERM_LABEL).map((k) => k === 'commercialModel' ? (
          <L key={k} label={TERM_LABEL[k]}><select className={`${inputCls} mt-1`} value={terms[k] || ''} onChange={(e) => setTerms({ ...terms, [k]: e.target.value })}>
            {Object.entries(COMMERCIAL_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></L>
        ) : (
          <L key={k} label={TERM_LABEL[k]}><input className={`${inputCls} mt-1`} type={k === 'verifiedAt' ? 'date' : ['retentionDays', 'refreshHours'].includes(k) ? 'number' : 'text'} value={terms[k] || ''} onChange={(e) => setTerms({ ...terms, [k]: e.target.value })} /></L>
        ))}
      </div>
      <button className={btnPrimary} disabled={busy} onClick={() => onSave({ permissions: perms, terms })}>Save permissions and terms</button>
    </div>
  );
};

const ReportForm: React.FC<{ busy: boolean; onImport: (b: { periodStart: string; periodEnd: string; currency: string; source: string; csv: string }) => void }> = ({ busy, onImport }) => {
  const [f, setF] = useState({ periodStart: '', periodEnd: '', currency: 'USD', source: 'manual import', csv: '' });
  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-400">CSV with a header row: date and revenue are required; clicks (validated), applications and market (state) are optional. Re-importing the same file changes nothing; a corrected file for the same period and source replaces the earlier one.</p>
      <div className="grid gap-3 md:grid-cols-4">
        <L label="Period start"><input className={`${inputCls} mt-1`} type="date" value={f.periodStart} onChange={(e) => setF({ ...f, periodStart: e.target.value })} /></L>
        <L label="Period end"><input className={`${inputCls} mt-1`} type="date" value={f.periodEnd} onChange={(e) => setF({ ...f, periodEnd: e.target.value })} /></L>
        <L label="Currency"><input className={`${inputCls} mt-1`} maxLength={3} value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value.toUpperCase() })} /></L>
        <L label="Source"><input className={`${inputCls} mt-1`} value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} /></L>
      </div>
      <input type="file" accept=".csv,text/csv" className="text-sm text-gray-300" onChange={async (e) => { const file = e.target.files?.[0]; if (file) setF({ ...f, csv: await file.text() }); }} />
      <textarea className={`${inputCls} font-mono min-h-[90px]`} placeholder={'date,state,clicks,applications,revenue\n2026-12-01,FL,40,2,12.40'} value={f.csv} onChange={(e) => setF({ ...f, csv: e.target.value })} />
      <button className={btnPrimary} disabled={busy || !f.csv.trim() || !f.periodStart || !f.periodEnd} onClick={() => onImport(f)}>Import report</button>
    </div>
  );
};
