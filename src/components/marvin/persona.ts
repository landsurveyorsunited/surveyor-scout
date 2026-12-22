// Who Marvin is talking to, from the account type (or what a guest picks), and how he opens.

export type Persona = 'surveyor' | 'seeker' | 'employer' | 'public';

export function personaFor(userType?: string | null): Persona | null {
  switch (userType) {
    case 'Land Surveyor': case 'surveyor': return 'surveyor';
    case 'Seeking Employment': return 'seeker';
    case 'Company Owner / Manager': case 'Recruiter': return 'employer';
    case 'client': return 'public';
    default: return null;
  }
}

export const PERSONA_CHOICES: { id: Persona; label: string }[] = [
  { id: 'surveyor', label: "I'm a land surveyor" },
  { id: 'public', label: 'I need a survey' },
  { id: 'seeker', label: "I'm looking for surveying work" },
  { id: 'employer', label: "I'm hiring surveyors" },
];

export const WELCOME: Record<Persona | 'unknown', string> = {
  surveyor: "I'm Marvin, your mentor PLS. Ask me about retracement, legal descriptions, datums, licensing or continuing education. I run the math with exact calculators instead of guessing, and I can point you to the right Survey Academy lecture.",
  seeker: "I'm Marvin, your mentor PLS. I can help you plan the path to PLS, sharpen your résumé, prep for interviews and find open surveying jobs on Surveyor Scout.",
  employer: "I'm Marvin, your mentor PLS. I can read your company's leads and numbers, draft replies and quotes, summarise your month, and write job posts and outreach to surveyors.",
  public: "I'm Marvin. I can explain what kind of survey you need, what it usually involves, and send your request to nearby surveying firms.",
  unknown: "I'm Marvin, Surveyor Scout's mentor PLS. What brings you here?",
};

export const PERSONA_STARTERS: Record<Persona, string[]> = {
  surveyor: [
    'Check a curve: R = 500 ft, Δ = 30°00\'00"',
    'How do I restore a lost section corner?',
    'What do I need to renew my license in Texas?',
    'Grid vs ground: what should my basis of bearings note say?',
  ],
  seeker: [
    'How do I go from LSIT to PLS?',
    'What does a Party Chief typically earn?',
    'Quiz me on boundary interview questions',
    'Show me open survey jobs',
    'Which jobs match my résumé?',
  ],
  employer: [
    'Draft a reply to my newest lead',
    'Write a quote for a boundary survey',
    'Summarise my month',
    'Which county should I expand into?',
    'Write a Party Chief job post',
  ],
  public: [
    'Do I need a boundary survey or a plat?',
    'What does a property survey usually cost?',
    'Find a surveyor near me',
  ],
};

const KEY = 'marvin-persona';
export const savedPersona = (): Persona | null => {
  try { const v = localStorage.getItem(KEY); return v === 'surveyor' || v === 'seeker' || v === 'employer' || v === 'public' ? v : null; } catch { return null; }
};
export const savePersona = (p: Persona) => { try { localStorage.setItem(KEY, p); } catch { /* ignore */ } };

/** The landing page's "I Need a Surveyor / I Am a Surveyor" choice tells an open Marvin too. */
const EVENT = 'marvin:persona';
export function hintPersona(p: Persona) {
  savePersona(p);
  window.dispatchEvent(new CustomEvent(EVENT, { detail: p }));
}
export function onPersonaHint(fn: (p: Persona) => void) {
  const l = (e: Event) => fn((e as CustomEvent).detail);
  window.addEventListener(EVENT, l);
  return () => window.removeEventListener(EVENT, l);
}
