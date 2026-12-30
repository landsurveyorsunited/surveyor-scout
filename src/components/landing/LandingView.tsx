import React, { useContext, useEffect, useState } from 'react';
import { MapPin, Ruler, FileCheck2, Home, Users, Scale, Briefcase, BadgeCheck, ArrowUp, ArrowDown, Eye, EyeOff, Trash2, Sparkles, Plus, Search, ExternalLink } from 'lucide-react';
import type { Tool, Handoff } from '../../services/toolsService.ts';
import { AUDIENCES, BLOCK_INFO, OWNER_ONLY, purposeOf, statsFor as sharedStats, money, type Block, type BlockType, type Facts, type Layout, type PageBody } from '../../services/lpBlocks.ts';
import { directoryV2, type FirmResult } from '../../services/directoryV2.ts';
import { jobsFor, quotes, type JobLite } from '../../services/lpData.ts';
import { LeadForm, LeadTheme } from './LeadForm.tsx';
import { ToolFrame } from './ToolFrame.tsx';

interface Skin {
  page: string; section: string; h1: string; h2: string; body: string; muted: string; accent: string; card: string;
  button: string; ghost: string; lead: LeadTheme; input: string; headFont?: React.CSSProperties;
}
const SKINS: Record<string, Skin> = {
  'field-report': {
    page: 'bg-[#0b1220] text-[#e5ebf5]', section: 'border-t border-[#26344d]',
    h1: 'text-4xl md:text-6xl leading-[1.05] text-[#f4efe3]', h2: 'text-2xl md:text-3xl text-[#f4efe3]', body: 'text-[#c9d3e3]', muted: 'text-[#9aa8bf]',
    accent: 'text-[#f8c35a]', card: 'bg-[#141e31] border border-[#26344d] rounded-md', button: 'bg-[#f59e0b] text-[#0b1220] hover:bg-[#f8c35a]',
    ghost: 'border border-[#f59e0b]/60 text-[#f8c35a] hover:bg-[#f59e0b]/10', lead: 'navy', input: 'bg-[#0b1220] border-[#26344d] text-[#e5ebf5] placeholder-[#6b7a93]',
    headFont: { fontFamily: 'Georgia, "Times New Roman", serif' },
  },
  'map-first': {
    page: 'bg-gray-950 text-white', section: '',
    h1: 'text-3xl md:text-5xl font-extrabold tracking-tight leading-tight', h2: 'text-2xl md:text-3xl font-extrabold tracking-tight', body: 'text-gray-300', muted: 'text-gray-400',
    accent: 'text-brand-accent', card: 'bg-gray-900/80 border border-gray-800 rounded-2xl', button: 'bg-brand-accent text-black hover:brightness-110',
    ghost: 'border border-gray-700 text-white hover:bg-white/5', lead: 'dark', input: 'bg-gray-900 border-gray-700 text-white placeholder-gray-500',
  },
  neighborly: {
    page: 'bg-[#fbf8f3] text-stone-800', section: '',
    h1: 'text-4xl md:text-6xl font-extrabold tracking-tight leading-[1.05] text-stone-900', h2: 'text-2xl md:text-3xl font-extrabold tracking-tight text-stone-900', body: 'text-stone-600', muted: 'text-stone-500',
    accent: 'text-emerald-700', card: 'bg-white border border-stone-200 rounded-3xl shadow-sm', button: 'bg-emerald-700 text-white hover:bg-emerald-800',
    ghost: 'border border-stone-300 text-stone-800 hover:bg-stone-100', lead: 'light', input: 'bg-white border-stone-300 text-stone-900 placeholder-stone-400',
  },
};

/** In-place editing hooks, given only to admins in edit mode. */
export interface Editor {
  set: (id: string, path: (string | number)[], value: unknown) => void;
  move: (id: string, dir: -1 | 1) => void;
  toggle: (id: string) => void;
  remove: (id: string) => void;
  rewrite: (id: string) => void;
  add: (type: BlockType, at: number) => void;
  busy: string | null;
}

export interface LandingViewProps {
  slug: string;
  purpose: string;
  page: PageBody;
  template: string;
  layout: Layout;
  reviewer?: string;
  updatedAt?: string;
  tool: Tool | null;
  signedIn: boolean;
  onSignIn: () => void;
  onContinue: (q: string, target: Handoff) => void;
  onGo: (path: string) => void;
  /** Admin preview: no live frame or form submissions, no sticky bar. */
  preview?: boolean;
  editor?: Editor | null;
}

const scrollToId = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
export function areaQuery(f?: Facts) {
  if (!f) return '';
  return f.zip || (f.city ? `${f.city}, ${f.state}` : f.county ? `${f.county} County, ${f.state}` : f.state);
}
function mapSrc(f?: Facts) {
  if (!f || f.lat == null || f.lng == null) return null;
  const d = f.city || f.zip ? 0.05 : 0.35;
  const bbox = [f.lng - d * 1.6, f.lat - d, f.lng + d * 1.6, f.lat + d].map(n => n.toFixed(4)).join(',');
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${f.lat.toFixed(5)},${f.lng.toFixed(5)}`;
}
const fmtDate = (iso?: string) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '');

/** Text that becomes editable in edit mode. Enter commits single-line fields. */
const E: React.FC<{ v?: string; on?: (v: string) => void; as?: any; className?: string; style?: React.CSSProperties; ph?: string; multi?: boolean }> =
  ({ v = '', on, as: Tag = 'span', className = '', style, ph, multi }) => {
    if (!on) return v ? <Tag className={className} style={style}>{v}</Tag> : null;
    return (
      <Tag key={v} contentEditable suppressContentEditableWarning data-ph={ph || 'Add text'} style={style}
        onBlur={(e: React.FocusEvent<HTMLElement>) => { const t = e.currentTarget.innerText.replace(/\s+/g, ' ').trim(); if (t !== v) on(t); }}
        onKeyDown={(e: React.KeyboardEvent<HTMLElement>) => { if (e.key === 'Enter' && !multi) { e.preventDefault(); e.currentTarget.blur(); } }}
        className={`${className} outline-none rounded-sm ring-1 ring-dashed ring-sky-400/40 hover:ring-sky-400 focus:ring-2 focus:ring-sky-400 cursor-text empty:before:content-[attr(data-ph)] empty:before:opacity-40 min-w-[2ch] inline-block`}>{v}</Tag>
    );
  };


interface Ctx { s: Skin; editor: Editor | null }
const LpCtx = React.createContext<Ctx>({ s: SKINS['field-report'], editor: null });
const edOf = (editor: Editor | null, b: Block) => (...path: (string | number)[]) => (editor ? (v: unknown) => editor.set(b.id, path, v) : undefined);

/** A button whose label can be edited; in edit mode it doesn't act. */
const Btn: React.FC<{ b: Block; k: string; fallback: string; onClick: () => void; className: string; icon?: React.ReactNode }> = ({ b, k, fallback, onClick, className, icon }) => {
  const { editor } = useContext(LpCtx);
  return editor ? <span className={`inline-flex items-center gap-2 ${className}`}>{icon}<E v={b.d[k] || ''} ph={fallback} on={edOf(editor, b)(k)} /></span>
    : <button type="button" onClick={onClick} className={`inline-flex items-center justify-center gap-2 ${className}`}>{icon}{b.d[k] || fallback}</button>;
};
const H2: React.FC<{ b: Block; k?: string; ph?: string }> = ({ b, k = 'title', ph = 'Section title' }) => {
  const { s, editor } = useContext(LpCtx);
  return (editor || b.d[k]) ? <h2 className={s.h2} style={s.headFont}><E v={b.d[k]} on={edOf(editor, b)(k)} ph={ph} /></h2> : null;
};
/** Repeating items with add/remove in edit mode. */
const Items: React.FC<{ b: Block; k: string; blank: Record<string, string>; render: (it: any, i: number, f: (field: string) => ((v: string) => void) | undefined, remove: React.ReactNode) => React.ReactNode; className?: string; as?: any }> =
  ({ b, k, blank, render, className, as: Tag = 'div' }) => {
    const { editor } = useContext(LpCtx);
    const list: any[] = b.d[k] || [];
    return (
      <>
        <Tag className={className}>{list.map((it, i) => (
          <React.Fragment key={i}>{render(it, i, f => edOf(editor, b)(k, i, f),
            editor ? <button type="button" onClick={() => editor.set(b.id, [k], list.filter((_, j) => j !== i))} className="block mt-3 text-xs text-red-400 hover:underline">Remove item</button> : null)}
          </React.Fragment>))}</Tag>
        {editor && <button type="button" onClick={() => editor.set(b.id, [k], [...list, blank])} className="mt-3 text-xs font-bold text-sky-400 hover:underline inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" />Add item</button>}
      </>
    );
  };
const AddHere: React.FC<{ at: number; addable: BlockType[] }> = ({ at, addable }) => {
  const { editor } = useContext(LpCtx);
  if (!editor) return null;
  return (
    <div className="relative z-20 flex justify-center -my-3">
      <select aria-label="Add a section here" value="" disabled={!!editor.busy} onChange={ev => ev.target.value && editor.add(ev.target.value as BlockType, at)}
        className="h-7 px-2 rounded-full bg-sky-600 text-white text-xs font-bold shadow-lg cursor-pointer opacity-60 hover:opacity-100 focus:opacity-100">
        <option value="">+ Add section</option>{addable.map(t => <option key={t} value={t}>{BLOCK_INFO[t].label}</option>)}
      </select>
    </div>
  );
};

export const LandingView: React.FC<LandingViewProps> = (props) => {
  const { slug, purpose, page, template, layout, reviewer, updatedAt, tool, signedIn, onSignIn, onContinue, onGo, preview, editor } = props;
  const s = SKINS[template] || SKINS['field-report'];
  const tpl = SKINS[template] ? template : 'field-report';
  const P = purposeOf(purpose);
  const A = AUDIENCES[P.audience];
  const dest = { path: P.path || A.path || '/', label: P.button || A.button || 'Get started' };
  const facts = page.facts;
  const blocks = page.blocks || [];
  const edit = !!editor;
  const q = areaQuery(facts);
  const wrap = 'max-w-6xl mx-auto px-5 md:px-8';
  const ctaTarget: Handoff = P.audience === 'seeker' ? 'jobs' : 'directory';
  const [addr, setAddr] = useState('');

  if (!blocks.length) return <div className="p-10 text-center text-gray-400">This page has not been generated yet.</div>;
  const visible = blocks.filter(b => edit || !b.hidden);
  const ed = (b: Block) => (...path: (string | number)[]) => (editor ? (v: string) => editor.set(b.id, path, v) : undefined);
  // The page scrolls inside the app's main box, not the window, so scroll the field itself into view.
  const toAddress = () => { document.getElementById('lp-addr')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => document.getElementById('lp-addr')?.focus({ preventScroll: true }), 400); };
  // The lead block can be hidden or absent; then send the visitor to the directory instead of a dead button.
  const toLead = () => (document.getElementById('lp-lead') ? scrollToId('lp-lead') : !edit && onContinue(q, 'directory'));
  const primary = () => (P.audience === 'owner' ? (layout === 'quote-funnel' ? toAddress() : toLead()) : blocks.some(b => b.type === 'onboard' && !b.hidden) ? scrollToId('lp-onboard') : onGo(dest.path));
  const firstOf = (t: BlockType) => blocks.find(b => b.type === t && !b.hidden);

  const statsFor = () => sharedStats(purpose, facts);

  const heroFor = (b: Block) => {
    const e = ed(b);
    const eyebrow = (icon: React.ReactNode, cls = '') => (edit || b.d.eyebrow) ? <p className={`flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest ${s.accent} ${cls}`}>{icon}<E v={b.d.eyebrow} on={e('eyebrow')} ph="Eyebrow" /></p> : null;
    const map = tpl === 'map-first' ? mapSrc(facts) : null;
    const bg = map
      ? <><iframe title={`Map of ${facts?.place}`} src={map} className="absolute inset-0 w-full h-full border-0 grayscale-[35%] contrast-[1.05]" loading="lazy" /><div className="absolute inset-0 bg-gradient-to-t from-gray-950 via-gray-950/70 to-transparent pointer-events-none" /></>
      : tpl === 'neighborly' ? <><div className="absolute -top-24 -right-24 w-[28rem] h-[28rem] rounded-full bg-emerald-200/50 blur-3xl" /><div className="absolute top-40 -left-24 w-80 h-80 rounded-full bg-amber-200/50 blur-3xl" /></>
        : tpl === 'field-report' ? <div className="absolute inset-0 opacity-[0.07] pointer-events-none" style={{ backgroundImage: 'linear-gradient(#f59e0b 1px,transparent 1px),linear-gradient(90deg,#f59e0b 1px,transparent 1px)', backgroundSize: '48px 48px' }} /> : null;
    const panel = map ? `p-6 md:p-8 ${s.card} backdrop-blur-md` : '';
    const sectionCls = `relative overflow-hidden ${map ? 'min-h-[520px] md:min-h-[600px] flex items-end' : ''}`;
    const pad = map ? 'pb-10 md:pb-14 pt-40' : 'py-14 md:py-24';
    const H1 = <h1 className={`mt-3 ${s.h1}`} style={s.headFont}><E v={b.d.headline} on={e('headline')} ph="Headline" /></h1>;
    const sub = <p className={`mt-4 text-lg ${s.body}`}><E v={b.d.subhead} on={e('subhead')} ph="Subhead" multi /></p>;

    if (layout === 'quote-funnel' && P.audience === 'owner') {
      return (
        <section className={sectionCls}>{bg}
          <div className={`${wrap} relative w-full ${pad}`}>
            <div className={`max-w-2xl ${panel}`}>
              {eyebrow(<MapPin className="w-3.5 h-3.5" />)}{H1}{sub}
              <form className="mt-6 flex flex-col sm:flex-row gap-2" onSubmit={ev => { ev.preventDefault(); if (!edit) onContinue(addr.trim() || q, 'directory'); }}>
                <label className="sr-only" htmlFor="lp-addr">Property address</label>
                <input id="lp-addr" value={addr} onChange={ev => setAddr(ev.target.value)} placeholder={`Property address or ZIP${facts?.city ? ` in ${facts.city}` : ''}`}
                  className={`flex-1 h-12 px-4 rounded-xl border text-base outline-none ${s.input}`} />
                {edit ? <span className={`h-12 px-6 rounded-xl font-bold inline-flex items-center ${s.button}`}><E v={b.d.cta} ph="Find surveyors" on={e('cta')} /></span>
                  : <button type="submit" className={`h-12 px-6 rounded-xl font-bold inline-flex items-center justify-center gap-2 ${s.button}`}><Search className="w-4 h-4" />{b.d.cta || 'Find surveyors'}</button>}
              </form>
              <button type="button" onClick={toLead} className={`mt-3 text-sm underline ${s.muted}`}>Or send your project to local firms</button>
            </div>
          </div>
        </section>
      );
    }
    if (layout === 'answer-sheet') {
      const toc = visible.filter(x => x.type !== 'hero' && !x.hidden && (x.d.title || x.d.q || x.d.headline));
      return (
        <section className={sectionCls}>{bg}
          <div className={`${wrap} relative w-full ${pad} grid md:grid-cols-[1.5fr_1fr] gap-10`}>
            <div className={panel}>{eyebrow(<Scale className="w-3.5 h-3.5" />)}{H1}{sub}
              <Btn b={b} k="cta" fallback="Get a local answer" onClick={primary} className={`mt-7 h-12 px-6 rounded-xl font-bold ${s.button}`} /></div>
            {toc.length > 2 && (
              <nav aria-label="On this page" className={`${s.card} p-5 self-start text-sm`}>
                <p className={`text-xs font-bold uppercase tracking-widest ${s.accent}`}>On this page</p>
                <ol className="mt-3 space-y-2">{toc.map(x => <li key={x.id}><a href={`#s-${x.id}`} onClick={ev => { ev.preventDefault(); scrollToId(`s-${x.id}`); }} className={`hover:underline ${s.body}`}>{x.d.title || x.d.q || x.d.headline}</a></li>)}</ol>
              </nav>
            )}
          </div>
        </section>
      );
    }
    if (P.audience !== 'owner') {
      const st = statsFor()[0];
      return (
        <section className={sectionCls}>{bg}
          <div className={`${wrap} relative w-full ${pad} grid md:grid-cols-[1.5fr_1fr] gap-10 items-center`}>
            <div className={panel}>{eyebrow(P.audience === 'seeker' ? <Briefcase className="w-3.5 h-3.5" /> : <Users className="w-3.5 h-3.5" />)}{H1}{sub}
              <div className="mt-7 flex flex-wrap gap-3">
                <Btn b={b} k="cta" fallback={dest.label} onClick={() => onGo(dest.path)} className={`h-12 px-6 rounded-xl font-bold ${s.button}`} />
                {A.second && !edit && <button type="button" onClick={() => onGo(A.second!.path)} className={`h-12 px-6 rounded-xl font-bold ${s.ghost}`}>{A.second.label}</button>}
              </div></div>
            {st && <div className={`${s.card} p-6`}><p className={`text-5xl font-extrabold ${s.accent}`}>{st.n.toLocaleString()}</p><p className={`mt-2 ${s.body}`}>{st.label}</p></div>}
          </div>
        </section>
      );
    }
    // Classic: each look has its own hero.
    if (tpl === 'neighborly') return (
      <section className="relative overflow-hidden">{bg}
        <div className={`${wrap} relative py-16 md:py-28 text-center`}>
          {(edit || b.d.eyebrow) && <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-stone-200 text-sm font-semibold text-emerald-800"><Home className="w-4 h-4" /><E v={b.d.eyebrow} on={e('eyebrow')} ph="Eyebrow" /></span>}
          <h1 className={`mt-5 max-w-3xl mx-auto ${s.h1}`}><E v={b.d.headline} on={e('headline')} ph="Headline" /></h1>
          <p className={`mt-5 max-w-2xl mx-auto text-lg md:text-xl ${s.body}`}><E v={b.d.subhead} on={e('subhead')} ph="Subhead" multi /></p>
          <Btn b={b} k="cta" fallback="Get a quote" onClick={primary} className={`mt-8 h-14 px-8 rounded-full text-lg font-bold ${s.button}`} />
        </div>
      </section>
    );
    return (
      <section className={sectionCls}>{bg}
        <div className={`${wrap} relative w-full ${pad} grid md:grid-cols-[1.4fr_1fr] gap-10 items-center`}>
          <div className={panel}>{eyebrow(<MapPin className="w-3.5 h-3.5" />)}{H1}{sub}
            <div className="mt-7 flex flex-wrap gap-3">
              <Btn b={b} k="cta" fallback="Request a survey" onClick={primary} className={`h-12 px-6 rounded-md font-bold ${s.button}`} />
              {map && !edit && <button type="button" onClick={() => onContinue(q, ctaTarget)} className={`h-12 px-6 rounded-md font-bold ${s.ghost}`}>Browse surveyors</button>}
            </div></div>
          {facts && !map && (
            <dl className={`${s.card} p-6 font-mono text-sm divide-y divide-current/10`}>
              <p className={`pb-3 text-xs uppercase tracking-widest ${s.accent}`}>Field notes · {facts.place}</p>
              <div className="py-3 flex justify-between gap-4"><dt className={s.muted}>Purpose</dt><dd className="text-right">{facts.purpose}</dd></div>
              {facts.firmsInState > 0 && <div className="py-3 flex justify-between gap-4"><dt className={s.muted}>Firms in {facts.stateName}</dt><dd>{facts.firmsInState.toLocaleString()}</dd></div>}
              {facts.surveySystem && <div className="py-3 flex justify-between gap-4"><dt className={s.muted}>Land described by</dt><dd className="text-right">{facts.surveySystem.replace(/ \(.*\)$/, '')}</dd></div>}
              {facts.adversePossessionYears && <div className="py-3 flex justify-between gap-4"><dt className={s.muted}>Adverse possession</dt><dd>{facts.adversePossessionYears} yrs</dd></div>}
              {facts.fenceLawCitation && <div className="py-3 flex justify-between gap-4"><dt className={s.muted}>Fence statute</dt><dd className="text-right">{facts.fenceLawCitation}</dd></div>}
            </dl>
          )}
        </div>
      </section>
    );
  };


  const render = (b: Block): React.ReactNode => {
    const e = ed(b);
    const sec = `${s.section} py-14 md:py-20`;
    switch (b.type) {
      case 'hero': return heroFor(b);
      case 'answer': return (
        <section className={sec}><div className={`${wrap} max-w-3xl`}>
          <div className={`${s.card} p-6 md:p-8 border-l-4 ${tpl === 'neighborly' ? 'border-l-emerald-600' : 'border-l-amber-500'}`}>
            <h2 className={`text-xl md:text-2xl font-bold`} style={s.headFont}><E v={b.d.q} on={e('q')} ph="The question" /></h2>
            <p className={`mt-3 text-lg leading-relaxed ${s.body}`}><E v={b.d.a} on={e('a')} ph="Answer in 40 to 60 words" multi /></p>
          </div>
        </div></section>
      );
      case 'law': {
        if (!edit && !(b.d.body && (facts?.fenceLawCitation || facts?.adversePossessionYears))) return null;
        const lawText = facts?.fenceLawSummary || (facts?.adversePossessionYears ? `${facts.stateName}: adverse possession generally takes ${facts.adversePossessionYears} years. ${facts.adversePossessionNote || ''}` : '');
        return (
          <section className={sec}><div className={wrap}>
            <div className={`${s.card} p-6 md:p-10 ${tpl === 'neighborly' ? 'bg-amber-50 border-amber-200' : ''}`}>
              <p className={`flex items-center gap-2 text-xs font-bold uppercase tracking-widest ${s.accent}`}><Scale className="w-4 h-4" />{facts?.stateName} law</p>
              <div className="mt-3"><H2 b={b} /></div>
              <p className={`mt-4 max-w-3xl leading-relaxed ${s.body}`}><E v={b.d.body} on={e('body')} ph="What the law says" multi /></p>
              {lawText && <p className={`mt-4 max-w-3xl text-sm ${s.muted}`}>{facts?.fenceLawCitation ? `${facts.fenceLawCitation}. ` : ''}{lawText}{' '}
                {facts?.fenceLawSource && <a href={facts.fenceLawSource} target="_blank" rel="noopener noreferrer" className={`underline ${s.accent}`}>Read the statute</a>}</p>}
              {facts?.surveySystem && <p className={`mt-2 max-w-3xl text-sm ${s.muted}`}>Land in {facts.stateName} is described by {facts.surveySystem}.</p>}
              <p className={`mt-4 text-xs ${s.muted}`}>General information, not legal advice. Statutes change; a licensed surveyor or attorney should confirm.</p>
            </div>
          </div></section>
        );
      }
      case 'steps': case 'perks': return (
        <section className={sec}><div className={wrap}>
          <H2 b={b} />
          <Items b={b} k="items" blank={{ title: '', body: '' }} as="ol" className="mt-8 grid md:grid-cols-3 gap-5" render={(it, i, f, rm) => {
            const Icon = b.type === 'perks' ? BadgeCheck : [MapPin, Ruler, FileCheck2][i % 3];
            return (
              <li className={`${s.card} p-6 list-none`}>
                {tpl === 'field-report' && b.type === 'steps'
                  ? <span className={`font-mono text-sm ${s.accent}`}>STEP {String(i + 1).padStart(2, '0')}</span>
                  : <span className={`inline-flex w-11 h-11 items-center justify-center rounded-full ${tpl === 'neighborly' ? 'bg-emerald-100 text-emerald-800' : 'bg-brand-accent/15 text-brand-accent'}`}><Icon className="w-5 h-5" /></span>}
                <h3 className="mt-3 text-lg font-bold" style={s.headFont}><E v={it.title} on={f('title')} ph="Title" /></h3>
                <p className={`mt-2 ${s.body}`}><E v={it.body} on={f('body')} ph="Details" multi /></p>{rm}
              </li>
            );
          }} />
        </div></section>
      );
      case 'comparison': return (
        <section className={sec}><div className={wrap}>
          <H2 b={b} />
          <div className={`mt-6 overflow-x-auto ${s.card}`}>
            <table className="w-full text-left text-sm">
              <thead className={s.muted}><tr><th className="p-4">Type</th><th className="p-4">What it is</th><th className="p-4">When you need it</th></tr></thead>
              <tbody>{(b.d.rows || []).map((r: any, i: number) => (
                <tr key={i} className="border-t border-current/10 align-top">
                  <th scope="row" className="p-4 font-bold"><E v={r.name} on={e('rows', i, 'name')} /></th>
                  <td className={`p-4 ${s.body}`}><E v={r.what} on={e('rows', i, 'what')} multi /></td>
                  <td className={`p-4 ${s.body}`}><E v={r.when} on={e('rows', i, 'when')} multi />
                    {edit && <button type="button" onClick={() => editor!.set(b.id, ['rows'], b.d.rows.filter((_: any, j: number) => j !== i))} className="block mt-1 text-xs text-red-400">Remove row</button>}</td>
                </tr>))}</tbody>
            </table>
          </div>
          {edit && <button type="button" onClick={() => editor!.set(b.id, ['rows'], [...(b.d.rows || []), { name: '', what: '', when: '' }])} className="mt-3 text-xs font-bold text-sky-400 hover:underline inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" />Add row</button>}
        </div></section>
      );
      case 'stats': {
        const st = statsFor();
        if (!st.length && !edit) return null;
        const asOf = facts?.demand?.asOf || facts?.jobs?.asOf;
        return (
          <section className={`${s.section} py-10`}><div className={wrap}>
            {(edit || b.d.title) && <p className={`mb-4 text-sm font-bold ${s.muted}`}><E v={b.d.title} on={e('title')} ph="Optional title" /></p>}
            <div className="flex flex-wrap items-center justify-between gap-6">
              <div className="flex flex-wrap gap-10">{st.map((x, i) => <div key={i}><p className={`text-4xl font-extrabold ${s.accent}`}>{x.n.toLocaleString()}</p><p className={`text-sm max-w-[14rem] ${s.muted}`}>{x.label}</p></div>)}
                {!st.length && <p className={`text-sm ${s.muted}`}>No local numbers yet. This section hides itself on the live page.</p>}</div>
              {P.audience === 'owner' && !edit && <button type="button" onClick={() => onContinue(q, 'directory')} className={`h-11 px-5 rounded-lg font-bold ${s.ghost}`}><Users className="inline w-4 h-4 mr-2 -mt-0.5" />See them</button>}
            </div>
            {asOf && <p className={`mt-4 text-xs ${s.muted}`}>Surveyor Scout data as of {fmtDate(asOf)}.</p>}
          </div></section>
        );
      }
      case 'priceRange': return <PriceRange b={b} s={s} wrap={wrap} state={facts?.state || ''} project={P.projectType || ''} label={P.label} edit={edit} />;
      case 'localFirms': return <LocalFirms b={b} s={s} wrap={wrap} q={q} project={P.projectType || 'not_sure'} onGo={onGo} onMore={() => onContinue(q, 'directory')} edit={edit} />;
      case 'jobsList': return <JobsList b={b} s={s} wrap={wrap} state={facts?.state || ''} roles={P.roles} onGo={onGo} onMore={() => onContinue(facts?.stateName || '', 'jobs')} edit={edit} e={e} />;
      case 'tool': return tool ? (
        <section className={sec}><div className={wrap}>
          <h2 className={s.h2} style={s.headFont}>{tool.settings.headline || tool.title}</h2>
          {(tool.settings.subhead || tool.description) && <p className={`mt-2 max-w-3xl ${s.body}`}>{tool.settings.subhead || tool.description}</p>}
          <div className={`mt-6 overflow-hidden ${s.card}`}>
            {preview || edit ? <div className={`h-56 flex items-center justify-center text-sm ${s.muted}`}>{tool.title} runs here on the live page.</div>
              : <ToolFrame tool={tool} maxHeight={900} lazy />}
          </div>
        </div></section>
      ) : edit ? <section className={sec}><div className={`${wrap} text-sm ${s.muted}`}>No featured tool is set for this page. Choose one in Admin → Landing pages.</div></section> : null;
      case 'lead': return (
        <section id="lp-lead" className={`${sec} scroll-mt-20`}><div className={`${wrap} grid md:grid-cols-[1fr_1.2fr] gap-10 items-start`}>
          <div><H2 b={b} /><p className={`mt-3 ${s.body}`}><E v={b.d.subhead} on={e('subhead')} ph="Why send it" multi /></p></div>
          <div className={`${s.card} p-5 md:p-6`}>
            {preview || edit
              ? <p className={`text-sm ${s.muted}`}>The quote form appears here on the live page.{edit && <> Button: <E v={b.d.button} on={e('button')} ph="Send request" /></>}</p>
              : <LeadForm source={{ kind: 'lp', slug }} projectType={P.projectType || 'not_sure'} theme={s.lead} button={b.d.button}
                  defaults={{ city: facts?.city, state: facts?.state, zip: facts?.zip }} signedIn={signedIn} onSignIn={onSignIn}
                  onContinue={(area) => onContinue(area, 'directory')} continueLabel="See surveyors near you" />}
          </div>
        </div></section>
      );
      case 'onboard': return (
        <section id="lp-onboard" className={`${sec} scroll-mt-20`}><div className={`${wrap} max-w-3xl text-center`}>
          <H2 b={b} /><p className={`mt-3 ${s.body}`}><E v={b.d.subhead} on={e('subhead')} ph="What happens next" multi /></p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Btn b={b} k="button" fallback={dest.label} onClick={() => onGo(dest.path)} className={`h-12 px-7 rounded-xl font-bold ${s.button}`} />
            {A.second && !edit && <button type="button" onClick={() => onGo(A.second!.path)} className={`h-12 px-7 rounded-xl font-bold ${s.ghost}`}>{A.second.label}</button>}
          </div>
          {edit && <p className={`mt-3 text-xs ${s.muted}`}>Goes to {dest.path}{A.second ? ` (second button: ${A.second.path})` : ''}.</p>}
        </div></section>
      );
      case 'faq': return (b.d.items?.length || edit) ? (
        <section className={sec}><div className={`${wrap} max-w-3xl`}>
          <H2 b={b} />
          <Items b={b} k="items" blank={{ q: '', a: '' }} className="mt-6 space-y-3" render={(it, _i, f, rm) => edit ? (
            <div className={`${s.card} p-5`}><p className="font-semibold"><E v={it.q} on={f('q')} ph="Question" /></p><p className={`mt-3 ${s.body}`}><E v={it.a} on={f('a')} ph="Answer" multi /></p>{rm}</div>
          ) : (
            <details className={`${s.card} p-5 group`}>
              <summary className="cursor-pointer font-semibold list-none flex justify-between gap-4">{it.q}<span className={`${s.accent} group-open:rotate-45 transition-transform`}>+</span></summary>
              <p className={`mt-3 ${s.body}`}>{it.a}</p>
            </details>
          )} />
        </div></section>
      ) : null;
      case 'resources': {
        const items: { label: string; url: string }[] = b.d.items || [];
        if (!items.length && !edit) return null;
        return (
          <section className={sec}><div className={`${wrap} max-w-3xl`}>
            <H2 b={b} ph="Local resources" />
            <ul className="mt-5 space-y-2">{items.map((it, i) => (
              <li key={i} className={`${s.card} p-4`}>
                {edit ? (
                  <div className="grid sm:grid-cols-[1fr_1.4fr_auto] gap-2">
                    <input aria-label="Link text" defaultValue={it.label} onBlur={ev => editor!.set(b.id, ['items', i, 'label'], ev.target.value.trim())} className={`h-9 px-2 rounded border text-sm ${s.input}`} placeholder="County recorder" />
                    <input aria-label="Link address" defaultValue={it.url} onBlur={ev => editor!.set(b.id, ['items', i, 'url'], /^https:\/\//.test(ev.target.value.trim()) ? ev.target.value.trim() : '')} className={`h-9 px-2 rounded border text-sm ${s.input}`} placeholder="https://…" />
                    <button type="button" onClick={() => editor!.set(b.id, ['items'], items.filter((_, j) => j !== i))} className="text-xs text-red-400">Remove</button>
                  </div>
                ) : it.url ? <a href={it.url} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-1.5 font-semibold hover:underline ${s.accent}`}>{it.label || it.url}<ExternalLink className="w-3.5 h-3.5" /></a> : <span>{it.label}</span>}
              </li>))}</ul>
            {edit && <button type="button" onClick={() => editor!.set(b.id, ['items'], [...items, { label: '', url: '' }])} className="mt-3 text-xs font-bold text-sky-400 hover:underline inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" />Add link (https only)</button>}
          </div></section>
        );
      }
      case 'trust': return (
        <section className={`${s.section} py-12`}><div className={`${wrap} max-w-3xl text-sm ${s.muted}`}>
          {(edit || b.d.title) && <p className={`font-bold ${s.body}`}><E v={b.d.title} on={e('title')} ph="About this page" /></p>}
          <p className="mt-2">{reviewer ? <>Reviewed by <span className={`font-semibold ${s.body}`}>{reviewer}</span>{updatedAt ? ` · updated ${fmtDate(updatedAt)}` : ''}.</> : edit ? 'Name a reviewer in the SEO panel.' : updatedAt ? `Updated ${fmtDate(updatedAt)}.` : ''}</p>
          <ul className="mt-2 list-disc pl-5 space-y-1">
            {facts?.firmsInState ? <li>Firm counts come from the Surveyor Scout directory.</li> : null}
            {facts?.demand ? <li>Search counts are Surveyor Scout directory searches over the last 90 days.</li> : null}
            {facts?.jobs ? <li>Job counts come from current Surveyor Scout listings.</li> : null}
            {facts?.fenceLawCitation ? <li>State law: {facts.fenceLawSource ? <a className="underline" href={facts.fenceLawSource} target="_blank" rel="noopener noreferrer">{facts.fenceLawCitation}</a> : facts.fenceLawCitation}.</li> : null}
          </ul>
        </div></section>
      );
      case 'cta': return (edit || b.d.headline) ? (
        <section className={`${s.section} py-16 md:py-24`}><div className={`${wrap} text-center`}>
          <H2 b={b} k="headline" ph="Closing headline" />
          <p className={`mt-3 max-w-2xl mx-auto ${s.body}`}><E v={b.d.body} on={e('body')} ph="One line" multi /></p>
          <Btn b={b} k="button" fallback={P.audience === 'owner' ? 'Find a surveyor' : dest.label} onClick={() => (P.audience === 'owner' ? onContinue(q, ctaTarget) : onGo(dest.path))} className={`mt-6 h-12 px-7 ${tpl === 'neighborly' ? 'rounded-full' : 'rounded-lg'} font-bold ${s.button}`} />
        </div></section>
      ) : null;
      default: return null;
    }
  };

  const addable = (Object.keys(BLOCK_INFO) as BlockType[]).filter(t => !(P.audience === 'owner' ? ['onboard', 'jobsList'] : OWNER_ONLY).includes(t) && t !== 'hero');
  const tb = 'p-1.5 rounded hover:bg-white/15 disabled:opacity-30';

  return (
    <LpCtx.Provider value={{ s, editor: editor || null }}>
    <div className={`${s.page} ${tpl === 'neighborly' && !preview && !edit ? 'pb-20' : ''}`}>
      {visible.map((b, i) => (
        <React.Fragment key={b.id}>
          {edit && i > 0 && <AddHere at={blocks.indexOf(b)} addable={addable} />}
          <div id={`s-${b.id}`} className={`scroll-mt-16 ${edit ? `relative outline outline-1 outline-dashed outline-sky-500/40 hover:outline-sky-400 ${b.hidden ? 'opacity-40' : ''}` : ''}`}>
            {edit && (
              <div className="absolute top-2 right-2 z-30 flex items-center gap-0.5 rounded-lg bg-gray-900/95 text-white text-xs shadow-xl border border-gray-700 px-1">
                <span className="px-2 font-bold text-gray-300">{BLOCK_INFO[b.type].label}{b.hidden ? ' (hidden)' : ''}</span>
                <button type="button" title="Move up" aria-label="Move up" disabled={i === 0} onClick={() => editor!.move(b.id, -1)} className={tb}><ArrowUp className="w-3.5 h-3.5" /></button>
                <button type="button" title="Move down" aria-label="Move down" disabled={i === visible.length - 1} onClick={() => editor!.move(b.id, 1)} className={tb}><ArrowDown className="w-3.5 h-3.5" /></button>
                <button type="button" title={b.hidden ? 'Show' : 'Hide'} aria-label={b.hidden ? 'Show' : 'Hide'} onClick={() => editor!.toggle(b.id)} className={tb}>{b.hidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}</button>
                {Object.keys(BLOCK_INFO[b.type].shape).length > 0 && <button type="button" title="Rewrite with AI" aria-label="Rewrite with AI" disabled={!!editor!.busy} onClick={() => editor!.rewrite(b.id)} className={tb}><Sparkles className={`w-3.5 h-3.5 ${editor!.busy === b.id ? 'animate-spin' : ''}`} /></button>}
                {b.type !== 'hero' && <button type="button" title="Remove" aria-label="Remove" onClick={() => editor!.remove(b.id)} className={`${tb} text-red-300`}><Trash2 className="w-3.5 h-3.5" /></button>}
              </div>
            )}
            {render(b)}
          </div>
        </React.Fragment>
      ))}
      {edit && <div className="py-6"><AddHere at={blocks.length} addable={addable} /></div>}
      {tpl === 'neighborly' && !preview && !edit && firstOf('hero') && (
        <div className="fixed bottom-0 max-md:bottom-[calc(4rem+env(safe-area-inset-bottom))] inset-x-0 z-40 p-3 md:pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-white/90 backdrop-blur border-t border-stone-200">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-stone-800 truncate">{firstOf('hero')!.d.headline}</p>
            <button type="button" onClick={primary} className="shrink-0 h-11 px-5 rounded-full bg-emerald-700 text-white font-bold">{firstOf('hero')!.d.cta || (P.audience === 'owner' ? 'Get a quote' : dest.label)}</button>
          </div>
        </div>
      )}
    </div>
    </LpCtx.Provider>
  );
};

/* ---- Live blocks: real firms and jobs, fetched when the page shows ---- */
const LocalFirms: React.FC<{ b: Block; s: Skin; wrap: string; q: string; project: string; onGo: (p: string) => void; onMore: () => void; edit: boolean }> = ({ b, s, wrap, q, project, onGo, onMore, edit }) => {
  const [firms, setFirms] = useState<FirmResult[] | null>(null);
  useEffect(() => {
    let live = true;
    if (!q) { setFirms([]); return; }
    directoryV2.search({ where: q, project }).then(r => live && setFirms(r.results.filter(f => f.coverage.group !== 'outside').slice(0, 6))).catch(() => live && setFirms([]));
    return () => { live = false; };
  }, [q, project]);
  if (!edit && firms && !firms.length) return null;
  return (
    <section className={`${s.section} py-14 md:py-20`}><div className={wrap}>
      <H2 b={b} ph="Firms near this place" />
      {(edit || b.d.subhead) && <p className={`mt-2 ${s.body}`}>{b.d.subhead}</p>}
      {!firms ? <p className={`mt-6 text-sm ${s.muted}`}>Loading firms…</p> : !firms.length ? <p className={`mt-6 text-sm ${s.muted}`}>No firms found for {q || 'this place'}. This section hides itself on the live page.</p> : (
        <ul className="mt-6 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">{firms.map(f => (
          <li key={f.id}><button type="button" disabled={edit} onClick={() => onGo(`/surveyor/${encodeURIComponent(f.slug)}`)} className={`w-full h-full text-left p-5 ${s.card} hover:brightness-110`}>
            <p className="font-bold">{f.name}</p>
            <p className={`mt-1 text-sm ${s.muted}`}>{f.coverage.label}</p>
            <p className={`mt-2 text-xs ${s.muted}`}>{f.intake.label}</p>
            {f.credentialEvidence === 'current' && <p className={`mt-2 inline-flex items-center gap-1 text-xs font-bold ${s.accent}`}><BadgeCheck className="w-3.5 h-3.5" />License checked</p>}
          </button></li>))}</ul>
      )}
      {!edit && <button type="button" onClick={onMore} className={`mt-6 h-11 px-5 rounded-lg font-bold ${s.ghost}`}>See every firm near {q}</button>}
    </div></section>
  );
};

const JobsList: React.FC<{ b: Block; s: Skin; wrap: string; state: string; roles?: string; onGo: (p: string) => void; onMore: () => void; edit: boolean; e: (...p: (string | number)[]) => ((v: string) => void) | undefined }> = ({ b, s, wrap, state, roles, onGo, onMore, edit, e }) => {
  const [list, setList] = useState<JobLite[] | null>(null);
  useEffect(() => { let live = true; jobsFor(state, roles).then(j => live && setList(j.slice(0, 8))).catch(() => live && setList([])); return () => { live = false; }; }, [state, roles]);
  return (
    <section className={`${s.section} py-14 md:py-20`}><div className={wrap}>
      <H2 b={b} ph="Open jobs" />
      {(edit || b.d.subhead) && <p className={`mt-2 ${s.body}`}><E v={b.d.subhead} on={e('subhead')} ph="Subhead" multi /></p>}
      {!list ? <p className={`mt-6 text-sm ${s.muted}`}>Loading jobs…</p> : !list.length ? <p className={`mt-6 ${s.body}`}>No matching jobs are open right now. Set up an alert and you'll hear when one is posted.</p> : (
        <ul className="mt-6 grid md:grid-cols-2 gap-3">{list.map(j => (
          <li key={j.id}><button type="button" disabled={edit} onClick={() => onGo(`/job/${encodeURIComponent(j.slug)}`)} className={`w-full text-left p-4 ${s.card} hover:brightness-110`}>
            <p className="font-bold">{j.title}</p><p className={`mt-1 text-sm ${s.muted}`}>{[j.companyName, j.location].filter(Boolean).join(' · ')}</p>
          </button></li>))}</ul>
      )}
      {!edit && <button type="button" onClick={onMore} className={`mt-6 h-11 px-5 rounded-lg font-bold ${s.ghost}`}>See all jobs</button>}
    </div></section>
  );
};

/** Real quotes from firms on Surveyor Scout for this state and project type. Hidden until 5 quotes from 3 firms exist. */
const PriceRange: React.FC<{ b: Block; s: Skin; wrap: string; state: string; project: string; label: string; edit: boolean }> = ({ b, s, wrap, state, project, label, edit }) => {
  const [q, setQ] = useState<{ n: number; low?: number; mid?: number; high?: number } | null>(null);
  useEffect(() => { let live = true; if (!state || !project) { setQ({ n: 0 }); return; } quotes(state, project).then(r => live && setQ(r)); return () => { live = false; }; }, [state, project]);
  if (!q || (!q.n && !edit)) return null;
  return (
    <section className={`${s.section} py-12`}><div className={wrap}>
      <H2 b={b} ph={`What ${label.toLowerCase()} quotes look like here`} />
      {q.n ? (
        <>
          <div className="mt-5 flex flex-wrap gap-10">
            <div><p className={`text-4xl font-extrabold ${s.accent}`}>{money(q.low!)}–{money(q.high!)}</p><p className={`text-sm ${s.muted}`}>middle half of recent quotes</p></div>
            <div><p className={`text-4xl font-extrabold ${s.accent}`}>{money(q.mid!)}</p><p className={`text-sm ${s.muted}`}>median quote</p></div>
          </div>
          <p className={`mt-4 text-xs ${s.muted}`}>From {q.n} quotes firms sent through Surveyor Scout in {state} in the last 12 months, with no firm named. Your price depends on the lot, records and terrain.</p>
        </>
      ) : <p className={`mt-3 text-sm ${s.muted}`}>Not enough quotes yet (it needs 5 from at least 3 firms in {state || 'this state'}). This section hides itself on the live page until then.</p>}
    </div></section>
  );
};
