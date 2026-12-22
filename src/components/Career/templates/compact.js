import { page, nameHTML, contactStack, sec, para, jobs, edu, licenseText, licenseList, skillLines, certs, projectTable, pubs, esc } from './helpers.js';

export default {
  id: 'compact', name: 'Compact', level: 'senior', accent: '#0e7490',
  desc: 'Dense two-column page for long careers',
  render: (d, theme) => page('t-compact', theme, `
    <header class="c-band">
      <div>
        <h1>${nameHTML(d)}</h1>
        ${d.title ? `<p class="c-title">${esc(d.title)}</p>` : ''}
      </div>
      <div class="c-right">
        ${d.licenses[0] ? `<div class="c-lic">${esc(licenseText(d.licenses[0]))}</div>` : ''}
        ${contactStack(d)}
      </div>
    </header>
    <div class="body c-cols">
      <div>
        ${sec('Summary', para(d.summary))}
        ${sec('Experience', jobs(d.experience))}
        ${sec('Projects', projectTable(d))}
        ${sec('Publications', pubs(d))}
      </div>
      <aside>
        ${d.licenses.length > 1 ? sec('Licenses', licenseList(d)) : ''}
        ${sec('Skills', skillLines(d))}
        ${sec('Certifications', certs(d))}
        ${sec('Education', edu(d.education))}
      </aside>
    </div>`),
};
