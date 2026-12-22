import React, { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../services/api.ts';
import { ownerHub, money, minutesLabel, type Insights, type AlertSettings, type Numbers } from '../../services/ownerHub.ts';
import { NotifyToggle } from '../NotifyToggle.tsx';
import { DemandMap } from './DemandMap.tsx';
import { Field, Notice, LoadingBlock, btnPrimary, btnSecondary, inputCls, fmtDate } from './ui.tsx';

interface Props { firmId: string; caps: string[]; goTo: (tab: string) => void }

const card = 'p-4 rounded-xl border border-gray-700 bg-gray-900/40';
const h2 = 'text-sm font-bold text-white';
const link = 'text-xs underline text-brand-accent hover:text-orange-300 focus-visible:ring-2 focus-visible:ring-brand-accent outline-none rounded';

export const OwnerHome: React.FC<Props> = ({ firmId, caps, goTo }) => {
  const [ins, setIns] = useState<Insights | null>(null);
  const [insErr, setInsErr] = useState<{ status: number; message: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true); setInsErr(null);
    ownerHub.insights(firmId)
      .then((d) => setIns(d))
      .catch((e: any) => { setIns(null); setInsErr({ status: e instanceof ApiError ? e.status : 0, message: e?.message || 'Could not load your numbers' }); })
      .finally(() => setLoading(false));
  }, [firmId]);
  useEffect(() => { load(); }, [load]);

  if (loading) return <LoadingBlock label="Loading your home" />;
  const forbidden = insErr?.status === 403;

  return (
    <div className="space-y-4">
      {insErr && !forbidden && (
        <Notice tone="error">
          <span>{insErr.message}</span>{' '}
          <button className="underline font-bold ml-1" onClick={load}>Retry</button>
        </Notice>
      )}
      {ins && <InsightCards ins={ins} caps={caps} goTo={goTo} />}
      <AlertsCard firmId={firmId} onSaved={() => { ownerHub.insights(firmId).then(setIns).catch(() => {}); }} />
    </div>
  );
};

const InsightCards: React.FC<{ ins: Insights; caps: string[]; goTo: (t: string) => void }> = ({ ins, caps, goTo }) => {
  const gs = ins.gettingStarted;
  const score = Math.max(0, Math.min(100, Math.round(gs?.score ?? 100)));
  const todo = (gs?.steps || []).filter((s) => !s.done);
  const fu = ins.followUps || [];
  const overdue = fu.filter((f) => f.overdue).length;

  return (
    <>
      {score < 100 && (
        <section className="p-4 rounded-xl border border-brand-accent/40 bg-brand-accent/5" aria-labelledby="gs-h">
          <div className="flex items-center gap-3">
            <h2 id="gs-h" className={h2}>Getting started</h2>
            <span className="ml-auto text-xs font-bold text-brand-accent">{score}%</span>
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-gray-800 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={score} aria-labelledby="gs-h">
            <div className="h-full bg-brand-accent rounded-full transition-all" style={{ width: `${score}%` }} />
          </div>
          {todo.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
              {todo.map((s) => (
                <li key={s.key}><button className="text-sm text-gray-100 hover:text-brand-accent underline decoration-gray-600 underline-offset-2 focus-visible:ring-2 focus-visible:ring-brand-accent outline-none rounded" onClick={() => goTo(s.tab)}>○ {s.label}</button></li>
              ))}
            </ul>
          )}
        </section>
      )}

      {fu.length > 0 && (
        <section className={card} aria-labelledby="fu-h">
          <h2 id="fu-h" className={h2}>Follow-ups due {overdue > 0 && <span className="text-amber-300 font-semibold">· {overdue} overdue</span>}</h2>
          <ul className="mt-2 space-y-1">
            {fu.map((f) => (
              <li key={f.inquiryId}>
                <button onClick={() => goTo('leads')} className={`w-full text-left flex flex-wrap items-baseline gap-x-2 px-2 py-1.5 -mx-2 rounded-lg hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-brand-accent outline-none text-sm ${f.overdue ? 'text-amber-200' : 'text-gray-100'}`}>
                  <span className="font-mono text-xs text-gray-400">{f.reference}</span>
                  <span className="flex-1 min-w-0 truncate">{f.projectLabel}</span>
                  <span className={`text-xs ${f.overdue ? 'text-amber-300 font-bold' : 'text-gray-400'}`}>{f.overdue ? 'overdue · ' : ''}{fmtDate(f.followUpAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {ins.numbers && <NumbersCard n={ins.numbers} />}

      <div className="grid gap-4 md:grid-cols-2">
        {ins.roi && (
          <section className={card} aria-labelledby="roi-h">
            <h2 id="roi-h" className={h2}>Won through Surveyor Scout</h2>
            <p className="mt-1 text-2xl font-bold text-brand-accent">{money(ins.roi.wonValue)}</p>
            <p className="text-sm text-gray-300">{ins.roi.wonCount} job{ins.roi.wonCount === 1 ? '' : 's'} all time</p>
            {ins.roi.wonCount === 0 ? (
              <p className="mt-2 text-xs text-gray-400">Mark leads Won with a value in <button className={link} onClick={() => goTo('leads')}>Leads</button> to see this.</p>
            ) : (
              <dl className="mt-2 grid grid-cols-2 gap-2 text-xs">
                <div><dt className="text-gray-400">Last 12 months</dt><dd className="text-white font-bold">{money(ins.roi.wonValue365)} · {ins.roi.wonCount365}</dd></div>
                <div><dt className="text-gray-400">Open quoted</dt><dd className="text-white font-bold">{money(ins.roi.openQuotedValue)}</dd></div>
              </dl>
            )}
            {ins.roi.wonCount === 0 && ins.roi.openQuotedValue > 0 && <p className="mt-1 text-xs text-gray-400">Open quoted: <b className="text-white">{money(ins.roi.openQuotedValue)}</b></p>}
          </section>
        )}

        {ins.response && (
          <section className={card} aria-labelledby="rt-h">
            <h2 id="rt-h" className={h2}>Response time</h2>
            {ins.response.medianMinutes == null ? (
              <p className="mt-1 text-sm text-gray-400">Not enough replies yet</p>
            ) : (
              <>
                <p className="mt-1 text-2xl font-bold text-white">{minutesLabel(ins.response.medianMinutes)}</p>
                <p className="text-xs text-gray-400">your median first reply · {ins.response.sampleSize} request{ins.response.sampleSize === 1 ? '' : 's'}</p>
              </>
            )}
            {ins.response.stateMedianMinutes != null && (
              <p className="mt-2 text-xs text-gray-300">{ins.response.state || 'State'} median: <b className="text-white">{minutesLabel(ins.response.stateMedianMinutes)}</b></p>
            )}
          </section>
        )}

        {ins.scout && (ins.scout.offered > 0 || ins.scout.headStartLost > 0) && (
          <section className={card} aria-labelledby="sc-h">
            <h2 id="sc-h" className={h2}>Scout race</h2>
            <p className="mt-1 text-sm text-gray-300">
              <b className="text-white">{ins.scout.offered}</b> request{ins.scout.offered === 1 ? '' : 's'} near you in the last 30 days: you claimed <b className="text-emerald-300">{ins.scout.claimed}</b>
              , <b className="text-white">{ins.scout.lostToOthers}</b> went to others{ins.scout.lostToOthers > 0 && ins.scout.winnerMedianMinutes != null ? ` (winner took ~${minutesLabel(ins.scout.winnerMedianMinutes)})` : ''}
              , <b className="text-white">{ins.scout.passed}</b> passed, <b className="text-white">{ins.scout.expired}</b> expired.
            </p>
            {ins.scout.headStartLost > 0 && (
              <p className="mt-2 text-xs text-amber-200">{ins.scout.headStartLost} more {ins.scout.headStartLost === 1 ? 'was' : 'were'} claimed by Pro firms during their head start. <button className={link} onClick={() => goTo('plan')}>See Pro</button></p>
            )}
          </section>
        )}

        {ins.reviews && (
          <section className={card} aria-labelledby="rv-h">
            <div className="flex items-center gap-2">
              <h2 id="rv-h" className={h2}>Reviews</h2>
              <button className={`${link} ml-auto`} onClick={() => goTo('reviews')}>Open reviews</button>
            </div>
            {ins.reviews.count === 0 ? <p className="mt-1 text-sm text-gray-400">No reviews yet</p> : (
              <p className="mt-1 text-sm text-gray-300">
                <span className="text-2xl font-bold text-white">{ins.reviews.average != null ? ins.reviews.average.toFixed(1) : '—'}</span>
                <span className="text-brand-accent" aria-hidden="true"> ★</span>
                <span className="ml-2">{ins.reviews.count} review{ins.reviews.count === 1 ? '' : 's'}</span>
                {ins.reviews.last30 > 0 && <span className="text-emerald-300"> · {ins.reviews.last30} new in 30 days</span>}
              </p>
            )}
          </section>
        )}
      </div>

      {ins.demand?.length > 0 && (
        <section className={card} aria-labelledby="dm-h">
          <div className="flex items-center gap-2">
            <h2 id="dm-h" className={h2}>Requests outside your coverage</h2>
            {(caps.length === 0 || caps.includes('areas')) && <button className={`${btnSecondary} ml-auto !min-h-[32px] !px-3 text-xs`} onClick={() => goTo('areas')}>Add to coverage</button>}
          </div>
          <ul className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2 text-sm">
            {ins.demand.slice(0, 8).map((d) => (
              <li key={`${d.state}-${d.county}`} className="flex gap-2"><span className="text-gray-100">{d.county}, {d.state}</span><span className="text-gray-400">— {d.requests} request{d.requests === 1 ? '' : 's'}</span></li>
            ))}
          </ul>
          <DemandMap spots={ins.demand} home={ins.home} />
        </section>
      )}
    </>
  );
};

const NUMBER_ROWS: [keyof Numbers, string][] = [
  ['profileViews', 'Profile views'], ['jobViews', 'Job views'], ['applyClicks', 'Apply clicks'], ['leads', 'Leads'], ['quotes', 'Quotes'],
];

const Change: React.FC<{ now: number; prev: number }> = ({ now, prev }) => {
  if (!prev) return now > 0 ? <span className="text-xs font-bold text-emerald-300">new</span> : <span className="text-xs text-gray-400">—</span>;
  const pct = Math.round(((now - prev) / prev) * 100);
  if (pct === 0) return <span className="text-xs text-gray-400">0%</span>;
  const up = pct > 0;
  return <span className={`text-xs font-bold ${up ? 'text-emerald-300' : 'text-red-300'}`} aria-label={`${up ? 'up' : 'down'} ${Math.abs(pct)}% vs previous 30 days`}>{up ? '▲' : '▼'} {Math.abs(pct)}%</span>;
};

const NumbersCard: React.FC<{ n: Numbers & { prev: Numbers } }> = ({ n }) => (
  <section className={card} aria-labelledby="nm-h">
    <h2 id="nm-h" className={h2}>Last 30 days <span className="text-xs font-normal text-gray-400">vs previous 30</span></h2>
    <dl className="mt-2 grid grid-cols-2 sm:grid-cols-5 gap-3">
      {NUMBER_ROWS.map(([k, label]) => (
        <div key={k}>
          <dt className="text-xs text-gray-400">{label}</dt>
          <dd className="flex items-baseline gap-1.5"><span className="text-lg font-bold text-white">{(n[k] ?? 0).toLocaleString()}</span><Change now={n[k] ?? 0} prev={n.prev?.[k] ?? 0} /></dd>
        </div>
      ))}
    </dl>
  </section>
);

const AlertsCard: React.FC<{ firmId: string; onSaved?: () => void }> = ({ firmId, onSaved }) => {
  const [s, setS] = useState<AlertSettings | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(() => {
    setError(''); setS(null);
    ownerHub.alerts(firmId).then(setS).catch((e: any) => setError(e?.message || 'Could not load alert settings'));
  }, [firmId]);
  useEffect(() => { load(); }, [load]);

  const set = <K extends keyof AlertSettings>(k: K, v: AlertSettings[K]) => { setS((p) => (p ? { ...p, [k]: v } : p)); setMsg(null); };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!s) return;
    setBusy(true); setMsg(null);
    try {
      const body: Parameters<typeof ownerHub.saveAlerts>[1] = { email: s.email.trim(), scoutEmail: s.scoutEmail, quoteEmail: s.quoteEmail, digest: s.digest };
      if (s.phoneVerified) { body.smsScout = s.smsScout; body.smsQuote = s.smsQuote; }
      if (s.canEditAutoReply) body.autoReply = s.autoReply;
      const saved = await ownerHub.saveAlerts(firmId, body);
      if (saved && typeof saved === 'object') setS(saved);
      setMsg({ tone: 'success', text: 'Alerts saved' });
      onSaved?.();
    } catch (err: any) {
      setMsg({ tone: 'error', text: err?.message || 'Could not save' });
    } finally { setBusy(false); }
  };

  return (
    <section className={card} aria-labelledby="al-h">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="al-h" className={h2}>Alerts</h2>
        <NotifyToggle label="Notify me about new leads" className="ml-auto" />
      </div>
      {error ? (
        <div className="mt-3"><Notice tone="error"><span>{error}</span> <button className="underline font-bold ml-1" onClick={load}>Retry</button></Notice></div>
      ) : !s ? (
        <div className="mt-3 h-24 rounded-lg bg-gray-800/70 animate-pulse" role="status" aria-label="Loading alert settings" />
      ) : (
        <form className="mt-3 space-y-3" onSubmit={save}>
          <Field label="Email for alerts">
            <input type="email" className={inputCls} value={s.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" placeholder="you@company.com" />
          </Field>
          {!s.emailAvailable && <p className="text-xs text-gray-400">Email delivery isn't set up on this site yet; you'll get websim notifications.</p>}
          <fieldset className="space-y-1.5">
            <legend className="sr-only">Alert types</legend>
            {([['scoutEmail', 'Email me new Scout jobs near us'], ['quoteEmail', 'Email me new quote requests'], ['digest', 'Weekly summary']] as const).map(([k, label]) => (
              <label key={k} className="flex items-center gap-2 text-sm text-gray-100 cursor-pointer">
                <input type="checkbox" className="h-4 w-4 accent-brand-accent" checked={!!s[k]} onChange={(e) => set(k, e.target.checked)} />
                {label}
              </label>
            ))}
          </fieldset>
          <TextAlerts firmId={firmId} s={s} onChange={(next) => { setS(next); onSaved?.(); }} setFlag={(k, v) => set(k, v)} />
          {s.canEditAutoReply && (
            <Field label="Automatic first reply to new quote requests" hint={`${(s.autoReply || '').length}/1000`}>
              <textarea className={`${inputCls} min-h-[84px]`} maxLength={1000} rows={3} value={s.autoReply || ''} onChange={(e) => set('autoReply', e.target.value)} placeholder="Thanks for your request — we'll call you within one business day." />
            </Field>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className={btnPrimary} disabled={busy}>{busy ? 'Saving…' : 'Save alerts'}</button>
            {msg && <span role={msg.tone === 'error' ? 'alert' : 'status'} className={`text-sm ${msg.tone === 'error' ? 'text-red-300' : 'text-emerald-300'}`}>{msg.text}</span>}
          </div>
        </form>
      )}
    </section>
  );
};

/** Text-message alerts: Pro only, and only to a number the member confirmed with a code. */
const TextAlerts: React.FC<{ firmId: string; s: AlertSettings; onChange: (s: AlertSettings) => void; setFlag: (k: 'smsScout' | 'smsQuote', v: boolean) => void }> = ({ firmId, s, onChange, setFlag }) => {
  const [phone, setPhone] = useState(s.phone || '');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!s.smsAvailable) return null;
  if (!s.isPro) return <p className="text-xs text-gray-400">Text-message alerts come with Pro.</p>;
  const sendCode = async () => {
    setBusy(true); setErr('');
    try { const r = await ownerHub.phoneCode(firmId, phone); setPhone(r.phone); setSent(true); }
    catch (e: any) { setErr(e?.message || 'Could not send the code'); } finally { setBusy(false); }
  };
  const verify = async () => {
    setBusy(true); setErr('');
    try { onChange(await ownerHub.phoneVerify(firmId, code)); setSent(false); setCode(''); }
    catch (e: any) { setErr(e?.message || 'Could not confirm'); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true); setErr('');
    try { onChange(await ownerHub.saveAlerts(firmId, { phone: '' })); setPhone(''); }
    catch (e: any) { setErr(e?.message || 'Could not remove'); } finally { setBusy(false); }
  };
  return (
    <fieldset className="space-y-2 pt-1">
      <legend className="text-sm font-semibold text-gray-100">Text messages</legend>
      {s.phoneVerified && !sent ? (
        <>
          <p className="text-sm text-gray-300">To <b className="text-white">{s.phone}</b> <button type="button" className={link} disabled={busy} onClick={remove}>Remove</button></p>
          {([['smsScout', 'Text me new Scout jobs'], ['smsQuote', 'Text me new quote requests']] as const).map(([k, label]) => (
            <label key={k} className="flex items-center gap-2 text-sm text-gray-100 cursor-pointer">
              <input type="checkbox" className="h-4 w-4 accent-brand-accent" checked={!!s[k]} onChange={(e) => setFlag(k, e.target.checked)} />{label}
            </label>
          ))}
        </>
      ) : !sent ? (
        <div className="flex gap-2">
          <input type="tel" className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 512 555 0100" autoComplete="tel" aria-label="Mobile number" />
          <button type="button" className={`${btnSecondary} shrink-0`} disabled={busy || phone.replace(/\D/g, '').length < 8} onClick={sendCode}>{busy ? 'Sending…' : 'Send code'}</button>
        </div>
      ) : (
        <div className="flex gap-2">
          <input inputMode="numeric" className={inputCls} value={code} onChange={(e) => setCode(e.target.value)} placeholder="6-digit code" autoComplete="one-time-code" aria-label="Code from the text" maxLength={6} autoFocus />
          <button type="button" className={`${btnPrimary} shrink-0`} disabled={busy || code.length < 6} onClick={verify}>{busy ? 'Checking…' : 'Confirm'}</button>
          <button type="button" className={`${btnSecondary} shrink-0`} disabled={busy} onClick={() => setSent(false)}>Back</button>
        </div>
      )}
      {err && <p role="alert" className="text-xs text-red-300">{err}</p>}
    </fieldset>
  );
};
