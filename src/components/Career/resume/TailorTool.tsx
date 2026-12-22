import React, { useEffect, useMemo, useState } from 'react';
import { JobWithCompanyInfo } from '../../../types.ts';
import { ResumeData, ResumeBody, TailoredVersion, newId, resumeToText, resumeToPdf, resumeFileName, splitList, joinList, hasResume, versionResume } from '../../../utils/resume.ts';
import { resumeAi, jobToText } from '../../../services/resumeAi.ts';
import { Card, inputCls, btnPrimary } from '../Page.tsx';
import { SparkleIcon, EyeIcon, ArrowDownTrayIcon, TrashIcon } from '../../icons.tsx';

/** Put the job's keywords first in each list (only ones the résumé already has). */
function reorder(list: string, keywords: string[]): string {
  const items = splitList(list);
  const kw = keywords.map((k) => k.toLowerCase());
  const score = (s: string) => { const i = kw.findIndex((k) => s.toLowerCase().includes(k) || k.includes(s.toLowerCase())); return i < 0 ? 999 : i; };
  return joinList([...items].sort((a, b) => score(a) - score(b)));
}

/** Tailoring makes a named copy of the résumé for one job; applying to that job attaches it by default. */
export const TailorTool: React.FC<{
  resume: ResumeData; jobs: JobWithCompanyInfo[]; initialJobId?: string | null; previewId: string | null;
  onSaveVersion: (v: TailoredVersion) => void; onUpdateVersion: (id: string, patch: Partial<TailoredVersion>) => void;
  onDeleteVersion: (id: string) => void; onPreview: (id: string | null) => void;
}> = ({ resume, jobs, initialJobId, previewId, onSaveVersion, onUpdateVersion, onDeleteVersion, onPreview }) => {
  const [jobId, setJobId] = useState(initialJobId || '');
  const [pasted, setPasted] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const job = useMemo(() => jobs.find((j) => j.id === jobId), [jobs, jobId]);
  const appliable = useMemo(() => jobs.filter((j) => !j.imported).slice(0, 300), [jobs]);

  useEffect(() => { if (initialJobId) setJobId(initialJobId); }, [initialJobId]);

  const run = async () => {
    const jobText = job ? jobToText(job) : pasted.trim();
    if (!jobText) { setError('Pick a job or paste a job description.'); return; }
    setBusy(true); setError('');
    try {
      const { tailored: _t, ...body } = resume;
      const out = await resumeAi.tailor(resumeToText(body).slice(0, 5000), jobText.slice(0, 3000),
        body.experience.slice(0, 8).map((e) => ({ id: e.id, title: `${e.title}${e.company ? ` — ${e.company}` : ''}`, details: e.details })));
      const details = new Map(out.experience.map((e) => [e.id, e.details]));
      const copy: ResumeBody = {
        ...body,
        summary: out.summary || body.summary,
        experience: body.experience.map((e) => (details.has(e.id) ? { ...e, details: details.get(e.id)! } : e)),
        skills: reorder(body.skills, out.keywords), software: reorder(body.software, out.keywords), equipment: reorder(body.equipment, out.keywords),
      };
      const title = job?.title || 'Pasted job';
      const v: TailoredVersion = {
        id: newId(), name: job ? `${job.title} — ${job.companyName}` : 'Tailored version', jobId: job?.id, jobTitle: title, company: job?.companyName || '',
        createdAt: Date.now(), resume: copy, missing: out.missing, text: [out.summary, out.keywords.length ? `Keywords: ${out.keywords.join(', ')}` : ''].filter(Boolean).join('\n\n'),
      };
      onSaveVersion(v);
      onPreview(v.id);
    } catch (e: any) {
      setError(e?.message || 'Tailoring failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Tailored versions">
      <div className="space-y-2">
        <select className={inputCls} value={jobId} onChange={(e) => setJobId(e.target.value)}>
          <option value="">Paste a description instead…</option>
          {appliable.map((j) => <option key={j.id} value={j.id}>{j.title} — {j.companyName}</option>)}
        </select>
        {!jobId && <textarea className={inputCls} rows={4} placeholder="Paste the job description" value={pasted} onChange={(e) => setPasted(e.target.value)} />}
        <button className={btnPrimary} onClick={run} disabled={busy || !hasResume(resume)}>
          <SparkleIcon className="w-4 h-4" /> {busy ? 'Tailoring…' : 'Make a tailored version'}
        </button>
        {!hasResume(resume) && <p className="text-xs text-gray-400">Add your name and a summary, skills or experience first.</p>}
        {error && <p className="text-sm text-red-400">{error}</p>}
      </div>
      {resume.tailored.length > 0 && (
        <div className="mt-4 space-y-2">
          {resume.tailored.map((t) => {
            const body = versionResume(resume, t);
            const active = previewId === t.id;
            return (
              <div key={t.id} className={`bg-gray-900 border rounded-xl p-3 ${active ? 'border-brand-accent' : 'border-gray-800'}`}>
                <div className="flex items-center gap-2">
                  <input className="flex-1 min-w-0 bg-transparent text-sm font-bold text-white outline-none focus:border-b focus:border-brand-accent" aria-label="Version name"
                    value={t.name ?? `${t.jobTitle}${t.company ? ` — ${t.company}` : ''}`} onChange={(e) => onUpdateVersion(t.id, { name: e.target.value.slice(0, 80) })} />
                  {t.resume && <>
                    <button aria-label="Preview" title="Preview" className={`p-1 ${active ? 'text-brand-accent' : 'text-gray-400 hover:text-white'}`} onClick={() => onPreview(active ? null : t.id)}><EyeIcon className="w-4 h-4" /></button>
                    <button aria-label="Download PDF" title="Download PDF" className="p-1 text-gray-400 hover:text-white" onClick={() => resumeToPdf(body, resume.layout).save(resumeFileName(body, t.company || t.jobTitle))}><ArrowDownTrayIcon className="w-4 h-4" /></button>
                  </>}
                  <button aria-label="Delete version" title="Delete" className="p-1 text-gray-400 hover:text-red-300" onClick={() => { if (active) onPreview(null); onDeleteVersion(t.id); }}><TrashIcon className="w-4 h-4" /></button>
                </div>
                {t.jobId && <p className="text-xs text-gray-400 mt-0.5">Attached by default when you apply to this job</p>}
                {!t.resume && <p className="text-xs text-gray-300 whitespace-pre-wrap mt-1">{t.text}</p>}
                {t.missing && t.missing.length > 0 && (
                  <p className="text-xs text-amber-300/90 mt-1.5">The job also asks for: {t.missing.join(', ')}. Add them to your résumé only if you have them.</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
};
