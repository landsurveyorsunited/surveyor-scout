import { ApiError } from '../../services/api.ts';

/** What the server read before answering, shown as source cards under the answer. */
export type MarvinSource = { kind: string; title: string; url: string | null };
export type MarvinMeta = { sources?: MarvinSource[]; guestLeft?: number };

/**
 * Asks Marvin and calls onText with the answer so far as it's written.
 * The server sends one JSON object per line: {delta} ... then {done} or {error}.
 */
export async function streamMarvin(
  messages: { role: 'user' | 'assistant'; text: string }[],
  onText: (textSoFar: string) => void,
  signal?: AbortSignal,
  extra?: Record<string, unknown>,
  onMeta?: (meta: MarvinMeta) => void,
): Promise<string> {
  const res = await fetch('/api/ai/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...extra, messages, stream: true }),
    cache: 'no-store',
    signal,
  });
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(data?.error || `Request failed (${res.status})`, res.status, data);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let text = '';
  const handle = (line: string): boolean => {
    if (!line.trim()) return false;
    let msg: any;
    try { msg = JSON.parse(line); } catch { return false; }
    if (Array.isArray(msg.sources)) {
      onMeta?.({ sources: msg.sources, ...(typeof msg.guestLeft === 'number' ? { guestLeft: msg.guestLeft } : {}) });
    } else if (typeof msg.delta === 'string') {
      text += msg.delta;
      onText(text);
    } else if (msg.error) {
      throw new ApiError(String(msg.error), 502);
    } else if (msg.done) {
      return true;
    }
    return false;
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (value) buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      if (handle(line)) return text;
    }
    if (done) break;
  }
  if (handle(buf)) return text;
  throw new Error('The answer was cut off.');
}
