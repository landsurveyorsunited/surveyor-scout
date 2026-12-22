import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { shortlists, shortlist, shortDate, type Shortlist, type ShortlistSummary } from '../services/shortlists.ts';
import { ApiError } from '../services/api.ts';
import { tap } from '../components/Admin/ResponsiveTable.tsx';
import { US_STATES } from '../utils/usStates.ts';

const TITLE = 'Surveyor Scout State Shortlist';
const link = `text-brand-accent underline underline-offset-2 hover:text-white inline-flex items-center ${tap}`;
const stateName = (code: string) => US_STATES.find((s) => s.abbr === code.toUpperCase())?.name || code.toUpperCase();
const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;
const siteHref = (url: string) => (/^https?:/i.test(url) ? url : `https://${url}`);

const Page: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="w-full h-full overflow-y-auto">
    <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-8 pb-32 text-gray-300">{children}</div>
  </div>
);
const Status: React.FC<{ children: React.ReactNode }> = ({ children }) => <p className="text-sm text-gray-400" role="status">{children}</p>;
const MethodologyLink = () => <Link to="/shortlist/methodology" className={link}>How firms are selected</Link>;

/** /shortlist, /shortlist/:state and /shortlist/methodology. */
/** onClaim opens the ownership claim for one firm by its company id (the directory card's claim modal). */
export const ShortlistPages: React.FC<{ slug?: string; onClaim?: (companyId: string) => void }> = ({ slug, onClaim }) => {
  if (!slug) return <ShortlistIndex />;
  if (slug.toLowerCase() === 'methodology') return <Methodology />;
  return <StateShortlist code={slug} onClaim={onClaim} />;
};

const ShortlistIndex: React.FC = () => {
  const [states, setStates] = useState<ShortlistSummary[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => { shortlists().then((r) => setStates([...(r.states || [])].sort((a, b) => a.stateName.localeCompare(b.stateName)))).catch(() => setError(true)); }, []);
  return (
    <Page>
      <h1 className="text-2xl sm:text-3xl font-bold text-white">{TITLE}</h1>
      <p className="mt-1 text-sm"><MethodologyLink /></p>
      <div className="mt-6">
        {error ? <Status>The shortlists couldn't be loaded. Try again in a moment.</Status>
          : !states ? <Status>Loading…</Status>
          : states.length === 0 ? <p>State shortlists are being researched.</p>
          : (
            <ul className="divide-y divide-gray-800 border-y border-gray-800">
              {states.map((s) => (
                <li key={s.state}>
                  <Link to={`/shortlist/${s.state.toLowerCase()}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-3 min-h-[44px] hover:bg-white/5 px-1">
                    <span className="font-bold text-white">{s.stateName}</span>
                    <span className="text-xs text-gray-400">{[s.edition, `${s.count} firm${s.count === 1 ? '' : 's'}`, shortDate(s.selectedAt) && `selected ${shortDate(s.selectedAt)}`].filter(Boolean).join(' · ')}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
      </div>
    </Page>
  );
};

const StateShortlist: React.FC<{ code: string; onClaim?: (companyId: string) => void }> = ({ code, onClaim }) => {
  const valid = /^[a-z]{2}$/i.test(code);
  const [list, setList] = useState<Shortlist | null>(null);
  const [status, setStatus] = useState<'loading' | 'missing' | 'error' | 'done'>(valid ? 'loading' : 'missing');
  useEffect(() => {
    if (!valid) return;
    let live = true;
    setStatus('loading');
    shortlist(code).then((r) => { if (!live) return; setList(r); setStatus(r?.firms?.length ? 'done' : 'missing'); })
      .catch((e) => { if (live) setStatus(e instanceof ApiError && e.status === 404 ? 'missing' : 'error'); });
    return () => { live = false; };
  }, [code, valid]);

  const name = list?.stateName || (valid ? stateName(code) : '');
  if (status === 'missing' || status === 'error') return (
    <Page>
      <h1 className="text-2xl sm:text-3xl font-bold text-white">{TITLE}</h1>
      <p className="mt-4">{status === 'error' ? "This shortlist couldn't be loaded. Try again in a moment." : `There is no current shortlist${name && US_STATES.some((s) => s.abbr === code.toUpperCase()) ? ` for ${name}` : ' for that state'}.`}</p>
      <p className="mt-2 text-sm"><Link to="/shortlist" className={link}>All state shortlists</Link></p>
    </Page>
  );
  return (
    <Page>
      <p className="text-sm"><Link to="/shortlist" className={link}>All state shortlists</Link></p>
      <h1 className="mt-2 text-2xl sm:text-3xl font-bold text-white">{TITLE} · {name}</h1>
      {status === 'loading' || !list ? <div className="mt-4"><Status>Loading…</Status></div> : (<>
        <p className="mt-1 text-sm text-gray-400">
          {list.edition && <span className="text-gray-200 font-semibold">{list.edition} · </span>}
          Selected {shortDate(list.selectedAt) || 'date not recorded'} · Methodology {list.methodologyVersion}
        </p>
        <ol className="mt-6 space-y-3">
          {[...list.firms].sort((a, b) => a.rank - b.rank).map((f) => (
            <li key={f.id} className="flex gap-3 p-3 sm:p-4 rounded-xl border border-gray-700 bg-gray-900/60">
              <span className="shrink-0 w-8 text-right text-lg font-bold text-brand-accent tabular-nums" aria-label={`Rank ${f.rank}`}>{f.rank}</span>
              <div className="flex-1 min-w-0">
                <Link to={`/?company=${encodeURIComponent(f.slug || f.id)}`} className="text-base font-bold text-white hover:underline break-words">{f.name}</Link>
                {f.cities.length > 0 && <p className="text-xs text-gray-400">{f.cities.join(', ')}</p>}
                {f.services.length > 0 && <p className="mt-1 text-sm text-gray-300">{f.services.slice(0, 4).join(' · ')}</p>}
                <p className="mt-1 flex flex-wrap items-center gap-x-4 text-sm">
                  {f.phone && <a href={telHref(f.phone)} className={link}>{f.phone}</a>}
                  {f.website && <a href={siteHref(f.website)} target="_blank" rel="noopener noreferrer" className={link}>Website</a>}
                  {f.managed ? <span className="inline-block px-2 py-0.5 rounded-full text-xs font-bold bg-gray-700 text-gray-200">Managed by company</span>
                    : onClaim ? <button type="button" onClick={() => onClaim(f.id)} className={`${link} text-xs`}>Claim listing</button>
                    : <Link to="/list" className={`${link} text-xs`}>Claim listing</Link>}
                </p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-6 text-xs text-gray-400">Ranking order in the property finder depends on the property's location and project, not this list.</p>
        <p className="mt-1 text-sm"><MethodologyLink /></p>
      </>)}
    </Page>
  );
};

const H2: React.FC<{ children: React.ReactNode }> = ({ children }) => <h2 className="mt-8 mb-2 text-lg font-bold text-white">{children}</h2>;

const Methodology: React.FC = () => (
  <Page>
    <p className="text-sm"><Link to="/shortlist" className={link}>All state shortlists</Link></p>
    <h1 className="mt-2 text-2xl sm:text-3xl font-bold text-white">How the State Shortlist is selected</h1>
    <div className="text-sm leading-relaxed">
      <H2>Purpose</H2>
      <p>A dated, evidence-backed selection of firms that property owners, commercial clients and contractors can realistically hire for land surveying in a state.</p>

      <H2>Eligibility</H2>
      <p className="mb-2">A firm must meet all five:</p>
      <ol className="list-decimal pl-5 space-y-1">
        <li>Its business identity resolves to one firm.</li>
        <li>It currently offers professional land surveying. GIS, drone imaging or mapping alone don't qualify.</li>
        <li>The state's required firm or individual credentials are verified with the state's own regulator. Where individual licensure is the route, there is a documented link between the licensee and the firm.</li>
        <li>It has a current office in the state, or explicit evidence that it accepts work there.</li>
        <li>It publishes at least one business phone, email, or contact or quote page.</li>
      </ol>

      <H2>Scoring</H2>
      <p className="mb-2">Out of 100 points. Each part scores 0%, 50% or 100% for no, partial or strong evidence.</p>
      <ul className="space-y-1">
        {([['Project fit', 30], ['Evidence of work in the state', 25], ['Geographic coverage in the state', 20], ['Ease of reaching the firm', 15], ['Independent corroboration', 10]] as const).map(([label, pts]) => (
          <li key={label} className="flex justify-between gap-4 border-b border-gray-800 py-1"><span>{label}</span><span className="tabular-nums text-white font-semibold">{pts}</span></li>
        ))}
      </ul>
      <p className="mt-3">Ties are broken by evidence of work in the state, then project fit, then a stable company key. A second reviewer checks the cutoff.</p>
      <p className="mt-2">Reviews, advertising, payment and whether a firm has claimed its listing are never part of the score.</p>

      <H2>Updates</H2>
      <ul className="list-disc pl-5 space-y-1">
        <li>Fewer than 10 firms are published when the evidence doesn't support 10.</li>
        <li>Credentials are rechecked about every 90 days, sooner near expiry. Lists refresh quarterly.</li>
        <li>A confirmed lapse removes a firm, and a validated alternate can replace it.</li>
        <li>Each list shows its edition and selection date.</li>
        <li>Firms can claim their profile to keep details current. Claiming doesn't change selection.</li>
      </ul>
    </div>
  </Page>
);
