import React from 'react';
import { Notice, StatusChip, btnPrimary as btnPrimaryBase, btnSecondary as btnSecondaryBase, btnDanger as btnDangerBase, inputCls as inputBase } from '../Org/ui.tsx';
import { tap, phoneText } from './ResponsiveTable.tsx';

// Phones get 44px tap targets and 16px form text (no iOS zoom); md+ keeps the shared sizes.
export const btnPrimary = `${btnPrimaryBase} ${tap}`;
export const btnSecondary = `${btnSecondaryBase} ${tap}`;
export const btnDanger = `${btnDangerBase} ${tap}`;
export const btnSmall = `inline-flex items-center justify-center min-h-[32px] px-2.5 rounded-md text-xs font-bold disabled:opacity-50 ${tap}`;
export const inputCls = `${inputBase} ${phoneText}`;
export const linkBtn = `underline font-bold max-md:inline-flex max-md:items-center max-md:min-h-[44px]`;

export const errText = (e: any) => e?.message || 'Something went wrong.';

export const LoadError: React.FC<{ what: string; error: string; onRetry: () => void }> = ({ what, error, onRetry }) => (
  <Notice tone="error">Could not load {what}: {error} <button className={linkBtn} onClick={onRetry}>Retry</button></Notice>
);

const ACTION_TONE: Record<string, 'good' | 'warn' | 'bad' | 'neutral'> = { create: 'good', update: 'neutral', review: 'warn', rejected: 'bad' };
const ACTION_LABEL: Record<string, string> = { create: 'New firm', update: 'Update', review: 'Needs review', rejected: 'Rejected' };
export const ActionBadge: React.FC<{ action?: string }> = ({ action }) => action ? <StatusChip tone={ACTION_TONE[action] || 'neutral'}>{ACTION_LABEL[action] || action}</StatusChip> : <StatusChip>Not planned</StatusChip>;

const STATUS_TONE: Record<string, 'good' | 'warn' | 'bad' | 'neutral'> = { staged: 'neutral', planned: 'warn', approved: 'good', committing: 'warn', committed: 'good', undoing: 'warn', undone: 'bad' };
export const BatchStatusChip: React.FC<{ status: string }> = ({ status }) => <StatusChip tone={STATUS_TONE[status] || 'neutral'}>{status}</StatusChip>;

/** Small pill tabs used for the sub-sections. */
export const PillTabs = <T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string }) => (
  <div role="tablist" aria-label={label} className="flex flex-wrap gap-1">
    {options.map(([k, l]) => (
      <button key={k} role="tab" aria-selected={value === k} onClick={() => onChange(k)}
        className={`px-3 min-h-[34px] ${tap} rounded-lg text-sm font-bold ${value === k ? 'bg-brand-accent text-black' : 'bg-gray-800 text-gray-300 hover:text-white'}`}>{l}</button>
    ))}
  </div>
);
