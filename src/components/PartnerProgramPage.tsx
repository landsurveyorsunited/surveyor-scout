import React, { useState } from 'react';
import { Check } from 'lucide-react';
import type { User } from '../types.ts';
import { api } from '../services/api.ts';
import { US_STATES } from '../utils/usStates.ts';
import { inputCls } from './Career/Page.tsx';
import { Link } from 'react-router-dom';
import { usePartnerPrograms } from './Studio/studioApi.ts';

type Kind = 'recruiter' | 'vendor';
interface Field { key: string; label: string; type?: 'text' | 'textarea' | 'select' | 'checks'; options?: string[]; required?: boolean; placeholder?: string }

const PROGRAMS: Record<Kind, { title: string; pitch: string; companyLabel: string; fields: Field[] }> = {
  recruiter: {
    title: 'Recruiters',
    pitch: 'Place surveyors, party chiefs and CAD techs with the firms hiring on Surveyor Scout.',
    companyLabel: 'Agency or company',
    fields: [
      { key: 'recruiterType', label: 'You recruit as', type: 'select', required: true, options: ['Independent recruiter', 'Agency recruiter', 'In-house recruiter at a survey firm', 'Staffing firm'] },
      { key: 'experience', label: 'Years recruiting in surveying, geospatial or AEC', type: 'select', options: ['Less than 1', '1–3', '3–5', '5–10', '10+'] },
      { key: 'specialties', label: 'Roles you place', type: 'checks', options: ['Licensed surveyors (PLS/RLS)', 'Survey technicians', 'Party chiefs', 'CAD / drafting', 'GIS & mapping', 'Project managers'] },
      { key: 'regions', label: 'States or regions you cover', placeholder: 'e.g. TX, OK, the Southeast' },
      { key: 'linkedin', label: 'LinkedIn profile', placeholder: 'https://linkedin.com/in/…' },
      { key: 'about', label: 'Tell us about your placements', type: 'textarea', placeholder: 'Recent placements, firms you work with, how you find candidates' },
    ],
  },
  vendor: {
    title: 'Vendors',
    pitch: 'Sell instruments, software, supplies and services to surveyors in the Surveyor Scout marketplace.',
    companyLabel: 'Company',
    fields: [
      { key: 'vendorType', label: 'You are a', type: 'select', required: true, options: ['Manufacturer', 'Authorized dealer', 'Reseller of used equipment', 'Software company', 'Service provider (calibration, repair, training)'] },
      { key: 'categories', label: 'What you sell', type: 'checks', options: ['GNSS / GPS', 'Total stations', 'Scanners & LiDAR', 'Drones', 'Software', 'Field supplies', 'Calibration & repair', 'Training'] },
      { key: 'brands', label: 'Brands you carry', placeholder: 'e.g. Trimble, Leica, Topcon' },
      { key: 'shipsTo', label: 'Where you ship or serve', placeholder: 'Nationwide, or a list of states' },
      { key: 'about', label: 'Tell us about your business', type: 'textarea', placeholder: 'Years in business, typical customers, warranty and returns' },
    ],
  },
};

const gold = 'text-[#e8c766]';
const labelCls = 'block text-xs font-semibold text-gray-300 mb-1';

const Waitlist: React.FC<{ kind: Kind; user: User | null }> = ({ kind, user }) => {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      const r = await api<{ updated: boolean; position?: number }>(`/api/partners/${kind}`, { body: { type: 'waitlist', email } });
      setMsg({ ok: true, text: r.updated ? "You're already on the list. We'll be in touch." : `You're on the list${r.position ? ` (#${r.position})` : ''}. We'll email you at launch.` });
    } catch (x: any) { setMsg({ ok: false, text: x.message }); } finally { setBusy(false); }
  };
  if (msg?.ok) return <p className="flex items-center gap-2 text-sm text-emerald-300" role="status"><Check size={16} /> {msg.text}</p>;
  return (
    <form onSubmit={submit} className="flex flex-col sm:flex-row gap-2">
      <input type="email" required className={`${inputCls} flex-1`} placeholder={user ? 'Your email' : 'you@example.com'} value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email for the waiting list" />
      <button disabled={busy} className="h-10 px-4 rounded-lg font-bold text-sm btn-gold-shimmer text-black disabled:opacity-60 whitespace-nowrap">{busy ? 'Joining…' : 'Join the waiting list'}</button>
      {msg && <p className="text-xs text-red-400 sm:basis-full" role="alert">{msg.text}</p>}
    </form>
  );
};

const Application: React.FC<{ kind: Kind; user: User | null }> = ({ kind, user }) => {
  const prog = PROGRAMS[kind];
  const [base, setBase] = useState({ name: user?.name || '', email: '', company: '', website: '', phone: '', state: '' });
  const [details, setDetails] = useState<Record<string, string | string[]>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof base) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setBase((b) => ({ ...b, [k]: e.target.value }));
  const toggle = (k: string, v: string) => setDetails((d) => {
    const cur = Array.isArray(d[k]) ? (d[k] as string[]) : [];
    return { ...d, [k]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] };
  });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await api(`/api/partners/${kind}`, { body: { type: 'application', ...base, details } }); setDone(true); }
    catch (x: any) { setError(x.message); } finally { setBusy(false); }
  };
  if (done) {
    return (
      <div className="rounded-xl border border-emerald-700/50 bg-emerald-900/20 p-5 text-sm text-emerald-200" role="status">
        <p className="font-bold text-white mb-1">Application received</p>
        Our team reviews every application before launch and will contact you at {base.email}.
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid sm:grid-cols-2 gap-3">
        <label><span className={labelCls}>Full name *</span><input required className={inputCls} value={base.name} onChange={set('name')} /></label>
        <label><span className={labelCls}>Email *</span><input required type="email" className={inputCls} value={base.email} onChange={set('email')} /></label>
        <label><span className={labelCls}>{prog.companyLabel}</span><input className={inputCls} value={base.company} onChange={set('company')} /></label>
        <label><span className={labelCls}>Website</span><input className={inputCls} value={base.website} onChange={set('website')} placeholder="https://" /></label>
        <label><span className={labelCls}>Phone</span><input type="tel" className={inputCls} value={base.phone} onChange={set('phone')} /></label>
        <label><span className={labelCls}>Home state</span>
          <select className={inputCls} value={base.state} onChange={set('state')}>
            <option value="">Select…</option>
            {US_STATES.map((s) => <option key={s.abbr} value={s.abbr}>{s.name}</option>)}
          </select>
        </label>
      </div>
      {prog.fields.map((f) => (
        <div key={f.key}>
          {f.type === 'checks' ? (
            <fieldset>
              <legend className={labelCls}>{f.label}</legend>
              <div className="flex flex-wrap gap-2">
                {f.options!.map((o) => {
                  const on = Array.isArray(details[f.key]) && (details[f.key] as string[]).includes(o);
                  return (
                    <button type="button" key={o} aria-pressed={on} onClick={() => toggle(f.key, o)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${on ? 'bg-[#d4af37] text-black border-[#d4af37]' : 'border-gray-700 text-gray-300 hover:border-[#d4af37]/70'}`}>{o}</button>
                  );
                })}
              </div>
            </fieldset>
          ) : (
            <label className="block">
              <span className={labelCls}>{f.label}{f.required && ' *'}</span>
              {f.type === 'select' ? (
                <select required={f.required} className={inputCls} value={(details[f.key] as string) || ''} onChange={(e) => setDetails((d) => ({ ...d, [f.key]: e.target.value }))}>
                  <option value="">Select…</option>
                  {f.options!.map((o) => <option key={o}>{o}</option>)}
                </select>
              ) : f.type === 'textarea' ? (
                <textarea rows={4} className={`${inputCls} h-auto py-2`} placeholder={f.placeholder} value={(details[f.key] as string) || ''} onChange={(e) => setDetails((d) => ({ ...d, [f.key]: e.target.value }))} />
              ) : (
                <input className={inputCls} placeholder={f.placeholder} value={(details[f.key] as string) || ''} onChange={(e) => setDetails((d) => ({ ...d, [f.key]: e.target.value }))} />
              )}
            </label>
          )}
        </div>
      ))}
      {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
      <button disabled={busy} className="h-11 px-6 rounded-lg font-bold text-sm btn-gold-shimmer text-black disabled:opacity-60">{busy ? 'Sending…' : `Apply to become a ${kind}`}</button>
    </form>
  );
};

/** /join/recruiters and /join/vendors: "Coming soon" with a waiting list until an admin opens the program, then sign-in applications. */
export const PartnerProgramPage: React.FC<{ slug?: string; user: User | null; onSignIn?: () => void }> = ({ slug, user, onSignIn }) => {
  const kind: Kind = slug === 'vendors' || slug === 'vendor' ? 'vendor' : 'recruiter';
  const prog = PROGRAMS[kind];
  const programs = usePartnerPrograms();
  const open = !!programs?.[kind];
  const studio = user?.partnerOrgs?.find((o) => o.kind === kind);
  return (
    <div className="w-full h-full overflow-y-auto pb-24 md:pb-10">
      <div className="max-w-2xl mx-auto px-4 py-8 md:py-12">
        <p className={`text-xs font-black uppercase tracking-[0.25em] ${gold} mb-2`}>{open ? 'Now open' : 'Coming soon'}</p>
        <h1 className="text-3xl md:text-4xl font-black text-white mb-2">{prog.title} on Surveyor Scout</h1>
        <p className="text-gray-300 mb-6">{prog.pitch}</p>
        {studio ? (
          <section className="rounded-xl border border-emerald-700/50 bg-emerald-900/20 p-5 mb-10">
            <p className="font-bold text-white mb-1">You're an approved {kind}.</p>
            {open ? <Link to={`/studio/${kind}`} className="inline-flex h-10 items-center px-4 rounded-lg font-bold text-sm btn-gold-shimmer text-black">Open your {kind === 'recruiter' ? 'Recruiter' : 'Vendor'} Studio</Link>
              : <p className="text-sm text-emerald-200">Your studio opens when the program launches. We'll notify you.</p>}
          </section>
        ) : <>
          {!open && (
            <section className="rounded-xl border border-[#d4af37]/40 bg-[#d4af37]/5 p-4 mb-10">
              <h2 className={`text-sm font-bold ${gold} mb-2`}>Get notified at launch</h2>
              <Waitlist key={kind} kind={kind} user={user} />
            </section>
          )}
          <h2 className="text-xl font-black text-white mb-1">Apply to join</h2>
          <p className="text-sm text-gray-400 mb-5">{open ? `We review every application. Approved ${kind}s get a studio right away.` : `Approved ${kind}s get access first.`}</p>
          {!user ? (
            <div className="rounded-xl border border-gray-700 p-5 text-sm text-gray-300">
              Sign in first, so your studio can be attached to your account.
              <button type="button" onClick={onSignIn} className="ml-3 h-10 px-4 rounded-lg font-bold text-sm btn-gold-shimmer text-black">Sign in to apply</button>
            </div>
          ) : <Application key={kind} kind={kind} user={user} />}
        </>}
      </div>
    </div>
  );
};
