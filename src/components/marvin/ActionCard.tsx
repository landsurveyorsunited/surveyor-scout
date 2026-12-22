import React, { useState } from 'react';
import { CalcCard } from './CalcCard.tsx';
import { setHandoff } from './handoff.ts';
import type { MarvinAction } from './blocks.ts';
import { watchlist, useWatchlist } from '../../services/watchlist.ts';

const DRAFT = 'surveyorScoutFindMeDraft';
const btn = 'inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl bg-amber-400 text-black text-sm font-bold hover:bg-amber-300 disabled:opacity-60';
const box = 'rounded-xl border border-amber-400/30 bg-amber-400/5 p-3 space-y-2';

/** "Austin, TX", "78701" or "Travis County, Texas" → the request form's place fields. */
function placeOf(location = '') {
  const zip = location.match(/\b\d{5}\b/)?.[0] || '';
  const st = location.match(/,\s*([A-Za-z]{2})\b/)?.[1]?.toUpperCase() || '';
  const city = zip ? '' : location.split(',')[0].trim();
  return { zip, state: st, city: /county/i.test(city) ? '' : city, county: /county/i.test(city) ? city.replace(/\s*county\s*/i, '').trim() : '' };
}

/** One action block from Marvin, as a card or button. Nothing is sent or saved without the person's tap. */
export const ActionCard: React.FC<{ action: MarvinAction; onNavigate: (path: string) => void }> = ({ action, onNavigate }) => {
  const watched = useWatchlist();
  const [state, setState] = useState<'' | 'busy' | 'done' | string>('');

  switch (action.action) {
    case 'calc':
      return <CalcCard spec={action} />;

    case 'open':
      return (
        <button type="button" className={btn} onClick={() => onNavigate(action.path)}>
          {action.label || 'Open'} →
        </button>
      );

    case 'scout_request': {
      const where = action.location || '';
      const start = () => {
        // The request form keeps its draft on this device; Marvin fills in what the person told him.
        try {
          const saved = JSON.parse(localStorage.getItem(DRAFT) || 'null') || {};
          const p = placeOf(where);
          const message = [action.service, action.details].filter(Boolean).join(': ');
          localStorage.setItem(DRAFT, JSON.stringify({
            key: saved.key || (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}`),
            projectType: saved.projectType || '', timing: saved.timing || '', street: saved.street || '',
            city: p.city || saved.city || '', county: p.county || saved.county || '', state: p.state || saved.state || '', zip: p.zip || saved.zip || '',
            notes: saved.notes || '', name: saved.name || '', email: saved.email || '', phone: saved.phone || '', preferred: saved.preferred || 'email',
            message: message || saved.message || '',
          }));
        } catch { /* storage blocked: the form still opens */ }
        onNavigate(where ? `/find?where=${encodeURIComponent(where)}&scout=1` : '/find');
      };
      return (
        <div className={box}>
          <p className="text-sm text-amber-100 font-semibold">Send this to nearby surveying firms</p>
          <dl className="text-xs text-gray-300 grid grid-cols-[auto,1fr] gap-x-3 gap-y-1">
            {action.service && <><dt className="text-gray-400">Project</dt><dd>{action.service}</dd></>}
            {where && <><dt className="text-gray-400">Where</dt><dd>{where}</dd></>}
            {action.timing && <><dt className="text-gray-400">When</dt><dd>{action.timing}</dd></>}
          </dl>
          <button type="button" className={btn} onClick={start}>Review and send request</button>
          <p className="text-xs text-gray-400">You'll check the details before anything is sent.</p>
        </div>
      );
    }

    case 'resume_summary':
      return (
        <button type="button" className={btn} onClick={() => { setHandoff({ kind: 'resume_summary', text: action.text }); onNavigate('/resume'); }}>
          Add to my résumé
        </button>
      );

    case 'job_post':
      return (
        <button type="button" className={btn} onClick={() => { setHandoff({ kind: 'job_post', title: action.title || '', description: action.description }); onNavigate('/post-job'); }}>
          Use in a job post
        </button>
      );

    case 'watch': {
      const isWatched = watched.some((i) => i.slug === action.id);
      const toggle = async () => {
        setState('busy');
        try {
          const r = await fetch(`/api/market/item/${encodeURIComponent(action.id)}`);
          const d = await r.json().catch(() => ({}));
          if (!r.ok || !d.item) throw new Error(d.error || 'This listing could not be found.');
          watchlist.toggle(d.item);
          setState('');
        } catch (e: any) {
          setState(e?.message || 'Could not update your watchlist.');
        }
      };
      return (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={btn} onClick={toggle} disabled={state === 'busy'}>
            {isWatched ? '★ Watching' : '☆ Watch'}{action.title ? ` · ${action.title.slice(0, 40)}` : ''}
          </button>
          {state && state !== 'busy' && <span className="text-xs text-red-400">{state}</span>}
        </div>
      );
    }
  }
  return null;
};
