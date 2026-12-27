import React, { useState } from 'react';
import { lnd, readUtm } from '../../services/toolsService.ts';
import { US_STATES } from '../../utils/usStates.ts';

export type LeadTheme = 'dark' | 'navy' | 'light';

const TIMINGS = [
  { id: 'asap', label: 'As soon as possible' },
  { id: 'two_weeks', label: 'In the next 2 weeks' },
  { id: 'one_month', label: 'Within a month' },
  { id: 'three_months', label: 'In 1–3 months' },
  { id: 'flexible', label: 'Just researching' },
];

const themes: Record<LeadTheme, { field: string; label: string; button: string; muted: string; ok: string }> = {
  dark: { field: 'bg-gray-900 border-gray-700 text-white placeholder-gray-500 focus:border-brand-accent', label: 'text-gray-300', button: 'bg-brand-accent text-black', muted: 'text-gray-400', ok: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200' },
  navy: { field: 'bg-[#0b1220] border-[#26344d] text-[#e5ebf5] placeholder-[#6b7a93] focus:border-[#f59e0b]', label: 'text-[#9aa8bf]', button: 'bg-[#f59e0b] text-[#0b1220]', muted: 'text-[#9aa8bf]', ok: 'bg-[#f59e0b]/10 border-[#f59e0b]/40 text-[#f8c35a]' },
  light: { field: 'bg-white border-stone-300 text-stone-900 placeholder-stone-400 focus:border-emerald-600', label: 'text-stone-600', button: 'bg-emerald-700 text-white', muted: 'text-stone-500', ok: 'bg-emerald-50 border-emerald-200 text-emerald-800' },
};

export interface LeadFormProps {
  source: { kind: 'tool' | 'lp'; slug: string };
  projectType: string;
  defaults?: { city?: string; state?: string; zip?: string };
  button?: string;
  theme?: LeadTheme;
  signedIn: boolean;
  onSignIn: () => void;
  /** Gateway: continue into the app with the visitor's area. */
  onContinue?: (q: string) => void;
  continueLabel?: string;
}

export const LeadForm: React.FC<LeadFormProps> = ({ source, projectType, defaults, button, theme = 'dark', signedIn, onSignIn, onContinue, continueLabel }) => {
  const t = themes[theme];
  const [f, setF] = useState({ name: '', email: '', phone: '', place: defaults?.zip || defaults?.city || '', state: defaults?.state || '', timing: 'two_weeks', message: '', consent: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<null | { text: string; q: string }>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const zip = /^\d{5}$/.test(f.place.trim()) ? f.place.trim() : '';
    const city = zip ? '' : f.place.trim();
    setBusy(true);
    try {
      const r = await lnd.lead({
        kind: source.kind, slug: source.slug, projectType, timing: f.timing, message: f.message, consent: f.consent, utm: readUtm(),
        hp: (e.currentTarget as HTMLFormElement).elements.namedItem('hp') ? ((e.currentTarget as HTMLFormElement).elements.namedItem('hp') as HTMLInputElement).value : '',
        site: { city, zip, state: f.state }, contact: { name: f.name, email: f.email, phone: f.phone },
      });
      const q = zip || (city ? `${city}, ${f.state}` : f.state);
      const text = r.scout
        ? `Request ${r.scout.reference} went to ${r.scout.firmsAlerted} nearby firm${r.scout.firmsAlerted === 1 ? '' : 's'}. You'll hear when one claims it.`
        : r.signedIn
          ? (r.note ? `We saved your request. ${r.note}` : 'We saved your request and will match it with a local surveyor.')
          : 'Thanks! We saved your request and a local surveyor will be in touch.';
      setDone({ text, q });
    } catch (err: any) {
      setError(err?.message || 'Could not send. Try again.');
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className={`rounded-xl border p-5 ${t.ok}`} role="status">
        <p className="font-semibold">{done.text}</p>
        {!signedIn && <p className={`mt-2 text-sm ${t.muted}`}>Want to track replies? <button type="button" onClick={onSignIn} className="underline font-semibold">Sign in</button> and send it again from your account.</p>}
        {onContinue && <button type="button" onClick={() => onContinue(done.q)} className={`mt-4 h-11 px-5 rounded-lg font-bold ${t.button}`}>{continueLabel || 'See surveyors near you'}</button>}
      </div>
    );
  }

  const field = `w-full h-11 px-3 rounded-lg border outline-none text-base sm:text-sm ${t.field}`;
  const lab = `block text-xs font-semibold mb-1 ${t.label}`;
  return (
    <form onSubmit={submit} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <label className="sm:col-span-2"><span className={lab}>Your name</span><input className={field} value={f.name} onChange={set('name')} autoComplete="name" required /></label>
      <label><span className={lab}>Email</span><input className={field} type="email" value={f.email} onChange={set('email')} autoComplete="email" /></label>
      <label><span className={lab}>Phone</span><input className={field} type="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" /></label>
      <label><span className={lab}>City or ZIP</span><input className={field} value={f.place} onChange={set('place')} required /></label>
      <label><span className={lab}>State</span>
        <select className={field} value={f.state} onChange={set('state')} required>
          <option value="">Choose…</option>
          {US_STATES.map(s => <option key={s.abbr} value={s.abbr}>{s.name}</option>)}
        </select>
      </label>
      <label className="sm:col-span-2"><span className={lab}>When do you need it?</span>
        <select className={field} value={f.timing} onChange={set('timing')}>{TIMINGS.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
      </label>
      <label className="sm:col-span-2"><span className={lab}>Anything we should know? (optional)</span>
        <textarea className={`${field} h-20 py-2`} value={f.message} onChange={set('message')} maxLength={2000} />
      </label>
      <label className={`sm:col-span-2 flex items-start gap-2 text-sm ${t.muted}`}>
        <input type="checkbox" className="mt-1" checked={f.consent} onChange={set('consent')} />
        <span>Licensed surveyors may contact me about this request.</span>
      </label>
      {/* Spam trap: people never see or fill this; bots that fill every field are quietly ignored. */}
      <input name="hp" tabIndex={-1} autoComplete="off" aria-hidden="true" defaultValue="" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1 }} />
      {error && <p className="sm:col-span-2 text-sm text-red-400" role="alert">{error}</p>}
      <button type="submit" disabled={busy} className={`sm:col-span-2 h-12 rounded-lg font-bold disabled:opacity-60 ${t.button}`}>{busy ? 'Sending…' : button || 'Request a survey'}</button>
    </form>
  );
};
