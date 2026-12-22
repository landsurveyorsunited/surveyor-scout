import { page, nameHTML, contactStack, sec, para, jobs, edu, licenseList, tags, skillLines, certs, projectTable, pubs, esc } from './helpers.js';

export default {
  id: 'grid', name: 'Creative Grid', level: 'pro', accent: '#7c3aed',
  desc: 'Bold blocks for project-heavy careers',
  render: (d, theme) => {
    const creds = sec('Licenses', licenseList(d)) + sec('Certifications', certs(d));
    const eduS = sec('Education', edu(d.education));
    return page('t-grid', theme, `
    <header class="g-top">
      <div class="g-hero">
        <h1>${nameHTML(d)}</h1>
        ${d.title ? `<p class="g-title">${esc(d.title)}</p>` : ''}
        ${para(d.summary)}
      </div>
      ${contactStack(d) ? `<div class="g-contact"><h2>Contact</h2>${contactStack(d)}</div>` : ''}
    </header>
    <div class="body">
      ${sec('Core Competencies', tags(d.skills), 'g-box')}
      ${sec('Major Projects', projectTable(d))}
      ${sec('Experience', jobs(d.experience))}
      ${eduS || creds ? `<div class="cols2"><div>${eduS}</div><div>${creds}</div></div>` : ''}
      ${sec('Tools', skillLines(d, [['software', 'Software'], ['equipment', 'Equipment']]))}
      ${sec('Publications', pubs(d))}
    </div>`);
  },
};
