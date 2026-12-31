import React, { useState } from 'react';
import { AttachmentList, Checks, ErrorLine, Field, ListField, Toggle, grid, panel, primary, secondary } from './ExchangeFields.tsx';
import { TransferCard } from './TransferCard.tsx';
import { useExchangeData } from './ExchangePage.tsx';
import { dollars, exchangeRead, exchangeWrite, labelStatus } from './exchange.ts';

const SECTIONS = [
  ['verify', 'Verification'], ['review', 'Listings & requests'], ['compat', 'Compatibility'], ['candidates', 'Candidates'],
  ['expiring', 'Reservations'], ['disputes', 'Disputes'], ['stalls', 'Stalled matches'], ['impact', 'Impact'], ['policy', 'Policy'],
] as const;

function useAct(reload: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function act(body: Record<string, any>, done?: () => void) {
    setBusy(true);
    setError('');
    try { const r = await exchangeWrite(body); if (r?.conflict) setError(r.conflict); done?.(); reload(); }
    catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  }
  return { busy, error, act };
}

function History({ id }: { id: string }) {
  const [rows, setRows] = useState<any[] | null>(null);
  const [error, setError] = useState('');
  if (!rows) return <div><button type="button" className={secondary} onClick={() => exchangeRead('audit', { id }).then(r => setRows(r.audit)).catch(e => setError(e.message))}>Audit history</button><ErrorLine text={error} /></div>;
  return <ol className="space-y-1 text-xs text-slate-300">
    {!rows.length && <li>No recorded events.</li>}
    {rows.map(r => <li key={r.id} className="break-words"><b className="text-slate-100">{r.action}</b> · {new Date(r.at).toLocaleString()} · {r.actor || 'system'}
      <details><summary className="cursor-pointer text-slate-400">Details</summary><pre className="whitespace-pre-wrap">{JSON.stringify(JSON.parse(r.detail || '{}'), null, 1)}</pre></details></li>)}
  </ol>;
}

function Facts({ data }: { data: Record<string, any> }) {
  const shown = Object.entries(data).filter(([, v]) => v !== '' && v != null && !(Array.isArray(v) && !v.length) && !(typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length));
  return <dl className="grid gap-x-3 gap-y-1 text-sm sm:grid-cols-[minmax(8rem,auto)_1fr]">
    {shown.map(([k, v]) => <React.Fragment key={k}><dt className="text-slate-400">{k}</dt>
      <dd className="break-words text-slate-200">{Array.isArray(v) ? v.map(x => typeof x === 'object' ? JSON.stringify(x) : x).join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v)}</dd></React.Fragment>)}
  </dl>;
}

function ReviewCard({ record: r, reload }: any) {
  const { busy, error, act } = useAct(reload);
  const isOrg = r.kind === 'org';
  const photos = (r.files || []).filter((f: any) => f.photo);
  const [reason, setReason] = useState('');
  const [title, setTitle] = useState(r.data.title || '');
  const [summary, setSummary] = useState(r.data.summary || '');
  const [checked, setChecked] = useState(false);
  const [needEvidence, setNeedEvidence] = useState(false);
  const [chosen, setChosen] = useState<string[]>(photos.map((f: any) => f.id));
  const publicText = !isOrg && !(r.kind === 'request' && r.data.visibility === 'private');
  const send = (action: string) => act({ action, id: r.id, rev: r.rev, reason, title, summary, checked, needEvidence, photos: chosen });
  return <article className={panel + ' space-y-3'}>
    <p className="text-xs font-bold uppercase tracking-wide text-teal-200">{{ org: 'Organization', offer: 'Equipment offer', request: 'Equipment request' }[r.kind as string]} · {labelStatus(r.status)}{r.data.visibility ? ' · ' + r.data.visibility : ''}</p>
    <h3 className="text-lg font-bold text-white">{r.data.name || r.data.title || 'Untitled'}</h3>
    <details><summary className="cursor-pointer text-sm font-semibold text-slate-200">All submitted fields (private)</summary><div className="mt-2"><Facts data={r.data} /></div></details>
    {r.lines && <ul className="text-sm text-slate-300">{r.lines.map((l: any) => <li key={l.id}>{l.quantity} × {l.category} · accepts {l.conditions.join(', ')}{l.partial ? ' · partial OK' : ''}</li>)}</ul>}
    <AttachmentList files={r.files} />
    {publicText && <div className="space-y-2 rounded-xl border border-slate-700 p-3">
      <p className="text-sm font-semibold text-white">Approved public text</p>
      <Field label="Public title" value={title} onChange={setTitle} />
      <Field label="Public summary" area value={summary} onChange={setSummary} />
      {photos.length > 0 && <Checks label="Publish photos" options={photos.map((f: any) => f.id)} value={chosen} onChange={setChosen} />}
      <Toggle label="I checked the public text and photos for contacts, exact addresses, serial numbers and sensitive details" value={checked} onChange={setChecked} />
    </div>}
    {r.kind === 'request' && <Toggle label="Need is supported by documented evidence" value={needEvidence} onChange={setNeedEvidence} />}
    <Field label="Decision reason (recorded in the audit trail)" area value={reason} onChange={setReason} />
    <ErrorLine text={error} />
    <div className="flex flex-wrap gap-2">
      {r.status === 'pending' && <>
        <button type="button" className={primary} disabled={busy || !reason.trim()} onClick={() => send('approve')}>{isOrg ? 'Verify' : 'Approve'}</button>
        <button type="button" className={secondary} disabled={busy || !reason.trim()} onClick={() => send('reject')}>Request changes</button>
      </>}
      {isOrg && r.status === 'verified' && <button type="button" className={secondary} disabled={busy || !reason.trim()} onClick={() => send('reopen')}>Reopen verification</button>}
    </div>
    <History id={r.id} />
  </article>;
}

function Score({ result }: any) {
  if (!result) return null;
  return <div className="space-y-2 text-sm">
    <p className="font-semibold text-white">Score {result.score}/100 · rules v{result.version} · {labelStatus(result.status || '')}</p>
    <table className="w-full text-left text-xs"><tbody>{result.factors.map((f: any) =>
      <tr key={f.name} className="border-t border-slate-800"><td className="py-1 text-slate-300">{f.name}</td><td className="py-1 text-right text-slate-100">{f.points} / {f.weight}</td></tr>)}</tbody></table>
    <p className="text-slate-300">Known cost {dollars(result.knownCost)}{result.missingCosts?.length ? ' · unknown: ' + result.missingCosts.join(', ') : ''} · handoff {result.handoff || 'none shared'}</p>
    {result.reasons.length > 0 && <ul className="list-disc pl-5 text-slate-300">{result.reasons.map((x: string) => <li key={x}>{x}</li>)}</ul>}
    {result.questions.length > 0 && <ul className="list-disc pl-5 text-amber-200">{result.questions.map((q: any) => <li key={q.key}>{q.text}</li>)}</ul>}
    {result.conflicts.length > 0 && <ul className="list-disc pl-5 text-red-200">{result.conflicts.map((x: string) => <li key={x}>{x}</li>)}</ul>}
  </div>;
}

function Assess({ match: m, config, reload }: any) {
  const { busy, error, act } = useAct(reload);
  const a = m.assessment || {};
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState(a.method || '');
  const [miles, setMiles] = useState(a.miles ?? '');
  const [date, setDate] = useState(a.handoffDate || '');
  const [minimum, setMinimum] = useState(!!a.minimum);
  const [spec, setSpec] = useState<Record<string, string>>(a.spec || {});
  const [cost, setCost] = useState<Record<string, any>>(Object.fromEntries(config.costs.map((k: string) => [k, a.cost?.[k] == null ? '' : a.cost[k] / 100])));
  const keys = (m.result?.questions || []).filter((q: any) => q.key.startsWith('spec:')).map((q: any) => q.key.slice(5));
  return <div className="space-y-3 rounded-xl border border-slate-700 p-3">
    <p className="text-sm font-semibold text-white">Record confirmed facts</p>
    <div className={grid}>
      {keys.map((k: string) => <Field key={k} label={'Confirmed ' + k} value={spec[k]} onChange={(v: string) => setSpec(s => ({ ...s, [k]: v }))} />)}
      <Field label="Handoff method" value={method} options={m.result?.common || config.methods} onChange={setMethod} />
      <Field label="Handoff distance (miles)" type="number" min={0} value={miles} onChange={setMiles} />
      <Field label="Proposed handoff date" type="date" value={date} onChange={setDate} />
      {config.costs.map((k: string) => <Field key={k} label={k + ' cost (USD, blank = unknown)'} type="number" min={0} step="0.01" value={cost[k]} onChange={(v: string) => setCost(c => ({ ...c, [k]: v }))} />)}
    </div>
    <Toggle label="Confirmed it meets the recipient's minimum functionality" value={minimum} onChange={setMinimum} />
    <Field label="Evidence or corrected record (required)" area value={reason} onChange={setReason} />
    <ErrorLine text={error} />
    <button type="button" className={primary} disabled={busy || !reason.trim()} onClick={() => act({ action: 'assess', id: m.id, rev: m.rev, reason,
      assessment: { method, miles, handoffDate: date, minimum, spec, cost: Object.fromEntries(Object.entries(cost).map(([k, v]) => [k, v === '' ? null : Number(v)])) } })}>Re-check eligibility</button>
  </div>;
}

function Propose({ match: m, reload }: any) {
  const { busy, error, act } = useAct(reload);
  const [t, setT] = useState<Record<string, string>>({ quantity: String(m.result?.quantity || 1) });
  const [reason, setReason] = useState('');
  const [priority, setPriority] = useState('0');
  const set = (k: string) => (v: string) => setT(x => ({ ...x, [k]: v }));
  const ship = m.result?.handoff === 'Shipping';
  return <div className="space-y-3 rounded-xl border border-slate-700 p-3">
    <p className="text-sm font-semibold text-white">Propose terms to both parties</p>
    <div className={grid}>
      <Field label="Quantity" type="number" min={1} value={t.quantity} onChange={set('quantity')} />
      <Field label="Priority adjustment (−100 to 100)" type="number" value={priority} onChange={setPriority} />
      {ship ? <Field label="Who ships and pays freight" value={t.shipping} onChange={set('shipping')} /> : <Field label="Who handles pickup or delivery" value={t.pickup} onChange={set('pickup')} />}
      <Field label="Who packs" value={t.packing} onChange={set('packing')} />
      <Field label="Who inspects" value={t.inspection} onChange={set('inspection')} />
      <Field label="Who calibrates" value={t.calibration} onChange={set('calibration')} />
      <Field label="Meeting or delivery note (shared after reservation)" value={t.meeting} onChange={set('meeting')} />
    </div>
    <Field label="Reason for this decision (recorded)" area value={reason} onChange={setReason} />
    <ErrorLine text={error} />
    <button type="button" className={primary} disabled={busy || !reason.trim()} onClick={() => act({ action: 'propose', id: m.id, rev: m.rev, reason, priority: Number(priority) || 0,
      terms: { ...t, quantity: Number(t.quantity) } })}>Send proposal</button>
  </div>;
}

function Candidate({ match: m, config, reload, pick, picked }: any) {
  const [open, setOpen] = useState('');
  return <article className={panel + ' space-y-3'}>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <p className="text-xs font-bold uppercase tracking-wide text-teal-200">{labelStatus(m.status)}{m.priority ? ' · priority ' + m.priority : ''}</p>
        <h3 className="font-bold text-white">{m.equipment} → {m.need}</h3>
        <p className="text-xs text-slate-400">Line {m.line} · offer {m.offer}</p>
      </div>
      {pick && <Toggle label="Combine" value={picked} onChange={pick} />}
    </div>
    <Score result={{ ...m.result, status: m.status }} />
    <div className="flex flex-wrap gap-2">
      <button type="button" className={secondary} onClick={() => setOpen(open === 'assess' ? '' : 'assess')}>Record facts</button>
      {m.status === 'eligible' && <button type="button" className={secondary} onClick={() => setOpen(open === 'propose' ? '' : 'propose')}>Propose match</button>}
    </div>
    {open === 'assess' && <Assess match={m} config={config} reload={reload} />}
    {open === 'propose' && <Propose match={m} reload={reload} />}
    <History id={m.id} />
  </article>;
}

function Candidates({ matches, config, reload, records }: any) {
  const list = matches.filter((m: any) => m.status === 'eligible');
  const [picked, setPicked] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [manual, setManual] = useState<Record<string, string>>({});
  const { busy, error, act } = useAct(reload);
  const requests = records.filter((r: any) => r.kind === 'request' && r.status === 'approved');
  const offers = records.filter((r: any) => r.kind === 'offer' && r.status === 'approved');
  const lines = requests.find((r: any) => r.id === manual.request)?.lines || [];
  const groups = new Map<string, any[]>();
  for (const m of list) groups.set(m.request + ' · ' + m.line, [...(groups.get(m.request + ' · ' + m.line) || []), m]);
  return <div className="space-y-5">
    {[...groups].map(([key, group]) => <section key={key} className="space-y-3">
      <h3 className="text-sm font-bold uppercase tracking-wide text-slate-400">{group[0].need} · line {group[0].line} · {group.length} ranked</h3>
      {group.map(m => <Candidate key={m.id + m.rev} match={m} config={config} reload={reload} picked={picked.includes(m.id)}
        pick={(on: boolean) => setPicked(p => on ? [...p, m.id] : p.filter(x => x !== m.id))} />)}
    </section>)}
    {!list.length && <p className={panel + ' text-sm text-slate-300'}>No eligible candidates right now.</p>}
    {picked.length > 1 && <div className={panel + ' space-y-2'}>
      <p className="font-semibold text-white">Coordinate a combined kit from {picked.length} offers</p>
      <Field label="How the combined equipment works for the recipient (required)" area value={reason} onChange={setReason} />
      <button type="button" className={primary} disabled={busy || !reason.trim()} onClick={() => act({ action: 'coordinate', id: crypto.randomUUID(), matches: picked, reason }, () => setPicked([]))}>Confirm combined kit</button>
    </div>}
    <div className={panel + ' space-y-3'}>
      <p className="font-semibold text-white">Suggest another candidate</p>
      <div className={grid}>
        <Field label="Offer" value={manual.offer} options={offers.map((o: any) => ({ value: o.id, label: o.data.title }))} onChange={(v: string) => setManual(x => ({ ...x, offer: v }))} />
        <Field label="Request" value={manual.request} options={requests.map((o: any) => ({ value: o.id, label: o.data.title }))} onChange={(v: string) => setManual(x => ({ ...x, request: v, line: '' }))} />
        <Field label="Line item" value={manual.line} options={lines.map((l: any) => ({ value: l.id, label: l.quantity + ' × ' + l.category }))} onChange={(v: string) => setManual(x => ({ ...x, line: v }))} />
        <Field label="Reason (recorded)" value={manual.reason} onChange={(v: string) => setManual(x => ({ ...x, reason: v }))} />
      </div>
      <button type="button" className={secondary} disabled={busy || !manual.offer || !manual.line || !manual.reason?.trim()} onClick={() => act({ action: 'suggest', ...manual }, () => setManual({}))}>Check with the same rules</button>
    </div>
    <ErrorLine text={error} />
  </div>;
}

function Policy({ config, reload }: any) {
  const { busy, error, act } = useAct(reload);
  const [p, setP] = useState<any>({ ...config, weights: config.weights.map(String), hours: String(config.hours) });
  const set = (k: string) => (v: any) => setP((x: any) => ({ ...x, [k]: v }));
  const total = p.weights.reduce((s: number, w: string) => s + (Number(w) || 0), 0);
  return <div className={panel + ' space-y-4'}>
    <p className="text-sm text-slate-300">Version {config.version} · {config.published ? 'published' : 'not yet published. Submissions cannot be reviewed until it is.'}</p>
    <Field label="Pilot eligibility" area value={p.eligibility} onChange={set('eligibility')} />
    <Field label="Which surveying firms qualify" area value={p.firmCriteria} onChange={set('firmCriteria')} />
    <Field label="Required verification evidence" area value={p.evidence} onChange={set('evidence')} />
    <ListField label="Equipment categories" value={p.categories} onChange={set('categories')} hint="Separate entries with commas." />
    <Checks label="Donor restrictions allowed" options={['Recipient types', 'Regions']} value={p.restrictions} onChange={set('restrictions')} />
    <fieldset className="rounded-xl border border-slate-700 p-3"><legend className="px-1 text-sm font-semibold text-slate-200">Matching weights · total {total}</legend>
      <div className="grid gap-3 sm:grid-cols-3">{config.factors.map((f: string, i: number) => <Field key={f} label={f} type="number" min={0} value={p.weights[i]}
        onChange={(v: string) => setP((x: any) => ({ ...x, weights: x.weights.map((w: string, j: number) => j === i ? v : w) }))} />)}</div>
    </fieldset>
    <Field label="Reservation window (hours)" type="number" min={1} max={1440} value={p.hours} onChange={set('hours')} />
    <Toggle label="Publish the equipment-in-service figure on the public page" value={p.publishImpact} onChange={set('publishImpact')} />
    <ErrorLine text={error} />
    <button type="button" className={primary} disabled={busy || total !== 100} onClick={() => act({ action: 'policy', ...p, weights: p.weights.map(Number), hours: Number(p.hours) })}>Publish policy version {config.version + 1}</button>
    <History id="policy" />
  </div>;
}

function Impact({ impact, matches, config, reload }: any) {
  const stories = matches.filter((m: any) => m.status === 'completed' && m.outcome?.consent);
  const stat = (n: any, label: string, big = false) => <div className={panel}><p className={(big ? 'text-4xl text-teal-200' : 'text-2xl text-white') + ' font-black'}>{n ?? '—'}</p><p className="text-sm text-slate-300">{label}</p></div>;
  return <div className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {stat(impact.inService, 'Equipment confirmed in service', true)}
      {stat(impact.received, 'Units confirmed received')}
      {stat(impact.transfers, 'Completed transfers')}
      {stat(impact.days == null ? null : impact.days + ' days', 'Average time to placement')}
      {stat(impact.fulfilled, 'Requests fully fulfilled')}
      {stat(impact.partial, 'Requests partly fulfilled')}
    </div>
    <section className={panel}><h3 className="font-bold text-white">By recipient type and region</h3>
      <p className="text-xs text-slate-400">Groups with fewer than three transfers are withheld for privacy.</p>
      {impact.breakdown.length ? <table className="mt-2 w-full text-left text-sm"><thead><tr className="text-slate-400"><th>Type</th><th>Region</th><th>Transfers</th><th>In service</th></tr></thead>
        <tbody>{impact.breakdown.map((g: any) => <tr key={g.type + g.region} className="border-t border-slate-800"><td>{g.type}</td><td>{g.region}</td><td>{g.transfers}</td><td>{g.inService}</td></tr>)}</tbody></table>
        : <p className="mt-2 text-sm text-slate-300">No group is large enough to show yet.</p>}
    </section>
    {stories.length > 0 && <section className="space-y-3"><h3 className="font-bold text-white">Consented follow-ups</h3>
      {stories.map((m: any) => <TransferCard key={m.id + m.rev} match={m} config={config} reload={reload} staff />)}</section>}
  </div>;
}

function Stalls({ impact, matches }: any) {
  const conflicts: Record<string, number> = {};
  for (const m of matches.filter((m: any) => m.status === 'ineligible')) for (const c of m.result?.conflicts || []) {
    const key = c.replace(/: .*$/, '');
    conflicts[key] = (conflicts[key] || 0) + 1;
  }
  const label: Record<string, string> = { spec: 'Unresolved compatibility', component: 'Missing components', budget: 'Costs vs. hard budget', distance: 'Handoff distance', minimum: 'Minimum functionality' };
  const rows = (o: Record<string, number>, names: Record<string, string> = {}) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, n]) =>
    <li key={k} className="flex justify-between gap-3 border-t border-slate-800 py-1.5"><span>{names[k] || k}</span><b className="text-white">{n}</b></li>);
  return <div className="grid gap-4 md:grid-cols-2">
    <section className={panel}><h3 className="font-bold text-white">Open review questions and recorded barriers</h3>
      <ul className="mt-2 text-sm text-slate-300">{rows(impact.barriers, label)}</ul>
      {!Object.keys(impact.barriers).length && <p className="mt-2 text-sm text-slate-300">None recorded.</p>}</section>
    <section className={panel}><h3 className="font-bold text-white">Why candidates became ineligible</h3>
      <ul className="mt-2 text-sm text-slate-300">{rows(conflicts)}</ul>
      {!Object.keys(conflicts).length && <p className="mt-2 text-sm text-slate-300">None recorded.</p>}</section>
  </div>;
}

export function ExchangeAdmin() {
  const admin = useExchangeData('admin');
  const feed = useExchangeData('public');
  const [section, setSection] = useState<string>('verify');
  const data = admin.data, config = feed.data?.config;
  const reload = () => { admin.reload(); feed.reload(); };
  if (admin.error || feed.error) return <div className="space-y-2"><ErrorLine text={admin.error || feed.error} /><button type="button" className={secondary} onClick={reload}>Try again</button></div>;
  if (!data || !config) return <p role="status" className="text-sm text-slate-400">Loading Equipment Exchange…</p>;
  const records = data.records, matches = data.matches;
  const now = Date.now();
  const queues: Record<string, any[]> = {
    verify: records.filter((r: any) => r.kind === 'org' && r.status === 'pending'),
    review: records.filter((r: any) => r.kind !== 'org' && r.status === 'pending'),
    compat: matches.filter((m: any) => m.status === 'needs_review'),
    candidates: matches.filter((m: any) => m.status === 'eligible'),
    expiring: matches.filter((m: any) => ['reserved', 'ready', 'picked_up', 'shipped', 'proposed'].includes(m.status))
      .sort((a: any, b: any) => (a.deadline || '9').localeCompare(b.deadline || '9')),
    disputes: matches.filter((m: any) => ['disputed', 'cancellation'].includes(m.status)),
  };
  const soon = queues.expiring.filter((m: any) => m.deadline && Date.parse(m.deadline) - now < 48 * 3600000).length;
  const count = (k: string) => k === 'expiring' ? soon : queues[k]?.length || 0;
  return <div className="space-y-4 text-slate-200">
    {!config.published && <p className="rounded-lg border border-amber-400/40 bg-amber-950/40 p-3 text-sm text-amber-100">Publish the pilot policy before reviewing submissions.</p>}
    <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Equipment Exchange sections">
      {SECTIONS.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={section === key} onClick={() => setSection(key)}
        className={(section === key ? primary : secondary) + ' shrink-0'}>{label}{count(key) > 0 && <span className="rounded-full bg-amber-500/25 px-1.5 text-xs text-amber-100">{count(key)}</span>}</button>)}
    </div>
    {['verify', 'review'].includes(section) && <div className="space-y-3">
      {queues[section].map(r => <ReviewCard key={r.id + r.rev} record={r} reload={reload} />)}
      {section === 'verify' && records.filter((r: any) => r.kind === 'org' && r.status === 'verified').map((r: any) => <details key={r.id} className={panel}>
        <summary className="cursor-pointer text-sm font-semibold">Verified · {r.data.name}</summary><div className="mt-3"><ReviewCard record={r} reload={reload} /></div></details>)}
      {!queues[section].length && <p className={panel + ' text-sm text-slate-300'}>Nothing is waiting for review.</p>}
    </div>}
    {section === 'compat' && <div className="space-y-3">
      {queues.compat.map(m => <Candidate key={m.id + m.rev} match={m} config={config} reload={reload} />)}
      {!queues.compat.length && <p className={panel + ' text-sm text-slate-300'}>No candidates need compatibility review.</p>}
    </div>}
    {section === 'candidates' && <Candidates matches={matches} records={records} config={config} reload={reload} />}
    {['expiring', 'disputes'].includes(section) && <div className="space-y-3">
      {queues[section].map(m => <div key={m.id + m.rev} className="space-y-2"><TransferCard match={m} config={config} reload={reload} staff /><History id={m.id} /></div>)}
      {!queues[section].length && <p className={panel + ' text-sm text-slate-300'}>{section === 'disputes' ? 'No disputed handoffs.' : 'No active proposals or reservations.'}</p>}
    </div>}
    {section === 'stalls' && <Stalls impact={data.impact} matches={matches} />}
    {section === 'impact' && <Impact impact={data.impact} matches={matches} config={config} reload={reload} />}
    {section === 'policy' && <Policy key={config.version} config={config} reload={reload} />}
  </div>;
}
