// 50-state directory import: validation, staging, matching, commit, refresh, undo, shortlists, rechecks and claims.
// In-memory database; geocoders, the Census county list and Nominatim are mocked. Fixture firms only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import server, { schema, dirScore } from '../server.js';
import { validateDirImport } from '../src/utils/dirImportContract.js';

const json = (v, status = 200) => new Response(JSON.stringify(v), { status });
const ZIPS = { '33101': ['Miami', 'FL', 25.7743, -80.1937], '33602': ['Tampa', 'FL', 27.9506, -82.4572], '99501': ['Anchorage', 'AK', 61.2181, -149.9003] };
const COUNTIES = 'STATE|STATEFP|COUNTYFP|COUNTYNS|COUNTYNAME|CLASSFP|FUNCSTAT\nFL|12|086|00295755|Miami-Dade County|H1|A\nFL|12|057|00295757|Hillsborough County|H1|A\nTX|48|453|01384012|Travis County|H1|A\nAK|02|020|01416061|Anchorage Municipality|H6|A\n';
globalThis.fetch = async (url) => {
  const u = new URL(String(url));
  if (u.host === 'api.zippopotam.us') { const z = ZIPS[u.pathname.split('/').pop()]; return z ? json({ places: [{ 'place name': z[0], 'state abbreviation': z[1], latitude: String(z[2]), longitude: String(z[3]) }] }) : json({}, 404); }
  if (u.host === 'geo.fcc.gov') {
    const lat = Number(u.searchParams.get('lat'));
    const r = lat > 60 ? ['Anchorage Municipality', 'AK'] : lat > 29 && lat < 31 ? ['Travis County', 'TX'] : lat > 27 ? ['Hillsborough County', 'FL'] : ['Miami-Dade County', 'FL'];
    return json({ results: [{ county_name: r[0], state_code: r[1] }] });
  }
  if (u.host === 'www2.census.gov') return new Response(COUNTIES, { status: 200 });
  if (u.host === 'nominatim.openstreetmap.org') return json(u.searchParams.get('city') === 'Austin' ? [{ lat: '30.2672', lon: '-97.7431', addresstype: 'city' }] : []);
  return json([]);
};

function harness() {
  const db = new DatabaseSync(':memory:'); db.exec(schema);
  const query = (sql, args = []) => ({ bind: (...a) => query(sql, a), async all() { return { results: db.prepare(sql).all(...args) }; },
    async first() { return db.prepare(sql).get(...args) || null; }, async run() { return { meta: { changes: db.prepare(sql).run(...args).changes } }; } });
  const env = { DB: { prepare: (sql) => query(sql), async batch(st) { db.exec('BEGIN'); try { const r = []; for (const s of st) r.push(await s.run()); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } } },
    NOTIFICATIONS: { async send() { return { delivered: 1 }; } } };
  async function request(path, method = 'GET', body, user = 'admin') {
    const headers = { 'Content-Type': 'application/json' };
    if (user) { headers['x-websim-user-id'] = user; headers['x-websim-username'] = user; }
    if (user === 'admin') headers['x-websim-user-role'] = 'admin';
    const r = await server.fetch(new Request('https://example.test' + path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), env);
    const text = await r.text(); let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: r.status, body: data };
  }
  // A pre-existing listing, so the seed firms are not inserted and there's something to reconcile with.
  const t = '2026-06-01T00:00:00.000Z';
  db.prepare('INSERT INTO companies (id, data, created_at, updated_at) VALUES (?, ?, ?, ?)').run('comp-ak1',
    JSON.stringify({ id: 'comp-ak1', name: 'Northern Lights Surveying', slug: 'northern-lights-surveying', website: 'https://nlsurvey.example.com', phone: '(907) 555-0100', address: { city: 'Anchorage', state: 'AK' } }), t, t);
  return { db, request };
}

// ---------- fixture builders ----------
const T = '2027-01-10T15:00:00Z';
const fresh = () => new Date().toISOString();
const src = (key, type = 'company_site', visibility = 'public') => ({ sourceKey: key, type, publisher: 'Fixture publisher', url: `https://sources.example.test/${key}`, recordLocator: null, retrievedAt: T, sourceEffectiveOn: null, factSummary: 'Fixture fact', visibility });
const office = (key, state, city, lat, lng, extra = {}) => ({ officeKey: key, kind: 'headquarters', label: null, street1: '100 Main St', street2: null, city, state, postalCode: null, countyFips: null,
  latitude: lat, longitude: lng, geocodePrecision: 'address', addressVisibility: 'full', acceptsWalkIns: null, contact: null, sourceRefs: ['site'], ...extra });
const area = (key, state, kind, list, serviceCodes = [], extra = {}) => ({ areaKey: key, state, kind, countyFipsCodes: kind === 'counties' ? list : [], cityNames: kind === 'cities' ? list : [], zipCodes: kind === 'zip_codes' ? list : [],
  regionLabel: null, officeKeys: [], serviceCodes, sourceRefs: ['site'], checkedAt: T, ...extra });
const cred = (key, state, status = 'active', extra = {}) => ({ credentialKey: key, state, issuer: `${state} Board`, kind: 'firm_registration', holderType: 'company', holderName: 'Fixture Firm', credentialTypeRaw: 'Firm registration',
  number: 'LB0007', statusRaw: status === 'active' ? 'Current, Active' : 'Delinquent', status, issuedOn: null, expiresOn: null, checkedAt: fresh(), affiliation: 'firm_record', officeKeys: [], credentialSourceRefs: ['reg'], affiliationSourceRefs: [], ...extra });
const review = (state, credentialKeys, serviceAreaKeys, decision = 'verified') => ({ state, ruleVersion: '2027.1', decision, credentialKeys, serviceAreaKeys, ruleSourceRefs: ['rule'], reviewerRef: 'reviewer-1', reviewedAt: T, recheckBy: '2027-04-10', reasonCodes: [] });
const placement = (state, rank, status = 'selected', components = { projectFit: 1, stateWork: 1, coverage: 0.5, contactability: 1, corroboration: 0.5 }) => ({ state, edition: '2027-Q1', methodologyVersion: '1.0', status, rank: status === 'selected' ? rank : null, components,
  sourceRefsByComponent: { projectFit: ['site'], stateWork: ['proj'], coverage: ['site'], contactability: ['site'], corroboration: ['proj'] }, rationale: 'Documented boundary work in the state.', selectedAt: T });
function firm(key, o = {}) {
  const state = o.state || 'FL';
  const c = {
    companyKey: key, displayName: o.name || `Fixture ${key} Surveying`, legalName: null, aliases: [], parentCompanyKey: null, country: 'US', businessType: 'surveying_firm',
    websiteUrl: o.website === undefined ? `https://${key}.example.com` : o.website, description: o.description ?? null, foundedYear: null, clientTypes: ['residential'], externalIds: [],
    contact: { phoneE164: o.phone === undefined ? '+13055550100' : o.phone, publicEmail: null, contactUrl: null, quoteUrl: null, sourceRefs: ['site'] },
    offices: o.offices || [office('hq', state, 'Miami', 25.7712, -80.1911)],
    serviceAreas: o.areas || [area('a1', state, 'counties', ['12086'])],
    services: o.services || [{ code: 'boundary', originalLabel: null, areaKeys: [], sourceRefs: ['site'] }, { code: 'alta_nsps', originalLabel: 'ALTA/ACSM Land Title Survey', areaKeys: [], sourceRefs: ['site'] }],
    credentials: o.credentials || [cred('c1', state)],
    stateReviews: o.reviews || [review(state, ['c1'], ['a1'])],
    shortlistPlacements: o.placements || [placement(state, o.rank ?? 1)],
    sources: [src('site'), src('reg', 'regulator_record'), src('rule', 'regulator_rule'), src('proj', 'public_project'), src('notes', 'independent_reference', 'internal')],
    fieldEvidence: [{ jsonPointer: '/displayName', sourceRefs: ['site', 'reg'] }, ...(o.website === null ? [] : [{ jsonPointer: '/websiteUrl', sourceRefs: ['site'] }])],
  };
  return o.patch ? o.patch(c) : c;
}
const batch = (key, companies) => ({ schemaVersion: '1.0', batchKey: key, mode: 'upsert', createdAt: T, companies });
const RULE = (state) => ({ ruleVersion: '2027.1', regulator: `${state} Board of Professional Surveyors`, rulesUrl: `https://rules.example.test/${state}`, firmLookupUrl: null, statusMap: { 'Current, Active': 'active', Delinquent: 'expired' } });

async function setRules(request, states) { for (const s of states) { const r = await request(`/api/admin/dir/state-rules/${s}`, 'PUT', RULE(s)); assert.equal(r.status, 200, JSON.stringify(r.body)); } }
async function loop(request, id, action, extra = {}) {
  for (let i = 0; i < 60; i++) {
    const r = await request(`/api/admin/dir/batches/${id}/step`, 'POST', { action, ...extra });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    if (r.body.stopped) return r.body;
    if (r.body.done) return r.body;
  }
  throw new Error('step loop did not finish');
}
async function importBatch(request, payload, { matches = {} } = {}) {
  const st = await request('/api/admin/dir/batches', 'POST', { payload });
  assert.equal(st.status, 200, JSON.stringify(st.body));
  await loop(request, payload.batchKey, 'plan');
  for (const [key, companyId] of Object.entries(matches)) { const m = await request(`/api/admin/dir/batches/${payload.batchKey}/rows/${key}/match`, 'POST', { companyId }); assert.equal(m.status, 200, JSON.stringify(m.body)); }
  const ap = await request(`/api/admin/dir/batches/${payload.batchKey}/approve`, 'POST', {});
  assert.equal(ap.status, 200, JSON.stringify(ap.body));
  const done = await loop(request, payload.batchKey, 'commit');
  assert.ok(!done.stopped, JSON.stringify(done));
  return (await request(`/api/admin/dir/batches/${payload.batchKey}`)).body.batch;
}
const companyIdFor = (db, key) => db.prepare('SELECT company_id FROM dir_company_keys WHERE company_key = ?').get(key)?.company_id;
const companyData = (db, id) => JSON.parse(db.prepare('SELECT data FROM companies WHERE id = ?').get(id).data);

// ---------- validation ----------
test('validator: a well-formed batch passes and the score is computed from component caps', () => {
  const v = validateDirImport(batch('b-ok', [firm('ok1')]));
  assert.deepEqual(v.errors, []);
  assert.equal(v.counts.states.FL.selected, 1);
  assert.equal(dirScore({ projectFit: 1, stateWork: 1, coverage: 0.5, contactability: 1, corroboration: 0.5 }), 85);
  assert.ok(v.warnings.some((w) => /fewer than 10/.test(w.message)), 'a short state is flagged as a shortfall');
});

test('validator rejects app-owned fields, broken references and unsafe evidence', () => {
  const errs = (c, extra = []) => validateDirImport(batch('b-bad', [c, ...extra])).errors.map((e) => `${e.path}: ${e.message}`).join('\n');
  assert.match(errs(firm('x', { patch: (c) => ({ ...c, claimStatus: 'claimed' }) })), /claimStatus: is not part of the import contract/);
  assert.match(errs(firm('x', { patch: (c) => ({ ...c, ownerId: 'u1' }) })), /ownerId: is not part of the import contract/);
  assert.match(errs(firm('x', { patch: (c) => ({ ...c, fieldEvidence: [] }) })), /needs sources for \/displayName/);
  assert.match(errs(firm('x', { patch: (c) => { c.offices[0].sourceRefs = ['nope']; return c; } })), /source "nope" is not in this company's sources/);
  assert.match(errs(firm('x', { areas: [area('a1', 'FL', 'statewide', [], [], { sourceRefs: ['reg'] })] })), /statewide coverage needs evidence beyond regulator/);
  assert.match(errs(firm('x', { areas: [area('a1', 'FL', 'counties', ['48453'])] })), /county FIPS code in the area's state/);
  assert.match(errs(firm('x', { areas: [area('a1', 'FL', 'named_region', [], [], { regionLabel: 'South Florida' })] })), /resolved to county FIPS codes/);
  assert.match(errs(firm('x', { phone: '305-555-0100' })), /E\.164/);
  assert.match(errs(firm('x', { rank: 11 })), /whole number from 1 to 10/);
  assert.match(errs(firm('x', { placements: [{ ...placement('FL', 1), status: 'alternate', rank: 2 }] })), /must be null for an alternate/);
  assert.match(errs(firm('x', { placements: [placement('FL', 1, 'selected', { projectFit: 0.7, stateWork: 1, coverage: 1, contactability: 1, corroboration: 1 })] })), /must be 0, 0\.5 or 1/);
  assert.match(errs(firm('x'), [firm('y', { website: 'https://y.example.com' })]), /rank 1 in FL 2027-Q1 is also given to x/);
  assert.match(errs(firm('x', { reviews: [review('FL', ['c1'], ['a1'], 'pending')] })), /needs a verified state review for FL/);
  // Eligibility gates
  assert.match(errs(firm('x', { credentials: [cred('c1', 'FL', 'expired')] })), /needs an active or filed credential/);
  assert.match(errs(firm('x', { services: [{ code: 'gis_mapping', originalLabel: null, areaKeys: [], sourceRefs: ['site'] }] })), /GIS, drone or scanning alone is not enough/);
  assert.match(errs(firm('x', { phone: null })), /needs a published phone, email, or contact or quote URL/);
  assert.match(errs(firm('x', { credentials: [cred('c1', 'FL', 'active', { kind: 'individual_license', holderType: 'individual', affiliation: 'unknown' })] })), /documented link to the firm/);
  assert.match(errs(firm('x', { offices: [office('hq', 'GA', 'Atlanta', 33.75, -84.39)], areas: [area('a1', 'GA', 'counties', ['13121'])], reviews: [review('FL', ['c1'], [])] })), /needs an office there or a documented service area there/);
  assert.match(errs(firm('x', { credentials: [cred('c1', 'FL', 'active', { expiresOn: '2020-01-01' })] })), /expiration date has passed/);
});

test('staging is repeat-safe: same content is reused, a reused key with different content is refused, bad input stores nothing', async () => {
  const { request, db } = harness();
  const p = batch('wave-1', [firm('f1')]);
  assert.equal((await request('/api/admin/dir/batches', 'POST', { payload: p })).status, 200);
  const again = await request('/api/admin/dir/batches', 'POST', { payload: p });
  assert.equal(again.body.reused, true);
  const changed = await request('/api/admin/dir/batches', 'POST', { payload: batch('wave-1', [firm('f1', { description: 'Different' })]) });
  assert.equal(changed.status, 409);
  const bad = await request('/api/admin/dir/batches', 'POST', { payload: batch('wave-2', [firm('f2', { patch: (c) => ({ ...c, ownerId: 'x' }) })]) });
  assert.equal(bad.status, 422);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM dir_import_batches WHERE id = 'wave-2'").get().n, 0);
  assert.equal((await request('/api/admin/dir/batches', 'POST', { payload: p }, 'someone')).status, 403, 'admins only');
});

test('placements need a configured state source register and matching status wording', async () => {
  const { request } = harness();
  await setRules(request, ['FL']);
  const p = batch('reg-1', [firm('ok'), firm('ga', { state: 'GA', offices: [office('hq', 'GA', 'Atlanta', 33.75, -84.39)], areas: [area('a1', 'GA', 'zip_codes', ['30303'])] }),
    firm('word', { rank: 2, website: 'https://word.example.com', credentials: [cred('c1', 'FL', 'active', { statusRaw: 'Delinquent' })] })]);
  await request('/api/admin/dir/batches', 'POST', { payload: p });
  await loop(request, 'reg-1', 'plan');
  const rows = (await request('/api/admin/dir/batches/reg-1')).body.batch.rows;
  const by = Object.fromEntries(rows.map((r) => [r.companyKey, r.plan]));
  assert.equal(by.ok.action, 'create');
  assert.equal(by.ga.action, 'rejected');
  assert.match(by.ga.errors.join(' '), /Set up the GA source register/);
  assert.match(by.word.errors.join(' '), /"Delinquent" maps to expired in the FL register/);
});

// ---------- acceptance checks ----------
test('reimporting a firm already in the directory keeps one profile, its URL, favourites and linked records', async () => {
  const { request, db } = harness();
  await setRules(request, ['AK']);
  db.prepare("INSERT INTO user_data (user_id, key, value) VALUES ('fan', 'surveyorScoutFavorites', '[\"comp-ak1\"]')").run();
  db.prepare("INSERT INTO jobs (id, company_id, data) VALUES ('job-1', 'comp-ak1', '{\"title\":\"Party Chief\"}')").run();
  const ak = (desc, phone = '+19075550199') => firm('ak-1', { state: 'AK', name: 'Northern Lights Surveying', website: 'https://nlsurvey.example.com', phone, description: desc,
    offices: [office('hq', 'AK', 'Anchorage', 61.2181, -149.9003)], areas: [area('a1', 'AK', 'counties', ['02020'])] });
  // A match to a listing the import didn't create must be confirmed by a person.
  await request('/api/admin/dir/batches', 'POST', { payload: batch('ak-wave', [ak('Boundary and ALTA work across Anchorage.')]) });
  await loop(request, 'ak-wave', 'plan');
  const plan = (await request('/api/admin/dir/batches/ak-wave')).body.batch.rows[0].plan;
  assert.equal(plan.action, 'review');
  assert.equal(plan.candidates[0].id, 'comp-ak1');
  assert.ok(plan.candidates[0].reasons.includes('same website'));
  assert.equal((await request('/api/admin/dir/batches/ak-wave/approve', 'POST', {})).status, 409);
  await request('/api/admin/dir/batches/ak-wave/rows/ak-1/match', 'POST', { companyId: 'comp-ak1' });
  assert.equal((await request('/api/admin/dir/batches/ak-wave/approve', 'POST', {})).status, 200);
  await loop(request, 'ak-wave', 'commit');

  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM companies').get().n, 1, 'no duplicate profile');
  const d = companyData(db, 'comp-ak1');
  assert.equal(d.slug, 'northern-lights-surveying', 'public URL unchanged');
  assert.equal(d.phone, '(907) 555-0100', "the listing's existing phone is kept");
  assert.equal(d.description, 'Boundary and ALTA work across Anchorage.', 'empty fields are filled');
  assert.ok(d.services.includes('ALTA/NSPS Land Title Surveys'), 'historical ALTA/ACSM label is searched as ALTA/NSPS');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM dir_suggestions WHERE company_id = 'comp-ak1' AND field = 'phone'").get().n, 1, 'the differing phone becomes a suggestion');
  assert.equal(db.prepare("SELECT value FROM user_data WHERE user_id = 'fan'").get().value, '["comp-ak1"]');
  assert.equal(db.prepare("SELECT company_id FROM jobs WHERE id = 'job-1'").get().company_id, 'comp-ak1');
  assert.equal(db.prepare("SELECT identifier FROM org_credentials WHERE company_id = 'comp-ak1'").get().identifier, 'LB0007', 'leading zeros kept');

  // A later refresh maps by key, updates only what the import owns, and adds nothing twice.
  const p2 = batch('ak-wave-2', [ak('Boundary, ALTA and construction work across Anchorage.')]);
  const b2 = await importBatch(request, p2);
  assert.equal(b2.rows[0].plan.matchedBy, 'company key');
  assert.equal(companyData(db, 'comp-ak1').description, 'Boundary, ALTA and construction work across Anchorage.');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM org_credentials WHERE company_id = 'comp-ak1'").get().n, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM org_offices WHERE company_id = 'comp-ak1'").get().n, 1);
  const before = db.prepare("SELECT updated_at FROM companies WHERE id = 'comp-ak1'").get().updated_at;
  // Reapplying the same batch changes nothing.
  assert.equal((await request('/api/admin/dir/batches', 'POST', { payload: p2 })).body.reused, true);
  assert.equal((await request('/api/admin/dir/batches/ak-wave-2/step', 'POST', { action: 'commit' })).status, 409);
  assert.equal(db.prepare("SELECT updated_at FROM companies WHERE id = 'comp-ak1'").get().updated_at, before);
});

test('one firm with offices and verified eligibility in two states: one profile, two shortlists, matching only where documented', async () => {
  const { request, db } = harness();
  await setRules(request, ['FL', 'TX']);
  const multi = firm('multi', { name: 'Two State Geomatics',
    offices: [office('mia', 'FL', 'Miami', 25.7712, -80.1911), { ...office('atx', 'TX', 'Austin', 30.2672, -97.7431), kind: 'branch' }],
    areas: [area('fl', 'FL', 'counties', ['12086']), area('tx', 'TX', 'cities', ['Austin'])],
    credentials: [cred('c1', 'FL'), cred('c2', 'TX', 'active', { number: '10193900' })],
    reviews: [review('FL', ['c1'], ['fl']), review('TX', ['c2'], ['tx'])],
    placements: [placement('FL', 1), placement('TX', 1)] });
  await importBatch(request, batch('two-state', [multi]));
  const id = companyIdFor(db, 'multi');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM companies WHERE json_extract(data, '$.name') = 'Two State Geomatics'").get().n, 1);
  const lists = (await request('/api/shortlists', 'GET', undefined, null)).body.states.map((s) => s.state);
  assert.deepEqual(lists, ['FL', 'TX']);
  assert.equal((await request('/api/shortlists/fl', 'GET', undefined, null)).body.firms[0].id, id);
  assert.equal((await request('/api/shortlists/TX', 'GET', undefined, null)).body.firms[0].id, id);

  const miami = await request('/api/directory/search?where=33101', 'GET', undefined, null);
  const hit = miami.body.results.find((r) => r.id === id);
  assert.equal(hit.coverage.group, 'covered');
  assert.deepEqual(hit.shortlist.map((s) => s.state).sort(), ['FL', 'TX']);
  assert.equal(hit.credentialCheck.state, 'FL');
  const austin = await request('/api/directory/search?where=' + encodeURIComponent('Austin, TX'), 'GET', undefined, null);
  const ah = austin.body.results.find((r) => r.id === id);
  assert.equal(ah.coverage.group, 'covered');
  assert.equal(ah.coverage.basis, 'city');
  const tampa = await request('/api/directory/search?where=33602', 'GET', undefined, null);
  assert.ok(!tampa.body.results.some((r) => r.id === id && r.coverage.group === 'covered'), 'not matched outside its documented areas');
});

test('a private street address never reaches public responses, and the pin is generalized', async () => {
  const { request, db } = harness();
  await setRules(request, ['FL']);
  await importBatch(request, batch('private', [firm('priv', { offices: [office('hq', 'FL', 'Miami', 25.7712, -80.1911, { street1: '4421 Hidden Palm Ct', addressVisibility: 'city_only', postalCode: '33101' })] })]));
  const id = companyIdFor(db, 'priv');
  const search = await request('/api/directory/search?where=33101', 'GET', undefined, null);
  const r = search.body.results.find((x) => x.id === id);
  assert.ok(r, 'firm is listed');
  assert.doesNotMatch(JSON.stringify(search.body), /Hidden Palm/);
  assert.notEqual(r.office.lat, 25.7712);
  assert.ok(Math.abs(r.office.lat - 25.7712) < 0.05 && Math.abs(r.office.lng + 80.1911) < 0.05);
  assert.equal(r.office.precision, 'approximate');
  const detail = await request(`/api/companies/${id}`, 'GET', undefined, null);
  assert.doesNotMatch(JSON.stringify(detail.body), /Hidden Palm/);
  const list = await request('/api/companies?limit=200', 'GET', undefined, null);
  assert.doesNotMatch(JSON.stringify(list.body), /Hidden Palm/);
  assert.doesNotMatch(JSON.stringify(search.body), /sources\.example\.test\/notes/, 'internal sources stay internal');
});

test('an unresolved state stays out while other verified states publish; a confirmed lapse removes the firm and an alternate is promoted', async () => {
  const { request, db } = harness();
  await setRules(request, ['FL', 'TX']);
  const split = firm('split', { offices: [office('mia', 'FL', 'Miami', 25.7712, -80.1911), { ...office('atx', 'TX', 'Austin', 30.2672, -97.7431), kind: 'branch' }],
    areas: [area('fl', 'FL', 'counties', ['12086']), area('tx', 'TX', 'cities', ['Austin'])],
    credentials: [cred('c1', 'FL'), cred('c2', 'TX', 'expired')],
    reviews: [review('FL', ['c1'], ['fl']), review('TX', ['c2'], ['tx'], 'pending')], placements: [placement('FL', 1)] });
  const alt = firm('alt', { name: 'Alternate Coastal Surveying', placements: [placement('FL', null, 'alternate')] });
  await importBatch(request, batch('lapse', [split, alt]));
  const altId = companyIdFor(db, 'alt'), splitId = companyIdFor(db, 'split');
  assert.equal(companyData(db, altId).hiddenFromDirectory, true, 'alternates stay hidden until promoted');
  assert.doesNotMatch(JSON.stringify((await request('/api/companies?limit=200', 'GET', undefined, null)).body), /Alternate Coastal/, 'hidden alternates are not sent publicly');
  assert.equal(companyData(db, splitId).hiddenFromDirectory, false);
  assert.equal((await request('/api/shortlists/TX', 'GET', undefined, null)).body.firms.length, 0, 'unresolved state is not published');
  assert.equal((await request('/api/shortlists/FL', 'GET', undefined, null)).body.firms[0].id, splitId);

  const credId = db.prepare("SELECT id FROM org_credentials WHERE company_id = ? AND jurisdiction = 'FL'").get(splitId).id;
  const due = await request('/api/admin/dir/rechecks');
  assert.ok(due.body.credentials.some((c) => c.state === 'TX'), 'the expired TX credential is due');
  const lapse = await request(`/api/admin/dir/credentials/${credId}/recheck`, 'POST', { status: 'expired', statusRaw: 'Delinquent' });
  assert.equal(lapse.status, 200, JSON.stringify(lapse.body));
  assert.deepEqual(lapse.body.removedPlacements.map((p) => p.state), ['FL']);
  assert.equal(lapse.body.alternates[0].company_id, altId);
  assert.equal(db.prepare("SELECT decision FROM dir_state_reviews WHERE company_id = ? AND state = 'FL'").get(splitId).decision, 'failed');
  assert.equal((await request('/api/shortlists/FL', 'GET', undefined, null)).body.firms.length, 0);
  const promote = await request('/api/admin/dir/placements/promote', 'POST', { state: 'FL', edition: '2027-Q1', companyId: altId, rank: 1 });
  assert.equal(promote.status, 200, JSON.stringify(promote.body));
  assert.equal((await request('/api/shortlists/FL', 'GET', undefined, null)).body.firms[0].id, altId);
  assert.equal(companyData(db, altId).hiddenFromDirectory, false);
  assert.equal((await request('/api/admin/dir/placements/promote', 'POST', { state: 'FL', edition: '2027-Q1', companyId: altId, rank: 2 })).status, 404, 'already selected');
});

test('rank slots are unique across batches', async () => {
  const { request } = harness();
  await setRules(request, ['FL']);
  await importBatch(request, batch('r1', [firm('first')]));
  await request('/api/admin/dir/batches', 'POST', { payload: batch('r2', [firm('second')]) });
  await loop(request, 'r2', 'plan');
  const plan = (await request('/api/admin/dir/batches/r2')).body.batch.rows[0].plan;
  assert.equal(plan.action, 'rejected');
  assert.match(plan.errors.join(' '), /Rank 1 in FL 2027-Q1 is already held/);
});

async function verifiedClaim(request, db, user, companyId, email) {
  db.prepare('INSERT OR REPLACE INTO claim_email_codes (user_id, company_id, email, code_hash, salt, attempts, expires_at, sent_at, verified_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)')
    .run(user, companyId, email, '', 's', fresh(), fresh(), fresh());
  return request('/api/claims', 'POST', { companyId, attest: true, contactName: user, licenseNumber: 'LS1234', licenseState: 'FL', email, phone: '' }, user);
}

test('claims: fast path is off by default; when on, a verified company mailbox claims at once and only one claim can win', async () => {
  const { request, db } = harness();
  await setRules(request, ['FL']);
  await importBatch(request, batch('claims', [firm('claimme', { rank: 1 }), firm('claim2', { rank: 2 }), firm('claim3', { rank: 3 })]));
  const [c1, c2, c3] = ['claimme', 'claim2', 'claim3'].map((k) => companyIdFor(db, k));
  // Off by default: goes to the admin queue.
  const off = await verifiedClaim(request, db, 'u0', c3, 'pat@claim3.example.com');
  assert.equal(off.body.claim.status, 'pending');
  assert.equal((await request('/api/admin/dir/settings', 'PUT', { claimFastPath: true })).body.claimFastPath, true);
  // A free-mail address never takes the fast path.
  db.prepare('DELETE FROM claims WHERE company_id = ?').run(c3);
  assert.equal((await verifiedClaim(request, db, 'u9', c3, 'someone@gmail.com')).body.claim.status, 'pending');
  // Sequential: the first verified mailbox wins, a second claimant is told it's claimed.
  const first = await verifiedClaim(request, db, 'u3', c2, 'owner@claim2.example.com');
  assert.equal(first.body.claim.status, 'approved', JSON.stringify(first.body));
  assert.equal(db.prepare('SELECT owner_id FROM companies WHERE id = ?').get(c2).owner_id, 'u3');
  assert.equal((await verifiedClaim(request, db, 'u4', c2, 'boss@claim2.example.com')).status, 409);
  // Simultaneous: at most one grant; the other goes to the dispute/admin path.
  const [a, b] = await Promise.all([verifiedClaim(request, db, 'u1', c1, 'a@claimme.example.com'), verifiedClaim(request, db, 'u2', c1, 'b@claimme.example.com')]);
  const owner = db.prepare('SELECT owner_id FROM companies WHERE id = ?').get(c1).owner_id;
  const approved = db.prepare("SELECT COUNT(*) AS n FROM claims WHERE company_id = ? AND status = 'approved'").get(c1).n;
  assert.ok(approved <= 1, `${approved} claims approved`);
  assert.ok(owner === null || owner === 'u1' || owner === 'u2');
  const owners = db.prepare("SELECT COUNT(*) AS n FROM company_members WHERE company_id = ? AND role = 'owner' AND removed_at IS NULL").get(c1).n;
  assert.ok(owners <= 1);
  if (!owner) {
    // Neither raced through: an admin decides, and the competing claim is closed.
    const pending = db.prepare("SELECT id FROM claims WHERE company_id = ? AND status = 'pending' ORDER BY created_at").all(c1);
    assert.equal(pending.length, 2);
    assert.equal((await request(`/api/claims/${pending[0].id}/decision`, 'POST', { decision: 'approve' })).status, 200);
    assert.equal(db.prepare('SELECT status FROM claims WHERE id = ?').get(pending[1].id).status, 'rejected');
  }
  assert.ok([a.status, b.status].every((s) => s === 200 || s === 409));
});

test('refreshing a claimed profile keeps membership, jobs and the owner\'s edits', async () => {
  const { request, db } = harness();
  await setRules(request, ['FL']);
  await request('/api/admin/dir/settings', 'PUT', { claimFastPath: true });
  await importBatch(request, batch('own-1', [firm('owned', { description: 'Researched description.' })]));
  const id = companyIdFor(db, 'owned');
  assert.equal((await verifiedClaim(request, db, 'owner1', id, 'me@owned.example.com')).body.claim.status, 'approved');
  const edit = await request(`/api/companies/${id}`, 'PATCH', { phone: '(305) 555-7777', description: 'Written by the owner.' }, 'owner1');
  assert.equal(edit.status, 200, JSON.stringify(edit.body));
  db.prepare("INSERT INTO jobs (id, company_id, data) VALUES ('job-own', ?, '{\"title\":\"Survey Tech\"}')").run(id);
  const refreshed = firm('owned', { description: 'New researched description.', phone: '+13055550111',
    offices: [office('hq', 'FL', 'Miami', 25.7712, -80.1911), { ...office('br', 'FL', 'Homestead', 25.4687, -80.4776), kind: 'branch' }] });
  await importBatch(request, batch('own-2', [refreshed]));
  const d = companyData(db, id);
  assert.equal(d.phone, '(305) 555-7777');
  assert.equal(d.description, 'Written by the owner.');
  assert.equal(db.prepare('SELECT owner_id FROM companies WHERE id = ?').get(id).owner_id, 'owner1');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM company_members WHERE company_id = ? AND user_id = 'owner1' AND removed_at IS NULL").get(id).n, 1);
  assert.equal(db.prepare("SELECT company_id FROM jobs WHERE id = 'job-own'").get().company_id, id);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM org_offices WHERE company_id = ?').get(id).n, 2, 'new office added');
  const sugg = (await request('/api/admin/dir/suggestions')).body.suggestions.filter((s) => s.companyId === id).map((s) => s.field).sort();
  assert.deepEqual(sugg, ['description', 'phone']);
});

test('undo keeps later edits, hides (never deletes) firms it created, and removes untouched import rows', async () => {
  const { request, db } = harness();
  await setRules(request, ['FL']);
  await importBatch(request, batch('undo-me', [firm('u1', { description: 'From research.' })]));
  const id = companyIdFor(db, 'u1');
  const edited = await request(`/api/companies/${id}`, 'PATCH', { description: 'Edited by staff after import.' });
  assert.equal(edited.status, 200);
  await loop(request, 'undo-me', 'undo');
  const b = (await request('/api/admin/dir/batches/undo-me')).body.batch;
  assert.equal(b.status, 'undone');
  // A firm the import created keeps its fields (so the hidden record still has a name); it is hidden instead.
  assert.ok(b.rows[0].report.some((l) => /hidden \(not deleted\)/.test(l)));
  assert.ok(db.prepare('SELECT id FROM companies WHERE id = ?').get(id), 'company row kept');
  const d = companyData(db, id);
  assert.equal(d.description, 'Edited by staff after import.');
  assert.equal(d.hiddenFromDirectory, true);
  assert.ok(d.name, 'hidden firm keeps its name');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM org_offices WHERE company_id = ?').get(id).n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM dir_placements WHERE company_id = ?').get(id).n, 0);
  assert.equal((await request('/api/shortlists/FL', 'GET', undefined, null)).body.firms.length, 0);
  // Importing the same key again reuses the same company id.
  await importBatch(request, batch('redo', [firm('u1', { description: 'From research.' })]));
  assert.equal(companyIdFor(db, 'u1'), id);
});

test('finder matching by county, ZIP and project type follows documented coverage and services', async () => {
  const { request, db } = harness();
  await setRules(request, ['FL']);
  const alta = firm('alta', { offices: [office('hq', 'FL', 'Miami', 25.7712, -80.1911)],
    areas: [area('tb', 'FL', 'counties', ['12057'], ['alta_nsps']), area('zp', 'FL', 'zip_codes', ['33602'], ['boundary'])],
    reviews: [review('FL', ['c1'], ['tb', 'zp'])] });
  await importBatch(request, batch('match', [alta]));
  const id = companyIdFor(db, 'alta');
  const find = async (project) => (await request(`/api/directory/search?where=33602&project=${project}`, 'GET', undefined, null)).body.results.find((r) => r.id === id);
  const commercial = await find('commercial');
  assert.equal(commercial.coverage.group, 'covered');
  assert.equal(commercial.coverage.basis, 'county');
  const boundary = await find('boundary');
  assert.equal(boundary.coverage.group, 'covered');
  assert.equal(boundary.coverage.basis, 'zip');
  const topo = await find('topo');
  assert.ok(!topo || topo.coverage.group !== 'covered', 'not covered for a service it does not document there');
  assert.ok(commercial.office && commercial.office.city === 'Miami', 'office outside the search area is fine');
});

test('license-checked filter only counts credentials in the property\'s state', async () => {
  const { request, db } = harness();
  await setRules(request, ['FL', 'TX']);
  // Verified in TX only, but serves a FL county through a documented area (no FL credential).
  const tx = firm('txonly', { state: 'TX', offices: [office('hq', 'TX', 'Austin', 30.2672, -97.7431)], areas: [area('a1', 'TX', 'cities', ['Austin'])],
    credentials: [cred('c1', 'TX')], reviews: [review('TX', ['c1'], ['a1'])], placements: [placement('TX', 1)],
    patch: (c) => { c.serviceAreas.push(area('fl', 'FL', 'counties', ['12086'])); return c; } });
  await importBatch(request, batch('lic', [tx]));
  const id = companyIdFor(db, 'txonly');
  const all = (await request('/api/directory/search?where=33101', 'GET', undefined, null)).body;
  const r = all.results.find((x) => x.id === id);
  assert.equal(r.coverage.group, 'covered');
  assert.equal(r.credentialEvidence, 'none', 'a Texas check is not evidence for a Florida property');
  const filtered = (await request('/api/directory/search?where=33101&verified=1', 'GET', undefined, null)).body;
  assert.ok(!filtered.results.some((x) => x.id === id));
});

test('undo leaves a firm it created listed when someone has claimed it since', async () => {
  const { request, db } = harness();
  await setRules(request, ['FL']);
  await importBatch(request, batch('undo-claimed', [firm('c1')]));
  const id = companyIdFor(db, 'c1');
  db.prepare("INSERT INTO company_members (company_id, user_id, role, created_at) VALUES (?, 'owner-1', 'owner', ?)").run(id, new Date().toISOString());
  await loop(request, 'undo-claimed', 'undo');
  const b = (await request('/api/admin/dir/batches/undo-claimed')).body.batch;
  assert.ok(b.rows[0].report.some((l) => /claimed since the import/.test(l)));
  const d = companyData(db, id);
  assert.ok(!d.hiddenFromDirectory, 'claimed firm stays listed');
  assert.ok(d.name);
});

test('a file over 150 firms is checked whole, then staged as numbered batches; retries reuse staged parts', async () => {
  const { request, db } = harness();
  await setRules(request, ['FL']);
  const real = globalThis.fetch;
  let calls = 0, failAt = 0;
  globalThis.fetch = async (path, init = {}) => {
    if (typeof path !== 'string' || !path.startsWith('/api/')) return real(path, init);
    calls++;
    if (failAt && calls === failAt) return new Response(JSON.stringify({ error: 'Network hiccup' }), { status: 500 });
    const r = await request(path, init.method || 'GET', init.body ? JSON.parse(init.body) : undefined);
    return new Response(JSON.stringify(r.body), { status: r.status });
  };
  try {
    const { dirImport } = await import('../src/services/dirImport.ts');
    const firms = Array.from({ length: 320 }, (_, i) => firm(`big${i}`, { placements: [], website: `https://big${i}.example.com` }));
    const p = batch('wave-big', firms);
    const v = await dirImport.validate(p);
    assert.equal(v.valid, true); assert.deepEqual(v.parts, ['wave-big.p1of3', 'wave-big.p2of3', 'wave-big.p3of3']);
    // fail on the 2nd part, then retry: part 1 reused, all 3 present, no duplicates
    failAt = 2;
    await assert.rejects(dirImport.stage(p, true), /batch 2 of 3/);
    failAt = 0;
    const r = await dirImport.stage(p, true);
    assert.equal(r.parts, 3); assert.equal(r.batch.id, 'wave-big.p1of3');
    const rows = db.prepare('SELECT batch_id, COUNT(*) n FROM dir_import_rows GROUP BY batch_id ORDER BY batch_id').all();
    assert.deepEqual(rows.map((x) => x.n), [150, 150, 20]);
    const stored = JSON.parse(db.prepare("SELECT counts FROM dir_import_batches WHERE id='wave-big.p3of3'").get().counts);
    assert.equal(stored.companies, 20); assert.equal(stored.listPublic, true);
    const again = await dirImport.stage(p, true);
    assert.equal(again.reused, true);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM dir_import_batches').get().n, 3);
    // a part plans and commits like any batch
    await loop(request, 'wave-big.p3of3', 'plan');
    assert.equal((await request('/api/admin/dir/batches/wave-big.p3of3')).body.batch.summary.create, 20);
    // duplicate companyKey across the file is still caught on the whole file
    const dup = await dirImport.validate(batch('wave-dup', [...firms.slice(0, 200), firm('big5', { placements: [] })]));
    assert.equal(dup.valid, false);
    assert.match(dup.errors[0].message, /more than one company/);
    // too long key
    const long = await dirImport.validate(batch('k'.repeat(78), firms));
    assert.match(long.errors[0].message, /at most 74 characters/);
    // over file cap
    const huge = await dirImport.validate(batch('huge', Array.from({ length: 3001 }, (_, i) => ({ companyKey: 'h' + i }))));
    assert.match(huge.errors[0].message, /more than 3000/);
  } finally { globalThis.fetch = real; }
});

test('legacy staged QA holds off-topic, ambiguous, credential and cross-batch duplicate candidates without changing firms during plan', async () => {
  const { request, db } = harness();
  const legacy = (key, extra = {}) => firm(key, { credentials: [], reviews: [], placements: [], phone: null, ...extra });
  const wave1 = 'lsu-directory-20261230.p1of3', wave2 = 'lsu-directory-20261230.p2of3';
  const first = batch(wave1, [
    legacy('valid', { name: 'Clear Land Surveying' }),
    legacy('spam', { name: 'Casino Marketing' }),
    legacy('ambiguous', { website: null, offices: [], name: 'Unknown', patch(c) { c.fieldEvidence = []; return c; } }),
    firm('credential', { name: 'Claimed Surveying Credential' }),
    legacy('dup1', { name: 'Sunshine Boundary Surveying', website: 'https://same.example.net' }),
  ]);
  const second = batch(wave2, [legacy('dup2', { name: 'Sunshine Boundary Surveying LLC', website: 'https://same.example.net' })]);
  assert.equal((await request('/api/admin/dir/batches', 'POST', { payload: first, listPublic: true })).status, 200);
  assert.equal((await request('/api/admin/dir/batches', 'POST', { payload: second, listPublic: true })).status, 200);
  assert.equal((await request('/api/admin/dir/batches/'+wave1, 'GET', undefined, 'reader')).status, 403);
  const before = db.prepare('SELECT COUNT(*) AS n FROM companies').get().n;
  await loop(request, wave1, 'plan');
  await loop(request, wave2, 'plan');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM companies').get().n, before);
  const one = (await request('/api/admin/dir/batches/'+wave1)).body.batch;
  const two = (await request('/api/admin/dir/batches/'+wave2)).body.batch;
  const rows = Object.fromEntries(one.rows.map(r => [r.companyKey, r.plan]));
  assert.equal(rows.valid.legacyQa.status, 'candidate');
  assert.equal(rows.valid.action, 'create');
  assert.ok(rows.spam.legacyQa.reasons.some(x => x.code === 'off_topic_title'));
  assert.ok(rows.ambiguous.legacyQa.reasons.some(x => x.code === 'name_source_missing'));
  assert.ok(rows.credential.legacyQa.reasons.some(x => x.code === 'credential_claim'));
  assert.equal(rows.dup1.legacyQa.status, 'hold');
  assert.equal(two.rows[0].plan.legacyQa.status, 'hold');
  assert.equal(rows.dup1.legacyQa.peers[0].companyKey, 'dup2');
  // A pre-deployment stale plan may not be approved.
  db.prepare("UPDATE dir_import_rows SET plan=json_remove(plan,'$.legacyQa') WHERE batch_id=? AND company_key='valid'").run(wave1);
  assert.equal((await request('/api/admin/dir/batches/'+wave1+'/approve','POST',{})).status,409);
  await loop(request, wave1, 'plan', { restart:true });
  assert.equal((await request('/api/admin/dir/batches/'+wave1+'/approve','POST',{})).status,200);
  await loop(request, wave1, 'commit');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM companies').get().n, before+1);
  assert.equal(companyData(db,companyIdFor(db,'valid')).hiddenFromDirectory,true);
  assert.equal(db.prepare("SELECT owner_id FROM companies WHERE id=?").get(companyIdFor(db,'valid')).owner_id,null);
  for (const key of ['spam','ambiguous','credential','dup1']) assert.equal(companyIdFor(db,key),undefined);
  // The peer skipped in the first batch must not disappear from subsequent QA.
  assert.equal((await request('/api/admin/dir/batches/'+wave2+'/approve','POST',{})).status,200);
  await loop(request, wave2, 'commit');
  assert.equal(companyIdFor(db,'dup2'),undefined);
  assert.equal(db.prepare("SELECT status FROM dir_import_rows WHERE batch_id=? AND company_key='dup2'").get(wave2).status,'skipped');
});
