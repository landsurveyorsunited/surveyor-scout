import React, { useCallback, useEffect, useState } from 'react';
import { Notice, LoadingBlock, Field, StatusChip, fmtDate } from '../Org/ui.tsx';
import { tap, cardActions } from './ResponsiveTable.tsx';
import { LoadError, btnPrimary, btnSecondary, btnSmall, inputCls, errText } from './dirUi.tsx';
import { dirImport, MAPPED_STATUSES, type StateRule, type RuleAiField, type RuleAiResult } from '../../services/dirImport.ts';
import { RuleAiPanel, RecheckDue, AiSource, CHECK_LABEL } from './DirRuleAi.tsx';
import { PILOT_STATE_RULES } from '../../data/pilotStateRules.js';

const TEXT_FIELDS: [keyof StateRule, string, string?][] = [
  ['regulator', 'Regulator'],
  ['rulesUrl', 'Official rules URL'],
  ['firmLookupUrl', 'Firm lookup URL'],
  ['individualLookupUrl', 'Individual license lookup URL'],
  ['organizationFilingSource', 'Organization filing source'],
  ['businessRegistryUrl', 'Business registry URL'],
  ['bulkAccess', 'Bulk access'],
];

type MapRow = { raw: string; mapped: string };

const RuleForm: React.FC<{ rule: StateRule; onSaved: (r: StateRule) => void; onCancel: () => void; lastCheck?: RuleAiResult | null; onChecked: (r: RuleAiResult) => void }> = ({ rule, onSaved, onCancel, lastCheck, onChecked }) => {
  const [f, setF] = useState<StateRule>({ ...rule });
  const [map, setMap] = useState<MapRow[]>(() => Object.entries(rule.statusMap || {}).map(([raw, mapped]) => ({ raw, mapped })));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k: keyof StateRule, v: any) => setF((x) => ({ ...x, [k]: v }));
  const setRow = (i: number, patch: Partial<MapRow>) => setMap((m) => m.map((r, n) => (n === i ? { ...r, ...patch } : r)));
  // Researched draft for an empty pilot register: fills the form only; staff check it and save.
  const draft = !rule.ruleVersion ? (PILOT_STATE_RULES as Record<string, any>)[rule.state] : null;
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [aiSrc, setAiSrc] = useState<Record<string, RuleAiField>>({});
  const [aiDrafted, setAiDrafted] = useState(false);
  const useAi = (k: string, src: RuleAiField) => { set(k as keyof StateRule, src.value); setAiSrc((m) => ({ ...m, [k]: src })); };
  const useStatus = (raw: string, mapped: string) => setMap((m) => [...m.filter((r) => r.raw !== raw), { raw, mapped }]);
  // A draft fills only blank fields, so nothing staff typed is overwritten; the rest stay as suggestions to Use.
  const applyDraft = (res: RuleAiResult) => {
    const blank = Object.entries(res.fields || {}).filter(([k]) => !String((f as any)[k] || '').trim());
    if (!blank.length && !(res.statusMap || []).length) return;
    for (const [k, src] of blank) useAi(k, src);
    for (const s of res.statusMap || []) if (!map.some((r) => r.raw === s.raw)) useStatus(s.raw, s.mapped);
    const d = new Date(), pad = (n: number) => String(n).padStart(2, '0');
    setF((x) => ({
      ...x,
      ...Object.fromEntries(blank.map(([k, src]) => [k, src.value])),
      ruleVersion: x.ruleVersion || `${d.getFullYear()}.${pad(d.getMonth() + 1)}-ai-draft`,
      inspectedOn: x.inspectedOn || `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      notes: [x.notes, `AI draft from: ${(res.pages || []).filter((p) => !p.error).map((p) => p.finalUrl || p.url).join(', ')}`].filter(Boolean).join('\n'),
    }));
    setAiDrafted(true);
  };
  const loadDraft = () => {
    const { reviewer, statusMap, ...fields } = draft;
    setF((x) => ({ ...x, ...fields }));
    setMap(Object.entries(statusMap || {}).map(([raw, mapped]) => ({ raw, mapped: String(mapped) })));
    setDraftLoaded(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      const statusMap: Record<string, string> = {};
      for (const r of map) if (r.raw.trim()) statusMap[r.raw.trim()] = r.mapped;
      const { state, reviewedBy, reviewedAt, ...body } = f;
      const r = await dirImport.saveRule(rule.state, { ...body, recheckDays: Number(f.recheckDays) || undefined, statusMap });
      onSaved(r.rule);
    } catch (e2) { setErr(errText(e2)); }
    finally { setBusy(false); }
  };

  return (
    <form onSubmit={save} className="space-y-3 rounded-xl border border-brand-accent/40 bg-gray-900/60 p-3 md:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-base font-bold text-white">{rule.state} rule</h4>
        {draft && <button type="button" onClick={loadDraft} className={`${btnSmall} bg-gray-800 text-gray-200`}>Load draft</button>}
      </div>
      {aiDrafted && <Notice tone="warn">AI draft, not reviewed. Each AI field shows the quote and page it came from: open the page, check it, fix or clear what's wrong, then save.</Notice>}
      <RuleAiPanel saved={rule} form={f} mapped={new Set(map.map((r) => r.raw))} lastCheck={lastCheck} onUse={useAi} onUseStatus={useStatus} onDraft={applyDraft} onChecked={onChecked} />
      {draftLoaded && <Notice tone="warn">Draft from research on {draft.inspectedOn}, not reviewed. Check each field against the sources in Notes, fill what's blank, then save.</Notice>}
      <div className="grid md:grid-cols-2 gap-3">
        <Field label="Rule version"><input className={inputCls} required value={f.ruleVersion || ''} onChange={(e) => set('ruleVersion', e.target.value)} placeholder="2027.1" /></Field>
        <Field label="Inspected on"><input type="date" className={inputCls} value={f.inspectedOn || ''} onChange={(e) => set('inspectedOn', e.target.value)} /></Field>
        {TEXT_FIELDS.map(([k, l]) => (
          <Field key={k} label={l} hint={aiSrc[k] && <AiSource src={aiSrc[k]} />}><input className={inputCls} value={(f[k] as string) || ''} onChange={(e) => set(k, e.target.value)} required={k === 'regulator' || k === 'rulesUrl'} /></Field>
        ))}
        <Field label="Recheck every (days)" hint="14–365"><input type="number" min={14} max={365} className={inputCls} value={f.recheckDays ?? ''} onChange={(e) => set('recheckDays', e.target.value)} /></Field>
      </div>
      <Field label="Notes" hint={aiSrc.notes && <AiSource src={aiSrc.notes} />}><textarea rows={3} className={inputCls} value={f.notes || ''} onChange={(e) => set('notes', e.target.value)} /></Field>

      <div className="space-y-2">
        <p className="text-xs font-semibold text-gray-300">Status wording → mapped status</p>
        {map.map((r, i) => (
          <div key={i} className="flex flex-wrap md:flex-nowrap gap-2 items-center">
            <input className={`${inputCls} md:flex-1`} aria-label="Status as the regulator shows it" placeholder="Exact wording, e.g. Current" value={r.raw} onChange={(e) => setRow(i, { raw: e.target.value })} />
            <select className={`${inputCls} flex-1 md:flex-none md:w-40`} aria-label="Mapped status" value={r.mapped} onChange={(e) => setRow(i, { mapped: e.target.value })}>
              {MAPPED_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <button type="button" onClick={() => setMap((m) => m.filter((_, n) => n !== i))} className={`${btnSmall} text-gray-400 hover:text-white border border-gray-700`} aria-label={`Remove ${r.raw || 'row'}`}>Remove</button>
          </div>
        ))}
        <button type="button" onClick={() => setMap((m) => [...m, { raw: '', mapped: 'active' }])} className={`${btnSmall} bg-gray-800 text-gray-200`}>Add wording</button>
      </div>

      {err && <Notice tone="error">{err}</Notice>}
      <div className={`flex flex-wrap gap-2 ${cardActions}`}>
        <button type="submit" disabled={busy} className={btnPrimary}>{busy ? 'Saving…' : 'Save rule'}</button>
        <button type="button" onClick={onCancel} className={btnSecondary}>Cancel</button>
      </div>
    </form>
  );
};

export const DirStateRules: React.FC = () => {
  const [rules, setRules] = useState<StateRule[] | null>(null);
  const [err, setErr] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [saved, setSaved] = useState('');
  const [checks, setChecks] = useState<Record<string, RuleAiResult>>({});
  useEffect(() => { dirImport.ruleChecks().then((r) => setChecks(Object.fromEntries(r.checks.map((c) => [c.state, c])))).catch(() => { /* chips just don't show */ }); }, []);
  const checked = (state: string, r: RuleAiResult) => setChecks((m) => ({ ...m, [state]: r }));

  const load = useCallback(async () => {
    setErr('');
    try { setRules((await dirImport.rules()).rules); } catch (e) { setErr(errText(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (err && !rules) return <LoadError what="state rules" error={err} onRetry={load} />;
  if (!rules) return <LoadingBlock label="Loading state rules" />;
  const setCount = rules.filter((r) => r.ruleVersion).length;
  const current = rules.find((r) => r.state === editing);

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-300">{setCount} of {rules.length} states have a rule.</p>
      {saved && <Notice tone="success">{saved}</Notice>}
      <RecheckDue rules={rules} checks={checks} onChecked={checked} />
      {current && <RuleForm key={current.state} rule={current} lastCheck={checks[current.state]} onChecked={(r) => checked(current.state, r)} onCancel={() => setEditing(null)}
        onSaved={(r) => { setRules((all) => all!.map((x) => (x.state === r.state ? r : x))); setEditing(null); setSaved(`${r.state} rule ${r.ruleVersion} saved.`); }} />}
      <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        {rules.map((r) => (
          <li key={r.state}>
            <button onClick={() => { setSaved(''); setEditing(r.state); }} aria-pressed={editing === r.state}
              className={`w-full text-left rounded-lg border px-3 py-2 ${tap} ${editing === r.state ? 'border-brand-accent bg-brand-accent/10' : r.ruleVersion ? 'border-gray-800 bg-gray-900/60 hover:border-gray-600' : 'border-amber-500/30 bg-amber-500/5 hover:border-amber-500/60'}`}>
              <span className="block text-sm font-bold text-white">{r.state} <span className={`text-xs font-normal ${r.ruleVersion ? 'text-emerald-300' : 'text-amber-300'}`}>{r.ruleVersion ? `v${r.ruleVersion}` : 'not set'}</span></span>
              {r.ruleVersion && <span className="block text-xs text-gray-400 truncate">{r.regulator}{r.reviewedAt ? ` · ${fmtDate(r.reviewedAt)}` : ''}</span>}
              {checks[r.state]?.status && <span className="block mt-1"><StatusChip tone={CHECK_LABEL[checks[r.state].status!][1]}>{CHECK_LABEL[checks[r.state].status!][0]}</StatusChip></span>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};
