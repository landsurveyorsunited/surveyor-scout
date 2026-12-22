import React from 'react';
import { ScrollFade } from './ResponsiveTable.tsx';
import type { StateCounts } from '../../services/dirImport.ts';

/** Per-state selected / alternates (/ rejected) counts. States with fewer than 10 selected are flagged as a shortfall. */
export const DirStateTable: React.FC<{ states: StateCounts; showRejected?: boolean }> = ({ states, showRejected }) => {
  const rows = Object.entries(states || {}).sort(([a], [b]) => a.localeCompare(b));
  if (!rows.length) return <p className="text-sm text-gray-400">No state placements.</p>;
  const short = rows.filter(([, c]) => (c.selected || 0) < 10).length;
  return (
    <div className="space-y-1">
      {short > 0 && <p className="text-xs text-amber-300">{short} state{short > 1 ? 's have' : ' has'} fewer than 10 selected.</p>}
      <div className="max-h-80 overflow-y-auto rounded-lg border border-gray-800">
      <ScrollFade fadeFrom="from-gray-950">
        <table className="w-full min-w-[20rem] text-xs text-left text-gray-300">
          <thead className="bg-gray-900 text-gray-400">
            <tr>
              <th className="px-3 py-2">State</th>
              <th className="px-3 py-2 text-right">Selected</th>
              <th className="px-3 py-2 text-right">Alternates</th>
              {showRejected && <th className="px-3 py-2 text-right">Rejected</th>}
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([s, c]) => {
              const isShort = (c.selected || 0) < 10;
              return (
                <tr key={s} className={`border-t border-gray-800 ${isShort ? 'bg-amber-500/5' : ''}`}>
                  <td className="px-3 py-1.5 font-bold text-white">{s}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{c.selected || 0}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{c.alternates || 0}</td>
                  {showRejected && <td className="px-3 py-1.5 text-right tabular-nums">{c.rejected || 0}</td>}
                  <td className="px-3 py-1.5 text-amber-300 whitespace-nowrap">{isShort ? 'Shortfall' : ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </ScrollFade>
      </div>
    </div>
  );
};
