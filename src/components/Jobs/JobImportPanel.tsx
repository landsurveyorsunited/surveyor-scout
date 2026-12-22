import React, { useState } from 'react';
import { Link2, ClipboardPaste, Loader2, AlertTriangle } from 'lucide-react';
import { api, ApiError } from '../../services/api.ts';

export interface ImportedEmployer {
  name: string;
  website: string;
  city: string;
  state: string;
  employerType: string;
  logoUrl?: string;
}
export interface DirectoryPlacement {
  status: 'self' | 'existing' | 'possible' | 'new' | 'needs_state' | 'none';
  firm?: { id: string; name: string; slug: string; city: string; state: string; claimed: boolean } | null;
  score?: number;
}
export interface JobImportResult {
  draft: {
    title: string; description: string; responsibilities: string[]; requirements: string[]; benefits: string[];
    location: string; isRemote: boolean; salaryRange: string; employmentType: string; experienceLevel: string;
    licenseRequired: string; fieldOfficeSplit: string; equipmentStack: string[];
  };
  employer: ImportedEmployer;
  mismatch: string | null;
  forAgency: boolean;
  directory: DirectoryPlacement;
  structured: boolean;
  ai: boolean;
  source: { url: string; host: string; siteName: string };
}

/**
 * Fills the job form from a post on another site: a link (read on the server) or pasted text
 * for sites that block outside readers. Nothing is published until the form is submitted.
 */
export const JobImportPanel: React.FC<{ companyId: string; onImported: (r: JobImportResult) => void }> = ({ companyId, onImported }) => {
  const [mode, setMode] = useState<'link' | 'text'>('link');
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<JobImportResult | null>(null);

  const run = async () => {
    setBusy(true); setError('');
    try {
      const r = await api<JobImportResult>('/api/jobs/import', { body: { companyId, url: url.trim(), ...(mode === 'text' ? { text } : {}) } });
      setDone(r);
      onImported(r);
    } catch (e: any) {
      setError(e.message || 'Could not read that job.');
      // Blocked sites: keep the link (it is still saved as the source) and switch to pasting.
      if (e instanceof ApiError && e.details?.needText) setMode('text');
    } finally { setBusy(false); }
  };

  const ready = mode === 'link' ? /^https?:\/\/\S+\.\S+/i.test(url.trim()) : text.trim().length >= 80;
  const field = 'w-full min-h-[44px] bg-gray-900 p-3 rounded-xl border border-white/15 text-sm text-white focus:border-brand-accent focus:outline-none';

  return (
    <div className="p-4 rounded-2xl border border-dashed border-brand-accent/40 bg-brand-accent/5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-bold text-white">Already posted somewhere else?</p>
        <div className="flex rounded-lg bg-gray-900 p-0.5 text-xs" role="tablist" aria-label="Import from">
          {([['link', 'Link', Link2], ['text', 'Paste text', ClipboardPaste]] as const).map(([m, label, Icon]) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setError(''); }}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md font-bold ${mode === m ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-white'}`}>
              <Icon className="w-3.5 h-3.5" /> {label}
            </button>
          ))}
        </div>
      </div>

      {mode === 'link' ? (
        <input type="url" inputMode="url" aria-label="Job post link" value={url} onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (ready && !busy) run(); } }}
          placeholder="https://www.indeed.com/viewjob?jk=… or your careers page" className={field} />
      ) : (
        <textarea aria-label="Job post text" value={text} onChange={(e) => setText(e.target.value)}
          placeholder="Paste the whole job post: title, company, location, pay, duties and requirements."
          className={`${field} h-32 resize-y`} />
      )}

      <div className="flex items-center gap-3">
        <button type="button" onClick={run} disabled={!ready || busy}
          className="min-h-[40px] px-4 rounded-xl bg-white text-black text-sm font-extrabold disabled:opacity-40 flex items-center gap-2">
          {busy ? <><Loader2 className="w-4 h-4 animate-spin" /> Reading the post…</> : done ? 'Import again' : 'Fill the form'}
        </button>
        {done && !busy && !error && (
          <p className="text-xs text-emerald-300" role="status">
            Filled from {done.source.host || 'your text'}{done.structured ? ' (structured job data)' : ''}. Check every field before publishing.
          </p>
        )}
      </div>

      {error && <p role="alert" className="text-xs text-amber-300 flex gap-1.5"><AlertTriangle className="w-4 h-4 shrink-0" />{error}</p>}
      {done?.mismatch && (
        <p role="alert" className="text-xs text-amber-300 flex gap-1.5">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          This post names {done.mismatch} as the employer. Only list jobs for your own firm.
        </p>
      )}
    </div>
  );
};
