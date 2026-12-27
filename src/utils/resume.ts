import jsPDF from 'jspdf';
import { licenseLabel, splitList, type ResumeLicense, type ResumeData, type ResumeBody, type ResumeLayout } from './resumeBasics.ts';

export * from './resumeBasics.ts';

const licenseLine = (l: ResumeLicense) => [licenseLabel(l), l.number ? `#${l.number}` : '', l.expiry ? `exp. ${l.expiry}` : ''].filter(Boolean).join(' ');

export function resumeToText(r: ResumeBody): string {
  const lines: string[] = [];
  lines.push(r.name, [r.headline, [r.city, r.state].filter(Boolean).join(', ')].filter(Boolean).join(' · '));
  lines.push([r.email, r.phone].filter(Boolean).join(' · '), '');
  if (r.summary) lines.push('SUMMARY', r.summary, '');
  if (r.licenses.length) lines.push('LICENSES', r.licenses.map(licenseLine).join(', '), '');
  if (r.experienceYears) lines.push(`YEARS OF EXPERIENCE: ${r.experienceYears}`, '');
  if (r.experience.length) {
    lines.push('EXPERIENCE');
    for (const j of r.experience) {
      lines.push(`${j.title}${j.company ? ` — ${j.company}` : ''}${j.location ? `, ${j.location}` : ''} (${[j.start, j.end || 'Present'].filter(Boolean).join(' – ')})`);
      if (j.details) lines.push(j.details);
    }
    lines.push('');
  }
  if (r.skills) lines.push('SKILLS', splitList(r.skills).join(', '), '');
  if (r.equipment) lines.push('EQUIPMENT', splitList(r.equipment).join(', '), '');
  if (r.software) lines.push('SOFTWARE', splitList(r.software).join(', '), '');
  if (r.certifications) lines.push('CERTIFICATIONS', splitList(r.certifications).join(', '), '');
  if (r.education.length) {
    lines.push('EDUCATION');
    for (const e of r.education) lines.push([e.degree, e.school, e.year].filter(Boolean).join(' · '));
    lines.push('');
  }
  const projects = (r.projects || []).filter((p) => p.name);
  if (projects.length) lines.push('KEY PROJECTS', ...projects.map((p) => [p.name, p.client, p.type, p.size].filter(Boolean).join(' · ')), '');
  const pubs = String(r.publications || '').split('\n').map((x) => x.trim()).filter(Boolean);
  if (pubs.length) lines.push('PUBLICATIONS', ...pubs);
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** A one-column PDF. "classic" is roomy; "compact" fits more on one page. */
export function resumeToPdf(r: ResumeBody, layout: ResumeLayout = r.layout || 'classic'): jsPDF {
  const compact = layout === 'compact';
  const k = compact ? 0.88 : 1; // type scale
  const doc = new jsPDF({ unit: 'mm', format: 'letter' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = compact ? 14 : 18;
  let y = compact ? 16 : 22;
  const need = (h: number) => { if (y + h > H - 14) { doc.addPage(); y = compact ? 14 : 20; } };
  const para = (text: string, size = 10, color: [number, number, number] = [40, 40, 40], indent = 0) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(size * k); doc.setTextColor(...color);
    for (const line of doc.splitTextToSize(text, W - 2 * M - indent)) { need(5); doc.text(line, M + indent, y); y += size * k * 0.45; }
  };
  const bullets = (text: string, size = 9.5) => {
    for (const raw of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
      const isBullet = /^[•\-*]\s*/.test(raw);
      const line = raw.replace(/^[•\-*]\s*/, '');
      if (isBullet) {
        doc.setFont('helvetica', 'normal'); doc.setFontSize(size * k); doc.setTextColor(40, 40, 40);
        need(5); doc.text('•', M + 1, y);
        para(line, size, [40, 40, 40], 4.5);
      } else para(line, size);
    }
  };
  const heading = (t: string) => {
    y += compact ? 1.8 : 3; need(10);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5 * k); doc.setTextColor(200, 110, 0);
    doc.text(t.toUpperCase(), M, y); y += 1.6;
    doc.setDrawColor(220, 220, 220); doc.line(M, y, W - M, y); y += compact ? 4 : 5;
  };

  doc.setFont('helvetica', 'bold'); doc.setFontSize(20 * k); doc.setTextColor(20, 20, 20);
  const nameLine = [r.name || 'Your name', String(r.credentials || '').trim()].filter(Boolean).join(', ');
  for (const line of doc.splitTextToSize(nameLine, W - 2 * M)) { doc.text(line, M, y); y += compact ? 6 : 7; }
  const sub = [r.headline, [r.city, r.state].filter(Boolean).join(', ')].filter(Boolean).join('  ·  ');
  if (sub) para(sub, 11, [80, 80, 80]);
  const contact = [r.email, r.phone].filter(Boolean).join('  ·  ');
  if (contact) para(contact, 9.5, [100, 100, 100]);
  const links = String(r.links || '').split('\n').map((x) => x.trim()).filter(Boolean);
  if (links.length) para(links.join('  ·  '), 9.5, [100, 100, 100]);

  if (r.summary) { heading('Summary'); para(r.summary); }
  if (r.licenses.length) { heading('Licenses'); para(r.licenses.map(licenseLine).join('  ·  ')); }
  if (r.experience.length) {
    heading('Experience');
    for (const j of r.experience) {
      need(12);
      const dates = [j.start, j.end || 'Present'].filter(Boolean).join(' – ');
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9 * k); doc.setTextColor(110, 110, 110);
      const datesW = doc.getTextWidth(dates);
      doc.text(dates, W - M, y, { align: 'right' });
      // The title wraps in the space left of the dates instead of running into them.
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5 * k); doc.setTextColor(20, 20, 20);
      const titleLines: string[] = doc.splitTextToSize(`${j.title}${j.company ? ` — ${j.company}` : ''}`, W - 2 * M - datesW - 4);
      titleLines.forEach((line, i) => { if (i) { y += 4.6 * k; need(5); } doc.text(line, M, y); });
      y += 4.6 * k;
      if (j.location) para(j.location, 9, [110, 110, 110]);
      if (j.details) bullets(j.details);
      y += compact ? 1 : 2;
    }
  }
  const lists: [string, string][] = [['Skills', r.skills], ['Equipment', r.equipment], ['Software', r.software], ['Certifications', r.certifications]];
  if (compact) {
    // One block, one line per list.
    const filled = lists.filter(([, v]) => v);
    if (filled.length) {
      heading('Skills & tools');
      for (const [t, v] of filled) para(`${t}: ${splitList(v).join(', ')}`, 9.5);
    }
  } else {
    for (const [t, v] of lists) if (v) { heading(t); para(splitList(v).join('  ·  ')); }
  }
  if (r.education.length) {
    heading('Education');
    for (const e of r.education) para([e.degree, e.school, e.year].filter(Boolean).join('  ·  '));
  }
  const projects = (r.projects || []).filter((p) => p.name);
  if (projects.length) {
    heading('Key projects');
    for (const p of projects) para([p.name, p.client, p.type, p.size].filter(Boolean).join('  ·  '));
  }
  const pubs = String(r.publications || '').split('\n').map((x) => x.trim()).filter(Boolean);
  if (pubs.length) {
    heading('Publications');
    for (const p of pubs) para(p);
  }
  return doc;
}

export const resumePageCount = (r: ResumeBody, layout?: ResumeLayout) => resumeToPdf(r, layout).getNumberOfPages();

export const resumeFileName = (r: ResumeBody, suffix = '') => `${(r.name || 'resume').replace(/[^a-z0-9]+/gi, '_')}${suffix ? `_${suffix.replace(/[^a-z0-9]+/gi, '_').slice(0, 40)}` : ''}_Resume.pdf`;

export function resumeToFile(r: ResumeBody, suffix = ''): File {
  const blob = resumeToPdf(r).output('blob');
  return new File([blob], resumeFileName(r, suffix), { type: 'application/pdf' });
}
