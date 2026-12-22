// Checks Marvin's 30 evaluation questions against the live Survey Academy: does each question
// reach the lecture it should, and do the right site searches run? Read-only; needs network.
// Run from the project folder: node ops/marvin-evals.mjs
import fs from 'node:fs';
import { buildAcademyKb, academyMatches, marvinSearches } from '../server.js';

const { questions } = JSON.parse(fs.readFileSync(new URL('../tests/fixtures/marvin-evals.json', import.meta.url), 'utf8'));
const kb = await buildAcademyKb();
let pass = 0;
for (const x of questions) {
  const found = academyMatches(kb, x.q).map((p) => p.lectureId);
  const searches = marvinSearches(x.q).sort().join(',');
  const lectureOk = !x.lecture || found.includes(x.lecture);
  const searchOk = searches === [...x.searches].sort().join(',');
  if (lectureOk && searchOk) pass++;
  console.log(`${lectureOk && searchOk ? 'ok  ' : 'MISS'} ${x.q}${lectureOk ? '' : `\n     expected lecture ${x.lecture}, found ${found.join(', ') || 'none'}`}${searchOk ? '' : `\n     expected searches [${x.searches}], ran [${searches}]`}`);
}
console.log(`\n${pass}/${questions.length} pass. Answers themselves (and calc cards) are checked by hand in the Build tab.`);
process.exit(pass === questions.length ? 0 : 1);
