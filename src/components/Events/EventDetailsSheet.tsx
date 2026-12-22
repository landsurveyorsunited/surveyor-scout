import React from 'react';
import { AppEvent, User } from '../../types.ts';
import { Sheet } from '../ui/Sheet.tsx';
import { ArrowDownTrayIcon, GlobeAltIcon, ShareIcon } from '../icons.tsx';
import { formatEventRange } from '../../utils/today.ts';
import { costLabel, creditsLabel, formatOf, isUnconfirmed, wantsTravel } from './eventMeta.ts';
import { EventTravel, HotelArea, TRAVEL_ANCHOR } from './EventTravel.tsx';
import { VendorBooths } from '../Studio/vendor/VendorBooths.tsx';

interface EventDetailsSheetProps {
    event: AppEvent;
    user: User | null;
    notice?: string | null;
    shareLabel: string;
    onClose: () => void;
    onRSVP: () => void;
    onAddToCalendar: () => void;
    onShare: () => void;
    onHotelArea?: (area: HotelArea) => void;
}

/** Phone event details: a half-height sheet over the map (drag up for full), actions pinned in the footer. */
export const EventDetailsSheet: React.FC<EventDetailsSheetProps> = ({ event, user, notice, shareLabel, onClose, onRSVP, onAddToCalendar, onShare, onHotelArea }) => {
    const travel = wantsTravel(event);
    const attending = !!user && event.attendees.includes(user.id);
    const credits = creditsLabel(event);
    const format = formatOf(event);
    const rows: [string, string][] = [
        ['Type', event.type],
        ['CE credits', credits || 'Not listed'],
        ['Cost', costLabel(event)],
        ['Organizer', event.organizer || 'Not listed'],
        ...(format ? [['Format', format === 'online' ? 'Online' : 'In person'] as [string, string]] : []),
    ];

    return (
        <Sheet
            onClose={onClose}
            modal={false}
            snap="half"
            ariaLabel={event.title}
            dialogOptions={{ back: false }}
            title={
                <div>
                    <h2 className="text-lg font-bold text-white leading-snug line-clamp-2">{event.title}</h2>
                    <p className="text-sm font-semibold text-brand-accent mt-0.5">{formatEventRange(event)} · {event.location}</p>
                    {isUnconfirmed(event) && <p className="text-xs font-bold text-amber-300 mt-1">Expected dates — not yet confirmed by the organizer</p>}
                </div>
            }
            footer={
                <div className="flex flex-col gap-2">
                    {notice && <p role="status" className="text-xs text-amber-300 text-center">{notice}</p>}
                    {attending && travel && (
                        <button type="button" onClick={() => document.getElementById(TRAVEL_ANCHOR)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                            className="text-xs font-bold text-amber-300 hover:underline self-center">Need a hotel or flight?</button>
                    )}
                    <div className="flex gap-2">
                        <button
                            type="button"
                            onClick={onRSVP}
                            className={`flex-1 min-h-[44px] rounded-lg font-bold text-sm ${attending ? 'bg-green-600 text-white' : 'btn-gold-shimmer text-black'}`}
                        >
                            {attending ? 'You are going ✓' : 'RSVP'}
                        </button>
                        {event.link && (
                            <a href={event.link} target="_blank" rel="noreferrer"
                                className="min-h-[44px] px-3 rounded-lg bg-gray-700 hover:bg-gray-600 text-white font-bold text-sm flex items-center justify-center gap-1.5">
                                <GlobeAltIcon className="w-4 h-4" /> Register
                            </a>
                        )}
                        <button type="button" onClick={onAddToCalendar} aria-label="Add to calendar"
                            className="min-h-[44px] px-3 rounded-lg bg-gray-700 hover:bg-gray-600 text-white font-bold text-sm flex items-center justify-center gap-1.5">
                            <ArrowDownTrayIcon className="w-4 h-4" /> Calendar
                        </button>
                    </div>
                </div>
            }
        >
            <div className="px-4 py-4 space-y-5">
                {event.description && <p className="text-gray-300 leading-relaxed text-base">{event.description}</p>}
                <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-2 text-sm">
                    {rows.map(([k, v]) => (
                        <React.Fragment key={k}>
                            <dt className="text-gray-400">{k}</dt>
                            <dd className={k === 'CE credits' && credits ? 'text-green-400 font-bold' : 'text-white'}>{v}</dd>
                        </React.Fragment>
                    ))}
                </dl>
                {!!event.keywords?.length && (
                    <div className="flex flex-wrap gap-2">
                        {event.keywords.map(kw => <span key={kw} className="bg-gray-800 text-gray-400 px-2 py-1 rounded text-xs">#{kw}</span>)}
                    </div>
                )}
                <VendorBooths eventId={event.id} />
                {travel && <EventTravel event={event} user={user} onHotelArea={onHotelArea} />}
                <button type="button" onClick={onShare}
                    className="w-full min-h-[44px] rounded-lg bg-gray-800 hover:bg-gray-700 text-white font-bold text-sm flex items-center justify-center gap-2 border border-gray-700">
                    <ShareIcon className="w-4 h-4" /> {shareLabel}
                </button>
            </div>
        </Sheet>
    );
};

export default EventDetailsSheet;
