// Opening Marvin with the page the user is on. Any component can call openMarvin(); App listens.

export type MarvinContext =
  | { kind: 'job'; id: string; label: string; manages?: boolean }
  | { kind: 'firm'; id: string; label: string }
  | { kind: 'jobDraft'; label: string; draft: Record<string, string> }
  | { kind: 'resume'; label: string }
  | { kind: 'event'; label: string; trip: Record<string, string> };

const EVENT = 'marvin:open';

export function openMarvin(context?: MarvinContext) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: context || null }));
}

export function onOpenMarvin(handler: (context: MarvinContext | null) => void) {
  const listener = (e: Event) => handler((e as CustomEvent).detail || null);
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}

/** One-tap questions that fit the attached page. */
export function contextStarters(ctx: MarvinContext): string[] {
  if (ctx.kind === 'job') {
    return ctx.manages
      ? ['Improve this listing', 'Write interview questions for this role', 'Is the pay competitive?']
      : ['Write a cover letter for this job', 'Am I a good fit for this job?', 'How should I prepare for the interview?'];
  }
  if (ctx.kind === 'resume') {
    return ['Which jobs match my résumé?', 'What should I add to my résumé for these jobs?', 'Which résumé template suits me best?'];
  }
  if (ctx.kind === 'event') {
    return ['Plan my trip to this event', 'Should I drive or fly?', 'What should I pack for this event?'];
  }
  if (ctx.kind === 'firm') {
    return ['Summarize this firm', 'Write a message asking about job openings', 'What should I ask before hiring them?'];
  }
  return ['Improve this listing', 'Suggest a fair pay range', 'Write interview questions for this role'];
}

/** What the server needs: ids for jobs and firms (it loads them itself), the text for an unsaved draft. */
export function contextForServer(ctx: MarvinContext | null) {
  if (!ctx) return undefined;
  if (ctx.kind === 'resume') return { kind: 'resume' };
  if (ctx.kind === 'event') return { kind: 'event', trip: ctx.trip };
  return ctx.kind === 'jobDraft' ? { kind: ctx.kind, draft: ctx.draft } : { kind: ctx.kind, id: ctx.id };
}
