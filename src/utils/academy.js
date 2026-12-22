// Survey Academy hand-off: reads untrusted URL parameters into safe prefill values.
// Plain JavaScript so the same rules run in the app and in the Node test suite.

/** The only place "Back to Survey Academy" ever points. Never taken from a URL. */
export const ACADEMY_HOME = 'https://p2az5mr26xj27900pxtn.c.websim.com/';
export const ACADEMY_NOTICE = 'Details brought over from Survey Academy. Check them before continuing.';

const US_STATES = new Set(['AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD', 'MA', 'MI', 'MN', 'MS',
  'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY']);

const SESSION_KEY = 'ss.from';

const params = (search) => {
  try { return new URLSearchParams(typeof search === 'string' ? search : ''); } catch { return new URLSearchParams(); }
};

/** True when this link came from the Academy. */
export const isFromAcademy = (search) => params(search).get('from') === 'academy';

/** Remembers the Academy as the source for this browser session (so it survives sign-in). */
export function rememberAcademy(search) {
  try {
    if (isFromAcademy(search)) sessionStorage.setItem(SESSION_KEY, 'academy');
    return sessionStorage.getItem(SESSION_KEY) === 'academy';
  } catch { return isFromAcademy(search); }
}
export function cameFromAcademy() {
  try { return sessionStorage.getItem(SESSION_KEY) === 'academy'; } catch { return false; }
}

// Contact details and license numbers are never accepted from a URL.
const looksLikeContact = (v) => /@/.test(v) || /(\d[\s().-]*){7,}/.test(v);

/** Trimmed, single-line text within `max` characters; anything longer, empty or contact-like is ignored. */
function text(raw, max) {
  if (typeof raw !== 'string') return '';
  const v = raw.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!v || v.length > max || looksLikeContact(v)) return '';
  return v;
}
function state(raw) {
  const v = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  return /^[A-Z]{2}$/.test(v) && US_STATES.has(v) ? v : '';
}
/** A website: http(s) only, no credentials, at most 200 characters. Bare domains get https://. */
function website(raw) {
  const v = typeof raw === 'string' ? raw.trim() : '';
  if (!v || v.length > 200 || /\s/.test(v)) return '';
  try {
    const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
    if (!/^https?:$/.test(u.protocol) || u.username || u.password || !u.hostname.includes('.')) return '';
    return u.href;
  } catch { return ''; }
}
/** A credential type such as "PLS" or "LSIT" — letters only, so a license number can't slip through. */
function credential(raw) {
  const v = text(raw, 40);
  return /^[A-Za-z][A-Za-z .&/-]*$/.test(v) && !/\d/.test(v) ? v : '';
}

/** /list?intent=list&from=academy&firm=&city=&state=&site=&role= → wizard prefill. Unknown keys are ignored. */
export function readListPrefill(search) {
  const p = params(search);
  if (p.get('from') !== 'academy') return null;
  const out = { firm: text(p.get('firm'), 120), state: state(p.get('state')), city: text(p.get('city'), 80), website: website(p.get('site')), role: text(p.get('role'), 80) };
  return Object.values(out).some(Boolean) ? out : null;
}

/** /resume?from=academy&name=&state=&headline=&credential= → résumé suggestions. */
export function readResumePrefill(search) {
  const p = params(search);
  if (p.get('from') !== 'academy') return null;
  const out = { name: text(p.get('name'), 100), state: state(p.get('state')), headline: text(p.get('headline'), 160), credential: credential(p.get('credential')) };
  return Object.values(out).some(Boolean) ? out : null;
}

const EPOCH = new Date(0).toISOString();
/** A draft the person has already touched on this device. */
export const isRealDraft = (d) => !!d && typeof d === 'object' && !!d.updatedAt && d.updatedAt !== EPOCH;

/**
 * The wizard's starting draft. A draft already on this device always wins over the URL.
 * The prefilled draft keeps the "untouched" timestamp, so nothing is saved until the person acts.
 */
export function startingDraft(saved, prefill, empty) {
  if (isRealDraft(saved)) return { draft: saved, prefilled: false };
  if (!prefill) return { draft: saved || empty, prefilled: false };
  const form = {};
  if (prefill.city) form.city = prefill.city;
  if (prefill.website) form.website = prefill.website;
  if (prefill.role) form.role = prefill.role;
  return { draft: { ...empty, intent: 'list', step: 'search', query: prefill.firm, state: prefill.state, form, source: 'academy' }, prefilled: true };
}

/** Résumé suggestions limited to fields the résumé has left empty. Saved data is never overwritten. */
export function resumeSuggestions(resume, prefill) {
  if (!prefill) return {};
  const r = resume || {};
  const out = {};
  if (prefill.name && !String(r.name || '').trim()) out.name = prefill.name;
  if (prefill.state && !String(r.state || '').trim()) out.state = prefill.state;
  if (prefill.headline && !String(r.headline || '').trim()) out.headline = prefill.headline;
  if (prefill.credential && !String(r.certifications || '').trim()) out.certifications = prefill.credential;
  return out;
}
