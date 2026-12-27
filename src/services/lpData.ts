/* Data the landing page tools read: state law (static file), directory demand (admin report), and open jobs. */
import { api } from './api.ts';
import { orgService } from './orgService.ts';

export interface StateLaw { n: string; fc?: string; fs?: string; fu?: string; ap?: number; an?: string }
let lawCache: Promise<Record<string, StateLaw>> | null = null;
export const stateLaw = () => (lawCache ||= fetch('./data/state-law.json').then(r => r.json()).then(d => d.states).catch(() => ({})));

/** 90 days of directory searches by state, county and project type (top 100 areas, admin only). */
export interface DemandRow { state: string; county: string; project: string; searches: number; noCoverage: number }
let demandCache: { at: number; p: Promise<DemandRow[]> } | null = null;
export function demand(): Promise<DemandRow[]> {
  if (!demandCache || Date.now() - demandCache.at > 5 * 60e3)
    demandCache = { at: Date.now(), p: orgService.directoryAdmin().then((r: any) => (r?.demand || []).map((d: any) => ({ ...d, searches: Number(d.searches) || 0, noCoverage: Number(d.noCoverage) || 0 }))).catch(() => []) };
  return demandCache.p;
}
const sameCounty = (a = '', b = '') => a.toLowerCase().replace(/\s+(county|parish|borough)$/, '') === b.toLowerCase().replace(/\s+(county|parish|borough)$/, '');
export async function demandFor(state: string, county?: string, project?: string) {
  const rows = (await demand()).filter(r => (!state || r.state === state) && (!county || sameCounty(r.county, county)) && (!project || r.project === project));
  return { searches: rows.reduce((n, r) => n + r.searches, 0), noCoverage: rows.reduce((n, r) => n + r.noCoverage, 0) };
}

/** Anonymized quote range for a state and project type; n is 0 until at least 5 quotes from 3 firms exist. */
export interface QuoteRange { n: number; low?: number; mid?: number; high?: number }
export const quotes = (state: string, project: string): Promise<QuoteRange> =>
  api<QuoteRange>(`/api/lnd/quotes?state=${encodeURIComponent(state)}&project=${encodeURIComponent(project)}`).catch((): QuoteRange => ({ n: 0 }));

export interface JobLite { id: string; slug: string; title: string; companyName: string; location: string; state: string }
let jobsCache: Promise<JobLite[]> | null = null;
const stateOf = (j: any) => j.reportingOffice?.state || String(j.location || '').match(/,\s*([A-Z]{2})\b/)?.[1] || '';
/** Up to 600 current jobs from the public jobs list. */
export function jobs(): Promise<JobLite[]> {
  return (jobsCache ||= (async () => {
    const out: JobLite[] = [];
    let after = '';
    for (let i = 0; i < 3; i++) {
      const r: any = await api(`/api/jobs?limit=200${after ? `&after=${encodeURIComponent(after)}` : ''}`);
      for (const j of r.jobs || []) out.push({ id: j.id, slug: j.slug || j.id, title: String(j.title || ''), companyName: String(j.companyName || ''), location: String(j.location || ''), state: stateOf(j) });
      if (!r.nextCursor) break;
      after = r.nextCursor;
    }
    return out;
  })().catch(() => { jobsCache = null; return []; }));
}
export async function jobsFor(state: string, roles?: string): Promise<JobLite[]> {
  const re = roles ? new RegExp(`\\b(${roles})\\b`, 'i') : null;
  return (await jobs()).filter(j => (!state || j.state === state) && (!re || re.test(j.title)));
}
