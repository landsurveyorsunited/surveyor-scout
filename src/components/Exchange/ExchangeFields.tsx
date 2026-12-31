import React, { useState } from 'react';
import { AlertCircle, Paperclip } from 'lucide-react';
import { exchangeFile, exchangeWrite, parseList, prepareAttachment } from './exchange.ts';

export const panel = 'rounded-2xl border border-slate-700 bg-slate-900/80 p-4 sm:p-5 min-w-0';
export const grid = 'grid gap-4 sm:grid-cols-2';
export const input = 'w-full min-w-0 rounded-lg border border-slate-600 bg-slate-950 px-3 py-2.5 min-h-[44px] text-white placeholder:text-slate-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-300';
export const primary = 'inline-flex items-center justify-center gap-2 min-h-[44px] rounded-lg bg-teal-300 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-teal-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white disabled:opacity-50';
export const secondary = 'inline-flex items-center justify-center gap-2 min-h-[44px] rounded-lg border border-slate-600 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-300 disabled:opacity-50';

export function ErrorLine({ text }: { text?: string }) {
  return text ? <p className="flex items-start gap-2 rounded-lg border border-red-400/40 bg-red-950/40 p-3 text-sm text-red-200" role="alert">
    <AlertCircle size={17} className="shrink-0" aria-hidden="true" />{text}
  </p> : null;
}

export function Field({ label, hint, value, onChange, options, area, type = 'text', placeholder, min, max, step }: any) {
  return <label className="block min-w-0 text-sm font-medium text-slate-200">
    <span>{label}</span>
    {hint && <span className="block text-xs font-normal text-slate-400">{hint}</span>}
    {options ? <select className={input + ' mt-1.5'} value={value ?? ''} onChange={e => onChange(e.target.value)}>
      <option value="">Select</option>
      {options.map((v: any) => typeof v === 'string' ? <option key={v} value={v}>{v}</option> :
        <option key={v.value} value={v.value}>{v.label}</option>)}
    </select> : area ? <textarea rows={3} className={input + ' mt-1.5'} value={value ?? ''} onChange={e => onChange(e.target.value)} placeholder={placeholder} /> :
      <input className={input + ' mt-1.5'} type={type} value={value ?? ''} min={min} max={max} step={step} onChange={e => onChange(e.target.value)} placeholder={placeholder} />}
  </label>;
}

export function Toggle({ label, value, onChange }: any) {
  return <label className="flex min-h-[40px] items-center gap-2 text-sm text-slate-200">
    <input type="checkbox" className="h-4 w-4 shrink-0 accent-teal-300" checked={!!value} onChange={e => onChange(e.target.checked)} />
    {label}
  </label>;
}

export function Checks({ label, options, value = [], onChange }: any) {
  return <fieldset className="rounded-xl border border-slate-700 px-3 pb-2">
    <legend className="px-1 text-sm font-semibold text-slate-200">{label}</legend>
    <div className="flex flex-wrap gap-x-4">
      {options.map((item: string) => <Toggle key={item} label={item} value={value.includes(item)}
        onChange={(on: boolean) => onChange(on ? [...value, item] : value.filter((x: string) => x !== item))} />)}
    </div>
  </fieldset>;
}

export function ListField({ value = [], onChange, ...props }: any) {
  const [draft, setDraft] = useState(value.join(', '));
  return <Field {...props} value={draft} onChange={(next: string) => { setDraft(next); onChange(parseList(next)); }} />;
}

export function AttachmentList({ files = [] }: { files?: any[] }) {
  return files.length ? <ul className="mt-2 space-y-1 text-sm">
    {files.map(f => <li key={f.id}><a className="text-teal-200 underline break-all" href={exchangeFile(f.id)} target="_blank" rel="noreferrer">{f.label}</a> <span className="text-xs text-slate-400">{f.photo ? 'Equipment photo' : 'Private evidence'}</span></li>)}
  </ul> : null;
}

export function AttachmentEditor({ id, files, photos, reload }: { id: string; files?: any[]; photos?: boolean; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function upload(file: File, photo: boolean) {
    setBusy(true);
    setError('');
    try {
      await exchangeWrite({ action: 'upload', id, file: crypto.randomUUID(), photo, ...await prepareAttachment(file, photo) });
      reload();
    } catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  }
  function picker(label: string, accept: string, photo: boolean) {
    return <label className="flex min-h-[44px] flex-wrap items-center gap-2 text-sm text-slate-200">
      <Paperclip size={16} aria-hidden="true" />{label}
      <input type="file" disabled={busy} accept={accept} className="max-w-full text-sm text-slate-300 file:mr-2 file:rounded file:border-0 file:bg-slate-700 file:px-2 file:py-1 file:text-white" onChange={e => {
        const selected = e.target.files?.[0];
        if (selected) void upload(selected, photo);
        e.target.value = '';
      }} />
    </label>;
  }
  return <section className={panel + ' space-y-2'}>
    <h3 className="font-bold text-white">Attachments</h3>
    <AttachmentList files={files} />
    {photos && picker('Add equipment photo', 'image/*', true)}
    {picker('Attach private evidence', '.pdf,.png,.jpg,.jpeg', false)}
    {busy && <p role="status">Uploading…</p>}
    <ErrorLine text={error} />
  </section>;
}
