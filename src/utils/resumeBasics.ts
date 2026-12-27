// The résumé's data shape and helpers, with no dependencies, so code on the first page (job matching,
// the résumé hook) can use them without loading the PDF library that resume.ts needs.
// resume.ts re-exports everything here, so existing imports keep working.
export interface ResumeLicense { id: string; type: string; state: string; number: string; expiry: string }

export const splitList = (s: string) => String(s || '').split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
export const joinList = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))].join(', ');
export const newId = () => Math.random().toString(36).slice(2, 10);
export const licenseLabel = (l: ResumeLicense) => [l.type, l.state].filter(Boolean).join('-');
export const licenseLabels = (r: { licenses?: ResumeLicense[] }) => (r.licenses || []).filter((l) => l.type).map(licenseLabel);

export interface ResumeJob { id: string; title: string; company: string; location: string; start: string; end: string; details: string }
export interface ResumeSchool { id: string; school: string; degree: string; year: string; note?: string }
export interface ResumeProject { id: string; name: string; client: string; type: string; size: string }

/** A named copy of the résumé tailored to one job (summary, bullets and skill order changed). */
export interface TailoredVersion {
  id: string; jobTitle: string; company: string; createdAt: number;
  /** Plain-text notes kept for older saved versions. */
  text: string;
  jobId?: string;
  name?: string;
  resume?: ResumeBody;
  missing?: string[];
}

export type ResumeLayout = 'classic' | 'compact';

/** How the designed template looks: accent colour, tighter spacing, and sections left out. */
export interface ResumeTheme { accent?: string; dense?: boolean; hide?: string[] }

/** Who sees each part of the résumé on the profile page. Contact details are never public. */
export type Audience = 'public' | 'employers' | 'private';
export const PROFILE_SECTIONS = ['basics', 'summary', 'experience', 'licenses', 'skills', 'education', 'contact'] as const;
export type ProfileSection = typeof PROFILE_SECTIONS[number];
export type Visibility = Record<ProfileSection, Audience>;
export const AUDIENCE_LABEL: Record<Audience, string> = { public: 'Public', employers: 'Employers only', private: 'Only me' };

/** Mirrors the server: older résumés follow the old "visible to employers" switch. */
export function visibilityOf(r: Pick<ResumeData, 'visibility'>, legacyTalentVisible = false): Visibility {
  const out = {} as Visibility;
  for (const k of PROFILE_SECTIONS) {
    let a: Audience = r.visibility ? (r.visibility as any)[k] : (legacyTalentVisible && ['basics', 'summary', 'licenses', 'skills'].includes(k) ? 'employers' : 'private');
    if (!['public', 'employers', 'private'].includes(a)) a = 'private';
    if (k === 'contact' && a === 'public') a = 'employers';
    out[k] = a;
  }
  return out;
}

export interface ResumeData {
  name: string; headline: string; email: string; phone: string; city: string; state: string;
  summary: string; licenses: ResumeLicense[]; skills: string; equipment: string; software: string; certifications: string;
  experienceYears: string; lookingFor: string;
  experience: ResumeJob[]; education: ResumeSchool[];
  tailored: TailoredVersion[];
  layout?: ResumeLayout;
  /** Designed template shown on the profile and printed (see utils/resumeTemplates.ts). */
  template?: string;
  theme?: ResumeTheme;
  /** ", PhD, RPLS" after the name. */
  credentials?: string;
  /** Website, ORCID, LinkedIn: one per line. */
  links?: string;
  projects?: ResumeProject[];
  /** One publication per line. */
  publications?: string;
  visibility?: Visibility;
  openToWork?: boolean;
  /** Shown to firms on Talent: would move for the right job, and where to. */
  willingToRelocate?: boolean;
  /** Recruiting agencies may contact me. Unset = on while open to work. */
  recruiterContact?: boolean;
  /** State codes, comma separated ("TX, CO"). */
  preferredStates?: string;
}
export type ResumeBody = Omit<ResumeData, 'tailored'>;

export const EMPTY_RESUME: ResumeData = {
  name: '', headline: '', email: '', phone: '', city: '', state: '',
  summary: '', licenses: [], skills: '', equipment: '', software: '', certifications: '',
  experienceYears: '', lookingFor: '', experience: [], education: [], tailored: [], layout: 'classic',
};

export const RESUME_KEY = 'surveyorScoutResume' as const;


const STATE_RE = /\b([A-Z]{2})\b/;
/** "PLS — TX", "LSIT (OK)", "Texas RPLS #1234" → a structured license. */
export function parseLicense(raw: string): ResumeLicense {
  const t = raw.trim();
  const upper = t.toUpperCase();
  const type = (upper.match(/\b(RPLS|PLS|PSM|LSIT|SIT|LSI|PS|LS|CFEDS|GISP|PE|EIT|FIT|CST)\b/) || [])[1] || '';
  const rest = type ? upper.replace(type, ' ') : upper;
  const state = (rest.match(STATE_RE) || [])[1] || '';
  const number = (t.match(/#\s*([\w-]+)/) || [])[1] || '';
  return { id: newId(), type: type || t, state: type ? state : '', number, expiry: '' };
}


/** Older saves stored licenses as one comma-separated string; bring any shape up to date. */
export function normalizeResume(raw: any): ResumeData {
  const r = { ...EMPTY_RESUME, ...(raw && typeof raw === 'object' ? raw : {}) } as any;
  if (typeof r.licenses === 'string') r.licenses = splitList(r.licenses).map(parseLicense);
  else if (!Array.isArray(r.licenses)) r.licenses = [];
  r.licenses = r.licenses.map((l: any) => ({ id: l?.id || newId(), type: String(l?.type || ''), state: String(l?.state || ''), number: String(l?.number || ''), expiry: String(l?.expiry || '') }));
  for (const k of ['skills', 'equipment', 'software', 'certifications']) if (Array.isArray(r[k])) r[k] = joinList(r[k]);
  if (!Array.isArray(r.experience)) r.experience = [];
  if (!Array.isArray(r.education)) r.education = [];
  if (!Array.isArray(r.tailored)) r.tailored = [];
  if (r.layout !== 'compact') r.layout = 'classic';
  for (const k of ['credentials', 'links', 'publications', 'template']) r[k] = typeof r[k] === 'string' ? r[k] : '';
  r.projects = (Array.isArray(r.projects) ? r.projects : []).map((p: any) => ({ id: p?.id || newId(), name: String(p?.name || ''), client: String(p?.client || ''), type: String(p?.type || ''), size: String(p?.size || '') }));
  const t = r.theme && typeof r.theme === 'object' ? r.theme : {};
  r.theme = { accent: /^#[0-9a-f]{6}$/i.test(t.accent || '') ? t.accent : '', dense: !!t.dense, hide: Array.isArray(t.hide) ? t.hide.filter((x: any) => typeof x === 'string') : [] };
  return r as ResumeData;
}

export function readStoredResume(): ResumeData {
  try {
    const raw = localStorage.getItem(RESUME_KEY);
    return raw ? normalizeResume(JSON.parse(raw)) : EMPTY_RESUME;
  } catch {
    return EMPTY_RESUME;
  }
}

export const hasResume = (r: ResumeBody) => !!(r.name && (r.summary || r.experience.length || r.skills));

/** A tailored version as a full résumé (falls back to the main one for older text-only versions). */
export function versionResume(base: ResumeData, v: TailoredVersion): ResumeBody {
  const { tailored: _t, ...body } = base;
  // The look (template, colours) and the extra sections always follow the main résumé.
  return v.resume ? { ...body, ...v.resume, licenses: base.licenses, template: base.template, theme: base.theme, credentials: base.credentials,
    links: base.links, projects: base.projects, publications: base.publications } : body;
}

/** Plain-text version, used for AI tools and as the application's résumé text. */
