import React, { useEffect, useMemo, useState } from 'react';
import { User } from '../../types.ts';
import { api } from '../../services/api.ts';
import { useToast } from '../../hooks/useToast.ts';
import { US_STATES } from '../../utils/usStates.ts';
import { splitList } from '../../utils/resume.ts';
import { Page, Card, inputCls, btnPrimary, btnGhost } from './Page.tsx';
import { MessageDialog } from './MessageDialog.tsx';
import { GraduationCapIcon, MapPinIcon, SearchIcon, SendIcon } from '../icons.tsx';

interface Mentor {
  userId: string; name: string; avatarUrl: string; headline: string; specialties: string[];
  state: string; years: number; bio: string; availability: string; active: boolean; updatedAt?: number;
}

interface Props { user: User | null; isLoading: boolean; onSignIn: () => void }

/** Mentors are public to browse; signing in is needed to become one or to send a request. */
export const MentorshipPage: React.FC<Props> = ({ user, onSignIn }) => {
  const { showToast } = useToast();
  const [mentors, setMentors] = useState<Mentor[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [state, setState] = useState('');
  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState<Mentor | null>(null);

  const load = () => api<{ docs: { id: string; data: Mentor }[] }>('/api/docs/mentors')
    .then((r) => setMentors(r.docs.map((d) => ({ ...d.data, userId: d.id }))))
    .catch((e) => setError(e.message || 'Could not load mentors.'));
  useEffect(() => { load(); }, []);

  const mine = mentors?.find((m) => m.userId === user?.id);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (mentors || []).filter((m) => m.active !== false && (!state || m.state === state) &&
      (!q || [m.name, m.headline, m.bio, ...m.specialties].join(' ').toLowerCase().includes(q)));
  }, [mentors, search, state]);

  return (
    <Page
      wide
      title="Mentorship"
      actions={<button className={mine ? btnGhost : btnPrimary} onClick={() => (user ? setEditing(true) : onSignIn())}>
        <GraduationCapIcon className="w-4 h-4" /> {mine ? 'Edit my mentor profile' : 'Become a mentor'}
      </button>}
    >
      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <div className="relative flex-1">
          <SearchIcon className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input className={`${inputCls} pl-9`} placeholder="PLS exam, boundary law, GIS, business…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className={`${inputCls} sm:w-44`} value={state} onChange={(e) => setState(e.target.value)} aria-label="State">
          <option value="">All states</option>
          {US_STATES.map((s) => <option key={s.abbr} value={s.abbr}>{s.name}</option>)}
        </select>
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}
      {!mentors && !error && <p className="text-sm text-gray-400" role="status">Loading…</p>}
      {mentors && shown.length === 0 && (
        <Card><p className="text-sm text-gray-400 text-center py-6">{mentors.length ? 'No mentors match these filters.' : 'No mentors yet. Licensed surveyors: be the first to offer guidance.'}</p></Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {shown.map((m) => (
          <Card key={m.userId} className="flex flex-col">
            <div className="flex items-start gap-3">
              <img src={m.avatarUrl} alt="" className="w-11 h-11 rounded-full bg-gray-700 object-cover" />
              <div className="min-w-0 flex-1">
                <p className="font-bold text-white truncate flex items-center gap-1">{m.name}</p>
                {m.headline && <p className="text-sm text-brand-accent truncate">{m.headline}</p>}
                <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                  {m.state && <><MapPinIcon className="w-3 h-3" />{m.state}</>}
                  {m.years > 0 && <span>{m.state && '· '}{m.years} yrs in surveying</span>}
                </p>
              </div>
            </div>
            {m.bio && <p className="text-sm text-gray-300 mt-3 line-clamp-4">{m.bio}</p>}
            <div className="flex flex-wrap gap-1 mt-3">
              {m.specialties.map((s) => <span key={s} className="px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-300 text-xs font-semibold">{s}</span>)}
            </div>
            {m.availability && <p className="text-xs text-gray-400 mt-2">{m.availability}</p>}
            {m.userId !== user?.id && (
              <button className={`${btnPrimary} mt-4 self-start`} onClick={() => (user ? setAsking(m) : onSignIn())}><SendIcon className="w-4 h-4" /> Ask for mentorship</button>
            )}
          </Card>
        ))}
      </div>

      {editing && user && (
        <MentorForm user={user} existing={mine} onClose={() => setEditing(false)} onSaved={(msg) => { setEditing(false); showToast(msg, 'success'); load(); }} />
      )}
      {asking && (
        <MessageDialog toId={asking.userId} toName={asking.name} topic="Mentorship request" placeholder="Where are you in your career and what would you like help with?" onClose={() => setAsking(null)} />
      )}
    </Page>
  );
};

const MentorForm: React.FC<{ user: User; existing?: Mentor; onClose: () => void; onSaved: (msg: string) => void }> = ({ user, existing, onClose, onSaved }) => {
  const [f, setF] = useState({
    headline: existing?.headline || '', specialties: (existing?.specialties || []).join(', '), state: existing?.state || user.state || '',
    years: existing?.years ? String(existing.years) : user.experienceYears ? String(user.experienceYears) : '',
    bio: existing?.bio || user.bio || '', availability: existing?.availability || '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async (active: boolean) => {
    setBusy(true); setError('');
    try {
      const data: Mentor = {
        userId: user.id, name: user.name, avatarUrl: user.avatarUrl || '',
        headline: f.headline.trim(), specialties: splitList(f.specialties).slice(0, 12), state: f.state,
        years: Number(f.years) || 0, bio: f.bio.trim().slice(0, 1500), availability: f.availability.trim(), active, updatedAt: Date.now(),
      };
      await api(`/api/docs/mentors/${encodeURIComponent(user.id)}`, { method: 'PUT', body: { data } });
      onSaved(active ? 'Your mentor profile is live.' : 'You are no longer listed as a mentor.');
    } catch (e: any) {
      setError(e?.message || 'Could not save.');
      setBusy(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Mentor profile" className="fixed inset-0 z-[80] bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save(true); }} onClick={(e) => e.stopPropagation()} className="bg-brand-secondary w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border border-gray-700 p-5 space-y-3 max-h-[90dvh] overflow-y-auto">
        <h2 className="font-bold text-white text-lg">{existing ? 'Your mentor profile' : 'Become a mentor'}</h2>
        <input className={inputCls} required placeholder="Headline (e.g. PLS, 20 yrs boundary & ALTA)" value={f.headline} onChange={(e) => setF({ ...f, headline: e.target.value })} />
        <input className={inputCls} placeholder="Topics you can help with (comma separated)" value={f.specialties} onChange={(e) => setF({ ...f, specialties: e.target.value })} />
        <div className="grid grid-cols-2 gap-2">
          <select className={inputCls} value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} aria-label="State">
            <option value="">State</option>
            {US_STATES.map((s) => <option key={s.abbr} value={s.abbr}>{s.name}</option>)}
          </select>
          <input className={inputCls} inputMode="numeric" placeholder="Years in surveying" value={f.years} onChange={(e) => setF({ ...f, years: e.target.value.replace(/\D/g, '').slice(0, 2) })} />
        </div>
        <textarea className={inputCls} rows={4} placeholder="A little about you and how you like to mentor" value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} />
        <input className={inputCls} placeholder="Availability (e.g. one call a month)" value={f.availability} onChange={(e) => setF({ ...f, availability: e.target.value })} />
        {error && <p className="text-sm text-red-400">{error}</p>}
        <div className="flex flex-wrap gap-2 pt-1">
          <button className={btnPrimary} disabled={busy}>{existing?.active !== false && existing ? 'Save' : 'Publish'}</button>
          {existing && existing.active !== false && <button type="button" className={btnGhost} disabled={busy} onClick={() => save(false)}>Stop mentoring</button>}
          <button type="button" className="text-sm text-gray-400 ml-auto" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </div>
  );
};
