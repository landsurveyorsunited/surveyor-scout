// Display helpers for events: date tile, cost, CE hours, format, confidence and status.
// Everything here reads only what the data actually says — unknown stays unknown.
import { AppEvent } from '../../types.ts';
import { parseLocalDate, isHappeningNow, isUpcomingOrOngoing } from '../../utils/today.ts';

// Sheet-imported events carry extra columns that aren't on AppEvent.
type EventLike = AppEvent & { inPerson?: boolean; confidence?: string | number };

const MONTH = (d: Date) => d.toLocaleDateString('en-US', { month: 'short' });

/** Two lines for the card's date tile: "Mar" / "4–6", or "Mar 30" / "Apr 2" across months. */
export const dateTile = (e: AppEvent): { top: string; bottom: string; cross: boolean } => {
    const start = parseLocalDate(e.date);
    if (isNaN(start.getTime())) return { top: '', bottom: '?', cross: false };
    const end = e.endDate ? parseLocalDate(e.endDate) : start;
    if (isNaN(end.getTime()) || end.getTime() <= start.getTime()) {
        return { top: MONTH(start), bottom: String(start.getDate()), cross: false };
    }
    if (start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()) {
        return { top: MONTH(start), bottom: `${start.getDate()}–${end.getDate()}`, cross: false };
    }
    return { top: `${MONTH(start)} ${start.getDate()}`, bottom: `${MONTH(end)} ${end.getDate()}`, cross: true };
};

const UNKNOWN_COST = /^(n\/?a|tbd|tba|unknown|none listed|not listed|-+|\?)$/i;
const FREE_COST = /^(free|no cost|no charge|\$?0+(\.0+)?)$/i;

/** "Free" only when the data says free / 0; "Cost not listed" when it says nothing. */
export const costLabel = (e: AppEvent): string => {
    const raw = (e.cost ?? '').toString().trim();
    if (!raw || UNKNOWN_COST.test(raw)) return 'Cost not listed';
    if (FREE_COST.test(raw)) return 'Free';
    if (/^\d+(\.\d+)?$/.test(raw)) return `$${raw}`;
    return raw;
};

/** CE hours as given ("8 PDH"), a bare number gets a unit; null when not listed. */
export const creditsLabel = (e: AppEvent): string | null => {
    const raw = (e.credits ?? '').toString().trim();
    if (!raw || UNKNOWN_COST.test(raw)) return null;
    if (/^\d+(\.\d+)?$/.test(raw)) return `${raw} CE hrs`;
    return raw;
};

const ONLINE = /\b(online|virtual|webinar|zoom|on-?demand)\b/i;

/** 'online', 'in-person', or null when the data doesn't say. */
export const formatOf = (e: AppEvent): 'online' | 'in-person' | null => {
    const ev = e as EventLike;
    if (ev.inPerson === true) return 'in-person';
    if (ONLINE.test(e.location || '') || e.type === 'Webinar') return 'online';
    if (ev.inPerson === false && !e.city) return 'online';
    if (e.city || e.state || e.coordinates) return 'in-person';
    return null;
};

/** Expected-but-unannounced events (`unconfirmed`) and low-confidence rows from the events sheet. */
export const isUnconfirmed = (e: AppEvent): boolean => {
    const ev = e as EventLike;
    if (ev.unconfirmed) return true;
    const c = ev.confidence;
    if (c === undefined || c === null || c === '') return false;
    const n = Number(c);
    if (Number.isFinite(n)) return n <= 1 ? n < 0.5 : n < 50;
    return /^(low|unconfirmed|tentative|estimated|expected|unverified)$/i.test(String(c).trim());
};

/** "Organizer · City, ST" (or "Online"). */
export const metaLine = (e: AppEvent): string => {
    const place = formatOf(e) === 'online' && !e.city
        ? 'Online'
        : e.city && e.state ? `${e.city}, ${e.state}` : (e.location || '');
    return [e.organizer, place].filter(Boolean).join(' · ');
};

export type EventStatus = 'now' | 'next' | 'week' | null;

export const statusOf = (e: AppEvent, today: Date, nextId: string | null, showPast: boolean): EventStatus => {
    if (showPast) return null;
    if (isHappeningNow(e, today)) return 'now';
    if (e.id === nextId) return 'next';
    const start = parseLocalDate(e.date);
    const days = (start.getTime() - today.getTime()) / 86400000;
    if (days > 0 && days <= 7) return 'week';
    return null;
};

export const STATUS_TEXT: Record<Exclude<EventStatus, null>, { label: string; cls: string }> = {
    now: { label: 'Happening now', cls: 'text-green-400' },
    next: { label: 'Next up', cls: 'text-brand-accent' },
    week: { label: 'This week', cls: 'text-sky-300' },
};

/** Travel help: in-person events with a place, that haven't ended yet. */
export const wantsTravel = (e: AppEvent): boolean =>
    formatOf(e) === 'in-person' && !!(e.city && e.state) && isUpcomingOrOngoing(e);
