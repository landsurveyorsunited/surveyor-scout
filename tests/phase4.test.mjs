// Invoices and deposits (paid to the firm's own Stripe account), calendar feeds, per-job analytics,
// the outbound job feed, and the AI-instructions store. In-memory database; Stripe is faked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import server, { schema } from '../server.js';
import { handle } from '../ops/lp-site.mjs';

const OWNER_ID = 'a21fd41c-7991-4d55-ae8b-fa8e1f9006d2';
const stripe = { calls: [], sessions: {} };
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url));
  if (u.host === 'api.stripe.com') {
    const form = new URLSearchParams(init.body || '');
    stripe.calls.push({ method: init.method || 'GET', path: u.pathname, form, account: init.headers?.['Stripe-Account'] || null });
    const json = v => new Response(JSON.stringify(v));
    if (u.pathname === '/v1/accounts' && init.method === 'POST') return json({ id: 'acct_firm' });
    if (u.pathname === '/v1/accounts/acct_firm') return json({ id: 'acct_firm', charges_enabled: stripe.ready === true });
    if (u.pathname === '/v1/account_links') return json({ url: 'https://connect.stripe.test/onboard' });
    if (u.pathname === '/v1/checkout/sessions' && init.method === 'POST') {
      const id = `cs_${Object.keys(stripe.sessions).length + 1}`;
      stripe.sessions[id] = { id, amount_total: Number(form.get('line_items[0][price_data][unit_amount]')), payment_status: 'unpaid' };
      return json({ id, url: `https://checkout.stripe.test/${id}` });
    }
    const m = u.pathname.match(/^\/v1\/checkout\/sessions\/(.+)$/);
    if (m) return json(stripe.sessions[m[1]]);
    return new Response(JSON.stringify({ error: { message: 'unexpected ' + u.pathname } }), { status: 400 });
  }
  if (u.host === 'api.resend.com') return new Response('{}');
  return new Response('[]');
};
test.after(() => { globalThis.fetch = realFetch; });

function harness() {
  const db = new DatabaseSync(':memory:'); db.exec(schema);
  const sent = [];
  const query = (sql, args = []) => ({
    bind: (...a) => query(sql, a),
    async all() { return { results: db.prepare(sql).all(...args) }; },
    async first() { return db.prepare(sql).get(...args) || null; },
    async run() { return { meta: { changes: db.prepare(sql).run(...args).changes } }; },
  });
  const env = { DB: { prepare: sql => query(sql), async batch(st) { const r = []; for (const s of st) r.push(await s.run()); return r; } },
    NOTIFICATIONS: { async send(n) { sent.push(n); return { delivered: 1 }; } } };
  async function request(path, method = 'GET', body, user) {
    const headers = { 'Content-Type': 'application/json' };
    if (user) { headers['x-websim-user-id'] = user; headers['x-websim-username'] = user; }
    const r = await server.fetch(new Request('https://example.test' + path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), env);
    const text = await r.text();
    return { status: r.status, headers: r.headers, body: (() => { try { return JSON.parse(text); } catch { return text; } })() };
  }
  const t = new Date().toISOString();
  db.prepare('INSERT INTO companies (id, owner_id, data, created_at, updated_at) VALUES (?,?,?,?,?)').run('acme', 'owner', JSON.stringify({ name: 'Acme Surveying', slug: 'acme' }), t, t);
  db.prepare("INSERT INTO company_members (company_id,user_id,role,created_at) VALUES ('acme','owner','owner',?)").run(t);
  return { db, sent, request, env };
}

test('invoices: from an accepted quote, deposit first, paid by card to the firm\'s own Stripe account', async () => {
  const h = harness();
  assert.equal((await h.request('/api/admin/keys', 'PUT', { stripeKey: 'sk_test_abcdefghij123', platformFeePct: 5 }, OWNER_ID)).status, 200);
  assert.equal((await h.request('/api/admin/keys', 'PUT', { platformFeePct: 25 }, OWNER_ID)).status, 400, 'fee is capped at 10%');
  // A request the client accepted a $1,200 quote on.
  await h.request('/api/org/acme/invoices', 'POST', { inquiryId: 'none' }, 'owner'); // creates the tables
  const t = new Date().toISOString();
  h.db.prepare("INSERT INTO inquiries(id,user_id,company_id,reference,idem_key,project_type,site,contact,status,created_at)VALUES('inq1','dana','acme','SQ-1','k1','boundary','{}',?,'won',?)").run(JSON.stringify({ email: 'dana@home.test' }), t);
  let r = await h.request('/api/org/acme/invoices', 'POST', { inquiryId: 'inq1' }, 'owner');
  assert.equal(r.status, 409, 'no accepted quote yet');
  h.db.prepare("INSERT INTO inquiry_quotes(id,inquiry_id,company_id,items,total_cents,status,created_at)VALUES('q1','inq1','acme',?,120000,'accepted',?)").run(JSON.stringify([{ label: 'Boundary survey', amount: 1200 }]), t);
  assert.equal((await h.request('/api/org/acme/invoices', 'POST', { inquiryId: 'inq1' }, 'stranger')).status, 403);
  r = await h.request('/api/org/acme/invoices', 'POST', { inquiryId: 'inq1', depositPercent: 25, dueDays: 30 }, 'owner');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const inv = r.body.invoice;
  assert.equal(inv.total, 1200); assert.equal(inv.deposit, 300); assert.equal(inv.due, 300, 'the deposit is due first');
  assert.ok(h.sent.some(n => n.userId === 'dana' || JSON.stringify(n).includes('dana')), 'client notified');
  assert.equal((await h.request('/api/org/acme/invoices', 'POST', { inquiryId: 'inq1' }, 'owner')).status, 409, 'one invoice per job');
  // The client sees it with their request.
  const mine = (await h.request('/api/me/inquiries', 'GET', undefined, 'dana')).body;
  assert.equal(mine.inquiries.find(x => x.id === 'inq1').invoice.number, inv.number);
  // No card payments until the firm finishes Stripe onboarding.
  assert.equal((await h.request(`/api/invoices/${inv.id}`, 'POST', { action: 'pay' }, 'dana')).status, 409);
  assert.equal((await h.request('/api/org/acme/payouts', 'POST', {}, 'stranger')).status, 403);
  r = await h.request('/api/org/acme/payouts', 'POST', {}, 'owner');
  assert.equal(r.status, 200); assert.match(r.body.url, /connect\.stripe\.test/);
  assert.equal(stripe.calls.find(c => c.path === '/v1/accounts').form.get('type'), 'standard');
  assert.deepEqual((await h.request('/api/org/acme/payouts', 'GET', undefined, 'owner')).body, { connected: true, ready: false, feePct: 5 });
  stripe.ready = true;
  assert.equal((await h.request('/api/org/acme/payouts', 'GET', undefined, 'owner')).body.ready, true);
  // Pay the deposit: a direct charge on the firm's account, with the 5% platform fee.
  assert.equal((await h.request(`/api/invoices/${inv.id}`, 'POST', { action: 'pay' }, 'mallory')).status, 403, 'only the client pays');
  r = await h.request(`/api/invoices/${inv.id}`, 'POST', { action: 'pay' }, 'dana');
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.match(r.body.url, /checkout\.stripe\.test/);
  const co = stripe.calls.filter(c => c.path === '/v1/checkout/sessions').at(-1);
  assert.equal(co.account, 'acct_firm'); assert.equal(co.form.get('line_items[0][price_data][unit_amount]'), '30000');
  assert.equal(co.form.get('payment_intent_data[application_fee_amount]'), '1500');
  // Back from Stripe: checking confirms the payment exactly once.
  stripe.sessions.cs_1.payment_status = 'paid';
  r = await h.request(`/api/invoices/${inv.id}`, 'POST', { action: 'check' }, 'dana');
  assert.equal(r.body.invoice.paid, 300); assert.equal(r.body.invoice.status, 'partial'); assert.equal(r.body.invoice.due, 900);
  r = await h.request(`/api/invoices/${inv.id}`, 'POST', { action: 'check' }, 'dana');
  assert.equal(r.body.invoice.paid, 300, 'not counted twice');
  // The firm records the rest as paid by check.
  assert.equal((await h.request(`/api/invoices/${inv.id}`, 'POST', { action: 'mark_paid', amount: 5000 }, 'owner')).status, 400, 'no overpaying');
  r = await h.request(`/api/invoices/${inv.id}`, 'POST', { action: 'mark_paid' }, 'owner');
  assert.equal(r.body.invoice.status, 'paid'); assert.equal(r.body.invoice.due, 0);
  assert.equal((await h.request(`/api/invoices/${inv.id}`, 'POST', { action: 'void' }, 'owner')).status, 409, 'paid invoices are refunded in Stripe, not voided');
  const list = (await h.request('/api/org/acme/invoices', 'GET', undefined, 'owner')).body.invoices;
  assert.equal(list[0].reference, 'SQ-1');
});

test('calendar feed: a private URL with follow-ups, interviews and invoice due dates', async () => {
  const h = harness();
  assert.equal((await h.request('/api/me/calendar', 'GET')).status, 401);
  const first = (await h.request('/api/me/calendar', 'GET', undefined, 'owner')).body.url;
  assert.match(first, /^https:\/\/h7eggk0pal4mop14xi4q\.c\.websim\.com\/api\/cal\/[a-f0-9]{64}\.ics$/);
  assert.equal((await h.request('/api/me/calendar', 'GET', undefined, 'owner')).body.url, first, 'stable until reset');
  const soon = new Date(Date.now() + 3 * 864e5).toISOString(), t = new Date().toISOString();
  h.db.prepare("INSERT INTO inquiries(id,user_id,company_id,reference,idem_key,project_type,site,contact,status,created_at)VALUES('inq2','dana','acme','SQ-2','k2','fence','{}','{}','acknowledged',?)").run(t);
  const path = new URL(first).pathname;
  await h.request(path); // the feed adds the follow-up column if this database doesn't have it yet
  h.db.prepare('UPDATE inquiries SET follow_up_at=? WHERE id=?').run(soon, 'inq2');
  h.db.prepare("INSERT INTO applications(id,user_id,username,job_id,company_id,data,status,interview_date,created_at,updated_at)VALUES('app1','maria','maria','job1','acme',?,'Interviewing',?,?,?)").run(JSON.stringify({ jobTitle: 'Party Chief', applicantName: 'Maria', companyName: 'Acme Surveying' }), soon, t, t);
  let r = await h.request(path);
  assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /text\/calendar/);
  assert.match(r.body, /SUMMARY:Follow up: SQ-2/); assert.match(r.body, /SUMMARY:Interview: Maria · Party Chief/);
  assert.match(r.body, /DTSTART;VALUE=DATE:\d{8}/); assert.match(r.body, /X-WR-CALNAME:Surveyor Scout/);
  // The candidate's own feed shows their interview, not the firm's follow-ups.
  const maria = (await h.request('/api/me/calendar', 'GET', undefined, 'maria')).body.url;
  r = await h.request(new URL(maria).pathname);
  assert.match(r.body, /SUMMARY:Interview: Party Chief/); assert.doesNotMatch(r.body, /Follow up/);
  // Resetting the link turns the old one off.
  const fresh = (await h.request('/api/me/calendar', 'POST', {}, 'owner')).body.url;
  assert.notEqual(fresh, first);
  assert.equal((await h.request(path)).status, 404);
});

test('job analytics: views by source, apply clicks and applications per job, for the firm only', async () => {
  const h = harness();
  const r = await h.request('/api/companies/acme/jobs', 'POST', { title: 'CAD Technician', description: 'Drafting in Civil 3D for boundary and topo work.', location: 'Austin, TX', status: 'active' }, 'owner');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const jobId = r.body.job.id;
  for (const src of ['alert', 'alert', 'www', 'nonsense']) await h.request('/api/usage', 'POST', { type: 'job_view', jobId, src });
  await h.request('/api/usage', 'POST', { type: 'apply_click', jobId });
  const t = new Date().toISOString();
  h.db.prepare("INSERT INTO applications(id,user_id,username,job_id,company_id,data,status,created_at,updated_at)VALUES('a1','s1','s1',?,'acme','{}','Interviewing',?,?),('a2','s2','s2',?,'acme','{}','Applied',?,?)").run(jobId, t, t, jobId, t, t);
  assert.equal((await h.request('/api/org/acme/job-stats', 'GET', undefined, 'stranger')).status, 403);
  const s = (await h.request('/api/org/acme/job-stats?days=30', 'GET', undefined, 'owner')).body;
  const j = s.jobs.find(x => x.id === jobId);
  assert.deepEqual({ views: j.views, applyOpened: j.applyOpened, applications: j.applications, advanced: j.advanced }, { views: 4, applyOpened: 1, applications: 2, advanced: 1 });
  assert.deepEqual(j.sources, { alert: 2, www: 1, other: 1 });
});

test('outbound job feed lists only jobs posted here, in aggregator XML', async () => {
  const h = harness();
  const r = await h.request('/api/companies/acme/jobs', 'POST', { title: 'Party Chief', description: 'Lead a crew.\n\nTrimble & Carlson.', location: 'Austin, TX', salaryRange: '$60,000 - $72,000', employmentType: 'Full-time', status: 'active' }, 'owner');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const fetchImpl = async (url) => { const u = new URL(String(url)); return server.fetch(new Request('https://example.test' + u.pathname + u.search), h.env); };
  const res = await handle(new Request('https://www.surveyorscout.com/jobs.xml'), { api: 'https://api.test', fetchImpl });
  assert.equal(res.status, 200); assert.match(res.headers.get('content-type'), /xml/);
  const xml = await res.text();
  assert.match(xml, /<source><publisher>Surveyor Scout<\/publisher>/);
  assert.match(xml, /<title><!\[CDATA\[Party Chief\]\]><\/title>/);
  assert.match(xml, /<city><!\[CDATA\[Austin\]\]><\/city><state><!\[CDATA\[TX\]\]><\/state>/);
  assert.match(xml, /<salary><!\[CDATA\[\$60,000 - \$72,000 per year\]\]><\/salary>/);
  assert.match(xml, /<jobtype><!\[CDATA\[fulltime\]\]><\/jobtype>/);
  assert.match(xml, /Trimble &amp; Carlson/);
});

test('AI instructions: only the owner can reload them, and all of them must be present', async () => {
  const h = harness();
  assert.deepEqual((await h.request('/api/admin/server-text', 'GET', undefined, OWNER_ID)).body.missing.length, 9);
  const text = { AI_SYSTEM: 'a', MARVIN_ACTIONS: 'b', MARVIN_PUBLIC: 'c', MARVIN_OWNER: 'd', TRAVEL_SYSTEM: 'e', DIR_AI_CHECK: 'f', DIR_RULE_DRAFT: 'g', DIR_RULE_CHECK: 'h', DIR_RULE_STATUS: 'i' };
  assert.equal((await h.request('/api/admin/server-text', 'PUT', { text }, 'owner')).status, 403, 'firm owners are not project owners');
  assert.equal((await h.request('/api/admin/server-text', 'PUT', { text: { AI_SYSTEM: 'a' } }, OWNER_ID)).status, 400);
  const r = await h.request('/api/admin/server-text', 'PUT', { text }, OWNER_ID);
  assert.equal(r.status, 200); assert.deepEqual(r.body.missing, []);
});
