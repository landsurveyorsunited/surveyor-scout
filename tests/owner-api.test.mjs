// Run: node --experimental-default-type=module --test tests/owner-api.test.mjs
// Uses an isolated SQLite database; never calls the live project database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import server, { schema } from '../server.js';

test('owner API permissions, validation, workflows and notification ordering', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(schema);
  let failWrite = false;
  const wrap = (sql, args = []) => ({
    bind: (...values) => wrap(sql, values),
    async all() { return { results: sqlite.prepare(sql).all(...args) }; },
    async first(column) { const row = sqlite.prepare(sql).get(...args); return column ? row?.[column] : row || null; },
    async run() {
      if (failWrite && sql.startsWith('UPDATE applications')) throw new Error('Simulated database failure');
      const result = sqlite.prepare(sql).run(...args);
      return { meta: { changes: result.changes } };
    },
  });
  const sent = [];
  const env = {
    DB: {
      prepare: sql => wrap(sql),
      async batch(statements) {
        sqlite.exec('BEGIN');
        try { const results = []; for (const s of statements) results.push(await s.run()); sqlite.exec('COMMIT'); return results; }
        catch (e) { sqlite.exec('ROLLBACK'); throw e; }
      },
    },
    NOTIFICATIONS: { async send(data) {
      if (data.idempotencyKey.startsWith('appstatus:')) {
        assert.equal(sqlite.prepare('SELECT status FROM applications WHERE id = ?').get('app1').status, 'Screening');
      }
      sent.push(data);
      return { delivered: 1 };
    } },
  };
  const request = async (path, method = 'GET', body, user = 'owner') => {
    const headers = { 'content-type': 'application/json' };
    if (user) { headers['x-websim-user-id'] = user; headers['x-websim-username'] = user; }
    if (user === 'admin') headers['x-websim-user-role'] = 'admin';
    const response = await server.fetch(new Request(`https://example.test${path}`, {
      method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }), env);
    return { status: response.status, body: await response.json() };
  };
  const t = new Date().toISOString();
  const firm = (id, owner, data) => sqlite.prepare('INSERT INTO companies (id, owner_id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(id, owner, JSON.stringify(data), t, t);
  firm('firm', 'owner', { name: 'Firm', slug: 'firm', hiddenFromDirectory: true, source: 'trusted', importedNote: 'original' });
  firm('other', 'other', { name: 'Other', slug: 'taken' });
  const jobData = { title: 'Surveyor', description: 'Boundary survey work', location: 'Denver, CO', salaryRange: '$60,000 - $75,000', employmentType: 'Full-time', experienceLevel: 'Mid' };
  let result = await request('/api/companies/firm/jobs', 'POST', { ...jobData, status: 'draft', slug: 'forged', imported: true, ownerId: 'attacker', applyUrl: 'https://example.test/apply' });
  assert.equal(result.status, 200);
  const id = result.body.job.id;
  assert.equal(result.body.job.imported, undefined);
  assert.equal(result.body.job.ownerId, undefined);
  assert.equal(result.body.job.applyUrl, undefined);
  assert.notEqual(result.body.job.slug, 'forged');
  for (const patch of [{ status: 'pending_owner' }, { title: 'x'.repeat(201) }, { isRemote: 'yes' }, { equipmentStack: [123] }, { expiresAt: 'invalid' }, { employmentType: 'unlimited' }]) {
    assert.equal((await request(`/api/jobs/${id}`, 'PATCH', patch)).status, 400);
  }
  assert.equal((await request(`/api/jobs/${id}`, 'PATCH', { title: 'Tamper' }, 'stranger')).status, 403);
  assert.equal((await request(`/api/jobs/${id}/apply`, 'POST', {}, 'applicant')).status, 409);
  result = await request('/api/companies/firm', 'GET', undefined, null);
  assert.equal(result.body.company.jobs.length, 0);
  result = await request('/api/companies/firm');
  assert.equal(result.body.company.jobs.length, 1);
  await request(`/api/jobs/${id}`, 'PATCH', { status: 'active', expiresAt: '2099-01-01' });
  result = await request('/api/companies/firm', 'GET', undefined, 'stranger');
  assert.equal(result.body.company.jobs.length, 1);
  const savedJob = JSON.parse(sqlite.prepare('SELECT data FROM jobs WHERE id = ?').get(id).data);
  savedJob.expiresAt = '2000-01-01';
  sqlite.prepare('UPDATE jobs SET data = ? WHERE id = ?').run(JSON.stringify(savedJob), id);
  result = await request('/api/companies/firm', 'GET', undefined, null);
  assert.equal(result.body.company.jobs.length, 0);

  await request('/api/companies/firm', 'PATCH', { slug: 'hijacked', hiddenFromDirectory: false, source: 'forged', importedNote: 'changed' });
  let data = JSON.parse(sqlite.prepare('SELECT data FROM companies WHERE id = ?').get('firm').data);
  assert.equal(data.slug, 'firm');
  assert.equal(data.hiddenFromDirectory, true);
  assert.equal(data.source, 'trusted');
  assert.equal(data.importedNote, 'original');
  assert.equal((await request('/api/companies/firm', 'PATCH', { slug: 'taken' }, 'admin')).status, 409);
  assert.equal((await request('/api/companies/firm', 'PATCH', { allowImportedJobs: 'maybe' })).status, 400);
  assert.equal((await request('/api/companies/firm', 'PATCH', { slug: 'unique' }, 'admin')).status, 200);

  const createDoc = (collection, id, data) => request(`/api/docs/${collection}/${id}`, 'PUT', { data }, 'client');
  assert.equal((await createDoc('quote_requests', 'quote1', { companyId: 'firm', requesterName: 'Client', status: 'Accepted', surveyType: 'Boundary' })).status, 200);
  result = await request('/api/owner/feed?companyId=firm');
  let quote = result.body.items.find(i => i.id === 'quote:quote1');
  assert.equal(quote.status, 'Pending Quote');
  assert.equal(quote.read, false);
  assert.equal((await request('/api/owner/feed?companyId=firm', 'GET', undefined, 'stranger')).status, 403);
  assert.equal((await request('/api/owner/feed?companyId=firm', 'PATCH', { itemId: quote.id, read: true })).status, 200);
  result = await request('/api/owner/feed?companyId=firm');
  assert.equal(result.body.items.find(i => i.id === quote.id).read, true);
  await request('/api/owner/feed?companyId=firm', 'PATCH', { itemId: quote.id, read: false });
  result = await request('/api/owner/feed?companyId=firm');
  assert.equal(result.body.items.find(i => i.id === quote.id).read, false);
  const quoteStatus = status => request('/api/docs/quote_requests/quote1', 'PATCH', { data: { status } });
  assert.equal((await quoteStatus('Accepted')).status, 409);
  for (const status of ['Reviewed', 'Estimate Sent', 'Accepted', 'archived']) assert.equal((await quoteStatus(status)).status, 200);
  result = await request('/api/owner/feed?companyId=firm');
  assert.equal(result.body.items.some(i => i.id === quote.id), false);
  await createDoc('contactMessages', 'lead1', { companyId: 'firm', senderName: 'Client', message: 'Survey request' });
  assert.equal((await request('/api/docs/contactMessages/lead1', 'PATCH', { data: { message: 'tampered' } })).status, 403);
  assert.equal((await request('/api/docs/contactMessages/lead1', 'PATCH', { data: { status: 'archived' } })).status, 200);
  assert.ok(sqlite.prepare('SELECT 1 FROM docs WHERE id = ?').get('lead1'));
  assert.equal((await request('/api/docs/contactMessages/lead1', 'DELETE')).status, 200);
  await createDoc('appointments', 'appt1', { companyId: 'firm', userName: 'Client', service: 'Boundary' });
  assert.ok(sent.some(n => n.idempotencyKey === 'quote_requests:quote1'));
  assert.ok(sent.some(n => n.idempotencyKey === 'appointments:appt1'));
  assert.equal((await request('/api/companies/firm/reviews', 'POST', { rating: 5, text: 'Excellent survey work and service.' }, 'reviewer')).status, 200);
  assert.ok(sent.some(n => n.idempotencyKey.startsWith('review:')));

  sqlite.prepare("INSERT INTO applications (id, user_id, job_id, company_id, data, status, created_at, updated_at) VALUES ('app1', 'candidate', ?, 'firm', ?, 'Applied', ?, ?)").run(id, JSON.stringify({ jobTitle: 'Surveyor' }), t, t);
  let count = sent.length;
  assert.equal((await request('/api/applications/app1', 'PATCH', { status: 'Screening', interviewDate: 'invalid' })).status, 400);
  assert.equal(sent.length, count);
  failWrite = true;
  assert.equal((await request('/api/applications/app1', 'PATCH', { status: 'Screening' })).status, 500);
  assert.equal(sent.length, count);
  failWrite = false;
  assert.equal((await request('/api/applications/app1', 'PATCH', { status: 'Screening' })).status, 200);
  assert.match(sent.at(-1).idempotencyKey, /^appstatus:app1:Screening:\d{4}-/);

  const pending = { ...jobData, imported: true, status: 'pending_owner', ownerReviewDeadline: '2000-01-01' };
  sqlite.prepare('INSERT INTO jobs (id, company_id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run('pending', 'firm', JSON.stringify(pending), t, t);
  await request('/api/owner/feed?companyId=firm');
  data = JSON.parse(sqlite.prepare('SELECT data FROM jobs WHERE id = ?').get('pending').data);
  assert.equal(data.status, 'closed');
  assert.equal(data.closedBy, 'owner-review-timeout');
  // Import through the actual commit route: each owner preference has a distinct outcome.
  for (const [preference, expected] of [['ask', 'pending_owner'], ['yes', 'active'], ['no', 'closed']]) {
    await request('/api/companies/firm', 'PATCH', { allowImportedJobs: preference });
    const batch = `batch-${preference}`;
    const item = `fi-${preference}-unique-post`;
    sqlite.prepare('INSERT INTO import_batches (id, status, created_at) VALUES (?, ?, ?)').run(batch, 'preview', t);
    // Publication rules: the source's listing terms are on record and the post was just seen in its feed.
    sqlite.prepare("INSERT OR IGNORE INTO feed_source_terms (source_id, listing, evidence, decided_by, decided_at) VALUES ('source', 'permitted', 'test terms', 'admin', ?)").run(t);
    sqlite.prepare('INSERT INTO feed_items (id, source_id, source_name, batch_id, link, title, published_at, extracted, decision, first_seen_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
      item, 'source', 'Board', batch, `https://example.test/post-${preference}`, `Surveyor ${preference}`, t,
      JSON.stringify({ forcedAction: 'attach', forcedCompanyId: 'firm', title: `Surveyor ${preference}`, company: 'Firm', state: 'CO' }), 'ready', t, t,
    );
    assert.equal((await request('/api/imports/commit', 'POST', { batchId: batch }, 'admin')).status, 200);
    const imported = JSON.parse(sqlite.prepare('SELECT data FROM jobs WHERE id = ?').get(`job-feed-${item.slice(3, 23)}`).data);
    assert.equal(imported.status, expected);
    if (preference === 'ask') {
      assert.ok(Date.parse(imported.ownerReviewDeadline) > Date.now() + 6 * 864e5);
      assert.ok(sent.some(n => n.idempotencyKey === `import:job-feed-${item.slice(3, 23)}`));
    }
  }
  const expires = new Date(Date.now() + 6 * 864e5).toISOString();
  sqlite.prepare('INSERT INTO jobs (id, company_id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(
    'expiring', 'firm', JSON.stringify({ ...jobData, status: 'active', expiresAt: expires }), t, t,
  );
  await request('/api/owner/feed?companyId=firm');
  count = sent.filter(n => n.idempotencyKey === `expiry:expiring:${expires}`).length;
  assert.equal(count, 1);
  await request('/api/owner/feed?companyId=firm');
  assert.equal(sent.filter(n => n.idempotencyKey === `expiry:expiring:${expires}`).length, count);
  sqlite.close();
});
