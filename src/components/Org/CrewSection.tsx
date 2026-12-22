import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api.ts';
import { ownerHub, type CrewMember } from '../../services/ownerHub.ts';
import { btnSecondary, btnDanger, Notice, StatusChip, fmtDate, LoadingBlock } from './ui.tsx';

/** Owner Hub: surveyors who said they work at this firm (a public listing, not access). */
export const CrewSection: React.FC<{ firmId: string; canManage: boolean }> = ({ firmId, canManage }) => {
  const [crew, setCrew] = useState<CrewMember[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  const load = useCallback(() => {
    ownerHub.crew(firmId).then((r) => setCrew(r.crew)).catch((e) => { setCrew([]); setMsg({ tone: 'error', text: e.message }); });
  }, [firmId]);
  useEffect(() => { setCrew(null); load(); }, [load]);

  const run = async (id: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(id); setMsg(null);
    try { await fn(); setMsg({ tone: 'success', text: ok }); load(); }
    catch (e: any) { setMsg({ tone: 'error', text: e.message || 'Something went wrong.' }); }
    finally { setBusy(null); }
  };

  const remove = (m: CrewMember) => {
    if (!confirm(`Remove @${m.username} from your crew listing?`)) return;
    run(m.userId, () => ownerHub.removeCrew(firmId, m.userId), `@${m.username} removed from crew.`);
  };
  const invite = (m: CrewMember) =>
    run(m.userId, () => api(`/api/companies/${encodeURIComponent(firmId)}/team`, { body: { username: m.username, role: 'recruiter' } }),
      `Invited @${m.username} to a staff seat.`);

  return (
    <section aria-labelledby="crew-h" className="space-y-2">
      <h3 id="crew-h" className="text-sm font-bold text-white">Crew</h3>
      <p className="text-xs text-gray-400">Surveyors who say they work here. Crew is a public "works here" listing, not access to the firm's tools.</p>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {!crew ? <LoadingBlock label="Loading crew…" /> : !crew.length ? (
        <p className="text-sm text-gray-400">No one has listed this firm as their workplace yet.</p>
      ) : (
        <ul className="divide-y divide-gray-800">
          {crew.map((m) => (
            <li key={m.userId} className="py-2 flex flex-wrap items-center gap-x-3 gap-y-2">
              <img src={`https://images.websim.com/avatar/${m.username}`} alt="" className="w-8 h-8 rounded-full bg-gray-800" />
              <div className="min-w-0">
                <a href={`https://websim.com/@${m.username}`} target="_blank" rel="noopener noreferrer" className="text-white font-semibold hover:underline">@{m.username}</a>
                <p className="text-xs text-gray-400">{m.title ? `${m.title} · ` : ''}since {fmtDate(m.since)}</p>
              </div>
              {m.hasSeat && <StatusChip tone="good">Has a staff seat</StatusChip>}
              {canManage && (
                <div className="ml-auto flex gap-2">
                  {!m.hasSeat && <button className={`${btnSecondary} !min-h-[36px] !px-3 text-xs`} disabled={busy === m.userId} onClick={() => invite(m)}>Invite to a staff seat</button>}
                  <button className={btnDanger} disabled={busy === m.userId} onClick={() => remove(m)} aria-label={`Remove @${m.username} from crew`}>Remove</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
