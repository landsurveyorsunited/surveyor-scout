import { page, nameHTML, contactLine, sec, para, jobs, edu, licenseList, skillLines, certs, projectTable, pubs, esc } from './helpers.js';

export default {
  id: 'academic', name: 'Academic', level: 'senior', accent: '#15803d',
  desc: 'Serif CV for research and teaching roles',
  render: (d, theme) => page('t-academic', theme, `
    <header class="ac-head">
      <h1>${nameHTML(d)}</h1>
      ${d.title ? `<p class="ac-title">${esc(d.title)}</p>` : ''}
      <p class="contact">${contactLine(d, '|')}</p>
    </header>
    <div class="body">
      ${sec('Research Profile', para(d.summary))}
      ${sec('Education', edu(d.education))}
      ${sec('Publications', pubs(d))}
      ${sec('Appointments', jobs(d.experience))}
      ${sec('Grants &amp; Projects', projectTable(d))}
      ${sec('Licensure', licenseList(d))}
      ${sec('Methods &amp; Tools', skillLines(d, [['skills', 'Methods'], ['software', 'Software'], ['equipment', 'Instruments']]))}
      ${sec('Certifications', certs(d))}
    </div>`),
};
