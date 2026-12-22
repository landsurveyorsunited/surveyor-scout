import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ImagePlus, Loader2, LocateFixed, X, ChevronLeft, ChevronRight } from 'lucide-react';
import type { User } from '../../types.ts';
import { useResume } from '../../hooks/useResume.ts';
import { useToast } from '../../hooks/useToast.ts';
import { MarketCard } from '../MarketCard.tsx';
import {
  listingService, uploadListingPhoto, listingAsMarketItem, categoryLabel,
  LISTING_CATEGORIES, LISTING_CONDITIONS, LISTING_CURRENCIES, INSTRUMENT_CATEGORIES,
  type Listing, type ListingInput,
} from '../../services/listingService.ts';
import { inputCls, btnPrimary, btnGhost } from '../Career/Page.tsx';

interface FormState {
  title: string; category: string; brand: string; model: string; year: string; condition: string; serial: string;
  price: string; currency: string; obo: boolean; quantity: string;
  description: string; photos: string[];
  accuracy: string; firmware: string; calibrated: string; hours: string; accessories: string;
  city: string; state: string; zip: string;
  pickup: boolean; ships: boolean; shippingCost: string;
  contactEmail: boolean; emailAddr: string; contactPhone: boolean; phoneNum: string;
  visibility: 'public' | 'followers';
}
const EMPTY: FormState = {
  title: '', category: '', brand: '', model: '', year: '', condition: '', serial: '',
  price: '', currency: 'USD', obo: false, quantity: '1', description: '', photos: [],
  accuracy: '', firmware: '', calibrated: '', hours: '', accessories: '',
  city: '', state: '', zip: '', pickup: true, ships: false, shippingCost: '',
  contactEmail: false, emailAddr: '', contactPhone: false, phoneNum: '', visibility: 'public',
};
const DRAFT_KEY = 'surveyorScoutSellDraft';
const MAX_PHOTOS = 10;

function fromListing(l: Listing): FormState {
  return {
    title: l.title === 'Untitled' ? '' : l.title, category: l.category, brand: l.brand, model: l.model, year: l.year, condition: l.condition, serial: l.serial || '',
    price: l.price ? String(l.price) : '', currency: l.currency, obo: l.obo, quantity: String(l.quantity || 1), description: l.description, photos: l.photos,
    accuracy: l.specs?.accuracy || '', firmware: l.specs?.firmware || '', calibrated: l.specs?.calibrated || '', hours: l.specs?.hours || '', accessories: l.specs?.accessories || '',
    city: l.city, state: l.state, zip: l.zip || '', pickup: l.pickup, ships: l.ships, shippingCost: l.shippingCost == null ? '' : String(l.shippingCost),
    contactEmail: !!l.contactPrefs?.email, emailAddr: l.contactPrefs?.emailAddr || '', contactPhone: !!l.contactPrefs?.phone, phoneNum: l.contactPrefs?.phoneNum || '',
    visibility: l.visibility,
  };
}
function toInput(f: FormState): ListingInput {
  return {
    title: f.title, category: f.category, brand: f.brand, model: f.model, year: f.year, condition: f.condition, serial: f.serial,
    price: f.price as any, currency: f.currency, obo: f.obo, quantity: Number(f.quantity) || 1, description: f.description, photos: f.photos,
    specs: { accuracy: f.accuracy, firmware: f.firmware, calibrated: f.calibrated, hours: f.hours, accessories: f.accessories },
    city: f.city, state: f.state, zip: f.zip, pickup: f.pickup, ships: f.ships, shippingCost: f.ships && f.shippingCost !== '' ? Number(f.shippingCost) : (null as any),
    contact: { email: f.contactEmail, emailAddr: f.emailAddr, phone: f.contactPhone, phoneNum: f.phoneNum }, visibility: f.visibility,
  };
}
/** What a buyer needs before the listing can go live; each entry is [field, message]. */
function missing(f: FormState): [keyof FormState, string][] {
  const out: [keyof FormState, string][] = [];
  if (f.title.trim().length < 5) out.push(['title', 'Title (at least 5 characters)']);
  if (!f.category) out.push(['category', 'Category']);
  if (!f.condition) out.push(['condition', 'Condition']);
  if (!(Number(f.price) > 0)) out.push(['price', 'Price']);
  if (!f.city.trim()) out.push(['city', 'City']);
  if (!/^[A-Za-z]{2}$/.test(f.state.trim())) out.push(['state', '2-letter state']);
  if (!f.pickup && !f.ships) out.push(['pickup', 'Pickup or shipping']);
  if (f.contactEmail && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(f.emailAddr)) out.push(['emailAddr', 'A valid email']);
  if (f.contactPhone && f.phoneNum.replace(/\D/g, '').length < 7) out.push(['phoneNum', 'A valid phone number']);
  return out;
}

const Section: React.FC<{ title: string; hint?: string; children: React.ReactNode }> = ({ title, hint, children }) => (
  <section className="bg-brand-secondary border border-gray-800 rounded-2xl p-4 md:p-5 space-y-3">
    <div>
      <h2 className="text-sm font-bold uppercase tracking-wider text-gray-300">{title}</h2>
      {hint && <p className="text-xs text-gray-400 mt-0.5">{hint}</p>}
    </div>
    {children}
  </section>
);
const Field: React.FC<{ label: string; required?: boolean; children: React.ReactNode; className?: string; note?: string }> = ({ label, required, children, className = '', note }) => (
  <label className={`block ${className}`}>
    <span className="text-xs font-semibold text-gray-400">{label}{required && <span className="text-brand-accent"> *</span>}</span>
    <div className="mt-1">{children}</div>
    {note && <span className="block text-xs text-gray-400 mt-1">{note}</span>}
  </label>
);
const Toggle: React.FC<{ checked: boolean; onChange?: (v: boolean) => void; label: string; hint?: string }> = ({ checked, onChange, label, hint }) => (
  <label className={`flex items-start gap-3 select-none ${onChange ? 'cursor-pointer' : 'opacity-80'}`}>
    <input type="checkbox" className="mt-0.5 w-4 h-4 accent-[#ff9900]" checked={checked} disabled={!onChange} onChange={(e) => onChange?.(e.target.checked)} />
    <span><span className="text-sm text-white font-semibold">{label}</span>{hint && <span className="block text-xs text-gray-400">{hint}</span>}</span>
  </label>
);

export const ListingForm: React.FC<{ user: User; editId?: string; onDone: (l?: Listing) => void }> = ({ user, editId, onDone }) => {
  const { showToast } = useToast();
  const [resume] = useResume();
  const [f, setF] = useState<FormState | null>(editId ? null : EMPTY);
  const [original, setOriginal] = useState<Listing | null>(null);
  const [uploading, setUploading] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showMissing, setShowMissing] = useState(false);
  const [locating, setLocating] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const dragFrom = useRef<number | null>(null);

  // Load the listing being edited, or restore an unfinished new one.
  useEffect(() => {
    if (editId) {
      listingService.get(editId).then(({ listing }) => {
        if (!listing.mine) { setError('You can only edit your own listings.'); return; }
        setOriginal(listing); setF(fromListing(listing));
      }).catch((e) => setError(e.message || 'Could not load this listing.'));
      return;
    }
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
      if (saved && typeof saved === 'object') { setF({ ...EMPTY, ...saved }); return; }
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId]);

  // Fill location and contact from the résumé (it may load a moment later) without overwriting typing.
  const r = resume as any;
  useEffect(() => {
    if (editId) return;
    setF((cur) => cur && {
      ...cur,
      city: cur.city || r?.city || '', state: cur.state || r?.state || '',
      emailAddr: cur.emailAddr || r?.email || user.email || '', phoneNum: cur.phoneNum || r?.phone || '',
    });
  }, [editId, r?.city, r?.state, r?.email, r?.phone, user.email]);

  // Autosave a new listing while it is being written.
  useEffect(() => {
    if (editId || !f || f === EMPTY) return;
    const t = setTimeout(() => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(f)); } catch { /* full */ } }, 400);
    return () => clearTimeout(t);
  }, [f, editId]);

  if (error && !f) return <div className="m-auto p-8 text-center text-sm text-gray-300" role="alert">{error}</div>;
  if (!f) return <div className="m-auto p-8 text-sm text-gray-400" role="status">Loading…</div>;

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((cur) => cur && { ...cur, [k]: v });
  const gaps = missing(f);
  const bad = (k: keyof FormState) => showMissing && gaps.some(([g]) => g === k) ? ' !border-red-500' : '';
  const instrument = INSTRUMENT_CATEGORIES.has(f.category);
  const isDrone = f.category === 'Drone Survey Equipment';
  const live = original?.status === 'active';

  const addPhotos = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((x) => x.type.startsWith('image/')).slice(0, MAX_PHOTOS - f.photos.length);
    if (!list.length) { if (f.photos.length >= MAX_PHOTOS) showToast(`Up to ${MAX_PHOTOS} photos.`, 'info'); return; }
    setUploading((n) => n + list.length);
    for (const file of list) {
      try {
        const url = await uploadListingPhoto(file);
        setF((cur) => cur && { ...cur, photos: [...cur.photos, url].slice(0, MAX_PHOTOS) });
      } catch (e: any) { showToast(e.message || 'Photo upload failed.', 'error'); }
      finally { setUploading((n) => n - 1); }
    }
  };
  const movePhoto = (from: number, to: number) => {
    if (to < 0 || to >= f.photos.length || from === to) return;
    const next = [...f.photos];
    const [p] = next.splice(from, 1);
    next.splice(to, 0, p);
    set('photos', next);
  };

  const useMyLocation = () => {
    if (!navigator.geolocation) { showToast('Location is not available in this browser.', 'info'); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(async (pos) => {
      try {
        const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&zoom=10&lat=${pos.coords.latitude}&lon=${pos.coords.longitude}`, { headers: { Accept: 'application/json' } });
        const j = await r.json();
        const a = j.address || {};
        const iso = String(a['ISO3166-2-lvl4'] || '').split('-')[1] || '';
        setF((cur) => cur && { ...cur, city: a.city || a.town || a.village || a.hamlet || a.county || cur.city, state: iso.length === 2 ? iso : cur.state, zip: a.postcode || cur.zip });
      } catch { showToast('Could not look up your city. Please type it in.', 'error'); }
      finally { setLocating(false); }
    }, () => { setLocating(false); showToast('Location permission was denied.', 'info'); }, { timeout: 10000 });
  };

  const submit = async (mode: 'publish' | 'draft' | 'save') => {
    setError('');
    if (mode !== 'draft' && gaps.length) { setShowMissing(true); setError(`Still needed: ${gaps.map(([, m]) => m).join(', ')}.`); return; }
    if (uploading) { setError('Wait for the photos to finish uploading.'); return; }
    setBusy(true);
    try {
      let saved: Listing;
      if (original) {
        saved = await listingService.update(original.id, { ...toInput(f), action: 'save' });
        if (mode === 'publish' && saved.status !== 'active') saved = await listingService.update(original.id, { action: 'publish' });
        if (mode === 'draft' && saved.status === 'active') saved = await listingService.update(original.id, { action: 'draft' });
      } else {
        saved = await listingService.create({ ...toInput(f), status: mode === 'draft' ? 'draft' : 'active' });
        try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
      }
      showToast(saved.status === 'active' ? (original ? 'Listing updated.' : 'Your item is listed!') : 'Draft saved.', 'success');
      onDone(saved);
    } catch (e: any) {
      setError(e.message || 'Could not save the listing.');
    } finally { setBusy(false); }
  };

  const discard = () => {
    if (!editId) { try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ } }
    onDone();
  };

  const preview = listingAsMarketItem({
    id: 'preview', slug: 'preview', kind: 'listing', status: 'active', visibility: f.visibility, title: f.title || 'Your item title',
    category: f.category, brand: f.brand, model: f.model, year: f.year, condition: f.condition, price: Number(f.price) || 0, currency: f.currency,
    priceText: Number(f.price) > 0 ? `${Number(f.price).toFixed(2)} ${f.currency}` : '', obo: f.obo, quantity: 1, description: '', photos: f.photos,
    city: f.city, state: f.state.toUpperCase(), lat: null, lng: null, pickup: f.pickup, ships: f.ships, shippingCost: f.shippingCost === '' ? null : Number(f.shippingCost),
    seller: { id: user.id, username: user.slug, avatarUrl: '' }, createdAt: '', updatedAt: '', expiresAt: '', publishedAt: null, mine: true,
  });

  return (
    <div className="w-full h-full overflow-y-auto pb-28 md:pb-10">
      <div className="max-w-5xl mx-auto px-4 py-5 md:py-8">
        <button type="button" onClick={discard} className="inline-flex items-center gap-1.5 text-sm text-gray-400 hover:text-white mb-4">
          <ArrowLeft size={16} /> Marketplace
        </button>
        <h1 className="text-2xl font-black text-white mb-5">{original ? 'Edit listing' : 'Sell an item'}</h1>

        <div className="grid lg:grid-cols-[1fr_260px] gap-5 items-start">
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(live ? 'save' : 'publish'); }}>
            <Section title="Photos" hint={`Up to ${MAX_PHOTOS}. The first photo is the cover; drag to reorder.`}>
              <div
                className="grid grid-cols-3 sm:grid-cols-5 gap-2"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files?.length) addPhotos(e.dataTransfer.files); }}
              >
                {f.photos.map((url, i) => (
                  <div key={url} draggable onDragStart={() => { dragFrom.current = i; }}
                    onDrop={(e) => { if (dragFrom.current !== null && !e.dataTransfer.files?.length) { e.stopPropagation(); movePhoto(dragFrom.current, i); dragFrom.current = null; } }}
                    className={`relative aspect-square rounded-lg overflow-hidden bg-white border ${i === 0 ? 'border-brand-accent' : 'border-gray-700'} cursor-move group`}>
                    <img src={url} alt={`Photo ${i + 1}`} className="w-full h-full object-contain" />
                    {i === 0 && <span className="absolute bottom-0 inset-x-0 text-center text-xs font-black bg-brand-accent text-black">COVER</span>}
                    <button type="button" aria-label="Remove photo" onClick={() => set('photos', f.photos.filter((_, j) => j !== i))}
                      className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center"><X size={14} /></button>
                    <div className="absolute bottom-5 inset-x-1 flex justify-between opacity-0 group-hover:opacity-100 focus-within:opacity-100">
                      <button type="button" aria-label="Move left" onClick={() => movePhoto(i, i - 1)} className="w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center"><ChevronLeft size={14} /></button>
                      <button type="button" aria-label="Move right" onClick={() => movePhoto(i, i + 1)} className="w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center"><ChevronRight size={14} /></button>
                    </div>
                  </div>
                ))}
                {Array.from({ length: uploading }, (_, i) => (
                  <div key={`u${i}`} className="aspect-square rounded-lg bg-gray-800 flex items-center justify-center"><Loader2 className="animate-spin text-gray-400" size={20} /></div>
                ))}
                {f.photos.length + uploading < MAX_PHOTOS && (
                  <button type="button" onClick={() => fileRef.current?.click()}
                    className="aspect-square rounded-lg border-2 border-dashed border-gray-600 hover:border-brand-accent text-gray-400 hover:text-white flex flex-col items-center justify-center gap-1 text-xs font-semibold">
                    <ImagePlus size={22} /> Add photos
                  </button>
                )}
              </div>
              <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { if (e.target.files) addPhotos(e.target.files); e.target.value = ''; }} />
            </Section>

            <Section title="Item">
              <Field label="Title" required note={`${f.title.length}/120`}>
                <input className={inputCls + bad('title')} maxLength={120} value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Trimble S7 1&quot; robotic total station with TSC7" />
              </Field>
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Category" required>
                  <select className={inputCls + bad('category')} value={f.category} onChange={(e) => set('category', e.target.value)}>
                    <option value="">Choose…</option>
                    {LISTING_CATEGORIES.map((c) => <option key={c} value={c}>{categoryLabel(c)}</option>)}
                  </select>
                </Field>
                <Field label="Condition" required>
                  <select className={inputCls + bad('condition')} value={f.condition} onChange={(e) => set('condition', e.target.value)}>
                    <option value="">Choose…</option>
                    {LISTING_CONDITIONS.map((c) => <option key={c}>{c}</option>)}
                  </select>
                </Field>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Field label="Brand"><input className={inputCls} maxLength={60} value={f.brand} onChange={(e) => set('brand', e.target.value)} placeholder="Trimble" /></Field>
                <Field label="Model"><input className={inputCls} maxLength={80} value={f.model} onChange={(e) => set('model', e.target.value)} placeholder="S7" /></Field>
                <Field label="Year"><input className={inputCls} inputMode="numeric" maxLength={4} value={f.year} onChange={(e) => set('year', e.target.value.replace(/\D/g, ''))} placeholder="2021" /></Field>
                <Field label="Serial no." note="Only you see this"><input className={inputCls} maxLength={60} value={f.serial} onChange={(e) => set('serial', e.target.value)} /></Field>
              </div>
            </Section>

            {(instrument || isDrone) && (
              <Section title={isDrone ? 'Drone details' : 'Instrument details'}>
                <div className="grid sm:grid-cols-3 gap-3">
                  {instrument && <Field label="Accuracy"><input className={inputCls} maxLength={80} value={f.accuracy} onChange={(e) => set('accuracy', e.target.value)} placeholder={'1" / 8mm + 1ppm'} /></Field>}
                  <Field label="Firmware"><input className={inputCls} maxLength={60} value={f.firmware} onChange={(e) => set('firmware', e.target.value)} /></Field>
                  {instrument
                    ? <Field label="Last calibration"><input type="month" className={inputCls} value={f.calibrated.slice(0, 7)} onChange={(e) => set('calibrated', e.target.value)} /></Field>
                    : <Field label="Flight hours"><input className={inputCls} maxLength={20} value={f.hours} onChange={(e) => set('hours', e.target.value)} /></Field>}
                </div>
                <Field label="Included accessories">
                  <input className={inputCls} maxLength={500} value={f.accessories} onChange={(e) => set('accessories', e.target.value)} placeholder="Hard case, 2 batteries, charger, tribrach…" />
                </Field>
              </Section>
            )}

            <Section title="Price">
              <div className="grid grid-cols-[1fr_6rem_5rem] gap-3">
                <Field label="Price" required>
                  <input className={inputCls + bad('price')} inputMode="decimal" value={f.price} onChange={(e) => set('price', e.target.value.replace(/[^\d.]/g, ''))} placeholder="0.00" />
                </Field>
                <Field label="Currency">
                  <select className={inputCls} value={f.currency} onChange={(e) => set('currency', e.target.value)}>{LISTING_CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
                </Field>
                <Field label="Qty">
                  <input className={inputCls} inputMode="numeric" value={f.quantity} onChange={(e) => set('quantity', e.target.value.replace(/\D/g, '').slice(0, 3))} />
                </Field>
              </div>
              <Toggle checked={f.obo} onChange={(v) => set('obo', v)} label="Or best offer" hint="Buyers can make you an offer." />
            </Section>

            <Section title="Description">
              <textarea className={`${inputCls} min-h-[160px]`} maxLength={8000} value={f.description} onChange={(e) => set('description', e.target.value)}
                placeholder="Condition details, hours of use, what's included, service history, reason for selling…" />
              <p className="text-xs text-gray-400 text-right tabular-nums">{f.description.length}/8000</p>
            </Section>

            <Section title="Location" hint="Buyers see the city and state only, never your address.">
              <div className="grid grid-cols-[1fr_5rem_7rem] gap-3">
                <Field label="City" required><input className={inputCls + bad('city')} maxLength={80} value={f.city} onChange={(e) => set('city', e.target.value)} /></Field>
                <Field label="State" required><input className={`${inputCls} uppercase${bad('state')}`} maxLength={2} value={f.state} onChange={(e) => set('state', e.target.value.replace(/[^a-z]/gi, '').toUpperCase())} placeholder="TX" /></Field>
                <Field label="ZIP"><input className={inputCls} inputMode="numeric" autoComplete="postal-code" maxLength={10} value={f.zip} onChange={(e) => set('zip', e.target.value)} /></Field>
              </div>
              <button type="button" onClick={useMyLocation} disabled={locating} className={btnGhost}>
                {locating ? <Loader2 size={14} className="animate-spin" /> : <LocateFixed size={14} />} Use my location
              </button>
            </Section>

            <Section title="Delivery">
              <div className={`space-y-3 rounded-lg ${bad('pickup') ? 'ring-1 ring-red-500 p-2' : ''}`}>
                <Toggle checked={f.pickup} onChange={(v) => set('pickup', v)} label="Local pickup" />
                <Toggle checked={f.ships} onChange={(v) => set('ships', v)} label="I can ship it" />
              </div>
              {f.ships && (
                <Field label="Shipping cost" note="Leave empty to quote per buyer, 0 for free shipping." className="max-w-[12rem]">
                  <input className={inputCls} inputMode="decimal" value={f.shippingCost} onChange={(e) => set('shippingCost', e.target.value.replace(/[^\d.]/g, ''))} placeholder="Ask" />
                </Field>
              )}
            </Section>

            <Section title="How buyers reach you" hint="Buyers can always message you here. Email and phone are shown only to signed-in members.">
              <Toggle checked label="Messages on Surveyor Scout" />
              <Toggle checked={f.contactEmail} onChange={(v) => set('contactEmail', v)} label="Show my email" />
              {f.contactEmail && <input className={inputCls + bad('emailAddr')} type="email" maxLength={160} value={f.emailAddr} onChange={(e) => set('emailAddr', e.target.value)} placeholder="you@example.com" />}
              <Toggle checked={f.contactPhone} onChange={(v) => set('contactPhone', v)} label="Show my phone" />
              {f.contactPhone && <input className={inputCls + bad('phoneNum')} type="tel" maxLength={40} value={f.phoneNum} onChange={(e) => set('phoneNum', e.target.value)} placeholder="(555) 123-4567" />}
            </Section>

            <Section title="Who can see it">
              <div className="grid sm:grid-cols-2 gap-2">
                {([['public', 'Everyone', 'Shown in the marketplace and on your profile.'], ['followers', 'Followers only', 'Only people who follow you can see it.']] as const).map(([v, label, hint]) => (
                  <label key={v} className={`p-3 rounded-xl border cursor-pointer ${f.visibility === v ? 'border-brand-accent bg-brand-accent/10' : 'border-gray-700 hover:border-gray-500'}`}>
                    <input type="radio" name="visibility" className="sr-only" checked={f.visibility === v} onChange={() => set('visibility', v)} />
                    <span className="block text-sm font-bold text-white">{label}</span>
                    <span className="block text-xs text-gray-400">{hint}</span>
                  </label>
                ))}
              </div>
            </Section>

            {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
            <div className="sticky bottom-16 md:bottom-0 z-10 -mx-4 px-4 py-3 bg-brand-primary/95 backdrop-blur border-t border-gray-800 flex flex-wrap gap-2">
              {live ? (
                <button type="button" className={btnPrimary} disabled={busy} onClick={() => submit('save')}>{busy ? 'Saving…' : 'Save changes'}</button>
              ) : (
                <>
                  <button type="button" className={btnPrimary} disabled={busy} onClick={() => submit('publish')}>{busy ? 'Publishing…' : 'Publish listing'}</button>
                  <button type="button" className={btnGhost} disabled={busy} onClick={() => submit('draft')}>Save draft</button>
                </>
              )}
              <button type="button" className={`${btnGhost} ml-auto`} disabled={busy} onClick={discard}>{editId ? 'Cancel' : 'Discard'}</button>
            </div>
          </form>

          <aside className="hidden lg:block sticky top-4">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">Preview</p>
            <div className="pointer-events-none"><MarketCard item={preview} noWatch /></div>
            {!editId && <p className="text-xs text-gray-400 mt-2">Your progress is saved on this device until you publish.</p>}
          </aside>
        </div>
      </div>
    </div>
  );
};
