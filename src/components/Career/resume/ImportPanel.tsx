import React, { useRef, useState } from 'react';
import { ResumeData, newId, joinList, splitList, licenseLabel } from '../../../utils/resume.ts';
import { extractResumeText } from '../../../utils/resumeImport.ts';
import { resumeAi, ImportedResume } from '../../../services/resumeAi.ts';
import { Card, inputCls, btnPrimary, btnGhost } from '../Page.tsx';

type Section = 'basics' | 'summary' | 'licenses' | 'experience' | 'education' | 'lists';
const SECTION_LABEL: Record<Section, string> = {
  basics: 'Name, headline & contact', summary: 'Summary', licenses: 'Licenses', experience: 'Experience',
  education: 'Education', lists: 'Skills, equipment, software & certifications',
};

/** Fold the reviewed parts of an import into the résumé. Existing entries are kept; lists are merged. */
function applyImport(r: ResumeData, imp: ImportedResume, pick: Set<Section>): ResumeData {
  const next = { ...r };
  if (pick.has('basics')) {
    for (const k of ['name', 'headline', 'email', 'phone', 'city', 'state'] as const) if (imp[k]) next[k] = imp[k];
    if (imp.experienceYears) next.experienceYears = imp.experienceYears;
  }
  if (pick.has('summary') && imp.summary) next.summary = imp.summary;
  if (pick.has('licenses')) {
    const have = new Set(r.licenses.map((l) => licenseLabel(l).toLowerCase()));
    next.licenses = [...r.licenses, ...imp.licenses.filter((l) => !have.has(licenseLabel({ ...l, id: '' }).toLowerCase())).map((l) => ({ ...l, id: newId() }))];
  }
  if (pick.has('experience')) {
    const key = (j: { title: string; company: string }) => `${j.title}|${j.company}`.toLowerCase();
    const have = new Set(r.experience.map(key));
    next.experience = [...r.experience, ...imp.experience.filter((j) => !have.has(key(j))).map((j) => ({ ...j, id: newId() }))];
  }
  if (pick.has('education')) {
    const have = new Set(r.education.map((e) => `${e.school}|${e.degree}`.toLowerCase()));
    next.education = [...r.education, ...imp.education.filter((e) => !have.has(`${e.school}|${e.degree}`.toLowerCase())).map((e) => ({ ...e, id: newId() }))];
  }
  if (pick.has('lists')) {
    for (const k of ['skills', 'equipment', 'software', 'certifications'] as const) next[k] = joinList([...splitList(r[k]), ...imp[k]]);
  }
  return next;
}

const sectionsIn = (imp: ImportedResume): Section[] => ([
  (imp.name || imp.headline || imp.email || imp.phone || imp.city) && 'basics',
  imp.summary && 'summary',
  imp.licenses.length && 'licenses',
  imp.experience.length && 'experience',
  imp.education.length && 'education',
  (imp.skills.length || imp.equipment.length || imp.software.length || imp.certifications.length) && 'lists',
].filter(Boolean) as Section[]);

/** Upload a PDF/Word résumé or paste LinkedIn text → AI fills the fields → the user reviews before anything is saved. */
export const ImportPanel: React.FC<{ resume: ResumeData; onApply: (r: ResumeData) => void; onClose: () => void }> = ({ resume, onApply, onClose }) => {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<'' | 'reading' | 'ai'>('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<ImportedResume | null>(null);
  const [pick, setPick] = useState<Set<Section>>(new Set());
  const fileRef = useRef<HTMLInputElement>(null);

  const read = async (source: string) => {
    setBusy('ai'); setError('');
    try {
      const imp = await resumeAi.importText(source);
      const found = sectionsIn(imp);
      if (!found.length) { setError('Nothing résumé-like was found in that text.'); return; }
      setResult(imp);
      setPick(new Set(found));
    } catch (e: any) {
      setError(e?.message || 'Import failed.');
    } finally {
      setBusy('');
    }
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setBusy('reading'); setError('');
    try {
      const t = await extractResumeText(f);
      setText(t);
      await read(t);
    } catch (e: any) {
      setError(e?.message || 'That file could not be read.');
      setBusy('');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const toggle = (s: Section) => setPick((p) => { const n = new Set(p); n.has(s) ? n.delete(s) : n.add(s); return n; });

  if (result) {
    const found = sectionsIn(result);
    return (
      <Card title="Review import">
        <p className="text-xs text-gray-400 mb-3">Choose what to bring in. Nothing changes until you press Add. Existing entries are kept.</p>
        <div className="space-y-2">
          {found.map((s) => (
            <label key={s} className="flex gap-3 items-start bg-gray-900 border border-gray-800 rounded-xl p-3 cursor-pointer">
              <input type="checkbox" className="mt-1 accent-orange-500" checked={pick.has(s)} onChange={() => toggle(s)} />
              <div className="min-w-0 text-sm">
                <p className="font-bold text-white">{SECTION_LABEL[s]}</p>
                <div className="text-xs text-gray-300 mt-0.5 space-y-0.5">
                  {s === 'basics' && <p>{[result.name, result.headline, [result.city, result.state].filter(Boolean).join(', '), result.email, result.phone].filter(Boolean).join(' · ')}</p>}
                  {s === 'summary' && <p className="line-clamp-3">{result.summary}</p>}
                  {s === 'licenses' && <p>{result.licenses.map((l) => [licenseLabel({ ...l, id: '' }), l.number && `#${l.number}`, l.expiry && `exp. ${l.expiry}`].filter(Boolean).join(' ')).join(' · ')}</p>}
                  {s === 'experience' && result.experience.map((j, i) => <p key={i}>{j.title}{j.company && ` — ${j.company}`} <span className="text-gray-400">{[j.start, j.end].filter(Boolean).join(' – ')}</span></p>)}
                  {s === 'education' && result.education.map((e, i) => <p key={i}>{[e.degree, e.school, e.year].filter(Boolean).join(' · ')}</p>)}
                  {s === 'lists' && <p>{[...result.skills, ...result.equipment, ...result.software, ...result.certifications].join(', ')}</p>}
                </div>
              </div>
            </label>
          ))}
        </div>
        <div className="flex gap-2 mt-3">
          <button className={btnPrimary} disabled={!pick.size} onClick={() => { onApply(applyImport(resume, result, pick)); onClose(); }}>Add to my résumé</button>
          <button className={btnGhost} onClick={() => setResult(null)}>Back</button>
        </div>
      </Card>
    );
  }

  return (
    <Card title="Import a résumé" right={<button className="text-xs text-gray-400 hover:text-white" onClick={onClose}>Close</button>}>
      <div className="space-y-2">
        <input ref={fileRef} type="file" accept=".pdf,.docx,.txt" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
        <button className={`${btnGhost} w-full`} disabled={!!busy} onClick={() => fileRef.current?.click()}>
          {busy === 'reading' ? 'Reading file…' : 'Upload PDF or Word (.docx)'}
        </button>
        <textarea className={inputCls} rows={5} value={text} onChange={(e) => setText(e.target.value)}
          placeholder="…or paste your résumé or LinkedIn profile text (open your profile, select all, copy)" />
        <button className={btnPrimary} disabled={!!busy || text.trim().length < 40} onClick={() => read(text)}>
          {busy === 'ai' ? 'Reading…' : 'Fill in my résumé'}
        </button>
        {error && <p className="text-sm text-red-400">{error}</p>}
      </div>
    </Card>
  );
};
