import React, { useEffect, useState } from 'react';
import { X, Building2, UserSearch, Clock, Loader2 } from 'lucide-react';
import { User, RecruiterApplication } from '../../types.ts';
import { api } from '../../services/api.ts';
import { session } from '../../services/session.ts';
import { useDialog } from '../../hooks/useDialog.ts';
import { US_STATES } from '../../utils/usStates.ts';

interface Props {
  user: User;
  onClose: () => void;
  onClaimFirm: () => void;
  onListFirm: () => void;
  /** Called when a fresh /api/me shows the user may now list jobs. */
  onCanPost: () => void;
}

const field = 'w-full mt-1 min-h-[44px] bg-gray-900 p-2.5 rounded-xl border border-white/15 text-sm text-white focus:border-brand-accent focus:outline-none';
const label = 'text-xs font-bold text-gray-300 uppercase tracking-wider';

/**
 * For signed-in people who can't list jobs yet: firm staff are pointed to claiming or adding their
 * firm (or an owner's invite); recruiters apply for an agency profile an admin approves.
 */
export const StartPostingModal: React.FC<Props> = ({ user, onClose, onClaimFirm, onListFirm, onCanPost }) => {
  const dialogRef = useDialog(onClose);
  const [application, setApplication] = useState<RecruiterApplication | null>(user.recruiterApplication || null);
  const [path, setPath] = useState<'choose' | 'recruiter'>(user.userType === 'Recruiter' ? 'recruiter' : 'choose');
  const [form, setForm] = useState({ agencyName: '', website: user.website || '', email: user.email || '', phone: user.phone || '',
    city: user.city || '', state: user.state || '', linkedin: user.linkedinProfile || '', specialty: '', note: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // An admin may have approved the application, or an owner's invite accepted, since the page loaded.
  useEffect(() => {
    session.refresh().then((s) => {
      if (s.user?.postableCompanies?.length) onCanPost();
      else setApplication(s.user?.recruiterApplication || null);
    }).catch(() => {});
  }, []);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const r = await api<{ application: RecruiterApplication }>('/api/recruiter', { body: form });
      setApplication(r.application);
      session.refresh().catch(() => {});
    } catch (err: any) { setError(err.message || 'Could not send your application.'); }
    finally { setBusy(false); }
  };

  const pending = application?.status === 'pending';
  const rejected = application?.status === 'rejected';

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="start-posting-title"
      className="fixed inset-0 bg-black/80 backdrop-blur-md flex justify-center items-end sm:items-center z-[100] sm:p-4" onClick={onClose}>
      <div className="bg-brand-primary border border-white/10 rounded-t-3xl sm:rounded-3xl shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-5 sm:p-7"
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4 mb-5">
          <h2 id="start-posting-title" className="text-2xl font-black text-white tracking-tight">List a Job</h2>
          <button onClick={onClose} aria-label="Close" className="p-2 -m-2 text-gray-400 hover:text-white rounded-full"><X className="w-6 h-6" /></button>
        </div>

        {pending ? (
          <div className="p-5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
            <p className="flex items-center gap-2 font-bold text-white"><Clock className="w-5 h-5 text-brand-accent" /> Application under review</p>
            <p className="text-sm text-gray-300">
              An admin is checking <strong className="text-white">{application!.agencyName}</strong>. Once approved, “List a Job” appears on the Jobs board and you’ll get a notification.
            </p>
          </div>
        ) : path === 'choose' ? (
          <div className="space-y-3">
            <p className="text-sm text-gray-300">Jobs are listed by firm representatives and approved recruiters.</p>
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-3">
              <p className="flex items-center gap-2 font-bold text-white"><Building2 className="w-5 h-5 text-brand-accent" /> I represent a surveying firm</p>
              <div className="flex flex-wrap gap-2">
                <button onClick={onClaimFirm} className="min-h-[40px] px-4 rounded-xl bg-brand-accent text-black text-sm font-extrabold">Find &amp; claim my firm</button>
                <button onClick={onListFirm} className="min-h-[40px] px-4 rounded-xl bg-gray-800 border border-gray-700 text-white text-sm font-bold">Add my firm</button>
              </div>
              <p className="text-xs text-gray-400">On a firm’s staff? Ask the owner to invite @{user.slug} from their Employer Hub. Each firm can add up to 10 staff.</p>
            </div>
            <button onClick={() => setPath('recruiter')} className="w-full text-left p-4 rounded-2xl bg-white/5 border border-white/10 hover:border-brand-accent/60 transition-colors">
              <p className="flex items-center gap-2 font-bold text-white"><UserSearch className="w-5 h-5 text-brand-accent" /> I’m a recruiter</p>
              <p className="text-xs text-gray-400 mt-1">List jobs for your clients. Named clients are added to the directory; confidential ones stay hidden.</p>
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            {rejected && (
              <p className="text-sm text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3">
                Your last application wasn’t approved{application!.reason ? `: ${application!.reason}` : '.'} Add more detail and try again.
              </p>
            )}
            <p className="text-sm text-gray-300">Tell us about your agency. An admin approves recruiters before their jobs go live.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2"><label className={label} htmlFor="rec-agency">Agency name *</label>
                <input id="rec-agency" required value={form.agencyName} onChange={set('agencyName')} placeholder="e.g. GeoTalent Partners" className={field} /></div>
              <div><label className={label} htmlFor="rec-email">Work email *</label>
                <input id="rec-email" type="email" autoComplete="email" required value={form.email} onChange={set('email')} placeholder="you@agency.com" className={field} /></div>
              <div><label className={label} htmlFor="rec-website">Agency website</label>
                <input id="rec-website" value={form.website} onChange={set('website')} placeholder="https://agency.com" className={field} /></div>
              <div><label className={label} htmlFor="rec-city">City</label>
                <input id="rec-city" value={form.city} onChange={set('city')} className={field} /></div>
              <div><label className={label} htmlFor="rec-state">State *</label>
                <select id="rec-state" required value={form.state} onChange={set('state')} className={field}>
                  <option value="">Choose…</option>
                  {US_STATES.map((s) => <option key={s.abbr} value={s.abbr}>{s.name}</option>)}
                </select></div>
              <div><label className={label} htmlFor="rec-phone">Phone</label>
                <input id="rec-phone" type="tel" inputMode="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} className={field} /></div>
              <div><label className={label} htmlFor="rec-linkedin">LinkedIn</label>
                <input id="rec-linkedin" value={form.linkedin} onChange={set('linkedin')} placeholder="linkedin.com/in/…" className={field} /></div>
              <div className="sm:col-span-2"><label className={label} htmlFor="rec-specialty">Roles you place</label>
                <input id="rec-specialty" value={form.specialty} onChange={set('specialty')} placeholder="Party chiefs, PLS, survey CAD techs" className={field} /></div>
              <div className="sm:col-span-2"><label className={label} htmlFor="rec-note">Anything that helps us confirm you</label>
                <textarea id="rec-note" value={form.note} onChange={set('note')} rows={2} className={`${field} resize-none`} /></div>
            </div>
            {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
            <div className="flex items-center gap-3 pt-1">
              <button type="submit" disabled={busy} className="min-h-[48px] flex-1 rounded-2xl bg-brand-accent text-black font-black flex items-center justify-center gap-2 disabled:opacity-50">
                {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Apply as a recruiter'}
              </button>
              <button type="button" onClick={() => setPath('choose')} className="text-sm text-gray-400 hover:text-white">Back</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
