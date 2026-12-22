import { ResumeData, splitList } from './resume.ts';

/** Real gaps in the résumé, most useful first. Each says what adding it does. */
export function profileGaps(r: ResumeData): { done: number; total: number; prompts: string[] } {
  const checks: [boolean, string][] = [
    [!!r.headline.trim(), 'Add a headline (e.g. "Party Chief · LSIT") so employers know your role at a glance.'],
    [r.licenses.some((l) => l.type && l.state), 'Add your licenses to appear in more searches.'],
    [r.experience.some((j) => j.title && j.details.trim().length > 40), 'Describe what you did in at least one job: crews, survey types, equipment.'],
    [splitList(r.software).length + splitList(r.equipment).length >= 2, 'Add the equipment and software you run; jobs are matched on them.'],
    [!!(r.city && r.state), 'Add your city and state so nearby firms can find you.'],
    [r.summary.trim().length >= 80, 'Write a two- or three-sentence summary.'],
    [splitList(r.skills).length >= 3, 'Pick at least three survey skills.'],
    [!!r.experienceYears || r.experience.some((j) => /\d{4}/.test(j.start)), 'Add your years of experience or job start dates.'],
  ];
  const missing = checks.filter(([ok]) => !ok).map(([, m]) => m);
  return { done: checks.length - missing.length, total: checks.length, prompts: missing };
}
