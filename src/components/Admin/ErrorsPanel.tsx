import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api.ts';

interface ClientError { id: string; msg: string; stack: string; url: string; ua: string; n: number; at: string }

/** Errors visitors' browsers hit, newest first. Same message on the same page is counted, not repeated. */
export const ErrorsPanel: React.FC = () => {
  const [errors, setErrors] = useState<ClientError[] | null>(null);
  const [failed, setFailed] = useState('');
  const load = useCallback(async () => {
    setFailed('');
    try { setErrors((await api<{ errors: ClientError[] }>('/api/client-errors')).errors); }
    catch (e: any) { setFailed(e?.message || 'Could not load errors.'); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const clear = async () => {
    if (!confirm('Clear every recorded error?')) return;
    try { await api('/api/client-errors', { method: 'DELETE' }); setErrors([]); } catch (e: any) { setFailed(e?.message || 'Could not clear.'); }
  };
  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2">
        <h2 className="text-lg font-bold text-white">Errors in visitors' browsers</h2>
        <button onClick={load} className="ml-auto px-3 py-1.5 rounded-lg border border-gray-700 text-sm text-gray-200">Refresh</button>
        {!!errors?.length && <button onClick={clear} className="px-3 py-1.5 rounded-lg border border-gray-700 text-sm text-gray-200">Clear</button>}
      </div>
      {failed && <p className="text-sm text-red-400" role="alert">{failed}</p>}
      {errors === null && !failed && <p className="text-sm text-gray-400">Loading…</p>}
      {errors?.length === 0 && <p className="text-sm text-gray-400">No errors recorded. The newest 500 are kept.</p>}
      <ul className="space-y-2">
        {errors?.map((e) => (
          <li key={e.id} className="rounded-xl border border-gray-800 bg-gray-900/60 p-3">
            <details>
              <summary className="cursor-pointer text-sm text-gray-100">
                <span className="font-mono text-red-300">{e.msg}</span>
                <span className="block text-xs text-gray-400 mt-1">{e.n > 1 ? `${e.n} times · ` : ''}last {new Date(e.at).toLocaleString()} · {e.url || '/'}</span>
              </summary>
              <pre className="mt-2 text-xs text-gray-400 whitespace-pre-wrap break-all">{e.stack || 'No stack trace.'}{'\n'}{e.ua}</pre>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
};
