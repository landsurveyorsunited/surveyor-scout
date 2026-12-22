import React, { useState } from 'react';
import { splitList, joinList } from '../../../utils/resume.ts';

/**
 * A comma-list stored as a string, edited as chips: tap a suggestion to add or remove it,
 * or type anything and press Enter.
 */
export const ChipField: React.FC<{ label: string; value: string; suggestions: string[]; placeholder?: string; onChange: (v: string) => void }> = ({
  label, value, suggestions, placeholder = 'Add your own…', onChange,
}) => {
  const [draft, setDraft] = useState('');
  const items = splitList(value);
  const has = (s: string) => items.some((x) => x.toLowerCase() === s.toLowerCase());
  const toggle = (s: string) => onChange(has(s) ? joinList(items.filter((x) => x.toLowerCase() !== s.toLowerCase())) : joinList([...items, s]));
  const commit = () => {
    const add = splitList(draft);
    if (add.length) onChange(joinList([...items, ...add.filter((a) => !has(a))]));
    setDraft('');
  };
  const custom = items.filter((x) => !suggestions.some((s) => s.toLowerCase() === x.toLowerCase()));
  const chip = (s: string, on: boolean) => (
    <button key={s} type="button" onClick={() => toggle(s)} aria-pressed={on}
      className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${on ? 'bg-brand-accent text-black border-brand-accent' : 'bg-gray-900 text-gray-300 border-gray-700 hover:border-gray-500'}`}>
      {s}{on && custom.includes(s) ? ' ×' : ''}
    </button>
  );
  return (
    <div>
      <span className="block text-xs font-semibold text-gray-400 mb-1.5">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {custom.map((s) => chip(s, true))}
        {suggestions.map((s) => chip(s, has(s)))}
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); commit(); } }}
          onBlur={commit}
          placeholder={placeholder}
          aria-label={`Add to ${label}`}
          className="min-w-[8rem] flex-1 bg-transparent border-b border-gray-700 focus:border-brand-accent px-1 py-1 text-xs text-white placeholder-gray-500 outline-none"
        />
      </div>
    </div>
  );
};
