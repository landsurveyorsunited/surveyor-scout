import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ownerHub, money, type PaidPlan, type PlanState, type PlanStatus } from '../../services/ownerHub.ts';
import { Field, Notice, StatusChip, LoadingBlock, btnPrimary, btnSecondary, inputCls, fmtDate } from './ui.tsx';

interface Props { firmId: string; firmName: string; defaultEmail?: string; checkoutId?: string | null; onCheckoutSeen?: () => void }

const features = (headStart: number): Record<'free' | PaidPlan, string[]> => ({
  free: ['Claimed listing and quote requests', 'Lead pipeline, quote builder and review requests', 'Email alerts and the weekly summary', 'Insights and ROI'],
  pro: [`New Scout jobs ${headStart} minutes before other firms`, 'Text-message alerts for new jobs and quote requests', 'Everything in Free'],
  featured: ['Your firm leads the Featured surveyors on the home page', 'Labelled "Featured"', 'Never changes the ranked shortlist'],
});
const NAMES: Record<'free' | PaidPlan, string> = { free: 'Free', pro: 'Pro', featured: 'Featured' };

// Stripe Checkout cannot run inside a frame, so it opens in a new tab. The tab is opened during the click
// (before the server answers) so popup blockers allow it.
async function openExternal(get: () => Promise<{ url: string }>): Promise<string | null> {
  const w = window.open('', '_blank');
  try {
    const { url } = await get();
    if (w) { w.location.href = url; return null; }
    return url;
  } catch (e) { w?.close(); throw e; }
}

export const PlanTab: React.FC<Props> = ({ firmId, firmName, defaultEmail, checkoutId, onCheckoutSeen }) => {
  const [st, setSt] = useState<PlanStatus | null>(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);
  const [waitOpen, setWaitOpen] = useState<PaidPlan | null>(null);
  const [planErr, setPlanErr] = useState<{ plan: PaidPlan; text: string } | null>(null);
  const confirmed = useRef(false);
  // Blocks a second click before the disabled state renders.
  const inFlight = useRef(false);

  const load = useCallback((sync = false) => ownerHub.plan(firmId, sync).then((s) => { setSt(s); setErr(''); }).catch((e: any) => setErr(e?.message || 'Could not load your plan')), [firmId]);
  useEffect(() => { load(true); }, [load]);
  // Coming back from the checkout tab: pick up the new plan.
  useEffect(() => { const f = () => load(true); window.addEventListener('focus', f); return () => window.removeEventListener('focus', f); }, [load]);

  useEffect(() => {
    if (!checkoutId || confirmed.current) return;
    confirmed.current = true;
    setMsg({ tone: 'info', text: 'Checking your payment…' });
    ownerHub.confirmCheckout(firmId, checkoutId)
      .then((r) => { setMsg({ tone: 'success', text: `Thanks — ${firmName || 'your firm'} is now on ${NAMES[r.plan.plan]}.` }); load(); })
      .catch((e: any) => setMsg({ tone: 'error', text: e?.message || 'Could not confirm the payment. It may take a minute; reload this tab.' }))
      .finally(() => onCheckoutSeen?.());
  }, [checkoutId, firmId, firmName, load, onCheckoutSeen]);

  if (!st && !err) return <LoadingBlock label="Loading your plan" />;
  if (!st) return <Notice tone="error"><span>{err}</span> <button className="underline font-bold ml-1" onClick={() => load(true)}>Retry</button></Notice>;

  const anyPaid = !!(st.pro?.active || st.featured?.active);
  const f = features(st.headStartMinutes);

  const upgrade = async (plan: PaidPlan) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(plan); setMsg(null); setPlanErr(null); setFallbackUrl(null);
    try {
      const url = await openExternal(() => ownerHub.checkout(firmId, { plan, email: defaultEmail || undefined }));
      if (url) setFallbackUrl(url);
      else setMsg({ tone: 'info', text: 'Checkout opened in a new tab. Come back here when you have paid.' });
    } catch (e: any) { setPlanErr({ plan, text: e?.message || 'Could not start checkout' }); }
    finally { inFlight.current = false; setBusy(null); }
  };
  const manage = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy('billing'); setMsg(null); setPlanErr(null); setFallbackUrl(null);
    try { const url = await openExternal(() => ownerHub.billing(firmId)); if (url) setFallbackUrl(url); }
    catch (e: any) { setMsg({ tone: 'error', text: e?.message || 'Could not open billing' }); }
    finally { inFlight.current = false; setBusy(null); }
  };

  return (
    <div className="space-y-4">
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {fallbackUrl && <Notice tone="info"><a className="underline font-bold" href={fallbackUrl} target="_blank" rel="noopener noreferrer">Open the secure Stripe page</a></Notice>}
      <div className="grid gap-4 md:grid-cols-3 items-start">
        {(['free', 'pro', 'featured'] as const).map((id) => {
          const paid = id === 'free' ? null : id;
          const state: PlanState | null = paid ? st[paid] : null;
          const current = paid ? !!state?.active : !anyPaid;
          return (
            <section key={id} aria-labelledby={`plan-${id}`} className={`p-4 rounded-xl border ${current ? 'border-brand-accent/50 bg-brand-accent/5' : 'border-gray-700 bg-gray-900/40'}`}>
              <div className="flex items-center gap-2">
                <h2 id={`plan-${id}`} className="text-base font-bold text-white">{NAMES[id]}</h2>
                {paid && <span className="text-sm text-gray-300">{money(st.prices[paid])}/month</span>}
                <span className="ml-auto">{current ? <StatusChip tone={state?.pastDue ? 'warn' : 'good'}>{state?.pastDue ? 'Payment due' : 'Current plan'}</StatusChip> : paid && !st.checkoutAvailable ? <StatusChip>Coming soon</StatusChip> : null}</span>
              </div>
              <ul className="mt-3 space-y-1.5 text-sm text-gray-200">
                {f[id].map((x) => <li key={x} className="flex gap-2"><span aria-hidden="true" className="text-brand-accent">✓</span><span>{x}</span></li>)}
              </ul>
              {paid && (
                <div className="mt-4 space-y-2">
                  {state?.active ? (
                    <>
                      {state.renewsAt && <p className="text-xs text-gray-400">{state.cancelAtPeriodEnd ? 'Ends' : 'Renews'} {fmtDate(state.renewsAt)}</p>}
                      {state.pastDue && <p className="text-xs text-amber-300">The last payment failed. Update your card to keep {NAMES[paid]}.</p>}
                    </>
                  ) : st.checkoutAvailable ? (
                    st.canChange ? (
                      <>
                        <button className={`${btnPrimary} w-full`} disabled={!!busy} onClick={() => upgrade(paid)}>{busy === paid ? 'Opening checkout…' : `Upgrade to ${NAMES[paid]}`}</button>
                        {planErr?.plan === paid && <Notice tone="error">{planErr.text}</Notice>}
                      </>
                    ) : <p className="text-xs text-gray-400">Ask an owner or manager to upgrade.</p>
                  ) : st.waitlist.includes(paid) ? (
                    <Notice tone="success">You're on the waiting list.</Notice>
                  ) : waitOpen === paid ? (
                    <WaitlistForm firmId={firmId} plan={paid} defaultEmail={defaultEmail} onCancel={() => setWaitOpen(null)}
                      onDone={() => { setWaitOpen(null); load(); }} />
                  ) : st.canChange ? (
                    <button className={`${btnSecondary} w-full`} onClick={() => setWaitOpen(paid)}>Join the waiting list</button>
                  ) : null}
                  {/* Billing stays reachable after a lapse or cancel, for invoices and card updates. */}
                  {st.canChange && state?.manageable && <button className={`${btnSecondary} w-full`} disabled={!!busy} onClick={manage}>{busy === 'billing' ? 'Opening…' : 'Manage billing'}</button>}
                </div>
              )}
            </section>
          );
        })}
      </div>
      {st.checkoutAvailable && <p className="text-xs text-gray-400">Payments are handled by Stripe. Cancel any time from Manage billing; the plan runs to the end of the month you paid for.</p>}
    </div>
  );
};

const WaitlistForm: React.FC<{ firmId: string; plan: PaidPlan; defaultEmail?: string; onCancel: () => void; onDone: () => void }> = ({ firmId, plan, defaultEmail, onCancel, onDone }) => {
  const [email, setEmail] = useState(defaultEmail || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) { setError('Enter an email'); return; }
    setBusy(true); setError('');
    try { await ownerHub.planInterest(firmId, { plan, email: email.trim() }); onDone(); }
    catch (err: any) { setError(err?.message || 'Could not join the waiting list'); }
    finally { setBusy(false); }
  };
  return (
    <form className="space-y-3" onSubmit={submit}>
      <Field label="Email us when it opens">
        <input type="email" required autoComplete="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
      </Field>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex gap-2">
        <button type="submit" className={btnPrimary} disabled={busy}>{busy ? 'Joining…' : 'Join'}</button>
        <button type="button" className={btnSecondary} onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
    </form>
  );
};
