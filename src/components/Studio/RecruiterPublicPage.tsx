/** /recruiters/:slug: an agency's public page with its live jobs, placements and reviews. */
import React, { useCallback, useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { User } from '../../types.ts';
import { api } from '../../services/api.ts';
import { btnPrimary, Notice, LoadingBlock, inputCls, fmtDate } from '../Org/ui.tsx';

interface Data {
  agency: { name: string; slug: string; logoUrl: string; about: string; website: string; city: string; state: string; regions: string[]; specialties: string[]; linkedin: string; since: string };
  jobs: { id: string; title: string; slug: string; location: string; employmentType: string; salaryRange: string; employer: string }[];
  placements: number; reviews: { username: string; rating: number; text: string; at: string }[]; rating: number | null; canReview: boolean;
}
const stars = (n: number) => <span className="inline-flex align-[-2px]" aria-hidden>{[1, 2, 3, 4, 5].map((i) => <Star key={i} size={14} fill={i <= Math.round(n) ? 'currentColor' : 'none'} />)}</span>;

export const RecruiterPublicPage: React.FC<{ slug: string; user: User | null; onSignIn: () => void }> = ({ slug, user }) => {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState('');
  const [rev, setRev] = useState({ rating: 5, text: '' });
  const load = useCallback(() => api<Data>(`/api/recruiters/${encodeURIComponent(slug)}`).then(setD).catch((e) => setErr(e.message)), [slug]);
  useEffect(() => { load(); }, [load, user?.id]);
  const wrap = (b: React.ReactNode) => <div className="w-full h-full overflow-y-auto pb-24 md:pb-10"><div className="max-w-3xl mx-auto px-4 py-6">{b}</div></div>;
  if (!d) return wrap(err ? <Notice tone="error">{err}</Notice> : <LoadingBlock />);
  const a = d.agency;
  return wrap(<>
    <div className="flex items-start gap-4">
      {a.logoUrl ? <img src={a.logoUrl} alt="" className="w-16 h-16 rounded-xl object-cover" /> : <div className="w-16 h-16 rounded-xl bg-gray-800 grid place-items-center text-2xl font-black text-brand-accent">{a.name[0]}</div>}
      <div className="min-w-0">
        <p className="text-xs font-black uppercase tracking-[0.2em] text-[#e8c766]">Verified recruiter</p>
        <h1 className="text-2xl font-black text-white">{a.name}</h1>
        <p className="text-sm text-gray-400">{[[a.city, a.state].filter(Boolean).join(', '), a.regions.length ? `Covers ${a.regions.join(', ')}` : '', `${d.placements} placement${d.placements === 1 ? '' : 's'} on Surveyor Scout`].filter(Boolean).join(' · ')}</p>
        {d.rating !== null && <p className="text-sm text-amber-300" aria-label={`${d.rating} out of 5`}>{stars(d.rating)} <span className="text-gray-400">{d.rating} · {d.reviews.length} review{d.reviews.length === 1 ? '' : 's'}</span></p>}
        <p className="text-sm mt-1 flex gap-3">{a.website && <a className="underline text-brand-accent" href={a.website} target="_blank" rel="noopener noreferrer">Website</a>}{a.linkedin && <a className="underline text-brand-accent" href={a.linkedin} target="_blank" rel="noopener noreferrer">LinkedIn</a>}</p>
      </div>
    </div>
    {a.about && <p className="mt-4 text-gray-200 whitespace-pre-line">{a.about}</p>}
    {a.specialties.length > 0 && <p className="mt-3 flex flex-wrap gap-1.5">{a.specialties.map((s) => <span key={s} className="text-xs px-2 py-0.5 rounded-full bg-gray-800 text-gray-200">{s}</span>)}</p>}
    <h2 className="mt-6 text-lg font-black text-white">Open jobs</h2>
    {!d.jobs.length ? <p className="text-sm text-gray-400">No open jobs right now.</p> : (
      <ul className="mt-2 divide-y divide-gray-800 rounded-xl border border-gray-700">
        {d.jobs.map((j) => <li key={j.id}><Link to={`/jobs?job=${encodeURIComponent(j.slug)}`} className="block p-3 hover:bg-white/5">
          <p className="font-bold text-white">{j.title}</p><p className="text-xs text-gray-400">{[j.employer, j.location, j.employmentType, j.salaryRange].filter(Boolean).join(' · ')}</p></Link></li>)}
      </ul>
    )}
    <h2 className="mt-6 text-lg font-black text-white">Reviews from placed surveyors</h2>
    {d.canReview && (
      <form className="mt-2 space-y-2 rounded-xl border border-gray-700 p-3" onSubmit={async (e) => { e.preventDefault(); setErr(''); try { await api(`/api/recruiters/${encodeURIComponent(slug)}/reviews`, { body: rev }); load(); } catch (x: any) { setErr(x.message); } }}>
        <label className="text-sm text-gray-300 flex items-center gap-2">Your rating
          <select className={`${inputCls} w-24`} value={rev.rating} onChange={(e) => setRev({ ...rev, rating: Number(e.target.value) })}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} star{n > 1 ? 's' : ''}</option>)}</select></label>
        <textarea className={`${inputCls} h-auto`} rows={3} maxLength={2000} placeholder="How did they help?" value={rev.text} onChange={(e) => setRev({ ...rev, text: e.target.value })} aria-label="Review" />
        <button className={btnPrimary}>Post review</button>
      </form>
    )}
    {err && <div className="mt-2"><Notice tone="error">{err}</Notice></div>}
    {!d.reviews.length ? <p className="text-sm text-gray-400 mt-2">No reviews yet.</p> : (
      <ul className="mt-2 space-y-2">{d.reviews.map((r, i) => <li key={i} className="rounded-lg bg-gray-900/60 border border-gray-800 p-3"><p className="text-sm text-amber-300">{stars(r.rating)} <span className="text-xs text-gray-400">@{r.username} · {fmtDate(r.at)}</span></p>{r.text && <p className="text-sm text-gray-200 mt-1">{r.text}</p>}</li>)}</ul>
    )}
  </>);
};
