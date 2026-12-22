/** Reads a member export (CSV or JSON) in the browser and keeps only the columns the company seed needs. */

export type MemberField = 'memberId' | 'companyName' | 'location' | 'country' | 'latitude' | 'longitude' | 'websiteUrl' | 'localServices' | 'memberPublic';
export type MemberRow = Record<MemberField, string>;

export const FIELD_LABELS: Record<MemberField, string> = {
  memberId: 'Member ID', companyName: 'Company Name', location: 'Location', country: 'Country', latitude: 'Latitude',
  longitude: 'Longitude', websiteUrl: 'Website URL', localServices: 'Local services', memberPublic: 'Member public',
};

// Header aliases, compared after lower-casing and removing everything but letters and digits.
const ALIASES: Record<MemberField, string[]> = {
  memberId: ['memberid', 'id', 'userid', 'member', 'memberno', 'membernumber', 'profileid'],
  companyName: ['companyname', 'company', 'employer', 'organization', 'organisation', 'firm', 'firmname'],
  location: ['location', 'city', 'memberlocation', 'citystate', 'address'],
  country: ['country', 'countryname'],
  latitude: ['latitude', 'lat'],
  longitude: ['longitude', 'lng', 'lon', 'long'],
  websiteUrl: ['websiteurl', 'website', 'url', 'web', 'companywebsite', 'homepage'],
  localServices: ['localservices', 'localservice', 'offerlocalservices', 'providelocalservices'],
  memberPublic: ['memberpublic', 'public', 'ispublic', 'showonmap', 'visible', 'profilepublic', 'publicprofile', 'visibility'],
};

const norm = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, '');

/** RFC-4180-ish CSV: quoted fields, doubled quotes, newlines inside quotes, BOM. */
export function parseCsv(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((v) => v !== '')) out.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((v) => v !== '')) out.push(row);
  return out;
}

export function mapHeaders(headers: string[]): Partial<Record<MemberField, number>> {
  const map: Partial<Record<MemberField, number>> = {};
  const keys = headers.map(norm);
  for (const field of Object.keys(ALIASES) as MemberField[]) {
    let idx = -1;
    for (const alias of ALIASES[field]) { idx = keys.indexOf(alias); if (idx >= 0) break; }
    if (idx < 0 && field === 'localServices') idx = keys.findIndex((k) => k.includes('localservice'));
    if (idx >= 0) map[field] = idx;
  }
  return map;
}

export interface ParsedExport {
  total: number;
  withCompany: MemberRow[];
  mapping: Partial<Record<MemberField, string>>;
  ignoredColumns: string[];
  generatedIds: boolean;
}

/** Only mapped columns are kept; anything else in the file (emails, phone numbers, notes) never leaves the browser. */
export function readMemberExport(text: string, fileName: string): ParsedExport {
  let headers: string[];
  let records: string[][];
  if (/\.json$/i.test(fileName) || /^\s*[[{]/.test(text)) {
    const json = JSON.parse(text);
    const arr: any[] = Array.isArray(json) ? json : json.members || json.data || json.rows || [];
    headers = [...new Set(arr.flatMap((o) => Object.keys(o || {})))];
    records = arr.map((o) => headers.map((h) => (o?.[h] == null ? '' : String(o[h]))));
  } else {
    const rows = parseCsv(text);
    headers = rows[0] || [];
    records = rows.slice(1);
  }
  const map = mapHeaders(headers);
  if (map.companyName === undefined) throw new Error('Could not find a "Company Name" column in this file.');
  const generatedIds = map.memberId === undefined;
  const withCompany: MemberRow[] = [];
  records.forEach((r, i) => {
    const get = (f: MemberField) => (map[f] === undefined ? '' : String(r[map[f]!] ?? '').trim());
    if (!get('companyName')) return;
    const row = {} as MemberRow;
    for (const f of Object.keys(FIELD_LABELS) as MemberField[]) row[f] = get(f);
    if (generatedIds) row.memberId = `row-${i + 2}`;
    withCompany.push(row);
  });
  const used = new Set(Object.values(map));
  return {
    total: records.length,
    withCompany,
    mapping: Object.fromEntries(Object.entries(map).map(([f, i]) => [f, headers[i as number]])),
    ignoredColumns: headers.filter((_, i) => !used.has(i)),
    generatedIds,
  };
}
