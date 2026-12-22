import { useEffect, useState } from 'react';

/**
 * The one place the app decides what kind of screen it is on.
 *   phone   < 768px   (bottom nav, sheets, list-over-map)
 *   tablet  768–1023  (list + map side by side, filters in a drawer)
 *   desktop ≥ 1024
 * Matches Tailwind's md (768) and lg (1024) so CSS and JS agree.
 */
export type Breakpoint = 'phone' | 'tablet' | 'desktop';

export const PHONE_MAX = 767;
export const TABLET_MAX = 1023;

export function getBreakpoint(width: number = typeof window === 'undefined' ? 1280 : window.innerWidth): Breakpoint {
  if (width <= PHONE_MAX) return 'phone';
  if (width <= TABLET_MAX) return 'tablet';
  return 'desktop';
}

export const isPhoneWidth = () => getBreakpoint() === 'phone';

export function useBreakpoint(): Breakpoint {
  const [bp, setBp] = useState<Breakpoint>(() => getBreakpoint());
  useEffect(() => {
    const phone = window.matchMedia(`(max-width: ${PHONE_MAX}px)`);
    const tablet = window.matchMedia(`(max-width: ${TABLET_MAX}px)`);
    const update = () => setBp(getBreakpoint());
    phone.addEventListener('change', update);
    tablet.addEventListener('change', update);
    update();
    return () => {
      phone.removeEventListener('change', update);
      tablet.removeEventListener('change', update);
    };
  }, []);
  return bp;
}

export const useIsPhone = () => useBreakpoint() === 'phone';
