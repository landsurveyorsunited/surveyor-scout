import React, { useEffect, useState } from 'react';

type State = 'granted' | 'default' | 'denied' | 'unavailable' | 'loading';

const api = () => (window as any).websim?.notifications;

/**
 * Opt in/out of websim inbox notifications from this project (new applicants, inquiries,
 * application updates, review replies, claim decisions). The label names the payoff.
 * `variant="menu"` renders as an account-menu item; `variant="button"` as a standalone button.
 */
export const NotifyToggle: React.FC<{ label: string; variant?: 'menu' | 'button'; className?: string }> = ({ label, variant = 'button', className = '' }) => {
  const [state, setState] = useState<State>('loading');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const n = api();
    if (!n?.getPermission) { setState('unavailable'); return; }
    n.getPermission()
      .then((r: { state: State }) => { if (active) setState(r?.state || 'default'); })
      .catch(() => { if (active) setState('unavailable'); });
    return () => { active = false; };
  }, []);

  if (state === 'unavailable') return null;

  const onClick = async () => {
    const n = api();
    if (!n) return;
    setError('');
    try {
      if (state === 'granted') {
        const r = await n.revokePermission();
        setState(r?.state || 'granted');
        if (r?.error) setError('Could not turn notifications off. Try again.');
      } else {
        const r = await n.requestPermission();
        setState(r?.state || 'default');
        if (r?.state === 'denied') setError('Notifications are off. You can turn them on later.');
      }
    } catch {
      setError('Notifications are not available right now.');
    }
  };

  const text = state === 'granted' ? 'Notifications on · turn off' : state === 'denied' ? 'Notifications off' : label;
  const base = variant === 'menu'
    ? 'w-full text-left px-4 py-2 text-sm text-gray-200 hover:bg-gray-700 flex items-center gap-2'
    : 'inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-brand-accent/60 text-brand-accent text-sm font-bold hover:bg-brand-accent/10';

  return (
    <>
      <button type="button" role={variant === 'menu' ? 'menuitem' : undefined} onClick={onClick} disabled={state === 'loading'} aria-pressed={state === 'granted'} className={`${base} ${className}`}>
        <span aria-hidden="true">{state === 'granted' ? '🔔' : '🔕'}</span>
        <span>{text}</span>
      </button>
      {error && <p className="px-4 text-xs text-amber-300" role="status">{error}</p>}
    </>
  );
};
