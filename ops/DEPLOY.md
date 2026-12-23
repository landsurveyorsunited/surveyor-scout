# Deploying to GitHub + Vercel

## How it works

- **Frontend → Vercel.** `vercel.json` installs esbuild, then `ops/vercel-build.mjs` bundles
  `src/index.tsx` into `dist/src/index.js` (+ lazy chunks) and copies all static files to `dist/`.
  Libraries are still loaded from esm.sh through the import map in `index.html`.
- **Backend stays on websim.** `server.js` depends on websim bindings (`env.DB` D1 database,
  `env.AI`, `env.NOTIFICATIONS`, `x-websim-user-*` identity headers) and cannot run on Vercel.
  Vercel proxies `/api/*` to `https://h7eggk0pal4mop14xi4q.c.websim.com/api/*`.
- No `package.json` is committed; the websim project keeps working unchanged.

## Steps

1. Create a GitHub repo and push the project files (`.gitignore` excludes `dist/`, `node_modules/`, `.env*`).
2. In Vercel: **Add New → Project → Import** the repo. Framework preset: **Other**.
   Leave build settings empty — `vercel.json` supplies them.
3. Optional env var `SITE_URL=https://your-domain.com` (makes `og:image` absolute; otherwise
   Vercel's production domain is used automatically).
4. Deploy. Add a custom domain under **Settings → Domains**.

Local test: `npm i --prefix /tmp/eb esbuild@0.24.2 && PATH=/tmp/eb/node_modules/.bin:$PATH OUT_DIR=/tmp/site node ops/vercel-build.mjs && npx serve /tmp/site`

## Prelaunch checklist

- [ ] **Sign-in does not work on the Vercel domain.** Accounts are websim accounts; identity comes from
      websim's own session, which a proxied request does not carry. On Vercel every visitor is anonymous:
      browsing, search, jobs, events and maps work; sign-in, posting, claiming, applying, admin,
      uploads (`websim.upload`) and inbox notifications need the websim-hosted site.
      A full Vercel launch needs its own auth (e.g. Auth.js/Clerk) and a server that trusts it.
- [ ] **Restrict the Google Maps key** in `env.js` (Google Cloud → Credentials → HTTP referrers):
      add the Vercel domain(s) and the websim domain. It is public by design, so a referrer limit is the protection.
- [ ] **Stripe webhook**: keep it pointed at the websim origin (`…c.websim.com/api/stripe/webhook`);
      the proxy works but adds a hop.
- [ ] **sitemap.xml** lists websim URLs; update `<loc>` to the Vercel domain if that becomes canonical.
- [ ] External runtime dependencies: `cdn.tailwindcss.com` (Tailwind's Play CDN, not meant for production),
      esm.sh, unpkg, Google Fonts, and `howard.on.websim.com/walkthrough-bridge.js`. An outage on any of them affects the site.
- [ ] `uploads/` ships ~7.6 MB of images; drop unused ones before launch.
