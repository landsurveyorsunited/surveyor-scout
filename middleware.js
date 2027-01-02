// Vercel Routing Middleware: dynamic public SEO pages and preview write guard.
import { handle } from './ops/lp-site.mjs';

export const config = {
  runtime: 'nodejs',
  matcher: ['/survey', '/survey/:path*', '/surveyor/:slug', '/surveyors', '/jobs/:slug', '/welcome/:path*', '/jobs.xml', '/sitemap.xml', '/robots.txt', '/llms.txt', '/api/:path*']
};

export default async function middleware(request) {
  const u = new URL(request.url);
  // The backend remains Websim. Preview site visitors must not mutate production through the proxy.
  // Do not trust x-forwarded-host supplied by callers.
  if (u.pathname.startsWith('/api/')) {
    const preview = process.env.VERCEL_ENV === 'preview' || u.hostname !== 'www.surveyorscout.com';
    // Explicit public-read allowlist: even a GET /api/config can schedule owner maintenance;
    // the company and marketplace list endpoints can update caches. Do not route those in previews.
    const previewRead = /^\/api\/(?:jobs(?:\/(?!import(?:\/|$)|partners(?:\/|$))[^/]+)?|public\/surveyors|public\/surveyor\/[^/]+|lnd\/pub)$/.test(u.pathname);
    if (preview && (!['GET','HEAD'].includes(request.method) || !previewRead)) {
      return new Response(JSON.stringify({error:'The deployment preview is read-only.'}), {status:403, headers:{'content-type':'application/json', 'cache-control':'no-store','x-robots-tag':'noindex'}});
    }
    return; // continue the existing API rewrite, as in Vercel's conditional middleware example
  }
  try {
    return await handle(request, { api: 'https://h7eggk0pal4mop14xi4q.c.websim.com' });
  } catch {
    // Never turn an upstream outage into a false successful page or expose a stack trace.
    return new Response('Temporarily unavailable. Please try again.', {status:503, headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store','retry-after':'120','x-robots-tag':'noindex'}});
  }
}
