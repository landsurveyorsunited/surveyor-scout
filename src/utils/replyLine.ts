/** "Usually replies within 4 hours · answers 92% of requests", from a firm's reply stats (last 180 days, 3+ requests). */
export const replyLine = (r: { hours: number | null; rate: number }) => [
  r.hours == null ? '' : `Usually replies within ${r.hours < 24 ? `${r.hours} hour${r.hours === 1 ? '' : 's'}` : `${Math.round(r.hours / 24)} day${Math.round(r.hours / 24) === 1 ? '' : 's'}`}`,
  `answers ${r.rate}% of requests`,
].filter(Boolean).join(' · ');
