import React, { useMemo, useState } from 'react';
import { runCalc, calcText } from './calc.js';

/** One calculation Marvin asked for, worked out by calc.js (never by the model). */
export const CalcCard: React.FC<{ spec: any }> = ({ spec }) => {
  const result = useMemo(() => runCalc(spec), [spec]);
  const [copied, setCopied] = useState(false);

  if (result.error) {
    return (
      <div className="my-2 rounded-xl border border-gray-700 bg-gray-900 px-3 py-2 text-sm text-gray-400">
        Couldn't run this calculation: {result.error}
      </div>
    );
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(calcText(result));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked; nothing to do */
    }
  };

  return (
    <div className="my-2 rounded-xl border border-gray-700 bg-gray-900 p-3 text-sm text-gray-200 tabular-nums">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h4 className="text-xs font-bold uppercase tracking-wide text-amber-300">{result.title}</h4>
        <button
          type="button"
          onClick={copy}
          className="rounded-md px-2 py-1 text-xs font-semibold text-gray-400 hover:bg-gray-800 hover:text-white"
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {result.rows.map((r: { label: string; value: string }) => (
          <React.Fragment key={r.label}>
            <dt className="text-gray-400">{r.label}</dt>
            <dd className="font-mono text-white">{r.value}</dd>
          </React.Fragment>
        ))}
      </dl>

      {result.table && (
        <div className="mt-3 overflow-x-auto">
          <table className="min-w-full whitespace-nowrap text-xs">
            <thead>
              <tr>
                {result.table.head.map((h: string) => (
                  <th key={h} className="border-b border-gray-700 px-2 py-1 text-left font-semibold text-gray-400">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="font-mono">
              {result.table.body.map((row: string[], i: number) => (
                <tr key={i} className="border-b border-gray-800 last:border-0">
                  {row.map((cell, j) => (
                    <td key={j} className={`px-2 py-1 ${j === 0 ? 'font-sans text-gray-300' : 'text-right'}`}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {result.steps.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer select-none text-xs font-semibold text-gray-400 hover:text-white">Show working</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-gray-300">
            {result.steps.map((s: string, i: number) => <li key={i} className="break-words">{s}</li>)}
          </ol>
        </details>
      )}
    </div>
  );
};

export default CalcCard;
