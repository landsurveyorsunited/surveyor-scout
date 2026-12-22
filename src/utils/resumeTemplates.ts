// The 9 designed résumé templates: turn a Scout résumé (or the slice of it a visitor may see) into
// the shape the templates read, render one as HTML, and print it.
import { TEMPLATES as RAW_TEMPLATES } from '../components/Career/templates/index.js';
import { SAMPLES } from '../components/Career/templates/samples.js';
import type { ResumeBody, ResumeTheme } from './resume.ts';
import { splitList } from './resume.ts';

export interface TemplateData {
  name: string; credentials: string; title: string; location: string; email: string; phone: string;
  links: string[]; summary: string;
  licenses: { type: string; number: string; state: string }[];
  experience: { role: string; company: string; location: string; start: string; end: string; bullets: string[] }[];
  education: { degree: string; school: string; year: string; note: string }[];
  skills: string[]; software: string[]; equipment: string[]; certifications: string[];
  projects: { name: string; client: string; type: string; size: string }[];
  publications: string[];
}
export interface ResumeTemplate {
  id: string; name: string; level: 'entry' | 'pro' | 'senior'; accent: string; desc: string;
  render: (d: TemplateData, theme: { accent: string; dense?: boolean }) => string;
}

export const TEMPLATES = RAW_TEMPLATES as ResumeTemplate[];
export const DEFAULT_TEMPLATE = 'modern';
export const LEVELS: Record<ResumeTemplate['level'], string> = { entry: 'Entry level', pro: 'Professional', senior: 'Senior' };
export const templateById = (id?: string | null) => TEMPLATES.find((t) => t.id === id) || TEMPLATES.find((t) => t.id === DEFAULT_TEMPLATE)!;

/** Accent swatches offered in Adapt (the template's own colour is always first). */
export const ACCENTS = ['#e8760a', '#2563eb', '#b7862b', '#0d9488', '#7c3aed', '#15803d', '#dc2626', '#0e7490', '#334155'];

/** Sections someone can leave out of the designed page. */
export const HIDEABLE: [string, string][] = [
  ['summary', 'Summary'], ['experience', 'Experience'], ['projects', 'Projects'], ['education', 'Education'],
  ['licenses', 'Licenses'], ['skills', 'Skills & tools'], ['certifications', 'Certifications'], ['publications', 'Publications'], ['contact', 'Contact details'],
];

export const PAGE_W = 816;
export const PAGE_H = 1056;
const PRINT_PAGE_H = 960; // later printed pages lose 0.5in top and bottom to the @page margins
export const pageCount = (h: number) => (h <= PAGE_H + 2 ? 1 : 1 + Math.ceil((h - PAGE_H) / PRINT_PAGE_H));
/** Where the printed page breaks fall, in unscaled pixels. */
export const pageBreaks = (h: number) => Array.from({ length: pageCount(h) - 1 }, (_, i) => PAGE_H + i * PRINT_PAGE_H);

const t = (v: unknown) => (v == null ? '' : String(v)).trim();
const lines = (v: unknown) => (Array.isArray(v) ? v.map(t) : String(v || '').split('\n').map(t)).filter(Boolean);
const list = (v: unknown) => (Array.isArray(v) ? v.map(t).filter(Boolean) : splitList(String(v || '')));
const bulletsOf = (details: string) => lines(details).map((l) => l.replace(/^[•\-*–·]\s*/, '')).filter(Boolean);

/** The parts of a résumé (or a filtered public profile) that the templates read. Missing parts are left empty. */
export function templateData(r: Partial<ResumeBody> & Record<string, any>): TemplateData {
  return {
    name: t(r.name), credentials: t(r.credentials), title: t(r.headline),
    location: [t(r.city), t(r.state)].filter(Boolean).join(', '),
    email: t(r.email), phone: t(r.phone), links: lines(r.links), summary: t(r.summary),
    licenses: (r.licenses || []).filter((l: any) => l && t(l.type)).map((l: any) => ({ type: t(l.type), number: t(l.number), state: t(l.state) })),
    experience: (r.experience || []).map((j: any) => ({ role: t(j.title), company: t(j.company), location: t(j.location), start: t(j.start), end: t(j.end), bullets: bulletsOf(j.details) }))
      .filter((j: any) => j.role || j.company || j.bullets.length),
    education: (r.education || []).map((e: any) => ({ degree: t(e.degree), school: t(e.school), year: t(e.year), note: t(e.note) })).filter((e: any) => e.degree || e.school),
    skills: list(r.skills), software: list(r.software), equipment: list(r.equipment), certifications: list(r.certifications),
    projects: (r.projects || []).map((p: any) => ({ name: t(p.name), client: t(p.client), type: t(p.type), size: t(p.size) })).filter((p: any) => p.name || p.client),
    publications: lines(r.publications),
  };
}

/** True when there's enough to show the person's own résumé instead of the sample. */
export const hasTemplateContent = (d: TemplateData) => !!(d.name && (d.summary || d.experience.length || d.skills.length || d.licenses.length || d.education.length));

/** The template's sample person, for an empty résumé. */
export const sampleData = (id: string): TemplateData => templateData(toBody((SAMPLES as any)[id] || {}));
// Samples use the templates' own shape; map them back so one function cleans everything.
function toBody(s: any): any {
  const [city, state] = String(s.location || '').split(/,\s*/);
  return {
    ...s, headline: s.title, city: city || '', state: state || '',
    links: (s.links || []).join('\n'), publications: (s.publications || []).join('\n'),
    experience: (s.experience || []).map((e: any) => ({ ...e, title: e.role, details: (e.bullets || []).join('\n') })),
  };
}

/** Render one template as HTML. `theme.hide` drops whole sections. */
export function renderResume(id: string | undefined, d: TemplateData, theme: ResumeTheme = {}): string {
  const tpl = templateById(id);
  const hide = new Set(theme.hide || []);
  const data: TemplateData = { ...d };
  for (const k of ['summary'] as const) if (hide.has(k)) data[k] = '';
  for (const k of ['experience', 'projects', 'education', 'licenses', 'certifications', 'publications'] as const) if (hide.has(k)) (data as any)[k] = [];
  if (hide.has('skills')) Object.assign(data, { skills: [], software: [], equipment: [] });
  if (hide.has('contact')) Object.assign(data, { email: '', phone: '', links: [] });
  return tpl.render(data, { accent: theme.accent || tpl.accent, dense: !!theme.dense });
}

/** Print just this résumé (the browser's dialog saves it as a PDF). */
export function printResume(html: string, name = '') {
  let root = document.getElementById('resume-print-root');
  if (!root) { root = document.createElement('div'); root.id = 'resume-print-root'; document.body.appendChild(root); }
  root.innerHTML = html;
  const prevTitle = document.title;
  document.title = name ? `${name} - Resume` : 'Resume';
  document.body.classList.add('printing-resume');
  const done = () => {
    document.body.classList.remove('printing-resume');
    root!.innerHTML = '';
    document.title = prevTitle;
  };
  window.addEventListener('afterprint', done, { once: true });
  // Let the webfonts settle so the PDF matches the preview.
  (document.fonts?.ready || Promise.resolve()).then(() => window.print());
}

/** Link to someone's profile opened at their résumé, optionally in a given template. */
export function resumeShareLink(base: string, template?: string): string {
  const url = new URL(base);
  url.searchParams.set('resume', template || '1');
  return url.href;
}

/** The address of the bare, embeddable résumé page (for an iframe on someone's own site). */
export function resumeEmbedUrl(username: string, template?: string): string {
  const url = new URL(window.location.pathname, window.location.origin);
  url.searchParams.set('embed', 'resume');
  url.searchParams.set('profile', username);
  if (template) url.searchParams.set('t', template);
  return url.href;
}
export const resumeEmbedSnippet = (username: string, template?: string) =>
  `<iframe src="${resumeEmbedUrl(username, template)}" title="Résumé" style="width:100%;max-width:816px;height:1100px;border:0" loading="lazy"></iframe>`;
