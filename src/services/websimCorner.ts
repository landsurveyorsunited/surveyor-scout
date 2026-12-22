/**
 * Hides websim's corner button when the admin's corner button mode asks for it.
 *
 * The button is recognised only one way: an element whose OPEN shadow root contains
 * #websim-logo-container. Only that confirmed wrapper is touched. If the runtime changes
 * and nothing matches, the page DOM is left alone. Switching back to 'websim' undoes
 * exactly what this file added (the inline display rule and the marker attribute).
 */
import { effectiveCornerMode, getCornerConfig, onCornerConfig } from './appConfig.ts';

const LOGO = '#websim-logo-container';
const MARK = 'data-corner-button-hidden';

interface Saved { display: string; priority: string; hadStyle: boolean }
const hidden = new Map<HTMLElement, Saved>();
const watchedRoots = new WeakSet<ShadowRoot>();
let wantHidden = false;

const isWebsimWrapper = (el: Element): el is HTMLElement =>
  el instanceof HTMLElement && !!el.shadowRoot?.querySelector(LOGO);

const isOurs = (el: HTMLElement) =>
  el.style.getPropertyValue('display') === 'none' && el.style.getPropertyPriority('display') === 'important';

// If the runtime rewrites the wrapper's style while we want it hidden, remember its new
// display value (so switching back shows what the runtime intended) and put the rule back.
const styleObserver = new MutationObserver((records) => {
  for (const r of records) {
    const el = r.target as HTMLElement;
    const s = hidden.get(el);
    if (!wantHidden || !s || isOurs(el)) continue;
    s.display = el.style.getPropertyValue('display');
    s.priority = el.style.getPropertyPriority('display');
    s.hadStyle = true;
    el.style.setProperty('display', 'none', 'important');
  }
});

function hide(el: HTMLElement) {
  if (hidden.has(el)) {
    if (!isOurs(el)) el.style.setProperty('display', 'none', 'important');
    return;
  }
  hidden.set(el, {
    display: el.style.getPropertyValue('display'),
    priority: el.style.getPropertyPriority('display'),
    hadStyle: el.hasAttribute('style'),
  });
  el.style.setProperty('display', 'none', 'important');
  el.setAttribute(MARK, '');
  styleObserver.observe(el, { attributes: true, attributeFilter: ['style'] });
}

function restore(el: HTMLElement) {
  const s = hidden.get(el);
  if (!s) return;
  hidden.delete(el);
  if (isOurs(el)) {
    if (s.display) el.style.setProperty('display', s.display, s.priority);
    else el.style.removeProperty('display');
  }
  if (!s.hadStyle && el.getAttribute('style') === '') el.removeAttribute('style');
  el.removeAttribute(MARK);
}

/**
 * Look at one element: hide it if it is the confirmed wrapper; un-hide it if it was hidden
 * but no longer matches. Shadow roots are watched so later changes inside them are seen.
 */
function consider(el: Element) {
  if (isWebsimWrapper(el)) {
    if (wantHidden) hide(el);
  } else if (hidden.has(el as HTMLElement)) {
    restore(el as HTMLElement);
  }
  const root = (el as HTMLElement).shadowRoot;
  if (root && !watchedRoots.has(root)) {
    watchedRoots.add(root);
    new MutationObserver(() => consider(el)).observe(root, { childList: true, subtree: true });
  }
}

function scan() {
  // Un-hide everything when switching back, and any wrapper that no longer matches the selector.
  // Detached wrappers stay remembered so a re-attached one is still restored correctly.
  for (const el of [...hidden.keys()]) {
    if (!wantHidden || (el.isConnected && !isWebsimWrapper(el))) restore(el);
  }
  const top = [...document.documentElement.children, ...(document.body ? [...document.body.children] : [])];
  top.forEach(consider);
}

function apply() {
  wantHidden = effectiveCornerMode(getCornerConfig()) !== 'websim';
  scan();
}

let started = false;
export function startWebsimCornerWatch() {
  if (started) return;
  started = true;

  // Catch the button whenever it is injected, at any depth.
  new MutationObserver((records) => {
    for (const r of records) r.addedNodes.forEach((n) => { if (n instanceof Element) consider(n); });
  }).observe(document.documentElement, { childList: true, subtree: true });

  // A shadow root attached after insertion fires no mutation, so re-check the top level for a while.
  let ticks = 0;
  const poll = setInterval(() => { scan(); if (++ticks >= 30) clearInterval(poll); }, 2000);

  onCornerConfig(apply);
  apply();
}
