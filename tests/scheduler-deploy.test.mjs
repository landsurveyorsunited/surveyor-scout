// Admin → API keys → Deploy to Cloudflare (adminDeployScheduler). Cloudflare is mocked; nothing leaves the test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import server, { schema } from '../server.js';

const calls = []; let refuse = false;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.startsWith('https://api.cloudflare.com/')) {
    const body = init.body instanceof FormData ? Object.fromEntries(await Promise.all([...init.body.entries()].map(async ([k, v]) => [k, { text: await v.text(), type: v.type, name: v.name }]))) : init.body;
    calls.push({ url: u, method: init.method, auth: init.headers?.Authorization, ctype: init.headers?.['Content-Type'], body });
    return refuse ? new Response(JSON.stringify({ success: false, errors: [{ message: 'Authentication error' }] }), { status: 403 })
      : new Response(JSON.stringify({ success: true, result: {} }), { status: 200 });
  }
  return realFetch(url, init);
};
test.after(() => { globalThis.fetch = realFetch; });

const db = new DatabaseSync(':memory:'); db.exec(schema);
const query = (sql, args = []) => ({ bind: (...a) => query(sql, a), async all() { return { results: db.prepare(sql).all(...args) }; },
  async first() { return db.prepare(sql).get(...args) || null; }, async run() { return { meta: { changes: db.prepare(sql).run(...args).changes } }; } });
const env = { DB: { prepare: (sql) => query(sql), async batch(st) { const r = []; for (const s of st) r.push(await s.run()); return r; } }, NOTIFICATIONS: { async send() { return {}; } } };
const req = async (path, body, headers = {}) => { const r = await server.fetch(new Request('https://x.test' + path, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), env); return { status: r.status, body: await r.json() }; };
const OWNER = { 'x-websim-user-id': 'own', 'x-websim-username': 'own', 'x-websim-user-role': 'owner' };
const EDITOR = { 'x-websim-user-id': 'ed', 'x-websim-username': 'ed', 'x-websim-user-role': 'contributor' };
const script = readFileSync(new URL('../ops/maintenance-worker.js', import.meta.url), 'utf8');
const acct = 'a'.repeat(32), token = 'T'.repeat(40);

test('owner deploys the Cloudflare scheduler: one upload with both secrets, a 5-minute cron, token never stored', async () => {
  assert.equal((await req('/api/admin/scheduler/deploy', { accountId: acct, apiToken: token, script }, EDITOR)).status, 403);
  assert.equal((await req('/api/admin/scheduler/deploy', { accountId: 'short', apiToken: token, script }, OWNER)).status, 400);
  assert.equal(calls.length, 0);
  const r = await req('/api/admin/scheduler/deploy', { accountId: acct, apiToken: token, script }, OWNER);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(calls[0].url, `https://api.cloudflare.com/client/v4/accounts/${acct}/workers/scripts/surveyor-scout-maintenance`);
  assert.equal(calls[0].auth, `Bearer ${token}`);
  const meta = JSON.parse(calls[0].body.metadata.text);
  assert.equal(calls[0].body['maintenance-worker.js'].text, script);
  assert.equal(calls[0].body['maintenance-worker.js'].type, 'application/javascript+module');
  assert.equal(calls[1].url.endsWith('/schedules'), true); assert.equal(calls[1].body, '[{"cron":"*/5 * * * *"}]');
  const stored = db.prepare("SELECT value FROM kv_cache WHERE key='api_keys'").get().value;
  assert.ok(!stored.includes(token), 'token not stored');
  const key = JSON.parse(stored).schedulerKey;
  assert.equal(meta.bindings.find(b => b.name === 'MAINTENANCE_KEY').text, key);
  assert.equal(r.body.schedulerKeySet, true); assert.ok(r.body.schedulerDeployedAt); assert.equal(r.body.cfAccountId, acct);
  assert.ok(!JSON.stringify(r.body).includes(key), 'key not returned');
  // worker call with key records last run
  assert.equal((await req('/api/maintenance/run', {}, { 'x-scheduler-key': 'wrong-wrong-wrong-wrong' })).status, 403);
  const run = await req('/api/maintenance/run', {}, { 'x-scheduler-key': key });
  const g = await req('/api/admin/keys', undefined, OWNER);
  assert.ok(g.body.schedulerLastRun);
  // refusal + same key kept on redeploy
  refuse = true;
  const bad = await req('/api/admin/scheduler/deploy', { accountId: acct, apiToken: token, script }, OWNER);
  assert.equal(bad.status, 502);
  refuse = false;
  await req('/api/admin/scheduler/deploy', { accountId: acct, apiToken: token, script }, OWNER);
  assert.equal(JSON.parse(db.prepare("SELECT value FROM kv_cache WHERE key='api_keys'").get().value).schedulerKey, key, 'redeploy keeps the key');
});
