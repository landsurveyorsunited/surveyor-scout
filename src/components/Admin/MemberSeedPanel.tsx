import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api.ts';
import { loadCompanies } from '../../services/database.ts';
import { AdminPanel } from '../AdminDashboard.tsx';
import { useToast } from '../Toast.tsx';
import { tap, cardActions, CardFields, CardField } from './ResponsiveTable.tsx';
import { FIELD_LABELS, MemberField, ParsedExport, readMemberExport } from '../../utils/memberCsv.ts';

type Action = 'create' | 'attach' | 'review' | 'held_non_us' | 'held_no_location' | 'below_threshold';
interface Group {
  key: string; name: string; variants: [string, number][]; action: string; reason: string; status: string;
  city: string; state: string; country: string; website: string; members: number; publicMembers: number; localYes: number;
  score: number | null; companyId: string | null; candidate: { id: string; name: string; city: string; state: string } | null;
}
interface Report { batch: { id: string; status: string; createdAt: string; committedAt?: string; undoneAt?: string }; counts: Record<string, number>; pendingToApply: number; groups: Group[] }
interface Batch { id: string; status: string; username: string; createdAt: string; committedAt?: string; undoneAt?: string; rows: number; counts: Record<string, any> }

const TABS: { id: Action; label: string }[] = [
  { id: 'create', label: 'New firms' },
  { id: 'attach', label: 'Existing firms' },
  { id: 'review', label: 'Needs review' },
  { id: 'held_non_us', label: 'Outside US (held)' },
  { id: 'held_no_location', label: 'No US state' },
  { id: 'below_threshold', label: '1 member, no website' },
];
const STATUS_LABEL: Record<string, string> = { pending: '', created: 'Added', attached: 'Linked', skipped: 'Skipped' };
const btn = 'h-9 max-md:h-11 px-3 rounded-lg text-xs max-md:text-sm font-bold disabled:opacity-50';
const linkTap = `${tap} max-md:inline-flex max-md:items-center max-md:px-2`;
const whereOf = (g: Group) => [g.city, g.state || (g.country !== 'United States' ? g.country : '')].filter(Boolean).join(', ') || '—';
const CHUNK = 800;

export const MemberSeedPanel: React.FC<{ confirmAction: (config: any) => void; onDataChange?: () => void }> = ({ confirmAction, onDataChange }) => {
  const { showToast } = useToast();
  const [file, setFile] = useState<{ name: string; parsed: ParsedExport } | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [tab, setTab] = useState<Action>('create');
  const [batches, setBatches] = useState<Batch[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');

  const loadReport = useCallback(async (id: string, action: Action) => {
    setReport(await api<Report>(`/api/member-imports/${id}?action=${action}`));
  }, []);

  const refresh = useCallback(async () => {
    const r = await api<{ batches: Batch[] }>('/api/member-imports');
    setBatches(r.batches);
    return r.batches;
  }, []);

  useEffect(() => {
    refresh().then((b) => {
      // Re-open an unfinished preview or commit.
      const open = b.find((x) => x.status === 'preview' || x.status === 'committing');
      if (open) loadReport(open.id, 'create').catch(() => {});
    }).catch((e) => showToast(e.message || 'Could not load member imports.', 'error'));
  }, [refresh, loadReport, showToast]);

  const pick = async (f: File | undefined) => {
    if (!f) return;
    try {
      setFile({ name: f.name, parsed: readMemberExport(await f.text(), f.name) });
    } catch (e: any) {
      setFile(null);
      showToast(e.message || 'Could not read that file.', 'error');
    }
  };

  const upload = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const { batchId } = await api<{ batchId: string }>('/api/member-imports', { body: {} });
      const rows = file.parsed.withCompany;
      for (let i = 0; i < rows.length; i += CHUNK) {
        setProgress(`Uploading members… ${Math.min(i + CHUNK, rows.length)} of ${rows.length}`);
        await api(`/api/member-imports/${batchId}/rows`, { body: { rows: rows.slice(i, i + CHUNK) } });
      }
      setProgress('Grouping companies…');
      await api(`/api/member-imports/${batchId}/analyze`, { body: { totalRows: file.parsed.total } });
      setFile(null); setTab('create');
      await Promise.all([loadReport(batchId, 'create'), refresh()]);
    } catch (e: any) {
      showToast(e.message || 'Upload failed.', 'error');
    } finally { setBusy(false); setProgress(''); }
  };

  const switchTab = async (a: Action) => {
    setTab(a);
    if (report) await loadReport(report.batch.id, a).catch((e) => showToast(e.message, 'error'));
  };

  const commit = async () => {
    if (!report) return;
    setBusy(true);
    try {
      let remaining = 1; const total = { created: 0, attached: 0 };
      while (remaining > 0) {
        const r = await api<{ created: number; attached: number; processed: number; remaining: number }>(`/api/member-imports/${report.batch.id}/commit`, { body: { limit: 60 } });
        total.created += r.created; total.attached += r.attached; remaining = r.remaining;
        setProgress(`Adding firms… ${total.created + total.attached} done, ${remaining} to go`);
        if (!r.processed) break;
      }
      showToast(`Added ${total.created} firms and linked members to ${total.attached} existing firms.`, 'success');
      onDataChange?.();
      await Promise.all([loadReport(report.batch.id, tab), refresh(), loadCompanies(true)]);
    } catch (e: any) {
      showToast(e.message || 'Import failed.', 'error');
    } finally { setBusy(false); setProgress(''); }
  };

  const decide = async (g: Group, action: 'create' | 'attach' | 'skip') => {
    if (!report) return;
    try {
      await api(`/api/member-imports/${report.batch.id}/decide`, { body: { key: g.key, action } });
      await loadReport(report.batch.id, tab);
      if (report.batch.committedAt) loadCompanies(true);
    } catch (e: any) { showToast(e.message, 'error'); }
  };

  const discard = async () => {
    if (!report) return;
    await api(`/api/member-imports/${report.batch.id}/discard`, { body: {} }).catch(() => {});
    setReport(null);
    await refresh();
  };

  const undo = (b: Batch) => confirmAction({
    title: 'Undo this member import?',
    message: 'Removes the firms this import added, except any that someone has since claimed, edited, reviewed or posted jobs to. Existing firms are not touched; their member counts are removed.',
    isDestructive: true,
    onConfirm: async () => {
      try {
        const r = await api<any>(`/api/member-imports/${b.id}/undo`, { body: {} });
        showToast(`Removed ${r.firmsRemoved} firms. Kept ${r.firmsKept} that people had used.`, 'success');
        onDataChange?.();
        if (report?.batch.id === b.id) setReport(null);
        await Promise.all([refresh(), loadCompanies(true)]);
      } catch (e: any) { showToast(e.message, 'error'); }
    },
  });

  const c = report?.counts || {};
  const live = !!report?.batch.committedAt;
  const toApply = report ? report.pendingToApply : 0;
  const members = (g: Group) => <>{g.members}<span className="text-gray-400"> ({g.publicMembers} public)</span></>;
  const why = (g: Group) => <>
    {g.reason}
    {g.candidate && <p className="text-gray-400">→ {g.candidate.name}{g.candidate.city ? `, ${g.candidate.city}` : ''}{g.score != null && g.score < 1 ? ` (${Math.round(g.score * 100)}% name match)` : ''}</p>}
  </>;
  /** Review decisions (or the row's status). `phone` gives wrapped 44px buttons. */
  const groupActions = (g: Group, phone = false) => g.action === 'review' && g.status === 'pending' ? (
    <div className={phone ? `flex flex-wrap gap-2 ${cardActions}` : 'flex gap-1'}>
      {g.candidate && <button onClick={() => decide(g, 'attach')} className="px-2 py-1 rounded bg-blue-600 text-white font-bold">Same firm</button>}
      <button onClick={() => decide(g, 'create')} className="px-2 py-1 rounded bg-gray-700 text-white font-bold">{g.candidate ? 'New firm' : 'Add'}</button>
      <button onClick={() => decide(g, 'skip')} className={`px-2 py-1 rounded text-gray-400 hover:text-white ${phone ? 'border border-gray-700' : ''}`}>Skip</button>
    </div>
  ) : (
    <span className="text-emerald-300">{STATUS_LABEL[g.status] || (g.action === 'create' || g.action === 'attach' ? (live ? '' : 'Waiting') : '')}</span>
  );

  return (
    <AdminPanel title="Member company seed">
      {progress && <p className="mb-4 text-sm text-brand-accent" role="status">{progress}</p>}

      {!report && (
        <section className="mb-8 space-y-3">
          <p className="text-sm text-gray-300">Upload the member export (CSV or JSON). Only company, location, website, local-services and visibility columns are read; everything else stays on this computer. Nothing reaches the directory until you approve the preview.</p>
          <label className={`${btn} inline-flex items-center bg-gray-700 text-white cursor-pointer focus-within:ring-2 focus-within:ring-brand-accent`}>
            Choose file
            <input type="file" accept=".csv,.json,text/csv,application/json" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} disabled={busy} />
          </label>
          {file && (
            <div className="rounded-lg border border-gray-800 bg-gray-900/60 p-3 text-xs text-gray-300 space-y-2">
              <p className="text-white font-semibold">{file.name}: {file.parsed.total.toLocaleString()} members, {file.parsed.withCompany.length.toLocaleString()} with a company name</p>
              <ul className="grid sm:grid-cols-3 gap-x-4 gap-y-1">
                {(Object.keys(FIELD_LABELS) as MemberField[]).map((f) => (
                  <li key={f}>{FIELD_LABELS[f]}: {file.parsed.mapping[f] ? <span className="text-gray-100">"{file.parsed.mapping[f]}"</span> : <span className="text-amber-300">not found</span>}</li>
                ))}
              </ul>
              {file.parsed.generatedIds && <p className="text-amber-300">No member ID column: rows are numbered instead, so re-importing a later export can't be matched member by member.</p>}
              {!file.parsed.mapping.memberPublic && <p className="text-amber-300">No visibility column: every member is treated as private and no public member counts are shown.</p>}
              {file.parsed.ignoredColumns.length > 0 && <p className="text-gray-400">Not uploaded: {file.parsed.ignoredColumns.join(', ')}</p>}
              <button onClick={upload} disabled={busy || !file.parsed.withCompany.length} className={`${btn} bg-brand-accent text-black`}>Upload & preview</button>
            </div>
          )}
        </section>
      )}

      {report && (
        <section className="mb-8 space-y-3">
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-2 text-center">
            {[['Members read', c.rows], ['Placeholders', c.placeholders], ['New firms', c.create], ['Existing firms', c.attach], ['Need review', c.review], ['Outside US', c.held_non_us]].map(([label, n]) => (
              <div key={label as string} className="rounded-lg border border-gray-800 bg-gray-900/60 p-2">
                <p className="text-lg font-black text-white tabular-nums">{(n as number || 0).toLocaleString()}</p>
                <p className="text-xs text-gray-400">{label}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-1 text-xs" role="tablist">
            {TABS.map((t) => (
              <button key={t.id} onClick={() => switchTab(t.id)} aria-pressed={tab === t.id} className={`px-2.5 py-1 ${tap} rounded-md ${tab === t.id ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-white'}`}>
                {t.label} <span className="tabular-nums text-gray-400">{(c[t.id] || 0).toLocaleString()}</span>
              </button>
            ))}
          </div>
          <div className="max-h-96 overflow-y-auto rounded-lg border border-gray-800">
            <table className="hidden md:table w-full text-xs text-left text-gray-300">
              <thead className="bg-gray-900 text-gray-400 sticky top-0">
                <tr><th className="px-3 py-2">Company</th><th className="px-3 py-2">Where</th><th className="px-3 py-2 text-right">Members</th><th className="px-3 py-2">Why</th><th className="px-3 py-2"></th></tr>
              </thead>
              <tbody>
                {report.groups.map((g) => (
                  <tr key={g.key} className="border-t border-gray-800 align-top">
                    <td className="px-3 py-2">
                      <p className="text-white font-semibold">{g.name}</p>
                      {g.variants.length > 1 && <p className="text-gray-400">also: {g.variants.slice(1, 4).map((v) => v[0]).join(', ')}{g.variants.length > 4 ? '…' : ''}</p>}
                      {g.website && <a href={g.website} target="_blank" rel="noopener noreferrer" className="text-gray-400 hover:underline">{g.website.replace(/^https:\/\//, '')}</a>}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">{whereOf(g)}</td>
                    <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap" title={`${g.publicMembers} public · ${g.localYes} said yes to local services`}>{members(g)}</td>
                    <td className="px-3 py-2">{why(g)}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{groupActions(g)}</td>
                  </tr>
                ))}
                {!report.groups.length && <tr><td colSpan={5} className="px-3 py-4 text-gray-400">Nothing here.</td></tr>}
                {report.groups.length >= 300 && <tr><td colSpan={5} className="px-3 py-2 text-gray-400">Showing the 300 largest.</td></tr>}
              </tbody>
            </table>
            <ul className="md:hidden divide-y divide-gray-800 text-xs text-gray-300">
              {report.groups.map((g) => (
                <li key={g.key} className="p-3 space-y-2">
                  <div>
                    <p className="text-sm text-white font-semibold break-words">{g.name}</p>
                    {g.variants.length > 1 && <p className="text-gray-400">also: {g.variants.slice(1, 4).map((v) => v[0]).join(', ')}{g.variants.length > 4 ? '…' : ''}</p>}
                    {g.website && <a href={g.website} target="_blank" rel="noopener noreferrer" className="text-gray-400 hover:underline break-all">{g.website.replace(/^https:\/\//, '')}</a>}
                  </div>
                  <CardFields>
                    <CardField label="Where">{whereOf(g)}</CardField>
                    <CardField label="Members"><span className="tabular-nums">{members(g)}</span><span className="text-gray-400"> · {g.localYes} said yes to local services</span></CardField>
                    <CardField label="Why">{why(g)}</CardField>
                  </CardFields>
                  {groupActions(g, true)}
                </li>
              ))}
              {!report.groups.length && <li className="px-3 py-4 text-gray-400">Nothing here.</li>}
              {report.groups.length >= 300 && <li className="px-3 py-2 text-gray-400">Showing the 300 largest.</li>}
            </ul>
          </div>
          <div className={`flex flex-wrap items-center gap-2 ${cardActions}`}>
            {toApply > 0 && <button onClick={commit} disabled={busy} className={`${btn} bg-emerald-600 text-white`}>{live ? `Finish adding (${toApply} left)` : `Add ${toApply.toLocaleString()} firms to the directory`}</button>}
            {!live && <button onClick={discard} disabled={busy} className={`${btn} bg-gray-700 text-white`}>Discard preview</button>}
            {live && <button onClick={() => setReport(null)} className={`${btn} bg-gray-700 text-white`}>Close</button>}
          </div>
          <p className="text-xs text-gray-400">
            {live ? 'Review decisions now take effect straight away.' : 'Firms that need review are added only once you decide; you can do that before or after adding the rest.'} New firms are listed as Unverified until someone claims them.
          </p>
        </section>
      )}

      {batches.length > 0 && (
        <section>
          <h4 className="text-sm font-bold text-gray-200 mb-2">History</h4>
          <ul className="space-y-1 text-xs text-gray-300">
            {batches.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-800 bg-gray-900/40 px-3 py-2">
                <span className="mr-auto">
                  {new Date(b.createdAt).toLocaleString()} · {b.rows.toLocaleString()} members · <span className="text-gray-400">{b.undoneAt ? 'undone' : b.status}</span>
                  {b.counts?.undo && <span className="text-gray-400"> (removed {b.counts.undo.firmsRemoved}, kept {b.counts.undo.firmsKept})</span>}
                </span>
                {(b.status === 'committed' || b.status === 'committing') && report?.batch.id !== b.id && (
                  <button onClick={() => switchToBatch(b.id)} className={`text-gray-400 hover:text-white ${linkTap}`}>Open</button>
                )}
                {(b.status === 'committed' || b.status === 'committing') && <button onClick={() => undo(b)} className={`text-red-300 hover:text-red-200 ${linkTap}`}>Undo</button>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </AdminPanel>
  );

  function switchToBatch(id: string) {
    setTab('create');
    loadReport(id, 'create').catch((e) => showToast(e.message, 'error'));
  }
};
