import React, { useState } from 'react';
import { Share2, Check } from 'lucide-react';
import type { WelcomeRole } from '../../data/welcomeRoles.ts';
import { shareWelcome } from '../../services/welcomeLink.ts';

const NAMES: Record<WelcomeRole, string> = { public: 'people who need a survey', surveyor: 'surveyors', firm: 'firm owners', employment: 'surveyors looking for work' };

/** Small share icon beside a role choice: phone share sheet, or copies the /welcome/<role> link. */
export const ShareRoleLink: React.FC<{ role: WelcomeRole }> = ({ role }) => {
  const [note, setNote] = useState('');
  const go = async () => {
    const r = await shareWelcome(role);
    setNote(r === 'copied' ? 'Link copied' : r === 'failed' ? 'Could not copy' : '');
    if (r === 'copied' || r === 'failed') window.setTimeout(() => setNote(''), 2000);
  };
  return (
    <button type="button" onClick={go} aria-label={`Share the welcome link for ${NAMES[role]}`} title={note || 'Share link'}
      className="shrink-0 inline-flex items-center gap-1 min-h-[44px] min-w-[44px] justify-center rounded-lg text-gray-400 hover:text-brand-accent hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-brand-accent outline-none">
      {note === 'Link copied' ? <Check className="w-4 h-4 text-green-400" aria-hidden="true" /> : <Share2 className="w-4 h-4" aria-hidden="true" />}
      <span className="sr-only" role="status">{note}</span>
      {note && <span className="text-xs" aria-hidden="true">{note}</span>}
    </button>
  );
};
