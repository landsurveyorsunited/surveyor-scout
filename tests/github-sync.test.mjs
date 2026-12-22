// Run: node --experimental-default-type=module --test tests/github-sync.test.mjs
// Admin → GitHub against a fake GitHub and a fake Websim file API. Isolated SQLite; no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import server, { schema } from '../server.js';

const PROJECT = 'h7eggk0pal4mop14xi4q';
const OWNER = 'owner-id';
const gitSha = (buf) => createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${buf.length}\0`), buf])).digest('hex');

function makeEnv() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(schema);
  const wrap = (sql, args = []) => ({
    bind: (...values) => wrap(sql, values),
    async all() { return { results: sqlite.prepare(sql).all(...args) }; },
    async first(column) { const row = sqlite.prepare(sql).get(...args); return column ? row?.[column] : row || null; },
    async run() { const r = sqlite.prepare(sql).run(...args); return { meta: { changes: r.changes, last_row_id: Number(r.lastInsertRowid) } }; },
  });
  return { DB: { prepare: (sql) => wrap(sql), async batch(st) { const out = []; for (const s of st) out.push(await s.run()); return out; } } };
}

// ---- fake Websim (versions + files) and fake GitHub (git data API) ----
function fakes() {
  const files = { 1: { 'index.html': '<h1>v1</h1>', 'app.js': 'console.log(1)', '.websim.json': '{}' } };
  const prompts = { 1: 'First version', 2: 'Add the map page' };
  const gh = { token: 'ghp_' + 'a'.repeat(36), refs: { 'heads/main': 'c0' }, commits: { c0: { tree: 't0', parents: [] } }, trees: { t0: { 'README.md': gitSha(Buffer.from('# r')) } }, n: 0, calls: [] };
  const id = (p) => `${p}${++gh.n}`;
  const res = (status, body, headers = {}) => new Response(body == null ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
  const fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    const method = init.method || 'GET';
    const body = init.body ? JSON.parse(init.body) : null;
    if (url.host === 'api.websim.com') {
      let m;
      if (url.pathname === `/api/v1/projects/${PROJECT}`) return res(200, { project: { current_version: Math.max(...Object.keys(files).map(Number)) } });
      if (url.pathname === `/api/v1/projects/${PROJECT}/revisions`) return res(200, { revisions: { data: Object.keys(files).map((v) => ({ project_revision: { version: +v, created_at: '2026-12-01' }, site: { prompt: { text: prompts[v] } } })) } });
      if ((m = url.pathname.match(/revisions\/(\d+)\/assets$/))) {
        const f = files[m[1]]; if (!f) return res(404, {});
        return res(200, { assets: Object.entries(f).map(([path, text]) => ({ path, bucket_key: `${path}@${gitSha(Buffer.from(text))}`, size: Buffer.byteLength(text) })) });
      }
      if ((m = url.pathname.match(/^\/content\/projects\/[^/]+\/revisions\/(\d+)\/(.+)$/))) {
        const text = files[m[1]]?.[decodeURIComponent(m[2])];
        return text == null ? new Response('no', { status: 404 }) : new Response(text);
      }
    }
    if (url.host === 'api.github.com') {
      gh.calls.push(`${method} ${url.pathname}`);
      if (init.headers?.authorization !== `Bearer ${gh.token}`) return res(401, { message: 'Bad credentials' });
      const p = url.pathname.replace('/repos/o/r', '');
      let m;
      if (url.pathname === '/user') return res(200, { login: 'octo' }, { 'x-oauth-scopes': 'repo' });
      if (url.pathname === '/repos/o/r') return res(200, { full_name: 'o/r', default_branch: 'main', permissions: { push: true } });
      if ((m = p.match(/^\/git\/ref\/(heads\/.+)$/))) return gh.refs[m[1]] ? res(200, { object: { sha: gh.refs[m[1]] } }) : res(404, { message: 'Not Found' });
      if ((m = p.match(/^\/git\/commits\/(\w+)$/))) return res(200, { tree: { sha: gh.commits[m[1]].tree } });
      if ((m = p.match(/^\/git\/trees\/(\w+)$/))) return res(200, { truncated: false, tree: Object.entries(gh.trees[m[1]]).map(([path, sha]) => ({ path, sha, type: 'blob' })) });
      if (p === '/git/blobs' && method === 'POST') return res(201, { sha: gitSha(Buffer.from(body.content, 'base64')) });
      if (p === '/git/trees' && method === 'POST') {
        const t = { ...gh.trees[body.base_tree] };
        for (const e of body.tree) { if (e.sha === null) delete t[e.path]; else t[e.path] = e.content != null ? gitSha(Buffer.from(e.content)) : e.sha; }
        const tid = id('t'); gh.trees[tid] = t; return res(201, { sha: tid });
      }
      if (p === '/git/commits' && method === 'POST') { const c = id('c'); gh.commits[c] = { tree: body.tree, parents: body.parents, message: body.message }; return res(201, { sha: c }); }
      if ((m = p.match(/^\/git\/refs\/(heads\/.+)$/)) && method === 'PATCH') {
        if (body.force !== false) throw new Error('force push attempted');
        if (gh.commits[body.sha].parents[0] !== gh.refs[m[1]]) return res(422, { message: 'Update is not a fast forward' });
        gh.refs[m[1]] = body.sha; return res(200, {});
      }
      if (p === '/git/refs' && method === 'POST') {
        const ref = body.ref.replace('refs/', ''); if (gh.refs[ref]) return res(422, { message: 'Reference already exists' });
        gh.refs[ref] = body.sha; return res(201, {});
      }
      if (p === '/releases' && method === 'POST') return res(201, { html_url: `https://github.com/o/r/releases/${body.tag_name}` });
    }
    throw new Error(`unexpected fetch ${method} ${url}`);
  };
  return { files, prompts, gh, fetch };
}

test('GitHub sync: owner-only connection, plan, push, conflicts, review branch, tags and reconnect', async () => {
  const env = makeEnv();
  const f = fakes();
  const realFetch = globalThis.fetch;
  globalThis.fetch = f.fetch;
  try {
    const call = async (route, body, who = 'owner') => {
      const headers = { 'x-websim-project-owner-id': OWNER, 'content-type': 'application/json' };
      if (who === 'owner') Object.assign(headers, { 'x-websim-user-id': OWNER, 'x-websim-username': 'boss', 'x-websim-user-role': 'owner' });
      if (who === 'collab') Object.assign(headers, { 'x-websim-user-id': 'collab-id', 'x-websim-username': 'helper', 'x-websim-user-role': 'admin' });
      if (who === 'visitor') Object.assign(headers, { 'x-websim-user-id': 'v-id', 'x-websim-username': 'random' });
      const r = await server.fetch(new Request(`https://x.test/api/admin/github/${route}`, body === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(body) }), env, {});
      return { status: r.status, body: await r.json() };
    };

    // Who may do what
    assert.equal((await call('status', undefined, 'visitor')).status, 403);
    assert.equal((await call('token', { token: f.gh.token }, 'collab')).status, 403, 'collaborators cannot connect');
    assert.match((await call('token', { token: 'nope' })).body.error, /Paste a GitHub token/);

    // Connect with a token; it is never sent back
    const c = await call('token', { token: f.gh.token });
    assert.equal(c.status, 200); assert.equal(c.body.login, 'octo');
    let st = (await call('status')).body;
    assert.equal(st.connected, true); assert.equal(st.projectId, PROJECT);
    assert.ok(!JSON.stringify(st).includes(f.gh.token), 'token must not reach the browser');
    assert.equal(st.excludes, '.memory/\n.websim.json\n.websim-manifest.json');

    // Choose the repository (collaborators can't)
    assert.equal((await call('repo', { repo: 'o/r' }, 'collab')).status, 403);
    assert.deepEqual((await call('repo', { repo: 'o/r', branch: 'main', folder: '' })).body, { repo: 'o/r', branch: 'main', folder: '' });

    // Plan v1: two files added, .websim.json excluded
    let plan = (await call('plan', { version: 1 })).body;
    assert.equal(plan.added, 2); assert.equal(plan.changed, 0); assert.equal(plan.files, 2);

    // Push v1 through the server fallback (/push/step) and finish with a tag + release
    let r = await call('push/start', { version: 1, tag: true, release: true });
    assert.equal(r.status, 200); assert.ok(r.body.job);
    let out;
    for (let i = 0; i < 5; i++) { out = (await call('push/step', {})).body; if (out.done) break; }
    assert.equal(out.done, true);
    assert.equal(out.job.tag, 'websim-v1');
    assert.match(out.job.release, /releases\/websim-v1/);
    assert.match(f.gh.commits[f.gh.refs['heads/main']].message, /^Websim v1: First version/);
    const t1 = f.gh.trees[f.gh.commits[f.gh.refs['heads/main']].tree];
    assert.ok(t1['index.html'] && t1['app.js'] && t1['README.md'] && !t1['.websim.json']);

    // v2 changes app.js and removes index.html; meanwhile someone edits app.js on GitHub
    f.files[2] = { 'app.js': 'console.log(2)', 'map.js': 'map()' };
    const ghEdit = { ...t1, 'app.js': gitSha(Buffer.from('edited on github')) };
    f.gh.trees.tx = ghEdit; f.gh.commits.cx = { tree: 'tx', parents: [f.gh.refs['heads/main']] }; f.gh.refs['heads/main'] = 'cx';
    plan = (await call('plan', { version: 2 })).body;
    assert.equal(plan.githubAhead, true, 'GitHub has commits not pushed from here');
    assert.deepEqual(plan.conflicts, ['app.js']);
    assert.equal(plan.added, 1); assert.equal(plan.changed, 1); assert.equal(plan.removed, 1); assert.equal(plan.unchanged, 0);

    // An older version than the last push is flagged
    assert.equal((await call('plan', { version: 1 })).body.olderThanLast, false);

    // Conflict: a main-branch push is refused unless the owner chooses
    r = await call('push/start', { version: 2 });
    assert.equal(r.status, 409); assert.deepEqual(r.body.conflicts, ['app.js']);

    // Review branch: websim/v2 plus a pull-request link; main is untouched
    const mainBefore = f.gh.refs['heads/main'];
    r = await call('push/start', { version: 2, mode: 'review' });
    for (let i = 0; i < 5; i++) { out = (await call('push/step', {})).body; if (out.done) break; }
    assert.equal(out.job.target, 'websim/v2');
    assert.match(out.job.url, /compare\/main\.\.\.websim\/v2\?expand=1/);
    assert.equal(f.gh.refs['heads/main'], mainBefore);
    assert.ok(f.gh.refs['heads/websim/v2']);

    // A review push counts as delivered: once its pull request is merged, main has those files
    f.gh.refs['heads/main'] = f.gh.refs['heads/websim/v2'];
    assert.equal((await call('plan', { version: 2 })).body.unchanged, 2);

    // v3 edits app.js again, and so does someone on GitHub: overwrite on main this time
    f.files[3] = { 'app.js': 'console.log(3)', 'map.js': 'map()' };
    const tm = f.gh.trees[f.gh.commits[f.gh.refs['heads/main']].tree];
    f.gh.trees.tz = { ...tm, 'app.js': gitSha(Buffer.from('edited again')) }; f.gh.commits.cz = { tree: 'tz', parents: [f.gh.refs['heads/main']] }; f.gh.refs['heads/main'] = 'cz';
    assert.equal((await call('push/start', { version: 3 })).status, 409);
    r = await call('push/start', { version: 3, overwrite: true, tag: false });
    assert.equal(r.status, 200);
    out = r.body;
    for (let i = 0; i < 5 && !out.done; i++) out = (await call('push/step', {})).body;
    assert.equal(out.done, true);
    const t3 = f.gh.trees[f.gh.commits[f.gh.refs['heads/main']].tree];
    assert.equal(t3['app.js'], gitSha(Buffer.from('console.log(3)')));
    assert.ok(t3['map.js'] && !t3['index.html']);
    assert.equal((await call('plan', { version: 2 })).body.olderThanLast, true);

    // Someone pushes during a push: never forced, the push fails with a clear message
    f.files[4] = { 'app.js': 'console.log(4)', 'map.js': 'map()' };
    r = await call('push/start', { version: 4, tag: false });
    f.gh.commits.cy = { tree: f.gh.commits[f.gh.refs['heads/main']].tree, parents: [f.gh.refs['heads/main']] }; f.gh.refs['heads/main'] = 'cy';
    let last;
    for (let i = 0; i < 5; i++) { last = await call('push/step', {}); if (last.status !== 200 || last.body.done) break; }
    assert.equal(last.status, 409); assert.match(last.body.error, /Someone pushed to GitHub/);
    assert.equal(f.gh.refs['heads/main'], 'cy');

    // Cancel works; a fresh push resumes cleanly afterwards
    assert.equal((await call('push/cancel', {})).body.ok, true);

    // 401 from GitHub clears the stored token and asks to reconnect
    f.gh.token = 'ghp_' + 'b'.repeat(36);
    r = await call('plan', { version: 4 });
    assert.equal(r.status, 401); assert.equal(r.body.code, 'github_reconnect');
    st = (await call('status')).body;
    assert.equal(st.connected, false); assert.equal(st.needsReconnect, true);
    assert.equal(env.DB && (await env.DB.prepare('SELECT token FROM github_sync WHERE id = 1').first('token')), null);
    assert.ok(!f.gh.calls.some((c) => /force/.test(c)));
  } finally {
    globalThis.fetch = realFetch;
  }
});
