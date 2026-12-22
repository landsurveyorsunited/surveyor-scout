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

1. Generate a long random secret and save it under Admin → API keys → Scheduled maintenance.
2. In the `ops` directory, use an installed Wrangler CLI:
   - `wrangler secret put SITE_ORIGIN` — the published project's HTTPS origin.
   - `wrangler secret put MAINTENANCE_KEY` — the same secret saved in Admin.
   - `wrangler deploy`
3. Review the scheduler's execution logs. A successful call returns JSON with `success: true`.

Alternatively call `POST https://YOUR_SITE/api/maintenance/run` with
`Authorization: Bearer YOUR_SECRET` and JSON `{}` from your scheduler.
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

## Backend module support

The preview rejects imports of project files from `server.js` with “No such module”.
The backend therefore remains self-contained, grouped by domain.
Frontend team, trust, analytics and pipeline controls are separate modules.
Once the runtime supports backend imports, the domain sections can be extracted.

## Public firm profiles for search

Websim sends `noindex` on every page it serves, including `/api` routes, so firm pages there can't
be indexed. The backend renders each firm as a standalone page at `/api/public/surveyor/<slug>`;
`profiles-worker.js` serves those pages on a domain you control without the `noindex` header.

1. In the `ops` directory: `wrangler deploy -c profiles-wrangler.toml`, then attach your domain
   (for example `surveyors.example.com`) to the Worker in Cloudflare.
2. Check `https://surveyors.example.com/surveyor/herndon-hicks-and-associates-inc` returns 200,
   and that an unknown slug returns 404.
3. Save `https://surveyors.example.com` under Admin → API keys → Public profile domain.
   Canonicals, share links, directory links and `/sitemap.xml` switch to that domain.
4. In Google Search Console, add the domain, submit `https://surveyors.example.com/sitemap.xml`,
   and use URL Inspection on a few profiles.

Only complete profiles are indexable and listed in the sitemap: a confirmed office city and state,
confirmed services, and a phone number, website or claimed owner. Admin → API keys shows how many
qualify and what the rest are missing. Firms added from job posts stay `noindex` until a firm
member or admin saves their services and office address.
