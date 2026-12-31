import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { Company } from '../../types.ts';
import { favoritesService, FAVORITES_EVENT, listedFavorites, type FavoriteMeta } from '../../services/favoritesService.ts';
export { listedFavorites };
import { onUserDataChange } from '../../services/userSync.ts';
import { QuoteRequestDialog } from '../Directory/QuoteRequestDialog.tsx';
import { Notice, StatusChip, LoadingBlock, btnPrimary, btnSecondary, btnDanger, inputCls, fmtDate } from '../Org/ui.tsx';
import { StarIcon } from '../icons.tsx';

function useMeta() {
  const [meta, setMeta] = useState<FavoriteMeta>(favoritesService.getMeta);
  useEffect(() => {
    const sync = () => setMeta(favoritesService.getMeta());
    window.addEventListener(FAVORITES_EVENT, sync);
    const off = onUserDataChange('surveyorScoutFavoriteMeta', sync);
    return () => { off(); window.removeEventListener(FAVORITES_EVENT, sync); };
  }, []);
  return meta;
}

const place = (c: Company) => [c.address?.city, c.address?.state].filter(Boolean).join(', ');
/** A full link to an app route that works with both path and hash routing. */
function appLink(route: string) {
  const u = new URL(window.location.href);
  return u.hash.startsWith('#/') ? `${u.origin}${u.pathname}#${route}` : `${u.origin}${route}`;
}
const profileUrl = (c: Company) => appLink(`/surveyor/${encodeURIComponent(c.slug)}`);
const shareLink = (ids: string[]) => appLink(`/my-favorites?share=${ids.map(encodeURIComponent).join(',')}`);

function exportCsv(firms: Company[], meta: FavoriteMeta) {
  const cell = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const rows = [['Firm', 'City', 'State', 'Phone', 'Website', 'Rating', 'Reviews', 'Saved', 'Note', 'Profile']]
    .concat(firms.map((c) => [c.name, c.address?.city, c.address?.state, c.phone, c.website, c.reviewCount ? c.rating : '', c.reviewCount || 0,
      meta[c.id]?.savedAt?.slice(0, 10) || '', meta[c.id]?.note || '', profileUrl(c)].map(String)));
  const blob = new Blob([rows.map((r) => r.map(cell).join(',')).join('\n')], { type: 'text/csv' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'saved-surveyors.csv' });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

interface Props { companies: Company[]; directoryLoaded: boolean; favoriteIds: string[]; toggleFavorite: (id: string) => void; onSignIn: () => void }

export const SavedFirms: React.FC<Props> = ({ companies, directoryLoaded, favoriteIds, toggleFavorite, onSignIn }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(window.location.hash ? location.search : window.location.search);
  const shared = (params.get('share') || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 100);
  const meta = useMeta();
  const [sort, setSort] = useState<'recent' | 'name' | 'rating'>('recent');
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [comparing, setComparing] = useState(false);
  const [quoteQueue, setQuoteQueue] = useState<Company[]>([]);
  const [msg, setMsg] = useState<{ tone: 'success' | 'info' | 'error'; text: string } | null>(null);

  const ids = shared.length ? shared : favoriteIds;
  const { listed, missing } = listedFavorites(ids, companies, directoryLoaded);
  const order = useMemo(() => new Map(favoriteIds.map((id, i) => [id, i])), [favoriteIds]);
  const firms = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const shown = needle ? listed.filter((c) => `${c.name} ${place(c)} ${(c.services || []).join(' ')} ${meta[c.id]?.note || ''}`.toLowerCase().includes(needle)) : listed;
    // "Recent" uses the saved date when there is one, otherwise the order firms were saved in.
    const when = (c: Company) => meta[c.id]?.savedAt || `0${String(order.get(c.id) ?? 0).padStart(6, '0')}`;
    return [...shown].sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name)
      : sort === 'rating' ? (b.reviewCount ? b.rating : 0) - (a.reviewCount ? a.rating : 0) || a.name.localeCompare(b.name)
      : when(b).localeCompare(when(a)));
  }, [listed, q, sort, meta, order]);

  // Drop selections for firms that left the list.
  useEffect(() => { setPicked((p) => { const keep = new Set([...p].filter((id) => listed.some((c) => c.id === id))); return keep.size === p.size ? p : keep; }); }, [listed.length]);
  const pickedFirms = firms.filter((c) => picked.has(c.id));
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });

  if (!directoryLoaded && !listed.length && ids.length) return <LoadingBlock label="Loading your saved firms" />;

  if (shared.length) {
    const fresh = listed.filter((c) => !favoriteIds.includes(c.id));
    return (
      <div className="space-y-3">
        <Notice tone="info">A shared list of {listed.length} firm{listed.length === 1 ? '' : 's'}.{missing.length ? ` ${missing.length} ${missing.length === 1 ? 'is' : 'are'} no longer listed.` : ''}</Notice>
        <div className="flex flex-wrap gap-2">
          <button className={btnPrimary} disabled={!fresh.length} onClick={() => { favoritesService.addMany(fresh.map((c) => c.id)); navigate('/my-favorites', { replace: true }); }}>
            {fresh.length ? `Save ${fresh.length === listed.length ? 'all' : `${fresh.length} new`} to my list` : 'All already saved'}</button>
          <Link to="/my-favorites" className={btnSecondary}>My saved firms</Link>
        </div>
        <ul className="space-y-2">{listed.map((c) => <FirmRow key={c.id} c={c} saved={favoriteIds.includes(c.id)} onStar={() => toggleFavorite(c.id)} onQuote={() => setQuoteQueue([c])} />)}</ul>
        {quoteQueue[0] && <QuoteRequestDialog key={quoteQueue[0].id} firm={{ id: quoteQueue[0].id, name: quoteQueue[0].name }} onClose={() => setQuoteQueue([])} onSignIn={onSignIn} />}
      </div>
    );
  }

  const gone = missing.length > 0 && (
    <Notice tone="warn">
      {missing.length} saved firm{missing.length === 1 ? ' is' : 's are'} no longer listed in the directory.{' '}
      <button className="underline font-bold" onClick={() => favoritesService.removeMany(missing)}>Remove {missing.length === 1 ? 'it' : 'them'}</button>
    </Notice>
  );

  if (!listed.length) return (
    <div className="space-y-3">
      {gone}
      <div className="py-10 text-center">
        <StarIcon className="w-10 h-10 mx-auto text-brand-accent/60 mb-3" aria-hidden="true" />
        <p className="text-white font-bold">No saved firms yet</p>
        <p className="text-sm text-gray-400 mt-1 mb-4">Tap the star on any surveying firm to keep it here, with your own notes.</p>
        <Link to="/find" className={btnPrimary}>Find a surveyor</Link>
      </div>
    </div>
  );

  const quotable = pickedFirms.filter((c) => c.inquiryDelivery === 'inbox');
  const copyShare = async () => {
    const link = shareLink((pickedFirms.length ? pickedFirms : firms).map((c) => c.id));
    try { await navigator.clipboard.writeText(link); setMsg({ tone: 'success', text: 'Link copied. Anyone with it sees these firms (not your notes).' }); }
    catch { setMsg({ tone: 'info', text: link }); }
  };
  const scope = pickedFirms.length ? `${pickedFirms.length} selected` : 'all';

  return (
    <div className="space-y-3">
      {gone}
      <div className="flex flex-wrap items-center gap-2">
        {listed.length > 5 && <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search saved firms and notes" aria-label="Search saved firms" className={`${inputCls} flex-1 min-w-[180px] !w-auto`} />}
        <select value={sort} onChange={(e) => setSort(e.target.value as any)} aria-label="Sort" className={`${inputCls} !w-auto`}>
          <option value="recent">Recently saved</option><option value="name">Name</option><option value="rating">Rating</option>
        </select>
        <div className="ml-auto flex gap-2">
          <button className={btnSecondary} onClick={copyShare}>Share {scope}</button>
          <button className={btnSecondary} onClick={() => exportCsv(pickedFirms.length ? pickedFirms : firms, meta)}>Export CSV</button>
        </div>
      </div>

      {/* Actions on the ticked firms. Sticky so it stays in reach on long lists. */}
      <div className="sticky top-0 z-10 -mx-1 px-1 py-2 bg-brand-primary/95 backdrop-blur flex flex-wrap items-center gap-2 text-sm">
        <label className="flex items-center gap-2 text-gray-300 min-h-[44px] md:min-h-0">
          <input type="checkbox" className="accent-[#ff9900] w-4 h-4" checked={pickedFirms.length === firms.length && firms.length > 0}
            onChange={(e) => setPicked(e.target.checked ? new Set(firms.map((c) => c.id)) : new Set())} />
          {pickedFirms.length ? `${pickedFirms.length} selected` : 'Select'}
        </label>
        {pickedFirms.length > 0 && <>
          <button className={btnPrimary} disabled={!quotable.length} onClick={() => { setQuoteQueue(quotable); if (quotable.length > 1) setMsg({ tone: 'info', text: `The request form opens for each of the ${quotable.length} firms in turn. Closing one moves on to the next.` }); }}
            title={quotable.length < pickedFirms.length ? 'Some of these firms only take calls or email' : undefined}>
            Request quote{quotable.length === 1 ? '' : 's'}{quotable.length > 0 && quotable.length < pickedFirms.length ? ` (${quotable.length})` : ''}</button>
          <button className={btnSecondary} disabled={pickedFirms.length < 2 || pickedFirms.length > 4} onClick={() => setComparing((v) => !v)}
            title={pickedFirms.length < 2 || pickedFirms.length > 4 ? 'Pick 2 to 4 firms' : undefined}>{comparing ? 'Hide compare' : 'Compare'}</button>
          <button className={btnDanger} onClick={() => { favoritesService.removeMany([...picked]); setPicked(new Set()); setComparing(false); }}>Remove</button>
        </>}
      </div>
      {msg && <Notice tone={msg.tone}><span className="break-all">{msg.text}</span></Notice>}
      {comparing && pickedFirms.length >= 2 && pickedFirms.length <= 4 && <Compare firms={pickedFirms} meta={meta} />}
      {quotable.length > 0 && quotable.length < pickedFirms.length && <p className="text-xs text-gray-400">{pickedFirms.length - quotable.length} selected firm{pickedFirms.length - quotable.length === 1 ? " doesn't" : "s don't"} take requests here yet; call or email them from their card.</p>}

      <ul className="space-y-2">
        {firms.map((c) => <FirmRow key={c.id} c={c} saved picked={picked.has(c.id)} onPick={() => toggle(c.id)} meta={meta[c.id]}
          onStar={() => toggleFavorite(c.id)} onQuote={() => setQuoteQueue([c])} />)}
      </ul>
      {!firms.length && <p className="text-sm text-gray-400">No saved firm matches “{q}”. <button className="underline text-brand-accent" onClick={() => setQ('')}>Clear search</button></p>}

      {quoteQueue[0] && (
        <QuoteRequestDialog key={quoteQueue[0].id} firm={{ id: quoteQueue[0].id, name: quoteQueue[0].name }}
          onClose={() => setQuoteQueue((qq) => qq.slice(1))} onSignIn={onSignIn} />
      )}
    </div>
  );
};

const FirmRow: React.FC<{ c: Company; saved: boolean; picked?: boolean; onPick?: () => void; meta?: { savedAt?: string; note?: string }; onStar: () => void; onQuote: () => void }> =
  ({ c, saved, picked, onPick, meta, onStar, onQuote }) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(meta?.note || '');
  useEffect(() => { if (!editing) setDraft(meta?.note || ''); }, [meta?.note, editing]);
  const saveNote = () => { favoritesService.setNote(c.id, draft.trim()); setEditing(false); };
  return (
    <li className={`p-3 rounded-xl bg-gray-900/60 border ${picked ? 'border-brand-accent' : 'border-gray-700'}`}>
      <div className="flex items-start gap-3">
        {onPick && <input type="checkbox" checked={!!picked} onChange={onPick} aria-label={`Select ${c.name}`} className="accent-[#ff9900] w-5 h-5 mt-3 shrink-0" />}
        {c.logoUrl ? <img src={c.logoUrl} alt="" className="w-12 h-12 rounded-lg object-contain bg-white shrink-0" loading="lazy" />
          : <div className="w-12 h-12 rounded-lg bg-gray-800 grid place-items-center text-lg font-black text-gray-400 shrink-0" aria-hidden="true">{c.name.charAt(0)}</div>}
        <div className="flex-1 min-w-0">
          <Link to={`/surveyor/${encodeURIComponent(c.slug)}`} state={{ returnTo: 'favorites' }} className="font-bold text-white hover:underline">{c.name}</Link>
          <p className="text-xs text-gray-400">
            {[place(c), c.reviewCount ? `★ ${c.rating.toFixed(1)} (${c.reviewCount})` : 'No reviews yet', meta?.savedAt && `saved ${fmtDate(meta.savedAt)}`].filter(Boolean).join(' · ')}
            {' '}{c.verificationLevel === 'Verified Business' && <StatusChip tone="good">Verified</StatusChip>}
          </p>
          {!editing && meta?.note && <p className="mt-1.5 text-sm text-amber-100/90 whitespace-pre-wrap break-words">{meta.note}</p>}
          {editing && (
            <div className="mt-2">
              <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={3} maxLength={2000} autoFocus aria-label={`Note about ${c.name}`}
                placeholder="Only you can see this, e.g. “Called Tue, quote $1,200, can start in May”" className={inputCls} />
              <div className="mt-1.5 flex gap-2"><button className={btnPrimary} onClick={saveNote}>Save note</button><button className={btnSecondary} onClick={() => setEditing(false)}>Cancel</button></div>
            </div>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            {c.inquiryDelivery === 'inbox' && <button className="font-bold text-brand-accent hover:underline min-h-[44px] md:min-h-0" onClick={onQuote}>Request a quote</button>}
            {c.phone && <a href={`tel:${c.phone}`} className="text-gray-300 hover:text-white min-h-[44px] md:min-h-0 inline-flex items-center">{c.phone}</a>}
            {c.website && <a href={c.website} target="_blank" rel="noopener noreferrer" className="text-gray-300 hover:text-white min-h-[44px] md:min-h-0 inline-flex items-center">Website ↗</a>}
            {onPick && !editing && <button className="text-gray-400 hover:text-white min-h-[44px] md:min-h-0" onClick={() => setEditing(true)}>{meta?.note ? 'Edit note' : 'Add note'}</button>}
          </div>
        </div>
        <button onClick={onStar} aria-pressed={saved} aria-label={saved ? `Remove ${c.name} from Saved` : `Save ${c.name}`}
          className={`w-11 h-11 grid place-items-center rounded-full shrink-0 hover:bg-white/5 ${saved ? 'text-brand-accent' : 'text-gray-500'}`}>
          <StarIcon className="w-6 h-6" />
        </button>
      </div>
    </li>
  );
};

const Compare: React.FC<{ firms: Company[]; meta: FavoriteMeta }> = ({ firms, meta }) => {
  const rows: [string, (c: Company) => React.ReactNode][] = [
    ['Location', place],
    ['Rating', (c) => (c.reviewCount ? `★ ${c.rating.toFixed(1)} from ${c.reviewCount}` : 'No reviews yet')],
    ['Status', (c) => c.verificationLevel],
    ['Services', (c) => (c.services || []).slice(0, 6).join(', ') || '—'],
    ['Staff', (c) => c.employeeCount || '—'],
    ['Service radius', (c) => (c.serviceRadius ? `${c.serviceRadius} mi` : '—')],
    ['Takes requests here', (c) => (c.inquiryDelivery === 'inbox' ? 'Yes' : 'Call or email')],
    ['Your note', (c) => meta[c.id]?.note || '—'],
  ];
  return (
    <div className="overflow-x-auto rounded-xl border border-gray-700">
      <table className="w-full text-sm text-left min-w-[480px]">
        <thead><tr className="bg-gray-800/80"><th className="p-2 w-32" /><>{firms.map((c) => <th key={c.id} scope="col" className="p-2 font-bold text-white align-top">{c.name}</th>)}</></tr></thead>
        <tbody>{rows.map(([label, f]) => (
          <tr key={label} className="border-t border-gray-800"><th scope="row" className="p-2 text-xs text-gray-400 font-semibold align-top">{label}</th>
            {firms.map((c) => <td key={c.id} className="p-2 text-gray-200 align-top whitespace-pre-wrap">{f(c)}</td>)}</tr>
        ))}</tbody>
      </table>
    </div>
  );
};
