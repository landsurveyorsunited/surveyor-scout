import React, { useEffect, useState } from 'react';
import { api } from '../../services/api.ts';
import { AdminPanel } from '../AdminDashboard.tsx';
import { useToast } from '../Toast.tsx';
import { CornerButtonMode, setCornerConfig } from '../../services/appConfig.ts';
import { PublicProfilesSection } from './PublicProfilesSection.tsx';

interface Keys {
  resendKeySet:boolean;emailFrom:string;schedulerKeySet:boolean;profileBase:string;
  schedulerDeployedAt: string | null; cfAccountId: string; schedulerLastRun?: string | null;
  stripeKeySet: boolean; stripeKeyHint: string; stripeWebhookSet: boolean; proPrice: number; featuredPrice: number; platformFeePct: number;
  twilioSid: string; twilioTokenSet: boolean; twilioFrom: string;
  mapsKey: string; aiProvider: string; aiModel: string; aiKeySet: boolean; aiKeyHint: string;
  cornerButtonMode: CornerButtonMode; passportUrl: string;
  providers: { id: string; label: string; defaultModel: string }[];
}

const input = 'w-full h-10 px-3 rounded-lg bg-gray-900 border border-gray-700 text-sm text-white placeholder-gray-500 focus:border-brand-accent outline-none';
const btn = 'h-9 px-3 rounded-lg text-xs font-bold disabled:opacity-50';

const CORNER_MODES: { id: CornerButtonMode; label: string; hint: string }[] = [
  { id: 'passport', label: 'Zenith Passport', hint: 'Hide the Websim button and show the Data Reef Passport button.' },
  { id: 'websim', label: 'Websim', hint: 'Show the standard Websim button.' },
  { id: 'hidden', label: 'Hidden', hint: 'Hide the Websim button and leave the corner empty.' },
];

export const ApiKeysPanel: React.FC = () => {
  const { showToast } = useToast();
  const [keys, setKeys] = useState<Keys | null>(null);
  const [mapsKey, setMapsKey] = useState('');
  const [provider, setProvider] = useState('builtin');
  const [model, setModel] = useState('');
  const [aiKey, setAiKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null);
  const [cornerMode, setCornerMode] = useState<CornerButtonMode>('passport');
  const [passportUrl, setPassportUrl] = useState('');
  const [resendKey,setResendKey]=useState('');
  const [emailFrom,setEmailFrom]=useState('');
  const [schedulerKey,setSchedulerKey]=useState('');
  const [cfAccount,setCfAccount]=useState('');
  const [cfToken,setCfToken]=useState('');
  const [lastRun,setLastRun]=useState<string|null>(null);

  const load = (k: Keys) => {
    setKeys(k); setMapsKey(k.mapsKey); setProvider(k.aiProvider); setModel(k.aiModel); setAiKey('');
    setCornerMode(k.cornerButtonMode); setPassportUrl(k.passportUrl);
    setEmailFrom(k.emailFrom||'');setResendKey('');setSchedulerKey('');
    setCfAccount(k.cfAccountId||'');setCfToken('');if(k.schedulerLastRun!==undefined)setLastRun(k.schedulerLastRun);
    setCornerConfig(k.cornerButtonMode, k.passportUrl); // this page follows the saved setting right away
  };

  useEffect(() => {
    api<Keys>('/api/admin/keys').then(load).catch((e) => showToast(e.message || 'Could not load keys.', 'error'));
  }, [showToast]);

  const save = async (body: Record<string, unknown>, done: string) => {
    setBusy(true); setTest(null);
    try {
      load(await api<Keys>('/api/admin/keys', { method: 'PUT', body }));
      showToast(done, 'success');
    } catch (e: any) { showToast(e.message, 'error'); } finally { setBusy(false); }
  };

  /** Uploads ops/maintenance-worker.js to the owner's Cloudflare account. The token is used once and never saved. */
  const deployScheduler = async () => {
    setBusy(true);
    try {
      const r = await fetch('/ops/maintenance-worker.js', { cache: 'no-store' });
      if (!r.ok) throw new Error('Could not read ops/maintenance-worker.js.');
      load(await api<Keys>('/api/admin/scheduler/deploy', { body: { accountId: cfAccount.trim(), apiToken: cfToken.trim(), script: await r.text() } }));
      showToast('Scheduler deployed. It runs every five minutes.', 'success');
    } catch (e: any) { showToast(e.message, 'error'); setCfToken(''); } finally { setBusy(false); }
  };

  const testAi = async () => {
    setBusy(true); setTest(null);
    try {
      const r = await api<{ ok: boolean; reply?: string; ms?: number; error?: string }>('/api/admin/keys/test-ai', { body: {} });
      setTest(r.ok ? { ok: true, text: `Working: replied "${r.reply}" in ${((r.ms || 0) / 1000).toFixed(1)} s.` } : { ok: false, text: r.error || 'Failed.' });
    } catch (e: any) { setTest({ ok: false, text: e.message }); } finally { setBusy(false); }
  };

  if (!keys) return <AdminPanel title="API keys"><p className="text-sm text-gray-400" role="status">Loading…</p></AdminPanel>;

  const current = keys.providers.find((p) => p.id === provider);
  const switching = provider !== keys.aiProvider;
  const aiDirty = switching || model !== keys.aiModel || !!aiKey.trim();
  const cornerDirty = cornerMode !== keys.cornerButtonMode || passportUrl.trim() !== keys.passportUrl;

  return (
    <AdminPanel title="API keys">
      <PublicProfilesSection saved={keys.profileBase || ''} busy={busy}
        onSave={(profileBase) => save({ profileBase }, profileBase ? 'Profile domain saved. Links switch over within a minute.' : 'Profile domain removed.')} />
      <section className="mb-8 space-y-2">
        <h4 className="text-sm font-bold text-gray-200">Business email verification</h4>
        <p className="text-xs text-gray-400">Send claim verification codes with Resend. Use a sender address on a domain verified in your Resend account.</p>
        <input className={input} aria-label="Resend API key" type="password" value={resendKey} onChange={e=>setResendKey(e.target.value)} placeholder={keys.resendKeySet?'Resend key saved · paste to replace':'Resend API key'} autoComplete="off"/>
        <input className={input} aria-label="Verified sender email" type="email" value={emailFrom} onChange={e=>setEmailFrom(e.target.value)} placeholder="claims@yourdomain.com"/>
        <button className={`${btn} bg-brand-accent text-black`} disabled={busy} onClick={()=>save({emailFrom,...(resendKey?{resendKey}:{})},'Email delivery settings saved.')}>Save email settings</button>
        {keys.resendKeySet && keys.emailFrom && <TestSend kind="email" />}
      </section>
      <PaymentsSection keys={keys} busy={busy} save={save} />
      <TextSection keys={keys} busy={busy} save={save} />
      <section className="mb-8 space-y-2">
        <h4 className="text-sm font-bold text-gray-200">Scheduled maintenance</h4>
        <p className="text-xs text-gray-400">Optional. Visits to the site already send weekly summaries, delayed Scout alerts and plan renewal checks a little at a time. For exact timing on a quiet site, deploy the scheduler in ops/: it calls POST /api/maintenance/run with this key every five minutes.</p>
        <input className={input} aria-label="Scheduler secret" type="password" value={schedulerKey} onChange={e=>setSchedulerKey(e.target.value)} placeholder={keys.schedulerKeySet?'Scheduler key saved · paste to replace':'Random secret, at least 20 characters'} autoComplete="off"/>
        <button className={`${btn} bg-brand-accent text-black`} disabled={busy||schedulerKey.length<20} onClick={()=>save({schedulerKey},'Scheduler key saved.')}>Save scheduler key</button>
        <button className={`${btn} ml-2 bg-gray-800 text-white`} disabled={busy} onClick={async()=>{setBusy(true);try{await api('/api/maintenance/run',{body:{}});showToast('Maintenance pass completed.','success');}catch(e:any){showToast(e.message,'error');}finally{setBusy(false);}}}>Run maintenance now</button>
        <div className="mt-3 p-3 rounded-lg border border-gray-800 space-y-2">
          <p className="text-xs font-bold text-gray-200">Deploy to Cloudflare</p>
          <p className="text-xs text-gray-400">
            {keys.schedulerDeployedAt ? `Deployed ${new Date(keys.schedulerDeployedAt).toLocaleString()}` : 'Not deployed from here yet'}
            {' · '}{lastRun ? `last scheduled run ${new Date(lastRun).toLocaleString()}` : 'no scheduled run yet'}
            . Deploying again replaces the worker. Do it again after changing the scheduler key.
          </p>
          <input className={input} aria-label="Cloudflare account ID" value={cfAccount} onChange={e=>setCfAccount(e.target.value)} placeholder="Cloudflare account ID (32 characters)" spellCheck={false} autoComplete="off"/>
          <input className={input} aria-label="Cloudflare API token" type="password" value={cfToken} onChange={e=>setCfToken(e.target.value)} placeholder="API token with Workers Scripts: Edit (used once, not saved)" autoComplete="off"/>
          <button className={`${btn} bg-brand-accent text-black`} disabled={busy||!/^[a-f0-9]{32}$/.test(cfAccount.trim())||cfToken.trim().length<30} onClick={deployScheduler}>{keys.schedulerDeployedAt?'Redeploy scheduler':'Deploy scheduler'}</button>
        </div>
      </section>
      <section className="mb-8 space-y-2">
        <h4 className="text-sm font-bold text-gray-200">Google Maps</h4>
        <p className="text-xs text-gray-400">A browser key: visitors' browsers use it to draw maps, so restrict it to this site's web addresses in Google Cloud Console. Leave empty to use the default key. Open pages pick up a change after a reload.</p>
        <input className={input} value={mapsKey} onChange={(e) => setMapsKey(e.target.value)} placeholder="Default key (from env.js)" spellCheck={false} autoComplete="off" aria-label="Google Maps API key" />
        <button onClick={() => save({ mapsKey }, mapsKey.trim() ? 'Maps key saved.' : 'Using the default maps key.')} disabled={busy || mapsKey === keys.mapsKey} className={`${btn} bg-brand-accent text-black`}>Save maps key</button>
      </section>

      <section className="mb-8 space-y-2">
        <h4 className="text-sm font-bold text-gray-200">Corner button</h4>
        <p className="text-xs text-gray-400">What every visitor sees in the lower-right corner.</p>
        <div role="radiogroup" aria-label="Corner button" className="grid sm:grid-cols-3 gap-2">
          {CORNER_MODES.map((m) => (
            <label key={m.id} className={`cursor-pointer rounded-lg border p-3 text-xs ${cornerMode === m.id ? 'border-brand-accent bg-brand-accent/10' : 'border-gray-700 bg-gray-900'}`}>
              <span className="flex items-center gap-2 font-bold text-white">
                <input type="radio" name="corner-mode" value={m.id} checked={cornerMode === m.id} onChange={() => setCornerMode(m.id)} className="accent-orange-500" />
                {m.label}
              </span>
              <span className="mt-1 block text-gray-400">{m.hint}</span>
            </label>
          ))}
        </div>
        <input className={input} type="url" inputMode="url" value={passportUrl} onChange={(e) => setPassportUrl(e.target.value)}
          placeholder="https://… Data Reef Passport address" spellCheck={false} autoComplete="off" aria-label="Passport URL" />
        {cornerMode === 'passport' && !passportUrl.trim() && (
          <p className="text-xs text-amber-300" role="status">Add the Passport URL. Until then visitors keep seeing the Websim button.</p>
        )}
        <button onClick={() => save({ cornerButtonMode: cornerMode, passportUrl: passportUrl.trim() }, 'Corner button saved. Other visitors see it within a minute.')}
          disabled={busy || !cornerDirty} className={`${btn} bg-brand-accent text-black`}>Save corner button</button>
      </section>

      <section className="space-y-2">
        <h4 className="text-sm font-bold text-gray-200">AI (Marvin assistant and job-feed reading)</h4>
        <p className="text-xs text-gray-400">Built-in uses websim's AI with no key. Choose a provider to use your own account instead; the key stays on the server and is never shown again after saving.</p>
        <div className="grid sm:grid-cols-2 gap-2">
          <select className={input} value={provider} onChange={(e) => { setProvider(e.target.value); setModel(''); setAiKey(''); setTest(null); }} aria-label="AI provider">
            <option value="builtin">Built-in (websim)</option>
            {keys.providers.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
          {provider !== 'builtin' && (
            <input className={input} value={model} onChange={(e) => setModel(e.target.value)} placeholder={`Model (default ${current?.defaultModel})`} spellCheck={false} aria-label="Model" />
          )}
        </div>
        {provider !== 'builtin' && (
          <input className={input} type="password" value={aiKey} onChange={(e) => setAiKey(e.target.value)} spellCheck={false} autoComplete="off" aria-label="AI API key"
            placeholder={!switching && keys.aiKeySet ? `Saved key ${keys.aiKeyHint}. Paste a new one to replace it` : `${current?.label} API key`} />
        )}
        <div className="flex flex-wrap gap-2">
          <button onClick={() => save({ aiProvider: provider, aiModel: model, ...(aiKey.trim() ? { aiKey } : {}) }, 'AI settings saved.')}
            disabled={busy || !aiDirty || (provider !== 'builtin' && (switching || !keys.aiKeySet) && !aiKey.trim())} className={`${btn} bg-brand-accent text-black`}>Save AI settings</button>
          <button onClick={testAi} disabled={busy || aiDirty} className={`${btn} bg-gray-700 text-white`}>Test</button>
          {keys.aiProvider !== 'builtin' && !switching && (
            <button onClick={() => save({ aiProvider: 'builtin' }, 'Back on built-in AI; the saved key was removed.')} disabled={busy} className={`${btn} text-red-300 hover:text-red-200`}>Remove key</button>
          )}
        </div>
        {test && <p className={`text-xs ${test.ok ? 'text-emerald-300' : 'text-red-300'}`} role="status">{test.text}</p>}
      </section>
    </AdminPanel>
  );
};

const TestSend: React.FC<{ kind: 'email' | 'sms' }> = ({ kind }) => {
  const { showToast } = useToast();
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try { await api(`/api/admin/keys/test-${kind}`, { body: { to } }); showToast(kind === 'email' ? 'Test email sent. Check the inbox.' : 'Test text sent.', 'success'); }
    catch (e: any) { showToast(e.message, 'error'); } finally { setBusy(false); }
  };
  return (
    <div className="flex gap-2">
      <input className={input} value={to} onChange={(e) => setTo(e.target.value)} type={kind === 'email' ? 'email' : 'tel'} placeholder={kind === 'email' ? 'Send a test email to…' : 'Send a test text to +1…'} aria-label={kind === 'email' ? 'Test email address' : 'Test phone number'} />
      <button className={`${btn} shrink-0 bg-gray-800 text-white`} disabled={busy || !to.trim()} onClick={send}>{busy ? 'Sending…' : 'Send test'}</button>
    </div>
  );
};

type SaveFn = (body: Record<string, unknown>, done: string) => Promise<void>;

const PaymentsSection: React.FC<{ keys: Keys; busy: boolean; save: SaveFn }> = ({ keys, busy, save }) => {
  const [secret, setSecret] = useState('');
  const [hook, setHook] = useState('');
  const [pro, setPro] = useState(String(keys.proPrice));
  const [featured, setFeatured] = useState(String(keys.featuredPrice));
  const [fee, setFee] = useState(String(keys.platformFeePct ?? 0));
  const [plans, setPlans] = useState<{ companyId: string; name: string; plan: string; status: string; active: boolean; renewsAt: string | null }[] | null>(null);
  useEffect(() => { if (keys.stripeKeySet) api<{ plans: any[] }>('/api/admin/plans').then((r) => setPlans(r.plans)).catch(() => setPlans([])); }, [keys.stripeKeySet]);
  const hookUrl = `${location.origin}/api/stripe/webhook`;
  return (
    <section className="mb-8 space-y-2">
      <h4 className="text-sm font-bold text-gray-200">Payments (Stripe)</h4>
      <p className="text-xs text-gray-400">Turns on Pro and Featured in every company's Plan tab. Paste a secret key from the Stripe dashboard (Developers → API keys). Use a test key (sk_test_…) first.</p>
      <input className={input} type="password" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder={keys.stripeKeySet ? `Saved: ${keys.stripeKeyHint} · paste to replace` : 'sk_live_… or sk_test_…'} autoComplete="off" aria-label="Stripe secret key" />
      <p className="text-xs text-gray-400">Optional but recommended: in Stripe add a webhook to <code className="text-gray-200 break-all">{hookUrl}</code> for checkout.session.completed, customer.subscription.updated and customer.subscription.deleted, and paste its signing secret. Without it, plans still update when owners return from checkout and at each renewal date.</p>
      <input className={input} type="password" value={hook} onChange={(e) => setHook(e.target.value)} placeholder={keys.stripeWebhookSet ? 'Signing secret saved · paste to replace' : 'whsec_…'} autoComplete="off" aria-label="Stripe webhook signing secret" />
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-gray-400">Pro, $ a month<input className={input} inputMode="decimal" value={pro} onChange={(e) => setPro(e.target.value)} /></label>
        <label className="text-xs text-gray-400">Featured, $ a month<input className={input} inputMode="decimal" value={featured} onChange={(e) => setFeatured(e.target.value)} /></label>
        <label className="text-xs text-gray-400 col-span-2">Platform fee on client card payments (%)<input className={input} type="number" min={0} max={10} step="0.1" inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} /></label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className={`${btn} bg-brand-accent text-black`} disabled={busy} onClick={() => save({ proPrice: Number(pro), featuredPrice: Number(featured), platformFeePct: Number(fee) || 0, ...(secret ? { stripeKey: secret } : {}), ...(hook ? { stripeWebhookSecret: hook } : {}) }, 'Payment settings saved.').then(() => { setSecret(''); setHook(''); })}>Save payment settings</button>
        {keys.stripeKeySet && <button className={`${btn} bg-gray-800 text-white`} disabled={busy} onClick={() => save({ clearStripe: true }, 'Stripe removed. Plans show the waiting list again.')}>Remove Stripe</button>}
      </div>
      {plans && plans.length > 0 && (
        <ul className="text-xs text-gray-300 space-y-1">
          {plans.map((p) => <li key={`${p.companyId}-${p.plan}`}><b className="text-white">{p.name}</b> · {p.plan === 'pro' ? 'Pro' : 'Featured'} · {p.active ? 'active' : p.status}{p.renewsAt ? ` · until ${new Date(p.renewsAt).toLocaleDateString()}` : ''}</li>)}
        </ul>
      )}
    </section>
  );
};

const TextSection: React.FC<{ keys: Keys; busy: boolean; save: SaveFn }> = ({ keys, busy, save }) => {
  const [sid, setSid] = useState(keys.twilioSid);
  const [token, setToken] = useState('');
  const [from, setFrom] = useState(keys.twilioFrom);
  const ready = !!(keys.twilioSid && keys.twilioTokenSet && keys.twilioFrom);
  return (
    <section className="mb-8 space-y-2">
      <h4 className="text-sm font-bold text-gray-200">Text messages (Twilio)</h4>
      <p className="text-xs text-gray-400">Lets Pro firms get new Scout jobs and quote requests by text. Each member confirms their number with a code first. Texts are billed to your Twilio account.</p>
      <input className={input} value={sid} onChange={(e) => setSid(e.target.value)} placeholder="Account SID (AC…)" autoComplete="off" aria-label="Twilio Account SID" spellCheck={false} />
      <input className={input} type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder={keys.twilioTokenSet ? 'Auth token saved · paste to replace' : 'Auth token'} autoComplete="off" aria-label="Twilio auth token" />
      <input className={input} value={from} onChange={(e) => setFrom(e.target.value)} placeholder="Sending number (+1…) or Messaging Service SID (MG…)" aria-label="Twilio sending number" spellCheck={false} />
      <div className="flex flex-wrap gap-2">
        <button className={`${btn} bg-brand-accent text-black`} disabled={busy} onClick={() => save({ twilioSid: sid.trim(), twilioFrom: from.trim(), ...(token ? { twilioToken: token } : {}) }, 'Text message settings saved.').then(() => setToken(''))}>Save text settings</button>
        {ready && <button className={`${btn} bg-gray-800 text-white`} disabled={busy} onClick={() => save({ clearTwilio: true }, 'Text messages turned off.')}>Remove Twilio</button>}
      </div>
      {ready && <TestSend kind="sms" />}
    </section>
  );
};
