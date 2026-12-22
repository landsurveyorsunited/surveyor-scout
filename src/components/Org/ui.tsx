import React, { useEffect, useState } from 'react';
import { orgService, type CredentialRule } from '../../services/orgService.ts';

export const inputCls = 'w-full min-h-[42px] bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-white text-base md:text-sm focus:border-brand-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent/50';
export const btnPrimary = 'inline-flex items-center justify-center min-h-[40px] px-4 rounded-lg bg-brand-accent text-black font-bold text-sm hover:bg-orange-400 disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-white outline-none';
export const btnSecondary = 'inline-flex items-center justify-center min-h-[40px] px-4 rounded-lg bg-white/5 border border-white/15 text-white font-bold text-sm hover:bg-white/10 disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-brand-accent outline-none';
export const btnDanger = 'inline-flex items-center justify-center min-h-[36px] px-3 rounded-lg text-red-300 border border-red-500/30 text-xs font-bold hover:bg-red-500/10 disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-red-400 outline-none';

export const Field: React.FC<{ label: string; hint?: React.ReactNode; children: React.ReactNode; className?: string }> = ({ label, hint, children, className }) => (
  <label className={`block ${className || ''}`}>
    <span className="block text-xs font-semibold text-gray-300 mb-1">{label}</span>
    {children}
    {hint && <span className="block text-xs text-gray-400 mt-1">{hint}</span>}
  </label>
);

export const Notice: React.FC<{ tone?: 'info' | 'error' | 'success' | 'warn'; children: React.ReactNode }> = ({ tone = 'info', children }) => {
  const cls = { info: 'border-sky-500/30 bg-sky-500/10 text-sky-100', error: 'border-red-500/40 bg-red-500/10 text-red-200', success: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100', warn: 'border-amber-500/30 bg-amber-500/10 text-amber-100' }[tone];
  return <div role={tone === 'error' ? 'alert' : 'status'} className={`p-3 rounded-lg border text-sm ${cls}`}>{children}</div>;
};

export const StatusChip: React.FC<{ tone?: 'neutral' | 'good' | 'warn' | 'bad'; children: React.ReactNode }> = ({ tone = 'neutral', children }) => {
  const cls = { neutral: 'bg-gray-700 text-gray-200', good: 'bg-emerald-500/20 text-emerald-300', warn: 'bg-amber-500/20 text-amber-200', bad: 'bg-red-500/20 text-red-300' }[tone];
  return <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold ${cls}`}>{children}</span>;
};

const ruleCache = new Map<string, CredentialRule>();
/** The credential each state expects (e.g. Florida LB number, Texas firm registration). */
export function useCredentialRule(state: string | undefined) {
  const st = (state || '').toUpperCase();
  const [rule, setRule] = useState<CredentialRule | null>(() => ruleCache.get(st) || null);
  useEffect(() => {
    if (!st) { setRule(null); return; }
    if (ruleCache.has(st)) { setRule(ruleCache.get(st)!); return; }
    let live = true;
    orgService.rule(st).then(({ rule }) => { ruleCache.set(st, rule); if (live) setRule(rule); }).catch(() => live && setRule(null));
    return () => { live = false; };
  }, [st]);
  return rule;
}

export const credentialKindLabel = (kind: string) => ({ firm_authorization: 'Firm certificate of authorization', firm_registration: 'Firm registration', individual_license: 'Surveyor license' } as Record<string, string>)[kind] || kind;
export const credentialTone = (s: string) => (s === 'verified' ? 'good' : s === 'pending' ? 'warn' : 'bad') as 'good' | 'warn' | 'bad';
export const credentialStatusLabel = (s: string) => ({ pending: 'Not yet checked', verified: 'Checked: valid', rejected: 'Could not confirm', expired: 'Expired' } as Record<string, string>)[s] || s;
export const fmtDate = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '');

export const LoadingBlock: React.FC<{ label?: string }> = ({ label = 'Loading…' }) => (
  <div role="status" aria-label={label} className="space-y-3">
    <div className="h-8 w-1/2 rounded bg-gray-800 animate-pulse" />
    <div className="h-24 rounded-xl bg-gray-800/70 animate-pulse" />
    <div className="h-24 rounded-xl bg-gray-800/70 animate-pulse" />
  </div>
);
