// Marvin's answers mix Markdown with ```marvin {json}``` action blocks. This splits them apart.

export type MarvinAction =
  | { action: 'calc'; calc: string; [k: string]: unknown }
  | { action: 'open'; path: string; label?: string }
  | { action: 'scout_request'; service?: string; location?: string; timing?: string; details?: string }
  | { action: 'resume_summary'; text: string }
  | { action: 'job_post'; title?: string; description: string }
  | { action: 'watch'; id: string; title?: string };

export type Segment = { type: 'text'; text: string } | { type: 'action'; action: MarvinAction } | { type: 'pending' };

const KNOWN = new Set(['calc', 'open', 'scout_request', 'resume_summary', 'job_post', 'watch']);
const str = (v: unknown, max = 4000) => (typeof v === 'string' ? v.slice(0, max) : '');

/** Untrusted model output → a known action, or null. */
export function toAction(raw: unknown): MarvinAction | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const a = raw as Record<string, unknown>;
  if (typeof a.action !== 'string' || !KNOWN.has(a.action)) return null;
  switch (a.action) {
    case 'calc': return typeof a.calc === 'string' ? (a as MarvinAction) : null;
    case 'open': {
      const path = str(a.path, 300);
      // Only pages on this site.
      return /^\/(?!\/)[\w\-/.?=&%+]*$/.test(path) ? { action: 'open', path, label: str(a.label, 60) || undefined } : null;
    }
    case 'scout_request': return { action: 'scout_request', service: str(a.service, 80), location: str(a.location, 120), timing: str(a.timing, 60), details: str(a.details, 2000) };
    case 'resume_summary': return str(a.text) ? { action: 'resume_summary', text: str(a.text) } : null;
    case 'job_post': return str(a.description, 20000) ? { action: 'job_post', title: str(a.title, 120), description: str(a.description, 20000) } : null;
    case 'watch': return str(a.id, 300) ? { action: 'watch', id: str(a.id, 300), title: str(a.title, 160) } : null;
  }
  return null;
}

function parseAction(raw: string): MarvinAction | null {
  try { return toAction(JSON.parse(raw.trim())); } catch { return null; }
}

/**
 * Splits an answer (possibly still being written) into text and actions. Actions come as ```marvin blocks,
 * but models also write them as ```json blocks or a bare {"action": …} line, so those count too.
 * An unfinished action at the end shows as "pending".
 */
export function splitAnswer(text: string): Segment[] {
  const out: Segment[] = [];
  const re = /```[^\n]*\n([\s\S]*?)```|^[ \t]*(\{\s*"action"\s*:[^\n]*\})[ \t]*$/gm;
  let at = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const action = parseAction(m[1] ?? m[2] ?? '');
    if (!action && m[1] !== undefined && !/^```marvin/.test(m[0])) continue; // an ordinary code block stays as text
    if (m.index > at) out.push({ type: 'text', text: text.slice(at, m.index) });
    if (action) out.push({ type: 'action', action });
    at = m.index + m[0].length;
  }
  const rest = text.slice(at);
  const open = rest.search(/```marvin|^[ \t]*\{\s*"action"(?![^\n]*\}[ \t]*$)/m);
  const fenceOpen = /```marvin/.test(rest) || ((rest.match(/```/g) || []).length % 2 === 1 && /```(json)?[ \t]*\n[ \t]*\{\s*"action"/.test(rest));
  const cut = fenceOpen ? rest.search(/```(marvin|json)?[ \t]*\n[ \t]*(\{\s*"action"|$)/) : open;
  if (cut >= 0) {
    if (cut > 0) out.push({ type: 'text', text: rest.slice(0, cut) });
    out.push({ type: 'pending' });
  } else if (rest) out.push({ type: 'text', text: rest });
  return out.filter((s) => s.type !== 'text' || s.text.trim());
}

/** The answer as plain text for copying, without the action blocks. */
export const answerText = (text: string) =>
  splitAnswer(text).filter((s): s is { type: 'text'; text: string } => s.type === 'text').map((s) => s.text.trim()).join('\n\n');
