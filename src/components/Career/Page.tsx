import React from 'react';
import { User } from '../../types.ts';
import { UserCircleIcon } from '../icons.tsx';

export const inputCls =
  'w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-brand-accent';
export const btnPrimary =
  'inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-brand-accent hover:bg-orange-400 text-black text-sm font-bold disabled:opacity-50 transition-colors';
export const btnGhost =
  'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-white text-sm font-semibold border border-gray-700 disabled:opacity-50 transition-colors';

/** Scrollable page shell shared by the signed-in career pages. */
export const Page: React.FC<{ title: string; actions?: React.ReactNode; children: React.ReactNode; wide?: boolean }> = ({ title, actions, children, wide }) => (
  <div className="w-full h-full overflow-y-auto pb-24 md:pb-8">
    <div className={`${wide ? 'max-w-6xl' : 'max-w-4xl'} mx-auto px-4 py-5 md:py-8`}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        {title ? <h1 className="text-2xl font-black text-white">{title}</h1> : <span />}
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  </div>
);

export const Card: React.FC<{ title?: string; children: React.ReactNode; className?: string; right?: React.ReactNode }> = ({ title, children, className = '', right }) => (
  <section className={`bg-brand-secondary border border-gray-800 rounded-2xl p-4 md:p-5 ${className}`}>
    {(title || right) && (
      <div className="flex items-center justify-between gap-2 mb-3">
        {title && <h2 className="text-sm font-bold uppercase tracking-wider text-gray-400">{title}</h2>}
        {right}
      </div>
    )}
    {children}
  </section>
);

/** Shown instead of a signed-in page to visitors who aren't signed in yet. */
export const SignInGate: React.FC<{ user: User | null; loading?: boolean; title: string; reason: string; onSignIn: () => void; children: React.ReactNode }> = ({
  user, loading, title, reason, onSignIn, children,
}) => {
  if (user) return <>{children}</>;
  if (loading) return <div className="m-auto p-8 text-sm text-gray-400" role="status">Loading…</div>;
  return (
    <div className="m-auto p-8 text-center max-w-sm">
      <UserCircleIcon className="w-12 h-12 text-gray-600 mx-auto mb-3" />
      <h1 className="text-xl font-bold text-white mb-2">{title}</h1>
      <p className="text-sm text-gray-300 mb-4">{reason}</p>
      <button onClick={onSignIn} className={btnPrimary}>Sign in</button>
    </div>
  );
};
