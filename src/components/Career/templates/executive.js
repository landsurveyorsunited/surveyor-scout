import { page, nameHTML, contactLine, sec, para, jobs, edu, licenseText, skillLines, commaList, certs, projectTable, pubs, esc } from './helpers.js';

export default {
  id: 'executive', name: 'Executive', level: 'senior', accent: '#b7862b',
  desc: 'Dark header band, light page that prints clean',
  render: (d, theme) => page('t-exec', theme, `
    <header class="x-band">
      <h1>${nameHTML(d)}</h1>
      ${d.title ? `<p class="x-title">${esc(d.title)}</p>` : ''}
      <p class="contact">${contactLine(d)}</p>
      ${d.licenses.length ? `<p class="x-lic">${d.licenses.map(l => `<span>${esc(licenseText(l))}</span>`).join('')}</p>` : ''}
    </header>
    <div class="body x-cols">
      <div class="x-main">
        ${sec('Executive Summary', para(d.summary))}
        ${sec('Leadership Experience', jobs(d.experience))}
        ${sec('Signature Projects', projectTable(d))}
        ${sec('Publications', pubs(d))}
      </div>
      <aside class="x-side">
        ${sec('Expertise', commaList(d.skills))}
        ${sec('Tools', skillLines(d, [['software', 'Software'], ['equipment', 'Equipment']]))}
        ${sec('Certifications', certs(d))}
        ${sec('Education', edu(d.education))}
      </aside>
    </div>`),
};
