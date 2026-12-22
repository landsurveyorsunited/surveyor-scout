import React, { useCallback, useEffect, useState } from 'react';
import { directoryV2 } from '../../services/directoryV2.ts';
import { Notice, StatusChip, btnSecondary, fmtDate } from '../Org/ui.tsx';

/** Quote requests whose firm notification failed. Operators see the reference and error only, never the homeowner's details. */
export const FailedDeliveries: React.FC = () => {
  const [list, setList] = useState<any[] | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => { setError(''); directoryV2.failedDeliveries().then((r) => setList(r.inquiries)).catch((e) => setError(e.message)); }, []);
  useEffect(load, [load]);
  return (
    <section aria-labelledby="fd-h">
      <h3 id="fd-h" className="text-sm font-bold uppercase tracking-wider text-gray-400 mb-2">Quote request delivery problems ({list?.length ?? '…'})</h3>
      {error && <Notice tone="error">{error} <button className="underline font-bold" onClick={load}>Retry</button></Notice>}
      {msg && <div className="mb-2"><Notice tone="success">{msg}</Notice></div>}
      {list && !list.length && <p className="text-sm text-gray-400">Every request reached its firm.</p>}
      {list && list.length > 0 && (
        <ul className="space-y-2">{list.map((r) => (
          <li key={r.id} className="p-3 rounded-xl bg-gray-900/60 border border-gray-700 flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-0">
              <p className="font-bold text-white"><span className="font-mono">{r.reference}</span> → {r.firmName}</p>
              <p className="text-xs text-gray-400">{fmtDate(r.createdAt)} · {r.siteArea || 'area hidden'}{r.deliveryError ? ` · ${r.deliveryError}` : ''}</p>
            </div>
            <StatusChip tone={r.deliveryStatus === 'failed' ? 'bad' : 'warn'}>{r.deliveryStatus}</StatusChip>
            <button className={btnSecondary} disabled={busy === r.id} onClick={async () => {
              setBusy(r.id); setMsg('');
              try { const out: any = await directoryV2.retryDelivery(r.id); setMsg(`${r.reference}: ${out.inquiry.deliveryStatus === 'delivered' ? 'delivered' : 'still not delivered, will keep retrying'}.`); load(); }
              catch (e: any) { setError(e.message); } finally { setBusy(null); }
            }}>{busy === r.id ? 'Retrying…' : 'Retry delivery'}</button>
          </li>))}</ul>
      )}
    </section>
  );
};
