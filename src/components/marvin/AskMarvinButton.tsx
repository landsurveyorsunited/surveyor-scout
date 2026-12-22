import React from 'react';
import { MarvinIcon } from '../icons.tsx';
import { settingsService } from '../../services/settingsService.ts';
import { openMarvin, MarvinContext } from './context.ts';

/** "Ask Marvin" for a job, firm or job draft. Hidden when the user has turned Marvin off. */
export const AskMarvinButton: React.FC<{
  context: MarvinContext | (() => MarvinContext);
  label?: string;
  className?: string;
}> = ({ context, label = 'Ask Marvin', className = '' }) => {
  if (!settingsService.isMarvinEnabled()) return null;
  return (
    <button
      type="button"
      onClick={() => openMarvin(typeof context === 'function' ? context() : context)}
      className={`h-11 px-4 rounded-xl bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-100 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${className}`}
    >
      <MarvinIcon className="w-5 h-5 text-amber-300" />
      {label}
    </button>
  );
};
