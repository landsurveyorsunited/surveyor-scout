import { page, nameHTML, contactLine, sec, para, jobs, edu, licenseList, skillLines, certs, projectTable, pubs, esc } from './helpers.js';

export default {
  id: 'minimal', name: 'Minimal Entry Level', level: 'entry', accent: '#2563eb',
  desc: 'Light and focused, education first for new grads',
  render: (d, theme) => page('t-minimal', theme, `
    <header class="mn-head">
      <h1>${nameHTML(d)}</h1>
      ${d.title ? `<p class="mn-title">${esc(d.title)}</p>` : ''}
      <p class="contact">${contactLine(d)}</p>
    </header>
    <div class="body">
      ${sec('Profile', para(d.summary))}
      ${sec('Education', edu(d.education))}
      ${sec('Experience', jobs(d.experience))}
      ${sec('Technical Skills', skillLines(d))}
      ${sec('Licenses', licenseList(d))}
      ${sec('Certifications', certs(d))}
      ${sec('Projects', projectTable(d))}
      ${sec('Publications', pubs(d))}
    </div>`),
};
