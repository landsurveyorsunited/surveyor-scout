import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { WELCOME_ROLES, type WelcomeRole } from '../../data/welcomeRoles.ts';
import { pendingWelcome, markWelcomeSeen } from '../../services/welcomeLink.ts';

/**
 * The golden welcome that rises from the bottom when someone opens a role link
 * (/welcome/firm, /#firm, ?welcome=firm). Shown once per visit per role.
 */
export const RoleWelcomeSheet: React.FC<{ signedIn: boolean; onSignUp: () => void; reducedMotion: boolean }> = ({ signedIn, onSignUp, reducedMotion }) => {
  const [role, setRole] = useState<WelcomeRole | null>(() => pendingWelcome());
  const [leaving, setLeaving] = useState(false);
  const navigate = useNavigate();
  const sheet = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; dy: number } | null>(null);

  const close = (then?: () => void) => {
    if (!role) return;
    markWelcomeSeen(role);
    const done = () => { setRole(null); then?.(); };
    if (reducedMotion) { done(); return; }
    setLeaving(true);
    window.setTimeout(done, 220);
  };

  useEffect(() => {
    if (!role) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    sheet.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true });
    return () => window.removeEventListener('keydown', onKey);
  }, [role]);

  if (!role) return null;
  const s = WELCOME_ROLES[role].sheet;

  const onTouchStart = (e: React.TouchEvent) => { drag.current = { y: e.touches[0].clientY, dy: 0 }; };
  const onTouchMove = (e: React.TouchEvent) => {
    if (!drag.current || !sheet.current) return;
    drag.current.dy = Math.max(0, e.touches[0].clientY - drag.current.y);
    sheet.current.style.transform = `translateY(${drag.current.dy}px)`;
  };
  const onTouchEnd = () => {
    const dy = drag.current?.dy || 0;
    drag.current = null;
    if (dy > 80) close();
    else if (sheet.current) sheet.current.style.transform = '';
  };

  return (
    <div
      ref={sheet}
      role="dialog"
      aria-labelledby="role-welcome-title"
      className={`role-welcome${reducedMotion ? ' is-still' : ''}${leaving ? ' is-leaving' : ''}`}
      onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}
    >
      <div className="role-welcome__grip" aria-hidden="true" />
      <button type="button" className="role-welcome__close" aria-label="Close" onClick={() => close()}>×</button>
      <p className="role-welcome__eyebrow">{s.eyebrow}</p>
      <h2 id="role-welcome-title" className="role-welcome__title">{s.headline}</h2>
      <p className="role-welcome__body">{s.body}</p>
      <div className="role-welcome__actions">
        <button type="button" data-autofocus className="role-welcome__cta" onClick={() => close(() => navigate(s.to))}>{s.cta}</button>
        {!signedIn && <button type="button" className="role-welcome__alt" onClick={() => close(onSignUp)}>Create your profile</button>}
      </div>
    </div>
  );
};
