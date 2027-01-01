// Vercel Routing Middleware for www.surveyorscout.com: crawlable landing pages, firm profiles, state hubs, sitemap, robots.txt and llms.txt.
// Everything else on the domain is the static app as before. Websim ignores this file. See ops/lp-site.mjs and ops/DEPLOY.md.
import { handle } from './ops/lp-site.mjs';

export const config = { matcher: ['/survey', '/survey/:path*', '/surveyor/:path*', '/surveyors', '/jobs/:path*', '/welcome/:path*', '/jobs.xml', '/sitemap.xml', '/robots.txt', '/llms.txt'] };

export default function middleware(request) {
  return handle(request, { api: 'https://h7eggk0pal4mop14xi4q.c.websim.com' });
}
