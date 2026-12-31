import React, { useState } from 'react';
import { Checks, ErrorLine, Field, Toggle, grid, panel, primary, secondary } from './ExchangeFields.tsx';
import { dollars, exchangeWrite, labelStatus } from './exchange.ts';

export function TransferCard({ match, config, reload, staff = false }: any) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mode, setMode] = useState('');
  const [note, setNote] = useState('');
  const [condition, setCondition] = useState(match.receipt?.condition || '');
  const [quantity, setQuantity] = useState(String(match.receipt?.quantity ?? match.terms?.quantity ?? 0));
  const [returned, setReturned] = useState('');
  const [checks, setChecks] = useState<string[]>([]);
  const [barriers, setBarriers] = useState<string[]>(match.outcome?.barriers || []);
  const [discrepancy, setDiscrepancy] = useState(false);
  const [use, setUse] = useState(match.outcome?.use || '');
  const [inService, setInService] = useState(String(match.outcome?.inService ?? match.received ?? 0));
  const [consent, setConsent] = useState(!!match.outcome?.consent);
  const [accounted, setAccounted] = useState(false);
  const terms = match.terms;
  const status = match.status;
  const accepted = Array.isArray(match.accepted) ? match.accepted : Object.keys(match.accepted || {});
  const donor = match.side === 'donor', recipient = match.side === 'recipient';
  async function act(action: string, details: Record<string, any> = {}) {
    setBusy(true);
    setError('');
    try {
      const result = await exchangeWrite({ action, id: match.id, rev: match.rev, ...details });
      setMode('');
      if (result.conflict) setError(result.conflict);
      reload();
    } catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  }
  const button = (label: string, next: string) => <button type="button" className={secondary} disabled={busy} onClick={() => { setMode(next); setNote(''); }}>{label}</button>;
  const is = (...statuses: string[]) => statuses.includes(status);
  const submit = (label: string, action: string, details: any) => <button type="button" className={primary} disabled={busy} onClick={() => act(action, details)}>{busy ? 'Saving…' : label}</button>;
  return <article className={panel + ' space-y-3'}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-lg font-bold text-white">{match.equipment} <span className="font-normal text-slate-400">→</span> {match.need}</h3>
      <span className="rounded-full border border-teal-400/40 bg-teal-950 px-3 py-1 text-xs font-bold text-teal-100">{labelStatus(status)}</span>
    </div>
    <ErrorLine text={error} />
    {match.result && <>
      <p className="text-sm text-slate-200">Match score {match.result.score}/100</p>
      {match.result.reasons.length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm text-slate-300">{match.result.reasons.map((r: string) => <li key={r}>{r}</li>)}</ul>}
      {match.result.questions.length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm text-amber-200">{match.result.questions.map((q: any) => <li key={q.key}>{q.text}</li>)}</ul>}
      {match.result.conflicts?.length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm text-red-200">{match.result.conflicts.map((r: string) => <li key={r}>{r}</li>)}</ul>}
    </>}
    {terms && <div className="space-y-2 rounded-xl border border-slate-700 p-3 text-sm">
      <p className="font-semibold text-white">{terms.quantity} {terms.quantity === 1 ? 'unit' : 'units'} · {terms.method}{terms.date && ' · ' + terms.date}</p>
      {match.deadline && <p className="text-slate-300">Reservation deadline {new Date(match.deadline).toLocaleString()}</p>}
      <p className="text-slate-300">Known placement cost {dollars(terms.knownCost)}</p>
      {!!terms.missingCosts.length && <p className="text-amber-200">Unknown costs · {terms.missingCosts.join(', ')}</p>}
      <dl className="grid gap-1 sm:grid-cols-[auto_1fr] sm:gap-x-3">
        {['pickup', 'shipping', 'packing', 'inspection', 'calibration', 'meeting'].filter(key => terms[key]).map(key =>
          <React.Fragment key={key}><dt className="capitalize text-slate-400">{key}</dt><dd className="break-words text-slate-200">{terms[key]}</dd></React.Fragment>)}
      </dl>
      {is('proposed') && <p className="text-slate-300">{accepted.length} of 2 parties accepted these terms.</p>}
    </div>}
    {match.contacts && <details className="rounded-xl border border-slate-700 p-3">
      <summary className="cursor-pointer font-semibold text-teal-200">Private handoff contacts</summary>
      <div className={grid + ' mt-3'}>{Object.entries(match.contacts).map(([role, value]: [string, any]) =>
        <div key={role} className="break-words text-sm text-slate-300"><p className="font-bold capitalize text-white">{role}</p>
          <p>{value.contact}</p><p>{value.email}</p><p>{value.location}</p>
        </div>)}</div>
    </details>}
    {match.note && is('disputed', 'cancellation', 'declined') && <p className="whitespace-pre-wrap text-sm text-slate-200">{match.note}</p>}
    {match.tracking && <p className="break-words text-sm text-slate-300">Handoff note · {match.tracking}</p>}
    {is('completed') && <div className="rounded-xl border border-teal-400/35 bg-teal-950/30 p-3 text-sm text-slate-200">
      <h4 className="font-bold text-white">Equipment transfer acknowledgment</h4>
      <p>{match.received} confirmed received · {match.receipt?.condition} · {new Date(match.completedAt).toLocaleDateString()}</p>
      <p>{terms?.method}{terms?.date && ' · ' + terms.date}</p>
      <p>{match.outcome ? match.outcome.inService + ' confirmed in service' : 'Service follow-up pending'}</p>
      {match.resolution && <p>Case resolution · {match.resolution.reason}</p>}
    </div>}
    {!staff && <div className="flex flex-wrap gap-2">
      {is('proposed') && !accepted.includes(match.side) && <>
        {submit('Accept these terms', 'accept', { termsVersion: match.termsVersion || match.rev })}
        {button('Decline match', 'decline')}
      </>}
      {donor && is('reserved') && button('Complete checklist', 'ready')}
      {donor && is('ready') && button(terms.method === 'Shipping' ? 'Mark shipped' : 'Mark handed off', 'handoff')}
      {recipient && is('shipped', 'picked_up') && button('Confirm receipt', 'receive')}
      {is('reserved', 'ready', 'picked_up', 'shipped') && button('Request cancellation', 'cancel')}
      {recipient && is('completed') && button(match.outcome ? 'Update service follow-up' : 'Report equipment in service', 'followup')}
    </div>}
    {staff && is('disputed', 'cancellation') && button('Resolve case', 'resolve')}
    {staff && is('completed') && match.outcome?.consent && button('Review consented story', 'story')}
    {mode && <div className="space-y-3 rounded-xl border border-slate-700 bg-slate-950/70 p-3">
      {mode === 'ready' && <Checks label="Transfer checklist" options={config.checks} value={checks} onChange={setChecks} />}
      {['receive', 'resolve'].includes(mode) && <div className={grid}>
        <Field label="Quantity received" value={quantity} type="number" min={0} max={terms.quantity} onChange={setQuantity} />
        <Field label="Actual condition" value={condition} options={config.conditions} onChange={setCondition} />
      </div>}
      {mode === 'receive' && <Toggle label="Report a missing component or another discrepancy" value={discrepancy} onChange={setDiscrepancy} />}
      {mode === 'resolve' && <>
        <Field label="Unreceived units confirmed safe to return to donor inventory" value={returned} type="number" min={0} onChange={setReturned} />
        <Toggle label="All shipped or collected units are accounted for, including any units permanently unavailable" value={accounted} onChange={setAccounted} />
      </>}
      {mode === 'followup' && <>
        <Field label="Units in service" value={inService} type="number" min={0} max={match.received} onChange={setInService} />
        <Field label="What does the equipment now support?" area value={use} onChange={setUse} />
        <Checks label="Barriers to use" options={[...config.costs, 'Compatibility', 'Condition', 'Other']} value={barriers} onChange={setBarriers} />
        <Toggle label="I consent to staff publishing an approved impact story" value={consent} onChange={setConsent} />
      </>}
      {mode !== 'ready' && <Field label={{
        resolve: 'Resolution and evidence', handoff: 'Tracking or handoff note', receive: 'Condition and discrepancy notes',
        cancel: 'Reason for cancellation', decline: 'Reason (optional)', followup: 'Private follow-up notes', story: 'Approved public story',
      }[mode]} value={note} area onChange={setNote} />}
      {mode === 'story' && <Toggle label="This exact public text was approved by the participant for publication" value={accounted} onChange={setAccounted} />}
      <div className="flex flex-wrap gap-2">
        {submit({
          ready: 'Mark ready', handoff: 'Record handoff', receive: 'Record receipt', cancel: 'Send cancellation request',
          decline: 'Decline', followup: 'Save follow-up', resolve: 'Record resolution', story: 'Publish story',
        }[mode] || 'Save', mode, {
          checklist: checks, quantity: mode === 'followup' ? (inService === '' ? null : Number(inService)) : quantity === '' ? null : Number(quantity),
          condition, discrepancy, note, use, barriers, consent, accounted, returned: returned === '' ? null : Number(returned), story: note, checked: accounted,
        })}
        {button('Back', '')}
      </div>
    </div>}
  </article>;
}
