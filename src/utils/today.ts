// One place for "what day is it" and for reading event dates.
// Event dates are plain 'YYYY-MM-DD' strings. `new Date('2027-01-06')` treats that as UTC
// midnight, which shows as Jan 5 anywhere in the Americas, so parse them as local dates instead.

/** Parses 'YYYY-MM-DD' (or anything starting with it) as local midnight. */
export const parseLocalDate = (s?: string): Date => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || '');
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const d = new Date(s || '');
    d.setHours(0, 0, 0, 0);
    return d;
};

/** Today's date at local midnight. */
export const today = (): Date => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
};

/** Today as 'YYYY-MM-DD' in the visitor's time zone. */
export const todayISO = (): string => {
    const d = today();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

type Dated = { date: string; endDate?: string };

/** Last day of the event (its end date, or its start date for one-day events). */
export const eventEnd = (e: Dated): Date => parseLocalDate(e.endDate || e.date);

/** Hasn't finished yet — includes events running today. */
export const isUpcomingOrOngoing = (e: Dated, now = today()): boolean => eventEnd(e) >= now;

export const isHappeningNow = (e: Dated, now = today()): boolean =>
    parseLocalDate(e.date) <= now && eventEnd(e) >= now;

/** "Jan 6–8, 2027", "Jan 28 – Feb 1, 2027", or "Feb 11, 2027". */
export const formatEventRange = (e: Dated): string => {
    const start = parseLocalDate(e.date);
    if (isNaN(start.getTime())) return e.date || '';
    const end = e.endDate ? parseLocalDate(e.endDate) : start;
    const md = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const y = end.getFullYear();
    if (end.getTime() === start.getTime()) return `${md(start)}, ${y}`;
    if (start.getFullYear() !== y) return `${md(start)}, ${start.getFullYear()} – ${md(end)}, ${y}`;
    if (start.getMonth() === end.getMonth()) return `${md(start)}–${end.getDate()}, ${y}`;
    return `${md(start)} – ${md(end)}, ${y}`;
};
