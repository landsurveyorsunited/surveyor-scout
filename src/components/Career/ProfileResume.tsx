// The "Résumé" side of a member's profile: the owner picks and adapts one of the 9 templates;
// visitors see that template filled with what they're allowed to see, and can print or share it.
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useResume } from '../../hooks/useResume.ts';
import { profileShareLink } from '../../utils/scoutRoutes.ts';
import type { ResumeTheme } from '../../utils/resume.ts';
import {
  templateData, renderResume, printResume, templateById, hasTemplateContent, resumeShareLink, TEMPLATES, sampleData,
} from '../../utils/resumeTemplates.ts';
import { ResumeSheet, TemplateGallery, TemplatePreview, AdaptControls, ShareResume, useTemplateFonts } from './ResumeTemplates.tsx';
import { openMarvin } from '../marvin/context.ts';
import { settingsService } from '../../services/settingsService.ts';
import { Card, btnGhost, btnPrimary } from './Page.tsx';
import { ArrowDownTrayIcon, MarvinIcon } from '../icons.tsx';

const TIPS = [
  <>Put license numbers and states up top: <b>PLS #12345 (CA)</b>.</>,
  'List software and equipment by name, not with rating dots or bars.',
  'Call out FAA Part 107 and OSHA. Crew chiefs screen for them.',
  'Quantify: surveys per year, acres, miles, crew size, turnaround time.',
  'Keep one clear reading order so applicant-tracking software can parse it.',
  'Tailor the summary for each application.',
];

/** Owner view: all 9 templates drawn from their own résumé. */
export const ResumeStudio: React.FC<{ username: string }> = ({ username }) => {
  useTemplateFonts();
  const [resume, setResume] = useResume();
  const [previewing, setPreviewing] = useState<string | null>(null);
  const { tailored: _t, ...body } = resume;
  const data = useMemo(() => templateData(body), [resume]); // eslint-disable-line react-hooks/exhaustive-deps
  const own = hasTemplateContent(data) ? data : null;
  const current = templateById(resume.template).id;
  const theme: ResumeTheme = resume.theme || {};
  const themeOf = (id: string) => (id === current ? theme : { ...theme, accent: '' });
  const use = (id: string) => setResume((r) => ({ ...r, template: id, theme: { ...r.theme, accent: '' } }));
  const htmlOf = (id: string) => renderResume(id, own || sampleData(id), themeOf(id));

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-gray-300">Your profile shows <b className="text-white">{templateById(current).name}</b></p>
            <p className="text-xs text-gray-400 mt-0.5">Visitors see only the sections you've opened to them. Contact details are never public.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/resume" className={btnGhost}>Edit details</Link>
            {settingsService.isMarvinEnabled() && <button className={btnGhost} onClick={() => openMarvin({ kind: 'resume', label: 'Your résumé' })}><MarvinIcon className="w-4 h-4 text-amber-300" /> Match jobs</button>}
            <button className={btnPrimary} onClick={() => printResume(htmlOf(current), resume.name)} disabled={!own}><ArrowDownTrayIcon className="w-4 h-4" /> PDF</button>
          </div>
        </div>
        <div className="mt-4 pt-4 border-t border-gray-800 grid gap-4 md:grid-cols-2">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">Adapt</h3>
            <AdaptControls template={current} theme={theme} onChange={(t) => setResume((r) => ({ ...r, theme: t }))} />
          </div>
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">Share</h3>
            <ShareResume link={resumeShareLink(profileShareLink(username), current)} username={username} template={current} name={resume.name} />
          </div>
        </div>
      </Card>

      {!own && (
        <p className="text-sm text-gray-300">These show sample surveyors until you <Link to="/resume" className="text-brand-accent font-bold">add your experience</Link>.</p>
      )}
      <TemplateGallery data={own} theme={theme} current={current} onPreview={setPreviewing} onPrint={(id) => printResume(htmlOf(id), resume.name)} onUse={use} />

      <Card title="Résumé tips for surveyors">
        <ul className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2 text-sm text-gray-200">
          {TIPS.map((t, i) => <li key={i} className="flex gap-2"><span className="text-brand-accent">•</span><span>{t}</span></li>)}
        </ul>
      </Card>

      {previewing && (
        <TemplatePreview id={previewing} name={resume.name} html={htmlOf(previewing)} isCurrent={previewing === current}
          onUse={() => use(previewing)} onClose={() => setPreviewing(null)} />
      )}
    </div>
  );
};

/** Visitor view: the owner's chosen template (or the one in the link), with what this visitor may see. */
export const ResumeDocument: React.FC<{ profile: any; template?: string | null; showShare?: boolean }> = ({ profile: p, template, showShare = true }) => {
  useTemplateFonts();
  const id = TEMPLATES.some((t) => t.id === template) ? template! : templateById(p.template).id;
  const theme: ResumeTheme = id === p.template ? (p.theme || {}) : { ...(p.theme || {}), accent: '' };
  const data = useMemo(() => templateData({ ...p, name: p.name }), [p]);
  const html = useMemo(() => renderResume(id, data, theme), [id, data, theme]); // eslint-disable-line react-hooks/exhaustive-deps
  if (p.limited || !hasTemplateContent(data)) {
    return <p className="text-sm text-gray-400">{p.limited ? "This member's résumé is private." : "This member hasn't filled in a résumé yet."}</p>;
  }
  return (
    <div className="space-y-3">
      {showShare && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ShareResume link={resumeShareLink(profileShareLink(p.username), id)} username={p.username} template={id} name={p.name} embeddable={false} />
          <button className={btnPrimary} onClick={() => printResume(html, p.name)}><ArrowDownTrayIcon className="w-4 h-4" /> PDF</button>
        </div>
      )}
      <div className="rounded-lg overflow-hidden shadow-xl"><ResumeSheet html={html} /></div>
    </div>
  );
};
