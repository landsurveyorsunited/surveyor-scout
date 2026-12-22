// Public firm profiles on a domain you control (Websim's own hosts send `noindex` on every page).
// Deploy separately with profiles-wrangler.toml and route your domain (e.g. surveyors.example.com) to it.
// Set SITE_ORIGIN as a Worker variable: the project's https://<id>.c.websim.com origin.
// Then save the same domain under Admin → API keys → Public profile domain so canonicals,
// share links and the sitemap all use it.
//
//   /surveyor/<slug>     the firm's profile page (200, 301 to the current slug, or 404)
//   /surveyors           crawlable list of complete profiles by state
//   /sitemap.xml         complete profiles only
//   /robots.txt
//   /?company=<slug>     legacy app link, 301 to /surveyor/<slug>
//   anything else        302 to the Surveyor Scout app
const APP = 'https://websim.com/p/h7eggk0pal4mop14xi4q/';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
    const legacy = url.searchParams.get('company');
    if (url.pathname === '/' && legacy) return Response.redirect(`${url.origin}/surveyor/${encodeURIComponent(legacy)}`, 301);

    let upstream = null;
    const m = url.pathname.match(/^\/surveyor\/([^/]+)\/?$/);
    if (m) upstream = `/api/public/surveyor/${m[1]}`;
    else if (url.pathname === '/surveyors' || url.pathname === '/surveyors/') upstream = '/api/public/surveyors';
    else if (url.pathname === '/sitemap.xml') upstream = '/api/public/sitemap.xml';
    else if (url.pathname === '/robots.txt') upstream = '/api/public/robots.txt';
    if (!upstream) return Response.redirect(APP, 302);

    const origin = new URL(env.SITE_ORIGIN);
    if (origin.protocol !== 'https:') return new Response('SITE_ORIGIN must use HTTPS', { status: 500 });
    const res = await fetch(new URL(upstream, origin), { method: request.method, redirect: 'manual', cf: { cacheTtl: 300 } });

    const headers = new Headers();
    for (const k of ['content-type', 'cache-control']) if (res.headers.get(k)) headers.set(k, res.headers.get(k));
    // The upstream redirect is relative to /api/public/surveyor/, so it maps straight onto /surveyor/.
    const loc = res.headers.get('location');
    if (loc) headers.set('location', new URL(loc.replace(/^.*\/api\/public\/surveyor\//, ''), `${url.origin}/surveyor/`).href);
    // Websim's `x-robots-tag: noindex` is deliberately not copied; each page sets its own robots meta.
    return new Response(request.method === 'HEAD' ? null : res.body, { status: res.status, headers });
  },
};
