import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../../services/api.ts';
import { money, minutesLabel } from '../../services/ownerHub.ts';
import { ScrollFade } from './ResponsiveTable.tsx';

interface FirmHealth {
  id: string; name: string; slug: string; state: string; ownerUsername: string | null; lastActiveAt: string | null;
  openLeads: number; overdueLeads: number; medianResponseMinutes: number | null; wonCount: number; wonValue: number; alertsOn: boolean;
}
interface StateHealth { state: string; scoutRequests: number; unclaimed: number; unclaimedShare: number }
interface OwnerHealth { firms: FirmHealth[]; states: StateHealth[]; planInterest: { pro: number; featured: number } }

type SortKey = 'name' | 'lastActiveAt' | 'openLeads' | 'overdueLeads' | 'medianResponseMinutes' | 'wonValue';
const COLS: { key: SortKey; label: string; num?: boolean }[] = [
  { key: 'name', label: 'Firm' },
  { key: 'lastActiveAt', label: 'Last active' },
  { key: 'openLeads', label: 'Open', num: true },
  { key: 'overdueLeads', label: 'Waiting > 24 h', num: true },
  { key: 'medianResponseMinutes', label: 'Median reply', num: true },
  { key: 'wonValue', label: 'Won', num: true },
];

/** unclaimedShare may arrive as a 0–1 fraction or a percentage. */
const pct = (n: number) => Math.round((n || 0) <= 1 ? (n || 0) * 100 : n);

const ago = (iso: string | null) => {
  if (!iso) return '—';
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);
  return d <= 0 ? 'today' : d === 1 ? '1 day ago' : `${d} days ago`;
};

/** Admin: are firm owners using the Owner Hub, and which leads are going cold. */
export const OwnerHealthSection: React.FC = () => {
  const [data, setData] = useState<OwnerHealth | null>(null);
  const [error, setError] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'overdueLeads', desc: true });

  useEffect(() => {
    api<OwnerHealth>('/api/admin/owner-health').then(setData).catch((e) => setError(e.message || 'Could not load owner health.'));
  }, []);

  const firms = useMemo(() => {
    if (!data) return [];
    const val = (f: FirmHealth): string | number => {
      const v = f[sort.key];
      if (sort.key === 'lastActiveAt') return v ? new Date(v as string).getTime() : 0;
      if (sort.key === 'medianResponseMinutes') return v == null ? (sort.desc ? -1 : Infinity) : (v as number);
      return typeof v === 'string' ? v.toLowerCase() : (v as number) ?? 0;
    };
    return [...data.firms].sort((a, b) => {
      const x = val(a), y = val(b);
      const c = x < y ? -1 : x > y ? 1 : 0;
      return (sort.desc ? -c : c) || b.openLeads - a.openLeads || a.name.localeCompare(b.name);
    });
  }, [data, sort]);

  if (error) return <p className="text-sm text-red-300" role="alert">{error}</p>;
  if (!data) return <p className="text-sm text-gray-400" role="status">Loading…</p>;

  const waiting = data.firms.reduce((s, f) => s + (f.overdueLeads || 0), 0);
  const owned = data.firms.filter((f) => f.ownerUsername).length;
  const toggle = (key: SortKey) => setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: key !== 'name' }));

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-3 gap-2">
        {[
          ['Firms with owners', String(owned)],
          ['Leads waiting > 24 h', String(waiting)],
          ['Plan waiting list', `${data.planInterest.pro} pro · ${data.planInterest.featured} featured`],
        ].map(([k, v]) => (
          <div key={k} className="p-3 rounded-lg border border-gray-800 bg-gray-900/60">
            <dt className="text-xs text-gray-400">{k}</dt>
            <dd className={`text-lg font-black tabular-nums ${k.startsWith('Leads') && waiting ? 'text-amber-300' : 'text-white'}`}>{v}</dd>
          </div>
        ))}
      </dl>

      {firms.length ? (
        <ScrollFade>
          <table className="w-full text-sm text-left text-gray-300 min-w-[40rem]">
            <thead className="text-xs text-gray-400 bg-gray-900">
              <tr>
                {COLS.map((c) => (
                  <th key={c.key} scope="col" className={`px-3 py-2 ${c.num ? 'text-right' : ''}`}
                    aria-sort={sort.key === c.key ? (sort.desc ? 'descending' : 'ascending') : 'none'}>
                    <button className="font-semibold hover:text-white" onClick={() => toggle(c.key)}>
                      {c.label}{sort.key === c.key && (sort.desc ? ' ↓' : ' ↑')}
                    </button>
                  </th>
                ))}
                <th scope="col" className="px-3 py-2">Alerts</th>
              </tr>
            </thead>
            <tbody>
              {firms.map((f) => (
                <tr key={f.id} className="border-b border-gray-800">
                  <td className="px-3 py-2">
                    <a href={`/?company=${encodeURIComponent(f.slug)}`} className="font-semibold text-white hover:underline">{f.name}</a>
                    <p className="text-xs text-gray-400">{f.state}{f.ownerUsername && <> · <a href={`https://websim.com/@${f.ownerUsername}`} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">@{f.ownerUsername}</a></>}</p>
                  </td>
                  <td className="px-3 py-2 text-xs">{ago(f.lastActiveAt)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{f.openLeads}</td>
                  <td className={`px-3 py-2 text-right tabular-nums ${f.overdueLeads ? 'text-amber-300 font-bold' : ''}`}>{f.overdueLeads}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{minutesLabel(f.medianResponseMinutes)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{f.wonCount} · {money(f.wonValue)}</td>
                  <td className="px-3 py-2 text-xs">{f.alertsOn ? <span className="text-emerald-400">On</span> : <span className="text-gray-400">Off</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollFade>
      ) : <p className="text-sm text-gray-400">No firms with owners yet.</p>}

      {data.states.length > 0 && (
        <div>
          <h4 className="text-xs font-bold text-gray-300 mb-1">Scout requests by state</h4>
          <ScrollFade>
            <table className="text-sm text-left text-gray-300 min-w-[20rem]">
              <thead className="text-xs text-gray-400 bg-gray-900">
                <tr><th scope="col" className="px-3 py-1.5">State</th><th scope="col" className="px-3 py-1.5 text-right">Requests</th><th scope="col" className="px-3 py-1.5 text-right">Unclaimed</th><th scope="col" className="px-3 py-1.5 text-right">Share</th></tr>
              </thead>
              <tbody>
                {[...data.states].sort((a, b) => b.scoutRequests - a.scoutRequests).map((s) => (
                  <tr key={s.state} className="border-b border-gray-800">
                    <td className="px-3 py-1.5">{s.state}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{s.scoutRequests}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{s.unclaimed}</td>
                    <td className={`px-3 py-1.5 text-right tabular-nums ${pct(s.unclaimedShare) >= 50 ? 'text-amber-300' : ''}`}>{pct(s.unclaimedShare)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollFade>
        </div>
      )}
    </div>
  );
};
