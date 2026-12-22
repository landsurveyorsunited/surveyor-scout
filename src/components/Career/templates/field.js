import { page, nameHTML, contactStack, sec, para, jobs, edu, licenseList, tags, skillLines, projectTable, pubs, esc, HIGHLIGHT } from './helpers.js';

const certTags = d => d.certifications.length
  ? `<ul class="tags">${d.certifications.map(c => `<li${HIGHLIGHT.test(c) ? ' class="hl"' : ''}>${esc(c)}</li>`).join('')}</ul>`
  : '';

export default {
  id: 'field', name: 'Field Technician', level: 'entry', accent: '#dc2626',
  desc: 'Safety certs and equipment where crew chiefs look first',
  render: (d, theme) => page('t-field', theme, `
    <header class="f-head">
      <div class="f-block">
        <h1>${nameHTML(d)}</h1>
        ${d.title ? `<p class="f-title">${esc(d.title)}</p>` : ''}
        <div class="f-contact">${contactStack(d)}</div>
      </div>
      <div class="f-intro">
        ${sec('Profile', para(d.summary))}
        ${sec('Certifications', certTags(d))}
      </div>
    </header>
    <div class="body">
      ${sec('Equipment &amp; Software', skillLines(d, [['equipment', 'Equipment'], ['software', 'Software']]))}
      ${sec('Field Experience', jobs(d.experience))}
      ${sec('Field Skills', tags(d.skills))}
      ${sec('Licenses', licenseList(d))}
      ${sec('Projects', projectTable(d))}
      ${sec('Training &amp; Education', edu(d.education))}
      ${sec('Publications', pubs(d))}
    </div>`),
};
