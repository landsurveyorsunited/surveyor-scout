import React, { useEffect, useMemo, useState } from 'react';
import { Company } from '../types.ts';
import { useAuth } from '../hooks/useAuth.ts';
import { useResume } from '../hooks/useResume.ts';
import { XIcon, ShieldCheckIcon, CheckCircleIcon, MapPinIcon } from './icons.tsx';
import { claimService, type Claim } from '../services/claimService.ts';
import { US_STATES } from '../utils/usStates.ts';
import { useDialog } from '../hooks/useDialog.ts';
import { MAX_UPLOAD_BYTES,api } from '../services/api.ts';

interface ClaimCompanyModalProps {
  company: Company | null;
  onClose: () => void;
  onSignIn: () => void;
  onSubmitted: (company: Company) => void;
}

const STEPS = ['You', 'License', 'Confirm'] as const;
const ROLES = ['Owner', 'Partner', 'Principal / PLS in charge', 'Office manager', 'Employee'];
const FREE_MAIL = /@(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|aol|icloud|me|mac|proton|protonmail|gmx|zoho|comcast|att|sbcglobal|verizon)\./i;
const hostOf = (w?: string) => { try { return w ? new URL(/^https?:/i.test(w) ? w : `https://${w}`).hostname.replace(/^www\./, '') : ''; } catch { return ''; } };

/**
 * Ownership claim in three short steps. An admin checks the license with the state board
 * (and the automatic matches below) before the listing changes hands.
 */
export const ClaimCompanyModal: React.FC<ClaimCompanyModalProps> = ({ company, onClose, onSignIn, onSubmitted }) => {
  const dialogRef = useDialog(onClose);
  const { user } = useAuth();
  const [resume] = useResume();
  const licenses = (resume?.licenses || []).filter((l) => l.number && l.state);
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({
    contactName: user?.name || '', role: '', phone: company?.phone || '', email: user?.email || '',
    licenseNumber: '', licenseState: company?.address.state || '', note: '',
  });
  const [file, setFile] = useState<File | null>(null);
  const [attest, setAttest] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [mine, setMine] = useState<Claim | null>(null);
  const [newClaim, setNewClaim] = useState(false);
  const [code,setCode]=useState('');
  const [sent,setSent]=useState(false);
  const [verifiedEmail,setVerifiedEmail]=useState('');
  const [emailBusy,setEmailBusy]=useState(false);
  const verifyEmail=async(verify=false)=>{
    if(!company)return;
    setEmailBusy(true);setError('');
    try{
      await api(`/api/companies/${encodeURIComponent(company.id)}/${verify?'email-verify':'email-code'}`,{body:{email:form.email,code}});
      if(verify)setVerifiedEmail(form.email.toLowerCase());else setSent(true);
    }catch(e:any){setError(e.message);}finally{setEmailBusy(false);}
  };

  // Earlier claim for this firm (pending or rejected), to show its status or reason.
  useEffect(() => {
    if (!user || !company?.myClaim) return;
    claimService.myClaims().then((list) => setMine(list.find((c) => c.companyId === company.id) || null)).catch(() => {});
  }, [user, company?.id, company?.myClaim]);

  // Prefill the license from the résumé when it matches the firm's state.
  useEffect(() => {
    if (form.licenseNumber || !licenses.length) return;
    const pick = licenses.find((l) => l.state === company?.address.state) || licenses[0];
    setForm((f) => ({ ...f, licenseNumber: pick.number, licenseState: pick.state }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [licenses.length]);

  const site = hostOf(company?.website);
  const emailDomain = form.email.split('@')[1]?.toLowerCase() || '';
  const matches = useMemo(() => ({
    email: !!site && !!emailDomain && (emailDomain === site.toLowerCase() || emailDomain.endsWith(`.${site.toLowerCase()}`)),
    phone: form.phone.replace(/\D/g, '').slice(-10).length === 10 && form.phone.replace(/\D/g, '').slice(-10) === (company?.phone || '').replace(/\D/g, '').slice(-10),
    state: !!form.licenseState && form.licenseState === company?.address.state,
  }), [site, emailDomain, form.phone, form.licenseState, company]);

  if (!company) return null;
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const pending = company.myClaim === 'pending' && !done;
  const rejected = company.myClaim === 'rejected' && !newClaim && !done;

  const stepError = (i: number): string => {
    if (i === 0) {
      if (!form.contactName.trim()) return 'Enter your name.';
      if (!form.role) return 'Choose your role at the firm.';
      if (form.email && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(form.email)) return 'Enter a valid email.';
      if (!form.email && !form.phone) return 'Add a business email or phone so we can reach you.';
    }
    if (i === 1) {
      if (!form.licenseState) return 'Choose the license state.';
      if (!form.licenseNumber.trim()) return 'Enter the license number.';
    }
    if (i === 2) {
      if (file && file.size > MAX_UPLOAD_BYTES) return 'The document is too large (max 2 MB).';
      if (!attest) return 'Please confirm you are authorized to manage this firm.';
    }
    return '';
  };
  const next = () => {
    const e = stepError(step);
    setError(e);
    if (!e) setStep((s) => s + 1);
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step < STEPS.length - 1) { next(); return; }
    const err = stepError(0) || stepError(1) || stepError(2);
    if (err) { setError(err); return; }
    setError(''); setSubmitting(true);
    try {
      await claimService.submitClaim({ companyId: company.id, ...form, document: file, attest: true });
      setDone(true);
      onSubmitted(company);
    } catch (err: any) {
      setError(err.message || 'Could not send your claim.');
    } finally { setSubmitting(false); }
  };
  const withdraw = async () => {
    if (!mine || !confirm('Withdraw your claim for this firm?')) return;
    setSubmitting(true);
    try { await claimService.withdraw(mine.id); onClose(); } catch (err: any) { setError(err.message || 'Could not withdraw.'); setSubmitting(false); }
  };

  const input = 'mt-1 w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:border-brand-accent focus:outline-none';
  const label = 'block text-xs font-semibold text-gray-300';
  const primary = 'flex-1 btn-gold-3d font-bold py-2.5 rounded-xl disabled:opacity-60';
  const ghost = 'px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white text-sm font-semibold hover:bg-gray-700';
  const Match: React.FC<{ ok: boolean; children: React.ReactNode }> = ({ ok, children }) =>
    ok ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300"><CheckCircleIcon className="w-3.5 h-3.5" />{children}</span> : null;

  const NextSteps = () => (
    <ol className="space-y-2 text-sm text-gray-300">
      {[['Claim received', 'Your details and license are with our team.'], ['License check', 'An admin looks up your license with the state board, usually within 1–2 business days.'],
        ['You manage the listing', 'You get a notification, then can edit the profile, answer leads and post jobs.']].map(([t, d], i) => (
        <li key={t} className="flex gap-3">
          <span className={`w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-xs font-black ${i === 0 ? 'btn-gold-3d' : 'bg-gray-800 text-gray-400'}`}>{i + 1}</span>
          <span><span className="font-bold text-white">{t}.</span> {d}</span>
        </li>
      ))}
    </ol>
  );

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" className="fixed inset-0 bg-black/80 backdrop-blur-sm flex justify-center items-end sm:items-center z-50 sm:p-4" onClick={onClose}>
      <div className="bg-brand-secondary border border-white/10 rounded-t-2xl sm:rounded-2xl shadow-2xl w-full max-w-md p-6 relative max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()} aria-labelledby="claim-title">
        <button onClick={onClose} aria-label="Close claim dialog" className="absolute top-3 right-3 p-2 text-gray-400 hover:text-white rounded-full hover:bg-white/5">
          <XIcon className="w-5 h-5" />
        </button>

        {/* The firm being claimed, so there is no doubt it's the right one */}
        <div className="pr-8 mb-4 flex items-start gap-3">
          <ShieldCheckIcon className="w-7 h-7 text-[#d4af37] shrink-0" />
          <div className="min-w-0">
            <h2 id="claim-title" className="text-lg font-bold text-white leading-tight">Claim {company.name}</h2>
            <p className="text-xs text-gray-400 mt-1 flex items-center gap-1">
              <MapPinIcon className="w-3.5 h-3.5 shrink-0" />{[company.address.street, company.address.city, company.address.state].filter(Boolean).join(', ')}
            </p>
          </div>
        </div>

        {!user ? (
          <div className="space-y-4">
            <p className="text-sm text-gray-300">Claiming is free and takes about two minutes. Sign in first so the listing is tied to your account.</p>
            <NextSteps />
            <button onClick={onSignIn} className="w-full btn-gold-3d font-bold py-2.5 rounded-xl">Sign in to claim</button>
          </div>
        ) : done ? (
          <div className="space-y-4">
            <p className="text-sm text-emerald-300 font-semibold flex items-center gap-1.5"><CheckCircleIcon className="w-5 h-5" /> Claim sent!</p>
            <NextSteps />
            <button onClick={onClose} className="w-full btn-gold-3d font-bold py-2.5 rounded-xl">Done</button>
          </div>
        ) : pending ? (
          <div className="space-y-4">
            <p className="text-sm text-gray-300 bg-gray-900/60 border border-gray-700 rounded-lg p-3">
              Your claim{mine ? ` from ${new Date(mine.createdAt).toLocaleDateString()}` : ''} is waiting for review.
              {mine?.licenseNumber && <> License: {mine.licenseState} #{mine.licenseNumber}.</>}
            </p>
            <NextSteps />
            {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
            {mine && <button onClick={withdraw} disabled={submitting} className="text-xs text-gray-400 hover:text-red-300 underline">Withdraw claim</button>}
          </div>
        ) : rejected ? (
          <div className="space-y-4">
            <div className="text-sm text-gray-300 bg-red-950/30 border border-red-900/60 rounded-lg p-3">
              <p className="font-bold text-red-200 mb-1">Your last claim was not approved.</p>
              <p>{mine?.reason || 'We could not confirm ownership.'}</p>
            </div>
            <p className="text-xs text-gray-400">You can try again. A business email on the firm's domain and a photo of your license card make approval much quicker.</p>
            <button onClick={() => setNewClaim(true)} className="w-full btn-gold-3d font-bold py-2.5 rounded-xl">Submit a new claim</button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4" noValidate>
            {/* Progress */}
            <ol className="flex items-center gap-2" aria-label="Steps">
              {STEPS.map((s, i) => (
                <li key={s} className="flex-1">
                  <button type="button" disabled={i > step} onClick={() => setStep(i)}
                    className={`w-full h-1.5 rounded-full ${i <= step ? 'bg-[#d4af37]' : 'bg-gray-700'}`} aria-label={`Step ${i + 1}: ${s}`} aria-current={i === step ? 'step' : undefined} />
                  <span className={`block mt-1 text-xs font-semibold ${i === step ? 'text-white' : 'text-gray-400'}`}>{i + 1}. {s}</span>
                </li>
              ))}
            </ol>

            {step === 0 && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <label className={label}>Your name
                    <input className={input} value={form.contactName} onChange={set('contactName')} maxLength={120} autoFocus />
                  </label>
                  <label className={label}>Your role
                    <select className={input} value={form.role} onChange={set('role')}>
                      <option value="">Select…</option>
                      {ROLES.map((r) => <option key={r}>{r}</option>)}
                    </select>
                  </label>
                </div>
                <label className={label}>Business email
                  <input className={input} type="email" value={form.email} onChange={set('email')} maxLength={120} placeholder={site ? `you@${site}` : 'you@yourfirm.com'} />
                  <span className="flex flex-wrap gap-2 mt-2">
                    {verifiedEmail===form.email.toLowerCase()&&verifiedEmail?<span className="text-emerald-300 text-xs">Business email verified</span>:<>
                      <button type="button" disabled={emailBusy||!form.email} className="text-xs text-brand-accent underline disabled:opacity-40" onClick={()=>verifyEmail()}>Send verification code</button>
                      {sent&&<><input className={input} aria-label="Six digit verification code" inputMode="numeric" maxLength={6} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,''))} placeholder="6-digit code"/>
                      <button type="button" className="text-xs text-brand-accent underline" disabled={emailBusy||code.length!==6} onClick={()=>verifyEmail(true)}>Verify email</button></>}
                    </>}
                  </span>
                  <span className="mt-1 flex flex-wrap gap-x-3">
                    <Match ok={matches.email}>Matches {site}</Match>
                    {!matches.email && site && <span className="text-xs text-gray-400">Tip: an @{site} address speeds up approval.</span>}
                    {!site && FREE_MAIL.test(form.email) && <span className="text-xs text-gray-400">A company email (not Gmail/Yahoo) speeds up approval.</span>}
                  </span>
                </label>
                <label className={label}>Business phone
                  <input className={input} type="tel" value={form.phone} onChange={set('phone')} maxLength={30} />
                  <span className="mt-1 block"><Match ok={matches.phone}>Matches the listed phone</Match></span>
                </label>
              </div>
            )}

            {step === 1 && (
              <div className="space-y-3">
                <p className="text-xs text-gray-400">The license of the owner or the PLS in charge. We check it with the state board; it is never shown publicly.</p>
                {licenses.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {licenses.map((l) => {
                      const on = l.number === form.licenseNumber && l.state === form.licenseState;
                      return (
                        <button key={l.id} type="button" onClick={() => setForm((f) => ({ ...f, licenseNumber: l.number, licenseState: l.state }))}
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${on ? 'border-[#d4af37] text-[#f5d061] bg-[#d4af37]/10' : 'border-gray-700 text-gray-300 hover:border-gray-500'}`}>
                          {[l.type, l.state].filter(Boolean).join(' ')} #{l.number}
                        </button>
                      );
                    })}
                    <span className="text-xs text-gray-400 self-center">from your résumé</span>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <label className={label}>License state
                    <select className={input} value={form.licenseState} onChange={set('licenseState')}>
                      <option value="">Select…</option>
                      {US_STATES.map((s) => <option key={s.abbr} value={s.abbr}>{s.name}</option>)}
                    </select>
                  </label>
                  <label className={label}>License number
                    <input className={input} value={form.licenseNumber} onChange={set('licenseNumber')} maxLength={40} />
                  </label>
                </div>
                <Match ok={matches.state}>Same state as the firm</Match>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-3">
                <dl className="text-sm bg-gray-900/60 border border-gray-700 rounded-lg p-3 grid grid-cols-[6rem_1fr] gap-y-1">
                  <dt className="text-gray-400">You</dt><dd className="text-white">{form.contactName}, {form.role}</dd>
                  <dt className="text-gray-400">Contact</dt><dd className="text-white break-all">{[form.email, form.phone].filter(Boolean).join(' · ')}</dd>
                  <dt className="text-gray-400">License</dt><dd className="text-white">{form.licenseState} #{form.licenseNumber}</dd>
                </dl>
                <label className={label}>
                  Proof (recommended): license card, business registration or a letterhead
                  <input type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] || null)}
                    className="mt-1 block w-full text-xs text-gray-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:bg-gray-700 file:text-white" />
                  <span className="block text-xs text-gray-400 mt-1">Only admins can see this file. Max 2 MB.</span>
                </label>
                <label className={label}>Anything else? (optional)
                  <textarea className={input} rows={2} value={form.note} onChange={set('note')} maxLength={1000} placeholder="e.g. We moved offices; the listed phone is our old number." />
                </label>
                <label className="flex items-start gap-2.5 text-sm text-gray-200 cursor-pointer">
                  <input type="checkbox" checked={attest} onChange={(e) => setAttest(e.target.checked)} className="mt-0.5 w-4 h-4 accent-[#d4af37]" />
                  I confirm I own or am authorized to manage {company.name}, and the details above are true.
                </label>
              </div>
            )}

            {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
            <div className="flex gap-2">
              {step > 0 && <button type="button" onClick={() => { setError(''); setStep((s) => s - 1); }} className={ghost}>Back</button>}
              <button type="submit" disabled={submitting} className={primary}>
                {step < STEPS.length - 1 ? 'Continue' : submitting ? 'Sending…' : 'Send claim for review'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
