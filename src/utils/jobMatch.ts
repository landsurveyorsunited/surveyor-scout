import type { ResumeData } from './resume.ts';
import { splitList, licenseLabels } from './resumeBasics.ts';
import { US_STATES } from './usStates.ts';

const US_STATES_BY_CODE: Record<string, string> = Object.fromEntries(US_STATES.map((s) => [s.abbr, s.name]));

/** One thing from the résumé that a job can mention: a skill, a piece of gear, software, a license. */
export interface MatchTerm { label: string; test: (text: string, compact: string, raw: string) => boolean }

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const compactOf = (s: string) => s.toLowerCase().replace(/[\s\-_./]+/g, '');

function wordTest(term: string): MatchTerm['test'] {
  const t = term.toLowerCase().trim();
  const re = new RegExp(`(^|[^a-z0-9])${esc(t)}($|[^a-z0-9])`);
  const c = compactOf(t);
  // "Civil 3D" should also match "Civil3D"; only for longer terms so short ones stay precise.
  return (text, compact) => re.test(text) || (c.length >= 5 && compact.includes(c));
}

const LICENSE_TYPES = ['RPLS', 'PLS', 'PSM', 'LSIT', 'SIT', 'LSI', 'PLSS', 'PS', 'LS', 'CFEDS', 'GISP', 'PE', 'EIT', 'FIT', 'CST'];

/** "PLS-TX", "Texas RPLS #1234", "LSIT (FL)" → a test that needs the license type and, when the job names a state, that state. */
function licenseTerm(raw: string): MatchTerm | null {
  const label = raw.trim();
  if (!label) return null;
  const upper = label.toUpperCase();
  const type = LICENSE_TYPES.find((t) => new RegExp(`(^|[^A-Z])${t}($|[^A-Z])`).test(upper));
  if (!type) return { label, test: wordTest(label) };
  let code = '';
  for (const m of upper.matchAll(/(^|[^A-Z])([A-Z]{2})($|[^A-Z])/g)) if (US_STATES_BY_CODE[m[2]] && m[2] !== type) { code = m[2]; break; }
  if (!code) {
    const lower = label.toLowerCase();
    code = Object.entries(US_STATES_BY_CODE).find(([, name]) => lower.includes(name.toLowerCase()))?.[0] || '';
  }
  const typeTest = wordTest(type);
  const altTest = type === 'RPLS' ? wordTest('PLS') : type === 'PLS' ? wordTest('RPLS') : null;
  const stateName = code ? US_STATES_BY_CODE[code].toLowerCase() : '';
  // Codes are matched in capitals only ("IN", "OR" and "ME" are also ordinary words).
  const codeRe = code ? new RegExp(`(^|[^A-Za-z])${code}($|[^A-Za-z])`) : null;
  return {
    label,
    test: (text, compact, raw) => {
      if (!typeTest(text, compact, raw) && !altTest?.(text, compact, raw)) return false;
      return !codeRe || codeRe.test(raw) || text.includes(stateName);
    },
  };
}

/** Everything in the résumé worth matching against a job, de-duplicated. */
export function resumeTerms(r: ResumeData): MatchTerm[] {
  const out: MatchTerm[] = [];
  const seen = new Set<string>();
  const add = (t: MatchTerm | null) => {
    if (!t) return;
    const k = t.label.toLowerCase();
    if (k.length < 2 || seen.has(k)) return;
    seen.add(k); out.push(t);
  };
  for (const l of licenseLabels(r)) add(licenseTerm(l));
  for (const field of [r.software, r.equipment, r.skills, r.certifications]) {
    for (const s of splitList(field || '')) if (s.length <= 40) add({ label: s, test: wordTest(s) });
  }
  return out;
}

export function jobText(job: { title?: string; description?: string; licenseRequired?: string; location?: string; requirements?: unknown }) {
  const req = Array.isArray(job.requirements) ? job.requirements.join(' ') : typeof job.requirements === 'string' ? job.requirements : '';
  const raw = `${job.title || ''} ${job.description || ''} ${req} ${job.licenseRequired || ''} ${job.location || ''}`;
  const text = raw.toLowerCase();
  return { raw, text, compact: compactOf(text) };
}

export function matchJob(terms: MatchTerm[], job: Parameters<typeof jobText>[0]): string[] {
  if (!terms.length) return [];
  const { raw, text, compact } = jobText(job);
  return terms.filter((t) => t.test(text, compact, raw)).map((t) => t.label);
}

/** Years from the résumé: the stated number, else summed from dated experience entries. */
export function resumeYears(r: ResumeData): number | undefined {
  const stated = parseFloat(String(r.experienceYears || '').replace(/[^\d.]/g, ''));
  if (Number.isFinite(stated) && stated > 0) return stated;
  let months = 0;
  const thisYear = new Date().getFullYear();
  for (const j of r.experience || []) {
    const a = parseInt((String(j.start).match(/(19|20)\d{2}/) || [])[0] || '', 10);
    const bRaw = (String(j.end || '').match(/(19|20)\d{2}/) || [])[0];
    const b = bRaw ? parseInt(bRaw, 10) : thisYear;
    if (a && b >= a) months += (b - a) * 12 || 6;
  }
  return months ? Math.round(months / 12) : undefined;
}
