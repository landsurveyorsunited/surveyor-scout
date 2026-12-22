import { page, nameHTML, contactLine, sec, para, edu, licenseList, skillLines, certs, projectTable, pubs, bullets, range, esc } from './helpers.js';

const timeline = list => list.length ? `<ol class="tl">${list.map(e => `<li class="job">
  <span class="tl-dot" aria-hidden="true"></span>
  <div class="tl-dates">${esc(range(e.start, e.end))}</div>
  <h3>${esc(e.role)}</h3>
  ${e.company || e.location ? `<div class="org">${esc([e.company, e.location].filter(Boolean).join(', '))}</div>` : ''}
  ${bullets(e.bullets)}
</li>`).join('')}</ol>` : '';

export default {
  id: 'timeline', name: 'Timeline', level: 'pro', accent: '#4f46e5',
  desc: 'Career progression down a single line',
  render: (d, theme) => {
    const creds = sec('Licenses', licenseList(d)) + sec('Certifications', certs(d));
    const skills = sec('Skills &amp; Tools', skillLines(d));
    return page('t-timeline', theme, `
    <header class="tl-head">
      <h1>${nameHTML(d)}</h1>
      ${d.title ? `<p class="tl-title">${esc(d.title)}</p>` : ''}
      <p class="contact">${contactLine(d)}</p>
    </header>
    <div class="body">
      ${sec('Summary', para(d.summary))}
      ${sec('Career Timeline', timeline(d.experience))}
      ${skills || creds ? `<div class="cols2"><div>${skills}</div><div>${creds}</div></div>` : ''}
      ${sec('Projects', projectTable(d))}
      ${sec('Education', edu(d.education))}
      ${sec('Publications', pubs(d))}
    </div>`);
  },
};
