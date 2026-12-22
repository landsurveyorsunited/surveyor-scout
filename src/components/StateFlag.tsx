import React, { useState } from 'react';
import { getStateCode, getStateFlagIconUrl } from '../utils/flags.ts';
import { normalizeStateToName } from '../utils/usStates.ts';

interface StateFlagProps {
  /** A state code ("AL"), name ("Alabama") or "City, ST" string. */
  state?: string | null;
  /** 'sm' ≈ 18×12 for cards, 'md' ≈ 24×16 for profile headers. */
  size?: 'sm' | 'md';
  className?: string;
}

const SIZES = {
  sm: 'w-[18px] h-[12px] text-[8px]',
  md: 'w-6 h-4 text-xs',
};

/**
 * Small state flag icon shown next to a location. Bundled images (/flags/xx.png), lazy-loaded.
 * Falls back to the two-letter code when the state is unknown or the image fails to load.
 * Hover shows the state name; screen readers hear it too.
 */
export const StateFlag: React.FC<StateFlagProps> = ({ state, size = 'sm', className = '' }) => {
  const [failed, setFailed] = useState(false);
  const code = getStateCode(state);
  const src = getStateFlagIconUrl(state);
  const raw = (state || '').trim();
  const name = code ? normalizeStateToName(code.toUpperCase()) || code.toUpperCase() : raw;
  const box = `inline-flex shrink-0 items-center justify-center rounded-[3px] overflow-hidden ring-1 ring-white/25 align-middle ${SIZES[size]} ${className}`;

  if (!src || failed) {
    const label = (code || raw.slice(-2)).toUpperCase();
    if (!label) return null;
    return (
      <span className={`${box} bg-gray-700 text-gray-200 font-bold leading-none`} title={name || label} role="img" aria-label={`${name || label} flag`}>
        {label}
      </span>
    );
  }

  return (
    <span className={box} title={name}>
      <img
        src={src}
        alt={`${name} flag`}
        loading="lazy"
        decoding="async"
        width={size === 'md' ? 24 : 18}
        height={size === 'md' ? 16 : 12}
        onError={() => setFailed(true)}
        className="w-full h-full object-cover"
      />
    </span>
  );
};
