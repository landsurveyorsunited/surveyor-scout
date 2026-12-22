/** Lets non-React services surface a toast; App listens for this event. */
export const NOTIFY_EVENT = 'ss:notify';
export function notify(message: string, type: 'success' | 'error' | 'info' = 'info') {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(NOTIFY_EVENT, { detail: { message, type } }));
}
