# Surveyor Scout: legacy migration review release

This change is intentionally a *review release*, not a domain cutover or a migration of live data.

**Base:** Websim v118, GitHub `landsurveyorsunited/surveyor-scout` commit
`9d3aa32beefd56aa09dd90e07e7ccffbfad5198b`. Keep its production branch and Websim
version unchanged until the owner accepts the preview. No legacy site DNS or redirect rules
are installed by these changes.

## What changes in this review

- Vercel supports direct section routes and compatible deep-link entry, with canonical
  metadata, robots.txt, sitemap.xml, and explicit routing middleware. Preview routes remain
  noindex. Only existing eligible public firm and native job pages are indexable; imported
  positions remain noindex, and marketplace details require a future eligibility-aware SSR
  renderer before being included in a sitemap.
- Jobs RSS is a bounded read-only export of permitted, reviewed, active, recently verified
  openings, with original publication and expiry, country/region/role scopes, stable GUIDs
  and canonical Scout URLs. The import workflow observes source rights and stages data
  for operator review, rather than publishing from scheduled refresh. The partner XML
  feed remains a separate endpoint. Do not manufacture data for an empty feed.
- Directory staging introduces additional legacy-specific checks before approval, for
  off-topic/ambiguous records, missing credible identity evidence and duplicate candidates.
  Existing staged rows are reviewed rather than re-imported; accepted new legacy candidates
  remain hidden/unclaimed until a separate verification and publication decision.
- Marketplace RSS reuses existing inputs, refreshes bounded actual snapshots on authorized
  operator/scheduled workflows, filters obviously irrelevant core equipment, retains source
  attribution, excludes stale/private/expired items and emits canonical URLs. An empty feed
  is truthful; do not backfill fake inventory. Preserve the upstream source generators.
- The authenticated admin Legacy Migration workspace imports candidate URL mappings and
  validates known public entity records; it requires human intent and current HTTP evidence
  before exporting a proposed redirect. It is browser-local review state, not a durable
  shared database, and exports only review/rollback proposals. No DNS, redirect installation,
  network calls to legacy systems or live content publication are performed by it.

## Hosting boundary and launch sequence

The current Vercel project bundles the front end; its API rewrite points to the Websim D1
worker, not the copy of `server.js` in the GitHub branch. Thus a green Vercel preview
does **not** deploy or prove the new jobs/market/directory server logic. The preview explicitly
blocks mutating API requests and non-allowlisted GETs to the production proxy, so some live-data
sections will be empty on preview. No live backend mutation or new source permission is implied.

1. Review the exact diff and test on a separate Websim staging runtime, ideally a private clone
   with an isolated, empty or authorized minimal fixture database, no payment/email/publication
   side effects, and the same source files. Websim's existing GitHub panel pushes Websim revision
   source to GitHub; do not run a main-branch overwrite from an older Websim revision.
2. Verify actual server entry against the isolated backend, including anonymous outputs,
   protected admin, role/rights/expiry, mapping review export, cache and diagnostics. Exercise
   authenticated workflows only with a staging identity; existing custom-domain session limitations
   are described in DEPLOY.md. Keep account and auth permissions intact.
3. Point a dedicated Vercel preview at that isolated runtime only using the supported host
   configuration (no prod database or secrets in preview). Run route/HTTP smoke tests; inspect
   Vercel logs if runtime middleware cannot be invoked, do not bypass the middleware.
4. After owner verifies, reconcile the same exact tested files into the owner Websim project
   revision, push review, verify the GitHub commit and diffs and preview; only after a second
   explicit cutover approval merge/deploy to production. Confirm the custom domain serves
   that intended deployment and public sitemap, robots, direct detail links and feed outputs.
5. Assess actual staged data and source permissions. Review the existing directory batches,
   do not restage them. Refresh and preview approved sources, with explicit approval before
   committing real directory/Job content. Check all marketplace category inventories and
   current provider terms. No production payments or mass outreach in migration.
6. Import private mapping files from the audit into the Legacy Migration workspace; use
   exact target record/category matching and status validation. Keep old hosts/feeds live.
   Begin with a small pilot of approved exact one-hop 301 mappings with rollback, verify actual
   application status and no loops, and expand only with approval. The private migration URL
   spreadsheets/CSVs and member data must never be added to this public source repository.

## Regression commands
- `node --test tests/lp-site.test.mjs tests/scout-routing-release.test.mjs tests/job-listing.test.mjs tests/role-review.test.mjs tests/jobs-v2.test.mjs tests/jobs-v3.test.mjs tests/market-feeds.test.mjs tests/directory-import.test.mjs tests/directory-quotes.test.mjs tests/legacy-migration.test.mjs tests/scheduler-deploy.test.mjs tests/github-sync.test.mjs`
- Run the dedicated job RSS tests alongside the above. Fixtures are synthetic and only for tests.
- `VERCEL_ENV=preview OUT_DIR=<local test output> node ops/vercel-build.mjs` using its exact pinned package versions from vercel.json.
- For static preview, inspect `/jobs.html`, `/directory.html`, `/marketplace.html`, `/robots.txt`,
  `/sitemap.xml` and asset paths. Verify the actual deployed Vercel URL separately.
