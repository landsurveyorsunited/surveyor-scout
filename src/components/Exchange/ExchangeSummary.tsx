import React from 'react';
import { Link } from 'react-router-dom';
import { HandHeart } from 'lucide-react';
import { useExchangeData } from './ExchangePage.tsx';
import { exchangeLink } from './exchange.ts';

// Matches that are waiting on this account (or company) to do something.
function waiting(matches: any[]) {
  return matches.filter(m => {
    const accepted = Array.isArray(m.accepted) ? m.accepted : [];
    if (m.status === 'proposed') return !accepted.includes(m.side);
    if (m.side === 'donor') return ['reserved', 'ready'].includes(m.status);
    if (m.side === 'recipient') return ['picked_up', 'shipped'].includes(m.status) || m.status === 'completed' && !m.outcome;
    return false;
  }).length;
}

/** Donation activity for the account menu (no firm) or a company dashboard (firm). Hidden while the exchange is unavailable. */
export function ExchangeSummary({ firm, variant = 'card', className = '', onNavigate }: { firm?: string; variant?: 'card' | 'menu'; className?: string; onNavigate?: () => void }) {
  const { data } = useExchangeData('mine', firm ? { firm } : {});
  const to = exchangeLink('mine', firm ? { firm } : {});
  const todo = data ? waiting(data.matches) : 0;
  if (variant === 'menu') return <Link role="menuitem" to={to} onClick={onNavigate} className={className}>
    Equipment donations &amp; requests{todo > 0 && <span className="text-xs font-black text-black bg-brand-accent rounded-full px-1.5 tabular-nums">{todo}</span>}
  </Link>;
  if (!data) return null;
  const records = data.records.filter((r: any) => r.kind !== 'org');
  const offers = records.filter((r: any) => r.kind === 'offer' && !['withdrawn'].includes(r.status)).length;
  const requests = records.filter((r: any) => r.kind === 'request' && !['withdrawn'].includes(r.status)).length;
  const placed = data.matches.filter((m: any) => m.status === 'completed').length;
  return <section className="rounded-xl border border-teal-400/30 bg-teal-950/20 p-4">
    <div className="flex flex-wrap items-center gap-3">
      <HandHeart className="text-teal-200 shrink-0" size={22} aria-hidden="true" />
      <div className="flex-1 min-w-0">
        <h3 className="text-sm font-bold text-white">A to Zenith Equipment Exchange</h3>
        <p className="text-sm text-gray-300">{offers || requests || placed
          ? `${offers} offer${offers === 1 ? '' : 's'} · ${requests} request${requests === 1 ? '' : 's'} · ${placed} completed transfer${placed === 1 ? '' : 's'}${todo ? ` · ${todo} waiting on you` : ''}`
          : firm ? 'Donate surplus company equipment, or request equipment if the firm qualifies.' : 'Donate surplus equipment or request it for your program.'}</p>
      </div>
      <Link to={to} className="inline-flex items-center min-h-[40px] px-3 rounded-lg text-sm font-bold bg-teal-300 text-slate-950 hover:bg-teal-200">{todo ? 'Review' : 'Open'}</Link>
      {!offers && <Link to={exchangeLink('donate', firm ? { firm } : {})} className="inline-flex items-center min-h-[40px] px-3 rounded-lg text-sm font-semibold border border-gray-600 text-white hover:bg-gray-800">Donate equipment</Link>}
    </div>
  </section>;
}
