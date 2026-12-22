import React, { useCallback, useEffect, useRef, useState } from 'react';

/** Phone tap targets: at least 44px tall below `md`; desktop sizing is untouched. */
export const tap = 'max-md:min-h-[44px]';
/** Phone form fields: 16px text below `md` so iOS doesn't zoom on focus. Pair with the field's own desktop size. */
export const phoneText = 'max-md:text-base';
/** Add to a `flex flex-wrap` action row: below `md` each child grows into a wide, 44px-tall button. */
export const cardActions = 'max-md:[&>*]:min-h-[44px] max-md:[&>*]:flex-1 max-md:[&>*]:basis-[8rem]';

/**
 * Horizontal scroller with a right-edge fade while more content is hidden to the right.
 * Use for small numeric tables where stacked cards would be silly.
 */
export const ScrollFade: React.FC<{ children: React.ReactNode; className?: string; fadeFrom?: string }> = ({ children, className = '', fadeFrom = 'from-gray-900' }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const measure = useCallback(() => {
    const el = ref.current;
    if (el) setMore(el.scrollWidth - el.clientWidth - el.scrollLeft > 2);
  }, []);
  useEffect(() => {
    measure();
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, [measure]);
  return (
    <div className={`relative ${className}`}>
      <div ref={ref} onScroll={measure} className="overflow-x-auto">{children}</div>
      <div aria-hidden="true" className={`pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l ${fadeFrom} to-transparent transition-opacity ${more ? 'opacity-100' : 'opacity-0'}`} />
    </div>
  );
};

/** Compact "Label: value" grid for a stacked card. */
export const CardFields: React.FC<{ children: React.ReactNode; className?: string; cols?: string }> = ({ children, className = '', cols = 'grid-cols-[minmax(5.5rem,auto)_1fr]' }) => (
  <dl className={`grid ${cols} gap-x-3 gap-y-1 text-xs ${className}`}>{children}</dl>
);
export const CardField: React.FC<{ label: React.ReactNode; children: React.ReactNode }> = ({ label, children }) => (
  <><dt className="text-gray-400">{label}</dt><dd className="text-gray-300 min-w-0 break-words">{children}</dd></>
);
