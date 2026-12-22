import { page, nameHTML, contactLine, sec, para, jobs, edu, licenseList, skillLines, certs, projectTable, pubs, esc } from './helpers.js';

export default {
  id: 'modern', name: 'Modern Professional', level: 'pro', accent: '#e8760a',
  desc: 'Credentials up top, clean sections below',
  render: (d, theme) => page('t-modern', theme, `
    <header class="m-head">
      <div class="m-id">
        <h1>${nameHTML(d)}</h1>
        ${d.title ? `<p class="m-title">${esc(d.title)}</p>` : ''}
        <p class="contact">${contactLine(d)}</p>
      </div>
      ${d.licenses.length ? `<aside class="m-lic"><h2>Licenses</h2>${licenseList(d)}</aside>` : ''}
    </header>
    <div class="body">
      ${sec('Summary', para(d.summary))}
      ${sec('Experience', jobs(d.experience))}
      ${sec('Key Projects', projectTable(d))}
      ${sec('Education', edu(d.education))}
      ${sec('Skills &amp; Tools', skillLines(d))}
      ${sec('Certifications', certs(d))}
      ${sec('Publications', pubs(d))}
    </div>`),
};
