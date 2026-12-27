import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.ts';
import { Sheet } from '../ui/Sheet.tsx';
import { fileToDataUrl, MAX_UPLOAD_BYTES } from '../../services/api.ts';
import { STATES } from '../../services/orgService.ts';
import { directoryV2, TIMING_LABELS } from '../../services/directoryV2.ts';
import { Field, Notice, btnPrimary, btnSecondary, inputCls } from '../Org/ui.tsx';

interface Props { firm: { id: string; name: string }; onClose: () => void; onSignIn: () => void; defaults?: { project?: string; zip?: string; city?: string; county?: string; state?: string } }
type Draft = { key: string; savedAt?: number; projectType: string; timing: string; street: string; city: string; county: string; state: string; zip: string; parcel: string; notes: string; name: string; email: string; phone: string; preferred: string; message: string };
const draftKey = (firmId: string) => `surveyorScoutQuoteDraft:${firmId}`;
const DRAFT_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

/** Request a quote from one firm. The review step lists exactly what that firm receives before anything is sent. */
export const QuoteRequestDialog: React.FC<Props> = ({ firm, onClose, onSignIn, defaults }) => {
  const { user, isLoading } = useAuth();
  const [info, setInfo] = useState<any>(null);
  const [infoError, setInfoError] = useState('');
  const [step, setStep] = useState<'form' | 'review' | 'sent'>('form');
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<any>(null);
  const [needAddress, setNeedAddress] = useState(false);
  const [addDocs, setAddDocs] = useState(false);
  const [d, setD] = useState<Draft>(() => {
    const fresh: Draft = { key: newKey(), projectType: defaults?.project && defaults.project !== 'not_sure' ? defaults.project : '', timing: '', street: '', city: defaults?.city || '', county: defaults?.county || '',
      state: defaults?.state || '', zip: defaults?.zip || '', parcel: '', notes: '', name: user?.name || '', email: (user as any)?.email || '', phone: '', preferred: 'email', message: '' };
    try {
      const saved = JSON.parse(localStorage.getItem(draftKey(firm.id)) || 'null');
      if (saved?.key && saved.savedAt && Date.now() - saved.savedAt < DRAFT_MAX_AGE) {
        // The page's current search (a new property) wins over where the old draft was.
        const hasLoc = !!(defaults && (defaults.city || defaults.zip || defaults.county || defaults.state));
        const moved = hasLoc && ['city', 'county', 'state', 'zip'].some((k) => ((defaults as any)[k] || '') !== (saved[k] || ''));
        const loc = moved ? { city: defaults!.city || '', county: defaults!.county || '', state: defaults!.state || '', zip: defaults!.zip || '', street: '', parcel: '', notes: '' } : {};
        const project = defaults?.project && defaults.project !== 'not_sure' ? { projectType: defaults.project } : {};
        return { ...saved, ...loc, ...project, name: saved.name || fresh.name, email: saved.email || fresh.email };
      }
      if (saved) localStorage.removeItem(draftKey(firm.id));
    } catch { /* ignore */ }
    return fresh;
  });
  // Name/email from the account, once it loads, if the person hasn't typed their own.
  useEffect(() => {
    if (!user) return;
    setD((p) => (p.name && p.email) ? p : { ...p, name: p.name || user.name || '', email: p.email || (user as any).email || '' });
  }, [user]);
  // Kept on this device (for up to 7 days) until sent, so signing in or a dropped connection loses nothing (and reuses the same request key).
  useEffect(() => { if (step === 'sent') return; try { localStorage.setItem(draftKey(firm.id), JSON.stringify({ ...d, savedAt: Date.now() })); } catch { /* storage blocked */ } }, [d, firm.id, step]);
  useEffect(() => { directoryV2.inquiryInfo(firm.id).then(setInfo).catch((e) => setInfoError(e.message)); }, [firm.id]);

  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setD({ ...d, [k]: e.target.value });
  const projectLabel = info?.projects?.find((p: any) => p.key === d.projectType)?.label || '';
  const toReview = (e: React.FormEvent) => {
    e.preventDefault(); setError('');
    if (!d.projectType || !d.timing) return setError('Choose what the survey is for and when you need it.');
    if (!d.state || (!d.city && !d.zip && !d.county)) return setError('Add where the property is: city, county or ZIP, and the state.');
    if (!d.name || (!d.email && !d.phone)) return setError('Add your name and an email or phone number.');
    if (!d.message.trim()) return setError('Describe the project in a sentence or two.');
    const big = files.find((f) => f.size > MAX_UPLOAD_BYTES);
    if (big) return setError(`${big.name} is larger than 2 MB.`);
    setStep('review');
  };
  // Close this sheet first: the sign-in dialog would otherwise open behind it (the draft stays saved on this device).
  const signIn = () => { onClose(); onSignIn(); };
  const send = async () => {
    if (!user) { signIn(); return; }
    setBusy(true); setError('');
    try {
      const documents = await Promise.all(files.map(async (f) => ({ name: f.name, dataUrl: await fileToDataUrl(f) })));
      const r = await directoryV2.sendInquiry(firm.id, { idempotencyKey: d.key, projectType: d.projectType, timing: d.timing,
        site: { street: needAddress ? d.street : '', city: d.city, county: d.county, state: d.state, zip: d.zip, parcel: d.parcel, notes: d.notes },
        contact: { name: d.name, email: d.email, phone: d.phone, preferred: d.preferred }, message: d.message, documents: addDocs ? documents : [] });
      setResult(r.inquiry); setStep('sent');
      try { localStorage.removeItem(draftKey(firm.id)); } catch { /* ignore */ }
    } catch (e: any) { setError(`${e.message} Your request was not lost: press Send again to retry. It will only be sent once.`); }
    finally { setBusy(false); }
  };

  return (
    <Sheet
      onClose={onClose}
      size="xl"
      zIndex={100}
      ariaLabel={`Request a quote from ${firm.name}`}
      title={<h2 id="quote-title" className="text-lg font-bold text-white">Request a quote from {firm.name}</h2>}
      footer={step === 'form' && (!info || info.canReceive) ? (
        <div className="flex gap-2"><button type="submit" form="quote-request-form" className={btnPrimary}>Review before sending</button><button type="button" className={btnSecondary} onClick={onClose}>Cancel</button></div>
      ) : step === 'review' ? (
        <div className="flex flex-wrap gap-2">
          {user ? <button className={btnPrimary} disabled={busy} onClick={send}>{busy ? 'Sending…' : `Send to ${firm.name}`}</button>
            : <button className={btnPrimary} disabled={isLoading} onClick={signIn}>Sign in to send</button>}
          <button className={btnSecondary} disabled={busy} onClick={() => setStep('form')}>Edit</button>
        </div>
      ) : step === 'sent' && result ? (
        <div className="flex gap-2"><Link to="/my-requests" className={btnPrimary} onClick={onClose}>See my requests</Link><button className={btnSecondary} onClick={onClose}>Done</button></div>
      ) : undefined}
      bodyClassName="px-5 pb-5 md:px-6"
    >
        {infoError && <div className="mt-3"><Notice tone="error">{infoError}</Notice></div>}
        {info && !info.canReceive && <div className="mt-3"><Notice tone="warn">{info.intake?.status === 'not_accepting' ? `${firm.name} has paused new requests.` : `${firm.name} doesn't take requests through Surveyor Scout.`} {info.firm?.phone ? <a className="underline font-bold" href={`tel:${info.firm.phone.replace(/[^\d+]/g, '')}`}>Call {info.firm.phone}</a> : 'Use the contact details on their page.'}</Notice></div>}

        {step === 'form' && (!info || info.canReceive) && (
          <form id="quote-request-form" className="mt-4 space-y-4" onSubmit={toReview}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="What is the survey for?"><select className={inputCls} required value={d.projectType} onChange={set('projectType')}><option value="">Choose…</option>
                {(info?.projects || []).map((p: any) => <option key={p.key} value={p.key}>{p.label}</option>)}</select></Field>
              <Field label="When do you need it?"><select className={inputCls} required value={d.timing} onChange={set('timing')}><option value="">Choose…</option>
                {Object.entries(TIMING_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
            </div>
            <fieldset className="space-y-2">
              <legend className="text-xs font-semibold text-gray-300">Property location</legend>
              <label className="flex items-start gap-2 text-sm text-gray-200 min-h-[44px] md:min-h-0"><input type="checkbox" className="mt-1 w-4 h-4 accent-[#ff9900]" checked={needAddress} onChange={(e) => setNeedAddress(e.target.checked)} />
                <span>Share the street address now<span className="block text-xs text-gray-400">Only if the firm needs it to quote. Otherwise they can ask for it later.</span></span></label>
              {needAddress && <Field label="Street address (shared only with this firm)"><input className={inputCls} autoComplete="street-address" value={d.street} onChange={set('street')} /></Field>}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <Field label="City" className="col-span-2"><input className={inputCls} autoComplete="address-level2" value={d.city} onChange={set('city')} /></Field>
                <Field label="State"><select className={inputCls} required value={d.state} onChange={set('state')}><option value="">—</option>{STATES.map((s) => <option key={s}>{s}</option>)}</select></Field>
                <Field label="ZIP"><input className={inputCls} inputMode="numeric" autoComplete="postal-code" maxLength={5} value={d.zip} onChange={set('zip')} /></Field>
                <Field label="County" className="col-span-2"><input className={inputCls} value={d.county} onChange={set('county')} /></Field>
                <Field label="Parcel number (optional)" className="col-span-2"><input className={inputCls} value={d.parcel} onChange={set('parcel')} /></Field>
              </div>
              <Field label="Site notes (optional)"><textarea className={`${inputCls} min-h-[60px]`} maxLength={1000} value={d.notes} onChange={set('notes')} placeholder="Gate code, dogs, corner pins you've found…" /></Field>
            </fieldset>
            <fieldset className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <legend className="text-xs font-semibold text-gray-300 mb-1">How should they reach you?</legend>
              <Field label="Name"><input className={inputCls} required autoComplete="name" value={d.name} onChange={set('name')} /></Field>
              <Field label="Preferred"><select className={inputCls} value={d.preferred} onChange={set('preferred')}><option value="email">Email</option><option value="phone">Phone call</option><option value="text">Text</option></select></Field>
              <Field label="Email"><input className={inputCls} type="email" autoComplete="email" value={d.email} onChange={set('email')} /></Field>
              <Field label="Phone"><input className={inputCls} type="tel" inputMode="tel" autoComplete="tel" value={d.phone} onChange={set('phone')} /></Field>
            </fieldset>
            <Field label="Describe the project"><textarea className={`${inputCls} min-h-[80px]`} required maxLength={3000} value={d.message} onChange={set('message')} placeholder="What you need surveyed and why (e.g. new fence along the back lot line)" /></Field>
            <label className="flex items-center gap-2 text-sm text-gray-200 min-h-[44px] md:min-h-0"><input type="checkbox" className="w-4 h-4 accent-[#ff9900]" checked={addDocs} onChange={(e) => setAddDocs(e.target.checked)} />Attach documents (plat, deed, photo)</label>
            {addDocs && <Field label="Documents (up to 3, 2 MB each)" hint="Only this firm's quote staff can open them.">
              <input type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.txt" className="block text-sm text-gray-300"
                onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, 3))} />
            </Field>}
            {error && <Notice tone="error">{error}</Notice>}
          </form>
        )}

        {step === 'review' && (
          <div className="mt-4 space-y-4">
            <section className="p-3 rounded-lg border border-brand-accent/40 bg-brand-accent/5">
              <h3 className="text-sm font-bold text-white">{firm.name} will receive</h3>
              <dl className="mt-2 grid grid-cols-[7.5rem_1fr] gap-x-3 gap-y-1 text-sm">
                <dt className="text-gray-400">Project</dt><dd className="text-gray-100">{projectLabel}</dd>
                <dt className="text-gray-400">Timing</dt><dd className="text-gray-100">{TIMING_LABELS[d.timing]}</dd>
                <dt className="text-gray-400">Property</dt><dd className="text-gray-100">{[needAddress ? d.street : '', d.city, d.county && `${d.county} County`, d.state, d.zip].filter(Boolean).join(', ')}{d.parcel ? ` · parcel ${d.parcel}` : ''}</dd>
                {d.notes && <><dt className="text-gray-400">Site notes</dt><dd className="text-gray-100 break-words">{d.notes}</dd></>}
                <dt className="text-gray-400">Your contact</dt><dd className="text-gray-100">{[d.name, d.email, d.phone].filter(Boolean).join(' · ')} (prefers {d.preferred})</dd>
                {d.message && <><dt className="text-gray-400">Message</dt><dd className="text-gray-100 break-words">{d.message}</dd></>}
                <dt className="text-gray-400">Documents</dt><dd className="text-gray-100">{addDocs && files.length ? files.map((f) => f.name).join(', ') : 'None'}</dd>
              </dl>
              <p className="text-xs text-gray-400 mt-2">{info?.routing || ''} Only people {firm.name} has given quote access can see it; their recruiters and other firms cannot.</p>
            </section>
            <p className="text-xs text-gray-400">Surveyor Scout staff see only the reference number, the firm's name and whether delivery worked, so they can fix delivery problems.</p>
            {error && <Notice tone="error">{error}</Notice>}
            {!user && <p className="text-xs text-gray-400">You need a free websim account so you can follow the request. Your answers stay saved on this device.</p>}
          </div>
        )}

        {step === 'sent' && result && (
          <div className="mt-4 space-y-3" role="status">
            <Notice tone="success"><span className="font-bold">Request sent.</span> Reference <span className="font-mono font-bold">{result.reference}</span></Notice>
            <p className="text-sm text-gray-300">{firm.name} has your request. You'll get a notification when they reply, and you can check the status any time.</p>
            {result.failedDocuments?.length > 0 && <Notice tone="warn">These documents could not be attached: {result.failedDocuments.map((f: any) => `${f.name} (${f.error})`).join(', ')}</Notice>}
          </div>
        )}
    </Sheet>
  );
};
