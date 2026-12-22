// Plain words for the landing area card. Plain JS so the Node tests can import it.

/** Days → "this week", "about 10 days", "about 2–3 weeks", "4–6 weeks", "2+ months". */
export function daysPhrase(days) {
  const d = Math.max(0, Math.round(Number(days)));
  if (!Number.isFinite(d)) return '';
  if (d <= 6) return 'this week';
  if (d <= 12) return `about ${d} days`;
  if (d < 56) { const w = d / 7; const lo = Math.floor(w), hi = Math.ceil(w); return lo === hi ? `about ${lo} weeks` : `about ${lo}–${hi} weeks`; }
  return d < 60 ? 'about 8 weeks' : '2+ months';
}

/** Range of days → "2–4 weeks" style text, collapsing when both ends read the same. */
export function rangePhrase(low, high) {
  const a = daysPhrase(low), b = daysPhrase(high);
  if (a === b) return a;
  const weeks = (d) => Math.round(d / 7);
  if (low >= 7 && high < 60) return `about ${weeks(low)}–${Math.max(weeks(low) + 1, weeks(high))} weeks`;
  return `${a.replace(/^about /, '')} to ${b.replace(/^about /, '')}`;
}

/** { text, detail } for the wait line, from the server's wait stats. */
export function waitLine(wait) {
  if (!wait || !wait.firms) return { text: 'Wait times not shared by firms here yet', detail: '' };
  if (wait.firms >= 3) {
    const text = `Typical wait: ${wait.lowDays !== null && wait.highDays !== null && wait.lowDays !== wait.highDays ? rangePhrase(wait.lowDays, wait.highDays) : daysPhrase(wait.medianDays)}`;
    return { text, detail: `${wait.firms} firms, updated in the last 60 days` };
  }
  const list = wait.answers.map(daysPhrase);
  if (wait.firms === 1) return { text: `1 firm says ${list[0]}`, detail: 'Updated in the last 60 days' };
  return { text: list[0] === list[1] ? `2 firms say ${list[0]}` : `2 firms say ${list[0]} and ${list[1].replace(/^about /, '')}`, detail: 'Updated in the last 60 days' };
}

/** "3 surveying firms list this area" / "2 more nearby" */
export function countLines(stats, stateName) {
  if (!stats) return { main: '', extra: '' };
  const n = stats.listsArea, m = stats.nearby;
  const firms = (k) => `${k} surveying firm${k === 1 ? '' : 's'}`;
  // With none listing the area, nearby firms aren't "more" of anything.
  const more = n ? `${m} more` : `${m} firm${m === 1 ? '' : 's'}`;
  if (stateName) {
    return { main: n ? `${firms(n)} serve${n === 1 ? 's' : ''} ${stateName}` : `No firm lists ${stateName} yet`, extra: m ? `${more} with an office there` : '' };
  }
  return { main: n ? `${firms(n)} list${n === 1 ? 's' : ''} this area` : 'No firm lists this area yet', extra: m ? `${more} nearby` : '' };
}

export function waitlistLine(wait) {
  return wait && wait.waitlist > 0 && wait.total > 0 ? `${wait.waitlist} of ${wait.total} ha${wait.waitlist === 1 ? 's' : 've'} a waitlist` : '';
}
