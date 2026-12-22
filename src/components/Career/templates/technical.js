import { page, nameHTML, contactStack, sec, para, jobs, edu, licenseList, bullets, commaList, certs, projectTable, pubs, initials, esc } from './helpers.js';

export default {
  id: 'technical', name: 'Technical Showcase', level: 'pro', accent: '#0d9488',
  desc: 'Sidebar for software, equipment and certifications',
  render: (d, theme) => page('t-tech', theme, `
    <aside class="tc-side">
      <div class="tc-mono" aria-hidden="true">${initials(d)}</div>
      <h1>${nameHTML(d)}</h1>
      ${d.title ? `<p class="tc-title">${esc(d.title)}</p>` : ''}
      ${sec('Contact', contactStack(d), 'tc-contact')}
      ${sec('Licenses', licenseList(d))}
      ${sec('Certifications', certs(d))}
      ${sec('Software', bullets(d.software))}
      ${sec('Equipment', bullets(d.equipment))}
    </aside>
    <div class="tc-main">
      ${sec('Profile', para(d.summary))}
      ${sec('Core Skills', commaList(d.skills))}
      ${sec('Experience', jobs(d.experience))}
      ${sec('Projects', projectTable(d))}
      ${sec('Education', edu(d.education))}
      ${sec('Publications', pubs(d))}
    </div>`),
};
