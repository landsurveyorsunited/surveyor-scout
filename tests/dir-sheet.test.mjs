// Research workbook -> SurveyorScoutImport conversion (src/utils/dirSheet.js), checked against the server validator.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DIR_STATES, DIR_SERVICE_LABELS } from '../server.js';
import { validateDirImport } from '../src/utils/dirImportContract.js';
import { DIR_SHEETS, SHEET_ENUMS, SHEET_STATES, SHEET_SERVICE_CODES, templateSheets, sheetsToImport } from '../src/utils/dirSheet.js';

const T = '2027-01-10T15:00:00Z';
const NOW = new Date().toISOString();
const header = (tab) => DIR_SHEETS.find((s) => s.tab === tab).cols.map((c) => c.name);
// Rows as objects keyed by column name -> array rows in template column order (blank cells as '').
const tab = (name, objs) => [header(name), ...objs.map((o) => header(name).map((h) => (o[h] === undefined ? '' : o[h])))];

// A fixture firm shaped like tests/directory-import.test.mjs's firm('ok1'), as a researcher would type it.
function fixtureTabs(over = {}) {
  const k = 'ok1';
  const src = (sourceKey, type, visibility = 'public') => ({ companyKey: k, sourceKey, type, publisher: 'Fixture publisher', url: `https://sources.example.test/${sourceKey}`, retrievedAt: T, factSummary: 'Fixture fact', visibility });
  return {
    Batch: tab('Batch', [{ batchKey: 'sheet-1', createdAt: T }]),
    Companies: tab('Companies', [{ companyKey: k, displayName: 'Fixture ok1 Surveying', businessType: 'surveying_firm', websiteUrl: 'https://ok1.example.com', clientTypes: 'residential',
      phoneE164: '+13055550100', contactSourceRefs: 'site' }]),
    Sources: tab('Sources', [src('site', 'company_site'), src('reg', 'regulator_record'), src('rule', 'regulator_rule'), src('proj', 'public_project'), src('notes', 'independent_reference', 'internal')]),
    Offices: tab('Offices', [{ companyKey: k, officeKey: 'hq', kind: 'headquarters', street1: '100 Main St', city: 'Miami', state: 'FL', postalCode: '03101', latitude: 25.7712, longitude: '-80.1911',
      geocodePrecision: 'address', addressVisibility: 'full', sourceRefs: 'site' }]),
    ServiceAreas: tab('ServiceAreas', [{ companyKey: k, areaKey: 'a1', state: 'FL', kind: 'counties', countyFipsCodes: '12086; 12057', sourceRefs: 'site', checkedAt: T }]),
    Services: tab('Services', [{ companyKey: k, code: 'boundary', sourceRefs: 'site' }, { companyKey: k, code: 'alta_nsps', originalLabel: 'ALTA/ACSM Land Title Survey', sourceRefs: 'site' }]),
    Credentials: tab('Credentials', [{ companyKey: k, credentialKey: 'c1', state: 'FL', issuer: 'FL Board', kind: 'firm_registration', holderType: 'company', holderName: 'Fixture Firm',
      credentialTypeRaw: 'Firm registration', number: '0007', statusRaw: 'Current, Active', status: 'active', checkedAt: NOW, affiliation: 'firm_record', credentialSourceRefs: 'reg' }]),
    StateReviews: tab('StateReviews', [{ companyKey: k, state: 'FL', ruleVersion: '2027.1', decision: 'verified', credentialKeys: 'c1', serviceAreaKeys: 'a1', ruleSourceRefs: 'rule',
      reviewerRef: 'reviewer-1', reviewedAt: T, recheckBy: '2027-04-10' }]),
    Placements: tab('Placements', [{ companyKey: k, state: 'FL', edition: '2027-Q1', methodologyVersion: '1.0', status: 'selected', rank: 1, projectFit: 1, stateWork: 1, coverage: 0.5, contactability: 1, corroboration: '0.5',
      projectFitRefs: 'site', stateWorkRefs: 'proj', coverageRefs: 'site', contactabilityRefs: 'site', corroborationRefs: 'proj', rationale: 'Documented boundary work in the state.', selectedAt: T }]),
    Aliases: tab('Aliases', [{ companyKey: k, name: 'Fixture Surveying', kind: 'dba', sourceRefs: 'site' }]),
    ExternalIds: tab('ExternalIds', [{ companyKey: k, namespace: 'fl_sunbiz', value: '000123', sourceRefs: 'reg' }]),
    FieldEvidence: tab('FieldEvidence', [{ companyKey: k, jsonPointer: '/displayName', sourceRefs: 'site; reg' }, { companyKey: k, jsonPointer: '/websiteUrl', sourceRefs: 'site' }]),
    ...over,
  };
}

test('a filled workbook converts to a payload the server validator accepts', () => {
  const { payload, errors, warnings } = sheetsToImport(fixtureTabs());
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings, []);
  const v = validateDirImport(payload);
  assert.deepEqual(v.errors, []);
  assert.equal(v.counts.companies, 1);
  assert.equal(v.counts.states.FL.selected, 1);
  const c = payload.companies[0];
  assert.equal(c.offices[0].postalCode, '03101', 'leading zero kept in a text ZIP');
  assert.equal(c.credentials[0].number, '0007', 'credential number kept exactly');
  assert.equal(c.externalIds[0].value, '000123');
  assert.deepEqual(c.serviceAreas[0].countyFipsCodes, ['12086', '12057'], 'semicolon lists are split and trimmed');
  assert.deepEqual(c.fieldEvidence[0].sourceRefs, ['site', 'reg']);
  assert.equal(c.offices[0].longitude, -80.1911);
  assert.equal(c.offices[0].contact, null, 'an office with no contact cells has a null contact');
  assert.equal(c.shortlistPlacements[0].components.corroboration, 0.5);
  assert.deepEqual(c.contact, { phoneE164: '+13055550100', publicEmail: null, contactUrl: null, quoteUrl: null, sourceRefs: ['site'] });
});

test('cells Excel turned into numbers or dates are recovered where possible and flagged where not', () => {
  const t = fixtureTabs();
  const off = header('Offices'), cr = header('Credentials'), co = header('Companies'), ar = header('ServiceAreas'), rv = header('StateReviews');
  t.Offices[1][off.indexOf('postalCode')] = 3101; // ZIP typed into a General cell
  t.Offices[1][off.indexOf('countyFips')] = 12086;
  t.ServiceAreas[1][ar.indexOf('countyFipsCodes')] = 12086;
  t.Companies[1][co.indexOf('phoneE164')] = 3055550100;
  t.StateReviews[1][rv.indexOf('recheckBy')] = 46487; // Excel serial for 2027-04-10
  t.Credentials[1][cr.indexOf('number')] = 7;
  const { payload, errors, warnings } = sheetsToImport(t);
  assert.deepEqual(errors, []);
  const c = payload.companies[0];
  assert.equal(c.offices[0].postalCode, '03101');
  assert.equal(c.offices[0].countyFips, '12086');
  assert.equal(c.contact.phoneE164, '+13055550100');
  assert.equal(c.stateReviews[0].recheckBy, '2027-04-10');
  assert.deepEqual(warnings.map((w) => `${w.tab}:${w.row}:${w.column}`), ['Credentials:2:number'], 'a numeric credential number is flagged');
  assert.deepEqual(validateDirImport(payload).errors, []);
});

test('row-level problems are reported with tab, row and column', () => {
  const t = fixtureTabs();
  t.Offices.push(header('Offices').map((h) => ({ companyKey: 'ghost', officeKey: 'b1', kind: 'branch', city: 'Tampa', state: 'FL', geocodePrecision: 'city', addressVisibility: 'city_only' })[h] ?? ''));
  t.Credentials[1][header('Credentials').indexOf('status')] = 'current';
  t.Placements[1][header('Placements').indexOf('coverage')] = 0.7;
  t.Offices[1][header('Offices').indexOf('acceptsWalkIns')] = 'maybe';
  t.Companies.push(t.Companies[1].slice());
  const { errors } = sheetsToImport(t);
  const at = errors.map((e) => `${e.tab}:${e.row}:${e.column || ''}`);
  assert.ok(at.includes('Offices:3:companyKey'), 'unknown companyKey');
  assert.ok(at.includes('Credentials:2:status'), 'bad enum');
  assert.ok(at.includes('Placements:2:coverage'), 'bad component');
  assert.ok(at.includes('Offices:2:acceptsWalkIns'), 'bad boolean');
  assert.ok(at.includes('Companies:3:companyKey'), 'duplicate company');
  const miss = sheetsToImport({ Companies: [['companyKey']] });
  assert.ok(miss.errors.some((e) => e.tab === 'Batch' && /missing/.test(e.message)));
  assert.ok(miss.errors.some((e) => e.tab === 'Companies' && /"displayName" column/.test(e.message)));
});

test('template headers round-trip: every tab and column reads back with no unknown-column issues', () => {
  const sheets = templateSheets();
  assert.equal(sheets[0].name, 'README');
  assert.deepEqual(sheets.slice(1).map((s) => s.name), DIR_SHEETS.map((s) => s.tab));
  const tabs = Object.fromEntries(sheets.slice(1).map((s) => [s.name, s.rows]));
  for (const s of DIR_SHEETS) assert.deepEqual(tabs[s.tab][0], s.cols.map((c) => c.name));
  const r = sheetsToImport(tabs);
  assert.deepEqual(r.errors.map((e) => e.message), ['Fill in the batchKey on row 2', 'No companies found']);
  // Filled rows written under the template's own headers convert the same as the fixture's.
  const filled = fixtureTabs();
  for (const s of DIR_SHEETS) filled[s.tab] = [tabs[s.tab][0], ...filled[s.tab].slice(1)];
  assert.deepEqual(validateDirImport(sheetsToImport(filled).payload).errors, []);
  // README names every enum value.
  const readme = sheets[0].rows.map((r) => r.join(' ')).join('\n');
  for (const list of Object.values(SHEET_ENUMS)) for (const v of list) assert.ok(readme.includes(v), v);
});

test('enum lists match the server contract', () => {
  const src = readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  const m = /const DIR_ENUM ?= ?(\{[\s\S]*?\n\});/.exec(src);
  assert.ok(m, 'DIR_ENUM found in server.js');
  assert.deepEqual(new Function(`return ${m[1]}`)(), SHEET_ENUMS);
  assert.deepEqual(SHEET_STATES, DIR_STATES);
  assert.deepEqual(SHEET_SERVICE_CODES, Object.keys(DIR_SERVICE_LABELS));
});
