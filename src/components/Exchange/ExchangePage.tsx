import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowDownToLine, ArrowLeft, ArrowRight, ClipboardList, HandHeart, PackageSearch, Ruler } from 'lucide-react';
import { NotifyToggle } from '../NotifyToggle.tsx';
import { AttachmentList, ErrorLine, Field, grid, panel, primary, secondary } from './ExchangeFields.tsx';
import { OrganizationForm, SubmissionForm } from './ExchangeForms.tsx';
import { TransferCard } from './TransferCard.tsx';
import { exchangeFile, exchangeLink, exchangeRead, exchangeWrite, labelStatus } from './exchange.ts';

export function useExchangeData(view: string, params: Record<string, string> = {}, enabled = true) {
  const query = JSON.stringify(params);
  const [state, setState] = useState<any>({});
  const [revision, setRevision] = useState(0);
  const key = view + ':' + query;
  useEffect(() => {
    if (!enabled) { setState({}); return; }
    let active = true;
    exchangeRead(view, JSON.parse(query))
      .then(data => { if (active) setState({ key, data }); })
      .catch(error => { if (active) setState({ key, error: error.message }); });
    return () => { active = false; };
  }, [view, query, revision, enabled, key]);
  return { ...(state.key === key ? state : {}), reload: () => setRevision(n => n + 1) };
}

const nav = [
  ['donate', 'Donate equipment', HandHeart],
  ['request', 'Request equipment', ClipboardList],
  ['offers', 'Browse available equipment', PackageSearch],
  ['needs', 'Browse open needs', Ruler],
  ['mine', 'My donations & requests', ArrowDownToLine],
] as const;

export function ExchangePage({ user, authLoading, onSignIn, search }: any) {
  const params = new URLSearchParams(search);
  const requested = params.get('exchange');
  const page = ['offers', 'needs', 'donate', 'request', 'mine', 'organization'].includes(requested || '') ? requested! : 'home';
  const firm = params.get('firm') || '';
  const recordId = params.get('record') || '';
  const source = params.get('ref') || '';
  const detail = params.get('show') || '';
  const currentPage = Math.max(0, Number(params.get('page')) || 0);
  const firmQuery: Record<string, string> = firm ? { firm } : {};
  const navigate = useNavigate();
  const memberPage = ['donate', 'request', 'mine', 'organization'].includes(page);
  const publicParams: Record<string, string> = {};
  if (source || detail) publicParams.id = source || detail;
  if (page === 'offers') for (const key of ['category', 'condition', 'region', 'handoff']) {
    if (params.get(key)) publicParams[key] = params.get(key)!;
  }
  if (currentPage) publicParams.page = String(currentPage);
  const feed = useExchangeData('public', publicParams);
  const personal = useExchangeData('mine', firmQuery, memberPage && !!user);
  const data = feed.data;
  const config = data?.config;
  const account = personal.data;
  const record = account?.records.find((r: any) => r.id === recordId) || (!recordId && page === 'organization' && firm ?
    account?.records.find((r: any) => r.kind === 'org' && r.scope === 'firm:' + firm) : null);
  const prefill = source && data && (page === 'donate' ? data.needs.find((r: any) => r.id === source) : data.offers.find((r: any) => r.id === source));
  const prefillLine = prefill?.lines?.find((l: any) => l.id === params.get('line')) || prefill?.lines?.[0];
  function afterSave(id: string, submit: boolean) {
    personal.reload();
    if (submit) navigate(exchangeLink('mine', firmQuery));
    else navigate(exchangeLink(page, { ...firmQuery, record: id, ...(source ? { ref: source } : {}) }), { replace: !!recordId });
  }
  function update(location: Record<string, string>) {
    const values = { ...publicParams, ...location };
    delete values.id;
    Object.keys(values).forEach(key => { if (!values[key]) delete values[key]; });
    navigate(exchangeLink(page, values));
  }
  const gated = memberPage && !user;
  return <div className="h-full w-full min-w-0 overflow-y-auto bg-slate-950 pb-24 text-slate-200 md:pb-10">
    <div className="mx-auto max-w-6xl px-4 py-5 md:px-6 md:py-7">
      <nav aria-label="Marketplace breadcrumb" className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Link to="/marketplace" className="inline-flex min-h-[44px] items-center gap-1 text-slate-300 hover:text-white"><ArrowLeft size={16} aria-hidden="true" /> Marketplace</Link>
        <span className="text-slate-600" aria-hidden="true">/</span>
        <Link to={exchangeLink()} className="inline-flex min-h-[44px] items-center text-teal-200">Equipment Donations</Link>
      </nav>
      {page === 'home' ? <header className="rounded-3xl border border-teal-400/35 bg-gradient-to-br from-teal-950 via-slate-900 to-slate-950 p-5 sm:p-9">
        <HandHeart className="mb-4 text-teal-200" size={36} aria-hidden="true" />
        <h1 className="max-w-2xl text-3xl font-black tracking-tight text-white sm:text-5xl">A to Zenith Equipment Exchange</h1>
        <p className="mt-3 max-w-2xl text-base text-teal-50/85">Put surplus surveying equipment back to work in field labs, apprenticeships, public programs and qualifying surveying firms.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          {nav.map(([key, label, Icon], i) => <Link key={key} className={i < 2 ? primary : secondary} to={exchangeLink(key)}>
            <Icon size={17} aria-hidden="true" />{label}
          </Link>)}
        </div>
      </header> : <nav aria-label="Equipment Exchange" className="mb-5 flex flex-wrap gap-2">
        {nav.map(([key, label]) => <Link key={key} className={key === page ? primary : secondary} aria-current={key === page ? 'page' : undefined}
          to={exchangeLink(key, ['mine', 'donate', 'request'].includes(key) ? firmQuery : {})}>{label}</Link>)}
      </nav>}
      {feed.error && <div className="mt-5"><ErrorLine text={feed.error} /><button type="button" className={secondary + ' mt-2'} onClick={feed.reload}>Try again</button></div>}
      {page === 'home' && <div className="mt-5 grid gap-3 md:grid-cols-3">
        <section className={panel}><h2 className="font-bold text-white">Who can take part</h2><p className="mt-1 text-sm text-slate-300">Individual surveyors and authorized company representatives can donate. Verified schools, training programs, nonprofits, public institutions and qualifying firms can request equipment.</p></section>
        <section className={panel}><h2 className="font-bold text-white">How matching works</h2><p className="mt-1 text-sm text-slate-300">Program staff review offers and needs. The exchange ranks compatible equipment and shows each party the reasons, expected costs and proposed terms.</p></section>
        <section className={panel}><h2 className="font-bold text-white">Pickup and shipping</h2><p className="mt-1 text-sm text-slate-300">Donors and recipients agree on pickup, delivery or shipping. The exchange reserves equipment once both parties accept.</p></section>
      </div>}
      {page === 'home' && config?.published && <details className={panel + ' mt-4 text-sm text-slate-300'}>
        <summary className="cursor-pointer font-bold text-white">Pilot eligibility and verification policy</summary>
        {[['Eligibility', config.eligibility], ['Qualifying firms', config.firmCriteria], ['Verification evidence', config.evidence]].map(([title, value]) =>
          <div key={title} className="mt-3"><h3 className="font-bold text-white">{title}</h3><p className="whitespace-pre-wrap">{value}</p></div>)}
      </details>}
      {page === 'home' && data?.impact && <div className={panel + ' mt-4'}><p className="text-3xl font-black text-teal-200">{data.impact.inService}</p><h2 className="font-bold text-white">Equipment confirmed in service</h2></div>}
      {page === 'home' && data?.stories?.map((story: string, i: number) => <p className={panel + ' mt-4 whitespace-pre-wrap'} key={i}>{story}</p>)}
      {!data && !feed.error && <p role="status" className="mt-4 text-sm text-slate-400">Loading Equipment Exchange…</p>}
      {data && ['offers', 'needs'].includes(page) && <>
        <h1 className="mb-4 text-2xl font-bold text-white">{page === 'offers' ? 'Available equipment' : 'Open equipment needs'}</h1>
        {detail && <Link className={secondary + ' mb-4'} to={exchangeLink(page)}>Back to results</Link>}
        {page === 'offers' && !detail && <div className={panel + ' mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4'}>
          {(['category', 'condition', 'handoff'] as const).map((key, i) => <Field key={key} label={['Category', 'Condition', 'Handoff'][i]} value={publicParams[key]}
            options={config[['categories', 'conditions', 'methods'][i]]} onChange={(v: string) => update({ [key]: v, page: '' })} />)}
          <RegionFilter value={publicParams.region || ''} change={region => update({ region, page: '' })} />
        </div>}
        <div className={detail ? '' : 'grid gap-4 md:grid-cols-2'}>
          {(page === 'offers' ? data.offers : data.needs).map((r: any) => <PublicCard key={r.id} record={r} offer={page === 'offers'} detail={!!detail} />)}
        </div>
        {!(page === 'offers' ? data.offers : data.needs).length && <p className={panel + ' text-sm text-slate-300'}>{detail ? 'This listing is unavailable.' : page === 'offers' ? 'No approved equipment matches these filters.' : 'There are no published open needs yet.'}</p>}
        {!detail && (currentPage > 0 || (page === 'offers' ? data.moreOffers : data.moreNeeds)) && <div className="mt-4 flex gap-2">
          {currentPage > 0 && <button className={secondary} type="button" onClick={() => update({ page: String(currentPage - 1) })}>Previous</button>}
          {(page === 'offers' ? data.moreOffers : data.moreNeeds) && <button className={secondary} type="button" onClick={() => update({ page: String(currentPage + 1) })}>Next</button>}
        </div>}
      </>}
      {memberPage && gated && <div className={panel + ' mt-4'}>
        <h2 className="font-bold text-white">{authLoading ? 'Checking your account…' : 'Sign in to use the Equipment Exchange'}</h2>
        {!authLoading && <button type="button" className={primary + ' mt-3'} onClick={onSignIn}>Sign in</button>}
      </div>}
      {memberPage && !!user && <>
        <ErrorLine text={personal.error} />
        {config && !account && !personal.error && <p role="status">Loading your exchange activity…</p>}
        {config && account && (recordId && !record ? <p role="status">Loading the requested record… <Link className="text-teal-200 underline" to={exchangeLink('mine', firmQuery)}>Return to your activity</Link></p> :
          page === 'mine' ? <MyExchange account={account} config={config} reload={personal.reload} user={user} firm={firm} /> :
            page === 'organization' ? <OrganizationForm key={(record?.id || firm || 'new') + ':' + (record?.rev || 0)}
              record={record} firm={firm} config={config} reload={personal.reload} onSaved={afterSave} /> :
              <SubmissionForm key={[page, record?.id, record?.rev, source, firm].join(':')} kind={page === 'donate' ? 'offer' : 'request'}
                record={record} account={account} firm={firm} config={config} user={user}
                prefill={prefill && { ...prefill, category: prefillLine?.category || prefill.category }}
                reload={personal.reload} onSaved={afterSave} />)}
      </>}
    </div>
  </div>;
}

function RegionFilter({ value, change }: { value: string; change: (v: string) => void }) {
  const [area, setArea] = useState(value);
  return <form className="flex items-end gap-1" onSubmit={e => { e.preventDefault(); change(area); }}>
    <div className="min-w-0 flex-1"><Field label="Region" value={area} onChange={setArea} placeholder="For example, CO" /></div>
    <button type="submit" className={secondary}>Apply</button>
  </form>;
}

function PublicCard({ record, offer, detail }: any) {
  const page = offer ? 'offers' : 'needs';
  return <article className={panel + ' space-y-3'}>
    {record.photos?.length > 0 && <div className="grid grid-cols-2 gap-2">
      {record.photos.slice(0, detail ? 8 : 1).map((file: string) => <img key={file} src={exchangeFile(file)} alt={record.title} loading="lazy" className="aspect-video w-full rounded-lg object-cover" />)}
    </div>}
    <div>
      <p className="text-xs font-bold uppercase tracking-wide text-teal-200">{[record.category || record.type, record.region].filter(Boolean).join(' · ')}</p>
      <h2 className="text-lg font-bold text-white">{detail ? record.title : <Link className="hover:underline" to={exchangeLink(page, { show: record.id })}>{record.title}</Link>}</h2>
      {record.organization && <p className="text-sm text-slate-400">{record.organization}</p>}
    </div>
    <p className="whitespace-pre-wrap break-words text-sm text-slate-200">{record.summary}</p>
    {offer ? <>
      <p className="text-sm text-slate-300">{record.condition} · {record.quantity} available · {record.handoff.join(', ')}</p>
      <Link to={exchangeLink('request', { ref: record.id })} className={primary}>Request a match <ArrowRight size={16} aria-hidden="true" /></Link>
    </> : <ul className="divide-y divide-slate-700">{record.lines.map((line: any) => <li key={line.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
      <span>{line.quantity} × {line.category}{!line.essential && ' · Optional'}</span>
      <Link to={exchangeLink('donate', { ref: record.id, line: line.id })} className={secondary}>Offer equipment</Link>
    </li>)}</ul>}
  </article>;
}

function MyExchange({ account, user, firm, config, reload }: any) {
  const records = account.records;
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h1 className="text-2xl font-bold text-white">{firm ? 'Company equipment activity' : 'My donations & requests'}</h1>
      <NotifyToggle label="Notify me about equipment matches and transfers" />
    </div>
    {account.matches.length > 0 && <section className="space-y-3">
      <h2 className="text-lg font-bold text-white">Matches and handoffs</h2>
      {account.matches.map((m: any) => <TransferCard key={m.id + ':' + m.rev} match={m} config={config} reload={reload} />)}
    </section>}
    <section className="space-y-3">
      <h2 className="text-lg font-bold text-white">Submissions</h2>
      {!records.some((r: any) => r.kind !== 'org') && <p className={panel + ' text-sm text-slate-300'}>Your donation offers and equipment requests will appear here.</p>}
      {records.filter((r: any) => r.kind !== 'org').map((r: any) => <MyRecord key={r.id} record={r} firm={firm} reload={reload} />)}
    </section>
    <section className="space-y-3">
      <h2 className="text-lg font-bold text-white">{firm ? 'Firm verification' : 'Organizations'}</h2>
      {records.filter((r: any) => r.kind === 'org').map((r: any) =>
        <OrganizationCard key={r.id} record={r} user={user} reload={reload} />)}
      {(!firm || !records.some((r: any) => r.kind === 'org')) && <Link to={exchangeLink('organization', firm ? { firm } : {})} className={secondary}>
        {firm ? 'Verify company as a recipient' : 'Register an organization'}
      </Link>}
    </section>
  </div>;
}

function MyRecord({ record: r, firm, reload }: any) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function act(action: string, line?: string) {
    setBusy(true);
    setError('');
    try { await exchangeWrite({ action, id: r.id, rev: r.rev, line }); reload(); }
    catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  }
  return <article className={panel + ' space-y-2'}>
    <p className="text-xs font-semibold uppercase text-teal-200">{r.kind === 'offer' ? 'Equipment offer' : 'Equipment request'} · {labelStatus(r.status)}</p>
    <h3 className="font-bold text-white">{r.data.title || 'Untitled draft'}</h3>
    {r.review?.reason && <p className="text-sm text-slate-300">{r.review.reason}</p>}
    {r.quantities && <p className="text-sm text-slate-300">{r.quantities.total} offered · {r.quantities.outstanding} available · {r.quantities.reserved} reserved · {r.quantities.received} donated</p>}
    {r.lines?.map((l: any) => <div key={l.id} className="flex flex-wrap items-center gap-2 text-sm">
      <span>{l.category || 'Unspecified'} · {l.total} requested · {l.reserved} reserved · {l.received} received · {l.outstanding} outstanding{l.closed ? ' · Closed' : ''}</span>
      {!l.closed && ['approved', 'paused'].includes(r.status) && <button className={secondary} type="button" disabled={busy} onClick={() => act('closeLine', l.id)}>Close line</button>}
    </div>)}
    <AttachmentList files={r.files} />
    <ErrorLine text={error} />
    <div className="flex flex-wrap gap-2">
      {r.status !== 'withdrawn' && <Link className={secondary} to={exchangeLink(r.kind === 'offer' ? 'donate' : 'request', { record: r.id, ...(firm ? { firm } : {}) })}>Edit</Link>}
      {r.status === 'approved' && <button className={secondary} type="button" disabled={busy} onClick={() => act('pause')}>Pause</button>}
      {r.status === 'paused' && <button className={secondary} type="button" disabled={busy} onClick={() => act('resume')}>Resume</button>}
      {r.status !== 'withdrawn' && <button className={secondary} type="button" disabled={busy} onClick={() => act('withdraw')}>Withdraw</button>}
    </div>
  </article>;
}

function OrganizationCard({ record: r, user, reload }: any) {
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isFirm = r.scope.startsWith('firm:');
  async function delegate(name: string, remove = false) {
    setBusy(true);
    setError('');
    try { await exchangeWrite({ action: 'delegate', id: r.id, username: name, remove }); setUsername(''); reload(); }
    catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  }
  return <article className={panel + ' space-y-2'}>
    <h3 className="font-bold text-white">{r.data.name || 'Organization draft'}</h3>
    <p className="text-sm text-slate-300">{r.data.type} · {labelStatus(r.status)}</p>
    {r.review?.reason && <p className="text-sm text-slate-300">{r.review.reason}</p>}
    {['draft', 'rejected'].includes(r.status) && (isFirm || r.owner === user.id) &&
      <Link className={secondary} to={exchangeLink('organization', { record: r.id, ...(isFirm ? { firm: r.scope.slice(5) } : {}) })}>Edit verification</Link>}
    {!isFirm && r.owner === user.id && r.status === 'verified' && <>
      <h4 className="font-bold text-white">Delegated staff</h4>
      <form className="flex flex-wrap items-end gap-2" onSubmit={e => { e.preventDefault(); delegate(username); }}>
        <Field label="Surveyor Scout username" value={username} onChange={setUsername} />
        <button type="submit" className={secondary} disabled={busy || !username.trim()}>Grant access</button>
      </form>
      {r.staff.map((staff: any) => <div key={staff.id} className="flex items-center gap-2 text-sm">
        @{staff.username} <button type="button" className={secondary} disabled={busy} onClick={() => delegate(staff.username, true)}>Remove access</button>
      </div>)}
    </>}
    <ErrorLine text={error} />
  </article>;
}
