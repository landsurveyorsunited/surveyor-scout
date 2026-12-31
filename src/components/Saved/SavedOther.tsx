import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { AppEvent } from '../../types.ts';
import { eventService } from '../../services/eventService.ts';
import { watchlist } from '../../services/watchlist.ts';
import { money, type MarketItem } from '../MarketCard.tsx';
import { btnDanger, fmtDate } from '../Org/ui.tsx';

const row = 'p-3 rounded-xl bg-gray-900/60 border border-gray-700 flex items-center gap-3';

/** Events this member said they're attending, soonest first. */
export function useMyEvents(userId?: string) {
  const [events, setEvents] = useState<AppEvent[]>([]);
  useEffect(() => eventService.onEventsChange((all) => setEvents(userId ? all.filter((e) => e.attendees.includes(userId)) : [])), [userId]);
  return events;
}

export const SavedItems: React.FC<{ items: (MarketItem & { watchedAt?: string })[] }> = ({ items }) => {
  if (!items.length) return <p className="text-sm text-gray-400">Nothing on your watchlist. Use the eye button on any <Link to="/marketplace" className="underline text-brand-accent">Marketplace</Link> listing.</p>;
  return (
    <div className="space-y-2">
      {items.map((it) => (
        <div key={it.slug} className={row}>
          {it.image ? <img src={it.image} alt="" className="w-14 h-14 rounded-lg object-cover bg-gray-800 shrink-0" loading="lazy" /> : <div className="w-14 h-14 rounded-lg bg-gray-800 shrink-0" />}
          <div className="flex-1 min-w-0">
            <Link to={`/item/${encodeURIComponent(it.slug)}`} className="font-bold text-white hover:underline line-clamp-2">{it.title}</Link>
            <p className="text-xs text-gray-400">{[it.price && money(it.price), it.condition, it.watchedAt && `saved ${fmtDate(it.watchedAt)}`].filter(Boolean).join(' · ')}</p>
          </div>
          <button className={btnDanger} onClick={() => watchlist.toggle(it)} aria-label={`Remove ${it.title} from your watchlist`}>Remove</button>
        </div>
      ))}
      <p className="text-xs text-gray-400 pt-1"><Link to="/marketplace?watchlist=1" className="underline text-brand-accent">Open the full watchlist</Link> for watched feeds.</p>
    </div>
  );
};

export const SavedEvents: React.FC<{ events: AppEvent[]; userId: string }> = ({ events, userId }) => {
  if (!events.length) return <p className="text-sm text-gray-400">You haven't RSVP'd to anything. <Link to="/events" className="underline text-brand-accent">Browse events</Link></p>;
  const today = new Date().toISOString().slice(0, 10);
  const past = (e: AppEvent) => (e.endDate || e.date).slice(0, 10) < today;
  return (
    <div className="space-y-2">
      {[...events.filter((e) => !past(e)), ...events.filter(past).reverse()].map((e) => (
        <div key={e.id} className={`${row} ${past(e) ? 'opacity-60' : ''}`}>
          <div className="flex-1 min-w-0">
            <Link to={`/event/${encodeURIComponent(e.slug)}`} className="font-bold text-white hover:underline">{e.title}</Link>
            <p className="text-xs text-gray-400">{fmtDate(e.date)} · {e.location}{past(e) ? ' · ended' : ''}</p>
          </div>
          {!past(e) && <button className={btnDanger} onClick={() => eventService.rsvp(e.id, userId)}>Cancel RSVP</button>}
        </div>
      ))}
    </div>
  );
};
