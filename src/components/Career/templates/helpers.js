// Shared building blocks. Templates receive data that has already been through clean().

const ENT = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ENT[c]);

export const page = (cls, theme, inner) =>
  `<article class="page ${cls}${theme.dense ? ' dense' : ''}" style="--accent:${esc(theme.accent)}">${inner}</article>`;

export const nameHTML = d =>
  d.name
    ? `${esc(d.name)}${d.credentials ? `<span class="cred">, ${esc(d.credentials)}</span>` : ''}`
    : `<span class="ph">Your Name</span>`;

export const contacts = d => [d.location, d.phone, d.email, ...d.links].filter(Boolean);

export const contactLine = (d, sep = '·') =>
  contacts(d).map(c => `<span>${esc(c)}</span>`).join(`<span class="sep" aria-hidden="true">${sep}</span>`);

export const contactStack = d => contacts(d).map(c => `<div>${esc(c)}</div>`).join('');

export const licenseText = l =>
  [l.type, l.number && `#${l.number}`, l.state && `(${l.state})`].filter(Boolean).join(' ');

export const sec = (title, body, cls = '') =>
  body ? `<section class="sec ${cls}"><h2>${title}</h2>${body}</section>` : '';

export const para = text => (text ? `<p>${esc(text)}</p>` : '');

export const bullets = (items, cls = 'bul') =>
  items.length ? `<ul class="${cls}">${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>` : '';

export const range = (s, e) => (s && e ? `${s} – ${e}` : s ? `${s} – Present` : e || '');

export const jobs = list =>
  list.map(e => `<div class="job">
    <div class="row"><h3>${esc(e.role)}</h3><span class="dates">${esc(range(e.start, e.end))}</span></div>
    ${e.company || e.location ? `<div class="org">${esc([e.company, e.location].filter(Boolean).join(', '))}</div>` : ''}
    ${bullets(e.bullets)}
  </div>`).join('');

export const edu = list =>
  list.map(e => `<div class="edu">
    <div class="row"><h3>${esc(e.degree)}</h3><span class="dates">${esc(e.year)}</span></div>
    ${e.school ? `<div class="org">${esc(e.school)}</div>` : ''}
    ${e.note ? `<div class="note">${esc(e.note)}</div>` : ''}
  </div>`).join('');

export const licenseList = d => bullets(d.licenses.map(licenseText), 'bul lic');

const SKILL_GROUPS = [['skills', 'Skills'], ['software', 'Software'], ['equipment', 'Equipment']];

export const skillLines = (d, groups = SKILL_GROUPS) =>
  groups.filter(([k]) => d[k].length)
    .map(([k, label]) => `<p class="kv"><b>${label}:</b> ${d[k].map(esc).join(', ')}</p>`).join('');

export const commaList = items => (items.length ? `<p>${items.map(esc).join(', ')}</p>` : '');

// Drone and safety credentials get called out; employers screen for them.
export const HIGHLIGHT = /part\s*107|\bfaa\b|drone|\bs?uas\b|osha/i;
export const certs = (d, cls = 'bul certs') =>
  d.certifications.length
    ? `<ul class="${cls}">${d.certifications.map(c => `<li${HIGHLIGHT.test(c) ? ' class="hl"' : ''}>${esc(c)}</li>`).join('')}</ul>`
    : '';

export const tags = items =>
  items.length ? `<ul class="tags">${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>` : '';

const PROJECT_COLS = [['name', 'Project'], ['client', 'Client'], ['type', 'Type'], ['size', 'Size']];
export const projectTable = d => {
  if (!d.projects.length) return '';
  const cols = PROJECT_COLS.filter(([k]) => d.projects.some(p => p[k]));
  return `<table class="proj"><thead><tr>${cols.map(([, l]) => `<th>${l}</th>`).join('')}</tr></thead>
    <tbody>${d.projects.map(p => `<tr>${cols.map(([k]) => `<td>${esc(p[k])}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
};

export const pubs = d =>
  d.publications.length ? `<ol class="pubs">${d.publications.map(p => `<li>${esc(p)}</li>`).join('')}</ol>` : '';

export const initials = d =>
  esc((d.name || 'Your Name').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase());
