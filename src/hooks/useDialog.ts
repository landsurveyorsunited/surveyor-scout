import { useCallback, useRef } from 'react';

/**
 * Accessible modal behavior for any dialog container:
 * - moves focus into the dialog when it opens and back to where it was when it closes,
 * - keeps Tab / Shift+Tab inside the dialog,
 * - closes the top-most dialog on Escape,
 * - closes the top-most dialog on the browser/phone Back button (it adds one history entry while
 *   open, and removes it again when the dialog is closed another way).
 * Usage: const dialogRef = useDialog(onClose); <div ref={dialogRef} role="dialog" aria-modal="true">…
 * Pass { back: false } for dialogs that already have their own URL (e.g. /job/:slug), and
 * { escape: false } for dialogs that handle Escape themselves.
 */
const stack: HTMLElement[] = [];
let ignorePops = 0;
let dialogSeq = 0;
interface DialogOptions { back?: boolean; escape?: boolean }
const FOCUSABLE = 'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function useDialog(onClose?: () => void, options: DialogOptions = {}) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const optsRef = useRef(options);
  optsRef.current = options;
  const cleanup = useRef<(() => void) | null>(null);

  return useCallback((node: HTMLElement | null) => {
    cleanup.current?.();
    cleanup.current = null;
    if (!node) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    stack.push(node);
    const focusables = () => Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(el => el.offsetParent !== null || el === document.activeElement);

    // Focus the first field/button unless something inside already has focus (e.g. autoFocus).
    window.setTimeout(() => {
      if (!node.contains(document.activeElement)) {
        const first = focusables()[0];
        if (first) first.focus({ preventScroll: true });
        else { node.setAttribute('tabindex', '-1'); node.focus({ preventScroll: true }); }
      }
    }, 0);

    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== node) return;
      if (e.key === 'Escape' && closeRef.current && optsRef.current.escape !== false) {
        e.stopPropagation();
        closeRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = focusables();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || !node.contains(document.activeElement))) {
        e.preventDefault(); last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault(); first.focus();
      }
    };
    document.addEventListener('keydown', onKey);

    // Back button: push a marker entry (same URL) and close when it's popped.
    const useBack = optsRef.current.back !== false && !!closeRef.current;
    const marker = `dialog-${++dialogSeq}`;
    let closedByBack = false;
    const onPop = () => {
      if (ignorePops > 0) { ignorePops--; return; }
      if (stack[stack.length - 1] !== node) return;
      closedByBack = true;
      closeRef.current?.();
    };
    if (useBack) {
      window.history.pushState({ ...(window.history.state || {}), scoutDialog: marker }, '', window.location.href);
      window.addEventListener('popstate', onPop);
    }

    cleanup.current = () => {
      document.removeEventListener('keydown', onKey);
      if (useBack) {
        window.removeEventListener('popstate', onPop);
        // Closed by a button/Escape: drop our marker entry so Back doesn't need an extra press.
        if (!closedByBack && window.history.state?.scoutDialog === marker) {
          ignorePops++;
          window.history.back();
        }
      }
      const i = stack.indexOf(node);
      if (i !== -1) stack.splice(i, 1);
      if (previouslyFocused && document.contains(previouslyFocused)) previouslyFocused.focus({ preventScroll: true });
    };
  }, []);
}
