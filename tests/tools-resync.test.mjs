// Tools resync: the backend asks Websim's public API for each embedded project's latest version,
// auto-updates only when switched on and the new files still have the entry page, keeps history for
// rollback, flags projects that disappear, and alerts admins once per version. Websim's API is faked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import server, { schema } from '../server.js';

const ws = { projects: {}, assets: {}, calls: [], down: false };
const realFetch = globalThis.fetch;
globalThis.fetch = async (url) => {
  const u = new URL(String(url));
  if (u.host !== 'api.websim.com') return new Response('[]');
  ws.calls.push(u.pathname);
  if (ws.down) return new Response('busy', { status: 503 });
  const a = u.pathname.match(/^\/api\/v1\/projects\/([^/]+)\/revisions\/(\d+)\/assets$/);
  if (a) { const files = ws.assets[`${a[1]}@${a[2]}`]; return files ? new Response(JSON.stringify({ assets: files.map(path => ({ path })) })) : new Response('{}', { status: 404 }); }
  const p = u.pathname.match(/^\/api\/v1\/projects\/([^/]+)$/);
  const project = p && ws.projects[p[1]];
  return project ? new Response(JSON.stringify({ project })) : new Response('{"error":"bad"}', { status: 400 });
};
test.after(() => { globalThis.fetch = realFetch; });

function harness() {
  const db = new DatabaseSync(':memory:'); db.exec(schema);
  const sent = [];
  const query = (sql, args = []) => ({ bind: (...a) => query(sql, a), async all() { return { results: db.prepare(sql).all(...args) }; },
    async first() { return db.prepare(sql).get(...args) || null; }, async run() { return { meta: { changes: db.prepare(sql).run(...args).changes } }; } });
  const env = { DB: { prepare: sql => query(sql), async batch(st) { const r = []; for (const s of st) r.push(await s.run()); return r; } },
    NOTIFICATIONS: { async send(n) { if (!sent.some(x => x.idempotencyKey === n.idempotencyKey)) sent.push(n); return { delivered: 1 }; } } }; // like the platform: one per key
  async function request(path, method = 'GET', body, user) {
    const headers = { 'Content-Type': 'application/json' };
    if (user) { headers['x-websim-user-id'] = user; headers['x-websim-username'] = user; if (user === 'admin') headers['x-websim-user-role'] = 'owner'; }
    const r = await server.fetch(new Request('https://example.test' + path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), env);
    return { status: r.status, body: await r.json().catch(() => null) };
  }
  const tool = (id, slug, projectId, version, extra = {}) => db.prepare("INSERT INTO lnd(id,kind,slug,status,data,at)VALUES(?,'tool',?,'published',?,?)").run(id, slug,
    JSON.stringify({ title: slug, description: '', role: 'tool', projectId, version, sourceUrl: '', settings: {}, info: { entry: 'index.html', latestVersion: version }, ...extra }), new Date().toISOString());
  const data = id => JSON.parse(db.prepare('SELECT data FROM lnd WHERE id=?').get(id).data);
  return { db, sent, request, tool, data };
}

test('resync finds newer versions, auto-updates only when allowed and safe, and can be rolled back', async () => {
  const h = harness();
  ws.projects = { pA: { id: 'pA', current_version: 37 }, pB: { id: 'pB', current_version: 26 }, pC: { id: 'pC', current_version: 9 } };
  ws.assets = { 'pB@26': ['index.html', 'app.js', 'server.js'], 'pC@9': ['app.js'] };
  h.tool('t1', 'boundarywise', 'pA', 36);                       // pinned, no auto-update
  h.tool('t2', 'fenceline', 'pB', 22, { autoUpdate: true });    // auto-update, new version is fine
  h.tool('t3', 'broken', 'pC', 8, { autoUpdate: true });        // auto-update, but the new version lost index.html
  h.tool('t4', 'vanished', 'gone', 3);                          // project deleted or private
  assert.equal((await h.request('/api/admin/tools/resync', 'POST', {}, 'someone')).status, 403);
  const r = await h.request('/api/admin/tools/resync', 'POST', {}, 'admin');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const by = Object.fromEntries(r.body.tools.map(x => [x.slug, x]));
  assert.deepEqual(by.boundarywise, { slug: 'boundarywise', version: 36, latestVersion: 37, unavailable: false, updated: false });
  assert.deepEqual(by.fenceline, { slug: 'fenceline', version: 26, latestVersion: 26, unavailable: false, updated: true });
  assert.equal(by.broken.updated, false, 'never auto-updates to a version without its entry page');
  assert.equal(by.vanished.unavailable, true);
  assert.equal(h.data('t1').version, 36); assert.equal(h.data('t1').info.latestVersion, 37); assert.ok(h.data('t1').info.checkedAt);
  assert.equal(h.data('t2').version, 26); assert.equal(h.data('t2').info.hasServer, true); assert.equal(h.data('t2').info.fileCount, 3);
  assert.equal(h.data('t4').info.unavailable, true);
  // Admins hear once per new version or disappearance.
  const titles = h.sent.map(n => n.title).sort();
  assert.deepEqual(titles, ['Tool source unavailable: vanished', 'boundarywise: v37 is out', 'broken: v9 is out', 'fenceline: v26 is out'].sort());
  // History keeps the old version, so it can be rolled back.
  const v = await h.request('/api/lnd/t2', 'GET', undefined, 'admin');
  assert.equal(v.body.versions[0].note, 'Auto-updated to v26');
  assert.equal((await h.request('/api/lnd/t2', 'PATCH', { restore: 0, note: 'Rolled back' }, 'admin')).status, 200);
  assert.equal(h.data('t2').version, 22);
  // The Tools screen then turns auto-update off, so the next resync doesn't re-apply v26.
  assert.equal((await h.request('/api/lnd/t2', 'PATCH', { data: { ...h.data('t2'), autoUpdate: false }, note: 'Auto-update off after rollback' }, 'admin')).status, 200);
  // A second forced run sends no repeat alerts.
  const before = h.sent.length;
  await h.request('/api/admin/tools/resync', 'POST', {}, 'admin');
  assert.equal(h.sent.length, before, 'no duplicate alerts');
  assert.equal(h.data('t2').version, 22, 'the rollback sticks');
});

test('scheduled runs skip tools checked in the last 6 hours, and an outage changes nothing', async () => {
  const h = harness();
  ws.projects = { pA: { id: 'pA', current_version: 5 } }; ws.assets = {};
  h.tool('t1', 'tool-a', 'pA', 5);
  const key = 'k'.repeat(40);
  await h.request('/api/admin/keys', 'PUT', { schedulerKey: key }, 'a21fd41c-7991-4d55-ae8b-fa8e1f9006d2');
  const maint = async () => (await server.fetch(new Request('https://example.test/api/maintenance/run', { method: 'POST', headers: { 'content-type': 'application/json', 'x-scheduler-key': key }, body: '{}' }),
    { DB: h.db && { prepare: sql => ({ bind: (...a) => ({ all: async () => ({ results: h.db.prepare(sql).all(...a) }), first: async () => h.db.prepare(sql).get(...a) || null, run: async () => ({ meta: { changes: h.db.prepare(sql).run(...a).changes } }) }),
      all: async () => ({ results: h.db.prepare(sql).all() }), first: async () => h.db.prepare(sql).get() || null, run: async () => ({ meta: { changes: h.db.prepare(sql).run().changes } }) }),
      async batch(st) { const r = []; for (const s of st) r.push(await s.run()); return r; } }, NOTIFICATIONS: { async send() { return {}; } } })).json();
  ws.calls = [];
  let m = await maint();
  assert.equal(m.success, true, JSON.stringify(m));
  assert.equal(ws.calls.filter(c => c === '/api/v1/projects/pA').length, 1, 'checked once');
  ws.calls = [];
  m = await maint();
  assert.equal(ws.calls.length, 0, 'not again within 6 hours');
  // Websim down: the forced resync reports it and leaves the tool alone.
  ws.down = true;
  const before = h.data('t1');
  const r = await h.request('/api/admin/tools/resync', 'POST', {}, 'admin');
  assert.equal(r.body.tools[0].error, 'Websim did not answer');
  assert.deepEqual(h.data('t1'), before);
  ws.down = false;
});
