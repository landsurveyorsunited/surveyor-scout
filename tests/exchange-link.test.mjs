// GET /api/exchange/link: the A to Zenith Exchange's server asks which firms and studios a user belongs to.
// Server-to-server only, behind the EXCHANGE_LINK_SECRET project secret. Isolated in-memory database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import server, { schema } from '../server.js';

const SECRET = 'x'.repeat(40);
function harness(secret = SECRET) {
  const db = new DatabaseSync(':memory:'); db.exec(schema);
  const query = (sql, args = []) => ({ bind: (...a) => query(sql, a), async all() { return { results: db.prepare(sql).all(...args) }; },
    async first() { return db.prepare(sql).get(...args) || null; }, async run() { return { meta: { changes: db.prepare(sql).run(...args).changes } }; } });
  const env = { DB: { prepare: (sql) => query(sql), async batch(st) { const r = []; for (const s of st) r.push(await s.run()); return r; } },
    SECRETS: { async get(n) { return n === 'EXCHANGE_LINK_SECRET' ? secret : null; } } };
  const link = async (user, key = SECRET, extra = {}) => {
    const r = await server.fetch(new Request(`https://x.test/api/exchange/link?user=${encodeURIComponent(user)}`, { headers: { 'x-exchange-key': key, ...extra } }), env);
    return { status: r.status, body: await r.json() };
  };
  return { db, link };
}
const t = '2026-12-01T00:00:00Z';

test('only the exchange, holding the shared secret, can read memberships', async () => {
  const { link } = harness();
  assert.equal((await link('u1', 'wrong'.repeat(8))).status, 403);
  assert.equal((await link('u1', '')).status, 403);
  // a signed-in owner or admin of this project is not enough without the key
  assert.equal((await link('u1', '', { 'x-websim-user-id': 'u1', 'x-websim-user-role': 'owner' })).status, 403);
  assert.equal((await harness(null).link('u1')).status, 403, 'no secret configured: closed');
  assert.equal((await harness('short').link('u1', 'short')).status, 403, 'a short secret is refused');
});

test('returns the user\'s firms with their role, studios, and whether the account is known here', async () => {
  const { db, link } = harness();
  db.prepare('INSERT INTO profiles (user_id,username,data,created_at,updated_at) VALUES (?,?,?,?,?)').run('u1', 'u1', '{}', t, t);
  db.prepare('INSERT INTO companies (id,owner_id,data,created_at,updated_at) VALUES (?,?,?,?,?)').run('c1', 'u1', JSON.stringify({ name: 'Owner Firm' }), t, t);
  db.prepare('INSERT INTO companies (id,owner_id,data,created_at,updated_at) VALUES (?,?,?,?,?)').run('c2', 'boss', JSON.stringify({ name: 'Team Firm' }), t, t);
  db.prepare("INSERT INTO company_members (company_id,user_id,role,created_at) VALUES ('c2','u1','manager',?)").run(t);
  db.prepare("INSERT INTO company_members (company_id,user_id,role,created_at,removed_at) VALUES ('c1','u2','manager',?,?)").run(t, t);
  db.exec("CREATE TABLE partner_orgs(id TEXT PRIMARY KEY,kind TEXT,name TEXT,owner_id TEXT,status TEXT)");
  db.exec("CREATE TABLE partner_members(org_id TEXT,user_id TEXT,role TEXT,removed_at TEXT)");
  db.exec("INSERT INTO partner_orgs VALUES ('o1','vendor','Gear Co','u1','active'),('o2','recruiter','Hire Co','boss','active'),('o3','vendor','Closed Co','u1','closed')");
  db.exec("INSERT INTO partner_members VALUES ('o2','u1','member',NULL)");
  const r = await link('u1');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.known, true);
  assert.deepEqual(r.body.companies.map((c) => [c.id, c.name, c.role]).sort(), [['c1', 'Owner Firm', 'owner'], ['c2', 'Team Firm', 'manager']]);
  assert.deepEqual(r.body.orgs.map((o) => [o.id, o.role]).sort(), [['o1', 'owner'], ['o2', 'member']]);
  const removed = await link('u2');
  assert.deepEqual(removed.body, { known: false, companies: [], orgs: [] }, 'removed members and unknown users get nothing');
});
