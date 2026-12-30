import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { User } from '../../types.ts';
import { ApiError } from '../../services/api.ts';
import { orgService, localDraft, emptyDraft, type OnboardingDraft, type FirmMatch, type CredentialRule, type OnboardingStatus, type Outcome } from '../../services/orgService.ts';
import { Field, Notice, StatusChip, btnPrimary, btnSecondary, inputCls, useCredentialRule } from './ui.tsx';
import { trackUsage } from '../../services/usage.ts';
import { StateSelect, StateMultiSelect, stateLabel } from '../Landing/StateSelect.tsx';
import { FIRM_ROLES, FIRM_SIZES, SURVEY_SERVICES } from '../../data/onboarding.ts';
import { ACADEMY_HOME, ACADEMY_NOTICE, cameFromAcademy, readListPrefill, rememberAcademy, startingDraft } from '../../utils/academy.js';
// Funnel counters: one anonymous count per step per browser session, tagged only with the referring site. No form content is ever sent.
const funnel = (step: 'onboard_start' | 'onboard_search' | 'onboard_details' | 'onboard_signin' | 'onboard_submit') => {
  try { if (sessionStorage.getItem(`ss.funnel.${step}`)) return; sessionStorage.setItem(`ss.funnel.${step}`, '1'); } catch { /* ignore */ }
  trackUsage(step, cameFromAcademy() ? { source: 'academy' } : {});
};

interface Props { user: User | null; authLoading: boolean; onSignIn: () => void; initialIntent?: 'list' | 'job'; search?: string }

const STATUS_COPY: Record<FirmMatch['status'], string> = {
  unclaimed: 'Unclaimed', managed: 'Managed by its team', claim_pending: 'Claim under review', under_review: 'New listing under review',
};

export const OnboardingWizard: React.FC<Props> = ({ user, authLoading, onSignIn, initialIntent, search = '' }) => {
  // Survey Academy links prefill the search; a draft already on this device takes priority. Nothing is submitted.
  const [fromAcademy] = useState(() => rememberAcademy(search));
  const [start] = useState(() => startingDraft(localDraft.read(), readListPrefill(search), emptyDraft(initialIntent)) as { draft: OnboardingDraft; prefilled: boolean });
  const [draft, setDraftState] = useState<OnboardingDraft>(() => {
    const d = start.draft;
    return initialIntent && d.step === 'search' && !start.prefilled ? { ...d, intent: initialIntent } : d;
  });
  const [syncState, setSyncState] = useState<'local' | 'saving' | 'saved' | 'error'>('local');
  const userId = user?.id || null;
  const loadedFor = useRef<string | null>(null);

  // Every change is kept on this device at once; signed-in changes are also saved to the account.
  const setDraft = useCallback((patch: Partial<OnboardingDraft>) => {
    setDraftState((d) => {
      const next = { ...d, ...patch, updatedAt: new Date().toISOString() };
      localDraft.write(next);
      return next;
    });
  }, []);

  // After sign-in, resume whichever copy is newer: this device's or the account's.
  useEffect(() => {
    if (!userId || loadedFor.current === userId) return;
    loadedFor.current = userId;
    orgService.getDraft().then(({ draft: remote }) => {
      setDraftState((local) => {
        if (remote && remote.updatedAt > local.updatedAt) { localDraft.write(remote); return remote; }
        return local;
      });
    }).catch(() => setSyncState('error'));
  }, [userId]);

  useEffect(() => {
    if (!userId || draft.step === 'done' || draft.updatedAt === new Date(0).toISOString()) return;
    setSyncState('saving');
    const timer = setTimeout(() => {
      orgService.saveDraft(draft).then(() => setSyncState('saved')).catch(() => setSyncState('error'));
    }, 700);
    return () => clearTimeout(timer);
  }, [draft, userId]);

  const restart = () => {
    const fresh = emptyDraft(draft.intent);
    localDraft.write(fresh);
    setDraftState(fresh);
    if (userId) orgService.clearDraft().catch(() => {});
  };

  useEffect(() => { funnel('onboard_start'); }, []);
  useEffect(() => { if (draft.query.trim().length >= 2) funnel('onboard_search'); if (draft.step === 'details') funnel('onboard_details'); if (draft.step === 'done') funnel('onboard_submit'); }, [draft.step, draft.query.length >= 2]);
  const steps = ['Find your firm', 'Details', 'Status'];
  const stepIndex = draft.step === 'search' ? 0 : draft.step === 'details' ? 1 : 2;

  return (
    <div className="w-full h-full overflow-y-auto">
      <div className="max-w-2xl mx-auto px-4 py-6 md:py-10 pb-28">
        <h1 className="text-2xl md:text-3xl font-black text-white">List a company or post a job</h1>
        <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="What do you want to do?">
          {([['list', 'List or claim my company'], ['job', 'Post a job']] as const).map(([v, label]) => (
            <button key={v} type="button" role="radio" aria-checked={draft.intent === v} onClick={() => setDraft({ intent: v })}
              className={`min-h-[40px] px-4 rounded-full text-sm font-bold border transition-colors focus-visible:ring-2 focus-visible:ring-brand-accent outline-none ${draft.intent === v ? 'bg-brand-accent text-black border-brand-accent' : 'border-gray-600 text-gray-300 hover:text-white'}`}>
              {label}
            </button>
          ))}
        </div>
        {draft.intent === 'job' && draft.step === 'search' && (
          <p className="mt-3 text-sm text-gray-400">Jobs are posted by a company. Find or add yours first; you can draft the job while your claim is reviewed.</p>
        )}

        <ol className="mt-6 flex items-center gap-2 text-xs font-bold" aria-label="Progress">
          {steps.map((s, i) => (
            <li key={s} aria-current={i === stepIndex ? 'step' : undefined} className={`flex items-center gap-2 ${i === stepIndex ? 'text-brand-accent' : i < stepIndex ? 'text-gray-300' : 'text-gray-600'}`}>
              <span className={`w-6 h-6 rounded-full grid place-items-center border ${i === stepIndex ? 'border-brand-accent' : 'border-gray-600'}`}>{i + 1}</span>
              <span className="hidden sm:inline">{s}</span>
              {i < steps.length - 1 && <span className="w-6 h-px bg-gray-700" aria-hidden="true" />}
            </li>
          ))}
        </ol>

        {start.prefilled && draft.step !== 'done' && <div className="mt-4"><Notice>{ACADEMY_NOTICE}</Notice></div>}

        {!user && !authLoading && draft.step === 'search' && <SignInFirst onSignIn={() => { funnel('onboard_signin'); onSignIn(); }} />}

        {user && <MyFirms />}

        <div className="mt-6">
          {draft.step === 'search' && <SearchStep draft={draft} setDraft={setDraft} user={user} />}
          {draft.step === 'details' && (
            <DetailsStep draft={draft} setDraft={setDraft} user={user} authLoading={authLoading} onSignIn={onSignIn} onRestart={restart} />
          )}
          {draft.step === 'done' && <DoneStep draft={draft} onRestart={restart} fromAcademy={fromAcademy || draft.source === 'academy'} />}
        </div>

        {draft.step !== 'done' && (
          <p className="mt-6 text-xs text-gray-400" aria-live="polite">
            {!user ? (draft.updatedAt !== new Date(0).toISOString() ? 'This draft exists only on this device. Sign in to keep it in your account; you will come back to this step with your answers.' : 'Progress is saved on this device until you sign in.')
              : syncState === 'saving' ? 'Saving…' : syncState === 'saved' ? 'Progress saved to your account.'
              : syncState === 'error' ? 'Could not save to your account. Progress is kept on this device.' : ''}
          </p>
        )}
      </div>
    </div>
  );
};

// ---------- before step 1: an optional sign-in, so it isn't a surprise at submit ----------
const SKIP_KEY = 'ss.onboard.signinLater';
const SignInFirst: React.FC<{ onSignIn: () => void }> = ({ onSignIn }) => {
  const [later, setLater] = useState(() => { try { return !!sessionStorage.getItem(SKIP_KEY); } catch { return false; } });
  if (later) return null;
  const skip = () => { try { sessionStorage.setItem(SKIP_KEY, '1'); } catch { /* private mode */ } setLater(true); };
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 p-3 rounded-xl border border-gray-700 bg-gray-900/60">
      <p className="flex-1 min-w-[12rem] text-sm text-gray-300">You'll need to sign in to submit. Do it now and your answers are saved to your account as you go.</p>
      <div className="flex items-center gap-2">
        <button type="button" className={btnPrimary} onClick={onSignIn}>Sign in</button>
        <button type="button" className="min-h-[40px] px-2 text-sm text-gray-400 hover:text-white underline" onClick={skip}>Later</button>
      </div>
    </div>
  );
};

// ---------- step 1: search before create ----------
const SearchStep: React.FC<{ draft: OnboardingDraft; setDraft: (p: Partial<OnboardingDraft>) => void; user: User | null }> = ({ draft, setDraft, user }) => {
  const [state, setState] = useState<{ status: 'idle' | 'loading' | 'error' | 'done'; results: FirmMatch[]; error?: string }>({ status: 'idle', results: [] });
  const run = useCallback(async () => {
    if (draft.query.trim().length < 2) { setState({ status: 'idle', results: [] }); return; }
    setState((s) => ({ ...s, status: 'loading' }));
    try {
      const { results } = await orgService.search(draft.query.trim(), draft.state);
      setState({ status: 'done', results });
    } catch (e: any) {
      setState({ status: 'error', results: [], error: e.message });
    }
  }, [draft.query, draft.state]);
  useEffect(() => { const t = setTimeout(run, 350); return () => clearTimeout(t); }, [run, user?.id]);

  const choose = (firm: FirmMatch | null, outcome: Outcome) => setDraft({
    firm, outcome, step: 'details',
    form: outcome === 'create' ? { ...draft.form, name: draft.form.name || draft.query.trim(), state: draft.form.state || draft.state } : draft.form,
  });

  return (
    <section aria-labelledby="find-title">
      <h2 id="find-title" className="text-lg font-bold text-white">Is your company already on Surveyor Scout?</h2>
      <form className="mt-3 grid grid-cols-1 sm:grid-cols-[1fr_9rem] gap-2" onSubmit={(e) => { e.preventDefault(); run(); }} role="search">
        <Field label="Company name">
          <input className={inputCls} value={draft.query} autoFocus onChange={(e) => setDraft({ query: e.target.value })} placeholder="e.g. Gulf Coast Geomatics" />
        </Field>
        <Field label="State">
          <StateSelect value={draft.state} onChange={(state) => setDraft({ state })} emptyLabel="Any state" territories compact />
        </Field>
      </form>

      <div className="mt-4 space-y-2" aria-live="polite" aria-busy={state.status === 'loading'}>
        {state.status === 'idle' && <p className="text-sm text-gray-400">Type at least two letters of your company's name.</p>}
        {state.status === 'loading' && <SkeletonRows />}
        {state.status === 'error' && (
          <Notice tone="error">Search failed: {state.error}. <button className="underline font-bold" onClick={run}>Try again</button></Notice>
        )}
        {state.status === 'done' && state.results.length === 0 && (
          <p className="text-sm text-gray-400">No listed company matches “{draft.query.trim()}”{draft.state ? ` in ${draft.state}` : ''}.</p>
        )}
        {state.status === 'done' && state.results.map((f) => <ResultRow key={f.id} firm={f} onChoose={choose} />)}
      </div>

      {state.status === 'done' && (
        <div className="mt-6 p-4 rounded-xl border border-dashed border-gray-600">
          <p className="text-sm font-bold text-white">Not listed?</p>
          <p className="text-xs text-gray-400 mt-1">Create a new listing. We review new listings before they appear in the directory.</p>
          <button type="button" className={`${btnSecondary} mt-3`} onClick={() => choose(null, 'create')}>Create a new listing</button>
        </div>
      )}
    </section>
  );
};

const ResultRow: React.FC<{ firm: FirmMatch; onChoose: (f: FirmMatch, o: Outcome) => void }> = ({ firm, onChoose }) => {
  let action: React.ReactNode;
  if (firm.relation === 'owner') action = <Link className={btnSecondary} to={`/org?firm=${encodeURIComponent(firm.id)}`}>Open workspace</Link>;
  else if (firm.relation === 'draft_creator') action = <Link className={btnSecondary} to={`/org?firm=${encodeURIComponent(firm.id)}`}>Open your draft</Link>;
  else if (firm.relation === 'claim_pending' || firm.relation === 'access_pending') action = <Link className={btnSecondary} to={`/org?firm=${encodeURIComponent(firm.id)}`}>Waiting for review</Link>;
  else if (firm.status === 'managed') action = <button className={btnPrimary} onClick={() => onChoose(firm, 'access')}>Request access</button>;
  else if (firm.status === 'under_review') action = <span className="text-xs text-gray-400">Someone submitted this listing</span>;
  else action = <button className={btnPrimary} onClick={() => onChoose(firm, 'claim')}>Claim this firm</button>;
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-xl bg-gray-900/60 border border-gray-700">
      <div className="flex-1 min-w-0">
        <p className="font-bold text-white truncate">{firm.name}</p>
        <p className="text-xs text-gray-400">{[firm.city, firm.state].filter(Boolean).join(', ') || 'Location not listed'} · <StatusChip tone={firm.status === 'unclaimed' ? 'neutral' : firm.status === 'managed' ? 'good' : 'warn'}>{STATUS_COPY[firm.status]}</StatusChip></p>
        {firm.status === 'claim_pending' && !firm.relation && <p className="text-xs text-amber-300 mt-1">Another claim is under review. You can still claim; moderators compare both.</p>}
      </div>
      <div className="shrink-0">{action}</div>
    </div>
  );
};

// ---------- step 2: details for the chosen outcome ----------
type Dup = { id: string; name: string; city: string; state: string; claimed: boolean };
const DetailsStep: React.FC<{ draft: OnboardingDraft; setDraft: (p: Partial<OnboardingDraft>) => void; user: User | null; authLoading: boolean; onSignIn: () => void; onRestart: () => void }> = ({ draft, setDraft, user, authLoading, onSignIn, onRestart }) => {
  const f = draft.form;
  const firm = draft.firm;
  const outcome = draft.outcome as Outcome;
  const credState = outcome === 'create' ? f.state : firm?.state;
  const rule = useCredentialRule(credState);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [duplicates, setDuplicates] = useState<Dup[] | null>(null);
  const set = (k: string, v: string) => setDraft({ form: { ...f, [k]: v } });
  const picked = (f.serviceChips || '').split('|').filter(Boolean);
  const serviceStates = (f.serviceStates || '').split('|').filter(Boolean);
  // Sign-up asked owners for their role at the firm; start from that.
  useEffect(() => { if (!f.role && user?.firmRole) set('role', user.firmRole); }, [user?.firmRole]);
  const bind = (k: string) => ({ value: f[k] || '', onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => set(k, e.target.value) });

  const submit = async (e: React.FormEvent, confirmDistinct = false) => {
    e.preventDefault();
    if (!user) { funnel('onboard_signin'); onSignIn(); return; }
    setSubmitting(true); setError('');
    try {
      let firmId = firm?.id || '';
      if (outcome === 'claim') {
        await orgService.claim({ companyId: firmId, attest: f.attest === 'true', contactName: f.contactName, role: f.role, phone: f.phone, email: f.email,
          licenseNumber: f.licenseNumber, credentialKind: rule?.kind });
      } else if (outcome === 'access') {
        await orgService.requestAccess({ companyId: firmId, role: f.accessRole || 'recruiter', message: f.message });
      } else {
        const res = await orgService.createListing({ name: f.name, address: { street: f.street, city: f.city, state: f.state, zip: f.zip }, phone: f.phone,
          website: f.website, email: f.email, services: [...picked, ...(f.services || '').split(',').map((x) => x.trim()).filter(Boolean)],
          serviceStates, employeeCount: Number(f.employeeCount) || undefined, contactName: f.contactName, role: f.role, attest: f.attest === 'true',
          licenseNumber: f.licenseNumber, credentialKind: rule?.kind, confirmDistinct });
        firmId = res.company.id;
      }
      setDraft({ step: 'done', firm: firm ? firm : { id: firmId, name: f.name, slug: '', city: f.city, state: f.state, status: 'under_review', relation: 'draft_creator', hidden: true } });
    } catch (err: any) {
      if (err instanceof ApiError && err.details?.duplicates) setDuplicates(err.details.duplicates);
      else if (err instanceof ApiError && err.details?.outcome === 'request_access') { setDraft({ outcome: 'access' }); setError(err.message); }
      else setError(err.message || 'Could not submit.');
    } finally { setSubmitting(false); }
  };

  const title = outcome === 'claim' ? `Claim ${firm?.name}` : outcome === 'access' ? `Request access to ${firm?.name}` : 'Create a new listing';
  const credentialField = (
    <Field label={rule ? rule.label : 'License or registration number'}
      hint={rule ? <>Example: {rule.example}. We check it against the {rule.sourceUrl ? <a className="underline" href={rule.sourceUrl} target="_blank" rel="noopener noreferrer">{rule.source}</a> : rule.source}. This is separate from confirming you own the listing.</> : 'Choose a state first.'}>
      <input className={inputCls} required {...bind('licenseNumber')} autoComplete="off" />
    </Field>
  );
  const contactFields = (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <Field label="Your name"><input className={inputCls} required autoComplete="name" {...bind('contactName')} /></Field>
      <Field label="Your role at the firm">
        <select className={inputCls} {...bind('role')}>
          <option value="">Choose…</option>
          {[...new Set([...FIRM_ROLES, ...(f.role && !FIRM_ROLES.includes(f.role) ? [f.role] : [])])].map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </Field>
      <Field label="Business phone"><input className={inputCls} type="tel" autoComplete="tel" {...bind('phone')} /></Field>
      <Field label="Business email" hint="An address on the firm's website domain speeds up review."><input className={inputCls} type="email" autoComplete="email" {...bind('email')} /></Field>
    </div>
  );
  const attest = (
    <label className="flex items-start gap-2 text-sm text-gray-300">
      <input type="checkbox" className="mt-1 accent-[#ff9900]" checked={f.attest === 'true'} onChange={(e) => set('attest', String(e.target.checked))} required />
      I am authorized to manage this firm's listing.
    </label>
  );

  return (
    <section aria-labelledby="details-title">
      <button type="button" className="text-sm text-gray-400 hover:text-white underline mb-3" onClick={() => setDraft({ step: 'search' })}>← Back to search</button>
      <h2 id="details-title" className="text-lg font-bold text-white">{title}</h2>
      {firm && outcome !== 'create' && <p className="text-xs text-gray-400">{[firm.city, firm.state].filter(Boolean).join(', ')}</p>}

      {duplicates ? (
        <div className="mt-4 space-y-3">
          <Notice tone="warn">A firm with a similar name is already listed in {f.state}. If it's yours, claim it instead of creating a second listing.</Notice>
          {duplicates.map((d) => (
            <div key={d.id} className="flex items-center gap-3 p-3 rounded-xl bg-gray-900/60 border border-gray-700">
              <div className="flex-1"><p className="font-bold text-white">{d.name}</p><p className="text-xs text-gray-400">{d.city}, {d.state}</p></div>
              <button className={btnPrimary} onClick={() => { setDuplicates(null); setDraft({ outcome: d.claimed ? 'access' : 'claim', firm: { id: d.id, name: d.name, slug: '', city: d.city, state: d.state, status: d.claimed ? 'managed' : 'unclaimed', relation: null, hidden: false } }); }}>
                {d.claimed ? 'Request access' : 'Claim this one'}
              </button>
            </div>
          ))}
          <button className={btnSecondary} disabled={submitting} onClick={(e) => submit(e, true)}>It's a different firm — submit for review</button>
        </div>
      ) : (
        <form className="mt-4 space-y-4" onSubmit={submit}>
          {outcome === 'access' && (
            <>
              <Notice>This firm is managed by its team. Your request goes to its owner.</Notice>
              <fieldset>
                <legend className="text-xs font-semibold text-gray-300 mb-2">Access you need</legend>
                <div className="flex flex-wrap gap-2">
                  {[['recruiter', 'Recruiter: post jobs, see applicants'], ['manager', 'Manager: edit profile, jobs, leads']].map(([v, l]) => (
                    <label key={v} className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm cursor-pointer ${(f.accessRole || 'recruiter') === v ? 'border-brand-accent bg-brand-accent/10 text-white' : 'border-gray-700 text-gray-300'}`}>
                      <input type="radio" name="accessRole" value={v} checked={(f.accessRole || 'recruiter') === v} onChange={() => set('accessRole', v)} className="accent-[#ff9900]" />{l}
                    </label>
                  ))}
                </div>
              </fieldset>
              <Field label="Message to the owner (optional)"><textarea className={`${inputCls} min-h-[90px]`} maxLength={1000} {...bind('message')} /></Field>
            </>
          )}
          {outcome === 'claim' && (<>{contactFields}{credentialField}{attest}</>)}
          {outcome === 'create' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Company name" className="sm:col-span-2"><input className={inputCls} required {...bind('name')} /></Field>
                <Field label="Street address" className="sm:col-span-2"><input className={inputCls} autoComplete="street-address" {...bind('street')} /></Field>
                <Field label="City"><input className={inputCls} required autoComplete="address-level2" {...bind('city')} /></Field>
                <div className="grid grid-cols-[1fr_6.5rem] gap-3">
                  <Field label="State">
                    <StateSelect value={f.state || ''} onChange={(v) => set('state', v)} emptyLabel={null} territories compact required />
                  </Field>
                  <Field label="ZIP"><input className={inputCls} autoComplete="postal-code" {...bind('zip')} /></Field>
                </div>
                <Field label="Website"><input className={inputCls} type="url" placeholder="https://" {...bind('website')} /></Field>
                <fieldset className="sm:col-span-2">
                  <legend className="text-xs font-semibold text-gray-300 mb-1">Services</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {SURVEY_SERVICES.map((sv) => {
                      const on = picked.includes(sv);
                      return <button key={sv} type="button" aria-pressed={on} onClick={() => set('serviceChips', (on ? picked.filter((x) => x !== sv) : [...picked, sv]).join('|'))} className={chip(on)}>{sv}</button>;
                    })}
                  </div>
                  <input className={`${inputCls} mt-2`} placeholder="Anything else? Separate with commas" aria-label="Other services" {...bind('services')} />
                </fieldset>
                <div className="sm:col-span-2">
                  <p className="text-xs font-semibold text-gray-300 mb-1">States you cover statewide <span className="font-normal text-gray-400">(optional)</span></p>
                  <StateMultiSelect value={serviceStates} onChange={(v) => set('serviceStates', v.join('|'))} territories label="States you cover statewide" max={20} />
                  <p className="text-xs text-gray-400 mt-1">Most firms leave this empty. You'll set the counties you serve{f.state ? ` in ${stateLabel(f.state)}` : ''} after review.</p>
                </div>
                <fieldset className="sm:col-span-2">
                  <legend className="text-xs font-semibold text-gray-300 mb-1">Firm size</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {FIRM_SIZES.map((z) => {
                      const on = f.employeeCount === String(z.count);
                      return <button key={z.count} type="button" aria-pressed={on} onClick={() => set('employeeCount', on ? '' : String(z.count))} className={chip(on)}>{z.label}</button>;
                    })}
                  </div>
                </fieldset>
              </div>
              {contactFields}{credentialField}{attest}
            </>
          )}

          {error && <Notice tone="error">{error}</Notice>}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            {user ? (
              <button type="submit" className={btnPrimary} disabled={submitting}>{submitting ? 'Submitting…' : outcome === 'access' ? 'Send request' : 'Submit for review'}</button>
            ) : (
              <button type="button" className={btnPrimary} onClick={() => { funnel('onboard_signin'); onSignIn(); }} disabled={authLoading}>{authLoading ? 'Checking your account…' : 'Sign in to submit'}</button>
            )}
            <button type="button" className="text-sm text-gray-400 hover:text-white underline" onClick={onRestart}>Start over</button>
          </div>
        </form>
      )}
    </section>
  );
};

const chip = (on: boolean) => `min-h-[36px] px-3 rounded-full border text-sm transition-colors focus-visible:ring-2 focus-visible:ring-brand-accent outline-none ${on ? 'border-brand-accent bg-brand-accent/10 text-white font-semibold' : 'border-gray-700 text-gray-300 hover:border-gray-500'}`;

const SkeletonRows = () => (
  <div role="status" aria-label="Searching" className="space-y-2">
    {[0, 1, 2].map((i) => <div key={i} className="h-16 rounded-xl bg-gray-800/70 animate-pulse" />)}
  </div>
);

// ---------- step 3: what happens next ----------
const DoneStep: React.FC<{ draft: OnboardingDraft; onRestart: () => void; fromAcademy?: boolean }> = ({ draft, onRestart, fromAcademy }) => {
  const firm = draft.firm;
  const ws = firm ? `/org?firm=${encodeURIComponent(firm.id)}` : '/org';
  const next = draft.outcome === 'access'
    ? ['The firm owner gets your request.', 'Once approved, the firm appears in your workspace with the access you asked for.']
    : draft.outcome === 'claim'
      ? ['A moderator reviews your claim, usually within two business days.', 'Your license number is checked separately against the state board.', 'Meanwhile you can prepare job drafts; they publish once the claim is approved.']
      : ['A moderator reviews the new listing and checks for duplicates.', 'You can keep editing it, add offices and prepare job drafts while you wait.', 'It appears in the directory once approved.'];
  return (
    <section aria-labelledby="done-title" className="space-y-4">
      <Notice tone="success"><span id="done-title" className="font-bold">{draft.outcome === 'access' ? 'Request sent' : 'Submitted for review'}</span>{firm?.name ? ` · ${firm.name}` : ''}</Notice>
      <div>
        <h2 className="text-sm font-bold text-white">What happens next</h2>
        <ol className="mt-2 space-y-1 text-sm text-gray-300 list-decimal list-inside">{next.map((n) => <li key={n}>{n}</li>)}</ol>
      </div>
      <div className="flex flex-wrap gap-2">
        {draft.outcome !== 'access' && <Link className={btnPrimary} to={`${ws}&tab=jobs`}>{draft.intent === 'job' ? 'Draft your first job' : 'Prepare a job draft'}</Link>}
        <Link className={btnSecondary} to={ws}>Open workspace</Link>
        <button className={btnSecondary} onClick={onRestart}>Add another company</button>
      </div>
      {fromAcademy && <a className="inline-block text-sm font-bold text-brand-accent underline" href={ACADEMY_HOME}>Back to Survey Academy</a>}
    </section>
  );
};

// ---------- the signed-in person's firms, claims and requests ----------
const claimTone = (s: string) => (s === 'approved' ? 'good' : s === 'pending' ? 'warn' : 'bad') as 'good' | 'warn' | 'bad';
const MyFirms: React.FC = () => {
  const [data, setData] = useState<OnboardingStatus | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { orgService.status().then(setData).catch((e) => setError(e.message)); }, []);
  const rows = useMemo(() => {
    if (!data) return [];
    const out: { key: string; name: string; label: string; tone: 'good' | 'warn' | 'bad' | 'neutral'; to: string; next: string }[] = [];
    const seen = new Set<string>();
    for (const o of data.organizations) { seen.add(o.id); out.push({ key: o.id, name: o.name, label: o.listingStatus === 'published' ? `You are ${o.role}` : 'Listing under review', tone: 'good', to: `/org?firm=${encodeURIComponent(o.id)}`, next: o.jobDrafts ? `${o.jobDrafts} job draft${o.jobDrafts > 1 ? 's' : ''}` : 'Open workspace' }); }
    for (const c of data.claims) {
      if (seen.has(c.firm.id) || c.status === 'approved') continue; seen.add(c.firm.id);
      out.push({ key: c.id, name: c.firm.name, label: `${c.kind === 'new_listing' ? 'New listing' : 'Claim'}: ${c.status}`, tone: claimTone(c.status), to: `/org?firm=${encodeURIComponent(c.firm.id)}`,
        next: c.status === 'pending' ? 'Prepare a job draft while you wait' : c.reason || 'You can submit a new claim with more detail' });
    }
    for (const r of data.accessRequests) {
      if (seen.has(r.firm.id) || r.status === 'approved') continue;
      out.push({ key: r.id, name: r.firm.name, label: `Access request: ${r.status}`, tone: claimTone(r.status === 'declined' ? 'rejected' : r.status), to: '/list', next: r.status === 'pending' ? 'Waiting for the firm owner' : r.reason || 'Declined by the firm' });
    }
    return out;
  }, [data]);
  if (error) return <div className="mt-6"><Notice tone="error">Could not load your companies: {error}</Notice></div>;
  if (!data) return <div className="mt-6 h-14 rounded-xl bg-gray-800/60 animate-pulse" role="status" aria-label="Loading your companies" />;
  if (!rows.length) return null;
  return (
    <section className="mt-6" aria-labelledby="my-firms-title">
      <h2 id="my-firms-title" className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">Your companies</h2>
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.key}>
            <Link to={r.to} className="flex items-center gap-3 p-3 rounded-xl bg-gray-900/60 border border-gray-700 hover:border-gray-500 focus-visible:ring-2 focus-visible:ring-brand-accent outline-none">
              <span className="flex-1 min-w-0"><span className="block font-bold text-white truncate">{r.name}</span><span className="block text-xs text-gray-400 truncate">{r.next}</span></span>
              <StatusChip tone={r.tone}>{r.label}</StatusChip>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
};
