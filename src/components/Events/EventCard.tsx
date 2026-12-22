import React from 'react';
import { AppEvent, User } from '../../types.ts';
import { ArrowDownTrayIcon } from '../icons.tsx';
import { StateFlag } from '../StateFlag.tsx';
import { dateTile, costLabel, creditsLabel, formatOf, isUnconfirmed, metaLine, EventStatus, STATUS_TEXT } from './eventMeta.ts';

interface EventCardProps {
    event: AppEvent;
    user: User | null;
    isSelected: boolean;
    status: EventStatus;
    /** Background / border classes for the card. */
    cardStyle: string;
    notice?: string | null;
    onSelect: () => void;
    onHover?: (id: string | null) => void;
    onRSVP: () => void;
    onAddToCalendar: () => void;
}

const THUMBS: Record<string, string> = {
    Conference: 'conference', Webinar: 'webinar', Meeting: 'meeting', Exam: 'exam', Social: 'social', Workshop: 'workshop', Seminar: 'seminar', 'CE Course': 'course',
};
const thumbOf = (type: string) => `./assets/events/${THUMBS[type] || 'seminar'}.webp`;

const chip = 'inline-flex items-center px-1.5 py-0.5 rounded text-xs leading-none border whitespace-nowrap';

/** Compact (~96px) event row: date tile, two-line title, organizer · place, one row of chips + actions. */
export const EventCard: React.FC<EventCardProps> = ({ event, user, isSelected, status, cardStyle, notice, onSelect, onHover, onRSVP, onAddToCalendar }) => {
    const tile = dateTile(event);
    const credits = creditsLabel(event);
    const cost = costLabel(event);
    const format = formatOf(event);
    const unconfirmed = isUnconfirmed(event);
    const attending = !!user && event.attendees.includes(user.id);
    const st = status ? STATUS_TEXT[status] : null;
    const meta = metaLine(event);

    return (
        <div
            data-scout-card
            id={`event-card-${event.id}`}
            role="button"
            tabIndex={0}
            aria-pressed={isSelected}
            onClick={onSelect}
            onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onSelect(); } }}
            onMouseEnter={onHover ? () => onHover(event.id) : undefined}
            onMouseLeave={onHover ? () => onHover(null) : undefined}
            className={`group flex gap-3 p-2.5 rounded-lg cursor-pointer border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-brand-accent hover:brightness-110 ${cardStyle} ${isSelected ? 'ring-2 ring-brand-accent' : ''}`}
        >
            {/* Date tile */}
            <div className={`shrink-0 w-14 self-start rounded-md bg-black/40 border text-center py-1.5 ${isSelected ? 'border-brand-accent/60' : 'border-white/10'}`}>
                {tile.cross ? (
                    <>
                        <span className="block text-xs font-bold text-white leading-tight">{tile.top}</span>
                        <span className="block text-xs text-gray-400 leading-none">to</span>
                        <span className="block text-xs font-bold text-white leading-tight">{tile.bottom}</span>
                    </>
                ) : (
                    <>
                        <span className="block text-xs font-bold uppercase tracking-wide text-brand-accent leading-tight">{tile.top}</span>
                        <span className={`block font-bold text-white leading-tight ${tile.bottom.length > 4 ? 'text-sm' : 'text-lg'}`}>{tile.bottom}</span>
                    </>
                )}
            </div>

            {/* Thumbnail: event type photo with the state's flag */}
            <div className="relative shrink-0 w-14 h-14 self-start rounded-md overflow-hidden bg-gray-800 border border-white/10 hidden sm:block">
                <img src={thumbOf(event.type)} alt="" loading="lazy" className="w-full h-full object-cover" />
                {(event.state || event.location) && <StateFlag state={event.state || event.location} className="absolute bottom-1 right-1 shadow" />}
            </div>

            <div className="min-w-0 flex-1 flex flex-col gap-1">
                <h4 className={`text-sm font-semibold leading-snug line-clamp-2 ${isSelected ? 'text-brand-accent' : 'text-white group-hover:text-brand-accent'}`}>{event.title}</h4>
                <p className="text-xs text-gray-400 truncate">
                    {st && <span className={`font-bold ${st.cls}`}>{status === 'now' && <span className="inline-block w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse mr-1 align-middle" aria-hidden="true" />}{st.label}</span>}
                    {st && meta && ' · '}
                    {meta}
                </p>
                <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1 flex items-center gap-1 overflow-hidden">
                        <span className={`${chip} bg-blue-900/40 text-blue-300 border-blue-800/50`}>{event.type}</span>
                        {credits && <span className={`${chip} bg-green-900/30 text-green-300 border-green-800/50`}>{credits}</span>}
                        <span className={`${chip} ${cost === 'Cost not listed' ? 'text-gray-400 border-gray-700 bg-black/20' : 'text-gray-200 border-gray-600 bg-black/20'}`}>{cost}</span>
                        {format && <span className={`${chip} text-gray-300 border-gray-700 bg-black/20`}>{format === 'online' ? 'Online' : 'In person'}</span>}
                        {unconfirmed && <span className={`${chip} bg-amber-900/40 text-amber-300 border-amber-700/50`}>Unconfirmed</span>}
                    </div>
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onAddToCalendar(); }}
                        className="shrink-0 w-8 h-8 -my-1 flex items-center justify-center rounded text-gray-400 hover:text-white hover:bg-white/10"
                        title="Add to calendar"
                        aria-label={`Add ${event.title} to calendar`}
                    >
                        <ArrowDownTrayIcon className="w-4 h-4" />
                    </button>
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onRSVP(); }}
                        className={`shrink-0 h-8 -my-1 text-xs font-bold px-3 rounded whitespace-nowrap ${attending ? 'bg-green-600 text-white' : 'btn-gold-shimmer text-black'}`}
                    >
                        {attending ? 'Going ✓' : 'RSVP'}
                    </button>
                </div>
                {notice && <p role="status" className="text-xs text-amber-300">{notice}</p>}
            </div>
        </div>
    );
};

export default EventCard;
