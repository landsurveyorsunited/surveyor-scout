// Regression tests for the December 2026 audit: admin identity, partner-application takeover,
// recruiter consent, seeker blocks, spam guards, the scheduler header, job expiry and re-applying.
// Uses an isolated in-memory SQLite database; never calls the live project database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import server, { schema } from '../server.js';

const PLACES = { 'austin|texas': [30.27, -97.74], 'denver|colorado': [39.74, -104.99] };
const realFetch = globalThis.fetch;
globalThis.fetch = async (url) => {
  const u = new URL(String(url));
  const hit = PLACES[`${u.searchParams.get('city')}|${u.searchParams.get('state')}`.toLowerCase()];
  return new Response(JSON.stringify(hit ? [{ lat: String(hit[0]), lon: String(hit[1]) }] : []), { status: 200 });
};
test.after(() => { globalThis.fetch = realFetch; });

const REAL_ADMIN = 'a21fd41c-7991-4d55-ae8b-fa8e1f9006d2';

function harness() {
  const db = new DatabaseSync(':memory:'); db.exec(schema);
  const sent = [];
  const query = (sql, args = []) => ({
    bind: (...a) => query(sql, a),
    async all() { return { results: db.prepare(sql).all(...args) }; },
    async first() { return db.prepare(sql).get(...args) || null; },
    async run() { return { meta: { changes: db.prepare(sql).run(...args).changes } }; },
  });
  const env = {
    DB: { prepare: sql => query(sql), async batch(st) { const r = []; for (const s of st) r.push(await s.run()); return r; } },
    NOTIFICATIONS: { async send(n) { sent.push(n); return { delivered: 1 }; } },
    AI: { async chat() { return { content: 'Fit.' }; } },
  };
  // who: a user id string, or { id, username, role, anon, headers }
  async function request(path, method = 'GET', body, who) {
    const headers = { 'Content-Type': 'application/json' };
    const w = typeof who === 'string' ? { id: who } : who || {};
    if (w.id) { headers['x-websim-user-id'] = w.id; headers['x-websim-username'] = w.username || w.id; }
    if (w.anon) { headers['x-websim-user-id'] = w.anon; headers['x-websim-user-is-anonymous'] = 'true'; }
    if (w.id === 'admin') headers['x-websim-user-role'] = 'owner';
    if (w.role) headers['x-websim-user-role'] = w.role;
    Object.assign(headers, w.headers || {});
    const r = await server.fetch(new Request('https://example.test' + path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), env);
    const text = await r.text();
    return { status: r.status, body: (() => { try { return JSON.parse(text); } catch { return text; } })() };
  }
  const t = new Date().toISOString();
  const profile = (u, data) => db.prepare('INSERT INTO profiles (user_id,username,data,created_at,updated_at) VALUES (?,?,?,?,?)').run(u, u, JSON.stringify({ name: u, ...data }), t, t);
  const firm = (id, owner, data = {}) => db.prepare('INSERT INTO companies (id, owner_id, data, created_at, updated_at) VALUES (?,?,?,?,?)').run(id, owner, JSON.stringify({ name: id, slug: id, ...data }), t, t);
  const raw = (path) => server.fetch(new Request('https://example.test' + path), env);
  return { db, sent, request, profile, firm, raw };
}
const talent = (o) => ({ talent: { visible: true, headline: 'Party chief', skills: ['Trimble'], licenses: [], city: 'Austin', state: 'TX', experienceYears: 6, openToWork: true, ...o } });

test('admin is decided by user id and project role, not by a username; only owners change keys', async () => {
  const h = harness();
  // Someone who registers a username that used to be hard-coded gets nothing.
  assert.equal((await h.request('/api/admin/keys', 'GET', undefined, { id: 'impostor', username: 'clucas' })).status, 403);
  assert.equal((await h.request('/api/admin/keys', 'GET', undefined, { id: 'impostor', username: 'atozenith' })).status, 403);
  // The real accounts keep admin by their ids, and can change keys.
  assert.equal((await h.request('/api/admin/keys', 'GET', undefined, { id: REAL_ADMIN, username: 'renamed' })).status, 200);
  assert.equal((await h.request('/api/admin/keys', 'PUT', { emailFrom: 'a@b.test' }, { id: REAL_ADMIN })).status, 200);
  // Collaborators can moderate (read admin screens) but not change payment or email keys.
  assert.equal((await h.request('/api/admin/keys', 'GET', undefined, { id: 'collab', role: 'admin' })).status, 200);
  assert.equal((await h.request('/api/admin/keys', 'PUT', { emailFrom: 'x@evil.test' }, { id: 'collab', role: 'admin' })).status, 403);
  // The project owner can.
  assert.equal((await h.request('/api/admin/keys', 'PUT', { emailFrom: 'c@d.test' }, { id: 'boss', role: 'owner' })).status, 200);
});

test('a partner application cannot be taken over by re-applying with the same email from another account', async () => {
  const h = harness();
  assert.equal((await h.request('/api/partners/recruiter', 'POST', { type: 'application', name: 'Rita', email: 'rita@peak.test', company: 'Peak' }, 'rita')).status, 201);
  const steal = await h.request('/api/partners/recruiter', 'POST', { type: 'application', name: 'Mallory', email: 'rita@peak.test', company: 'Evil' }, 'mallory');
  assert.equal(steal.status, 409);
  const row = h.db.prepare("SELECT user_id, company FROM partner_applications WHERE email='rita@peak.test'").get();
  assert.equal(row.user_id, 'rita'); assert.equal(row.company, 'Peak');
  // The owner can still update their own application.
  assert.equal((await h.request('/api/partners/recruiter', 'POST', { type: 'application', name: 'Rita', email: 'rita@peak.test', company: 'Peak Talent' }, 'rita')).status, 200);
});

test('recruiters cannot shortlist, stage or schedule people who never opted in', async () => {
  const h = harness();
  h.profile('rita', {});
  h.profile('pat', talent({ openToWork: false }));            // no consent to recruiters
  h.profile('sam', talent({}));                                // open to work: recruiters allowed
  await h.request('/api/partners/recruiter', 'POST', { type: 'application', name: 'Rita', email: 'rita@peak.test', company: 'Peak Talent', state: 'TX' }, 'rita');
  const app = (await h.request('/api/admin/partners?kind=recruiter', 'GET', undefined, 'admin')).body.applications[0];
  const orgId = (await h.request(`/api/admin/partners/${app.id}`, 'POST', { status: 'approved' }, 'admin')).body.studio.orgId;
  await h.request('/api/admin/partner-programs/recruiter', 'PUT', { open: true }, 'admin');
  const companyId = (await h.request('/api/studio/mine', 'GET', undefined, 'rita')).body.orgs[0].companyId;
  const job = await h.request(`/api/companies/${companyId}/jobs`, 'POST', { title: 'Party Chief', location: 'Austin, TX', description: 'Lead a two-person crew.', status: 'active', clientName: 'Lone Star', clientState: 'TX' }, 'rita');
  assert.equal(job.status, 200, JSON.stringify(job.body));
  const jobId = job.body.job.id;
  const act = (userId, body) => h.request(`/api/studio/${orgId}/pipeline`, 'POST', { jobId, userId, ...body }, 'rita');
  for (const body of [{ action: 'shortlist' }, { action: 'note', note: 'x' }, { action: 'stage', stage: 'contacted' }, { action: 'interview', at: '2027-02-01T15:00:00Z' }])
    assert.equal((await act('pat', body)).status, 403, `${body.action} without consent`);
  assert.equal(h.db.prepare("SELECT COUNT(*) n FROM talent_pipeline WHERE user_id='pat'").get().n, 0, 'no pipeline row was created');
  // Consenting people can be shortlisted, but not scheduled or "placed" before they apply or say Interested.
  assert.equal((await act('sam', { action: 'shortlist' })).status, 200);
  assert.equal((await act('sam', { action: 'interview', at: '2027-02-01T15:00:00Z' })).status, 409);
  assert.equal((await act('sam', { action: 'stage', stage: 'placed' })).status, 409);
  assert.equal(h.sent.filter(n => n.userId === 'sam' || (n.userIds || []).includes?.('sam')).length, 0, 'nobody was notified');
});

test('a seeker who blocks a firm disappears from its Talent list; only hiring roles see Talent', async () => {
  const h = harness();
  h.firm('acme', 'owner');
  h.profile('owner', {}); h.profile('quoter', {});
  h.profile('maria', talent({ city: 'Denver', state: 'CO' }));
  h.profile('lee', talent({}));
  h.db.prepare("INSERT INTO company_members (company_id,user_id,role,created_at) VALUES ('acme','quoter','recruiter',?)").run(new Date().toISOString());
  h.db.prepare("INSERT INTO member_scopes (company_id,user_id,role,office_ids,updated_at) VALUES ('acme','quoter','quote_handler','[]',?)").run(new Date().toISOString());
  let r = await h.request('/api/talent', 'GET', undefined, 'owner');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.talent.map(x => x.userId).sort(), ['lee', 'maria']);
  // A quote handler isn't a hiring role.
  assert.equal((await h.request('/api/talent', 'GET', undefined, 'quoter')).status, 403);
  // Maria blocks Acme (the Matching block list).
  r = await h.request('/api/mx/blocks', 'POST', { companyId: 'acme' }, 'maria');
  assert.ok(r.status < 300, JSON.stringify(r.body));
  r = await h.request('/api/talent', 'GET', undefined, 'owner');
  assert.deepEqual(r.body.talent.map(x => x.userId), ['lee']);
  // Her profile shows Acme only the public view.
  const prof = await h.request('/api/profiles/maria', 'GET', undefined, 'owner');
  if (prof.status === 200) assert.notEqual(prof.body.viewer, 'employer');
});

test('contact form: honeypot is silently dropped; one anonymous visitor cannot use up everyone else\'s allowance', async () => {
  const h = harness();
  h.firm('acme', 'owner', { email: 'a@acme.test', inquiryDelivery: 'email' });
  const msg = (hp) => ({ companyId: 'acme', senderName: 'Dana', senderEmail: 'dana@home.test', message: 'Need a fence survey please', hp });
  const bot = await h.request('/api/contact', 'POST', msg('http://spam.test'), { anon: 'bot-session' });
  assert.equal(bot.status, 200);
  assert.equal(h.db.prepare("SELECT COUNT(*) n FROM docs WHERE collection='contactMessages'").get().n, 0, 'honeypot message not stored');
  let last;
  for (let i = 0; i < 12; i++) last = await h.request('/api/contact', 'POST', { ...msg(''), companyId: 'acme' }, { anon: 'spammer' });
  assert.equal(last.status, 429, 'the spammer is limited');
  const dana = await h.request('/api/contact', 'POST', msg(''), { anon: 'dana-session' });
  assert.notEqual(dana.status, 429, 'a different visitor still gets through');
});

test('scheduled maintenance authenticates with the x-scheduler-key header', async () => {
  const h = harness();
  const key = 'k'.repeat(40);
  assert.equal((await h.request('/api/admin/keys', 'PUT', { schedulerKey: key }, 'admin')).status, 200);
  assert.equal((await h.request('/api/maintenance/run', 'POST', {}, { headers: { 'x-scheduler-key': 'wrong'.repeat(8) } })).status, 403);
  assert.equal((await h.request('/api/maintenance/run', 'POST', {}, { headers: { 'x-scheduler-key': key } })).status, 200);
});

test('jobs: dashboard posts get a 30-day term, expiry is capped at 90 days, and a withdrawn applicant can apply again', async () => {
  const h = harness();
  h.firm('acme', 'owner'); h.profile('owner', {}); h.profile('maria', {});
  const base = { title: 'Party Chief', description: 'Lead a crew on boundary work.', location: 'Denver, CO', salaryRange: '$70,000 - $85,000' };
  let r = await h.request('/api/companies/acme/jobs', 'POST', { ...base, status: 'active' }, 'owner');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const days = (iso) => (Date.parse(iso) - Date.now()) / 864e5;
  assert.ok(days(r.body.job.expiresAt) > 29 && days(r.body.job.expiresAt) < 31, 'a live job expires');
  r = await h.request('/api/companies/acme/jobs', 'POST', { ...base, status: 'active', expiresAt: '2099-01-01' }, 'owner');
  assert.ok(days(r.body.job.expiresAt) <= 90.01, 'no forever listings');
  const jobId = r.body.job.id;
  // A listing still under review can't publish jobs straight from the dashboard.
  h.firm('pending', 'owner', { listingStatus: 'pending_review' });
  r = await h.request('/api/companies/pending/jobs', 'POST', { ...base, status: 'active' }, 'owner');
  assert.equal(r.status, 422); assert.match(r.body.error, /approved/);
  // Apply, withdraw, apply again.
  const apply = () => h.request(`/api/jobs/${jobId}/apply`, 'POST', { name: 'Maria', email: 'maria@x.test', coverLetter: 'Hi', idempotencyKey: String(Math.random()) }, 'maria');
  r = await apply(); assert.equal(r.status, 200, JSON.stringify(r.body));
  const appId = h.db.prepare("SELECT id FROM applications WHERE user_id='maria'").get().id;
  r = await h.request(`/api/applications/${appId}/withdraw`, 'POST', {}, 'maria');
  assert.ok(r.status < 300, JSON.stringify(r.body));
  r = await apply(); assert.equal(r.status, 200, `re-apply after withdrawing: ${JSON.stringify(r.body)}`);
  assert.equal((await apply()).status, 409, 'but not twice while active');
});

test('browser errors are collected, de-duplicated, capped per visitor, and readable only by admins', async () => {
  const h = harness();
  const send = (msg, who = { anon: 'visitor-1' }) => h.request('/api/client-errors', 'POST', { msg, stack: 'at x', url: '/#/jobs' }, who);
  assert.equal((await send('TypeError: x is undefined')).status, 200);
  assert.equal((await send('TypeError: x is undefined')).status, 200);
  let r = await h.request('/api/client-errors', 'GET', undefined, 'admin');
  assert.equal(r.status, 200); assert.equal(r.body.errors.length, 1); assert.equal(r.body.errors[0].n, 2);
  assert.equal((await h.request('/api/client-errors', 'GET', undefined, 'someone')).status, 403, 'not public');
  for (let i = 0; i < 30; i++) await send(`flood ${i}`, { anon: 'noisy' });
  r = await h.request('/api/client-errors', 'GET', undefined, 'admin');
  assert.ok(r.body.errors.filter(e => e.msg.startsWith('flood')).length <= 20, 'one visitor cannot flood the log');
  assert.equal((await h.request('/api/client-errors', 'DELETE', undefined, 'admin')).status, 200);
  assert.equal((await h.request('/api/client-errors', 'GET', undefined, 'admin')).body.errors.length, 0);
});

test('pay transparency: jobs in states that require it need a pay range; public job feed and crawlable page', async () => {
  const h = harness();
  h.firm('acme', 'owner', { website: 'https://acme.test' }); h.profile('owner', {});
  const base = { title: 'Party Chief', description: 'Lead a two-person crew on boundary and topo work.\n\nTrimble GNSS.', employmentType: 'Full-time' };
  let r = await h.request('/api/companies/acme/jobs', 'POST', { ...base, location: 'Denver, CO', status: 'active' }, 'owner');
  assert.equal(r.status, 422); assert.match(r.body.error, /Colorado law requires a pay range/);
  r = await h.request('/api/companies/acme/jobs', 'POST', { ...base, location: 'Denver, CO', status: 'active', salaryRange: 'Competitive' }, 'owner');
  assert.equal(r.status, 422, 'words are not a range');
  r = await h.request('/api/companies/acme/jobs', 'POST', { ...base, location: 'Austin, TX', status: 'active' }, 'owner');
  assert.equal(r.status, 200, 'Texas has no such law');
  r = await h.request('/api/companies/acme/jobs', 'POST', { ...base, location: 'Denver, CO', status: 'active', salaryRange: '$65,000 - $78,000' }, 'owner');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const job = r.body.job;
  // Public feed: by slug or id; closed jobs answer 410.
  const pub = await h.request(`/api/jobs/${job.slug}`);
  assert.equal(pub.status, 200); assert.equal(pub.body.job.id, job.id); assert.equal(pub.body.job.firmWebsite, 'https://acme.test');
  // The www page carries JobPosting data Google can read.
  const { handle } = await import('../ops/lp-site.mjs');
  const fetchImpl = async (url) => { const u = new URL(String(url)); return h.raw(u.pathname + u.search); };
  const page = async (path) => { const res = await handle(new Request('https://www.surveyorscout.com' + path), { api: 'https://api.test', fetchImpl }); return { status: res.status, text: await res.text() }; };
  const p = await page(`/jobs/${job.slug}`);
  assert.equal(p.status, 200);
  assert.match(p.text, /"@type":"JobPosting"/); assert.match(p.text, /"minValue":65000,"maxValue":78000,"unitText":"YEAR"/);
  assert.match(p.text, /"addressLocality":"Denver","addressRegion":"CO"/); assert.match(p.text, /"validThrough":"/);
  assert.doesNotMatch(p.text, /name="robots"/);
  assert.equal((await page(`/jobs/${job.id}`)).status, 301, 'ids redirect to the slug');
  assert.match(await (await handle(new Request('https://www.surveyorscout.com/sitemap.xml'), { api: 'https://api.test', fetchImpl })).text(), new RegExp(`/jobs/${job.slug}`));
  h.db.prepare("UPDATE jobs SET data=json_set(data,'$.status','closed') WHERE id=?").run(job.id);
  assert.equal((await h.request(`/api/jobs/${job.slug}`)).status, 410);
  assert.equal((await page(`/jobs/${job.slug}`)).status, 410, 'search engines are told the job is gone');
});
