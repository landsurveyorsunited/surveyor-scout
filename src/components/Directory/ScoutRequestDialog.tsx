import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.ts';
import { Sheet } from '../ui/Sheet.tsx';
import { STATES } from '../../services/orgService.ts';
import { directoryV2, TIMING_LABELS, type ScoutRequest } from '../../services/directoryV2.ts';
import { Field, Notice, btnPrimary, btnSecondary, inputCls } from '../Org/ui.tsx';

interface Props {
  reach: number;
  onClose: () => void;
  onSignIn: () => void;
  defaults?: { project?: string; zip?: string; city?: string; county?: string; state?: string };
}
type Draft = { key: string; projectType: string; timing: string; street: string; city: string; county: string; state: string; zip: string; notes: string; name: string; email: string; phone: string; preferred: string; message: string };
const DRAFT = 'surveyorScoutFindMeDraft';
const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

/** One request, sent to the nearest firms that take requests. The first firm to claim it gets the customer's details. */
export const ScoutRequestDialog: React.FC<Props> = ({ reach, onClose, onSignIn, defaults }) => {
  const { user, isLoading } = useAuth();
  const [projects, setProjects] = useState<{ key: string; label: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState<ScoutRequest | null>(null);
  const [d, setD] = useState<Draft>(() => {
    try { const saved = JSON.parse(localStorage.getItem(DRAFT) || 'null'); if (saved?.key) return saved; } catch { /* ignore */ }
    return { key: newKey(), projectType: defaults?.project && defaults.project !== 'not_sure' ? defaults.project : '', timing: '', street: '', city: defaults?.city || '',
      county: defaults?.county || '', state: defaults?.state || '', zip: defaults?.zip || '', notes: '', name: user?.name || '', email: (user as any)?.email || '', phone: '', preferred: 'email', message: '' };
  });
  // Kept on this device until sent, so signing in midway loses nothing and a retry reuses the same request key.
  useEffect(() => { try { localStorage.setItem(DRAFT, JSON.stringify(d)); } catch { /* storage blocked */ } }, [d]);
  useEffect(() => { directoryV2.projects().then((r) => setProjects(r.projects)).catch(() => setProjects([{ key: 'not_sure', label: "I'm not sure yet" }])); }, []);
  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setD({ ...d, [k]: e.target.value });

  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setError('');
    if (!user) { onSignIn(); return; }
    if (!d.state || (!d.city && !d.zip && !d.county)) return setError('Add where the property is: city, county or ZIP, and the state.');
    if (!d.email && !d.phone) return setError('Add an email or phone number so the firm can reach you.');
    setBusy(true);
    try {
      const r = await directoryV2.sendScoutRequest({ idempotencyKey: d.key, projectType: d.projectType, timing: d.timing,
        site: { street: d.street, city: d.city, county: d.county, state: d.state, zip: d.zip, notes: d.notes },
        contact: { name: d.name, email: d.email, phone: d.phone, preferred: d.preferred }, message: d.message });
      setSent(r.request);
      try { localStorage.removeItem(DRAFT); } catch { /* ignore */ }
    } catch (x: any) { setError(x.message); }
    finally { setBusy(false); }
  };

  return (
    <Sheet
      onClose={onClose}
      size="xl"
      zIndex={100}
      ariaLabel="Find me a surveyor"
      title={<h2 className="text-lg font-bold text-white">{sent ? 'Request sent' : 'Find me a surveyor'}</h2>}
      footer={sent ? (
        <div className="flex gap-2"><Link to="/my-requests" className={btnPrimary} onClick={onClose}>See my requests</Link><button className={btnSecondary} onClick={onClose}>Done</button></div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {user || isLoading ? <button type="submit" form="scout-request-form" className={btnPrimary} disabled={busy || isLoading}>{busy ? 'Sending…' : `Send to ${reach} nearby firm${reach === 1 ? '' : 's'}`}</button>
            : <button type="button" className={btnPrimary} onClick={onSignIn}>Sign in to send</button>}
          <button type="button" className={btnSecondary} disabled={busy} onClick={onClose}>Cancel</button>
        </div>
      )}
      bodyClassName="px-5 pb-5 md:px-6"
    >
      {sent ? (
        <div className="mt-4 space-y-3" role="status">
          <Notice tone="success">Sent to <b>{sent.firmsAlerted}</b> nearby firm{sent.firmsAlerted === 1 ? '' : 's'}. Reference <span className="font-mono font-bold">{sent.reference}</span></Notice>
          <p className="text-sm text-gray-300">The first firm to claim it gets your contact details and will get in touch. We'll notify you when that happens. If nobody claims it within 3 days, it closes.</p>
        </div>
      ) : (
        <form id="scout-request-form" className="mt-4 space-y-4" onSubmit={send}>
          <ol className="grid grid-cols-3 gap-2 text-center text-xs leading-tight text-gray-300">
            {[`We alert the ${reach} nearest firm${reach === 1 ? '' : 's'}`, 'The first to claim it gets the job', 'They contact you'].map((s, i) => (
              <li key={s} className="rounded-lg border border-brand-accent/30 bg-brand-accent/5 px-2 py-2"><span className="block text-brand-accent font-black text-base">{i + 1}</span>{s}</li>
            ))}
          </ol>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="What is the survey for?"><select className={inputCls} required value={d.projectType} onChange={set('projectType')}><option value="">Choose…</option>
              {projects.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}</select></Field>
            <Field label="When do you need it?"><select className={inputCls} required value={d.timing} onChange={set('timing')}><option value="">Choose…</option>
              {Object.entries(TIMING_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-gray-300">Property location</legend>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <Field label="City" className="col-span-2"><input className={inputCls} autoComplete="address-level2" value={d.city} onChange={set('city')} /></Field>
              <Field label="State"><select className={inputCls} required value={d.state} onChange={set('state')}><option value="">—</option>{STATES.map((s) => <option key={s}>{s}</option>)}</select></Field>
              <Field label="ZIP"><input className={inputCls} inputMode="numeric" autoComplete="postal-code" maxLength={5} value={d.zip} onChange={set('zip')} /></Field>
            </div>
            <Field label="Street address (optional)" hint="Only the firm that claims your request sees it."><input className={inputCls} autoComplete="street-address" value={d.street} onChange={set('street')} /></Field>
            <Field label="Site notes (optional)"><textarea className={`${inputCls} min-h-[56px]`} maxLength={1000} value={d.notes} onChange={set('notes')} placeholder="Gate code, corner pins you've found…" /></Field>
          </fieldset>
          <Field label="Describe the project"><textarea className={`${inputCls} min-h-[72px]`} required maxLength={3000} value={d.message} onChange={set('message')} placeholder="What you need surveyed and why (e.g. new fence along the back lot line)" /></Field>
          <fieldset className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <legend className="text-xs font-semibold text-gray-300 mb-1">How should the firm reach you?</legend>
            <Field label="Name"><input className={inputCls} required autoComplete="name" value={d.name} onChange={set('name')} /></Field>
            <Field label="Preferred"><select className={inputCls} value={d.preferred} onChange={set('preferred')}><option value="email">Email</option><option value="phone">Phone call</option><option value="text">Text</option></select></Field>
            <Field label="Email"><input className={inputCls} type="email" autoComplete="email" value={d.email} onChange={set('email')} /></Field>
            <Field label="Phone"><input className={inputCls} type="tel" inputMode="tel" autoComplete="tel" value={d.phone} onChange={set('phone')} /></Field>
          </fieldset>
          <p className="text-xs text-gray-400">Firms see the project, timing, area and your description before claiming. Your name, contact details and street address go only to the firm that claims it.</p>
          {error && <Notice tone="error">{error}</Notice>}
        </form>
      )}
    </Sheet>
  );
};
