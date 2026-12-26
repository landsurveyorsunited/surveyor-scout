import React from 'react';
import { MapPin, Ruler, FileCheck2, Home, Users, Scale } from 'lucide-react';
import type { LpPage, LpFacts, Tool, Handoff } from '../../services/toolsService.ts';
import { LeadForm, LeadTheme } from './LeadForm.tsx';
import { ToolFrame } from './ToolFrame.tsx';

export const TEMPLATE_ORDER: Record<string, string[]> = {
  'field-report': ['hero', 'law', 'steps', 'stats', 'tool', 'lead', 'faq', 'cta'],
  'map-first': ['hero', 'tool', 'stats', 'steps', 'lead', 'faq'],
  neighborly: ['hero', 'steps', 'tool', 'faq', 'law', 'lead', 'cta'],
};

interface Skin {
  page: string; section: string; h1: string; h2: string; body: string; muted: string; accent: string; card: string;
  button: string; ghost: string; lead: LeadTheme; font?: React.CSSProperties; headFont?: React.CSSProperties;
}
const SKINS: Record<string, Skin> = {
  'field-report': {
    page: 'bg-[#0b1220] text-[#e5ebf5]', section: 'border-t border-[#26344d]',
    h1: 'text-4xl md:text-6xl leading-[1.05] text-[#f4efe3]', h2: 'text-2xl md:text-3xl text-[#f4efe3]', body: 'text-[#c9d3e3]', muted: 'text-[#9aa8bf]',
    accent: 'text-[#f8c35a]', card: 'bg-[#141e31] border border-[#26344d] rounded-md', button: 'bg-[#f59e0b] text-[#0b1220] hover:bg-[#f8c35a]',
    ghost: 'border border-[#f59e0b]/60 text-[#f8c35a] hover:bg-[#f59e0b]/10', lead: 'navy',
    headFont: { fontFamily: 'Georgia, "Times New Roman", serif' },
  },
  'map-first': {
    page: 'bg-gray-950 text-white', section: '',
    h1: 'text-3xl md:text-5xl font-extrabold tracking-tight leading-tight', h2: 'text-2xl md:text-3xl font-extrabold tracking-tight', body: 'text-gray-300', muted: 'text-gray-400',
    accent: 'text-brand-accent', card: 'bg-gray-900/80 border border-gray-800 rounded-2xl', button: 'bg-brand-accent text-black hover:brightness-110',
    ghost: 'border border-gray-700 text-white hover:bg-white/5', lead: 'dark',
  },
  neighborly: {
    page: 'bg-[#fbf8f3] text-stone-800', section: '',
    h1: 'text-4xl md:text-6xl font-extrabold tracking-tight leading-[1.05] text-stone-900', h2: 'text-2xl md:text-3xl font-extrabold tracking-tight text-stone-900', body: 'text-stone-600', muted: 'text-stone-500',
    accent: 'text-emerald-700', card: 'bg-white border border-stone-200 rounded-3xl shadow-sm', button: 'bg-emerald-700 text-white hover:bg-emerald-800',
    ghost: 'border border-stone-300 text-stone-800 hover:bg-stone-100', lead: 'light',
  },
};

export interface LandingViewProps {
  page: LpPage;
  tool: Tool | null;
  projectType: string;
  ctaTarget: Handoff;
  signedIn: boolean;
  onSignIn: () => void;
  onContinue: (q: string, target: Handoff) => void;
  /** Admin preview: no lead form submissions, no sticky bar. */
  preview?: boolean;
}

const scrollToLead = () => document.getElementById('lp-lead')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

function areaQuery(f?: LpFacts) {
  if (!f) return '';
  return f.zip || (f.city ? `${f.city}, ${f.state}` : f.county ? `${f.county} County, ${f.state}` : f.state);
}

function mapSrc(f?: LpFacts) {
  if (!f || f.lat == null || f.lng == null) return null;
  const d = f.city || f.zip ? 0.05 : 0.35;
  const bbox = [f.lng - d * 1.6, f.lat - d, f.lng + d * 1.6, f.lat + d].map(n => n.toFixed(4)).join(',');
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${f.lat.toFixed(5)},${f.lng.toFixed(5)}`;
}

export const LandingView: React.FC<LandingViewProps> = ({ page, tool, projectType, ctaTarget, signedIn, onSignIn, onContinue, preview }) => {
  const tpl = SKINS[page.template] ? page.template : 'field-report';
  const s = SKINS[tpl];
  const copy = page.page.copy;
  const facts = page.page.facts;
  if (!copy) return <div className="p-10 text-center text-gray-400">This page has not been generated yet.</div>;
  const q = areaQuery(facts);
  const go = () => onContinue(q, ctaTarget);
  const wrap = 'max-w-6xl mx-auto px-5 md:px-8';
  const lawText = facts?.fenceLawSummary || (facts?.adversePossessionYears ? `${facts.stateName}: adverse possession generally takes ${facts.adversePossessionYears} years. ${facts.adversePossessionNote || ''}` : '');
  const showLaw = !!(copy.law.body && (facts?.fenceLawCitation || facts?.adversePossessionYears));

  const blocks: Record<string, React.ReactNode> = {
    hero: tpl === 'map-first' ? (
      <section key="hero" className="relative min-h-[520px] md:min-h-[600px] flex items-end">
        {mapSrc(facts)
          ? <iframe title={`Map of ${facts?.place}`} src={mapSrc(facts)!} className="absolute inset-0 w-full h-full border-0 grayscale-[35%] contrast-[1.05]" loading="lazy" />
          : <div className="absolute inset-0 bg-gradient-to-br from-gray-900 via-gray-950 to-black" />}
        <div className="absolute inset-0 bg-gradient-to-t from-gray-950 via-gray-950/70 to-transparent pointer-events-none" />
        <div className={`${wrap} relative w-full pb-10 md:pb-14`}>
          <div className={`max-w-2xl p-6 md:p-8 ${s.card} backdrop-blur-md`}>
            {copy.hero.eyebrow && <p className={`flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest ${s.accent}`}><MapPin className="w-3.5 h-3.5" />{copy.hero.eyebrow}</p>}
            <h1 className={`mt-3 ${s.h1}`}>{copy.hero.headline}</h1>
            <p className={`mt-4 text-lg ${s.body}`}>{copy.hero.subhead}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" onClick={scrollToLead} className={`h-12 px-6 rounded-xl font-bold ${s.button}`}>{copy.hero.cta || 'Get started'}</button>
              <button type="button" onClick={go} className={`h-12 px-6 rounded-xl font-bold ${s.ghost}`}>Browse surveyors</button>
            </div>
          </div>
        </div>
      </section>
    ) : tpl === 'neighborly' ? (
      <section key="hero" className="relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-[28rem] h-[28rem] rounded-full bg-emerald-200/50 blur-3xl" />
        <div className="absolute top-40 -left-24 w-80 h-80 rounded-full bg-amber-200/50 blur-3xl" />
        <div className={`${wrap} relative py-16 md:py-28 text-center`}>
          {copy.hero.eyebrow && <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-stone-200 text-sm font-semibold text-emerald-800"><Home className="w-4 h-4" />{copy.hero.eyebrow}</span>}
          <h1 className={`mt-5 max-w-3xl mx-auto ${s.h1}`}>{copy.hero.headline}</h1>
          <p className={`mt-5 max-w-2xl mx-auto text-lg md:text-xl ${s.body}`}>{copy.hero.subhead}</p>
          <button type="button" onClick={scrollToLead} className={`mt-8 h-14 px-8 rounded-full text-lg font-bold ${s.button}`}>{copy.hero.cta || 'Get a quote'}</button>
        </div>
      </section>
    ) : (
      <section key="hero" className="relative">
        <div className="absolute inset-0 opacity-[0.07] pointer-events-none" style={{ backgroundImage: 'linear-gradient(#f59e0b 1px,transparent 1px),linear-gradient(90deg,#f59e0b 1px,transparent 1px)', backgroundSize: '48px 48px' }} />
        <div className={`${wrap} relative py-14 md:py-24 grid md:grid-cols-[1.4fr_1fr] gap-10 items-center`}>
          <div>
            {copy.hero.eyebrow && <p className={`text-xs font-bold uppercase tracking-[0.25em] ${s.accent}`}>{copy.hero.eyebrow}</p>}
            <h1 className={`mt-4 ${s.h1}`} style={s.headFont}>{copy.hero.headline}</h1>
            <p className={`mt-5 text-lg ${s.body}`}>{copy.hero.subhead}</p>
            <button type="button" onClick={scrollToLead} className={`mt-8 h-12 px-6 rounded-md font-bold ${s.button}`}>{copy.hero.cta || 'Request a survey'}</button>
          </div>
          {facts && (
            <dl className={`${s.card} p-6 font-mono text-sm divide-y divide-[#26344d]`}>
              <p className={`pb-3 text-xs uppercase tracking-widest ${s.accent}`}>Field notes · {facts.place}</p>
              <div className="py-3 flex justify-between gap-4"><dt className={s.muted}>Purpose</dt><dd className="text-right">{facts.purpose}</dd></div>
              {facts.firmsInState > 0 && <div className="py-3 flex justify-between gap-4"><dt className={s.muted}>Firms in {facts.stateName}</dt><dd>{facts.firmsInState.toLocaleString()}</dd></div>}
              {facts.adversePossessionYears && <div className="py-3 flex justify-between gap-4"><dt className={s.muted}>Adverse possession</dt><dd>{facts.adversePossessionYears} yrs</dd></div>}
              {facts.fenceLawCitation && <div className="py-3 flex justify-between gap-4"><dt className={s.muted}>Fence statute</dt><dd className="text-right">{facts.fenceLawCitation}</dd></div>}
            </dl>
          )}
        </div>
      </section>
    ),
    law: showLaw ? (
      <section key="law" className={`${s.section} py-14 md:py-20`}>
        <div className={wrap}>
          <div className={`${s.card} p-6 md:p-10 ${tpl === 'neighborly' ? 'bg-amber-50 border-amber-200' : ''}`}>
            <p className={`flex items-center gap-2 text-xs font-bold uppercase tracking-widest ${s.accent}`}><Scale className="w-4 h-4" />{facts?.stateName} law</p>
            <h2 className={`mt-3 ${s.h2}`} style={s.headFont}>{copy.law.title}</h2>
            <p className={`mt-4 max-w-3xl leading-relaxed ${s.body}`}>{copy.law.body}</p>
            {lawText && <p className={`mt-4 max-w-3xl text-sm ${s.muted}`}>{facts?.fenceLawCitation ? `${facts.fenceLawCitation}. ` : ''}{lawText}{' '}
              {facts?.fenceLawSource && <a href={facts.fenceLawSource} target="_blank" rel="noopener noreferrer" className={`underline ${s.accent}`}>Read the statute</a>}</p>}
            <p className={`mt-4 text-xs ${s.muted}`}>General information, not legal advice. Statutes change; a licensed surveyor or attorney should confirm.</p>
          </div>
        </div>
      </section>
    ) : null,
    steps: copy.steps.items.length ? (
      <section key="steps" className={`${s.section} py-14 md:py-20`}>
        <div className={wrap}>
          <h2 className={s.h2} style={s.headFont}>{copy.steps.title}</h2>
          <ol className="mt-8 grid md:grid-cols-3 gap-5">
            {copy.steps.items.map((it, i) => {
              const Icon = [MapPin, Ruler, FileCheck2][i % 3];
              return (
                <li key={i} className={`${s.card} p-6`}>
                  {tpl === 'field-report'
                    ? <span className={`font-mono text-sm ${s.accent}`}>STEP {String(i + 1).padStart(2, '0')}</span>
                    : <span className={`inline-flex w-11 h-11 items-center justify-center rounded-full ${tpl === 'neighborly' ? 'bg-emerald-100 text-emerald-800' : 'bg-brand-accent/15 text-brand-accent'}`}><Icon className="w-5 h-5" /></span>}
                  <h3 className="mt-3 text-lg font-bold" style={s.headFont}>{it.title}</h3>
                  <p className={`mt-2 ${s.body}`}>{it.body}</p>
                </li>
              );
            })}
          </ol>
        </div>
      </section>
    ) : null,
    stats: facts && facts.firmsInState > 0 ? (
      <section key="stats" className={`${s.section} py-10`}>
        <div className={`${wrap} flex flex-wrap items-center justify-between gap-6`}>
          <div className="flex flex-wrap gap-10">
            <div><p className={`text-4xl font-extrabold ${s.accent}`}>{facts.firmsInState.toLocaleString()}</p><p className={`text-sm ${s.muted}`}>surveying firms listed in {facts.stateName}</p></div>
            {facts.firmsNearby > 0 && <div><p className={`text-4xl font-extrabold ${s.accent}`}>{facts.firmsNearby.toLocaleString()}</p><p className={`text-sm ${s.muted}`}>serve {facts.place}</p></div>}
          </div>
          <button type="button" onClick={go} className={`h-11 px-5 rounded-lg font-bold ${s.ghost}`}><Users className="inline w-4 h-4 mr-2 -mt-0.5" />See them</button>
        </div>
      </section>
    ) : null,
    tool: tool ? (
      <section key="tool" className={`${s.section} py-14 md:py-20`}>
        <div className={wrap}>
          <h2 className={s.h2} style={s.headFont}>{tool.settings.headline || tool.title}</h2>
          {(tool.settings.subhead || tool.description) && <p className={`mt-2 max-w-3xl ${s.body}`}>{tool.settings.subhead || tool.description}</p>}
          <div className={`mt-6 overflow-hidden ${s.card}`}>
            {preview
              ? <div className={`h-56 flex items-center justify-center text-sm ${s.muted}`}>{tool.title} runs here on the live page.</div>
              : <ToolFrame tool={tool} height={Math.min(tool.settings.height || 820, 900)} />}
          </div>
        </div>
      </section>
    ) : null,
    lead: (
      <section key="lead" id="lp-lead" className={`${s.section} py-14 md:py-20 scroll-mt-20`}>
        <div className={`${wrap} grid md:grid-cols-[1fr_1.2fr] gap-10 items-start`}>
          <div>
            <h2 className={s.h2} style={s.headFont}>{copy.lead.title}</h2>
            <p className={`mt-3 ${s.body}`}>{copy.lead.subhead}</p>
          </div>
          <div className={`${s.card} p-5 md:p-6`}>
            {preview
              ? <p className={`text-sm ${s.muted}`}>The lead form appears here on the live page.</p>
              : <LeadForm source={{ kind: 'lp', slug: page.slug }} projectType={projectType} theme={s.lead} button={copy.lead.button}
                  defaults={{ city: facts?.city, state: facts?.state, zip: facts?.zip }} signedIn={signedIn} onSignIn={onSignIn}
                  onContinue={(area) => onContinue(area, ctaTarget)} continueLabel={ctaTarget === 'jobs' ? 'Browse jobs' : 'See surveyors near you'} />}
          </div>
        </div>
      </section>
    ),
    faq: copy.faq.items.length ? (
      <section key="faq" className={`${s.section} py-14 md:py-20`}>
        <div className={`${wrap} max-w-3xl`}>
          <h2 className={s.h2} style={s.headFont}>{copy.faq.title}</h2>
          <div className="mt-6 space-y-3">
            {copy.faq.items.map((it, i) => (
              <details key={i} className={`${s.card} p-5 group`}>
                <summary className="cursor-pointer font-semibold list-none flex justify-between gap-4">{it.q}<span className={`${s.accent} group-open:rotate-45 transition-transform`}>+</span></summary>
                <p className={`mt-3 ${s.body}`}>{it.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    ) : null,
    cta: copy.cta.headline ? (
      <section key="cta" className={`${s.section} py-16 md:py-24`}>
        <div className={`${wrap} text-center`}>
          <h2 className={s.h2} style={s.headFont}>{copy.cta.headline}</h2>
          <p className={`mt-3 max-w-2xl mx-auto ${s.body}`}>{copy.cta.body}</p>
          <button type="button" onClick={go} className={`mt-6 h-12 px-7 rounded-lg font-bold ${tpl === 'neighborly' ? 'rounded-full' : ''} ${s.button}`}>{copy.cta.button || 'Find a surveyor'}</button>
        </div>
      </section>
    ) : null,
  };

  return (
    <div className={`${s.page} ${tpl === 'neighborly' && !preview ? 'pb-20' : ''}`}>
      {(TEMPLATE_ORDER[tpl] || TEMPLATE_ORDER['field-report']).map(id => blocks[id])}
      {tpl === 'neighborly' && !preview && (
        <div className="fixed bottom-0 inset-x-0 z-40 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-white/90 backdrop-blur border-t border-stone-200">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-stone-800 truncate">{copy.hero.headline}</p>
            <button type="button" onClick={scrollToLead} className="shrink-0 h-11 px-5 rounded-full bg-emerald-700 text-white font-bold">{copy.hero.cta || 'Get a quote'}</button>
          </div>
        </div>
      )}
    </div>
  );
};
