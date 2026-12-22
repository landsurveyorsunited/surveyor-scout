/** Vendor Studio → Products: catalog, editor, CSV upload and the product feed. */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { btnPrimary, btnSecondary, btnDanger, inputCls, Field, Notice, StatusChip, LoadingBlock, fmtDate } from '../../Org/ui.tsx';
import { uploadListingPhoto } from '../../../services/listingService.ts';
import { money } from '../../MarketCard.tsx';
import { vendorApi, mapColumns, parseCsv, readFeed, STATUS_LABEL, type Feed, type ImportResult, type Product } from './vendorApi.ts';

const EMPTY = { title: '', kind: 'product', category: '', brand: '', model: '', condition: 'New', price: '', stock: '', warranty: '', serves: '', description: '',
  photos: [] as string[], buyUrl: '', specSheetUrl: '', sku: '', status: 'active' };
type Form = typeof EMPTY;
const toForm = (p: Product): Form => ({ title: p.title, kind: p.productKind || 'product', category: p.category, brand: p.brand, model: p.model, condition: p.condition || 'New',
  price: p.price ? String(p.price) : '', stock: p.stock == null ? '' : String(p.stock), warranty: p.warranty || '', serves: p.serves || '', description: p.description,
  photos: p.photos, buyUrl: p.buyUrl, specSheetUrl: p.specSheetUrl || '', sku: p.sku || '', status: p.status });
const tone = (s: string) => (s === 'active' ? 'good' : s === 'paused' || s === 'sold' ? 'warn' : s === 'removed' ? 'bad' : 'neutral') as 'good' | 'warn' | 'bad' | 'neutral';
const feedDue = (f: Feed | null) => !!f?.url && (!f.lastRunAt || Date.now() - Date.parse(f.lastRunAt) > 864e5);

export const ProductsTab: React.FC<{ orgId: string; canOwn: boolean; onChange?: () => void }> = ({ orgId, canOwn, onChange }) => {
  const [data, setData] = useState<Awaited<ReturnType<typeof vendorApi.products>> | null>(null);
  const [err, setErr] = useState('');
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const [filter, setFilter] = useState('all');
  const load = useCallback(async () => {
    try { setData(await vendorApi.products(orgId)); setErr(''); } catch (e: any) { setErr(e.message); }
  }, [orgId]);
  useEffect(() => { load(); }, [load]);
  const refreshAll = async () => { await load(); onChange?.(); };

  const act = async (p: Product, body: Record<string, unknown>) => {
    try { await vendorApi.update(orgId, p.id, body); await refreshAll(); } catch (e: any) { setErr(e.message); }
  };
  const del = async (p: Product) => {
    if (!confirm(`Delete "${p.title}" for good?`)) return;
    try { await vendorApi.remove(orgId, p.id); await refreshAll(); } catch (e: any) { setErr(e.message); }
  };

  if (!data) return err ? <Notice tone="error">{err}</Notice> : <LoadingBlock label="Loading products" />;
  if (editing) return <ProductForm orgId={orgId} product={editing === 'new' ? null : editing} categories={data.categories} conditions={data.conditions}
    onDone={async (saved) => { setEditing(null); if (saved) await refreshAll(); }} />;
  const live = data.products.filter((p) => p.status === 'active').length;
  const shown = data.products.filter((p) => filter === 'all' || p.status === filter);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm text-gray-300 flex-1 min-w-[12rem]"><b className="text-white tabular-nums">{live}</b> of {data.limits.products} live products · {data.products.length} in total</p>
        <select className={`${inputCls} w-auto`} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Show">
          <option value="all">All</option>{Object.entries(STATUS_LABEL).filter(([k]) => k !== 'removed').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className={btnPrimary} onClick={() => setEditing('new')}>Add product</button>
      </div>
      {err && <Notice tone="error">{err}</Notice>}
      {!shown.length ? <p className="text-sm text-gray-400 py-6 text-center">{data.products.length ? 'Nothing with this status.' : 'No products yet. Add one, upload a spreadsheet, or connect a product feed below.'}</p> : (
        <ul className="divide-y divide-gray-800 rounded-xl border border-gray-800">
          {shown.map((p) => (
            <li key={p.id} className="p-3 flex flex-wrap items-center gap-3">
              <div className="w-14 h-14 rounded-lg bg-white overflow-hidden shrink-0 flex items-center justify-center">
                {p.photos[0] ? <img src={p.photos[0]} alt="" className="w-full h-full object-contain" /> : <span className="text-gray-400 font-black">{p.title[0]}</span>}
              </div>
              <div className="flex-1 min-w-[12rem]">
                <Link to={`/item/${encodeURIComponent(p.slug)}`} className="font-bold text-white hover:text-brand-accent">{p.title}</Link>
                <p className="text-xs text-gray-400">
                  {[p.priceText ? money(p.priceText) : p.productKind === 'service' ? 'Request a quote' : 'Call for price', p.category, p.stock != null ? `${p.stock} in stock` : '', p.sku && `SKU ${p.sku}`].filter(Boolean).join(' · ')}
                </p>
                <p className="text-xs text-gray-400 tabular-nums">This week: {p.stats?.views || 0} views · {p.stats?.clicks || 0} store clicks · {p.stats?.inquiries || 0} inquiries · {p.stats?.saves || 0} saves</p>
              </div>
              <StatusChip tone={tone(p.status)}>{STATUS_LABEL[p.status] || p.status}</StatusChip>
              {p.deal && <StatusChip tone="good">Deal</StatusChip>}
              {p.sponsored && <StatusChip>Sponsored</StatusChip>}
              <div className="flex flex-wrap gap-1.5">
                <button className={btnSecondary} onClick={() => setEditing(p)}>Edit</button>
                {p.status === 'active' && <button className={btnSecondary} onClick={() => act(p, { status: 'paused' })}>Pause</button>}
                {p.status === 'active' && <button className={btnSecondary} onClick={() => act(p, { status: 'sold' })}>Sold out</button>}
                {p.status !== 'active' && p.status !== 'removed' && <button className={btnSecondary} onClick={() => act(p, { status: 'active' })}>Go live</button>}
                <button className={btnDanger} onClick={() => del(p)}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <ImportPanel orgId={orgId} feed={data.feed} canOwn={canOwn} onImported={refreshAll} />
    </div>
  );
};

const ProductForm: React.FC<{ orgId: string; product: Product | null; categories: string[]; conditions: string[]; onDone: (saved: boolean) => void }> = ({ orgId, product, categories, conditions, onDone }) => {
  const [f, setF] = useState<Form>(() => (product ? toForm(product) : EMPTY));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const service = f.kind === 'service';
  const addPhotos = async (files: FileList | null) => {
    if (!files) return;
    setBusy(true);
    try { for (const file of [...files].slice(0, 10 - f.photos.length)) { const url = await uploadListingPhoto(file); setF((x) => ({ ...x, photos: [...x.photos, url] })); } }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      if (product) await vendorApi.update(orgId, product.id, f); else await vendorApi.create(orgId, f);
      onDone(true);
    } catch (x: any) { setErr(x.message); setBusy(false); }
  };
  return (
    <form onSubmit={save} className="space-y-3 max-w-3xl">
      <h2 className="text-lg font-black text-white">{product ? 'Edit product' : 'Add a product or service'}</h2>
      <div className="flex gap-2" role="radiogroup" aria-label="Type">
        {(['product', 'service'] as const).map((k) => (
          <button type="button" key={k} role="radio" aria-checked={f.kind === k} onClick={() => setF((x) => ({ ...x, kind: k }))}
            className={`px-3 py-1.5 rounded-full text-sm font-bold border ${f.kind === k ? 'bg-brand-accent text-black border-brand-accent' : 'border-gray-700 text-gray-300'}`}>
            {k === 'product' ? 'Product' : 'Service (calibration, repair, training)'}</button>
        ))}
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Title" className="sm:col-span-2"><input required minLength={3} className={inputCls} value={f.title} onChange={set('title')} /></Field>
        <Field label="Category"><select className={inputCls} value={f.category} onChange={set('category')}><option value="">Choose…</option>{categories.map((c) => <option key={c}>{c}</option>)}</select></Field>
        {!service && <Field label="Condition"><select className={inputCls} value={f.condition} onChange={set('condition')}>{conditions.map((c) => <option key={c}>{c}</option>)}</select></Field>}
        <Field label="Brand"><input className={inputCls} value={f.brand} onChange={set('brand')} /></Field>
        <Field label="Model"><input className={inputCls} value={f.model} onChange={set('model')} /></Field>
        <Field label={service ? 'Starting price (optional)' : 'Price (USD)'} hint={service ? 'Leave empty to show "Request a quote".' : 'Leave empty to show "Call for price".'}>
          <input inputMode="decimal" className={inputCls} value={f.price} onChange={set('price')} placeholder="0.00" /></Field>
        {!service && <Field label="Stock" hint="Leave empty if you don't track it."><input inputMode="numeric" className={inputCls} value={f.stock} onChange={set('stock')} /></Field>}
        <Field label="Warranty"><input className={inputCls} value={f.warranty} onChange={set('warranty')} placeholder="e.g. 2 years parts and labour" /></Field>
        <Field label={service ? 'Where you serve' : 'Ships to / serves'}><input className={inputCls} value={f.serves} onChange={set('serves')} placeholder="Nationwide, or TX, OK, LA" /></Field>
        <Field label="Buy link (your store)" hint="Buyers leave for your store; we add utm tags so you can see the traffic."><input type="url" className={inputCls} value={f.buyUrl} onChange={set('buyUrl')} placeholder="https://" /></Field>
        <Field label="Spec sheet link"><input type="url" className={inputCls} value={f.specSheetUrl} onChange={set('specSheetUrl')} placeholder="https://" /></Field>
        <Field label="SKU" hint="Spreadsheet uploads update the product with the same SKU."><input className={inputCls} value={f.sku} onChange={set('sku')} /></Field>
        <Field label="Status"><select className={inputCls} value={f.status} onChange={set('status')}>{Object.entries(STATUS_LABEL).filter(([k]) => k !== 'removed').map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
      </div>
      <Field label="Description"><textarea rows={5} className={`${inputCls} h-auto`} value={f.description} onChange={set('description')} /></Field>
      <div>
        <p className="text-xs font-semibold text-gray-300 mb-1">Photos</p>
        <div className="flex flex-wrap gap-2">
          {f.photos.map((u) => (
            <div key={u} className="relative w-20 h-20 rounded-lg overflow-hidden bg-white">
              <img src={u} alt="" className="w-full h-full object-contain" />
              <button type="button" aria-label="Remove photo" onClick={() => setF((x) => ({ ...x, photos: x.photos.filter((p) => p !== u) }))} className="absolute top-0.5 right-0.5 w-6 h-6 rounded-full bg-black/70 text-white text-xs">✕</button>
            </div>
          ))}
          {f.photos.length < 10 && <label className="w-20 h-20 rounded-lg border border-dashed border-gray-600 flex items-center justify-center text-xs text-gray-400 cursor-pointer hover:border-brand-accent">
            {busy ? '…' : '+ Photo'}<input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => addPhotos(e.target.files)} /></label>}
        </div>
      </div>
      {err && <Notice tone="error">{err}</Notice>}
      <div className="flex gap-2">
        <button className={btnPrimary} disabled={busy}>{busy ? 'Saving…' : product ? 'Save changes' : 'Add product'}</button>
        <button type="button" className={btnSecondary} onClick={() => onDone(false)}>Cancel</button>
      </div>
    </form>
  );
};

const ImportPanel: React.FC<{ orgId: string; feed: Feed | null; canOwn: boolean; onImported: () => Promise<void> }> = ({ orgId, feed, canOwn, onImported }) => {
  const [rows, setRows] = useState<Record<string, string>[] | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [url, setUrl] = useState(feed?.url || '');
  const ran = useRef(false);
  const pickFile = async (file?: File) => {
    setErr(''); setResult(null);
    if (!file) return;
    const r = mapColumns(parseCsv(await file.text()));
    if (!r.length || !r.some((x) => x.title)) { setErr('No products found. The first row must be column names, with at least a "title" column.'); return; }
    setRows(r);
  };
  const run = async (fn: () => Promise<ImportResult>, key: string) => {
    setBusy(key); setErr('');
    try { setResult(await fn()); setRows(null); await onImported(); } catch (e: any) { setErr(e.message); } finally { setBusy(''); }
  };
  const runFeed = useCallback(() => run(async () => vendorApi.importRows(orgId, readFeed((await vendorApi.feedText(orgId)).text), 'feed'), 'feed'), [orgId]); // eslint-disable-line react-hooks/exhaustive-deps
  // The feed refreshes at most once a day, when someone opens Products.
  useEffect(() => { if (!ran.current && feedDue(feed)) { ran.current = true; runFeed(); } }, [feed, runFeed]);
  const saveFeed = async () => {
    setBusy('save'); setErr('');
    try { await vendorApi.setFeed(orgId, url.trim()); setBusy(''); if (url.trim()) await runFeed(); else await onImported(); }
    catch (e: any) { setErr(e.message); setBusy(''); }
  };
  return (
    <section className="rounded-xl border border-gray-700 p-4 space-y-4" aria-labelledby="vendor-import">
      <h3 id="vendor-import" className="text-sm font-bold text-white">Upload a spreadsheet or connect a product feed</h3>
      <div className="space-y-2">
        <p className="text-xs text-gray-400">CSV columns we read: title, category, brand, model, condition, price, stock, warranty, description, photo (https links), buy url, spec sheet, sku, type (product or service), status. Rows with a SKU you already have update that product. Products past your live limit are saved as drafts.</p>
        <input type="file" accept=".csv,text/csv" onChange={(e) => pickFile(e.target.files?.[0])} className="text-sm text-gray-300" aria-label="CSV file" />
        {rows && <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-gray-200">{rows.length} rows ready{rows.length > 200 ? ' (the first 200 will be imported)' : ''}.</span>
          <button className={btnPrimary} disabled={!!busy} onClick={() => run(() => vendorApi.importRows(orgId, rows), 'csv')}>{busy === 'csv' ? 'Importing…' : 'Import'}</button>
        </div>}
      </div>
      <div className="space-y-2">
        <Field label="Product feed link (CSV or RSS)" hint={feed?.lastRunAt ? `Last read ${fmtDate(feed.lastRunAt)}${feed.lastResult ? `: ${feed.lastResult.created} new, ${feed.lastResult.updated} updated` : ''}. Refreshed daily when you open Products.` : 'Read once a day when you open Products.'}>
          <input type="url" className={inputCls} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://yourstore.com/products.csv" disabled={!canOwn} />
        </Field>
        <div className="flex flex-wrap gap-2">
          <button className={btnSecondary} disabled={!!busy || url.trim() === (feed?.url || '')} onClick={saveFeed}>{busy === 'save' ? 'Saving…' : url.trim() ? 'Save feed' : 'Remove feed'}</button>
          {feed?.url && <button className={btnSecondary} disabled={!!busy} onClick={runFeed}>{busy === 'feed' ? 'Reading feed…' : 'Refresh now'}</button>}
        </div>
      </div>
      {result && <Notice tone={result.errors.length ? 'warn' : 'success'}>
        {result.created} added ({result.drafts} as drafts), {result.updated} updated.
        {result.errors.length > 0 && <> {result.errors.length} skipped: {result.errors.slice(0, 5).map((e) => `row ${e.row}: ${e.error}`).join('; ')}{result.errors.length > 5 ? '…' : ''}</>}
      </Notice>}
      {err && <Notice tone="error">{err}</Notice>}
    </section>
  );
};
