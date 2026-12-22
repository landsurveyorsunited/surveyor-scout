/**
 * Pull plain text out of an uploaded résumé, in the browser. The text (not the file) is what
 * goes to the server's AI for reading, and nothing is saved until the user reviews it.
 */
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs';
const PDFJS_WORKER = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
const JSZIP = 'https://esm.sh/jszip@3.10.1';

async function pdfText(file: File): Promise<string> {
  const pdfjs: any = await import(/* @vite-ignore */ PDFJS);
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= Math.min(doc.numPages, 6); i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    let line = '';
    const lines: string[] = [];
    for (const item of content.items as any[]) {
      line += item.str;
      if (item.hasEOL) { lines.push(line); line = ''; } else if (item.str && !item.str.endsWith(' ')) line += ' ';
    }
    if (line) lines.push(line);
    pages.push(lines.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n'));
  }
  return pages.join('\n\n');
}

async function docxText(file: File): Promise<string> {
  const mod: any = await import(/* @vite-ignore */ JSZIP);
  const JSZip = mod.default || mod;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const xml: string | undefined = await zip.file('word/document.xml')?.async('string');
  if (!xml) throw new Error('This Word file could not be read.');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const out: string[] = [];
  for (const p of Array.from(doc.getElementsByTagNameNS(W, 'p'))) {
    let text = '';
    const walk = (n: Element) => {
      for (const c of Array.from(n.children)) {
        if (c.localName === 't') text += c.textContent || '';
        else if (c.localName === 'tab') text += ' ';
        else if (c.localName === 'br') text += '\n';
        else walk(c);
      }
    };
    walk(p);
    const bullet = p.getElementsByTagNameNS(W, 'numPr').length ? '• ' : '';
    if (text.trim()) out.push(bullet + text.trim());
  }
  return out.join('\n');
}

export async function extractResumeText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (file.size > 5 * 1024 * 1024) throw new Error('That file is over 5 MB. Try a smaller export, or paste the text.');
  let text = '';
  if (name.endsWith('.pdf') || file.type === 'application/pdf') text = await pdfText(file);
  else if (name.endsWith('.docx')) text = await docxText(file);
  else if (name.endsWith('.doc')) throw new Error('Older .doc files can\'t be read here. Save it as PDF or .docx, or paste the text.');
  else if (name.endsWith('.txt') || file.type.startsWith('text/')) text = await file.text();
  else throw new Error('Choose a PDF, Word (.docx) or text file.');
  text = text.replace(/\n{3,}/g, '\n\n').trim();
  if (text.length < 40) throw new Error('No text was found in that file (it may be a scanned image). Paste the text instead.');
  return text;
}
