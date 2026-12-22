import React, { useCallback, useEffect, useState } from 'react';
import { Notice, LoadingBlock, fmtDate } from '../Org/ui.tsx';
import { cardActions } from './ResponsiveTable.tsx';
import { LoadError, btnPrimary, btnSecondary, errText } from './dirUi.tsx';
import { dirImport, show, type Suggestion } from '../../services/dirImport.ts';

export const DirSuggestions: React.FC = () => {
  const [items, setItems] = useState<Suggestion[] | null>(null);
  const [err, setErr] = useState('');
  const [busyId, setBusyId] = useState('');
  const [rowErr, setRowErr] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setErr('');
    try { setItems((await dirImport.suggestions()).suggestions); } catch (e) { setErr(errText(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const resolve = async (s: Suggestion, decision: 'accept' | 'dismiss') => {
    setBusyId(s.id); setRowErr((r) => ({ ...r, [s.id]: '' }));
    try {
      await dirImport.resolveSuggestion(s.id, decision);
      setItems((list) => list!.filter((x) => x.id !== s.id));
    } catch (e) { setRowErr((r) => ({ ...r, [s.id]: errText(e) })); }
    finally { setBusyId(''); }
  };

  if (err && !items) return <LoadError what="suggestions" error={err} onRetry={load} />;
  if (!items) return <LoadingBlock label="Loading suggestions" />;
  if (!items.length) return <p className="text-sm text-gray-400">No open suggestions.</p>;

  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-300">Imported values that would have overwritten a firm's own edits.</p>
      <ul className="space-y-2">
        {items.map((s) => (
          <li key={s.id} className="rounded-xl border border-gray-800 bg-gray-900/60 p-3 space-y-2 text-xs text-gray-300">
            <p className="text-sm font-bold text-white break-words">{s.companyName} <span className="text-xs font-normal text-gray-400">{s.field}</span></p>
            <p className="break-words"><span className="text-gray-400">Now:</span> {show(s.current)}</p>
            <p className="break-words"><span className="text-gray-400">Suggested:</span> <span className="text-white">{show(s.value)}</span></p>
            <p className="text-gray-400">{s.batchId} · {fmtDate(s.createdAt)}</p>
            {rowErr[s.id] && <Notice tone="error">{rowErr[s.id]}</Notice>}
            <div className={`flex flex-wrap gap-2 ${cardActions}`}>
              <button disabled={busyId === s.id} onClick={() => resolve(s, 'accept')} className={btnPrimary}>Accept</button>
              <button disabled={busyId === s.id} onClick={() => resolve(s, 'dismiss')} className={btnSecondary}>Dismiss</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};
