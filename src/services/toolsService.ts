import { api } from './api.ts';
import type { Facts, Geo, GeoOpts, Layout, PageBody, PageDraft } from './lpBlocks.ts';

/* Tools (Websim projects at /tool/<slug>) and landing pages (/lp/<slug>).
   server.js keeps a small store (/api/lnd); lookups and the AI swarm run here in the admin's browser. */

export type ToolRole = 'tool' | 'landing' | 'gateway';
export type Status = 'draft' | 'published';
export type Handoff = 'directory' | 'find' | 'jobs';

export interface ToolSettings {
  headline: string; subhead: string; cta: string; projectType: string; handoff: Handoff; height: number; page: string;
  /** Phones: 'fullscreen' (default) shows a card that opens the tool edge to edge; 'inline' embeds it, capped at 70% of the screen. */
  mobile?: 'fullscreen' | 'inline';
  /** Let the project size its frame with { type: 'resize', height } bridge messages. */
  autoHeight?: boolean;
}
export interface ToolInfo { entry?: string; hasServer?: boolean; fileCount?: number; htmlPages?: string[]; owner?: string | null; latestVersion?: number; checkedAt?: string; unavailable?: boolean }
export interface ToolData { title: string; description: string; role: ToolRole; projectId: string; version: number; settings: ToolSettings; sourceUrl: string; info: ToolInfo; autoUpdate?: boolean }
export interface Tool extends ToolData { id: string; slug: string; status: Status; at?: string }

export type LpFacts = Facts;
export type LpGeo = Geo;
export type LpPageData = PageBody;
export interface LpData {
  title: string; purpose: string; geo: LpGeo; template: string; toolSlug: string; notes: string; page: LpPageData;
  /** v2: block layout (v1 pages have none and render as 'classic'), geo meta options, named reviewer, admin's unpublished changes. */
  layout?: Layout; country?: string; geoOpts?: GeoOpts; reviewer?: string; draft?: PageDraft | null;
}
export interface LpPage extends LpData { id: string; slug: string; status: Status; at?: string }
/** The stored fields of a page (what PATCH /api/lnd/:id takes as data). */
export const lpDataOf = (p: LpPage): LpData => ({
  title: p.title, purpose: p.purpose, geo: p.geo, template: p.template, toolSlug: p.toolSlug, notes: p.notes, page: p.page,
  layout: p.layout, country: p.country, geoOpts: p.geoOpts, reviewer: p.reviewer, draft: p.draft ?? null,
});

export interface LeadRow {
  id: string; kind: 'tool' | 'lp'; slug: string; signedIn: boolean; scout: string | null; at: string;
  site: { city?: string; state?: string; zip?: string }; contact: { name: string; email?: string; phone?: string };
  projectType: string; timing: string; message: string; utm: Record<string, string> | 0;
}

interface Item<T> { id: string; kind: 'tool' | 'lp'; slug: string; status: Status; data: T; at: string }
const flat = <T,>(i: Item<T>) => ({ ...(i.data as any), id: i.id, slug: i.slug, status: i.status, at: i.at });

export const lnd = {
  async list() {
    const r = await api<{ on: boolean; items: Item<any>[]; leads: LeadRow[]; views?: Record<string, number> }>('/api/lnd');
    return {
      on: r.on, leads: r.leads, views: r.views || {},
      tools: r.items.filter(i => i.kind === 'tool').map(i => flat<ToolData>(i) as Tool),
      pages: r.items.filter(i => i.kind === 'lp').map(i => flat<LpData>(i) as LpPage),
    };
  },
  create: async (kind: 'tool' | 'lp', slug: string, data: ToolData | LpData) => flat((await api<{ item: Item<any> }>('/api/lnd', { body: { kind, slug, data } })).item),
  update: async (id: string, body: { slug?: string; status?: Status; data?: unknown; note?: string; restore?: number }) => flat((await api<{ item: Item<any> }>(`/api/lnd/${id}`, { method: 'PATCH', body })).item),
  remove: (id: string) => api(`/api/lnd/${id}`, { method: 'DELETE' }),
  /** Server-side check of every tool's Websim project for a newer version (auto-updates where switched on). */
  resync: () => api<{ tools: { slug: string; version: number; latestVersion: number; unavailable: boolean; updated: boolean; error?: string }[] }>('/api/admin/tools/resync', { method: 'POST' }),
  versions: (id: string) => api<{ versions: { note: string; at: string }[] }>(`/api/lnd/${id}`),
  setOn: (on: boolean) => api('/api/lnd/switch', { body: { on } }),
  async get<T>(kind: 'tool' | 'lp', slug: string): Promise<{ redirect?: string; item?: T }> {
    const r = await api<{ redirect?: string; item?: Item<any> }>(`/api/lnd/${kind}/${encodeURIComponent(slug)}`);
    return r.redirect ? { redirect: r.redirect } : { item: flat(r.item!) as T };
  },
  /** Counts one view of a published page (30-day totals show in the admin). */
  view: (slug: string) => api('/api/lnd/view', { body: { slug } }).catch(() => {}),
  lead: (body: Record<string, unknown>) => api<{ scout: { reference: string; firmsAlerted: number } | null; note: string | null; signedIn: boolean }>('/api/lnd/lead', { body }),
};

/* ---- Websim project lookup (Websim's API answers this app's own origin directly) ---- */
export interface ResolvedProject {
  projectId: string; version: number; latestVersion: number; title: string; description: string; owner: string | null;
  fileCount: number; hasServer: boolean; entry: string; htmlPages: string[]; suggestedSlug: string; sourceUrl: string;
}
const WS = 'https://api.websim.com/api/v1';
export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');

export function parseWebsimRef(input: string): { user?: string; slug?: string; id?: string; version?: number } | null {
  const s = input.trim();
  let m: RegExpMatchArray | null;
  if ((m = s.match(/websim\.(?:com|ai)\/@([\w.-]+)\/([\w-]+)/i))) return { user: m[1], slug: m[2] };
  if ((m = s.match(/websim\.(?:com|ai)\/p\/([a-z0-9_-]{8,})(?:\/(\d+))?/i))) return { id: m[1], version: m[2] ? Number(m[2]) : undefined };
  if ((m = s.match(/^(?:https?:\/\/)?([a-z0-9_-]{8,})\.c\.websim\.com/i))) return { id: m[1] };
  if ((m = s.match(/^@([\w.-]+)\/([\w-]+)/))) return { user: m[1], slug: m[2] };
  if ((m = s.match(/^[a-z0-9_-]{12,}$/i))) return { id: s };
  return null;
}

async function wsJson(url: string) {
  const r = await fetch(url, { headers: { accept: 'application/json' } });
  if (r.status === 403 || r.status === 404) throw new Error('That project is private or does not exist. Make it public or unlisted, then try again.');
  if (!r.ok) throw new Error(`Websim answered ${r.status}. Try again in a moment.`);
  return r.json();
}

export async function lookUpWebsimProject(input: string): Promise<ResolvedProject> {
  const ref = parseWebsimRef(input);
  if (!ref) throw new Error('Paste a Websim link like websim.com/@user/project or websim.com/p/<id>.');
  const project = ref.user
    ? (await wsJson(`${WS}/users/${encodeURIComponent(ref.user)}/slugs/${encodeURIComponent(ref.slug!)}`)).project
    : await wsJson(`${WS}/projects/${encodeURIComponent(ref.id!)}`).then(d => d.project || d);
  if (!project?.id) throw new Error('Websim did not return that project.');
  const version = ref.version || project.current_version;
  const a = await wsJson(`${WS}/projects/${project.id}/revisions/${version}/assets`);
  const files: string[] = (Array.isArray(a) ? a : a.assets || []).map((x: any) => x.path).filter(Boolean);
  const entry = files.includes('index.html') ? 'index.html' : files.find(f => f.endsWith('.html')) || 'index.html';
  return {
    projectId: project.id, version, latestVersion: project.current_version, title: project.title || project.slug || project.id,
    description: project.description || project.generated_description || '', owner: project.created_by?.username || ref.user || null,
    fileCount: files.length, hasServer: files.includes('server.js'), entry, htmlPages: files.filter(f => f.endsWith('.html')).slice(0, 40),
    suggestedSlug: slugify(project.slug || project.title || ''), sourceUrl: ref.user ? `https://websim.com/@${ref.user}/${ref.slug}` : `https://websim.com/p/${project.id}`,
  };
}

/** The two projects this feature launched with; the Tools tab offers them until they're added. */
export type ToolOverrides = Omit<Partial<ToolData>, 'settings'> & { settings?: Partial<ToolSettings> };
export const SUGGESTED_TOOLS: { url: string; slug: string; data: ToolOverrides }[] = [
  { url: 'https://websim.com/@atozenith/boundarywise', slug: 'boundarywise', data: { title: 'BoundaryWise', role: 'gateway',
    settings: { headline: 'Check your property line', subhead: 'Find your lot, answer three questions, and get a plain-English read on your boundary risk.', cta: 'Want a licensed surveyor to confirm it?', projectType: 'boundary', height: 900 } } },
  { url: 'https://websim.com/@atozenith/interactive-fence-designer', slug: 'fenceline', data: { title: 'Fenceline', role: 'landing',
    settings: { headline: 'Design your fence on your own lot', subhead: 'Draw it on the map, pick a material, and check your state’s fence rules.', cta: 'Make sure it goes on the right line', projectType: 'fence', height: 900 } } },
];

export function toolData(p: ResolvedProject, over: ToolOverrides = {}): ToolData {
  return {
    title: over.title || p.title, description: over.description ?? p.description, role: over.role || 'landing', projectId: p.projectId, version: p.version, sourceUrl: p.sourceUrl,
    info: { entry: p.entry, hasServer: p.hasServer, fileCount: p.fileCount, htmlPages: p.htmlPages, owner: p.owner, latestVersion: p.latestVersion },
    settings: { headline: '', subhead: '', cta: '', projectType: 'not_sure', handoff: 'directory', height: 820, page: '', ...over.settings },
  };
}

/** A link that opens /tool/<slug> or /lp/<slug> from outside the app (Websim hosting has no real sub-paths). */
export function publicLink(kind: 'tool' | 'lp', slug: string): string {
  const { hostname, pathname, origin } = window.location;
  const projectId = hostname.match(/^([a-z0-9_]+)\.c\.websim\.com$/i)?.[1];
  const url = projectId ? new URL(`https://websim.com/p/${projectId}`) : new URL(pathname, origin);
  url.searchParams.set(kind, slug);
  return url.href;
}

/** UTM tags from the outer page URL and the hash route, for lead attribution. */
export function readUtm(): Record<string, string> {
  const out: Record<string, string> = {};
  const hashQuery = window.location.hash.split('?')[1] || '';
  for (const sp of [new URLSearchParams(window.location.search), new URLSearchParams(hashQuery)]) {
    for (const k of ['source', 'medium', 'campaign', 'term', 'content']) {
      const v = sp.get(`utm_${k}`);
      if (v) out[k] = v.slice(0, 80);
    }
  }
  return out;
}
