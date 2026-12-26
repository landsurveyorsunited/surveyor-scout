/** Jobs Desk (seeker), Talent Desk (company) and Admin → Matching. Server: the "JOB & TALENT MATCHING" block in server.js. */
import { api } from './api.ts';
import { ROLE_FAMILY_LABELS, PROJECT_LABELS, WORK_STYLE_LABELS, TRAVEL_LABELS, CRED_LABELS, payText } from './jobsV2.ts';
import { US_STATES } from '../utils/usStates.ts';

export const SPEC_LABELS: Record<string, string> = { ...PROJECT_LABELS, route_corridor: 'Right-of-way / corridor', construction: 'Construction staking', cadastral: 'Cadastral' };
/** Specialties a seeker can claim (same keys the server's taxonomy reads from job text). */
export const SPEC_KEYS = ['boundary', 'alta', 'route_corridor', 'construction', 'topographic', 'hydrographic', 'cadastral', 'subdivision', 'utility', 'geodetic_control', 'elevation_certificate', 'as_built'];
export const TOOL_LABELS: Record<string, string> = {
  civil3d: 'Civil 3D / AutoCAD', carlson: 'Carlson', trimble_access: 'Trimble Access', tbc: 'Trimble Business Center', trimble: 'Trimble equipment', leica: 'Leica',
  gnss: 'GNSS / RTK', robotic: 'Robotic total station', data_collector: 'Data collectors', microsurvey: 'MicroSurvey / STAR*NET', arcgis: 'ArcGIS', lidar: 'LiDAR / point clouds', uas: 'UAS / drone',
};
export const EMPLOYMENT = ['Full-time', 'Part-time', 'Contract', 'Temporary', 'Internship'];
export const AVAILABILITY_LABELS: Record<string, string> = { now: 'Available now', soon: 'Within a month', later: 'In a few months', not_looking: 'Not looking (paused)' };
export const START_LABELS: Record<string, string> = { now: 'Right away', soon: 'Within a month', later: 'In a few months' };
export const FIELD_LABELS: Record<string, string> = { roles: 'Target roles', market: 'Approximate area and places you would work', availability: 'Availability', skills: 'Specialties, software and equipment', licenses: 'License types, states and verification', prefs: 'Work style, travel and employment type' };
export const MX_PERM_LABELS: Record<string, string> = { matchRecommend: 'Private on-site recommendations', matchRetain: 'Keep derived match criteria', matchExtract: 'Automated criteria extraction', matchExternalAI: 'External AI processing', matchAlerts: 'Include in match alerts' };
export const SOURCE_LABELS: Record<string, string> = { direct: 'Posted on Surveyor Scout', imported: 'Imported listing', partner: 'Partner site' };

const stateName = (s?: string) => US_STATES.find((x) => x.abbr === s)?.name || s || '';
const credName = (kind: string) => (kind === 'PLS' ? 'PLS' : kind === 'SIT' ? 'LSIT/SIT' : CRED_LABELS[kind] || kind);
const lic = (tag = '') => { const [kind, jur, held] = tag.split('|'); return { kind, jur, held: (held || '').split('/').filter(Boolean) }; };
const licWhere = (jur: string) => (jur === 'ANY' ? '' : `${stateName(jur)} `);
const list = (keys: string, labels: Record<string, string>) => keys.split(',').filter(Boolean).map((k) => labels[k] || k).join(', ');

/** One plain sentence per reason/detail code produced by the server's mxScore. */
export function explain([code, d = '']: [string, string?]): string {
  switch (code) {
    case 'ROLE': return `${ROLE_FAMILY_LABELS[d] || d} role`;
    case 'ROLE_NEAR': return `${ROLE_FAMILY_LABELS[d] || d} role, close to the roles you chose`;
    case 'ROLE_OTHER': return `${ROLE_FAMILY_LABELS[d] || d} role is not one of your target roles`;
    case 'ROLE_UNCLEAR': return 'Role not clearly stated';
    case 'SKILLS': return `${list(d, { ...SPEC_LABELS, ...TOOL_LABELS })} experience`;
    case 'REQ_SKILL': return `Requires ${SPEC_LABELS[d] || TOOL_LABELS[d] || d}, which your profile doesn't list`;
    case 'REMOTE': return 'Remote role';
    case 'NEAR': { const [mi, r] = d.split('|'); return `Within your selected ${r}-mile radius (about ${mi} mi)`; }
    case 'PREF_STATE': return `In ${stateName(d)}, a place you said you'd work`;
    case 'RELOCATE': return d ? 'You are open to relocating, and relocation help is offered' : 'You are open to relocating';
    case 'FAR': return `About ${d} miles away, outside your radius`;
    case 'LOC_APPROX': return `Exact location not given (somewhere in ${stateName(d)})`;
    case 'LOC_UNKNOWN': return 'Work location not stated';
    case 'WS': return `${WORK_STYLE_LABELS[d] || d} work, as you prefer`;
    case 'WS_OTHER': return `${WORK_STYLE_LABELS[d] || d} work, not one of your work styles`;
    case 'NO_LIC': return 'No license required to start';
    case 'LIC_PREF': return `You hold the preferred ${credName(d)}`;
    case 'LIC_PREF_NOT': return `${credName(d)} preferred, not required`;
    case 'LIC_VERIFIED': { const x = lic(d); return `${licWhere(x.jur)}${credName(x.kind)} required; yours is verified`; }
    case 'LIC_SELF': { const x = lic(d); return `${licWhere(x.jur)}${credName(x.kind)} required; you listed one (self-reported)`; }
    case 'LIC_REQUIRED': case 'LIC_CHECK': case 'LIC_PATH': {
      const x = lic(d), yours = x.held.length ? `your profile lists ${x.held.map((s) => (s === 'ANY' ? 'a national' : `a ${stateName(s)}`)).join(' and ')} license` : `your profile doesn't list a ${credName(x.kind)}`;
      return code === 'LIC_PATH' ? `${licWhere(x.jur)}${credName(x.kind)} can be earned after hire; ${yours}`
        : `${licWhere(x.jur)}${credName(x.kind)} ${code === 'LIC_CHECK' ? 'may be required (confirm with the employer)' : 'required'}; ${yours}`;
    }
    case 'LIC_YOURS': return `${d.split(',').map((t) => { const x = lic(t); return `${licWhere(x.jur)}${credName(x.kind)}`; }).join(', ')} required; add your licenses to check`;
    case 'EMP': return d;
    case 'PAY_OK': return 'Pay meets your minimum';
    case 'PAY_LOW': return 'Top of the pay range is below your minimum';
    case 'PAY_UNKNOWN': return 'Pay range unavailable';
    case 'TRAVEL': return `${TRAVEL_LABELS[d] || d}, more than you want`;
    default: return code.toLowerCase().replace(/_/g, ' ');
  }
}

/** Company-side criterion line (server mxEval). */
export function criterionText(c: { c: string; s: string; d?: string }): string {
  const d = c.d || '';
  switch (c.c) {
    case 'role': return `${ROLE_FAMILY_LABELS[d] || d}${c.s === 'confirm' ? ' (no target roles shared)' : c.s === 'met' ? '' : ' is not a target role'}`;
    case 'spec': return SPEC_LABELS[d] || d;
    case 'tool': return TOOL_LABELS[d] || d;
    case 'lic': { const x = lic(d); const what = `${licWhere(x.jur)}${credName(x.kind)}`;
      return c.s === 'met' ? `${what} (${x.held[0] === 'verified' ? 'verified' : 'self-reported'})` : x.held.length ? `${what}: lists ${x.held.map(stateName).join(', ')}` : `${what}: not listed`; }
    case 'loc': return d === 'remote' ? 'Remote' : d.startsWith('near|') ? `Within their commute radius (about ${d.split('|')[1]} mi)` : d.startsWith('state|') ? `Would work in ${stateName(d.split('|')[1])}` : d === 'relocate' ? 'Open to relocating' : d === 'far' ? 'Outside their stated area' : 'Location not shared';
    case 'ws': return WORK_STYLE_LABELS[d] || d;
    case 'travel': return TRAVEL_LABELS[d] || d;
    case 'emp': return d;
    case 'pay': return c.s === 'met' ? 'Pay meets their minimum' : 'Pay may be below their minimum';
    case 'start': return c.s === 'confirm' ? 'Start date: not shared' : `Available: ${AVAILABILITY_LABELS[d] || d}`;
    default: return c.c;
  }
}

export interface MatchRules { v: string; w: Record<string, number>; strong: number; review: number; minCov: number; syn: Record<string, string> }
export interface Match {
  id: string; label: 'strong' | 'review'; score: number; cov: number; status: 'new' | 'saved' | 'dismissed' | 'applied'; open: boolean;
  C: { card: { t: string; co: string; src: string; sn: string; slug?: string | null; url?: string | null; loc: string; st: string; posted?: string | null }; roles: string[]; ws?: string | null; pay?: any; emp?: string | null };
  d: { dims: Record<string, number | null>; why: [string, string?][]; cf: [string, string?][]; cx: [string, string?][]; capped: boolean };
  rules: string; firstSeen: string; clickedAt?: string | null;
}
export const LABEL_TEXT = { strong: 'Strong match', review: 'Worth reviewing' } as const;
export const DIM_LABELS: Record<string, string> = { role: 'Role', skills: 'Skills and specialties', loc: 'Location and work style', lic: 'License', other: 'Employment type, travel, pay, availability' };
export const payLine = (p: any) => (p && p.type ? payText(p) : 'Pay not stated');

/** Same arithmetic as the server's mxLabel, for previewing rule changes in Admin before applying them. */
export function labelFor(dims: Record<string, number | null>, conflicts: number, r: MatchRules) {
  let n = 0, dn = 0;
  for (const k in r.w) { const v = dims[k]; if (v !== null && v !== undefined) { n += r.w[k] * v; dn += r.w[k]; } }
  const score = dn ? Math.round((100 * n) / dn) : 0, cov = dn / 100, strong = !conflicts && score >= r.strong;
  return strong && cov >= r.minCov ? 'strong' : score >= r.review ? 'review' : 'dropped';
}

const enc = encodeURIComponent;
export const matching = {
  matches: () => api<{ enabled: boolean; consent?: boolean; matches?: Match[]; rules?: MatchRules; pending?: boolean }>('/api/mx/matches'),
  act: (id: string, action: 'save' | 'dismiss' | 'restore' | 'applied' | 'outbound') => api(`/api/mx/matches/${enc(id)}`, { body: { action } }),
  preview: () => api<{ discoverable?: boolean; card: any }>('/api/mx/preview'),
  requests: () => api<{ requests: any[] }>('/api/mx/requests'),
  respond: (id: string, action: 'accept' | 'decline' | 'block' | 'report', reason?: string) => api<{ conversationId?: string }>(`/api/mx/requests/${enc(id)}`, { body: { action, reason } }),
  blocks: () => api<{ blocks: { companyId: string; name: string }[] }>('/api/mx/blocks'),
  block: (companyId: string, block: boolean) => api('/api/mx/blocks', { body: { companyId, block } }),
  // Talent Desk
  desk: (cid: string) => api<any>(`/api/td/${enc(cid)}`),
  grant: (cid: string, userId: string, grant: boolean) => api(`/api/td/${enc(cid)}/access`, { body: { userId, grant } }),
  createNeed: (cid: string, need: any, sort?: string) => api<any>(`/api/td/${enc(cid)}/needs`, { body: { need, sort } }),
  need: (cid: string, id: string, sort?: string) => api<any>(`/api/td/${enc(cid)}/needs/${enc(id)}${sort ? `?sort=${sort}` : ''}`),
  saveNeed: (cid: string, id: string, need: any, sort?: string) => api<any>(`/api/td/${enc(cid)}/needs/${enc(id)}`, { method: 'PUT', body: { need, sort } }),
  closeNeed: (cid: string, id: string) => api(`/api/td/${enc(cid)}/needs/${enc(id)}`, { method: 'DELETE' }),
  shortlist: (cid: string, id: string, ref: string, note: string, remove = false) => api(`/api/td/${enc(cid)}/needs/${enc(id)}/short`, { body: { ref, note, remove } }),
  contact: (cid: string, id: string, ref: string, message: string) => api(`/api/td/${enc(cid)}/needs/${enc(id)}/contact`, { body: { ref, message } }),
  correct: (cid: string, jobId: string, edits: any) => api<any>(`/api/td/${enc(cid)}/criteria/${enc(jobId)}`, { method: 'PUT', body: { edits } }),
  // Admin
  admin: () => api<any>('/api/admin/mx'),
  flags: (body: any) => api<any>('/api/admin/mx/flags', { method: 'PUT', body }),
  source: (key: string, body: any) => api('/api/admin/mx/source', { method: 'PUT', body: { key, ...body } }),
  rules: (action: 'apply' | 'rollback', rules?: Partial<MatchRules>) => api<any>('/api/admin/mx/rules', { body: { action, rules } }),
  dryrun: (vacancyId: string, profiles: any[]) => api<any>('/api/admin/mx/dryrun', { body: { vacancyId, profiles } }),
  review: (id: string, edits: any, resolve: boolean) => api<any>('/api/admin/mx/review', { body: { id, edits, resolve } }),
  recompute: (limit: number) => api<{ queued: number }>('/api/admin/mx/recompute', { body: { limit } }),
  replay: (ids?: string[]) => api<{ events: number; notices: number }>('/api/admin/mx/replay', { body: { ids } }),
};

/** A hiring-need draft from one of the company's own jobs, using the criteria the server extracted. */
export function needFromJob(job: { id: string; title: string; criteria?: any }) {
  const C = { ...(job.criteria?.criteria || {}), ...(job.criteria?.edits || {}) };
  const l = (C.creds || []).find((c: any) => c.req !== 'p');
  return {
    title: job.title, jobId: job.id, role: { v: C.roles?.[0] || '', req: 'required' }, spec: { v: (C.spec || []).map((s: any) => s.k), req: 'preferred' }, tools: { v: (C.tools || []).map((s: any) => s.k), req: 'preferred' },
    lic: l ? { kind: l.kind, jur: l.jur, req: l.req === 'r' ? 'required' : 'preferred' } : { kind: '', jur: '', req: 'preferred' },
    loc: { label: C.loc?.city ? `${C.loc.city}, ${C.loc.state}` : '' }, remote: C.ws === 'remote', ws: { v: C.ws && C.ws !== 'remote' ? C.ws : '', req: 'preferred' },
    travel: { v: C.travel || '', req: 'preferred' }, emp: { v: C.emp || '', req: 'preferred' }, pay: C.pay || null, start: { v: '', req: 'preferred' },
  };
}
export const blankNeed = () => ({ title: '', jobId: null, role: { v: '', req: 'required' }, spec: { v: [], req: 'preferred' }, tools: { v: [], req: 'preferred' }, lic: { kind: '', jur: '', req: 'preferred' },
  loc: { label: '' }, remote: false, ws: { v: '', req: 'preferred' }, travel: { v: '', req: 'preferred' }, emp: { v: '', req: 'preferred' }, pay: null, start: { v: '', req: 'preferred' } });
export { stateName, credName };
