import jsPDF from 'jspdf';

export interface ResumeJob { id: string; title: string; company: string; location: string; start: string; end: string; details: string }
export interface ResumeSchool { id: string; school: string; degree: string; year: string; note?: string }
export interface ResumeProject { id: string; name: string; client: string; type: string; size: string }
export interface ResumeLicense { id: string; type: string; state: string; number: string; expiry: string }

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

export const splitList = (s: string) => String(s || '').split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
export const joinList = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))].join(', ');
export const newId = () => Math.random().toString(36).slice(2, 10);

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

export const licenseLabel = (l: ResumeLicense) => [l.type, l.state].filter(Boolean).join('-');
export const licenseLabels = (r: Pick<ResumeData, 'licenses'>) => (r.licenses || []).filter((l) => l.type).map(licenseLabel);
const licenseLine = (l: ResumeLicense) => [licenseLabel(l), l.number ? `#${l.number}` : '', l.expiry ? `exp. ${l.expiry}` : ''].filter(Boolean).join(' ');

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
export function resumeToText(r: ResumeBody): string {
  const lines: string[] = [];
  lines.push(r.name, [r.headline, [r.city, r.state].filter(Boolean).join(', ')].filter(Boolean).join(' · '));
  lines.push([r.email, r.phone].filter(Boolean).join(' · '), '');
  if (r.summary) lines.push('SUMMARY', r.summary, '');
  if (r.licenses.length) lines.push('LICENSES', r.licenses.map(licenseLine).join(', '), '');
  if (r.experienceYears) lines.push(`YEARS OF EXPERIENCE: ${r.experienceYears}`, '');
  if (r.experience.length) {
    lines.push('EXPERIENCE');
    for (const j of r.experience) {
      lines.push(`${j.title}${j.company ? ` — ${j.company}` : ''}${j.location ? `, ${j.location}` : ''} (${[j.start, j.end || 'Present'].filter(Boolean).join(' – ')})`);
      if (j.details) lines.push(j.details);
    }
    lines.push('');
  }
  if (r.skills) lines.push('SKILLS', splitList(r.skills).join(', '), '');
  if (r.equipment) lines.push('EQUIPMENT', splitList(r.equipment).join(', '), '');
  if (r.software) lines.push('SOFTWARE', splitList(r.software).join(', '), '');
  if (r.certifications) lines.push('CERTIFICATIONS', splitList(r.certifications).join(', '), '');
  if (r.education.length) {
    lines.push('EDUCATION');
    for (const e of r.education) lines.push([e.degree, e.school, e.year].filter(Boolean).join(' · '));
    lines.push('');
  }
  const projects = (r.projects || []).filter((p) => p.name);
  if (projects.length) lines.push('KEY PROJECTS', ...projects.map((p) => [p.name, p.client, p.type, p.size].filter(Boolean).join(' · ')), '');
  const pubs = String(r.publications || '').split('\n').map((x) => x.trim()).filter(Boolean);
  if (pubs.length) lines.push('PUBLICATIONS', ...pubs);
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** A one-column PDF. "classic" is roomy; "compact" fits more on one page. */
export function resumeToPdf(r: ResumeBody, layout: ResumeLayout = r.layout || 'classic'): jsPDF {
  const compact = layout === 'compact';
  const k = compact ? 0.88 : 1; // type scale
  const doc = new jsPDF({ unit: 'mm', format: 'letter' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = compact ? 14 : 18;
  let y = compact ? 16 : 22;
  const need = (h: number) => { if (y + h > H - 14) { doc.addPage(); y = compact ? 14 : 20; } };
  const para = (text: string, size = 10, color: [number, number, number] = [40, 40, 40], indent = 0) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(size * k); doc.setTextColor(...color);
    for (const line of doc.splitTextToSize(text, W - 2 * M - indent)) { need(5); doc.text(line, M + indent, y); y += size * k * 0.45; }
  };
  const bullets = (text: string, size = 9.5) => {
    for (const raw of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
      const isBullet = /^[•\-*]\s*/.test(raw);
      const line = raw.replace(/^[•\-*]\s*/, '');
      if (isBullet) {
        doc.setFont('helvetica', 'normal'); doc.setFontSize(size * k); doc.setTextColor(40, 40, 40);
        need(5); doc.text('•', M + 1, y);
        para(line, size, [40, 40, 40], 4.5);
      } else para(line, size);
    }
  };
  const heading = (t: string) => {
    y += compact ? 1.8 : 3; need(10);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5 * k); doc.setTextColor(200, 110, 0);
    doc.text(t.toUpperCase(), M, y); y += 1.6;
    doc.setDrawColor(220, 220, 220); doc.line(M, y, W - M, y); y += compact ? 4 : 5;
  };

  doc.setFont('helvetica', 'bold'); doc.setFontSize(20 * k); doc.setTextColor(20, 20, 20);
  doc.text(r.name || 'Your name', M, y); y += compact ? 6 : 7;
  const sub = [r.headline, [r.city, r.state].filter(Boolean).join(', ')].filter(Boolean).join('  ·  ');
  if (sub) para(sub, 11, [80, 80, 80]);
  const contact = [r.email, r.phone].filter(Boolean).join('  ·  ');
  if (contact) para(contact, 9.5, [100, 100, 100]);

  if (r.summary) { heading('Summary'); para(r.summary); }
  if (r.licenses.length) { heading('Licenses'); para(r.licenses.map(licenseLine).join('  ·  ')); }
  if (r.experience.length) {
    heading('Experience');
    for (const j of r.experience) {
      need(12);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5 * k); doc.setTextColor(20, 20, 20);
      doc.text(`${j.title}${j.company ? ` — ${j.company}` : ''}`, M, y);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9 * k); doc.setTextColor(110, 110, 110);
      doc.text([j.start, j.end || 'Present'].filter(Boolean).join(' – '), W - M, y, { align: 'right' });
      y += 4.6 * k;
      if (j.location) para(j.location, 9, [110, 110, 110]);
      if (j.details) bullets(j.details);
      y += compact ? 1 : 2;
    }
  }
  const lists: [string, string][] = [['Skills', r.skills], ['Equipment', r.equipment], ['Software', r.software], ['Certifications', r.certifications]];
  if (compact) {
    // One block, one line per list.
    const filled = lists.filter(([, v]) => v);
    if (filled.length) {
      heading('Skills & tools');
      for (const [t, v] of filled) para(`${t}: ${splitList(v).join(', ')}`, 9.5);
    }
  } else {
    for (const [t, v] of lists) if (v) { heading(t); para(splitList(v).join('  ·  ')); }
  }
  if (r.education.length) {
    heading('Education');
    for (const e of r.education) para([e.degree, e.school, e.year].filter(Boolean).join('  ·  '));
  }
  return doc;
}

export const resumePageCount = (r: ResumeBody, layout?: ResumeLayout) => resumeToPdf(r, layout).getNumberOfPages();

export const resumeFileName = (r: ResumeBody, suffix = '') => `${(r.name || 'resume').replace(/[^a-z0-9]+/gi, '_')}${suffix ? `_${suffix.replace(/[^a-z0-9]+/gi, '_').slice(0, 40)}` : ''}_Resume.pdf`;

export function resumeToFile(r: ResumeBody, suffix = ''): File {
  const blob = resumeToPdf(r).output('blob');
  return new File([blob], resumeFileName(r, suffix), { type: 'application/pdf' });
}
