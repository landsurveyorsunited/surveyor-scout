# Email and scheduled maintenance

## Business email and interview attachments

In Admin → API keys, save a Resend API key and a sender email on a domain verified in Resend.
Claimants can then send and verify a six-digit business email code. Codes expire in ten minutes,
allow five attempts, and have a one-minute resend delay and ten sends per account per day.
The server accepts the listed email or an address on the firm's website domain.
An unverified claim remains available for manual review and is clearly marked as unverified.
Scheduling an interview sends an inbox notification with a private calendar download link.
When Resend is configured it also sends the candidate an email with the `.ics` attachment.
Email credentials are stored privately in the database and never returned to browsers.

## Run maintenance while the site is idle

This runtime has no built-in scheduler. The importer no longer runs on directory page requests.
Deploy `maintenance-worker.js` separately to a Cloudflare account using the accompanying
`wrangler.toml`, or configure an existing scheduler to make the same HTTPS request every five minutes.

**From Admin (no command line):** Admin → API keys → Scheduled maintenance → **Deploy to Cloudflare**.
1. Cloudflare dashboard → Workers & Pages: copy the **Account ID** (right side of the page).
2. My Profile → API Tokens → Create Token → **Edit Cloudflare Workers** template (or a custom token with
   Account → Workers Scripts → Edit), limited to that account. Copy it; it is shown once.
3. Paste both and press **Deploy scheduler**. The server uploads `ops/maintenance-worker.js` as the worker
   `surveyor-scout-maintenance` with `SITE_ORIGIN` and `MAINTENANCE_KEY` as secrets, and sets the `*/5 * * * *` cron.
   It creates the scheduler key if none is saved. The token is used for this one request and never stored.
4. Within five minutes, "last scheduled run" in the same box shows a time. Redeploy after changing the scheduler key.
   You can delete the token in Cloudflare afterwards; the worker keeps running.

**With Wrangler instead:**
1. Generate a long random secret and save it under Admin → API keys → Scheduled maintenance.
2. In the `ops` directory, use an installed Wrangler CLI:
   - `wrangler secret put SITE_ORIGIN` — the published project's HTTPS origin.
   - `wrangler secret put MAINTENANCE_KEY` — the same secret saved in Admin.
   - `wrangler deploy`
3. Review the scheduler's execution logs. A successful call returns JSON with `success: true`.

Alternatively call `POST https://YOUR_SITE/api/maintenance/run` with the header
`x-scheduler-key: YOUR_SECRET` and JSON `{}` from your scheduler. (Websim rejects custom
`Authorization` headers on `/api` before the backend sees them, so don't use that header.)
Never put this key in source code, URLs or browser-side scripts.
Each pass processes a bounded amount of work; repeating passes drains the backlog.
The admin's “Run maintenance now” button uses the same runner.
No scheduler is provisioned by merely saving these project files.
Without a scheduler, page visits still move owner work along a little at a time (delayed Scout alerts
for the Pro head start, weekly owner summaries, plan renewal checks); the scheduler makes them punctual on a quiet site.

## Paid plans (Stripe) and text alerts (Twilio)

1. Admin → API keys → Payments: paste a Stripe secret key (start with `sk_test_…`) and set the monthly prices.
   Every company's Plan tab then offers Pro and Featured through Stripe Checkout (it opens in a new tab).
2. Optional but recommended: in Stripe, add a webhook to `https://YOUR_SITE/api/stripe/webhook` for
   `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted` and
   `invoice.payment_failed`, then paste its `whsec_…` signing secret. Without it, plans update when the owner
   returns from checkout, when they open the Plan tab, and at each renewal date.
3. For "Manage billing", turn on the customer portal once in Stripe (Settings → Billing → Customer portal).
4. Admin → API keys → Text messages: Twilio Account SID, auth token, and a sending number or Messaging Service SID.
   Only Pro firms can turn on texts, and each member confirms their number with a code.

## Server space

`server.js` must stay under 1,000,000 bytes and can't import other files. To stay under it:
- Repeated guards and SQL live once at the top (`NA()`, `NS()`, `NF()`, `OB`, `KVU`, `KVSQL`); use them.
- Long fixed AI instructions live in `data/server-text.json`, stored in the database (`kv_cache` key
  `server_text`). After editing that file, open Admin → Marvin → **Update AI instructions from project file**.
  A fresh database (a remix) has none until someone does this; Marvin then answers without them.
- Pages for search engines are rendered on Vercel (`ops/lp-site.mjs`) from small JSON endpoints.
- Keep comments minimal in `server.js`: explanations live in `ops/SERVER-NOTES.md`. The generated `@scout-pack` marker comments are required for reproducible inline packing. Edit the corresponding readable files and regenerate, as described in [server-source/README.md](server-source/README.md).
- Check `db --stats` before adding indexes or caches; measure first.
- `tests/server-space.test.mjs` fails once `server.js` reaches 985,000 bytes, leaving 15 KB to ship a fix.
- Admin-only checks that need no secrets can run in the admin's browser, as the directory import validator
  (`src/utils/dirImportContract.js`) and the affiliate feed parsing do. The server keeps a short outline check.
  The same test confirms the validator's copied directory constants still match `server.js`.

## Client invoices and card payments (Stripe Connect)

Firms invoice a client from an accepted quote (Leads → Send invoice), optionally with a deposit.
Clients pay by card into the **firm's own Stripe account** (Standard account, direct charge): the firm is
the merchant and pays Stripe's fees. Surveyor Scout can keep a platform fee of 0–10% (Admin → API keys).
1. In the Stripe dashboard, turn on **Connect** for the platform account (Settings → Connect), and set
   the platform's branding there. Until then, "Connect Stripe" in a firm's Payments tab shows Stripe's error.
2. Each firm owner opens Org hub → Payments → **Connect Stripe** and finishes Stripe's onboarding.
3. No extra webhook is needed: a payment is confirmed when the client returns from checkout, and again
   whenever the firm opens its invoices. Firms can also mark an invoice paid (check, cash, bank transfer).

## Calendar feeds

Anyone signed in can subscribe their phone or Google Calendar to a private feed (Org hub → Payments → Calendar,
or My jobs → Interview calendar): follow-ups, interviews and invoice due dates. "Reset link" turns an old link off.

## Public firm profiles for search

Firm profiles are crawlable pages on the Vercel site: `www.surveyorscout.com/surveyor/<slug>`, with a
by-state list at `/surveyors`, both included in `/sitemap.xml`. `ops/lp-site.mjs` renders them from
the backend's JSON (`/api/public/surveyor/<slug>`, `/api/public/surveyors`); old slugs 301 to the current one.

1. Push to GitHub so Vercel deploys, then check `https://www.surveyorscout.com/surveyors` and one profile.
2. Save `https://www.surveyorscout.com` under Admin → API keys → Public profile domain, so firm links,
   share links and canonicals in the app point at those pages.

Only complete profiles are indexable and listed in the sitemap: a confirmed office city and state,
confirmed services, and a phone number, website or claimed owner. Admin → API keys shows how many
qualify and what the rest are missing. Firms added from job posts stay `noindex` until a firm
member or admin saves their services and office address.
