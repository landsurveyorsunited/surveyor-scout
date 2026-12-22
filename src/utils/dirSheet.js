// Research workbook <-> SurveyorScoutImport (schemaVersion 1.0) conversion. Pure: no DOM, no SheetJS.
// The UI turns each workbook tab into an array of rows (row 0 = headers) and calls sheetsToImport().
// The server's validateDirImport stays the authority; this only reshapes rows and reports problems by tab and row.

export const SHEET_STATES = ['AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
  'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
  'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY'];
export const SHEET_SERVICE_CODES = ['boundary', 'lot_line_staking', 'residential_transaction', 'plot_site_plan', 'elevation_certificate', 'subdivision',
  'boundary_dispute_support', 'alta_nsps', 'topographic', 'construction_staking', 'as_built', 'easement', 'right_of_way', 'route_corridor',
  'geodetic_control', 'hydrographic', 'lidar_scanning', 'uas_mapping', 'gis_mapping'];
// Mirrors DIR_ENUM in server.js (tests/dir-sheet.test.mjs fails if they drift).
export const SHEET_ENUMS = {
  sourceType: ['regulator_rule', 'regulator_record', 'business_registry', 'company_site', 'association', 'public_project', 'independent_reference', 'company_confirmation', 'geocoder'],
  visibility: ['public', 'internal'],
  officeKind: ['headquarters', 'branch', 'service_base', 'mailing'],
  geocodePrecision: ['address', 'postal', 'city', 'none'],
  addressVisibility: ['full', 'city_only', 'hidden'],
  areaKind: ['statewide', 'counties', 'cities', 'zip_codes', 'named_region'],
  credKind: ['firm_registration', 'firm_authorization', 'organization_filing', 'individual_license', 'other'],
  holderType: ['company', 'individual'],
  credStatus: ['active', 'restricted', 'expired', 'inactive', 'suspended', 'revoked', 'filed', 'unknown'],
  affiliation: ['firm_record', 'responsible_charge', 'affiliated_professional', 'unknown'],
  decision: ['verified', 'pending', 'failed'],
  placementStatus: ['selected', 'alternate'],
  aliasKind: ['dba', 'former_name', 'alternate_spelling'],
  businessType: ['surveying_firm', 'solo_practice', 'multidisciplinary', 'unknown'],
  clientType: ['residential', 'commercial', 'industrial', 'public_sector', 'utilities', 'developers', 'contractors'],
};
const COMPONENTS = ['projectFit', 'stateWork', 'coverage', 'contactability', 'corroboration'];

// Column types: text, list (semicolon-separated), num, int, bool, date (YYYY-MM-DD), ts (ISO timestamp), comp (0 / 0.5 / 1), phone.
// pad: the value is digits of a fixed width (ZIP, FIPS), so a cell Excel turned into a number gets its leading zeros back.
// keepZeros: an identifier whose leading zeros can't be recovered once Excel made it a number.
const c = (name, type, note, o = {}) => ({ name, type, note, ...o });
const req = { req: true };
const refsNote = 'source keys from the Sources tab';

export const DIR_SHEETS = [
  { tab: 'Batch', note: 'One row: the batch key and when it was assembled.', cols: [
    c('batchKey', 'text', 'Unique id for this batch, e.g. fl-wave-1 (letters, digits, . _ : -)', req),
    c('createdAt', 'ts', 'ISO timestamp with timezone; blank = time of conversion'),
  ] },
  { tab: 'Companies', note: 'One row per firm. companyKey is the stable research id every other tab points at.', cols: [
    c('companyKey', 'text', 'Stable research id, e.g. fl-acme-surveying', req),
    c('displayName', 'text', 'Public name', req),
    c('legalName', 'text', 'Registered legal name'),
    c('parentCompanyKey', 'text', 'companyKey of a parent firm'),
    c('businessType', 'text', 'One of the businessType values', { req: true, enum: 'businessType' }),
    c('websiteUrl', 'text', 'http(s) URL'),
    c('description', 'text', 'Up to 2000 characters'),
    c('foundedYear', 'int', 'Four-digit year'),
    c('clientTypes', 'list', 'clientType values', { enum: 'clientType' }),
    c('phoneE164', 'phone', 'US phone, +15125550194 (10 or 11 digits are accepted and converted)'),
    c('publicEmail', 'text', 'Published email'),
    c('contactUrl', 'text', 'Contact page URL'),
    c('quoteUrl', 'text', 'Quote request URL'),
    c('contactSourceRefs', 'list', `Sources for the contact fields (${refsNote})`),
  ] },
  { tab: 'Sources', note: 'Every piece of evidence. Other tabs cite these by sourceKey.', cols: [
    c('companyKey', 'text', 'Firm this source belongs to', req),
    c('sourceKey', 'text', 'Id unique within the firm, e.g. site, reg', req),
    c('type', 'text', 'One of the sourceType values', { req: true, enum: 'sourceType' }),
    c('publisher', 'text', 'Who published it', req),
    c('url', 'text', 'http(s) URL (a URL or a record locator is needed)'),
    c('recordLocator', 'text', 'Record id or locator when there is no URL'),
    c('retrievedAt', 'ts', 'When it was read: 2027-01-10T15:00:00Z (a bare date means midnight UTC)', req),
    c('sourceEffectiveOn', 'date', 'YYYY-MM-DD the source is effective'),
    c('factSummary', 'text', 'What the source shows', req),
    c('visibility', 'text', 'public or internal', { req: true, enum: 'visibility' }),
  ] },
  { tab: 'Offices', note: 'One row per office.', cols: [
    c('companyKey', 'text', 'Firm', req),
    c('officeKey', 'text', 'Id unique within the firm, e.g. hq', req),
    c('kind', 'text', 'One of the officeKind values', { req: true, enum: 'officeKind' }),
    c('label', 'text', 'Optional office name'),
    c('street1', 'text', 'Street line 1'),
    c('street2', 'text', 'Street line 2'),
    c('city', 'text', 'City', req),
    c('state', 'text', 'Two-letter state', { req: true, enum: 'state' }),
    c('postalCode', 'text', '5-digit ZIP or ZIP+4', { pad: 5 }),
    c('countyFips', 'text', '5-digit county FIPS in the office state', { pad: 5 }),
    c('latitude', 'num', 'Decimal degrees (with longitude, or neither)'),
    c('longitude', 'num', 'Decimal degrees, negative in the US'),
    c('geocodePrecision', 'text', 'One of the geocodePrecision values', { req: true, enum: 'geocodePrecision' }),
    c('addressVisibility', 'text', 'One of the addressVisibility values', { req: true, enum: 'addressVisibility' }),
    c('acceptsWalkIns', 'bool', 'TRUE, FALSE or blank'),
    c('phoneE164', 'phone', 'Office phone'),
    c('publicEmail', 'text', 'Office email'),
    c('contactUrl', 'text', 'Office contact URL'),
    c('quoteUrl', 'text', 'Office quote URL'),
    c('contactSourceRefs', 'list', 'Sources for the office contact fields'),
    c('sourceRefs', 'list', `Sources for the office (${refsNote})`),
  ] },
  { tab: 'ServiceAreas', note: 'One row per documented service area.', cols: [
    c('companyKey', 'text', 'Firm', req),
    c('areaKey', 'text', 'Id unique within the firm', req),
    c('state', 'text', 'Two-letter state', { req: true, enum: 'state' }),
    c('kind', 'text', 'One of the areaKind values', { req: true, enum: 'areaKind' }),
    c('countyFipsCodes', 'list', '5-digit county FIPS codes (counties, named_region)', { pad: 5 }),
    c('cityNames', 'list', 'City names (cities)'),
    c('zipCodes', 'list', '5-digit ZIPs (zip_codes)', { pad: 5 }),
    c('regionLabel', 'text', 'Name of a named_region'),
    c('officeKeys', 'list', 'officeKeys serving this area'),
    c('serviceCodes', 'list', 'Service codes offered here', { enum: 'service' }),
    c('sourceRefs', 'list', refsNote),
    c('checkedAt', 'ts', 'ISO timestamp', req),
  ] },
  { tab: 'Services', note: 'One row per service the firm documents.', cols: [
    c('companyKey', 'text', 'Firm', req),
    c('code', 'text', 'One of the service codes', { req: true, enum: 'service' }),
    c('originalLabel', 'text', 'Wording the firm uses'),
    c('areaKeys', 'list', 'areaKeys where it is offered (blank = all)'),
    c('sourceRefs', 'list', refsNote),
  ] },
  { tab: 'Credentials', note: 'One row per license, registration or filing. Keep numbers exactly as written.', cols: [
    c('companyKey', 'text', 'Firm', req),
    c('credentialKey', 'text', 'Id unique within the firm', req),
    c('state', 'text', 'Two-letter state', { req: true, enum: 'state' }),
    c('issuer', 'text', 'Issuing board', req),
    c('kind', 'text', 'One of the credKind values', { req: true, enum: 'credKind' }),
    c('holderType', 'text', 'company or individual', { req: true, enum: 'holderType' }),
    c('holderName', 'text', 'Name on the record', req),
    c('credentialTypeRaw', 'text', 'Type as the regulator writes it', req),
    c('number', 'text', 'Number exactly as written (leading zeros kept)', { keepZeros: true }),
    c('statusRaw', 'text', 'Status as the regulator writes it', req),
    c('status', 'text', 'One of the credStatus values', { req: true, enum: 'credStatus' }),
    c('issuedOn', 'date', 'YYYY-MM-DD'),
    c('expiresOn', 'date', 'YYYY-MM-DD'),
    c('checkedAt', 'ts', 'ISO timestamp the record was checked', req),
    c('affiliation', 'text', 'One of the affiliation values', { req: true, enum: 'affiliation' }),
    c('officeKeys', 'list', 'officeKeys the credential covers'),
    c('credentialSourceRefs', 'list', refsNote),
    c('affiliationSourceRefs', 'list', 'Sources linking an individual to the firm'),
  ] },
  { tab: 'StateReviews', note: 'One row per firm per state reviewed.', cols: [
    c('companyKey', 'text', 'Firm', req),
    c('state', 'text', 'Two-letter state', { req: true, enum: 'state' }),
    c('ruleVersion', 'text', 'State rule version used', req),
    c('decision', 'text', 'One of the decision values', { req: true, enum: 'decision' }),
    c('credentialKeys', 'list', 'credentialKeys relied on (same state)'),
    c('serviceAreaKeys', 'list', 'areaKeys relied on (same state)'),
    c('ruleSourceRefs', 'list', refsNote),
    c('reviewerRef', 'text', 'Reviewer id', req),
    c('reviewedAt', 'ts', 'ISO timestamp', req),
    c('recheckBy', 'date', 'YYYY-MM-DD', req),
    c('reasonCodes', 'list', 'lower_case codes'),
  ] },
  { tab: 'Placements', note: 'One row per firm per state shortlist edition. Components are 0, 0.5 or 1.', cols: [
    c('companyKey', 'text', 'Firm', req),
    c('state', 'text', 'Two-letter state', { req: true, enum: 'state' }),
    c('edition', 'text', 'Edition, e.g. 2027-Q1', req),
    c('methodologyVersion', 'text', 'e.g. 1.0', req),
    c('status', 'text', 'selected or alternate', { req: true, enum: 'placementStatus' }),
    c('rank', 'int', '1-10 for selected; blank for alternate'),
    ...COMPONENTS.map((k) => c(k, 'comp', `${k} evidence: 0, 0.5 or 1`, req)),
    ...COMPONENTS.map((k) => c(`${k}Refs`, 'list', `Sources for ${k}`)),
    c('rationale', 'text', 'Why this firm', req),
    c('selectedAt', 'ts', 'ISO timestamp', req),
  ] },
  { tab: 'Aliases', note: 'Other names the firm uses.', cols: [
    c('companyKey', 'text', 'Firm', req),
    c('name', 'text', 'The alias', req),
    c('kind', 'text', 'One of the aliasKind values', { req: true, enum: 'aliasKind' }),
    c('sourceRefs', 'list', refsNote),
  ] },
  { tab: 'ExternalIds', note: 'Ids in other systems (registry numbers, etc.).', cols: [
    c('companyKey', 'text', 'Firm', req),
    c('namespace', 'text', 'Which system, e.g. fl_sunbiz', req),
    c('value', 'text', 'The id exactly as written', { req: true, keepZeros: true }),
    c('sourceRefs', 'list', refsNote),
  ] },
  { tab: 'FieldEvidence', note: 'Sources for company fields. /displayName is always needed; /websiteUrl when a website is given.', cols: [
    c('companyKey', 'text', 'Firm', req),
    c('jsonPointer', 'text', 'Field path, e.g. /displayName or /websiteUrl', req),
    c('sourceRefs', 'list', refsNote),
  ] },
];

const ENUM_VALUES = { ...SHEET_ENUMS, state: SHEET_STATES, service: SHEET_SERVICE_CODES };

/** Workbook tabs as plain rows: README first, then each record tab with its header row. */
export function templateSheets() {
  const readme = [
    ['SurveyorScout research workbook'],
    [],
    ['Conventions'],
    ['Every cell is text. Type ZIP codes, FIPS codes and credential numbers exactly as written; leading zeros are kept.'],
    ['Lists (sourceRefs, county FIPS codes, ZIP codes, keys, service codes) go in one cell, separated by semicolons: 12086; 12057'],
    ['companyKey links every row to its firm on the Companies tab. Other keys (sourceKey, officeKey, areaKey, credentialKey) only need to be unique within the firm.'],
    ['Dates are YYYY-MM-DD. Timestamps are ISO 8601 with a timezone: 2027-01-10T15:00:00Z (a bare date is read as midnight UTC).'],
    ['Leave a cell blank for "none". Do not rename tabs or header cells; extra columns are ignored.'],
    ['Upload the filled workbook in Admin > Directory import > Batches, then Check and Stage as usual.'],
    [],
    ['Tabs'],
    ...DIR_SHEETS.map((s) => [s.tab, s.note]),
    [],
    ['Allowed values'],
    ...Object.entries(ENUM_VALUES).map(([k, v]) => [k, v.join('; ')]),
    [],
    ['Columns'],
    ['Tab', 'Column', 'Required', 'Notes'],
    ...DIR_SHEETS.flatMap((s) => s.cols.map((col) => [s.tab, col.name, col.req ? 'yes' : '', col.note])),
  ];
  return [{ name: 'README', rows: readme }, ...DIR_SHEETS.map((s) => ({ name: s.tab, rows: [s.cols.map((col) => col.name)] }))];
}

// ---------- cell parsing ----------
const blank = (v) => v === null || v === undefined || (typeof v === 'string' && v.trim() === '');
const pad2 = (n) => String(n).padStart(2, '0');
// Excel serial day number (1900 date system) -> UTC Date.
const serialToDate = (n) => new Date(Math.round((n - 25569) * 86400000));
const isoDay = (d) => `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;

function parseCell(col, v, issue) {
  if (col.type === 'list') {
    if (blank(v)) return [];
    if (typeof v === 'number') return [col.pad ? String(v).padStart(col.pad, '0') : String(v)];
    return String(v).split(';').map((s) => s.trim()).filter(Boolean);
  }
  if (blank(v)) return null;
  const s = typeof v === 'string' ? v.trim() : v;
  switch (col.type) {
    case 'text':
      if (typeof s === 'number') {
        if (col.pad) return Number.isInteger(s) ? String(s).padStart(col.pad, '0') : String(s);
        if (col.keepZeros) issue('warn', `${col.name} was stored as a number; any leading zeros are lost. Format the column as Text and retype it.`);
        return String(s);
      }
      if (typeof s === 'boolean') return s ? 'TRUE' : 'FALSE';
      return s;
    case 'phone': {
      const raw = String(s);
      const d = raw.replace(/[^\d]/g, '');
      if (/^\+/.test(raw) && raw.replace(/[\s().-]/g, '') === `+${d}`) return `+${d}`;
      if (/^[\d\s().-]+$/.test(raw)) { if (d.length === 10) return `+1${d}`; if (d.length === 11 && d[0] === '1') return `+${d}`; }
      return raw; // the server reports anything else
    }
    case 'num': case 'int': case 'comp': {
      const n = typeof s === 'number' ? s : Number(s);
      if (!Number.isFinite(n)) { issue('error', `${col.name} must be a number`); return null; }
      if (col.type === 'int' && !Number.isInteger(n)) { issue('error', `${col.name} must be a whole number`); return null; }
      if (col.type === 'comp' && ![0, 0.5, 1].includes(n)) { issue('error', `${col.name} must be 0, 0.5 or 1`); return null; }
      return n;
    }
    case 'bool': {
      if (typeof s === 'boolean') return s;
      const t = String(s).toLowerCase();
      if (['true', 'yes', 'y', '1'].includes(t)) return true;
      if (['false', 'no', 'n', '0'].includes(t)) return false;
      issue('error', `${col.name} must be TRUE, FALSE or blank`); return null;
    }
    case 'date': {
      if (typeof s === 'number') return isoDay(serialToDate(s));
      const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
      if (m) return `${m[3]}-${pad2(m[1])}-${pad2(m[2])}`;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) issue('error', `${col.name} must be a YYYY-MM-DD date`);
      return s;
    }
    case 'ts': {
      if (typeof s === 'number') return serialToDate(s).toISOString().replace('.000Z', 'Z');
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return `${s}T00:00:00Z`;
      return s;
    }
    default: return s;
  }
}

/** Reads one tab's rows into objects keyed by column name, with the Excel row number. */
function readTab(spec, rows, problems) {
  const out = [];
  if (!Array.isArray(rows) || !rows.length) return out;
  const header = (rows[0] || []).map((h) => String(h ?? '').trim());
  const index = new Map();
  header.forEach((h, i) => { const col = spec.cols.find((x) => x.name.toLowerCase() === h.toLowerCase()); if (col && !index.has(col.name)) index.set(col.name, i); });
  for (const col of spec.cols) if (col.req && !index.has(col.name)) problems.push({ level: 'error', tab: spec.tab, row: 1, message: `Missing the "${col.name}" column` });
  for (let r = 1; r < rows.length; r++) {
    const cells = rows[r] || [];
    if (spec.cols.every((col) => !index.has(col.name) || blank(cells[index.get(col.name)]))) continue; // empty row
    const row = { _row: r + 1 };
    for (const col of spec.cols) {
      const issue = (level, message) => problems.push({ level, tab: spec.tab, row: r + 1, column: col.name, message });
      const raw = index.has(col.name) ? cells[index.get(col.name)] : undefined;
      let v = parseCell(col, raw, issue);
      if (col.req && (v === null || v === '')) issue('error', `${col.name} is required`);
      const allowed = col.enum && ENUM_VALUES[col.enum];
      if (allowed) {
        for (const x of col.type === 'list' ? v : v === null ? [] : [v]) if (!allowed.includes(x)) issue('error', `${col.name} "${x}" is not one of: ${allowed.join(', ')}`);
      }
      row[col.name] = v;
    }
    out.push(row);
  }
  return out;
}

const contactOf = (r) => {
  const v = { phoneE164: r.phoneE164, publicEmail: r.publicEmail, contactUrl: r.contactUrl, quoteUrl: r.quoteUrl, sourceRefs: r.contactSourceRefs };
  return v.phoneE164 || v.publicEmail || v.contactUrl || v.quoteUrl || v.sourceRefs.length ? v : null;
};
const pick = (r, keys) => Object.fromEntries(keys.map((k) => [k, r[k]]));

/**
 * Converts workbook tabs to a SurveyorScoutImport payload.
 * @param {Record<string, any[][]>} tabs tab name -> rows (row 0 is the header). Cell values are strings, numbers or booleans.
 * @param {{ now?: string }} [opts]
 * @returns {{ payload: object | null, errors: {tab:string,row:number,column?:string,message:string}[], warnings: {tab:string,row:number,column?:string,message:string}[] }}
 */
export function sheetsToImport(tabs, { now = new Date().toISOString() } = {}) {
  const problems = [];
  const byName = new Map(Object.entries(tabs || {}).map(([k, v]) => [k.trim().toLowerCase(), v]));
  const data = {};
  for (const spec of DIR_SHEETS) data[spec.tab] = readTab(spec, byName.get(spec.tab.toLowerCase()), problems);
  const add = (level, tab, row, message, column) => problems.push({ level, tab, row, ...(column ? { column } : {}), message });

  const batchRow = data.Batch[0];
  if (!byName.has('batch')) add('error', 'Batch', 1, 'The Batch tab is missing');
  else if (!batchRow) add('error', 'Batch', 2, 'Fill in the batchKey on row 2');
  if (data.Batch.length > 1) add('warn', 'Batch', data.Batch[1]._row, 'Only the first Batch row is used');
  if (!data.Companies.length) add('error', 'Companies', 2, 'No companies found');

  const companies = new Map();
  for (const r of data.Companies) {
    if (!r.companyKey) continue;
    if (companies.has(r.companyKey)) { add('error', 'Companies', r._row, `companyKey "${r.companyKey}" is already used on row ${companies.get(r.companyKey)._row}`, 'companyKey'); continue; }
    companies.set(r.companyKey, {
      _row: r._row,
      out: {
        companyKey: r.companyKey, displayName: r.displayName, legalName: r.legalName, aliases: [], parentCompanyKey: r.parentCompanyKey, country: 'US',
        businessType: r.businessType, websiteUrl: r.websiteUrl, description: r.description, foundedYear: r.foundedYear, clientTypes: r.clientTypes,
        externalIds: [], contact: contactOf(r), offices: [], serviceAreas: [], services: [], credentials: [], stateReviews: [], shortlistPlacements: [],
        sources: [], fieldEvidence: [],
      },
    });
  }
  const children = [
    ['Sources', 'sources', (r) => pick(r, ['sourceKey', 'type', 'publisher', 'url', 'recordLocator', 'retrievedAt', 'sourceEffectiveOn', 'factSummary', 'visibility'])],
    ['Offices', 'offices', (r) => ({ ...pick(r, ['officeKey', 'kind', 'label', 'street1', 'street2', 'city', 'state', 'postalCode', 'countyFips', 'latitude', 'longitude',
      'geocodePrecision', 'addressVisibility', 'acceptsWalkIns']), contact: contactOf(r), sourceRefs: r.sourceRefs })],
    ['ServiceAreas', 'serviceAreas', (r) => pick(r, ['areaKey', 'state', 'kind', 'countyFipsCodes', 'cityNames', 'zipCodes', 'regionLabel', 'officeKeys', 'serviceCodes', 'sourceRefs', 'checkedAt'])],
    ['Services', 'services', (r) => pick(r, ['code', 'originalLabel', 'areaKeys', 'sourceRefs'])],
    ['Credentials', 'credentials', (r) => pick(r, ['credentialKey', 'state', 'issuer', 'kind', 'holderType', 'holderName', 'credentialTypeRaw', 'number', 'statusRaw', 'status',
      'issuedOn', 'expiresOn', 'checkedAt', 'affiliation', 'officeKeys', 'credentialSourceRefs', 'affiliationSourceRefs'])],
    ['StateReviews', 'stateReviews', (r) => pick(r, ['state', 'ruleVersion', 'decision', 'credentialKeys', 'serviceAreaKeys', 'ruleSourceRefs', 'reviewerRef', 'reviewedAt', 'recheckBy', 'reasonCodes'])],
    ['Placements', 'shortlistPlacements', (r) => ({ ...pick(r, ['state', 'edition', 'methodologyVersion', 'status', 'rank']),
      components: Object.fromEntries(COMPONENTS.map((k) => [k, r[k]])), sourceRefsByComponent: Object.fromEntries(COMPONENTS.map((k) => [k, r[`${k}Refs`]])),
      rationale: r.rationale, selectedAt: r.selectedAt })],
    ['Aliases', 'aliases', (r) => pick(r, ['name', 'kind', 'sourceRefs'])],
    ['ExternalIds', 'externalIds', (r) => pick(r, ['namespace', 'value', 'sourceRefs'])],
    ['FieldEvidence', 'fieldEvidence', (r) => pick(r, ['jsonPointer', 'sourceRefs'])],
  ];
  for (const [tab, field, build] of children) for (const r of data[tab]) {
    if (!r.companyKey) continue; // already reported as required
    const co = companies.get(r.companyKey);
    if (!co) { add('error', tab, r._row, `companyKey "${r.companyKey}" is not on the Companies tab`, 'companyKey'); continue; }
    co.out[field].push(build(r));
  }

  const errors = problems.filter((p) => p.level === 'error').map(({ level, ...p }) => p);
  const warnings = problems.filter((p) => p.level !== 'error').map(({ level, ...p }) => p);
  const payload = batchRow ? { schemaVersion: '1.0', batchKey: batchRow.batchKey, mode: 'upsert', createdAt: batchRow.createdAt || now.replace(/\.\d+Z$/, 'Z'), companies: [...companies.values()].map((x) => x.out) } : null;
  return { payload, errors, warnings };
}
