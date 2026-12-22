import React, { useEffect, useState } from 'react';
import { effectiveCornerMode, getCornerConfig, onCornerConfig } from '../services/appConfig.ts';

/** Height of the button plus a gap; corner widgets with .corner-clear move up by this much. */
const RESERVE = '44px';

/**
 * Data Reef Passport button, shown in the lower-right corner when the admin picks
 * "Zenith Passport" as the corner button and a Passport URL is configured.
 */
export const PassportButton: React.FC = () => {
  const [config, setConfig] = useState(getCornerConfig);
  useEffect(() => onCornerConfig(setConfig), []);

  const show = effectiveCornerMode(config) === 'passport' && !!config.passportUrl;

  useEffect(() => {
    const root = document.documentElement.style;
    if (show) root.setProperty('--corner-reserve', RESERVE);
    else root.removeProperty('--corner-reserve');
    return () => root.removeProperty('--corner-reserve');
  }, [show]);

  if (!show) return null;
  return (
    <a
      href={config.passportUrl!}
      target="_blank"
      rel="noopener noreferrer"
      className="passport-btn"
      aria-label="Data Reef Passport (opens in a new tab)"
    >
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="4" y="2.5" width="16" height="19" rx="2.5" fill="#0b2f3a" stroke="#7de7de" strokeWidth="1.4" />
        <circle cx="12" cy="10" r="3.6" stroke="#7de7de" strokeWidth="1.3" />
        <path d="M8.4 10h7.2M12 6.4c1.3 1.1 1.3 6.1 0 7.2M12 6.4c-1.3 1.1-1.3 6.1 0 7.2" stroke="#7de7de" strokeWidth="1" />
        <path d="M7 17.5c1.2-.9 2.4-.9 3.6 0s2.4.9 3.6 0 2.4-.9 3.3 0" stroke="#ffb86b" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
      <span>Data Reef Passport</span>
    </a>
  );
};
