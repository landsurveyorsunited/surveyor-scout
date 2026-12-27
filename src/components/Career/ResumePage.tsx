import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { takeHandoff } from '../marvin/handoff.ts';
import { JobWithCompanyInfo, User } from '../../types.ts';
import { useResume } from '../../hooks/useResume.ts';
import { useToast } from '../../hooks/useToast.ts';
import {
  ResumeData, ResumeBody, ResumeJob, ResumeSchool, ResumeLicense, ResumeProject, newId, resumeToPdf, resumeFileName,
  versionResume, visibilityOf, Audience, Visibility, ProfileSection, PROFILE_SECTIONS, AUDIENCE_LABEL,
} from '../../utils/resume.ts';
import { profileGaps } from '../../utils/profileCompleteness.ts';
import { profileShareLink } from '../../utils/scoutRoutes.ts';
import { Link } from 'react-router-dom';
import { SKILL_CHIPS, EQUIPMENT_CHIPS, SOFTWARE_CHIPS, CERT_CHIPS } from '../../utils/surveyingTerms.ts';
import { ChipField } from './resume/ChipField.tsx';
import { LicensesEditor } from './resume/LicensesEditor.tsx';
import { BulletHelper } from './resume/BulletHelper.tsx';
import { ImportPanel } from './resume/ImportPanel.tsx';
import { TailorTool } from './resume/TailorTool.tsx';
import { US_STATES } from '../../utils/usStates.ts';
import { ACADEMY_HOME, ACADEMY_NOTICE, readResumePrefill, rememberAcademy, resumeSuggestions } from '../../utils/academy.js';
import { Page, Card, SignInGate, inputCls, btnPrimary, btnGhost } from './Page.tsx';
import { ArrowDownTrayIcon, PlusIcon, TrashIcon, EyeIcon, MarvinIcon } from '../icons.tsx';
import { ResumeSheet, TemplateGallery, TemplatePreview, AdaptControls, usePageCount, useTemplateFonts } from './ResumeTemplates.tsx';
import { templateData, renderResume, printResume, templateById, hasTemplateContent, sampleData } from '../../utils/resumeTemplates.ts';
import { useDialog } from '../../hooks/useDialog.ts';
import { openMarvin } from '../marvin/context.ts';
import { settingsService } from '../../services/settingsService.ts';

interface Props {
  user: User | null;
  isLoading: boolean;
  onSignIn: () => void;
  onUserUpdate: (data: Partial<User>) => Promise<User | undefined>;
  jobs: JobWithCompanyInfo[];
  /** Job id from ?tailor= — preselects it in the tailoring tool. */
  tailorJobId?: string | null;
  /** The route's query string; Survey Academy links carry suggested details. */
  search?: string;
}

const Field: React.FC<{ label: React.ReactNode; children: React.ReactNode; className?: string }> = ({ label, children, className = '' }) => (
  <label className={`block ${className}`}>
    <span className="block text-xs font-semibold text-gray-400 mb-1">{label}</span>
    {children}
  </label>
);

export const ResumePage: React.FC<Props> = (props) => (
  <SignInGate user={props.user} loading={props.isLoading} title="Your resume" reason="Sign in to build a resume that follows you across devices, export it as a PDF and attach it to applications." onSignIn={props.onSignIn}>
    <ResumeEditor {...props} user={props.user!} />
  </SignInGate>
);

const ResumeEditor: React.FC<Props & { user: User }> = ({ user, onUserUpdate, jobs, tailorJobId, search = '' }) => {
  const [resume, setResume] = useResume();
  const [showPreview, setShowPreview] = useState(false);
  const [importing, setImporting] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);

  // First visit: start from what the profile already knows.
  useEffect(() => {
    if (resume.name) return;
    setResume((r) => ({ ...r, name: user.name || '', email: user.email || '', phone: user.phone || '', city: user.city || '', state: user.state || '',
      experienceYears: user.experienceYears ? String(user.experienceYears) : r.experienceYears }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id]);

  const set = <K extends keyof ResumeData>(k: K, v: ResumeData[K]) => setResume((r) => ({ ...r, [k]: v }));
  // "Add to résumé" in Marvin: his summary replaces this one, once.
  const [marvinNote, setMarvinNote] = useState(false);
  const prevSummary = useRef<string | null>(null);
  useEffect(() => {
    const h = takeHandoff('resume_summary');
    if (h?.text) { setResume((r) => { if (prevSummary.current === null) prevSummary.current = r.summary || ''; return { ...r, summary: h.text.slice(0, 4000) }; }); setMarvinNote(true); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const setJob = (id: string, patch: Partial<ResumeJob>) => setResume((r) => ({ ...r, experience: r.experience.map((j) => (j.id === id ? { ...j, ...patch } : j)) }));
  const setProject = (id: string, patch: Partial<ResumeProject>) => setResume((r) => ({ ...r, projects: (r.projects || []).map((p) => (p.id === id ? { ...p, ...patch } : p)) }));
  const setSchool = (id: string, patch: Partial<ResumeSchool>) => setResume((r) => ({ ...r, education: r.education.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));

  const vis = visibilityOf(resume, !!user.talent?.visible);
  const setVis = (k: ProfileSection, a: Audience) => set('visibility', { ...vis, [k]: a });
  const aud = (k: ProfileSection, label: string) => <AudienceSelect label={label} value={vis[k]} noPublic={k === 'contact'} onChange={(a) => setVis(k, a)} />;

  const previewVersion = resume.tailored.find((t) => t.id === previewId && t.resume);
  const previewBody: ResumeBody = previewVersion ? versionResume(resume, previewVersion) : resume;
  const layout = resume.layout || 'classic';

  // The designed template, drawn from what's typed (a moment after typing stops).
  useTemplateFonts();
  const deferred = useDeferredValue(previewBody);
  const template = templateById(resume.template).id;
  const designHtml = useMemo(() => renderResume(template, templateData(deferred), resume.theme), [template, deferred, resume.theme]);
  const [pages, setDesignHeight] = usePageCount();
  const [gallery, setGallery] = useState(false);
  const [adapt, setAdapt] = useState(false);

  const download = () => resumeToPdf(previewBody, layout).save(resumeFileName(previewBody, previewVersion ? previewVersion.company || previewVersion.jobTitle : ''));
  const vr: any = user.verificationRequest;
  const isVerified = (l: ResumeLicense) => !!user.isVerified && !!vr?.details && String(vr.details.state || '').toUpperCase() === l.state
    && (!l.number || !vr.details.licenseNumber || String(vr.details.licenseNumber).replace(/\W/g, '').toLowerCase() === l.number.replace(/\W/g, '').toLowerCase());

  return (
    <Page
      wide
      title="Resume"
      actions={
        <>
          <button className={btnGhost} onClick={() => setImporting((v) => !v)}>Import</button>
          <button className={`${btnGhost} lg:hidden`} onClick={() => setShowPreview((s) => !s)}><EyeIcon className="w-4 h-4" />{showPreview ? 'Edit' : 'Preview'}</button>
          {settingsService.isMarvinEnabled() && <button className={btnGhost} onClick={() => openMarvin({ kind: 'resume', label: 'Your résumé' })}><MarvinIcon className="w-4 h-4 text-amber-300" /> Match jobs</button>}
          <PlainPdfMenu layout={layout} onLayout={(l) => set('layout', l)} onDownload={download} disabled={!resume.name} />
          <button className={btnPrimary} onClick={() => printResume(designHtml, previewBody.name)} disabled={!resume.name}><ArrowDownTrayIcon className="w-4 h-4" /> PDF</button>
        </>
      }
    >
      {pages > 1 && (
        <p className="mb-4 text-sm text-amber-200 bg-amber-950/40 border border-amber-700/50 rounded-xl px-3 py-2" role="status">
          {previewVersion ? 'This version' : 'Your résumé'} runs to {pages} pages. {resume.theme?.dense ? 'Trim' : 'Try Condensed under Adapt, or trim'} older roles and bullets to fit one page.
        </p>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <div className={`space-y-4 ${showPreview ? 'hidden lg:block' : ''}`}>
          {marvinNote && <p role="status" className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-sm text-amber-100">Summary added from Marvin. Check it before you use it.
            {prevSummary.current !== null && <button type="button" className="ml-2 font-bold underline hover:text-white"
              onClick={() => { const old = prevSummary.current || ''; setResume((r) => ({ ...r, summary: old })); prevSummary.current = null; setMarvinNote(false); }}>Undo</button>}</p>}
          <AcademySuggestions search={search} resume={resume} onApply={(patch) => setResume((r) => ({ ...r, ...resumeSuggestions(r, patch) }))} />
          {importing && <ImportPanel resume={resume} onApply={(r) => setResume(r)} onClose={() => setImporting(false)} />}

          <ProfileSettings user={user} resume={resume} vis={vis} onVis={(v) => set('visibility', v)} onChange={set} />

          <Card title="Basics" right={aud('basics', 'your headline and location')}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Full name"><input className={inputCls} value={resume.name} onChange={(e) => set('name', e.target.value)} /></Field>
              <Field label="Credentials after your name"><input className={inputCls} value={resume.credentials || ''} placeholder="PLS, CFedS" onChange={(e) => set('credentials', e.target.value)} /></Field>
              <Field label="Headline"><input className={inputCls} value={resume.headline} placeholder="Licensed PLS · Party Chief" onChange={(e) => set('headline', e.target.value)} /></Field>
              <Field label={<span className="flex items-center justify-between gap-2">Email {aud('contact', 'your email and phone')}</span>}><input className={inputCls} type="email" autoComplete="email" value={resume.email} onChange={(e) => set('email', e.target.value)} /></Field>
              <Field label="Phone"><input className={inputCls} type="tel" inputMode="tel" autoComplete="tel" value={resume.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
              <Field label="City"><input className={inputCls} value={resume.city} onChange={(e) => set('city', e.target.value)} /></Field>
              <Field label="State">
                <select className={inputCls} value={resume.state} onChange={(e) => set('state', e.target.value)}>
                  <option value="">—</option>
                  {US_STATES.map((s) => <option key={s.abbr} value={s.abbr}>{s.name}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Links (website, LinkedIn, ORCID — one per line)" className="mt-3">
              <textarea className={inputCls} rows={2} value={resume.links || ''} placeholder="linkedin.com/in/yourname" onChange={(e) => set('links', e.target.value)} />
            </Field>
            <Field label={<span className="flex items-center justify-between gap-2">Summary {aud('summary', 'your summary')}</span>} className="mt-3">
              <textarea className={inputCls} rows={4} value={resume.summary} placeholder="Two or three sentences about your surveying background and what you're great at." onChange={(e) => set('summary', e.target.value)} />
            </Field>
          </Card>

          <Card title="Experience" right={<div className="flex items-center gap-3">{aud('experience', 'your experience')}<button className="text-xs font-bold text-brand-accent flex items-center gap-1" onClick={() => set('experience', [...resume.experience, { id: newId(), title: '', company: '', location: '', start: '', end: '', details: '' }])}><PlusIcon className="w-4 h-4" /> Add</button></div>}>
            {resume.experience.length === 0 && <p className="text-sm text-gray-400">No positions yet.</p>}
            <div className="space-y-4">
              {resume.experience.map((j) => (
                <div key={j.id} className="border border-gray-800 rounded-xl p-3 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input className={inputCls} placeholder="Title" value={j.title} onChange={(e) => setJob(j.id, { title: e.target.value })} />
                    <input className={inputCls} placeholder="Company" value={j.company} onChange={(e) => setJob(j.id, { company: e.target.value })} />
                    <input className={inputCls} placeholder="Location" value={j.location} onChange={(e) => setJob(j.id, { location: e.target.value })} />
                    <div className="flex gap-2">
                      <input className={inputCls} placeholder="Start (2019)" value={j.start} onChange={(e) => setJob(j.id, { start: e.target.value })} />
                      <input className={inputCls} placeholder="End (Present)" value={j.end} onChange={(e) => setJob(j.id, { end: e.target.value })} />
                    </div>
                  </div>
                  <textarea className={inputCls} rows={4} placeholder="• One bullet per line: crews led, survey types, equipment, results" value={j.details} onChange={(e) => setJob(j.id, { details: e.target.value })} />
                  <div className="flex items-center justify-between gap-3">
                    <BulletHelper job={j} onAdd={(lines) => setJob(j.id, { details: [j.details.trim(), ...lines.map((l) => `• ${l}`)].filter(Boolean).join('\n') })} />
                    <button className="text-xs text-red-300 hover:text-red-200 flex items-center gap-1" onClick={() => set('experience', resume.experience.filter((x) => x.id !== j.id))}><TrashIcon className="w-3.5 h-3.5" /> Remove</button>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card title="Skills & credentials" right={aud('skills', 'your skills, equipment and software')}>
            <div className="space-y-4">
              <LicensesEditor licenses={resume.licenses} verified={isVerified} audience={aud('licenses', 'your licenses')} onChange={(l) => set('licenses', l)} />
              <ChipField label="Skills" value={resume.skills} suggestions={SKILL_CHIPS} onChange={(v) => set('skills', v)} />
              <ChipField label="Equipment" value={resume.equipment} suggestions={EQUIPMENT_CHIPS} onChange={(v) => set('equipment', v)} />
              <ChipField label="Software" value={resume.software} suggestions={SOFTWARE_CHIPS} onChange={(v) => set('software', v)} />
              <ChipField label="Certifications" value={resume.certifications} suggestions={CERT_CHIPS} onChange={(v) => set('certifications', v)} />
            </div>
          </Card>

          <Card title="Education" right={<div className="flex items-center gap-3">{aud('education', 'your education')}<button className="text-xs font-bold text-brand-accent flex items-center gap-1" onClick={() => set('education', [...resume.education, { id: newId(), school: '', degree: '', year: '' }])}><PlusIcon className="w-4 h-4" /> Add</button></div>}>
            {resume.education.length === 0 && <p className="text-sm text-gray-400">No education added.</p>}
            <div className="space-y-2">
              {resume.education.map((e) => (
                <div key={e.id} className="flex flex-col sm:flex-row gap-2">
                  <input className={inputCls} placeholder="Degree" value={e.degree} onChange={(ev) => setSchool(e.id, { degree: ev.target.value })} />
                  <input className={inputCls} placeholder="School" value={e.school} onChange={(ev) => setSchool(e.id, { school: ev.target.value })} />
                  <input className={`${inputCls} sm:w-24`} placeholder="Year" value={e.year} onChange={(ev) => setSchool(e.id, { year: ev.target.value })} />
                  <input className={inputCls} placeholder="Note (thesis, honors)" value={e.note || ''} onChange={(ev) => setSchool(e.id, { note: ev.target.value })} />
                  <button aria-label="Remove" className="text-red-300 hover:text-red-200 px-2" onClick={() => set('education', resume.education.filter((x) => x.id !== e.id))}><TrashIcon className="w-4 h-4" /></button>
                </div>
              ))}
            </div>
          </Card>

          <Card title="Projects & publications" right={<button className="text-xs font-bold text-brand-accent flex items-center gap-1" onClick={() => set('projects', [...(resume.projects || []), { id: newId(), name: '', client: '', type: '', size: '' }])}><PlusIcon className="w-4 h-4" /> Add project</button>}>
            <p className="text-xs text-gray-400 mb-2">Shown to the same people as your experience.</p>
            <div className="space-y-2">
              {(resume.projects || []).map((pr) => (
                <div key={pr.id} className="grid grid-cols-2 sm:grid-cols-[2fr_2fr_1.5fr_1fr_auto] gap-2">
                  <input className={inputCls} placeholder="Project" value={pr.name} onChange={(e) => setProject(pr.id, { name: e.target.value })} />
                  <input className={inputCls} placeholder="Client" value={pr.client} onChange={(e) => setProject(pr.id, { client: e.target.value })} />
                  <input className={inputCls} placeholder="Type (ALTA, UAS LiDAR)" value={pr.type} onChange={(e) => setProject(pr.id, { type: e.target.value })} />
                  <input className={inputCls} placeholder="Size" value={pr.size} onChange={(e) => setProject(pr.id, { size: e.target.value })} />
                  <button aria-label="Remove project" className="text-red-300 hover:text-red-200 px-2" onClick={() => set('projects', (resume.projects || []).filter((x) => x.id !== pr.id))}><TrashIcon className="w-4 h-4" /></button>
                </div>
              ))}
            </div>
            <Field label="Publications (one per line)" className="mt-3">
              <textarea className={inputCls} rows={3} value={resume.publications || ''} onChange={(e) => set('publications', e.target.value)} />
            </Field>
          </Card>

          <TailorTool resume={resume} jobs={jobs} initialJobId={tailorJobId} previewId={previewId} onPreview={setPreviewId}
            onSaveVersion={(v) => setResume((r) => ({ ...r, tailored: [v, ...r.tailored].slice(0, 10) }))}
            onUpdateVersion={(id, patch) => setResume((r) => ({ ...r, tailored: r.tailored.map((t) => (t.id === id ? { ...t, ...patch } : t)) }))}
            onDeleteVersion={(id) => setResume((r) => ({ ...r, tailored: r.tailored.filter((t) => t.id !== id) }))} />
        </div>

        <div className={`lg:sticky lg:top-4 space-y-2 ${showPreview ? '' : 'hidden lg:block'}`}>
          {previewVersion && (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-gray-300">Previewing <b className="text-white">{previewVersion.name || previewVersion.jobTitle}</b></span>
              <button className="font-bold text-brand-accent" onClick={() => setPreviewId(null)}>Show main résumé</button>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-gray-300">Template: <b className="text-white">{templateById(template).name}</b></p>
            <div className="flex gap-2">
              <button className={btnGhost} aria-expanded={adapt} onClick={() => setAdapt((v) => !v)}>Adapt</button>
              <button className={btnGhost} onClick={() => setGallery(true)}>Change template</button>
            </div>
          </div>
          {adapt && <div className="rounded-xl border border-gray-800 bg-gray-900/60 p-3"><AdaptControls template={template} theme={resume.theme || {}} onChange={(t) => set('theme', t)} /></div>}
          <div className="rounded-lg overflow-hidden shadow-xl"><ResumeSheet html={designHtml} onHeight={setDesignHeight} /></div>
        </div>
      </div>
      {gallery && <GalleryDialog body={previewBody} resume={resume} onUse={(id) => setResume((r) => ({ ...r, template: id, theme: { ...r.theme, accent: '' } }))} onClose={() => setGallery(false)} />}
    </Page>
  );
};

/** Pick who sees one section. Contact details can't be public. */
const AudienceSelect: React.FC<{ value: Audience; onChange: (a: Audience) => void; noPublic?: boolean; label: string }> = ({ value, onChange, noPublic, label }) => (
  <select aria-label={`Who can see ${label}`} value={value} onChange={(e) => onChange(e.target.value as Audience)}
    className="bg-gray-900 border border-gray-700 rounded-md px-1.5 py-1 text-xs font-semibold text-gray-300 focus:outline-none focus:border-brand-accent">
    {(['public', 'employers', 'private'] as Audience[]).filter((a) => !(noPublic && a === 'public')).map((a) => <option key={a} value={a}>{AUDIENCE_LABEL[a]}</option>)}
  </select>
);

/** Your résumé is your profile: who sees it, whether you're open to work, and what's still missing. */
const ProfileSettings: React.FC<{ user: User; resume: ResumeData; vis: Visibility; onVis: (v: Visibility) => void; onChange: <K extends keyof ResumeData>(k: K, v: ResumeData[K]) => void }> = ({ user, resume, vis, onVis, onChange }) => {
  const { showToast } = useToast();
  const username = (user as any).username || user.slug;
  const gaps = profileGaps(resume);
  const all = (a: Audience) => onVis(Object.fromEntries(PROFILE_SECTIONS.map((k) => [k, k === 'contact' && a === 'public' ? 'employers' : a])) as Visibility);
  const same = PROFILE_SECTIONS.filter((k) => k !== 'contact').every((k) => vis[k] === vis.basics) ? vis.basics : null;
  const copy = async () => {
    try { await navigator.clipboard.writeText(profileShareLink(username)); showToast('Profile link copied.', 'success'); } catch { /* ignore */ }
  };
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-gray-700 overflow-hidden" role="group" aria-label="Who can see your profile">
          {(['public', 'employers', 'private'] as Audience[]).map((a) => (
            <button key={a} onClick={() => all(a)} aria-pressed={same === a}
              className={`px-3 py-1.5 text-xs font-bold ${same === a ? 'bg-brand-accent text-black' : 'bg-gray-900 text-gray-300 hover:text-white'}`}>{AUDIENCE_LABEL[a]}</button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold text-white cursor-pointer">
          <button role="switch" aria-checked={!!resume.openToWork} onClick={() => onChange('openToWork', !resume.openToWork)}
            className={`relative shrink-0 w-10 h-6 rounded-full transition-colors ${resume.openToWork ? 'bg-emerald-500' : 'bg-gray-700'}`}>
            <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${resume.openToWork ? 'translate-x-4' : ''}`} />
          </button>
          Open to work
        </label>
      </div>
      <p className="text-xs text-gray-400 mt-2">
        {same === 'private' ? 'Only you can see your profile.' : same === 'public' ? 'Anyone with the link can see your profile; firm owners also find you on Talent. Contact details stay with employers.' : same === 'employers' ? 'Firm owners can find you on Talent, open your profile and message you.' : 'Each section below has its own setting.'}
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">
        <input className={inputCls} placeholder="Looking for (e.g. Party Chief, full-time)" value={resume.lookingFor} onChange={(e) => onChange('lookingFor', e.target.value)} />
        <input className={inputCls} inputMode="numeric" placeholder="Years of experience" value={resume.experienceYears} onChange={(e) => onChange('experienceYears', e.target.value.replace(/\D/g, '').slice(0, 2))} />
        <label className="flex items-center gap-2 text-sm text-gray-200 cursor-pointer min-h-[40px]">
          <input type="checkbox" className="accent-brand-accent w-4 h-4" checked={!!resume.willingToRelocate} onChange={(e) => onChange('willingToRelocate', e.target.checked)} />
          Willing to relocate
        </label>
        {resume.willingToRelocate && (
          <input className={inputCls} placeholder="Preferred states (e.g. TX, CO), or leave blank for anywhere" value={resume.preferredStates || ''}
            onChange={(e) => onChange('preferredStates', e.target.value.toUpperCase().replace(/[^A-Z,\s]/g, '').slice(0, 60))} />
        )}
        <label className="flex items-center gap-2 text-sm text-gray-200 cursor-pointer min-h-[40px] sm:col-span-2">
          <input type="checkbox" className="accent-brand-accent w-4 h-4" checked={resume.recruiterContact ?? !!resume.openToWork} onChange={(e) => onChange('recruiterContact', e.target.checked)} />
          Let recruiters contact me
          <span className="text-xs text-gray-400 font-normal">Approved agencies can invite you to jobs. You can block any agency.</span>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3 mt-3 text-xs font-bold">
        <Link to={`/?profile=${encodeURIComponent(username)}`} className="text-brand-accent hover:underline">View my profile</Link>
        <button className="text-gray-300 hover:text-white" onClick={copy}>Copy profile link</button>
      </div>
      {gaps.prompts.length > 0 && (
        <div className="mt-4 pt-3 border-t border-gray-800">
          <div className="flex items-center gap-2">
            <div className="flex-1 h-1.5 rounded-full bg-gray-800 overflow-hidden"><div className="h-full bg-brand-accent" style={{ width: `${Math.round((gaps.done / gaps.total) * 100)}%` }} /></div>
            <span className="text-xs text-gray-400 tabular-nums">{gaps.done}/{gaps.total}</span>
          </div>
          <ul className="mt-2 space-y-1 text-xs text-gray-300">{gaps.prompts.slice(0, 2).map((p) => <li key={p}>→ {p}</li>)}</ul>
        </div>
      )}
    </Card>
  );
};

/** The plain, text-only PDF (best for online application forms), in Classic or Compact. */
const PlainPdfMenu: React.FC<{ layout: 'classic' | 'compact'; onLayout: (l: 'classic' | 'compact') => void; onDownload: () => void; disabled: boolean }> = ({ layout, onLayout, onDownload, disabled }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button className={btnGhost} aria-expanded={open} onClick={() => setOpen((v) => !v)} disabled={disabled}>Plain PDF</button>
      {open && (
        <div className="absolute right-0 top-full mt-1 z-20 w-64 rounded-xl border border-gray-700 bg-gray-900 p-3 space-y-2 shadow-xl">
          <p className="text-xs text-gray-400">Text only, so online application forms read it best.</p>
          <div className="inline-flex rounded-lg border border-gray-700 overflow-hidden" role="group" aria-label="Plain PDF layout">
            {(['classic', 'compact'] as const).map((l) => (
              <button key={l} onClick={() => onLayout(l)} aria-pressed={layout === l}
                className={`px-3 py-1.5 text-xs font-semibold capitalize ${layout === l ? 'bg-gray-700 text-white' : 'bg-gray-800 text-gray-400 hover:text-white'}`}>{l}</button>
            ))}
          </div>
          <button className={`${btnPrimary} w-full`} onClick={() => { onDownload(); setOpen(false); }}><ArrowDownTrayIcon className="w-4 h-4" /> Download</button>
        </div>
      )}
    </div>
  );
};

/** All 9 templates, drawn from this résumé, to pick from. */
const GalleryDialog: React.FC<{ body: ResumeBody; resume: ResumeData; onUse: (id: string) => void; onClose: () => void }> = ({ body, resume, onUse, onClose }) => {
  const ref = useDialog(onClose);
  const [previewing, setPreviewing] = useState<string | null>(null);
  const data = useMemo(() => templateData(body), [body]);
  const own = hasTemplateContent(data) ? data : null;
  const current = templateById(resume.template).id;
  return (
    <div ref={ref} role="dialog" aria-modal="true" aria-label="Résumé templates" className="fixed inset-0 z-[75] bg-black/80 overflow-y-auto" onClick={onClose}>
      <div className="max-w-6xl mx-auto p-4 md:p-8" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2 mb-4">
          <h2 className="text-xl font-black text-white">Templates</h2>
          <button className={btnGhost} onClick={onClose}>Done</button>
        </div>
        {!own && <p className="text-sm text-gray-400 mb-4">These show sample surveyors until you add your experience.</p>}
        <TemplateGallery data={own} theme={resume.theme} current={current} onPreview={setPreviewing}
          onPrint={(id) => printResume(renderResume(id, own || sampleData(id), id === current ? resume.theme : { ...resume.theme, accent: '' }), body.name)}
          onUse={(id) => { onUse(id); onClose(); }} />
      </div>
      {previewing && (
        <TemplatePreview id={previewing} name={body.name} isCurrent={previewing === current}
          html={renderResume(previewing, own || sampleData(previewing), previewing === current ? resume.theme : { ...resume.theme, accent: '' })}
          onUse={() => { onUse(previewing); setPreviewing(null); onClose(); }} onClose={() => setPreviewing(null)} />
      )}
    </div>
  );
};

const SUGGESTION_LABEL: Record<string, string> = { name: 'Full name', state: 'State', headline: 'Headline', certifications: 'Certifications' };
/**
 * Details sent over from Survey Academy, offered only for fields the résumé has left empty.
 * Nothing is written until the person presses "Add to my résumé"; saved values are never replaced.
 */
const AcademySuggestions: React.FC<{ search: string; resume: ResumeData; onApply: (p: NonNullable<ReturnType<typeof readResumePrefill>>) => void }> = ({ search, resume, onApply }) => {
  const [fromAcademy] = useState(() => rememberAcademy(search));
  const prefill = useMemo(() => readResumePrefill(search), [search]);
  const [closed, setClosed] = useState(false);
  const suggestions = resumeSuggestions(resume, prefill) as Record<string, string>;
  const keys = Object.keys(suggestions);
  if (!fromAcademy) return null;
  return (
    <div className="rounded-xl border border-sky-700/50 bg-sky-950/30 p-4 space-y-3" role="region" aria-label="Survey Academy">
      {!closed && keys.length > 0 && (
        <>
          <p className="text-sm text-sky-100">{ACADEMY_NOTICE}</p>
          <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1 text-sm">
            {keys.map((k) => <React.Fragment key={k}><dt className="text-gray-400">{SUGGESTION_LABEL[k]}</dt><dd className="text-white break-words">{suggestions[k]}</dd></React.Fragment>)}
          </dl>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnPrimary} onClick={() => { if (prefill) onApply(prefill); setClosed(true); }}>Add to my résumé</button>
            <button type="button" className={btnGhost} onClick={() => setClosed(true)}>Not now</button>
          </div>
        </>
      )}
      <a className="inline-block text-sm font-bold text-brand-accent underline" href={ACADEMY_HOME}>Back to Survey Academy</a>
    </div>
  );
};
