import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AttachmentEditor, Checks, ErrorLine, Field, ListField, Toggle, grid, panel, primary, secondary } from './ExchangeFields.tsx';
import { costInputs, exchangeLink, exchangeWrite, labelStatus } from './exchange.ts';

const newLine = (category = '') => ({ id: crypto.randomUUID(), category, essential: true, partial: true, quantity: 1, conditions: [], requirements: {} });

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className={panel + ' space-y-4'}><h3 className="text-base font-bold text-white">{title}</h3>{children}</section>;
}

export function SubmissionForm({ kind, record, account, firm, config, prefill, onSaved, reload, user }: any) {
  const offer = kind === 'offer';
  const [id] = useState(() => record?.id || crypto.randomUUID());
  const [scope, setScope] = useState(record?.scope || (firm ? 'firm:' + firm : offer ? 'user:' + user.id : ''));
  const [data, setData] = useState<any>(() => record ?
    { ...record.data, cost: costInputs(record.data.cost), budget: record.data.budget == null ? '' : record.data.budget / 100 } :
    { form: 'Item', quantity: 1, visibility: 'private', lines: [newLine(prefill?.category)], category: prefill?.category || '',
      intent: prefill?.id || '', email: user.email || '', contact: user.name || '' });
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (key: string, value: any) => setData((prev: any) => ({ ...prev, [key]: value }));
  const field = (key: string, label: string, props: Record<string, any> = {}) =>
    <Field label={label} value={data[key]} onChange={(v: any) => set(key, v)} {...props} />;
  const toggle = (key: string, label: string) => <Toggle label={label} value={data[key]} onChange={(v: boolean) => set(key, v)} />;
  const checklist = (key: string, label: string, options: string[]) =>
    <Checks label={label} options={options} value={data[key]} onChange={(v: string[]) => set(key, v)} />;
  const list = (key: string, label: string) => <ListField label={label} value={data[key]} onChange={(v: string[]) => set(key, v)} hint="Separate entries with commas." />;
  const orgs = account.records.filter((r: any) => r.kind === 'org');
  const scopes = [
    ...(offer && !firm ? [{ value: 'user:' + user.id, label: 'Myself' }] : []),
    ...account.firms.filter((f: any) => (!firm || f.id === firm) && (offer || orgs.some((org: any) => org.scope === 'firm:' + f.id)))
      .map((f: any) => ({ value: 'firm:' + f.id, label: f.name || 'Surveying firm' })),
    ...(!offer && !firm ? orgs.filter((r: any) => r.scope.startsWith('org:')).map((r: any) =>
      ({ value: r.scope, label: r.data.name + ' · ' + labelStatus(r.status) })) : []),
  ];
  const chosen = scopes.find(s => s.value === scope);
  const target = scope || (scopes.length === 1 ? scopes[0].value : '');
  const firmParam: Record<string, string> = firm ? { firm } : {};

  async function save(submit: boolean) {
    setBusy(true);
    setError('');
    try {
      if (!target) throw new Error('Select the account or organization submitting this record.');
      await exchangeWrite({ action: 'save', kind, id, scope: target, rev: record?.rev, data, submit });
      onSaved(id, submit);
    } catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  }

  const lineField = (line: any, change: (key: string, value: any) => void, key: string, label: string, options: any = {}) =>
    <Field label={label} value={line[key]} onChange={(v: any) => change(key, v)} {...options} />;
  return <form className="space-y-4" onSubmit={e => e.preventDefault()}>
    <h2 className="text-2xl font-bold text-white">{offer ? 'Donate equipment' : 'Request equipment'}</h2>
    {prefill && <p className="text-sm text-teal-200">Starting with {prefill.title || prefill.category}. The program will review availability and compatibility.</p>}
    {!config.published && <p className="rounded-lg border border-amber-400/40 p-3 text-sm text-amber-100">You can save a draft while program staff prepare the pilot policy.</p>}
    <ErrorLine text={error} />
    {reviewing ? <Section title="Review your submission">
      <p className="text-sm text-slate-300">{chosen?.label || scopes.find(s => s.value === target)?.label || 'Select your organization before submitting.'}</p>
      {(!offer && data.visibility === 'private') ? <p className="text-sm text-slate-300">This request is private and can still receive matches after approval.</p> : <>
        <div className="rounded-xl border border-teal-400/30 bg-teal-950/30 p-4">
          <p className="text-sm text-teal-200">Proposed public listing</p>
          <h3 className="mt-1 text-lg font-bold text-white">{data.title || 'Untitled'}</h3>
          <p className="text-sm text-slate-300">{[data.category, data.condition, data.region].filter(Boolean).join(' · ')}</p>
          {data.summary && <p className="mt-2 whitespace-pre-wrap text-slate-200">{data.summary}</p>}
          {!offer && <p className="mt-2 text-sm text-slate-300">{data.visibility === 'anonymized' ? 'Shows organization type and broad region.' : 'Shows the organization name and broad region.'}</p>}
        </div>
        <p className="text-sm text-slate-300">Staff approve the public text and photos before publishing. Leave contact details and sensitive circumstances out of the summary.</p>
      </>}
      <p className="text-sm text-slate-300">Contact details, precise locations, serial numbers and evidence are private. Confirmed participants receive only contact and handoff details.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={secondary} onClick={() => setReviewing(false)}>Back to edit</button>
        <button type="button" className={primary} disabled={busy || !config.published || !scopes.length} onClick={() => save(true)}>{busy ? 'Submitting…' : 'Submit for review'}</button>
      </div>
    </Section> : <>
      <Section title={offer ? 'Equipment details' : 'What will this equipment let your organization do?'}>
        {!offer && field('purpose', 'Describe the intended use', { area: true })}
        <div className={grid}>
          <Field label={offer ? 'Donate as' : 'Recipient organization'} value={target} onChange={setScope} options={scopes} />
          {field('title', offer ? 'Listing title' : 'Request title')}
          {offer ? <>
            {field('category', 'Category', { options: config.categories })}
            {field('form', 'Equipment format', { options: ['Item', 'Identical units', 'Kit'] })}
            {field('maker', 'Manufacturer', { hint: 'Enter Unknown if unavailable.' })}
            {field('model', 'Model', { hint: 'Enter Unknown if unavailable.' })}
            {field('quantity', 'Quantity', { type: 'number', min: 1 })}
            {field('condition', 'Condition', { options: config.conditions })}
          </> : <>
            {field('use', 'Use category', { options: config.uses })}
            {field('visibility', 'Request visibility', { options: ['public', 'anonymized', 'private'].map(value => ({ value, label: value[0].toUpperCase() + value.slice(1) })) })}
            {field('unitsSupported', 'Lab stations, crews or training places supported', { type: 'number', min: 1 })}
            {field('planOwner', 'Role responsible for placing equipment in service')}
            {field('planDate', 'Expected start date', { type: 'date' })}
          </>}
        </div>
        {!offer && <Link to={exchangeLink('organization', firmParam)} className="inline-block text-sm font-bold text-teal-200 underline">Register an organization</Link>}
        {field('summary', offer ? 'Short description for the public listing' : 'Proposed public need summary', { area: true })}
        {!offer && field('outcome', 'Specific outcome', { area: true, placeholder: 'For example, two field lab stations ready for spring term' })}
      </Section>
      {offer ? <>
        <Section title="Testing, components and compatibility">
          <div className={grid}>
            {field('testDate', 'Date last tested', { type: 'date' })}
            {field('calibration', 'Last calibration', { type: 'date' })}
            {field('testNotes', 'What was tested', { area: true })}
            {field('issues', 'Known issues', { area: true })}
            {list('included', 'Included components')}
            {list('missing', 'Missing components')}
          </div>
          <details><summary className="cursor-pointer font-semibold text-teal-200">Technical details</summary>
            <div className={grid + ' mt-3'}>{config.specs.map((spec: string) => <Field key={spec} label={spec} placeholder="Unknown"
              value={data.spec?.[spec]} onChange={(v: string) => set('spec', { ...data.spec, [spec]: v })} />)}</div>
          </details>
          {list('dependencies', 'Components that must transfer together')}
          {toggle('keepTogether', 'All units or kit components must stay together')}
          {toggle('split', 'Identical units can be split across recipients')}
        </Section>
        <Section title="Donor requirements">
          {config.restrictions.includes('Recipient types') && checklist('types', 'Eligible recipient types', config.types)}
          {config.restrictions.includes('Regions') && list('regions', 'Geographic restrictions (broad regions)')}
          {toggle('authority', 'I own the equipment or am authorized to donate it')}
          {field('serial', 'Private serial numbers', { area: true })}
        </Section>
      </> : <>
        {data.lines.map((line: any, index: number) => {
          const change = (key: string, value: any) => set('lines', data.lines.map((l: any) => l.id === line.id ? { ...l, [key]: value } : l));
          const kept = record?.lines?.find((l: any) => l.id === line.id);
          return <Section key={line.id} title={'Requested item ' + (index + 1)}>
            {kept && <p className="text-sm text-slate-300">{kept.reserved} reserved · {kept.received} received · {kept.outstanding} outstanding</p>}
            <div className={grid}>
              {lineField(line, change, 'category', 'Category', { options: config.categories })}
              {lineField(line, change, 'quantity', 'Quantity', { type: 'number', min: 1 })}
              {lineField(line, change, 'model', 'Preferred model')}
              <ListField label="Acceptable substitutes (models or categories)" value={line.substitutes} onChange={(v: string[]) => change('substitutes', v)} />
              {lineField(line, change, 'minimum', 'Minimum functionality', { area: true })}
              <div>
                <Toggle label="Essential item" value={line.essential} onChange={(v: boolean) => change('essential', v)} />
                <Toggle label="Accept partial fulfillment" value={line.partial} onChange={(v: boolean) => change('partial', v)} />
              </div>
              <ListField label="Required components" value={line.components} onChange={(v: string[]) => change('components', v)} />
              <ListField label="Compatible components already available" value={line.available} onChange={(v: string[]) => change('available', v)} />
            </div>
            <Checks label="Accepted conditions" options={config.conditions} value={line.conditions} onChange={(v: string[]) => change('conditions', v)} />
            <details><summary className="cursor-pointer font-semibold text-teal-200">Essential compatibility requirements</summary>
              <div className={grid + ' mt-3'}>{config.specs.map((spec: string) => <Field key={spec} label={spec}
                hint="Leave blank if irrelevant. Enter Unknown if the requirement needs review."
                value={line.requirements?.[spec]} onChange={(v: string) => change('requirements', { ...line.requirements, [spec]: v })} />)}</div>
            </details>
            {data.lines.length > 1 && !kept?.received && !kept?.reserved && <button type="button" className={secondary} onClick={() => set('lines', data.lines.filter((l: any) => l.id !== line.id))}>Remove line</button>}
          </Section>;
        })}
        {data.lines.length < 20 && <button type="button" className={secondary} onClick={() => set('lines', [...data.lines, newLine()])}>Add a requested item</button>}
        <Section title="Readiness and supporting evidence">
          {field('current', 'Existing equipment, interfaces and accessories', { area: true })}
          {field('evidence', 'Private evidence of need', { area: true })}
          <div className={grid}>{toggle('inspect', 'We can inspect equipment')}{toggle('repair', 'We can repair equipment')}{toggle('calibrate', 'We can arrange calibration')}</div>
        </Section>
      </>}
      <Section title="Handoff, timing and costs">
        {checklist('handoff', 'Handoff options', config.methods)}
        <div className={grid}>
          {field('region', 'State or broad region', { placeholder: 'For example, CO' })}
          {field('deadline', offer ? 'Available until' : 'Needed by', { type: 'date' })}
          {offer ? <>{field('freight', 'Who can cover freight?')}{field('packing', 'Who can pack the equipment?')}</> :
            <>{field('radius', 'Pickup radius (miles)', { type: 'number', min: 0 })}{field('budget', 'Total placement budget (USD)', { type: 'number', min: 0, step: '.01', hint: 'Leave blank if unknown or there is no hard budget.' })}{toggle('freight', 'We can receive freight')}</>}
          {field('instructions', offer ? 'Special handling or packing needs' : 'Receiving or handling needs', { area: true })}
        </div>
        <details><summary className="cursor-pointer font-semibold text-teal-200">Estimated costs in USD</summary>
          <div className={grid + ' mt-3'}>{config.costs.map((name: string) => <Field key={name} label={name} hint="Blank means unknown." type="number" min={0} step=".01"
            value={data.cost?.[name]} onChange={(v: string) => set('cost', { ...data.cost, [name]: v })} />)}</div>
        </details>
        <div className={grid}>
          {field('contact', 'Private contact name or phone')}
          {field('email', 'Private contact email', { type: 'email' })}
          {field('privateLocation', 'Private service or handoff address')}
          {toggle('emailUpdates', 'Email me exchange updates at this address')}
        </div>
      </Section>
      {record?.status === 'draft' && <AttachmentEditor id={record.id} files={record.files} photos={offer} reload={reload} />}
      {!record && <p className="text-sm text-slate-400">Save a draft to add equipment photos or private evidence.</p>}
      <div className="flex flex-wrap gap-2">
        {!['approved', 'paused'].includes(record?.status) && <button type="button" className={secondary} disabled={busy || !scopes.length} onClick={() => save(false)}>{busy ? 'Saving…' : 'Save draft'}</button>}
        <button type="button" className={primary} disabled={busy || !scopes.length} onClick={() => { setError(''); setReviewing(true); }}>Review submission</button>
      </div>
    </>}
  </form>;
}

export function OrganizationForm({ record, firm, config, reload, onSaved }: any) {
  const [id] = useState(() => record?.id || crypto.randomUUID());
  const [data, setData] = useState<any>(record?.data || {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const locked = ['verified', 'pending'].includes(record?.status);
  const field = (key: string, label: string, props: any = {}) => <Field label={label} value={data[key]} onChange={(v: any) => setData({ ...data, [key]: v })} {...props} />;
  async function save(submit: boolean) {
    setBusy(true);
    setError('');
    try {
      const result = await exchangeWrite({ action: 'saveOrg', id, firm, rev: record?.rev, data, submit });
      onSaved(result.id, submit);
    } catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  }
  return <div className="space-y-4">
    <h2 className="text-2xl font-bold text-white">{firm ? 'Verify your surveying firm' : 'Register an organization'}</h2>
    <p className="text-sm text-slate-300">Program staff verify the organization and its authorized representative before equipment can be matched.</p>
    <ErrorLine text={error} />
    {locked ? <div className={panel}>
      <h3 className="font-bold text-white">{record.data.name}</h3><p>{labelStatus(record.status)}</p>
      <p className="text-sm text-slate-300">{record.review?.reason}</p>
    </div> : <Section title="Organization and representative">
      <div className={grid}>
        {!firm && <>{field('name', 'Organization name')}{field('type', 'Organization type', { options: config.types.filter((x: string) => x !== 'Surveying firm') })}</>}
        {field('region', 'State or broad region')}
        {field('serviceLocation', 'Private service location')}
        {field('contact', 'Authorized contact name and role')}
        {field('email', 'Authorized contact email', { type: 'email' })}
        {field('website', 'Organization website')}
      </div>
      {field('evidence', 'Private verification information', { area: true, hint: config.evidence || 'Explain how staff can verify your organization and your authority to act for it.' })}
      {record?.status === 'draft' && <AttachmentEditor id={record.id} files={record.files} reload={reload} />}
      <div className="flex flex-wrap gap-2">
        <button className={secondary} type="button" disabled={busy} onClick={() => save(false)}>Save organization draft</button>
        <button className={primary} type="button" disabled={busy} onClick={() => save(true)}>Send for verification</button>
      </div>
    </Section>}
  </div>;
}
