export interface USStateOption {
  abbr: string;
  name: string;
}

export const US_STATES: USStateOption[] = [
  { abbr: 'AL', name: 'Alabama' },
  { abbr: 'AK', name: 'Alaska' },
  { abbr: 'AZ', name: 'Arizona' },
  { abbr: 'AR', name: 'Arkansas' },
  { abbr: 'CA', name: 'California' },
  { abbr: 'CO', name: 'Colorado' },
  { abbr: 'CT', name: 'Connecticut' },
  { abbr: 'DE', name: 'Delaware' },
  { abbr: 'FL', name: 'Florida' },
  { abbr: 'GA', name: 'Georgia' },
  { abbr: 'HI', name: 'Hawaii' },
  { abbr: 'ID', name: 'Idaho' },
  { abbr: 'IL', name: 'Illinois' },
  { abbr: 'IN', name: 'Indiana' },
  { abbr: 'IA', name: 'Iowa' },
  { abbr: 'KS', name: 'Kansas' },
  { abbr: 'KY', name: 'Kentucky' },
  { abbr: 'LA', name: 'Louisiana' },
  { abbr: 'ME', name: 'Maine' },
  { abbr: 'MD', name: 'Maryland' },
  { abbr: 'MA', name: 'Massachusetts' },
  { abbr: 'MI', name: 'Michigan' },
  { abbr: 'MN', name: 'Minnesota' },
  { abbr: 'MS', name: 'Mississippi' },
  { abbr: 'MO', name: 'Missouri' },
  { abbr: 'MT', name: 'Montana' },
  { abbr: 'NE', name: 'Nebraska' },
  { abbr: 'NV', name: 'Nevada' },
  { abbr: 'NH', name: 'New Hampshire' },
  { abbr: 'NJ', name: 'New Jersey' },
  { abbr: 'NM', name: 'New Mexico' },
  { abbr: 'NY', name: 'New York' },
  { abbr: 'NC', name: 'North Carolina' },
  { abbr: 'ND', name: 'North Dakota' },
  { abbr: 'OH', name: 'Ohio' },
  { abbr: 'OK', name: 'Oklahoma' },
  { abbr: 'OR', name: 'Oregon' },
  { abbr: 'PA', name: 'Pennsylvania' },
  { abbr: 'RI', name: 'Rhode Island' },
  { abbr: 'SC', name: 'South Carolina' },
  { abbr: 'SD', name: 'South Dakota' },
  { abbr: 'TN', name: 'Tennessee' },
  { abbr: 'TX', name: 'Texas' },
  { abbr: 'UT', name: 'Utah' },
  { abbr: 'VT', name: 'Vermont' },
  { abbr: 'VA', name: 'Virginia' },
  { abbr: 'WA', name: 'Washington' },
  { abbr: 'WV', name: 'West Virginia' },
  { abbr: 'WI', name: 'Wisconsin' },
  { abbr: 'WY', name: 'Wyoming' },
];

/** Territories with their own surveying boards. Kept out of US_STATES so filter lists stay states-only. */
export const US_TERRITORIES: USStateOption[] = [
  { abbr: 'GU', name: 'Guam' },
  { abbr: 'PR', name: 'Puerto Rico' },
  { abbr: 'VI', name: 'U.S. Virgin Islands' },
];

const ABBR_TO_NAME = new Map<string, string>(
  [...US_STATES, ...US_TERRITORIES].map((s) => [s.abbr.toUpperCase(), s.name])
);

const NAME_TO_ABBR = new Map<string, string>(
  [...US_STATES, ...US_TERRITORIES].map((s) => [s.name.toLowerCase(), s.abbr])
);

export function normalizeStateToAbbr(input: string): string {
  const cleaned = (input || '').trim();
  if (!cleaned) return '';
  const upper = cleaned.toUpperCase();
  if (ABBR_TO_NAME.has(upper)) return upper;
  const fromName = NAME_TO_ABBR.get(cleaned.toLowerCase());
  return fromName || upper;
}

export function normalizeStateToName(input: string): string {
  const cleaned = (input || '').trim();
  if (!cleaned) return '';
  const upper = cleaned.toUpperCase();
  if (ABBR_TO_NAME.has(upper)) return ABBR_TO_NAME.get(upper)!;
  const abbr = NAME_TO_ABBR.get(cleaned.toLowerCase());
  if (abbr) return ABBR_TO_NAME.get(abbr)!;
  return cleaned;
}

export function matchesStateFilter(companyState: string, filterValue: string): boolean {
  if (!filterValue || filterValue === 'all') return true;
  if (!companyState) return false;
  const compAbbr = normalizeStateToAbbr(companyState);
  const filterAbbr = normalizeStateToAbbr(filterValue);
  return compAbbr === filterAbbr;
}
