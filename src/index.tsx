import React from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import './i18n.ts'; // Import i18n BEFORE App
import './services/appConfig.ts'; // start loading admin-set keys early
import { startWebsimCornerWatch } from './services/websimCorner.ts';
import App from './App.tsx';
import { ToastProvider } from './components/Toast.tsx';
import ErrorBoundary from './components/ErrorBoundary.tsx';
import { installErrorReporting } from './services/errorReport.ts';
import { takeWelcomeLink } from './services/welcomeLink.ts';

installErrorReporting();

// Role welcome links (/welcome/firm, ?welcome=firm, #firm) become normal app addresses and queue the golden welcome.
takeWelcomeLink();

// Vercel serves the same HashRouter app on selected physical paths. Preserve the existing
// hash-navigation/auth code by translating only known physical app routes when no hash exists.
(() => {
  if (window.location.hash && window.location.hash !== '#/') return;
  const path = window.location.pathname.replace(/\/$/, '');
  const known = /^\/(?:jobs|directory|marketplace|find|events|mentorship|privacy|terms|sitemap|shortlist|employer|list|list-your-company|org|post-job|my-jobs|my-requests|admin|admin-dashboard|favorites|my-favorites|resume|resume-tailor|pdh|talent|candidates|inbox|studio|talent-invites|messages|pinproof|boundary-ai|boundary-analysis|smarketplace)$/;
  const detail = /^\/(?:job|surveyor|item|event|admin|shortlist|join|studio|recruiters|vendors|tool|lp|for)\/[^/]+$/;
  if (known.test(path) || detail.test(path)) {
    // Full route query (including signed callbacks' known parameters) remains intact inside the router.
    window.history.replaceState(null, '', `${path}#${path}${window.location.search}`);
  }
})();

// Shared tool and landing page links (?tool=<slug>, ?lp=<slug>) open their hash routes; UTM tags stay in the query.
(() => {
  const sp = new URLSearchParams(window.location.search);
  if (window.location.hash && window.location.hash !== '#/') return;
  for (const k of ['tool', 'lp']) {
    const v = (sp.get(k) || '').toLowerCase();
    if (!/^[a-z0-9-]{2,40}$/.test(v)) continue;
    sp.delete(k);
    const rest = sp.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}#/${k}/${v}`);
    return;
  }
})();

// Home-screen shortcuts and the share target open plain query URLs (?mode=jobs, ?view=map,
// ?share-target&text=…). Translate them into the app's hash routes before React starts.
(() => {
  const sp = new URLSearchParams(window.location.search);
  const keys = ['mode', 'view', 'share-target', 'title', 'text', 'url'];
  if (!keys.some(k => sp.has(k)) || (window.location.hash && window.location.hash !== '#/')) return;
  const mode = sp.get('mode');
  const MODE_PATHS: Record<string, string> = { jobs: '/jobs', events: '/events', favorites: '/my-favorites', employer: '/org', org: '/org', inbox: '/inbox',
    mentorship: '/mentorship', marketplace: '/marketplace', requests: '/my-requests', seeker: '/my-jobs', list: '/list', 'post-job': '/post-job', find: '/find' };
  const path = (mode && MODE_PATHS[mode]) || '/directory';
  // Notification links carry the page's own query (firm, tab, view…): it belongs to the hash route.
  const carry = !!mode && ['org', 'employer', 'requests', 'seeker', 'list', 'post-job', 'find', 'marketplace'].includes(mode);
  const hp = new URLSearchParams();
  if (sp.get('view') === 'map') hp.set('view', 'map');
  const shared = [sp.get('title'), sp.get('text'), sp.get('url')].filter(Boolean).join(' ').trim();
  if (shared) hp.set('q', shared.slice(0, 200));
  keys.forEach(k => sp.delete(k));
  if (carry) { for (const [k, v] of [...sp.entries()]) hp.set(k, v); for (const k of [...hp.keys()]) sp.delete(k); }
  const rest = sp.toString();
  const hq = hp.toString();
  window.history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}#${path}${hq ? `?${hq}` : ''}`);
})();

// Apply the admin's corner button mode to websim's own button, now and whenever it is injected.
startWebsimCornerWatch();

const container = document.getElementById('root');
const embedParams = new URLSearchParams(window.location.search);
if (container && embedParams.get('embed') === 'resume' && embedParams.get('profile')) {
  // An embedded résumé on someone's own website: just the page, none of the app.
  import('./components/Career/EmbedResume.tsx').then(({ EmbedResume }) => {
    container.className = '';
    createRoot(container).render(<EmbedResume username={embedParams.get('profile')!} template={embedParams.get('t')} />);
  });
} else if (container) {
  const root = createRoot(container);
  root.render(
    <React.StrictMode>
      <ErrorBoundary>
        <HelmetProvider>
          <HashRouter>
            <ToastProvider>
              <App />
            </ToastProvider>
          </HashRouter>
        </HelmetProvider>
      </ErrorBoundary>
    </React.StrictMode>
  );
}
