// Marvin → another form: "Add to résumé" or "Use in job post" leaves the text here, and that page takes it once.
export type MarvinHandoff =
  | { kind: 'resume_summary'; text: string }
  | { kind: 'job_post'; title: string; description: string };

const KEY = 'marvin-handoff';

export function setHandoff(h: MarvinHandoff) {
  try { sessionStorage.setItem(KEY, JSON.stringify({ ...h, at: Date.now() })); } catch { /* storage blocked */ }
}

/** Returns the waiting hand-off of this kind (less than 10 minutes old) and clears it. */
export function takeHandoff<K extends MarvinHandoff['kind']>(kind: K): Extract<MarvinHandoff, { kind: K }> | null {
  try {
    const h = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    if (!h || h.kind !== kind || Date.now() - (h.at || 0) > 600000) return null;
    sessionStorage.removeItem(KEY);
    return h;
  } catch { return null; }
}
