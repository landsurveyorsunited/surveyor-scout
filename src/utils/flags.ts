
// Map of State Name/Abbreviation to FlagCDN code (us-[code])
const stateCodeMap: Record<string, string> = {
    'alabama': 'al', 'al': 'al',
    'alaska': 'ak', 'ak': 'ak',
    'arizona': 'az', 'az': 'az',
    'arkansas': 'ar', 'ar': 'ar',
    'california': 'ca', 'ca': 'ca',
    'colorado': 'co', 'co': 'co',
    'connecticut': 'ct', 'ct': 'ct',
    'delaware': 'de', 'de': 'de',
    'florida': 'fl', 'fl': 'fl',
    'georgia': 'ga', 'ga': 'ga',
    'hawaii': 'hi', 'hi': 'hi',
    'idaho': 'id', 'id': 'id',
    'illinois': 'il', 'il': 'il',
    'indiana': 'in', 'in': 'in',
    'iowa': 'ia', 'ia': 'ia',
    'kansas': 'ks', 'ks': 'ks',
    'kentucky': 'ky', 'ky': 'ky',
    'louisiana': 'la', 'la': 'la',
    'maine': 'me', 'me': 'me',
    'maryland': 'md', 'md': 'md',
    'massachusetts': 'ma', 'ma': 'ma',
    'michigan': 'mi', 'mi': 'mi',
    'minnesota': 'mn', 'mn': 'mn',
    'mississippi': 'ms', 'ms': 'ms',
    'missouri': 'mo', 'mo': 'mo',
    'montana': 'mt', 'mt': 'mt',
    'nebraska': 'ne', 'ne': 'ne',
    'nevada': 'nv', 'nv': 'nv',
    'new hampshire': 'nh', 'nh': 'nh',
    'new jersey': 'nj', 'nj': 'nj',
    'new mexico': 'nm', 'nm': 'nm',
    'new york': 'ny', 'ny': 'ny',
    'north carolina': 'nc', 'nc': 'nc',
    'north dakota': 'nd', 'nd': 'nd',
    'ohio': 'oh', 'oh': 'oh',
    'oklahoma': 'ok', 'ok': 'ok',
    'oregon': 'or', 'or': 'or',
    'pennsylvania': 'pa', 'pa': 'pa',
    'rhode island': 'ri', 'ri': 'ri',
    'south carolina': 'sc', 'sc': 'sc',
    'south dakota': 'sd', 'sd': 'sd',
    'tennessee': 'tn', 'tn': 'tn',
    'texas': 'tx', 'tx': 'tx',
    'utah': 'ut', 'ut': 'ut',
    'vermont': 'vt', 'vt': 'vt',
    'virginia': 'va', 'va': 'va',
    'washington': 'wa', 'wa': 'wa',
    'west virginia': 'wv', 'wv': 'wv',
    'wisconsin': 'wi', 'wi': 'wi',
    'wyoming': 'wy', 'wy': 'wy',
    'district of columbia': 'dc', 'dc': 'dc', 'washington dc': 'dc',
    'puerto rico': 'pr', 'pr': 'pr',
    'guam': 'gu', 'gu': 'gu',
    'u.s. virgin islands': 'vi', 'us virgin islands': 'vi', 'vi': 'vi'
};

const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1581094794329-c8112a89af12?q=80&w=1000&auto=format&fit=crop';

/**
 * Resolves a state name, code, or "City, ST" string to its two-letter lowercase code
 * ("al", "dc"…), or null if no US state is recognised.
 */
export const getStateCode = (locationOrState: string | undefined | null): string | null => {
    if (!locationOrState) return null;
    // Ignore a trailing ZIP code ("Mobile, AL 36619").
    const original = locationOrState.trim().replace(/\s+\d{5}(-\d{4})?$/, '');
    const normalized = original.toLowerCase().trim();

    if (stateCodeMap[normalized]) return stateCodeMap[normalized];

    // "City, State" / "City, ST"
    const parts = normalized.split(',');
    if (parts.length > 1) {
        const potentialState = parts[parts.length - 1].trim();
        if (stateCodeMap[potentialState]) return stateCodeMap[potentialState];
    }

    // State name inside free text. Two-letter codes ("in", "me", "or", "ok", "hi", "la"...) are
    // ordinary words, so they only count in the "City, ST" form above or as a trailing uppercase
    // code in the original text (e.g. "Denver CO").
    for (const key in stateCodeMap) {
        if (key.length === 2) {
            if (new RegExp(`\\s${key.toUpperCase()}$`).test(original)) return stateCodeMap[key];
            continue;
        }
        if (normalized.includes(` ${key} `) || normalized.endsWith(` ${key}`) || normalized === key) {
            return stateCodeMap[key];
        }
    }
    return null;
};

/** Territories use the country flag set. */
const TERRITORY_FLAGS = new Set(['pr', 'gu', 'vi']);

/** Small flag icon bundled with the app (80px wide PNG in /flags), or null if the state is unknown. */
export const getStateFlagIconUrl = (locationOrState: string | undefined | null): string | null => {
    const code = getStateCode(locationOrState);
    return code ? (TERRITORY_FLAGS.has(code) ? `./flags/countries/${code}.png` : `./flags/${code}.png`) : null;
};

/** Large flag image used as a backdrop (event cards). Falls back to a generic surveying photo. */
export const getStateFlagUrl = (locationOrState: string | undefined): string => {
    const code = getStateCode(locationOrState);
    return code ? `https://flagcdn.com/w640/us-${code}.png` : FALLBACK_IMAGE;
};
