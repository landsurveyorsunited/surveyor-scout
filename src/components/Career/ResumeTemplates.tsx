// The 9 designed résumé templates in the app: scaled pages, the gallery, the full preview,
// quick "Adapt" controls and sharing (link, phone share sheet, embed code).
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useDialog } from '../../hooks/useDialog.ts';
import { useToast } from '../../hooks/useToast.ts';
import type { ResumeTheme } from '../../utils/resume.ts';
import {
  TEMPLATES, LEVELS, ACCENTS, HIDEABLE, PAGE_W, PAGE_H, TemplateData, ResumeTemplate,
  renderResume, printResume, pageCount, pageBreaks, sampleData, templateById, resumeEmbedSnippet,
} from '../../utils/resumeTemplates.ts';
import { btnGhost, btnPrimary } from './Page.tsx';
import { ArrowDownTrayIcon, EyeIcon, XIcon, ShareIcon, CheckIcon, LinkIcon } from '../icons.tsx';

/** One résumé page drawn at full size (816px) and scaled to the box's width. */
export const ResumeSheet: React.FC<{
  html: string;
  /** "page": a fixed one-page window (thumbnails). "full": every page, with print breaks marked. */
  fit?: 'page' | 'full';
  onHeight?: (h: number) => void;
  className?: string;
}> = ({ html, fit = 'full', onHeight, className = '' }) => {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [h, setH] = useState(PAGE_H);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    const measure = () => {
      const page = inner.current?.firstElementChild as HTMLElement | null;
      if (!page) return;
      setH(page.offsetHeight);
      onHeight?.(page.offsetHeight);
    };
    measure();
    // Webfonts can change the height once they arrive.
    let live = true;
    document.fonts?.ready.then(() => live && measure());
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [html, w]);

  const s = w ? w / PAGE_W : 0;
  const shownH = fit === 'page' ? PAGE_H : h;
  return (
    <div ref={box} className={`rt-sheet ${className}`} style={{ height: s ? shownH * s : undefined, aspectRatio: s ? undefined : `${PAGE_W} / ${PAGE_H}` }}>
      <div ref={inner} className="rt-scale" style={{ width: PAGE_W, transform: `scale(${s})`, visibility: s ? 'visible' : 'hidden' }}
        // Templates escape every value they print (helpers.js esc()).
        dangerouslySetInnerHTML={{ __html: html }} />
      {fit === 'full' && s > 0 && pageBreaks(h).map((y, i) => (
        <div key={y} className="rt-break" style={{ top: y * s }}><span>Page {i + 2}</span></div>
      ))}
    </div>
  );
};

const themeFor = (t: ResumeTemplate, current: string | undefined, theme: ResumeTheme): ResumeTheme =>
  // Adapt's colour belongs to the chosen template; other cards show their own colour.
  ({ ...theme, accent: t.id === current ? theme.accent : '' });

/** The 9 templates as cards, each a live thumbnail of `data` (or the sample person when `data` is empty). */
export const TemplateGallery: React.FC<{
  data: TemplateData | null;
  theme?: ResumeTheme;
  current?: string;
  onPreview: (id: string) => void;
  onPrint: (id: string) => void;
  onUse?: (id: string) => void;
}> = ({ data, theme = {}, current, onPreview, onPrint, onUse }) => {
  const [pages, setPages] = useState<Record<string, number>>({});
  return (
    <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
      {TEMPLATES.map((t) => {
        const html = renderResume(t.id, data || sampleData(t.id), themeFor(t, current, theme));
        const isCurrent = current === t.id;
        const accent = (isCurrent && theme.accent) || t.accent;
        return (
          <li key={t.id} className={`rounded-2xl overflow-hidden bg-gray-900 border ${isCurrent ? 'border-2' : 'border-gray-800'}`} style={isCurrent ? { borderColor: accent } : undefined}>
            <button type="button" onClick={() => onPreview(t.id)} aria-label={`Preview ${t.name}`} className="block w-full bg-white">
              <div className="h-56 overflow-hidden pointer-events-none">
                <ResumeSheet html={html} fit="page" onHeight={(h) => setPages((p) => (p[t.id] === pageCount(h) ? p : { ...p, [t.id]: pageCount(h) }))} />
              </div>
            </button>
            <div className="p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-black text-white">{t.name}</h3>
                {isCurrent && <span className="text-xs font-bold px-2 py-0.5 rounded-full text-black" style={{ background: accent }}>On your profile</span>}
              </div>
              <p className="text-sm text-gray-400 mt-0.5">{t.desc}</p>
              <p className="text-xs mt-1"><span className="font-bold" style={{ color: accent }}>{LEVELS[t.level]}</span>
                {(pages[t.id] || 1) > 1 && <span className="text-gray-400"> · {pages[t.id]} pages</span>}</p>
              <div className="flex flex-wrap gap-2 mt-3">
                <button type="button" className={btnGhost} onClick={() => onPreview(t.id)}><EyeIcon className="w-4 h-4" /> Preview</button>
                <button type="button" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-white text-sm font-bold" style={{ background: accent }} onClick={() => onPrint(t.id)}>
                  <ArrowDownTrayIcon className="w-4 h-4" /> PDF
                </button>
                {onUse && !isCurrent && <button type="button" className={btnGhost} onClick={() => onUse(t.id)}>Use this</button>}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
};

/** One template at full size, with print breaks, in a dialog. */
export const TemplatePreview: React.FC<{
  id: string; html: string; name: string; onClose: () => void; onUse?: () => void; isCurrent?: boolean; children?: React.ReactNode;
}> = ({ id, html, name, onClose, onUse, isCurrent, children }) => {
  const ref = useDialog(onClose);
  const t = templateById(id);
  return (
    <div ref={ref} role="dialog" aria-modal="true" aria-label={`${t.name} preview`} className="fixed inset-0 z-[80] bg-black/80 flex flex-col" onClick={onClose}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-brand-secondary border-b border-gray-800" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-black text-white">{t.name}</h2>
        <div className="flex flex-wrap gap-2">
          {onUse && (isCurrent ? <span className="px-3 py-2 text-sm font-semibold text-emerald-300 inline-flex items-center gap-1"><CheckIcon className="w-4 h-4" /> On your profile</span>
            : <button type="button" className={btnGhost} onClick={onUse}>Use this template</button>)}
          <button type="button" className={btnPrimary} onClick={() => printResume(html, name)}><ArrowDownTrayIcon className="w-4 h-4" /> PDF</button>
          <button type="button" aria-label="Close" className={btnGhost} onClick={onClose}><XIcon className="w-4 h-4" /></button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-4" onClick={onClose}>
        <div className="max-w-[816px] mx-auto space-y-3" onClick={(e) => e.stopPropagation()}>
          {children}
          <div className="shadow-2xl"><ResumeSheet html={html} /></div>
        </div>
      </div>
    </div>
  );
};

/** Quick changes to the chosen template: colour, spacing, sections left out. */
export const AdaptControls: React.FC<{ template: string; theme: ResumeTheme; onChange: (t: ResumeTheme) => void }> = ({ template, theme, onChange }) => {
  const own = templateById(template).accent;
  const swatches = [own, ...ACCENTS.filter((c) => c.toLowerCase() !== own.toLowerCase())];
  const accent = theme.accent || own;
  const hide = new Set(theme.hide || []);
  const toggle = (k: string) => { const next = new Set(hide); if (next.has(k)) next.delete(k); else next.add(k); onChange({ ...theme, hide: [...next] }); };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Accent colour">
          {swatches.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={accent === c} aria-label={c === own ? 'Template colour' : `Colour ${c}`}
              onClick={() => onChange({ ...theme, accent: c === own ? '' : c })}
              className={`w-6 h-6 rounded-full border-2 ${accent === c ? 'border-white scale-110' : 'border-transparent'}`} style={{ background: c }} />
          ))}
        </div>
        <div className="inline-flex rounded-lg border border-gray-700 overflow-hidden" role="group" aria-label="Spacing">
          {([['Comfortable', false], ['Condensed', true]] as const).map(([label, dense]) => (
            <button key={label} type="button" aria-pressed={!!theme.dense === dense} onClick={() => onChange({ ...theme, dense })}
              className={`px-3 py-1.5 text-xs font-bold ${!!theme.dense === dense ? 'bg-gray-700 text-white' : 'bg-gray-900 text-gray-400 hover:text-white'}`}>{label}</button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5" aria-label="Sections on the page">
        {HIDEABLE.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={!hide.has(k)} onClick={() => toggle(k)}
            className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${hide.has(k) ? 'border-gray-700 text-gray-400 line-through' : 'border-gray-600 bg-gray-800 text-gray-100'}`}>{label}</button>
        ))}
      </div>
    </div>
  );
};

/** Copy the résumé link, use the phone's share sheet, or copy the embed code. */
export const ShareResume: React.FC<{ link: string; username: string; template: string; name: string; embeddable?: boolean }> = ({ link, username, template, name, embeddable = true }) => {
  const { showToast } = useToast();
  const [embed, setEmbed] = useState(false);
  const snippet = useMemo(() => resumeEmbedSnippet(username, template), [username, template]);
  const copy = async (text: string, msg: string) => { try { await navigator.clipboard.writeText(text); showToast(msg, 'success'); } catch { /* ignore */ } };
  const share = async () => {
    try { await navigator.share({ title: `${name || username} – Résumé`, url: link }); } catch { /* cancelled */ }
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btnGhost} onClick={() => copy(link, 'Résumé link copied.')}><LinkIcon className="w-4 h-4" /> Copy link</button>
        {typeof navigator !== 'undefined' && 'share' in navigator && <button type="button" className={btnGhost} onClick={share}><ShareIcon className="w-4 h-4" /> Share</button>}
        {embeddable && <button type="button" className={btnGhost} aria-expanded={embed} onClick={() => setEmbed((v) => !v)}>Embed</button>}
      </div>
      {embeddable && embed && (
        <div className="space-y-2">
          <p className="text-xs text-gray-400">Paste this into your own website. It shows the same sections the public sees, and stays up to date as you edit.</p>
          <textarea readOnly rows={3} value={snippet} onFocus={(e) => e.currentTarget.select()}
            className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-xs text-gray-200 font-mono" />
          <button type="button" className={btnGhost} onClick={() => copy(snippet, 'Embed code copied.')}>Copy embed code</button>
        </div>
      )}
    </div>
  );
};

/** Height-aware page-count note for the chosen template. */
export const usePageCount = () => {
  const [pages, setPages] = useState(1);
  return [pages, (h: number) => setPages(pageCount(h))] as const;
};

/** Load the template fonts once so thumbnails measure the right height. */
export function useTemplateFonts() {
  useEffect(() => {
    try { ['600 36px Oswald', '600 34px "Source Serif 4"', '300 36px Inter'].forEach((f) => document.fonts?.load(f)); } catch { /* ignore */ }
  }, []);
}
