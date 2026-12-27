/**
 * Sends uncaught browser errors to the backend so admins can see them (Admin → Errors).
 * Each distinct message is sent once per page load, at most 10 per load, and never blocks the page.
 */
const sent = new Set<string>();

export function reportError(error: unknown, extra?: string) {
  try {
    const e = error as { message?: string; stack?: string } | undefined;
    const msg = String(e?.message || error || '').slice(0, 300);
    // Browser-extension and cross-origin noise carries no information.
    if (!msg || msg === 'Script error.' || /ResizeObserver loop/.test(msg) || sent.has(msg) || sent.size >= 10) return;
    sent.add(msg);
    const body = JSON.stringify({ msg, stack: [String(e?.stack || ''), extra || ''].join('\n').trim().slice(0, 1500), url: (location.pathname + location.hash).slice(0, 200) });
    fetch('/api/client-errors', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => {});
  } catch { /* reporting must never throw */ }
}

export function installErrorReporting() {
  if (typeof window === 'undefined' || (window as any).__ssErrors) return;
  (window as any).__ssErrors = true;
  window.addEventListener('error', (ev) => reportError(ev.error || ev.message));
  window.addEventListener('unhandledrejection', (ev) => reportError(ev.reason));
}
