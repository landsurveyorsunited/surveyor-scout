import React, { useCallback, useEffect, useState } from 'react';
import { STATES } from '../../services/orgService.ts';
import { matching, TOOL_LABELS, SPEC_LABELS, EMPLOYMENT, AVAILABILITY_LABELS, FIELD_LABELS, stateName, credName } from '../../services/matching.ts';
import { ROLE_FAMILY_LABELS, WORK_STYLE_LABELS, TRAVEL_LABELS } from '../../services/jobsV2.ts';
import { Field, btnSecondary, btnDanger, inputCls } from '../Org/ui.tsx';

/** Form state keys added for Job Matches; read and written by SeekerHub's Preferences form. */
export const matchFormFrom = (p: any) => ({
  tools: p.tools || [], employment: p.employment || [], availability: p.availability || '', preferredStates: p.preferredStates || [], relocate: !!p.relocate,
  strict: { role: false, loc: false, pay: false, ws: !!p.dealBreakers?.onlyMyWorkStyles, lic: false, ...(p.strict || {}) }, discover: !!p.discover, paused: !!p.paused,
  discoverFields: p.discoverFields || Object.keys(FIELD_LABELS),
});
export const matchBody = (f: any) => ({ tools: f.tools, employment: f.employment, availability: f.availability || null, preferredStates: f.preferredStates, relocate: f.relocate, strict: f.strict,
  discover: f.discover, paused: f.paused, discoverFields: f.discoverFields });

const Chips: React.FC<{ value: string[]; labels: Record<string, string>; keys?: string[]; onChange: (v: string[]) => void; label: string }> = ({ value, labels, keys, onChange, label }) => (
  <div role="group" aria-label={label} className="flex flex-wrap gap-2">{(keys || Object.keys(labels)).map((k) => (
    <button key={k} type="button" aria-pressed={value.includes(k)} onClick={() => onChange(value.includes(k) ? value.filter((x) => x !== k) : [...value, k])}
      className={`px-3 min-h-[34px] rounded-full text-xs font-bold border focus-visible:ring-2 focus-visible:ring-brand-accent outline-none ${value.includes(k) ? 'bg-brand-accent text-black border-brand-accent' : 'border-gray-600 text-gray-300'}`}>{labels[k] || k}</button>
  ))}</div>
);

/** Consent block: three separate choices. */
export const MatchConsent: React.FC<{ f: any; setF: (f: any) => void }> = ({ f, setF }) => (
  <>
    <label className="flex items-start gap-2 text-sm text-gray-200"><input type="checkbox" className="mt-1 accent-[#ff9900] w-4 h-4" checked={f.recommend} onChange={(e) => setF({ ...f, recommend: e.target.checked, alerts: e.target.checked && f.alerts })} />
      <span>Recommend jobs to me<span className="block text-xs text-gray-400">Uses your preferences on our server. Private: employers never see your matches or scores. Turning it off removes your matches.</span></span></label>
    <label className="flex items-start gap-2 text-sm text-gray-200"><input type="checkbox" className="mt-1 accent-[#ff9900] w-4 h-4" checked={f.discover} onChange={(e) => setF({ ...f, discover: e.target.checked })} />
      <span>Let verified employers discover my profile<span className="block text-xs text-gray-400">Separate from recommendations. Verified companies see only the sections you choose below, never your name or contact details until you accept a request.</span></span></label>
    <label className={`flex items-start gap-2 text-sm ${f.recommend ? 'text-gray-200' : 'text-gray-400'}`}><input type="checkbox" className="mt-1 accent-[#ff9900] w-4 h-4" disabled={!f.recommend} checked={f.alerts} onChange={(e) => setF({ ...f, alerts: e.target.checked })} />
      <span>Notify me about new matches and saved-search jobs<span className="block text-xs text-gray-400">Sent to your websim inbox. Turning it off cancels anything not yet sent.</span></span></label>
    {f.recommend && f.alerts && <label className="block text-xs text-gray-300 ml-6">How often
      <select className={`${inputCls} mt-1 w-56`} value={f.alertFrequency} onChange={(e) => setF({ ...f, alertFrequency: e.target.value })}>
        <option value="instant">Right away</option><option value="daily">Daily digest</option><option value="weekly">Weekly digest</option><option value="in_app">In-app only (no notifications)</option></select></label>}
  </>
);

/** Extra preferences used by Job Matches, plus discovery controls. Rendered inside the Preferences form. */
export const MatchSettings: React.FC<{ f: any; setF: (f: any) => void }> = ({ f, setF }) => {
  const strict = (k: string, label: string) => (
    <label key={k} className="flex items-center gap-2 text-sm text-gray-200"><input type="checkbox" className="accent-[#ff9900] w-4 h-4" checked={!!f.strict[k]} onChange={(e) => setF({ ...f, strict: { ...f.strict, [k]: e.target.checked } })} />{label}</label>
  );
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Availability"><select className={inputCls} value={f.availability} onChange={(e) => setF({ ...f, availability: e.target.value })}><option value="">Not set</option>{Object.entries(AVAILABILITY_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Other places you'd work (states)" hint="Hold Ctrl/⌘ to pick several">
          <select multiple className={`${inputCls} h-24`} value={f.preferredStates} onChange={(e) => setF({ ...f, preferredStates: [...e.target.selectedOptions].map((o) => o.value) })}>{STATES.map((s) => <option key={s} value={s}>{stateName(s)}</option>)}</select></Field>
      </div>
      <label className="flex items-center gap-2 text-sm text-gray-200"><input type="checkbox" className="accent-[#ff9900] w-4 h-4" checked={f.relocate} onChange={(e) => setF({ ...f, relocate: e.target.checked })} />I'm willing to relocate</label>
      <div><p className="text-xs font-semibold text-gray-300 mb-2">Employment type</p><Chips label="Employment type" value={f.employment} labels={Object.fromEntries(EMPLOYMENT.map((e) => [e, e]))} onChange={(employment) => setF({ ...f, employment })} /></div>
      <div><p className="text-xs font-semibold text-gray-300 mb-2">Software and equipment</p><Chips label="Software and equipment" value={f.tools} labels={TOOL_LABELS} onChange={(tools) => setF({ ...f, tools })} /></div>
      <fieldset className="space-y-1"><legend className="text-xs font-semibold text-gray-300 mb-1">Strict preferences (otherwise flexible)</legend>
        <p className="text-xs text-gray-400">Strict hides jobs that clearly conflict. Flexible keeps them, flagged as details to confirm. Unknown details never hide a job.</p>
        {strict('role', 'Only my target roles')}{strict('loc', 'Only within my radius or places I chose')}{strict('ws', 'Only my work styles')}{strict('pay', 'Only pay at or above my minimum')}{strict('lic', 'Only jobs I hold the required license for')}
      </fieldset>
    </>
  );
};

/** Discovery: which sections companies see, a live preview, pause, and blocked companies. */
export const DiscoverySettings: React.FC<{ f: any; setF: (f: any) => void; savedAt?: string | null }> = ({ f, setF, savedAt }) => {
  const [preview, setPreview] = useState<any>(null);
  const [blocks, setBlocks] = useState<{ companyId: string; name: string }[]>([]);
  const load = useCallback(() => { matching.preview().then(setPreview).catch(() => setPreview(null)); matching.blocks().then((r) => setBlocks(r.blocks)).catch(() => {}); }, []);
  useEffect(load, [load, savedAt]);
  const c = preview?.card;
  return (
    <fieldset className="p-4 rounded-xl border border-gray-700 space-y-3">
      <legend className="px-1 text-sm font-bold text-white">Employer discovery</legend>
      {!f.discover ? <p className="text-sm text-gray-400">Off. Companies can't find your profile; they only see you if you apply. Recommendations keep working.</p> : <>
        <label className="flex items-center gap-2 text-sm text-gray-200"><input type="checkbox" className="accent-[#ff9900] w-4 h-4" checked={f.paused} onChange={(e) => setF({ ...f, paused: e.target.checked })} />Pause discovery for now</label>
        <div><p className="text-xs font-semibold text-gray-300 mb-2">Sections verified companies may see</p>
          <div className="space-y-1">{Object.entries(FIELD_LABELS).map(([k, l]) => (
            <label key={k} className="flex items-center gap-2 text-sm text-gray-200"><input type="checkbox" className="accent-[#ff9900] w-4 h-4" checked={f.discoverFields.includes(k)}
              onChange={(e) => setF({ ...f, discoverFields: e.target.checked ? [...f.discoverFields, k] : f.discoverFields.filter((x: string) => x !== k) })} />{l}</label>))}</div>
          <p className="text-xs text-gray-400 mt-1">Never shared: your name, photo, contact details, age, education dates, pay minimum and match scores. Companies can't filter on sections you hide.</p></div>
      </>}
      {c && <div className="p-3 rounded-lg bg-gray-900/70 border border-gray-700 text-xs text-gray-300" aria-label="What a company sees">
        <p className="font-bold text-white text-sm">What a verified company sees {preview.discoverable ? '' : '(not visible right now)'}</p>
        <p className="mt-1 font-bold">{c.alias}</p>
        {c.roles?.length > 0 && <p>Roles: {c.roles.map((r: string) => ROLE_FAMILY_LABELS[r] || r).join(', ')}</p>}
        {c.market !== undefined && <p>Area: {c.market || 'not set'}{c.states?.length ? ` · also ${c.states.map(stateName).join(', ')}` : ''}{c.relocate ? ' · open to relocating' : ''}</p>}
        {c.availability && <p>Availability: {AVAILABILITY_LABELS[c.availability]}</p>}
        {(c.spec?.length > 0 || c.tools?.length > 0) && <p>Skills: {[...c.spec.map((s: string) => SPEC_LABELS[s] || s), ...c.tools.map((t: string) => TOOL_LABELS[t] || t)].join(', ')}</p>}
        {c.licenses?.length > 0 && <p>Licenses: {c.licenses.map((l: any) => `${l.jur === 'ANY' ? '' : `${l.jur} `}${credName(l.kind)} (${l.verified ? 'verified' : 'self-reported'})`).join(', ')}</p>}
        {(c.ws?.length > 0 || c.maxTravel || c.emp?.length > 0) && <p>Work: {[...(c.ws || []).map((w: string) => WORK_STYLE_LABELS[w]), c.maxTravel && TRAVEL_LABELS[c.maxTravel], ...(c.emp || [])].filter(Boolean).join(', ')}</p>}
        <p className="mt-1 text-gray-500">Reflects your saved preferences. Save to update it.</p>
      </div>}
      {blocks.length > 0 && <div><p className="text-xs font-semibold text-gray-300 mb-1">Blocked companies</p>
        <ul className="space-y-1">{blocks.map((b) => <li key={b.companyId} className="flex items-center gap-2 text-sm text-gray-200">{b.name}<button type="button" className={btnDanger} onClick={async () => { await matching.block(b.companyId, false).catch(() => {}); load(); }}>Unblock</button></li>)}</ul></div>}
      <p className="text-xs text-gray-400">Block a company from any request it sends you. Changes apply immediately, including to shortlists companies already saved.</p>
      <button type="button" className={btnSecondary} onClick={load}>Refresh preview</button>
    </fieldset>
  );
};
