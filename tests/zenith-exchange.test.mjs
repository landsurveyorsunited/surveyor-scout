// A to Zenith Equipment Exchange service (ops/zenith-exchange/server.js), the separate project behind /api/zenith.
// Every test builds its own in-memory database: no fixture ever reaches the live exchange.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import service from '../ops/zenith-exchange/server.js';

const KEY = 'k'.repeat(48);
const realNow = Date.now;

function harness() {
  const db = new DatabaseSync(':memory:');
  const stats = { rollbacks: 0 };
  let clock = Date.parse('2027-01-04T15:00:00Z');
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    async all() { return { results: db.prepare(sql).all(...args) }; },
    async first() { return db.prepare(sql).get(...args) || null; },
    async run() { return { results: [], meta: { changes: db.prepare(sql).run(...args).changes } }; },
    exec() { const s = db.prepare(sql); return /^\s*select/i.test(sql) ? { results: s.all(...args) } : (s.run(...args), { results: [] }); },
  });
  const env = {
    SECRETS: { async get(name) { return name === 'EXCHANGE_LINK_SECRET' ? KEY : null; } },
    DB: {
      prepare: sql => stmt(sql),
      // D1 batches are atomic: one failing statement rolls back the whole batch.
      async batch(list) {
        await null;
        db.exec('BEGIN');
        try { const out = list.map(s => s.exec()); db.exec('COMMIT'); return out; }
        catch (e) { db.exec('ROLLBACK'); stats.rollbacks++; throw e; }
      },
    },
  };
  let n = 0;
  async function call(me, input) {
    Date.now = () => clock;
    try {
      const r = await service.fetch(new Request('https://zx.test/api/zenith-service', {
        method: 'POST', headers: { 'x-exchange-key': KEY, 'content-type': 'application/json' }, body: JSON.stringify({ me, ...input }),
      }), env);
      const type = r.headers.get('content-type') || '';
      return { status: r.status, body: type.includes('json') ? await r.json() : await r.text() };
    } finally { Date.now = realNow; }
  }
  const write = (me, body, command = 'c' + ++n) => call(me, { method: 'POST', view: 'public', params: {}, body: { command, ...body } });
  const read = (me, view, params = {}) => call(me, { method: 'GET', view, params, body: {} });
  const ok = async (me, body, command) => {
    const r = await write(me, body, command);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    return r.body;
  };
  return { db, env, stats, call, write, read, ok, advance: ms => { clock += ms; } };
}

const admin = { id: 'u-admin', admin: true, firms: [] };
const donorCo = { id: 'u-acme', admin: false, firms: [{ id: 'firmA', name: 'Acme Surveying' }] };
const solo = { id: 'u-solo', admin: false, firms: [] };
const college = { id: 'u-college', admin: false, firms: [] };
const school = { id: 'u-school', admin: false, firms: [] };
const firmRep = { id: 'u-firm', admin: false, firms: [{ id: 'firmB', name: 'Basin Land Surveys' }] };
const outsider = { id: 'u-outsider', admin: false, firms: [] };

const zeroCosts = { Freight: 0, Repair: 0, Calibration: 0, 'Missing components': 0, License: 0 };

async function setup(h) {
  await h.ok(admin, { action: 'policy', version: 1, weights: [30, 20, 20, 15, 10, 5], hours: 72,
    categories: ['Total station', 'GNSS receiver', 'Controller or data collector'], eligibility: 'Pilot rules.',
    firmCriteria: 'Firms recovering from equipment loss.', evidence: 'Accreditation or loss report.', restrictions: ['Recipient types', 'Regions'] });
}

async function org(h, me, id, type, extra = {}) {
  const firm = extra.firm;
  const r = await h.ok(me, { action: 'saveOrg', id, firm, submit: true, data: { name: extra.name || id + ' name', type, region: 'CO',
    serviceLocation: '100 Main St, Golden CO', contact: 'Pat Rep', email: me.id + '@example.org', evidence: 'Accreditation letter on file.' } });
  const row = (await h.read(admin, 'admin')).body.records.find(x => x.id === r.id);
  await h.ok(admin, { action: 'approve', id: r.id, rev: row.rev, reason: 'Evidence checked.' });
  return r.id;
}

async function offer(h, me, scope, id, data = {}) {
  await h.ok(me, { action: 'save', id, kind: 'offer', scope, submit: true, data: {
    title: 'Total station kit', summary: 'Working total station with prism and tripod.', region: 'CO', privateLocation: '12 Yard Rd, Denver',
    contact: 'Donor Desk', email: 'donor@example.org', handoff: ['Shipping', 'Pickup'], category: 'Total station', maker: 'Topcon', model: 'GT-1000',
    quantity: 1, form: 'Kit', condition: 'Tested and working', testDate: '2026-12-01', calibration: '2026-11-01',
    included: ['Controller', 'Prism', 'Tripod'], missing: [], keepTogether: true, authority: true, cost: zeroCosts, serial: 'SN-SECRET-123', ...data } });
  return approve(h, id, true);
}

async function approve(h, id, publish) {
  const row = (await h.read(admin, 'admin')).body.records.find(x => x.id === id);
  await h.ok(admin, { action: 'approve', id, rev: row.rev, reason: 'Meets the pilot policy.', ...(publish ? { title: row.data.title, summary: row.data.summary, checked: true } : {}) });
}

async function request(h, me, scope, id, line = {}, data = {}) {
  await h.ok(me, { action: 'save', id, kind: 'request', scope, submit: !data.draft, data: {
    title: 'Field lab stations', summary: 'Total stations for a field lab.', region: 'CO', privateLocation: 'Room 4, Golden campus',
    contact: 'Lab Lead', email: me.id + '@example.edu', handoff: ['Shipping', 'Pickup'], freight: true, cost: zeroCosts,
    use: 'Field labs', purpose: 'Spring field lab', outcome: 'Two field lab stations', unitsSupported: 2, planOwner: 'Lab Lead', planDate: '2027-03-01',
    inspect: true, calibrate: true, visibility: 'public',
    lines: [{ id: 'L1', category: 'Total station', quantity: 1, partial: true, conditions: ['Tested and working'], minimum: 'Measures angles and distances', ...line }],
    ...data } });
  if (!data.draft) await approve(h, id, data.visibility !== 'private');
}

const matchesFor = async (h, filter) => (await h.read(admin, 'admin')).body.matches.filter(filter);
const one = async (h, filter) => { const list = await matchesFor(h, filter); assert.equal(list.length, 1, JSON.stringify(list.map(m => [m.id, m.status]))); return list[0]; };
const terms = { shipping: 'Donor ships by ground freight.', pickup: 'Recipient collects.', packing: 'Donor packs in hard case.', inspection: 'Recipient inspects on arrival.', calibration: 'Recipient calibrates before use.' };

async function propose(h, m, quantity = 1) {
  await h.ok(admin, { action: 'propose', id: m.id, rev: m.rev, reason: 'Best eligible candidate.', terms: { ...terms, quantity } });
  return (await matchesFor(h, x => x.id === m.id))[0];
}
const accept = async (h, me, id) => {
  const m = (await matchesFor(h, x => x.id === id))[0];
  return h.write(me, { action: 'accept', id, rev: m.rev, termsVersion: m.termsVersion || m.rev });
};
const current = async (h, id) => (await matchesFor(h, x => x.id === id))[0];
const line = async (h, me, id, l = 'L1', params = {}) => (await h.read(me, 'mine', params)).body.records.find(r => r.id === id).lines.find(x => x.id === l);

async function transferThrough(h, donor, recipient, id, receipt = {}) {
  let m = await current(h, id);
  await h.ok(donor, { action: 'ready', id, rev: m.rev, checklist: ['Included components inventoried', 'Condition and known issues recorded', 'Inspection responsibilities agreed', 'Project files, credentials and stored data removed or absent'] });
  m = await current(h, id);
  await h.ok(donor, { action: 'handoff', id, rev: m.rev, note: 'Tracking 1Z999' });
  m = await current(h, id);
  return h.write(recipient, { action: 'receive', id, rev: m.rev, quantity: m.terms.quantity, condition: 'Tested and working', ...receipt });
}

test('1 + 9: company kit, partial fulfillment of three kits, receipt and service counted once', async () => {
  const h = harness();
  await setup(h);
  await org(h, college, 'org-college', 'Technical college');
  await offer(h, donorCo, 'firm:firmA', 'off-kit');
  await request(h, college, 'scope-placeholder'.replace('scope-placeholder', 'org:org-college'), 'req-3kits', { quantity: 3, components: ['Prism'] });
  let m = await one(h, x => x.offer === 'off-kit' && x.request === 'req-3kits');
  assert.equal(m.status, 'eligible');
  assert.ok(m.result.score > 0 && m.result.score <= 100);
  assert.deepEqual(m.result.factors.map(f => f.weight), [30, 20, 20, 15, 10, 5]);
  assert.ok(m.result.reasons.some(r => r.includes('Prism')), 'explains the included prism');
  m = await propose(h, m, 1);
  assert.equal((await accept(h, donorCo, m.id)).status, 200);
  assert.equal((await accept(h, college, m.id)).status, 200);
  m = await current(h, m.id);
  assert.equal(m.status, 'reserved');
  assert.ok(m.deadline > new Date().toISOString());
  let l = await line(h, college, 'req-3kits');
  assert.deepEqual([l.total, l.reserved, l.received, l.outstanding], [3, 1, 0, 2]);
  // Contacts are private to the two parties.
  const mine = (await h.read(college, 'mine')).body.matches.find(x => x.id === m.id);
  assert.equal(mine.contacts.donor.email, 'donor@example.org');
  assert.equal((await h.read(outsider, 'mine')).body.matches.length, 0);
  assert.equal((await transferThrough(h, donorCo, college, m.id)).status, 200);
  m = await current(h, m.id);
  assert.equal(m.status, 'completed');
  l = await line(h, college, 'req-3kits');
  assert.deepEqual([l.received, l.reserved, l.outstanding], [1, 0, 2], 'remaining need is two kits');
  // Receipt is not service.
  let impact = (await h.read(admin, 'admin')).body.impact;
  assert.equal(impact.received, 1);
  assert.equal(impact.inService, 0);
  assert.equal(impact.transfers, 1);
  for (let i = 0; i < 2; i++) {
    m = await current(h, m.id);
    await h.ok(college, { action: 'followup', id: m.id, rev: m.rev, quantity: 1, use: 'Two-person field lab station', barriers: ['Calibration'], consent: false });
  }
  impact = (await h.read(admin, 'admin')).body.impact;
  assert.equal(impact.inService, 1, 'counted once even after the follow-up is updated');
  assert.equal(impact.partial, 1);
  // A story needs consent.
  m = await current(h, m.id);
  assert.equal((await h.write(admin, { action: 'story', id: m.id, rev: m.rev, story: 'Lab story', checked: true })).status, 422);
});

test('2: instrument without a controller — verified compatible controller is eligible, unknown compatibility needs review', async () => {
  const h = harness();
  await setup(h);
  await org(h, firmRep, 'x', 'Surveying firm', { firm: 'firmB' });
  await org(h, college, 'org-college', 'Technical college');
  await offer(h, solo, 'user:u-solo', 'off-bare', { form: 'Item', included: ['Tripod'], missing: ['Controller'], spec: { Controller: 'FC-6000' }, keepTogether: false });
  await request(h, firmRep, 'firm:firmB', 'req-firm', { components: ['Controller'], available: ['Controller'], requirements: { Controller: 'FC-6000' } });
  await request(h, college, 'org:org-college', 'req-col', { requirements: { Firmware: '4.2' } });
  const firmMatch = await one(h, x => x.request === 'req-firm');
  assert.equal(firmMatch.status, 'eligible');
  assert.ok(firmMatch.result.reasons.some(r => r.includes('Controller is already available')));
  const review = await one(h, x => x.request === 'req-col');
  assert.equal(review.status, 'needs_review');
  assert.ok(review.result.questions.some(q => q.key === 'spec:Firmware'));
  // Held from acceptance until a reviewer confirms the missing fact.
  assert.equal((await h.write(admin, { action: 'propose', id: review.id, rev: review.rev, reason: 'try', terms: { ...terms, quantity: 1 } })).status, 409);
  await h.ok(admin, { action: 'assess', id: review.id, rev: review.rev, reason: 'Donor confirmed firmware 4.2 by photo.', assessment: { spec: { Firmware: '4.2' }, method: 'Shipping' } });
  assert.equal((await current(h, review.id)).status, 'eligible');
});

test('3: a school-only listing excludes a strongly matching firm', async () => {
  const h = harness();
  await setup(h);
  await org(h, firmRep, 'x', 'Surveying firm', { firm: 'firmB' });
  await offer(h, donorCo, 'firm:firmA', 'off-school', { types: ['School'] });
  await request(h, firmRep, 'firm:firmB', 'req-firm', { model: 'GT-1000' });
  const list = await matchesFor(h, x => x.offer === 'off-school' && ['eligible', 'needs_review', 'proposed'].includes(x.status));
  assert.equal(list.length, 0);
  const s = await h.write(admin, { action: 'suggest', offer: 'off-school', request: 'req-firm', line: 'L1', reason: 'Manual check' });
  const manual = await current(h, s.body.id);
  assert.equal(manual.status, 'ineligible', 'manual suggestions use the same rules');
  assert.ok(manual.result.conflicts.some(c => c.includes('Recipient type')));
});

test('4: two recipients race for the last unit — exactly one reservation, no negative quantities', async () => {
  const h = harness();
  await setup(h);
  await org(h, college, 'org-college', 'Technical college');
  await org(h, school, 'org-school', 'School');
  await offer(h, solo, 'user:u-solo', 'off-last', { form: 'Item', keepTogether: false });
  await request(h, college, 'org:org-college', 'req-a');
  await request(h, school, 'org:org-school', 'req-b');
  const a = await propose(h, await one(h, x => x.request === 'req-a'));
  const b = await propose(h, await one(h, x => x.request === 'req-b'));
  assert.equal((await accept(h, solo, a.id)).status, 200);
  assert.equal((await accept(h, solo, b.id)).status, 200);
  const [ma, mb] = await Promise.all([current(h, a.id), current(h, b.id)]);
  await Promise.all([
    h.write(college, { action: 'accept', id: ma.id, rev: ma.rev, termsVersion: ma.termsVersion }),
    h.write(school, { action: 'accept', id: mb.id, rev: mb.rev, termsVersion: mb.termsVersion }),
  ]);
  assert.ok(h.stats.rollbacks > 0, 'the two acceptances collided and one was retried');
  const statuses = [(await current(h, a.id)).status, (await current(h, b.id)).status];
  assert.equal(statuses.filter(s => s === 'reserved').length, 1, statuses.join());
  const q = (await h.read(solo, 'mine')).body.records.find(r => r.id === 'off-last').quantities;
  assert.deepEqual([q.reserved, q.outstanding], [1, 0]);
});

test('5: two offers race for the final outstanding unit — the request line is never overcommitted', async () => {
  const h = harness();
  await setup(h);
  await org(h, college, 'org-college', 'Technical college');
  await offer(h, solo, 'user:u-solo', 'off-1', { form: 'Item', keepTogether: false });
  await offer(h, donorCo, 'firm:firmA', 'off-2', { form: 'Item', keepTogether: false });
  await request(h, college, 'org:org-college', 'req-one');
  const a = await propose(h, await one(h, x => x.offer === 'off-1'));
  const b = await propose(h, await one(h, x => x.offer === 'off-2'));
  assert.equal((await accept(h, college, a.id)).status, 200);
  assert.equal((await accept(h, college, b.id)).status, 200);
  const [ma, mb] = await Promise.all([current(h, a.id), current(h, b.id)]);
  await Promise.all([
    h.write(solo, { action: 'accept', id: ma.id, rev: ma.rev, termsVersion: ma.termsVersion }),
    h.write(donorCo, { action: 'accept', id: mb.id, rev: mb.rev, termsVersion: mb.termsVersion }),
  ]);
  assert.ok(h.stats.rollbacks > 0, 'the two acceptances collided and one was retried');
  const reserved = [(await current(h, a.id)).status, (await current(h, b.id)).status].filter(s => s === 'reserved').length;
  assert.equal(reserved, 1);
  const l = await line(h, college, 'req-one');
  assert.deepEqual([l.reserved, l.outstanding], [1, 0]);
});

test('6: an expired reservation releases inventory, reruns matching, and retries add no duplicates', async () => {
  const h = harness();
  await setup(h);
  await org(h, college, 'org-college', 'Technical college');
  await offer(h, solo, 'user:u-solo', 'off-exp', { form: 'Item', keepTogether: false });
  await request(h, college, 'org:org-college', 'req-exp');
  const m = await propose(h, await one(h, x => x.offer === 'off-exp'));
  await accept(h, solo, m.id);
  const latest = await current(h, m.id);
  const command = 'accept-once';
  const first = await h.write(college, { action: 'accept', id: m.id, rev: latest.rev, termsVersion: latest.termsVersion }, command);
  const retry = await h.write(college, { action: 'accept', id: m.id, rev: latest.rev, termsVersion: latest.termsVersion }, command);
  assert.equal(first.body.id, retry.body.id, 'a retried command returns its first result');
  assert.equal((await current(h, m.id)).status, 'reserved');
  h.advance(73 * 3600000);
  const deliveries = () => h.db.prepare('SELECT COUNT(*) n FROM zx_delivery').get().n;
  await h.call(null, { maintenance: true, method: 'GET', view: 'public', params: {}, body: {} });
  const afterFirst = deliveries();
  await h.call(null, { maintenance: true, method: 'GET', view: 'public', params: {}, body: {} });
  await h.read(admin, 'admin');
  assert.equal(deliveries(), afterFirst, 'repeated maintenance sends nothing new');
  assert.equal((await current(h, m.id)).status, 'expired');
  const active = await matchesFor(h, x => x.offer === 'off-exp' && ['eligible', 'needs_review', 'proposed', 'reserved'].includes(x.status));
  assert.equal(active.length, 1, 'matching reran with one active candidate');
  assert.equal(active[0].status, 'eligible');
  const q = (await h.read(solo, 'mine')).body.records.find(r => r.id === 'off-exp').quantities;
  assert.deepEqual([q.reserved, q.outstanding], [0, 1]);
  const ids = h.db.prepare('SELECT id FROM zx_delivery').all().map(r => r.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('7: a missing component holds the transfer open until staff record a resolution', async () => {
  const h = harness();
  await setup(h);
  await org(h, college, 'org-college', 'Technical college');
  await offer(h, donorCo, 'firm:firmA', 'off-miss');
  await request(h, college, 'org:org-college', 'req-miss', { quantity: 2 });
  let m = await propose(h, await one(h, x => x.offer === 'off-miss'));
  await accept(h, donorCo, m.id);
  await accept(h, college, m.id);
  const r = await transferThrough(h, donorCo, college, m.id, { discrepancy: true, note: 'Charger missing from case.' });
  assert.equal(r.status, 200);
  m = await current(h, m.id);
  assert.equal(m.status, 'disputed');
  let l = await line(h, college, 'req-miss');
  assert.deepEqual([l.reserved, l.received], [1, 0], 'disputed quantity stays held');
  assert.equal((await h.write(college, { action: 'resolve', id: m.id, rev: m.rev, quantity: 1, note: 'fine' })).status, 403);
  assert.equal((await h.write(admin, { action: 'resolve', id: m.id, rev: m.rev, quantity: 1, condition: 'Working with known issues' })).status, 403, 'a resolution needs a recorded reason');
  await h.ok(admin, { action: 'resolve', id: m.id, rev: m.rev, quantity: 1, condition: 'Working with known issues', note: 'Donor mailed the charger; recipient confirmed.', accounted: true, returned: 0 });
  m = await current(h, m.id);
  assert.equal(m.status, 'completed');
  l = await line(h, college, 'req-miss');
  assert.deepEqual([l.received, l.outstanding], [1, 1]);
  const audit = (await h.read(admin, 'audit', { id: m.id })).body.audit;
  const entry = audit.find(a => JSON.parse(a.detail).resolution);
  assert.equal(entry.actor, 'u-admin');
  assert.equal(JSON.parse(entry.detail).resolution.quantity, 1);
});

test('8: a private request is matched but never public, and its attachments stay private', async () => {
  const h = harness();
  await setup(h);
  await org(h, college, 'org-college', 'Technical college', { name: 'Hidden Valley College' });
  await org(h, school, 'org-school', 'School');
  await offer(h, solo, 'user:u-solo', 'off-p', { form: 'Item', keepTogether: false });
  await request(h, college, 'org:org-college', 'req-private', {}, { draft: true, visibility: 'private', summary: '', title: 'Private need' });
  const pdf = Buffer.from('%PDF-1.4 evidence of need').toString('base64');
  await h.ok(college, { action: 'upload', id: 'req-private', file: 'file-evidence', mime: 'application/pdf', data: pdf, label: 'need.pdf' });
  const row = (await h.read(college, 'mine')).body.records.find(r => r.id === 'req-private');
  await h.ok(college, { action: 'save', id: 'req-private', kind: 'request', scope: 'org:org-college', rev: row.rev, submit: true, data: row.data });
  await approve(h, 'req-private', false);
  assert.equal((await one(h, x => x.request === 'req-private')).status, 'eligible', 'private requests still receive matches');
  const pub = JSON.stringify((await h.read(null, 'public')).body) + JSON.stringify((await h.read(null, 'public', { id: 'req-private' })).body);
  for (const secret of ['req-private', 'Hidden Valley', 'Room 4', 'u-college@example.edu', 'SN-SECRET', '12 Yard Rd', 'donor@example.org', 'file-evidence']) {
    assert.ok(!pub.includes(secret), 'public response leaks ' + secret);
  }
  const file = me => h.read(me, 'file', { file: 'file-evidence' });
  assert.equal((await file(null)).status, 404);
  assert.equal((await file(school)).status, 404);
  assert.equal((await file(outsider)).status, 404);
  assert.equal((await file(college)).status, 200);
  assert.equal((await file(admin)).status, 200);
  assert.ok(!(await h.read(school, 'mine')).body.records.some(r => r.id === 'req-private'));
  assert.equal((await h.read(school, 'admin')).status, 403);
  assert.equal((await h.write(school, { action: 'withdraw', id: 'req-private', rev: 99 })).status, 404);
  assert.equal((await h.read(college, 'mine', { firm: 'firmA' })).status, 404, 'cannot open another company workspace');
});

test('drafts, firm delegation and the public listing respect scope', async () => {
  const h = harness();
  const draft = await h.write(donorCo, { action: 'save', id: 'd1', kind: 'offer', scope: 'firm:firmA', data: { title: 'Draft' } });
  assert.equal(draft.status, 200, 'drafts save before the policy is published');
  assert.equal((await h.write(solo, { action: 'save', id: 'd2', kind: 'offer', scope: 'firm:firmA', data: {} })).status, 403);
  assert.equal((await h.write(solo, { action: 'policy', version: 1 })).status, 403);
  await setup(h);
  await offer(h, donorCo, 'firm:firmA', 'off-pub');
  const pub = (await h.read(null, 'public', { category: 'Total station', handoff: 'Pickup', region: 'co' })).body;
  assert.equal(pub.offers.length, 1);
  assert.ok(!JSON.stringify(pub).includes('SN-SECRET'));
  assert.equal((await h.read(null, 'public', { condition: 'Parts only' })).body.offers.length, 0);
  assert.equal(pub.impact, null, 'no impact figures until staff publish them');
});
