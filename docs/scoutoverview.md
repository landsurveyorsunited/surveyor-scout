# Surveyor Scout: Complete Overview by User Role

## What Surveyor Scout is

Surveyor Scout is a web app for the land surveying profession in the United States. It does two jobs:

- It connects **property owners** with licensed land surveying firms. Owners search by where their property is, see which firms say they serve that area, and send a quote request to one firm or a "find me a surveyor" request to several nearby firms at once.
- It connects **surveyors** with work and careers. Members get a surveying jobs board, job matching and alerts, a résumé builder, a continuing-education (PDH) tracker, mentorship, an events calendar with travel planning, an equipment marketplace, and an AI assistant named **Marvin**.

Firms get a workspace for:

- managing their public listing, offices, service coverage, credentials and staff;
- handling incoming leads, sending quotes and invoices, and getting paid by card;
- posting jobs and hiring.

Two kinds of partner have their own workspaces, called "studios": **recruiting agencies** and **equipment/software vendors**. The site owner and admins run a large admin dashboard that covers moderation, claims, a 50-state directory import pipeline, state licensing rules, job imports, AI configuration, payments, landing pages and more.

This document describes only what the code actually does. Where a feature needs configuration (API keys, Stripe, an email provider, a scheduler), is turned off by default, needs an admin flag, or is only partly built, that is stated.

---

## Glossary of key terms

- **Firm / company / organization.** A land surveying business in the directory. Internally it is a "company"; the workspace calls it an "organization". A firm can have several offices.
- **Listing.** A firm's entry in the directory and its public profile page. Listings come from three places:
  - admin directory imports;
  - self-submission through the onboarding wizard;
  - firms added automatically when a job post names an employer.
- **Unclaimed / Claimed / Managed.** An unclaimed listing has no owner on the site. Once an admin approves a claim, the claimant becomes the **owner** and the listing shows as "Managed by company". Claiming a listing says nothing about licensing.
- **Claim.** A request by a signed-in person to become the owner of an existing listing. It needs a licence number and state. An admin reviews it, or an optional "fast path" approves it automatically when a verified company mailbox matches the firm's researched website.
- **Verification level.** A firm moves through three levels: "Unverified" → "Claimed" → "Verified Business". The last one is set by an admin.
- **Credential.** A firm registration or an individual surveyor licence recorded for a firm. Each one has a check status: "Checked with the state board", "Last check is over a year old", "License expired", "Not yet checked" or "Could not be confirmed". A check counts as current for 365 days.
- **State rule (state source register).** An admin-maintained record, per state, of who regulates surveyors, where licences can be looked up, how often to recheck, and how the regulator's status wording maps to standard statuses (active, expired, suspended and so on).
- **Coverage / service area.** Where a firm says it works. Each entry is one of:
  - a whole state;
  - a county;
  - a 5-digit ZIP code;
  - a radius of 1–300 miles from one of its offices.

  An entry can be limited to one project type. Property search ranks firms by declared coverage, not by distance.
- **Availability (intake).** A firm's stated capacity: Taking new projects, Limited availability, Waitlist, or Not taking new projects. It can include a lead time of 0–365 days. After 60 days without an update it is labelled possibly out of date.
- **Inquiry / quote request / lead.** A property owner's request to one firm. It gets a reference like `SQ-YYMMDD-XXXX` and moves through a pipeline: Received, Acknowledged, Needs information, Quote sent, Site visit, Hired (won), Closed.
- **Quote.** A priced offer a firm sends against a lead. It has line items, a total and a validity period. The owner can accept or decline it in the app.
- **Scout request ("find me a surveyor").** One request sent to up to 8 nearby firms at once. The first firm to claim it gets the customer's contact details. It expires after 72 hours. References look like `SS-YYMMDD-XXXX`. Firms see these under "Open jobs".
- **Pro head start.** When some of the firms chosen for a Scout request are on the paid Pro plan, those firms see it 10 minutes before the others.
- **Fair routing.** A firm that has received 25 or more Scout offers in the past 7 days sits out, as long as at least 3 other eligible firms remain.
- **State Shortlist.** A curated, ranked list of up to 10 firms per state, chosen by a published 100-point method. Admins maintain the editions through the directory import.
- **Placement.** A firm's rank slot on a state's shortlist edition. Alternates can be promoted into open slots.
- **Crew.** A public "works here" link between a surveyor and a claimed firm. A member can list up to 3 firms. Crew is not access to the firm's tools; that is a staff seat.
- **Staff seat.** A team role at a firm: manager, recruiter, branch recruiter, quote handler or moderator. A firm has 10 staff seats.
- **PDH.** Professional Development Hours, the continuing education surveyors log to renew a licence. The app has a self-reported PDH tracker.
- **Marvin.** The site's AI assistant. It answers surveying, career and site questions, runs surveying calculations in the browser, and offers action cards.
- **Boundary AI.** A separate AI tool that writes a structured analysis of a described boundary dispute. Members only.
- **PinProof.** A members-only personal workspace for property boundary records, documents and survey requests. Its survey request form can also send the request to nearby licensed firms (on by default, with a clear opt-out).
- **Studio.** The workspace for an approved recruiter or vendor partner.
- **Job Matches / Jobs Desk / Talent Desk.** The server's job-and-talent matching system:
  - **Jobs Desk** recommends jobs to seekers;
  - **Talent Desk** lets verified firms discover opted-in seekers.

  Both are behind admin flags that are off by default.
- **Partner / affiliate jobs.** Jobs from outside job-board publisher programs (such as Jooble or Adzuna). They are shown only as a labelled backfill when direct results are thin, and only after an admin publishes a provider.
- **Landing page.** An admin-authored, AI-assisted page aimed at a place and purpose (for example property lines in a given city). It is published to a crawlable site.
- **Tool.** Another Websim project embedded at a pinned version, such as BoundaryWise (boundary risk check) or Fenceline (fence design). Admins add and publish tools.
- **Survey Academy.** A related external education site. Marvin can quote and link its lectures, and it can prefill the firm onboarding search.
- **Land Surveyors United (LSU).** An external community network. There is an "LSU pilot" dashboard for admins and LSU social sign-in buttons, but those buttons do not sign anyone in to Surveyor Scout.
- **websim inbox.** The platform notification inbox that Surveyor Scout uses for in-app notices.

---

## Roles at a glance

| Role | Who they are | How they get the role | Main areas |
|---|---|---|---|
| Anonymous visitor / property owner | Anyone looking for a surveyor, or browsing | No account needed. Sending requests needs a websim sign-in. | Home "Where is the property?" search, globe, results, firm pages, State Shortlists, reviews (read), tools, landing pages, contact form |
| Signed-in member (surveyor / job seeker / student) | Surveyors, technicians, students, anyone with an account | Sign in with a websim account and pick a "door" at first setup | Jobs, Job Matches, saved jobs and searches, alerts, résumé, PDH, mentorship, inbox, crew, events and travel, marketplace and feed reader, Marvin, Boundary AI, PinProof, My requests |
| Firm owner | The principal of a surveying firm | Claim an existing listing, or submit a new one; an admin approves (or the optional fast path does) | Org workspace (all tabs), plans and billing, Stripe payouts, team, ownership transfer |
| Firm staff | Manager, recruiter, branch recruiter, quote handler, moderator | The owner invites them by username, or approves their access request (10 seats) | Workspace tabs matching their role's capabilities |
| Recruiter partner | Recruiting or staffing agencies | Apply at `/join/recruiters`; an admin approves; the program must be opened | Recruiter Studio: jobs for clients, matches, invites, pipeline, clients, public page and reviews |
| Vendor partner | Equipment, software and service sellers | Apply at `/join/vendors`; an admin approves; the program must be opened | Vendor Studio: products, CSV/feed import, inquiries, deals, sponsorship, booths, insights |
| Mentor / mentee | Any member | A member creates a mentor profile; anyone signed in can ask a mentor | Mentorship directory and messaging. This is a feature, not a separate account type. |
| Site admin | Project collaborators with a websim project role | Decided on the server by user ID and project role, never by username | Admin dashboard: moderation, claims, imports, rules, AI, partners, landing pages and more |
| Project owner | The project's owner | websim project ownership | Everything an admin can do, plus the owner-only actions: API keys, AI instructions, GitHub connection |

Other audiences such as **educators**, **state government**, **company managers** and **property buyers** get role "portal" landing pages at `/for/<role>`. These pages describe and link to existing features. There is no separate account type, application or studio for them.

---

## How sign-in works (applies to every role)

- **Accounts are websim accounts.** Surveyor Scout has no passwords of its own. The server learns who a visitor is from websim's trusted identity headers.
- **Signing in.** The sign-in dialog has a "Sign in with websim" button that opens websim.com, and an "I've signed in" button that re-checks the session. Signing out happens on websim itself.
- **First-time setup.** A signed-in person who has no profile yet picks one of four "doors":
  - "I need a survey";
  - "I work in surveying";
  - "I run a surveying firm";
  - "Recruiter".

  The surveying door asks for career level (PLS/PS, SIT/LSIT, field crew/party chief, CAD/office tech, or student/new), the states they are licensed or certified in, and whether they are looking for work. After setup, the dialog suggests next steps for that role.
- **"Land Surveyors United" sign-in buttons** (Facebook, Google, LinkedIn and others) open the LSU network. The app states plainly that these do not sign you in to Surveyor Scout. You still need to sign in with websim.
- **Roles are decided on the server.** Being an admin or a firm owner is never decided by the browser. Admins can use "View as" to preview the interface as another member type; this changes only the interface, not permissions.
- **On the Vercel-hosted domain everyone is anonymous.** The public site at www.surveyorscout.com is served from Vercel and proxies the API to the websim backend. Websim sessions don't travel through that proxy, so every visitor there is treated as signed out. Browsing, search, jobs, events and maps work. Sign-in, posting, claiming, applying, admin, uploads and inbox notifications need the websim-hosted site, so on the Vercel domain the sign-in dialog's button ("Continue to sign in") takes the visitor to the websim-hosted app, keeping the page's search or listing link. The deployment notes list this as an open prelaunch item: signing in on the Vercel domain itself would need its own sign-in system.

---

## Role 1: Anonymous visitor and property owner looking for a surveyor

### Who they are

Homeowners, buyers, builders, lenders and anyone else who needs a land survey. They can search and browse without an account. Sending a quote request or a find-me request, watching an area, and tracking requests need a websim sign-in.

### Features

#### Home page: "Where is the property?"

The home page (`/` and `/find`) is the property search.

- A one-line introduction, then a "Who are you?" switch:
  - **Find a surveyor** (the default);
  - **I'm a surveyor**, a mode for surveyors to find and join their firm (covered under Role 2);
  - **I run a firm**, which goes to the claim-or-list wizard.
- **The search form:**
  - A state picker showing each state's flag. It filters as you type and works from the keyboard.
  - A text box for a ZIP, "City, ST" or "X County, ST".
  - **Find surveyors** and **Use my location** buttons. Location is rounded to 4 decimal places before it goes into the link.
  - The page notes "No account needed". There is also an "Outside the US? Notify me" link to an external Survey Academy page.
- **How input is read:**
  - If a state is picked, a plain city is completed with it.
  - A state on its own can't be searched; the page asks for a city, county or ZIP in that state.
- **Shareable links.** The search, filters, map view and selected firm are all kept in the URL, so a search can be bookmarked or shared and the Back button works. A **Copy link** button copies it. Results are cached for 10 minutes in the browser session.
- **The globe.** A half globe sits under the form like a horizon.
  - It turns toward a rough guess while you type, worked out in the browser.
  - It flies to the confirmed place after a search, and shows result firms as pins. Tapping a pin selects that firm.
  - If 3D isn't available, a simpler CSS globe is shown instead.
- **The area card** appears when the globe lands. It shows:
  - how many firms list the area and how many more are nearby (or, for a state alone, how many serve it and how many have an office there);
  - a "typical wait" line built only from lead times firms stated in the last 60 days. With 3 or more firms it shows a range or median; with 1–2 it says "1 firm says…"; with none it says wait times aren't shared yet.
- **Tool buttons** for **BoundaryWise** ("Check your property line") and **Fenceline** ("Design your fence") appear beside the globe, but only if an admin has published those tools.
- **After the first search, more controls appear:**
  - **Project chips** ("What do you need?"):
    - Find or mark my property lines
    - Put up a fence, wall or addition
    - Buy, sell or refinance
    - Build a house or get a permit (plot or site plan)
    - Flood insurance or elevation certificate
    - Split, combine or subdivide land
    - Settle a boundary disagreement
    - Commercial or lender survey (ALTA)
    - Design, drainage or grading (topographic)
    - Construction staking or layout
    - I'm not sure yet
  - Two filters: **Taking new projects** and **License checked in the last year**.
  - A **List / Map** toggle.

#### Search results and how firms are ranked

- **Places are resolved with public geocoders** (ZIP lookup, FCC/Census county lookup, OpenStreetMap Nominatim). No API key is needed.
- **Street addresses are never used.** If the text looks like a street address, the server searches by city and ZIP only and says so: "The street address is not used, stored or put in the link."
- **Results are grouped by declared coverage, in this order:**
  1. **Serve this property.** The firm declared coverage that includes the place, by ZIP, county, radius or state. It is flagged "may be out of date" if not updated for over a year.
  2. **May serve this property.** An older listing's text or an old radius suggests coverage, but the firm hasn't confirmed it.
  3. **Coverage not listed.** Nearby firms that haven't said where they work.
  4. **Nearby, but outside their stated area.** Collapsed behind a toggle.
- **Ranking within a group:** project fit first, then how specific the coverage is, then a secondary score. The secondary score adds points for a current licence check, for availability, and for a closer office.
- **Radius:**
  - Firms that declare coverage always show, however far away their office is.
  - Other firms show only within a fallback radius. The default is 50 miles; admins can set 5–300.
  - "Expand search" doubles the radius, up to 300 miles.
  - At most 120 results are returned.
- **Filters explain what they hide**, for example how many firms "Taking new projects" removed because they haven't stated availability.
- **Each firm card shows:**
  - its coverage label and when it was updated;
  - a State Shortlist badge, if it has one;
  - "Managed by company" if claimed;
  - service fit, for example "Doesn't list this kind of survey: ask before booking";
  - availability and lead time;
  - office distance, marked approximate if the pin isn't a street address;
  - credential chips per state, linking to the state board source;
  - buttons for **Call**, **Website** and **Request a quote**. The quote button appears only if the firm has turned quote requests on.
- **Compare** up to 3 firms side by side: coverage, matching services, availability, contact details, credentials, office, and whether they take requests.
- **Map view** uses OpenStreetMap tiles. Exact office pins are solid; approximate ones are dashed rings. If the map fails, the page falls back to the list.
- **When no firm covers the place,** the page offers:
  - calling the nearest firm that has a phone number;
  - expanding the radius;
  - removing filters;
  - searching the whole county;
  - **"Tell me when a firm covers this area"**. This needs sign-in, allows up to 20 watched areas per account, and notifies the watcher when a firm later saves matching coverage.
- **Demand counts.** The server records anonymous demand (state, county, ZIP, project, and whether any firm covered the place). Admins see these totals for the last 90 days. Street addresses are never recorded.

#### "Find me a surveyor" (Scout request)

- **When it's offered.** A banner, "Let Surveyor Scout find one for you", appears when at least one eligible nearby firm can receive it. It says how many firms the request would reach, up to 8.
- **Which firms count:**
  - the firm must have someone who can receive requests (a claimed owner or a quote-handling staff member);
  - it must not be "Not taking new projects";
  - it must cover the place, or be within the radius without having said where it works.
  - Unmanaged firms and firms outside their stated area are never alerted.
- **The form asks for:**
  - project and timing (As soon as possible, Within 2 weeks, Within a month, In 1–3 months, Flexible);
  - city, state and ZIP;
  - an optional street address, which only the firm that claims the request sees;
  - optional site notes (up to 1,000 characters);
  - a required project description (up to 3,000 characters);
  - name, email or phone, and preferred contact method.

  The draft is kept on the device, and a retry never sends twice.
- **Sending needs sign-in.** Limit: 5 find-me requests per user per rolling 24 hours.
- **Routing on the server:**
  - Eligible firms are ranked by coverage group, then recent load (in bands of 5), then fit and distance.
  - **Fair routing:** a firm with 25 or more offers in the past 7 days sits out if at least 3 others are eligible.
  - **Pro head start:** if some chosen firms are on Pro and some aren't, Pro firms are alerted first. The others see the offer after 10 minutes, or sooner if every Pro firm passes.
- **What firms see before claiming:** project, timing, area, site notes, description and distance. They don't see the customer's name, contact details or street address.
- **First claim wins.**
  - The winning firm gets a normal quote request, already Acknowledged, with the customer's contact details.
  - The other firms are told it was claimed.
  - The homeowner is notified which firm claimed it.
  - Firms can also pass.
- **Expiry.** A request stays open for 72 hours. The homeowner can withdraw it while it is open.
- **Receipts.** The homeowner gets an in-app receipt. If they gave an email and an admin has configured the email provider (Resend), they also get an email receipt.

#### Request a quote from one firm

- **Where it's offered:** on result cards, in the compare tray and on the firm's page.
- **It only appears if the firm can receive it:**
  - quote requests are turned on and an intake person is named;
  - the firm isn't "Not taking new projects".

  Otherwise the dialog says the firm has paused requests or doesn't take them through the site, and shows its phone number.
- **Step 1, the form:**
  - project and timing;
  - property location (city, state, ZIP, county), optional parcel number, and site notes;
  - an opt-in to share the street address ("only if the firm needs it to quote");
  - contact details and a description (up to 3,000 characters);
  - up to 3 attachments of 2 MB each (PDF, images, Word, text), for example a plat, deed or photo.
- **Step 2, review.** The dialog lists exactly what the firm will receive. It explains that only the firm's quote staff can see it (not its recruiters, not other firms), and that Surveyor Scout staff see only the reference, firm name and delivery status.
- **Step 3, send.** Needs sign-in. The draft is saved on the device for up to 7 days, so signing in midway loses nothing. Limit: 10 requests per user per 24 hours.
- **Routing inside the firm:**
  - If exactly one office's coverage best matches the property (a ZIP match beats county or radius, which beat state), the request goes to that office's quote staff.
  - Otherwise it goes to the firm's intake person, who assigns it.
  - If the firm has an auto-reply, it is posted to the homeowner at once.
- **Delivery tracking.** Each request shows delivered, pending, retrying or failed. Failed deliveries are retried and then shown to admins, who can re-send.

#### My requests (`/my-requests`)

Needs sign-in. This page shows two lists.

- **Find-me requests:**
  - status (waiting, claimed, no firm claimed it, withdrawn);
  - how many firms were alerted and how many passed;
  - hours left, and which firm claimed it;
  - a Withdraw button.
- **Quote requests:**
  - firm, reference, project and delivery status;
  - a timeline of status changes and messages;
  - your documents;
  - a Withdraw button while the request is open.
- **Actions on a quote request:**
  - **Reply** when the firm asks for more information.
  - **"Send to more firms"** when the firm hasn't replied within 48 hours. This turns the same request into a find-me request.
  - **Accept or decline a priced quote.** A quote shows line items, total, note and a valid-until date. Accepting marks the job won for the firm; an expired quote can't be accepted.
  - **Pay an invoice** by card through the firm's own Stripe checkout. A deposit, if any, is due first. This works only when the platform and the firm have set up Stripe.
  - **Leave a review** when the firm asks for one after a won job. The request arrives as "How did <Firm> do?".

#### Firm pages

- **The in-app firm profile** shows:
  - **Header:** rating, specialties, Save (favourite), Share (copy link, LinkedIn, the phone's share sheet, email), Export PDF, Ask Marvin, and a claim link if the listing is unclaimed.
  - **Survey services:**
    - where they work (confirmed coverage, or older text marked "Not confirmed by the firm");
    - availability, lead time and services;
    - contact buttons;
    - a "Usually replies within…" chip, shown only after 3 or more requests.
  - **Offices** on a small map.
  - **Evidence, shown as separate facts:** who manages the listing (with the note that this says nothing about licensing), the firm's registration under the state rule, and individual surveyor licences with last-checked dates and source links. If no licence is on file, the page suggests: "Ask which licensed surveyor will sign your survey."
  - **Careers:** the firm's open job posts.
  - **Report a problem:** needs sign-in and a reason of at least 10 characters. One open report per user per firm. Reports go to admins.
- **The public crawlable profile** is at `www.surveyorscout.com/surveyor/<slug>`, rendered on the Vercel site.
  - It shows services, area, phone, website, about, rating and recent reviews, jobs, reply statistics, and structured data for search engines.
  - Old slugs redirect, and unknown firms return a real 404.
  - It contains no email or private fields. Unconfirmed office streets and ZIPs are hidden.
  - **Only complete profiles are indexed and listed in the sitemap:** a confirmed office city and state, confirmed services, and a phone, website or claimed owner.
- **The contact form** works without sign-in, but only for claimed firms. Unclaimed firms show a note that a message wouldn't reach them, and offer the phone or website instead.
  - Requires a name, a valid email and a message. It has a hidden anti-bot field.
  - Rate limits are tighter for anonymous visitors than for signed-in ones.
  - Messages typed while offline are queued and sent when the connection returns.

#### Browse every firm (`/directory`)

- **Search:** semantic search with a fallback to plain text.
- **Sorting and filters:** sort by rating, name, distance, state or relevance. Filter by state, licence type, minimum rating, city, specialty, years of experience, "Actively hiring", saved firms, and ZIP with a radius.
- **Views:** card or compact list, PDF export, and an offline mode that uses data cached on the device.
- **Featured strip:** up to 3 firms. Firms on the paid Featured plan rotate daily, and the rest of the strip is filled with top-rated firms. It is hidden while a search or filter is active.
- **Saved firms** are kept in the browser, and synced to the account when signed in.

#### State Shortlists (`/shortlist`, `/shortlist/<state>`)

- Public. Each state's current edition lists ranked firms, with services, contact details, whether the listing is managed, and the last credential check.
- **The methodology page** explains:
  - **Five eligibility rules:** a resolved business, offers professional land surveying, state credentials verified with the regulator, an office or accepted work in the state, and published contact details.
  - **A 100-point score:** project fit 30, in-state work 25, geographic coverage 20, ease of contact 15, independent corroboration 10.
  - Fewer than 10 firms are published when the evidence doesn't support 10.
  - Credentials are rechecked about every 90 days, and lists refresh quarterly.
  - A confirmed lapse removes a firm, and an alternate can be promoted.
  - Reviews, advertising, payment and claiming never affect the score.
  - Shortlist order does not change ranking in the property search.

#### Reviews

- **Reading.** Anyone can read published reviews, sort them and filter by stars. Reviews from "Verified clients" (people with a won job with that firm) are listed first. Owner replies are shown.
- **Writing:**
  - needs sign-in;
  - one review per person per firm, and you can't review a firm you manage;
  - 1–5 stars plus text;
  - the form has anti-bot checks (a hidden field, and a minimum time before submitting).
- **Moderation.** Reviews containing spam words, more than one link, or all capitals are held for admins. Others publish immediately and notify the firm.
- **Reporting.** Signed-in users can report a review with a reason.

#### Tools and landing pages

- **Tools** (`/tool/<slug>`) embed other Websim projects, such as BoundaryWise and Fenceline. A tool can hand the visitor off to the directory or the property search. Unpublished tools are visible only to admins.
- **Landing pages** are admin-written, published pages for a place and a purpose. They appear in the app at `/lp/<slug>`, and as crawlable pages at `/survey/<state>/<slug>` with state and national hub pages.
- **Price range block.** Some landing pages show real quote totals from the last year (25th, 50th and 75th percentiles). It stays hidden until at least 5 quotes from at least 3 firms exist, and never names a firm.
- **Lead form** on tools and landing pages:
  - Requires a consent checkbox ("Licensed surveyors may contact me…").
  - Limits: 5 per visitor per day, and 1,000 per day across all anonymous visitors.
  - **Signed in:** the lead automatically becomes a find-me request under the normal rules.
  - **Anonymous:** the lead also becomes a find-me request and goes to nearby firms, up to 100 signed-out leads a day across the site. Beyond that cap, or when no firm nearby can receive requests, it is stored for admins and the confirmation says so. Signed-out visitors get no inbox notifications; firms that claim the request contact them using the details they gave.

### Journey: a property owner from first visit to finished job

1. Open the home page. Pick the state and type the city, county or ZIP, or tap "Use my location". The globe flies to the area and the area card shows how many firms serve it and the typical wait.
2. Pick the project type, for example "Put up a fence". Results group firms that serve the property first, ranked by fit.
3. Optionally tick "Taking new projects" or "License checked", switch to the map, or compare up to 3 firms.
4. Open a firm's page to read coverage, services, credential evidence and reviews.
5. Either:
   - **Request a quote** from one firm (sign in to send), or
   - **Let Surveyor Scout find one**, which sends the request to up to 8 nearby firms; the first to claim it contacts you.
6. Watch progress in **My requests**. Reply if the firm needs information. If there is no reply in 48 hours, use "Send to more firms".
7. Receive a priced quote and **Accept** it.
8. Receive an invoice and pay the deposit and balance by card, if the firm has connected Stripe, or pay the firm directly.
9. When the firm asks, leave a review. It appears as a "Verified client" review.
10. If no firm covered the area, tap "Tell me when a firm covers this area" to be notified later.

### Limits, permissions and notifications

- **Open without an account:** searching, firm pages, shortlists, reading reviews, the contact form (claimed firms only), tools, and landing-page leads (sent to nearby firms, up to 100 a day).
- **Needs sign-in:** quote requests, find-me requests, area watches, My requests, writing or reporting reviews, reporting a listing, Boundary AI and PinProof.
- **Limits:**
  - 5 find-me requests per 24 hours;
  - 10 quote requests per 24 hours;
  - 20 area watches;
  - 3 attachments of 2 MB each.
- **Notifications** arrive in the websim inbox: request claimed, firm status changes and messages, quotes, invoices, review requests, and "a surveyor now covers…". Email receipts are sent only when an admin has configured Resend.

---

## Role 2: Signed-in member (surveyor, job seeker, student, mentor)

### Who they are

Licensed surveyors (PLS/PS), surveyors in training (SIT/LSIT), party chiefs and field crew, CAD/office technicians, students, and anyone else with a websim account. They become members by signing in and choosing a door at first setup. If they tick "I'm looking for work", they are stored as "Seeking Employment".

### Where personal data is kept

- **Synced settings.** Some personal data is stored in the browser and copied to the account once signed in, so it follows the member across devices:
  - saved firms;
  - the personal application tracker;
  - legacy job alerts;
  - settings;
  - event RSVPs;
  - accessibility settings;
  - the résumé;
  - the PDH log.

  Each item is capped at 200,000 characters. Saving the résumé also updates the member's public profile and talent card.
- **Kept only on the device:** event trip notes, the travel home city, guest Marvin chats, and applications queued while offline.
- **Kept on the server:** applications, saved jobs, saved searches, job preferences, messages, listings, the watchlist (for members), Marvin chats (for members) and mentor profiles.

### Features

#### Jobs board (`/jobs`)

- **Searching and filtering:**
  - search, voice search and "Jobs near me";
  - an **AI natural-language filter** that turns a typed request into filters;
  - filters for employment type, experience, work style, source ("Posted on Surveyor Scout" or "Imported from job boards") and minimum salary;
  - a clustered map view, which can be hidden with the "List only" accessibility setting.
- **Job cards show:**
  - pay, or "Pay not stated";
  - a source badge;
  - a "Matches:" line listing terms from the member's résumé;
  - a Share button;
  - Quick Apply, or "Apply on original site" for imported jobs.
- **Job details** include:
  - responsibilities, qualifications and a map;
  - "Tailor Resume for This Role";
  - "Ask Marvin about this job".
- **Location search ("JobFinder"):**
  - near a city, within a radius (default 50 miles, expandable to 200);
  - keywords, role family, minimum pay, travel, work style, project type and equipment;
  - "no overnight travel" and "no license required at start";
  - a relocation filter that reaches past the radius for jobs that pay relocation.

  Searches cross state lines and are kept in the URL.
- **Partner jobs** from outside job boards appear as a separate, labelled group after direct jobs, and only when direct results are thin (fewer than 10). There are none unless an admin has published a provider. Each one carries the disclosure "Surveyor Scout may earn a commission from this listing."
- **Empty board.** If there are no jobs, the board says why (still loading, failed, or nothing published yet) and offers an alert.

#### Applying for a job

- **Requirements.** Sign-in is required. Name and email are needed; phone is optional.
- **Résumé.** Upload a file (PDF, DOC or DOCX, up to 2 MB), or attach the Scout résumé or a tailored version of it. A version tailored to this job is pre-selected.
- **Cover letter.** Optional, with a "Draft cover letter" AI helper.
- **Rules:**
  - one application per job;
  - 10 applications per hour;
  - imported jobs must be applied to on their original site;
  - a member who withdrew can apply again.
- **Receipt.** The member gets a receipt number and an "Application received" notice. Applications made while offline are queued and sent later.
- **Afterwards:**
  - Stages are Applied → Screening → Interviewing → Offer → Hired; Rejected and Withdrawn also exist.
  - Every stage change and every message from the hiring team arrives as a notice.
  - An interview invitation comes with a downloadable `.ics` calendar file. It is also emailed if Resend is configured.
  - The member can withdraw before being hired.
- **Review prompt.** After an application, a prompt may ask the member to review the firm.

#### My jobs (Seeker hub, `/my-jobs`)

The page is headed "Private to you. Employers never see your preferences, saved jobs or match scores." It has five tabs.

1. **Job Matches / Recommended.**
   - **When the admin "seeker" flag is on (off by default):** the Job Matches system shows New, Saved, Application activity and Dismissed views. Each match is labelled "Strong match" or "Worth reviewing", with up to 3 reasons, "details to confirm", a score and a coverage percentage. Missing details count as unknown, never against the seeker.
   - **Otherwise:** an older Recommended list of up to 50 jobs, each with "Why this matches". It weighs role, distance, seniority, pay, work style, credentials, projects and skills.
2. **Saved jobs.** Up to 300, each with a personal status (Saved, Applied on their site, Interviewing, Offer, Not selected, Archived). Closed jobs are flagged.
3. **Searches & alerts.** Up to 20 saved searches, each with its own alert switch.
4. **Applications.** Applications sent on the site, plus a private **interview calendar feed**. The feed is an `.ics` link with Copy, "Add to Google Calendar" and "Reset link".
5. **Preferences:**
   - home city and radius;
   - target roles, seniority and minimum pay;
   - maximum travel and work styles;
   - equipment and software, project types;
   - a deal-breaker for overnight travel;
   - licences held (leaving this blank means no job is ever ruled out for credentials);
   - availability, other states, willingness to relocate and employment types;
   - "Strict" toggles for role, location, work style, pay and licence.

**Three separate consent switches:**

- **"Recommend jobs to me."** Turning it off deletes existing matches.
- **"Let verified employers discover my profile"** (see Privacy below).
- **"Notify me about new matches and saved-search jobs."** Frequency can be right away, daily digest, weekly digest, or in-app only.

**"Unsubscribe from all job alerts"** stops everything, cancels pending notices and clears legacy alerts.

**How job alerts are sent:**

- All seeker job alerts go to the websim inbox. There are no job-alert emails.
- Instant match notices are only for strong scores (50 or more).
- Every notice is re-checked just before sending (the job is still open, consent is still on), and a vacancy is never notified twice.
- **Legacy job alerts** (keyword, location, type, level) can still be created from the jobs board. They notify when a new public job is posted.
- **Personal tracker ("My applications").** A drag-and-drop board of the jobs the member is tracking, with follow-up reminders and a profile settings form.

#### Privacy toward employers and recruiters

- **Discovery is opt-in.**
  - The seeker chooses which sections firms may see: roles, approximate area, availability, specialties and tools, licences, work style and travel.
  - Never shared: name, photo, contact details, age, education dates, minimum pay and match scores.
  - Firms see an alias ("Surveyor XXXX") and can't filter on sections the seeker hid.
  - The seeker can see a live preview of "What a verified company sees", and can pause discovery.
- **Contact requests.** Firms using Talent Desk send contact requests. The seeker can Accept (which opens a conversation and reveals their name), Decline, Block or Report. A block also hides the seeker from that firm's lists. Talent Desk discovery is behind an admin flag that is off by default (it can be set to pilot or on).
- **Résumé visibility.** Each résumé section can be set to Public, Employers or Private; contact details can never be Public. A member whose basics are visible to employers appears on the **Find talent** page, which only firm owners, hiring staff and admins can open. Those firms see city-level location and willingness to relocate.
- **Recruiter invitations** (`/talent-invites`):
  - Recruiters can invite a member only if the member allows recruiter contact. This defaults to the member's "Open to work" setting.
  - The member answers **Interested**, which opens a conversation with the recruiter, or **Not interested**.
  - The member can block the agency or report it (up to 10 reports a day).
  - When the recruiter marks them placed, they get a congratulations notice and can review the agency.

#### Résumé builder (`/resume`)

- **Sections:** basics, summary, experience, skills, equipment, software, certifications, licences, education, and projects/publications.
- **Profile settings card:**
  - one-tap visibility for every section;
  - Open to work, looking for, years of experience;
  - willingness to relocate and preferred states;
  - "Let recruiters contact me";
  - a completeness checklist.
- **Import.** Upload a PDF, DOCX or TXT, or paste résumé or LinkedIn text. The text is read in the browser and AI fills in the fields. The member reviews everything before saving.
- **AI helpers:**
  - a bullet helper that turns shorthand notes into bullets;
  - **Tailor to a job**, which saves a named version with keywords reordered, the summary rewritten, and missing requirements listed with the warning "Add them only if you have them";
  - a cover letter writer.

  All AI helpers share the member's 30-per-hour AI allowance.
- **Templates.** Nine designed templates: modern, minimal, executive, technical, timeline, grid, academic, field and compact.
- **Export and sharing:**
  - a designed PDF through the browser's print dialog;
  - a plain text-only PDF for online application forms;
  - a share link;
  - an embeddable résumé that shows only what a signed-out visitor would see.

#### PDH tracker (`/pdh`)

- **Licences.** Add licences with state, type, cycle dates and required hours; a progress bar shows hours to go. Licences already on the résumé are offered as quick starts.
- **Logging hours.** Log courses with provider, hours (in 0.25 steps), date and category: Technical, Ethics, Standards of practice, State law/rules, Business, Other.
- **Limits.** It is self-reported only. It doesn't check board rules, send reminders or export.

#### Mentorship (`/mentorship`)

- **Browsing.** Anyone can browse mentors and filter by topic or state.
- **Becoming a mentor.** A signed-in member creates a mentor profile (headline, topics, state, years, bio, availability), and can "Stop mentoring" later. The code doesn't check that a mentor is licensed.
- **Asking for mentorship.** "Ask for mentorship" opens a direct message to the mentor.

#### Inbox and messages (`/inbox`)

- **Messages tab.** One-to-one conversations, refreshed automatically. Replies can be up to 4,000 characters, and an unread badge appears in the account menu.
- **Activity tab.** The last 60 days of messages, interviews, application changes and claim decisions.
- **Who can start a conversation:**
  - anyone signed in can message active mentors and sellers with an active listing;
  - firm hiring staff can message talent that is visible to employers, and their own applicants;
  - approved vendors can message people who asked them;
  - admins can message anyone.
- **Limits:** 60 messages per hour and 10 new conversations per hour.

#### Profile, following and crew

- **Public profile** (`/?profile=<username>`). It is built from the résumé and filtered by who is looking (the member, an employer, or the public). It shows:
  - an "Open to work" badge;
  - licences, with "Verified" when an admin has verified them;
  - experience, certifications and education;
  - follower counts and "Crew at…";
  - the member's items for sale.
- **Following.** Members can follow other members (up to 100 follows an hour). Following matters for followers-only marketplace listings and new-listing notices.
- **Joining a crew.**
  - On the home page, "I'm a surveyor" mode lists directory firms on the globe.
  - A member can "Join the crew" at a **claimed** firm with an optional job title, for up to 3 firms. The firm owner is notified.
  - For an unclaimed firm, the page offers a claim link or QR code to send to the boss.
  - Crew is a public "works here" label, not access to the firm's tools. The owner can invite a crew member to a staff seat.
- **Individual licence verification.** A member submits a licence number, state, expiry and an optional private document (up to 2 MB, visible only to admins). An admin checks it with the state board by hand and, if valid, approves a Verified badge. Nothing is automatic.
- **Member card.** A decorative card showing member type, crew, member number and year joined.

#### Events and travel (`/events`)

- **Event data** comes from an admin-maintained spreadsheet feed plus a built-in list of 2027 surveying events: state conventions, expos and continuing-education courses.
- **Views:** calendar, list and map, with "Happening now" and "Next up".
- **Calendar files.** Any event can be downloaded as an `.ics` file.
- **RSVPs** need sign-in. They are the member's own list; attendee counts aren't shared across users.
- **Travel help:**
  - suggested arrival and departure dates;
  - nearest airports from the member's home city, with a drive-or-fly suggestion;
  - hotel room blocks found in the event description;
  - prefilled booking links (Google Flights and Hotels, Kayak, Booking.com, Airbnb).

  No prices are fetched or shown.
- **Ask.** A natural-language travel question turns into a structured search. It needs sign-in and uses the AI allowance.
- **Plan my trip with Marvin** button.
- **Trip notes** (hotel and flight details) are stored on the device only.

#### Marketplace and feed reader (`/marketplace`)

- **Browsing.** Categories show items from eBay and web feeds, member listings, and vendor products (sponsored ones first). There is a "Near me" option and a "From people you follow" strip.
- **Selling** (signed in):
  - category, condition, price in one of five currencies, OBO and quantity;
  - up to 10 photos, shrunk in the browser;
  - optional contact details;
  - visible to everyone or to followers only; drafts are allowed.
  - Limits: listings expire after 60 days; 20 new listings a day; 50 active at once.
  - Followers are notified of new listings.
- **On a listing:** Contact seller (opens a message), Report listing, and for the seller: edit, mark sold, relist and delete.
- **Watchlist.** Up to 200 items. It is kept in the browser for visitors and on the account for members; the browser list is merged in at sign-in.
- **Feed reader.**
  - Follow the site's category feeds and any outside RSS/Atom feed in one stream, up to 50 feeds.
  - Unread counts and mark-as-read.
  - OPML import and export; blocked addresses are refused.
- **Public feeds.** The site publishes RSS feeds and an OPML file for its marketplace. Hidden and followers-only listings are left out.

#### Marvin, the AI assistant

- **Allowances:**
  - Guests get 3 free questions per rolling 24 hours, plus a shared guest pool of 120 an hour. A visitor with no websim identity at all must sign in.
  - Members get 30 AI requests per hour. This one allowance is shared with the résumé tools, travel Ask and the jobs AI filter.
  - Boundary AI has its own separate allowance.
- **Personas:** land surveyor, needs a survey, looking for work, and hiring. The persona comes from the account type; guests choose one.
- **What Marvin is told:**
  - who the user is, but never their contact details;
  - the page being viewed (a job, a firm, a listing);
  - live site search results (jobs, firms, events, listings), shown to the user as source cards;
  - Survey Academy lecture excerpts;
  - an admin-curated knowledge base;
  - for résumé and match questions, the member's jobs ranked against their résumé.
- **Input.** Members can attach a photo of a plat, deed or field notes, and use voice typing.
- **Action cards.** Nothing runs without a tap:
  - run a calculation;
  - open a site page;
  - start a survey request (which opens the find-me form);
  - add to résumé;
  - use in a job post;
  - add to the watchlist.
- **Surveying calculator.** It runs in the browser; Marvin never does the arithmetic itself. It covers:
  - inverse;
  - open and closed traverses, with compass-rule adjustment and closure precision;
  - horizontal curves, solved from any two elements;
  - area by coordinates;
  - unit conversions (US survey foot vs international foot, acres and hectares).
- **Templates.** Ten writing templates: résumé summary, cover letter, interview thank-you, profile about, career path, improve a job description, interview questions, recruiting message, 30-day onboarding plan, and "Why work here?".
- **Saved chats.** Members' chats are saved on the account, up to 50 chats. Feedback (thumbs up or down) is reviewed by admins. Marvin can be turned off in settings.
- **Configuration.** An AI provider must be working. Marvin's long instructions live in the database and are loaded by the owner (see the Admin section). Without them, Marvin answers with short built-in instructions.

#### Boundary AI (`/boundary-ai`)

- **Access and allowance.** Members only, with 15 analyses per hour, separate from Marvin.
- **Input.**
  - A description of the dispute.
  - Evidence and monuments.
  - A jurisdiction (default Florida).
  - Three sample scenarios can be loaded.
- **Output.** A structured Markdown analysis covering:
  - the conflict summary;
  - priority of calls;
  - senior and junior deed rights;
  - adverse possession, acquiescence and agreement in that jurisdiction;
  - field retracement steps;
  - resolution options (mediation, boundary line agreement, quiet title).

  It ends with a "not legal advice" line.

#### PinProof (`/pinproof`)

- **Access and storage.** Members only. Records are stored on the server and are readable only by the member who made them (and admins). The #FindMyPin stories are visible to all signed-in members.
- **What a member can do:**
  - Search their own records.
  - Keep a property workspace with privacy toggles and a document vault. The vault takes deeds, plats, elevation certificates and permits up to 2 MB each, with versions.
  - View a boundary map with clear disclaimers ("Not a surveyed boundary — Not for construction").
  - Make a share link and QR code.
  - Enter surveyor verification details.
  - See a neighbourhood view of their own records.
- **The "Request a Boundary Survey" form saves to the member's workspace and, unless they untick "Send this request to licensed surveying firms near this address", also sends it to nearby firms as a find-me request.** The address is read as "street, city, state ZIP". The confirmation shows the request reference and how many firms it reached, or why it couldn't be sent (for example, no firm near that address can receive requests yet). Follow it under My requests.

#### Settings, accessibility and the app

- **Accessibility** (header menu): High contrast, Reduce motion (the operating system setting is also respected), and "List only (hide maps)".
- **Notifications toggle.** Opts the member in or out of websim inbox notifications.
- **Language.** English, plus a small set of Spanish strings chosen automatically when the browser language is Spanish.
- **Install app.** Appears in the account menu when the browser offers installation (see Mobile and PWA below).

### Journey: a surveyor looking for work

1. Sign in with websim and choose "I work in surveying". Pick a career level, licensed states, and tick "I'm looking for work".
2. Open **Résumé**. Import an existing résumé or LinkedIn text, review what the AI filled in, choose a template, and set section visibility. Turn on "Open to work" and, if wanted, "Let recruiters contact me".
3. On the home page, switch to "I'm a surveyor" and **join the crew** at your current firm, if it is claimed.
4. Open **My jobs → Preferences**. Set home city, radius, roles, pay, licences, travel and deal-breakers. Turn on recommendations and notifications, and decide whether verified employers may discover you.
5. Browse **Jobs** or use the location search. Save jobs and searches with alerts.
6. On a job, use **Tailor Resume for This Role**, then **Quick Apply** with the tailored version.
7. Follow progress under **My jobs → Applications**. Add the interview calendar feed to your phone. Answer messages in the **Inbox**.
8. Answer recruiter invitations under **Recruiter invitations** (Interested or Not interested).
9. Keep up with the profession: log PDH hours, RSVP to events and plan travel, browse or sell equipment, ask Marvin calculation and career questions, and find or become a mentor.

### Limits, permissions and notifications

- **Limits:**
  - AI: 30 requests per hour;
  - applications: 10 per hour;
  - messages: 60 per hour and 10 new conversations per hour;
  - marketplace: 20 new listings a day and 50 active;
  - saved jobs: 300; saved searches: 20;
  - feeds: 50; watchlist: 200;
  - crew: 3 firms.
- **Notifications** (websim inbox):
  - messages;
  - application updates and interviews;
  - job matches and digests;
  - recruiter invitations;
  - new listings from people you follow;
  - verification decisions.
- **Email** is sent only for interview invitations with a calendar file and for recruiter invitations, and only when Resend is configured.

---

## Role 3: Firm owner and firm staff

### Who they are and how they get the role

The principals and staff of a land surveying company.

- **Owner, from an existing listing.** Find the firm in the onboarding wizard ("List a company or post a job", `/list`) or from the firm's page, and **claim** it.
- **Owner, from a new listing.** Submit the firm as a new listing for review.
- **Staff.** Accept an invitation from the owner, or request access to a firm that already has an owner.

### Staff roles and capabilities

| Role | What they can do |
|---|---|
| Owner | Everything: profile, history, team, jobs, applicants, leads, reviews, stats, ownership, inquiries, offices, coverage, credentials, job drafts. Only the owner changes the team, approves access, sets quote-request settings and handles ownership and Stripe payouts. |
| Manager | Everything except team and ownership |
| Recruiter (all offices) | Jobs, applicants, job drafts |
| Branch recruiter | Same as recruiter, limited to the offices assigned to them |
| Quote handler | Inquiries (leads, quotes, invoices), optionally limited to chosen offices |
| Moderator | Reviews and profile (no plan or billing access) |
| Draft creator (temporary) | Whoever submitted a new listing that is still under review. Can edit the profile, offices, coverage and credentials, and prepare job drafts. |
| Pending claimant (temporary) | Job drafts only, while the claim is reviewed |

How roles work in practice:

- **Seats.** Each firm has **10 staff seats**. Pending invitations count toward them.
- **Invitations and access requests** offer only manager or recruiter. The owner changes someone's role and offices afterwards. Invitations last 7 days.
- **Office scoping.** Staff limited to offices see only those offices' jobs, applicants and leads.
- **Applicant privacy.** Staff see only applications submitted while they were members of the firm.

### Features

#### Claiming an existing listing

- **What the claimant enters:**
  - required: contact name, licence number, licence state, and a tick confirming they are authorised;
  - optional: role, phone, business email, a note, and a document such as a licence photo (up to 2 MB, visible only to admins).
- **Licence format checks:**
  - Florida expects a Certificate of Authorization "LB" number;
  - Texas expects an 8-digit TBPELS firm registration;
  - other states use a generic format.
- **Business email code** (optional, speeds up review):
  - The address must be the listed email or on the firm's website domain. Free webmail is rejected.
  - A 6-digit code is sent. It expires in 10 minutes and allows 5 attempts, with a 1-minute wait between sends and 10 sends per account per day.
  - This needs Resend to be configured.
- **Evidence for the reviewer.** The server computes signals: email matches the website or listing, phone matches, licence state matches, free-email warning.
- **Admin decision:** approve as owner (the firm becomes "Claimed"), approve and verify the licence (the firm becomes "Verified Business"), or reject with a reason. Competing claims are rejected automatically, and their claimants are told.
- **Fast path** (off by default; an admin setting). It approves a claim automatically only when all of these hold:
  - the business email was verified on the website's domain;
  - the firm is unclaimed;
  - the website came from researched evidence;
  - no other firm shares that domain;
  - there are no competing claims.
- **Withdrawing.** A pending claim can be withdrawn.
- **Firms that already have an owner** can't be claimed. The person can **request access** as manager or recruiter instead.

#### Listing a new firm (onboarding wizard)

- **Steps:** search, then details, then done. The draft is saved to the account and restored after sign-in. Survey Academy can prefill the search; any contact details in that link are ignored.
- **Details asked for:**
  - your role at the firm;
  - services;
  - firm size;
  - states covered statewide;
  - city and state;
  - a licence or registration number;
  - a tick confirming you are authorised.
- **Duplicate check.** The wizard checks by name in the same state. You can still submit with "It's a different firm — submit for review".
- **Limit:** 5 new firms per user per day.
- **What submission creates.** The listing starts hidden ("pending review"), along with a pending claim, the main office, state coverage and a pending credential. A moderator reviews it.
- **While it's under review:**
  - you can edit the profile, offices, coverage and credentials, and prepare job drafts;
  - jobs publish only after approval;
  - a "Before publication" panel shows listing review, ownership review, licence check and coverage.

#### The company workspace (`/org`)

A **firm picker** lists your organisations, pending claims and team invitations. Approved owners and managers see an **activation checklist**: confirm details, choose service areas, confirm project types and availability, and preview the public listing.

The workspace has these tabs. Each one appears only if your role has the matching capability.

- **Home**
  - A getting-started score.
  - Follow-ups due in the next 7 days.
  - The last 30 days against the previous 30: profile views, job views, apply clicks, leads, quotes.
  - "Won through Surveyor Scout": count and value, plus open quote value.
  - Your median first-reply time compared with your state's median.
  - The "Scout race": offers received, claimed, lost (with how fast the winner was), passed and expired.
  - Reviews summary.
  - **Requests outside your coverage.** A demand map of up to 8 counties in your states where requests came in over the last 90 days that you don't cover, each with "Add to coverage".
  - **Alerts card** (per member):
    - alert email, and email alerts for Scout jobs and quote requests;
    - a weekly summary;
    - text alerts;
    - an **automatic first reply** to new quote requests, up to 1,000 characters (owner and manager only).
- **Leads.** Quote requests, quotes and Scout jobs (see below).
- **Jobs & hiring.** Posting, drafts, imports, applicants, job statistics and the relocation default.
- **Talent Desk.** Consent-based discovery of opted-in surveyors, when enabled.
- **Team & crew**
  - Approve access requests, invite or remove members, set roles and offices.
  - Ownership transfer.
  - Crew listings: remove someone, or invite them to a staff seat.
- **Profile**
  - Phone, email, website, services and about (up to 4,000 characters).
  - Approved owners can't rename the firm; only a draft creator or an admin can.
  - Every save keeps a revision, and old revisions can be restored.
  - Changing contact details on a verified firm flags it for admin review.
- **Offices**
  - Up to 25 offices. The first is the main office, which can be changed but not removed.
  - Offices are geocoded, and each has a "Post a job here" shortcut.
- **Coverage**
  - Up to 200 entries, each a state, county, ZIP, or radius of 1–300 miles from an office. Each entry can be tied to an office or limited to one project type.
  - **Preview** shows up to 12 example homeowner searches and how the firm would appear in each.
  - **Copy** copies one office's coverage to another.
  - Saving notifies people who were watching that area.
  - **Availability:** status, lead time (0–365 days), a note, and which project types you're taking. "Not taking new projects" blocks new quote requests and Scout offers.
- **Credentials**
  - Up to 30 firm registrations or individual licences, format-checked by state.
  - Each starts as pending; an admin marks it verified, rejected or expired.
  - The public page shows each credential's evidence level.
- **Reviews**
  - Reply to reviews (one public reply each, up to 2,000 characters).
  - An **embeddable badge**: an image reading "Verified on Surveyor Scout" (claimed or verified firms) or "Listed on Surveyor Scout", with the star average and review count, plus a copyable snippet.
- **Payments.** Stripe payouts, invoices and the calendar feed.
- **Plan.** Free, Pro or Featured, and billing.

#### Leads: quote requests, quotes and Scout jobs

- **Turning quote requests on** (owner only):
  - switch on "Let homeowners send quote requests through Surveyor Scout";
  - choose an **intake owner** (the owner, a manager or a quote handler), who gets requests no single office covers;
  - optionally add an alert email. That email carries only the reference and a link.
- **Pipeline:**
  - Stages are Received, Acknowledged, Needs information, Quote sent, Site visit, Hired (won), Closed (lost). Only allowed moves are possible, and a lost lead can be reopened.
  - "Needs information" requires a message. Every stage change notifies the homeowner.
  - Won leads record a value. Lost leads record a reason: Price, Timing, Went with another firm, No response, Other.
  - Leads can be assigned to any teammate with inquiry access.
  - A private panel holds internal notes, the job value and a follow-up date.
  - Leads can be exported to CSV.
- **Quote builder:**
  - up to 20 line items, with a total above zero;
  - valid for 7, 14, 30 (default), 60 or 90 days;
  - sending a new quote expires the previous one.

  When the client accepts, the lead becomes Won and the team is notified.
- **Review request.** Available once per won lead, and only if the client hasn't already reviewed the firm.
- **Clients list.** Every requester, grouped by email or phone, with request count, wins, won value and last status. It can be searched and exported to CSV.
- **Open jobs (Scout requests):**
  - offers are shown without the customer's contact details;
  - **Claim** (first claim wins and turns the offer into an Acknowledged lead with contact details) or **Pass**;
  - offers expire after 72 hours;
  - only roles with inquiry access can see or act on them.

#### Invoices, deposits and payouts (Stripe Connect)

- **Connect Stripe** (owner only) creates a Stripe Standard account for the firm and opens Stripe's onboarding. The platform must have Stripe configured and Connect turned on.
- **Sending an invoice:**
  - only from a lead whose quote the client **accepted**, and one live invoice per job;
  - an optional deposit (the screen offers none, 25% or 50%);
  - due in up to 90 days (default 14);
  - numbered `INV-YYMMDD-XXXX`.

  The client is notified, and also emailed if Resend is set up.
- **Client payment.** The client pays by card in Stripe Checkout, charged directly on the firm's own Stripe account. The firm is the merchant and pays Stripe's fees. The platform can keep a fee of 0–10%, set by an admin (default 0). Payments are confirmed when the client returns from checkout or when the firm opens its invoices.
- **Other actions.** Firms can mark an invoice paid (fully or in part) for checks, cash or bank transfers. An invoice can be voided only if nothing has been paid.
- **Calendar feed.** A private subscription link with lead follow-ups, interviews and invoice due dates. "Reset link" turns an old link off.

#### Plans and billing

- **What each plan includes:**
  - **Free:** claimed listing, quote requests, lead pipeline, quote builder, review requests, email alerts, weekly summary, and insights.
  - **Pro:** Scout jobs 10 minutes before other firms, and text alerts.
  - **Featured:** the firm leads the Featured strip on the directory and is labelled "Featured". It never changes shortlist rank or search ranking.
- **Prices.** Monthly prices are set by an admin. The code has defaults for when none are set, and only 9 Featured subscriptions can be active across the whole site at once.
- **Paying.** Owners and managers pay through Stripe Checkout, which opens in a new tab. "Manage billing" opens Stripe's customer portal, which must be enabled in Stripe.
- **When plans update.** Plans update when the owner returns from checkout, when the Plan tab is opened, at renewal, or through the optional Stripe webhook. A plan stays live through `past_due` and a 2-day grace period.
- **No Stripe configured.** The Plan tab shows "Join the waiting list" instead.

#### Alerts, texts and the weekly digest

- **In-app notices** go to the websim inbox for new leads, Scout jobs, applicants, reviews and plan events.
- **Email alerts** need Resend.
- **Text alerts:**
  - Pro firms only, and Twilio must be configured;
  - each member confirms their own mobile number with a 6-digit code;
  - texts for Scout jobs and for quote requests can be switched on separately.
- **Weekly summary** ("Your week at <firm>"):
  - at most once every 7 days, and only if something happened;
  - on by default for owners;
  - sent by scheduled maintenance, or more slowly by site visits if there is no scheduler.

#### Jobs and hiring

- **Who can post:** owners, managers, recruiters and branch recruiters. Branch recruiters post for their own offices only.
- **Drafts.** Up to 20 per person per firm. Pending claimants and draft creators can prepare drafts that publish once the firm is approved.
- **The structured job editor:**
  - role family (13 options), seniority and work style;
  - project types, equipment and software;
  - reporting office or work location, and work region (up to 20 states);
  - travel and relocation;
  - pay, hourly or annual, or marked unknown;
  - up to 10 credentials, each marked required at start, preferred, or obtainable after hire.

  Marvin can help write the title and description.
- **Publishing checks:**
  - the firm is approved;
  - a title of at least 4 characters and a description of at least 80;
  - a role family, a work style and a location;
  - pay stated or marked unknown;
  - credentials listed, or "none required" confirmed.

  **Pay transparency:** jobs located in CA, CO, WA, NY, IL, MD, MN, HI, VT, MA, NJ or DC must show a pay range.
- **Job lifecycle.** Publish, pause, resume, renew, fill and close. Each publish or renew adds 30 days, but a job never runs more than 90 days ahead. The owner is reminded before a job expires.
- **Importing a job post.** Paste a link or the text (up to 30 an hour).
  - Jobs from outside feeds can also attach to the firm. The firm's preference decides what happens: go live, stay closed, or "ask me" (the default).
  - "Ask me" jobs wait for approval and close automatically after 7 days.
- **Applicants:**
  - Stages move forward one step at a time: Applied → Screening → Interviewing → Offer → Hired, or to Rejected.
  - Private notes.
  - Bulk stage changes for up to 100 applicants at once.
  - CSV export.
  - Messages and message templates.
  - Interview scheduling, which sends the candidate a calendar file (also emailed if Resend is configured).
- **Job statistics** for 7–90 days: views, apply clicks, applications, how many advanced, and the top traffic source.
- **Relocation default.** None, partial, full, negotiable or per job, with an optional amount and note. Jobs then show whether the firm pays relocation.
- **Find talent** (`/talent`). Surveyors who made themselves visible to employers, with city-level location, distance from your offices, and willingness to relocate. People who blocked the firm are hidden.
- **Talent Desk** (when an admin has enabled discovery for all firms or for a pilot that includes yours; claimed firms only; the owner grants access to managers and recruiters):
  - create up to 50 active hiring needs, from scratch or from a job;
  - see matching opted-in surveyors, showing only the sections each one chose to share;
  - keep a private shortlist with notes;
  - send contact requests: one per person per need, 25 per firm per day, 15 per sender per day.

  The surveyor's name is revealed only if they accept.

#### Trust, disputes, ownership and public profile

- **Verification.** "Get Verified" submits a licence document for an admin to check. Approval gives the firm a "Verified Business" level.
- **Disputes.** Any signed-in user can report a listing's ownership. Admins can dismiss the report, revoke ownership (which removes the owner and all members), or reverse a revocation.
- **Ownership.** The owner can transfer ownership to an active team member, optionally handing over the applications they can see. Or the owner can give up ownership, which makes the firm unclaimed and removes all members. Both require typing the firm's name to confirm.
- **Marvin in owner mode.** On the workspace, Marvin reads the firm's real insights. It drafts lead replies and quotes using "[price]" placeholders instead of inventing prices, and gives expansion advice from uncovered demand. It never sends anything itself.

### Journey: a firm owner from finding the listing to hiring

1. Go to "List a company or post a job" and search for your firm (at least 2 letters).
2. **Claim it** with your licence number and state. For a faster review, verify a business email on your firm's domain and upload a licence photo.
   - If the firm isn't listed, submit it as a new listing.
   - If someone already owns it, request access.
   - While you wait, you can prepare job drafts.
3. After approval, work through the **activation checklist**: confirm details, complete the profile and services, add offices and credentials, and preview the public listing.
4. Set **Coverage**: counties, ZIPs, states or radii per office and per project type. Preview example searches, and set availability and lead time.
5. Optionally invite staff (10 seats), then set their roles and offices.
6. In **Leads → Settings**, turn on quote requests and choose an intake owner. On Home, set alert email, auto-reply and the weekly summary. With Pro and Twilio configured, add text alerts.
7. Receive quote requests and claim Scout "Open jobs" quickly; the first claim wins.
8. Acknowledge, ask for information, or **build a quote**. When the client accepts, the lead is Won.
9. **Connect Stripe** and send an invoice with an optional deposit. The client pays by card to your account, or you mark payments received by hand. Subscribe to the calendar feed.
10. Ask for a review, then reply to it. Embed the review badge on your website.
11. **Post jobs** with the structured editor and move applicants through the stages. Use Find talent or Talent Desk (if enabled), and watch job statistics.
12. Check Home each week for insights, response time, the Scout race and demand outside your coverage, and add coverage where it makes sense.

### Limits and permissions

- **Seats and records:**
  - 10 staff seats;
  - 25 offices;
  - 200 coverage entries;
  - 30 credentials;
  - 20 job drafts per person.
- **Jobs:**
  - 30-day job terms, capped at 90 days ahead;
  - 30 job imports an hour.
- **Quotes and invoices:**
  - 20 quote line items;
  - deposits up to 99% on the server (the screen offers 25% or 50%);
  - invoices due in up to 90 days.
- **Talent Desk:** 50 active needs; 25 contact requests per firm per day and 15 per sender per day.
- **Configuration:**
  - email alerts, claim codes and the interview email need **Resend**;
  - plans need **Stripe**;
  - client card payments need **Stripe Connect**;
  - texts need **Twilio** and the Pro plan;
  - punctual head starts, weekly digests and renewals need the **maintenance scheduler**.

---

## Role 4: Partners: Recruiters and Vendors

### Which partner kinds exist

- **Programs with studios.** There are two: **Recruiter** and **Vendor**.
- **"Pro & Featured" interest list.** A third application type collects firm interest in paid plans. It is not a studio.
- **Affiliates are not a user role.** They are outside job-board publishers that admins connect for job backfill. There is no self-serve sign-up.
- **Educators and state government** have audience landing pages only.

### Applying and approval

- **Where to apply:** `/join/recruiters` and `/join/vendors`.
- **While a program is closed (the default)**, the page says "Coming soon" and offers two options:
  - **"Get notified at launch"**: an email-only waiting list, with no sign-in needed. It tells you your position.
  - **"Apply to join"**: the full application, which needs sign-in so the studio can be attached to your account.
- **Recruiter application fields:**
  - recruiter type: Independent, Agency, In-house at a survey firm, or Staffing firm;
  - years recruiting;
  - roles placed;
  - regions;
  - LinkedIn;
  - about.
- **Vendor application fields:**
  - vendor type: Manufacturer, Authorized dealer, Reseller of used equipment, Software company, or Service provider;
  - what you sell (GNSS, total stations, scanners and LiDAR, drones, software, field supplies, calibration and repair, training);
  - brands;
  - where you ship;
  - about.
- **Duplicates.** Applications are matched by email. An email already tied to another account can't be taken over.
- **Approval.** An admin marks an application contacted, approved or declined.
  - Approving a signed-in application creates the studio.
  - For a recruiter, this also creates a hidden agency company that the recruiter owns.
  - The approval notice goes out in the app, and by email if Resend is configured.
- **Before launch.** Until an admin **opens the program**, studios stay closed: "Your studio opens at launch." When the program opens, every studio owner is notified. Admins can email the waiting list 50 addresses at a time (needs Resend).
- **Older recruiter path.** An older recruiter application route still exists and appears in the admin Review queue. Approving it creates an agency that can post jobs.

### Studio plans

| | Beta (free) | Paid |
|---|---|---|
| Recruiter live jobs | 5 | 50 (Pro) |
| Recruiter first messages and invitations per rolling 7 days | 25 | 200 |
| Vendor live products | 25 | 500 |
| Vendor sponsored products | 0 | 3 (Featured plan only) |

- These are default limits; admins can change them per program.
- **Prices default to zero, which means paid plans are off.** Checkout appears only when Stripe is configured and an admin sets a price. Until then the Plan tab says paid plans aren't on sale and the free beta continues.
- Only the studio owner can upgrade. "Manage billing" opens the Stripe portal.
- Admins can also grant a plan by hand.

### Recruiter Studio

Tabs: Home, Jobs, Matches, Talent, Pipeline, Clients, Messages, Agency, Plan.

- **Home.** Tiles for live jobs against the limit, strong matches, new applicants, people awaiting a reply, and "Interested" answers this week. A "Do next" list suggests actions, such as uncontacted strong matches, new applicants and jobs expiring within 7 days.
- **Jobs:**
  - **Every agency job needs a named client or "confidential client".** A named client already in the directory is linked to that firm; a new one is **added to the directory as an unclaimed firm**. Confidential jobs show "Confidential client" publicly. Every agency job shows the agency's name.
  - The live-job limit is enforced.
  - CSV import of up to 50 rows, all saved as drafts.
  - Actions: duplicate, publish, pause, resume, mark filled.
- **Matches:**
  - **Who can appear:** only surveyors whose résumé is visible and who allow recruiter contact. "Open to work" counts as yes if they never chose. People who blocked the agency are excluded.
  - **Score out of 100:**
    - same role (30 points; a related role 15);
    - years matching the seniority (15);
    - required licences in the right state (15);
    - a preferred licence (7);
    - distance (up to 20);
    - relocation willingness when far away (10, or 14 if the job pays relocation);
    - tools (10);
    - actively seeking (10);
    - a recently updated profile (5).
  - **Bands:** Strong (65 or more), Good (40 or more), otherwise Stretch. A missing required licence always makes it a Stretch.
  - **On each card:** up to 4 reasons and 3 gaps, for example "Licensed in OK, not TX". "Why this match" asks the AI for a two-sentence summary that may use only the facts given.
  - **Card actions:** Invite to apply, Message, Shortlist, Not a fit.
- **Invites and consent:**
  - **Conditions for an invite:**
    - the job is published;
    - the person allows recruiter contact;
    - they haven't blocked the agency;
    - they haven't already been invited to that job;
    - the weekly first-contact limit isn't used up.
  - **What the surveyor receives:** a notice, plus an email if they have one and Resend is configured, saying "Nothing more is shared until you say yes."
  - **Answering Interested** opens a conversation.
- **Pipeline:**
  - **Stages:** Shortlisted, Contacted, Interested, Submitted to client, Interview, Offer, Placed or Not placed. Applicants to the agency's jobs appear automatically.
  - **Consent gate:** moving someone to Interview, Offer or Placed requires that they applied or said Interested.
  - **Tools on each card:**
    - interview scheduling, with calendar files for both sides;
    - private notes.
  - **Placed:** marking someone Placed notifies them and lets them review the agency.
- **Clients.** Up to 300 client firms, matched to the directory where possible, with job and placement counts.
- **Talent.** A link to Find talent, plus up to 10 saved searches with a weekly "new surveyors match" alert.
- **Agency.** The public profile and team, with invitations by username.
- **Public page** (`/recruiters/<slug>`): profile, a "Verified recruiter" label, regions, placements, live jobs and reviews. **Only surveyors this agency marked Placed can review it**, once each.

### Vendor Studio

Tabs: Home, Products, Storefront, Inquiries, Promotions, Insights, Team, Plan.

- **Home.** Tiles for live products against the limit, new inquiries, views this week and store clicks. A "Do next" list suggests actions.
- **Products:**
  - **Fields:**
    - product or service;
    - title, category, condition (New, Used, Refurbished, Rental), brand and model;
    - price, or "Call for price" / "Request a quote";
    - stock, warranty, ships to;
    - buy link and spec sheet link;
    - SKU and status;
    - up to 10 photos.
  - Vendor products don't expire.
  - The live limit is enforced.
- **CSV import:**
  - Up to 200 rows; common column names are recognised.
  - A row whose **SKU** matches an existing product updates it.
  - New rows go live until the limit is reached; the rest become drafts.
- **Product feed.** A CSV, RSS, Atom or Google Merchant feed link. It refreshes at most once a day, only when someone opens Products, or on "Refresh now".
- **Storefront:**
  - profile, vendor type, categories and brands;
  - up to 10 locations, used by the Marketplace "Near me" option;
  - "Verified vendor" and "Authorized dealer" badges, which **only admins set**.
- **Inquiries:**
  - **On a product page,** buyers can use three buttons:
    - Buy, a tracked link to the vendor's store;
    - Request a quote;
    - Ask the vendor.

    Each needs sign-in.
  - **How they arrive:** each inquiry becomes an inbox conversation, and teammates are notified.
  - **Stages:** New, Replied, Quoted, Won, Lost.
- **Promotions:**
  - **Deals:** a label and an end date. A deal shows only until it ends.
  - **Sponsored products** need the Featured plan (3 slots by default). They are pinned to the top of their marketplace category with a "Sponsored" label.
  - **Event booths:** up to 20, shown on event pages as "Visit <vendor> at booth N".
- **Insights.**
  - Per product, last 7 days: views, store clicks, inquiries and saves.
  - Inquiries by state over the last 90 days.
- **Team.** The owner plus up to 3 teammates.
- **Public storefront** (`/vendors/<slug>`).
- **Suspension (admin).** Hides the vendor's products everywhere, drops sponsorship, and returns 404 for the storefront.

### Partner journeys

**Recruiter**

1. Visit `/join/recruiters`. Join the waiting list, or sign in and apply.
2. An admin approves. When the program opens, you're notified.
3. In Jobs, post a job for a named or confidential client, or import a CSV of drafts, then publish.
4. Review Matches with their reasons and gaps, then invite people to apply.
5. When someone answers Interested, a conversation opens.
6. Move them through the Pipeline: submitted to client, interview with calendar files, offer, placed. The placed surveyor can then review you.
7. Add clients and saved searches. Upgrade when paid plans are on sale.

**Vendor**

1. Visit `/join/vendors`, apply, and wait for approval and launch.
2. Fill in the Storefront and send proof to get badges.
3. Add products by hand, by CSV (SKU updates existing products) or from a feed.
4. Answer inquiries in the inbox and track their stages.
5. Add deals and booths. Sponsor products on the Featured plan.
6. Review Insights.

---

## Role 5: Mentors and students

There is no separate mentor or student account type.

- **Mentoring.** Any signed-in member can create a mentor profile under Mentorship and turn it off later. Anyone can browse mentors.
- **Asking for mentorship.** A signed-in member can message an active mentor; "Ask for mentorship" opens a message with that topic.
- **Students.** At sign-up, students pick the "student/new" career level. They use the same résumé builder (starting from sample templates), jobs board, PDH tracker and Marvin as any member.
- **Educators portal.** The page at `/for/educators` points students to mentors, the résumé builder and entry-level field jobs.
- **Survey Academy.** It is an external education site linked from the app. Marvin can quote and link Academy lectures, and the Academy can prefill the firm onboarding search.

---

## Role 6: Site admin and project owner

### Who they are

- **Admins.** Any signed-in user with a websim project role on this project, or the project owner, or one of a short fixed list of user accounts in the code. Admin status is decided by **user ID and project role, never by username**.
- **Owner-only actions.** Some actions are restricted to the **project owner**:
  - saving API keys;
  - updating the AI instructions;
  - connecting GitHub (the exact project owner only).
- **Collaborators** with an admin role can view the admin screens and moderate.
- **"View as"** lets an admin preview the interface as Public, Land Surveyor, Job Seeker, Company Owner, Recruiter or Vendor. It is purely visual.

### Admin dashboard tabs (`/admin`)

Sidebar badges count waiting items: claims, verifications and recruiter applications; held or reported reviews; job import matches; and reported listings.

1. **Review queue**
   - **Firm claims:** contact details, licence, a "look up" link for the state board, the uploaded document, evidence signals, and whether the business email was verified.
   - **Actions:** reject with a reason, approve owner, or approve and verify the licence.
   - **Also here:** personal licence checks (verify or reject) and older-path recruiter applications.
2. **Organizations**
   - **New listings:** with likely duplicates to merge. Approve (the submitter becomes owner) or reject.
   - **Competing claims.**
   - **Credentials to check:** mark Valid, Expired or Not found.
   - **Failed deliveries:** quote-request notifications that failed, showing only the reference and error, with Retry.
   - **Operator tools:**
     - disputes (dismiss, revoke or reinstate ownership);
     - stale contact flags;
     - duplicate office merges;
     - reversible company merges;
     - the fallback search radius;
     - 90-day demand by county and project.
   - **Organization migration re-run:** additive only.
3. **Reviews.** Held, reported and published reviews. Approve and publish, keep (clear reports), or remove. Removed reviews can be restored from the Activity log.
4. **Firms**
   - **Owner health:** Owner Hub use, leads waiting over 24 hours, median reply time, Scout requests by state, unclaimed share.
   - **Firm list:** search, history and team, "review changed contact", feature for 30 days, remove badge (owner notified; undoable), and remove firm (cannot be undone).
5. **Users.** Search members and filter (licence check waiting, verified, featured, firm owners, reviewers). Actions: feature, verify, remove badge, remove a review, remove user. The profile and reviews can be restored afterwards, but uploaded files can't.
6. **Pilot.** The "Land Surveyors United pilot" health view: supply, search demand, quotes, applications, and ZIP searches with no coverage. **Release gates** must pass before pilot features publish:
   - a job source with recorded listing permission;
   - a published public role;
   - an authorized LSU jobs feed;
   - firms with stated coverage;
   - firms with quote requests on;
   - a delivered notification;
   - the scheduler key set;
   - email delivery (optional).
7. **Role review.** Imported job roles held back from public view, with reason codes: source permission unknown, ambiguous apply link, possible duplicate, operator hold, employer not named, no location.
   - **A role publishes only when:**
     - its source allows listing;
     - it was confirmed live in the last 7 days;
     - the employer and location are named;
     - the apply link works.
   - **Decisions:** Publish, Hold, Merge or Close, individually or in bulk. Every decision can be reversed.
   - **Also here:** record a source's listing permission, and check links.
8. **Job imports**
   - Load job feeds from a bundled list and switch each one on or off.
   - **Preview & import** shows exactly what would be added before anything changes. Each employer is matched to an existing firm or added.
   - Import from individual job links, 10 at a time.
   - **Settings:** include GIS/LiDAR, include civil engineering, include government employers, and automatic refresh about every 6 hours.
   - **Undo** removes what an import added, except anything since claimed, edited, applied to or reviewed.
   - **Source health** per feed.
9. **Affiliate connections**
   - **Providers:** 18 job-board publisher slots (for example Jooble, Talent.com, Adzuna, Appcast). Each starts unconfigured and unpublished.
   - **Per provider:** credentials stored only on the server; then test; then a private preview; then a review queue; then publish live; plus pause or disconnect.
   - **Fetch safety:** HTTPS to verified hosts only, redirects re-checked, an 8-second timeout, a 3 MB cap, and private addresses refused.
   - **Public backfill:** fills searches with fewer than 10 direct jobs, up to 10 partner listings per page, each with a commission disclosure. Direct postings win over duplicates.
   - **Performance reports:** Surveyor Scout's own impressions and clicks, and revenue reported by the providers, kept in separate columns.
10. **Job matching**
    - **Switches:** seeker recommendations, match notifications, digests, AI-assisted criteria extraction (only where the source allows it), and Talent Desk scope (pilot firms or all verified firms).
    - **Pipeline stats.**
    - **Recompute and replay:** bounded and idempotent.
    - **Source permissions:** pausing a source removes its matches at once.
    - **Review queue** for vacancies that couldn't be read.
    - **Rules:** versioned thresholds with roll back.
    - **Dry run:** test one vacancy against pasted profiles. Nothing is stored or sent.
11. **Member seed.**
    - **Upload:** a member export (CSV or JSON). Only company, location, website, services and visibility columns are read.
    - **Preview:** rows are grouped into new firms, existing firms, outside the US, and needs review.
    - **Add and undo:** firms are added in chunks, and the import can be undone.
12. **Directory import.** See the next section.
13. **Usage.** Activity over the last 7 and 30 days.
14. **Activity log.** Every admin action, with Undo where the change can be reversed.
15. **Errors.** Browser errors from visitors: the newest 500 are kept, at most 20 an hour per visitor, with duplicates counted together.
16. **Marketplace.**
    - **eBay keys:** used to fetch full item descriptions.
    - **eBay Partner Network campaign ID.**
    - **Feed health:** for marketplace sources and the site's published feeds.
17. **Member listings.** Reported listings first, with Remove, Restore and Dismiss.
18. **Recruiters & vendors.**
    - **Applications and waiting lists:** Recruiters, Vendors, and Pro & Featured.
    - **Program controls:** Open or close a program, preview a studio, and "Email the next 50" from the waiting list.
    - **Limits and prices:** prices are in cents per month, and 0 means off.
    - **Partners list:** open a studio, grant a plan, set the Verified or Dealer badge, suspend or reactivate.
19. **Tools.**
    - **Embedding:** other Websim projects become tools at `/tool/<slug>`. Each is drafted first, then published.
    - **Display roles:** full-width project, landing page with a lead form, or "gateway to the app", which hands the visitor to the directory filtered to their area.
    - **Version pin and resync:** each tool is pinned to a version. With auto-update on, the pin moves only when the new version still has its entry page. Old versions are kept for one-click rollback. Scheduled maintenance resyncs each tool at most every 6 hours.
    - **Master switch:** hides every public tool and landing page.
    - **Leads list:** leads from signed-in visitors become find-me requests.
20. **Landing pages.**
    - **Generator.** Choose:
      - a purpose: property-owner topics, firm pages, job-seeker pages, vendor pages, or recruiter onboarding;
      - a layout and a look;
      - one place, or up to 50 at once;
      - a reviewer name;
      - notes for the AI.
    - **AI team.** A team of AI roles runs in the admin's browser and saves drafts: researcher (facts from the site's own data only), intent mapper, strategist, copywriter, local SEO, fact checker, uniqueness checker and editor.
    - **Content rules:**
      - invented numbers, prices and guarantees are removed;
      - only property-owner pages get the quote form;
      - price ranges need 5 quotes from 3 firms;
      - no legal advice;
      - no claim of endorsement by Land Surveyors United.
    - **Publish gate** (re-checked on the server): headline, meta description, 4 local facts, a fact check, uniqueness and a reviewer.
    - **Limits and history:** 20 new pages per rolling 7 days (edits to live pages don't count), and 30 saved versions per page.
    - **"What to build next":** ranks gaps from 90 days of demand, open jobs and existing pages.
21. **Marvin.**
    - **Knowledge base:** add links or text that Marvin and Survey Academy can search.
    - **Academy sync.**
    - **Feedback review.**
    - **"What would Marvin read?" test.**
    - **"Update AI instructions from project file"** (owner only): loads all 9 long instruction texts into the database. These are the system prompts for Marvin, travel, and the directory AI checks.
22. **API keys.** Admins can view; only the owner can save.
    - **Resend:** API key and sender, with a test email.
    - **Scheduled maintenance:** the scheduler secret, and "Run maintenance now".
    - **Google Maps** browser key.
    - **Corner button:** the Websim button, hidden, or a "Passport" link.
    - **AI provider:** built-in, or Anthropic, OpenAI or Google Gemini with a model and key, plus a Test button.
    - **Stripe:** secret key, webhook secret, Pro and Featured prices, and the platform fee (0–10%).
    - **Twilio:** account details and sending number, with a test text.
    - **Public profile domain:** shows how many firm profiles qualify for indexing and what the rest are missing.
23. **GitHub.** Owner-only connection, with a token that is never sent to the browser. Push each Websim version with a tag. Conflicts go to a review branch. It never force-pushes.

### The directory import pipeline

This is how admins build each state's directory and shortlist from researched data. The sections are Batches, State rules, Rechecks, Shortlists, Suggestions and Setting.

1. **Workbook.** Download an Excel template, research the firms, and upload it. The upload converts to the import format. Cells Excel turned into numbers or dates are recovered where possible and flagged otherwise. Problems are reported by tab, row and column.
2. **Check.** The import validator rejects app-owned fields, broken references and unsafe evidence, and computes each firm's score.
   - It runs in the admin's browser (`src/utils/dirImportContract.js`), not on the server, to save server space. Staging runs it again before sending.
   - The server only re-checks the outline (batch key, 1–150 firms, known fields, unique firm keys, names, lists). A batch sent around the panel skips the full check.
   - A file can hold up to 3,000 firms. Over 150, it is checked whole, then staged as numbered batches of up to 150 (`wave-1.p1of3`, `wave-1.p2of3`, …), each planned and committed on its own. If staging stops partway, staging the same file again reuses the parts already saved.
3. **Stage.** The batch is saved **without changing any firm**.
   - Staging is repeat-safe.
   - An option, **"List these firms publicly as unclaimed"**, is ticked by default in the panel. When it's off, firms stay hidden unless they have a shortlist placement.
4. **Plan.** Each firm gets an action (create, update, review or rejected) with a field-by-field diff.
   - **Placements need a configured state source register and matching status wording**, for example how "Delinquent" maps in that state's register.
5. **Match rows.**
   - **Existing firms:** a person must confirm whether a row is a firm that is already listed.
   - **Owners' edits are protected:** imported values that would overwrite a firm's own edits are kept as **suggestions** instead.
6. **AI listing check** (optional and advisory only):
   - The server fetches each firm's website and computes signals (name, phone, email, city, surveying terms, redirects).
   - The AI rates each firm verified, check, mismatch or closed. It runs 3 firms per call.
   - It **never edits a firm, plan or claim**.
7. **Approve, then Commit** in chunks. A per-state table flags shortfalls where a state has fewer than 10 firms selected.
8. **Undo:**
   - restores what each firm had before;
   - keeps later edits;
   - **hides, never deletes,** firms the import created;
   - leaves a firm listed if someone has claimed it since.
9. **Other guarantees** (from the tests):
   - re-importing a firm keeps one profile, its link, favourites and linked records;
   - a private street address never reaches public responses, and map pins are generalized;
   - rank slots are unique;
   - a confirmed lapse removes a firm and an alternate is promoted.

**State rules**

- **Fields per state:**
  - regulator;
  - rules URL;
  - firm lookup URL;
  - individual licence lookup URL;
  - organisation and business registries;
  - notes;
  - recheck interval (14–365 days).
- **Status map:** the regulator's wording mapped to active, restricted, expired, inactive, suspended, revoked, filed or unknown.
- **AI help** (never saves anything by itself):
  - **Draft with AI** reads up to 4 pages (plus up to 3 same-site links that look like rule pages) or pasted text. Every proposed field must come with an exact quote from a page it read, or a link that appeared there; anything else is rejected with a reason. A draft fills only blank fields.
  - **Re-check with AI** compares a saved rule with the current pages and reports ok, changed, moved or unreadable. Page fingerprints are stored so changes are detected. One button re-checks every rule that is due.
  - **Map new status wording** suggests mappings for unmapped wording found on imported credentials.

**Rechecks, shortlists, suggestions and setting**

- **Rechecks:** credentials that are due. Record the status exactly as the source shows it, with the mapped status and expiry, or "Source unavailable".
- **Shortlists:** ranks 1–10 per state and edition. Promote alternates into open ranks.
- **Suggestions:** accept or dismiss imported values that were held back.
- **Setting:** the claim fast path, off by default.

### Scheduled maintenance

The backend has no built-in scheduler.

- **How it runs.** A separate worker (`ops/maintenance-worker.js`, deployed with Wrangler), or any scheduler, calls the maintenance endpoint about every 5 minutes with a secret key. Admins can also press "Run maintenance now".
- **What each pass does** (a bounded amount of each):
  - job refresh and reconcile;
  - link checks;
  - closing off-topic roles;
  - feed refresh;
  - owner digests;
  - Scout head-start releases;
  - plan renewals;
  - recruiter saved-search alerts;
  - affiliate expiry;
  - matching reconciliation;
  - tool resync.
- **Without a scheduler,** page visits still move some of this along slowly.

### Admin journeys

**First-time setup (project owner)**

1. Sign in as the project owner.
2. Marvin tab → "Update AI instructions from project file". Confirm that nothing is missing.
3. API keys:
   - Resend (send a test email);
   - Google Maps key, restricted to the site's domains;
   - AI provider (test it);
   - Stripe: key, webhook, prices and platform fee;
   - optionally Twilio;
   - the public profile domain, once the Vercel site is deployed.
4. Generate a scheduler secret, save it, deploy the maintenance worker, and test "Run maintenance now".
5. Work through the Pilot release gates.

**Importing a state**

1. In State rules, draft the state's rule with AI, check every quote, fill the status map, and save.
2. Download the template, research, upload, Check, then Stage.
3. Plan the batch, fix rejected rows, and resolve matches with existing firms.
4. Optionally run the AI listing check and look at what it flags.
5. Approve and Commit. Check for shortfalls, and Undo if needed.
6. Later: rechecks, promoting alternates, and reviewing suggestions.

**Daily moderation**

- Review queue: claims and licence checks.
- Organizations: new listings, competing claims, credentials, failed deliveries.
- Held or reported reviews, and reported listings.
- Role review for imported jobs.
- The Activity log to undo mistakes.

**Growth work**

- Generate and publish landing pages (20 a week).
- Add and publish tools.
- Connect affiliate providers.
- Open the partner programs, set prices, and email the waiting lists.

---

## Cross-cutting topics

### AI features and their safeguards

- **Where AI is used:**
  - Marvin;
  - Boundary AI;
  - résumé import, bullets, tailoring and cover letters;
  - travel Ask;
  - the jobs natural-language filter;
  - recruiter "Why this match";
  - the directory AI listing check;
  - state rule draft, re-check and status mapping;
  - optional job criteria extraction;
  - landing page generation;
  - landing page "what to build next" explanations.
- **Provider.** The default is the platform's built-in AI. The owner can switch to Anthropic, OpenAI or Google Gemini with their own key.
- **Allowances:**
  - guests get 3 Marvin questions per day;
  - members get 30 AI requests per hour, shared across features;
  - Boundary AI is separate, at 15 per hour.
- **Safeguards in the code:**
  - **What AI can and can't do on its own:**
    - Marvin's action cards never run without a tap, and Marvin never sends messages.
    - Marvin isn't given users' contact details.
    - Calculations are done in the browser, not by the AI.
  - **Invented numbers and claims are removed:**
    - Owner-mode quote drafts use "[price]" placeholders.
    - Travel answers never include prices.
    - Landing pages strip invented numbers, prices and guarantees, and must pass a fact check, a uniqueness check and a named reviewer.
  - **Directory AI is advisory or quote-backed:**
    - The AI listing check is advisory and never edits records.
    - State rule drafts need exact quotes from the pages read and never save automatically.
  - **Job matching:**
    - AI criteria extraction runs only where a source allows external AI. Each extracted field needs an exact quote, and proposals go to review.
    - Seeker matching never uses names, photos, age or education dates.
  - **Résumé tailoring** lists missing requirements with the warning "Add them only if you have them".
  - **Boundary AI** ends with a "not legal advice" line.

### Notifications, email and SMS

- **In-app (websim inbox).**
  - The main channel for everyone: requests, claims, quotes, invoices, messages, applications, interviews, job alerts, recruiter invitations, listings from followed members, reviews and plan events.
  - Members opt in with the notifications toggle.
  - Deliveries go through an outbox with retries (up to 5 attempts). Pending notices are cancelled when consent is withdrawn or the job closes.
- **Email (Resend), only when the owner has configured it:**
  - claim verification codes;
  - homeowner request receipts;
  - firm alert emails and the weekly summary;
  - invoices;
  - interview invitations with a calendar attachment;
  - recruiter invitations;
  - partner approvals and the waiting list.

  There are no job-alert emails for seekers.
- **SMS (Twilio).** Only for Pro firms, only when configured, and each number is confirmed with a code.
- **Push notifications** are not implemented; the code notes the server has no keys for them.
- **Calendar feeds.** Private `.ics` subscription links for interviews, lead follow-ups and invoice due dates, which can be reset.

### Payments

- **Firm plans (Pro, Featured).** Stripe Checkout monthly subscriptions, with the Stripe customer portal for billing. Without Stripe, the Plan tab offers a waiting list.
- **Studio plans (recruiters, vendors).** Also Stripe subscriptions, but off until an admin sets a price above zero.
- **Client invoices.** Paid by card directly to the firm's own Stripe account (Stripe Connect Standard). The firm is the merchant, and the platform's fee is 0–10% (default 0). Firms can also record payments by check, cash or transfer.
- **Marketplace.** Payments are not handled on the site. Buyers contact sellers, or follow a vendor's buy link.
- **Affiliate jobs** may earn the site a commission, and are labelled as such.

### Data sources and imports

- **Firms come from:**
  - admin directory imports (researched workbooks);
  - member seed imports;
  - self-submitted listings;
  - employers named in imported or posted jobs (these stay unindexed until a member confirms services and an office).
- **Jobs come from:**
  - firm and agency posts;
  - admin-managed job feed imports and link imports (held in Role review until they pass publication rules);
  - optional affiliate backfill.
- **Events** come from a spreadsheet feed and a built-in 2027 event list.
- **Marketplace items** come from eBay and web feeds, member listings and vendor products.
- **Geography** comes from public geocoders and OpenStreetMap tiles, with no keys needed. A Google Maps key is used by some job maps.

### Trust and verification

- **Firms:**
  - Listings show "Managed by company" when claimed. Claims are reviewed by admins, using evidence signals and optional business-email codes.
  - Verification levels go Unverified → Claimed → Verified Business.
  - Credentials have explicit check statuses, dates and source links, and a check older than 365 days is labelled as such.
  - Firm pages keep "who manages the listing" separate from licence evidence.
  - Contact changes on verified firms are flagged for review.
  - Ownership disputes can be reported, and admins can revoke or reinstate ownership.
- **Individuals.** Licences are verified by hand by admins.
- **Partners.** The vendor "Verified" and "Authorized dealer" badges are set only by admins.
- **Shortlists.** Rankings follow a published method, and payment never affects them.
- **Reviews.**
  - Spam checks.
  - Reporting.
  - "Verified client" labels for reviewers with a won job.
  - Recruiter reviews only from people the agency placed.
- **The embeddable firm badge** reflects claimed or verified status.

### Privacy

- **Property owners:**
  - Street addresses typed into search are never used or stored.
  - In quote requests the street address is opt-in.
  - In Scout requests the street address and contact details go only to the firm that claims it.
  - Quote requests are visible only to the firm's quote staff; Surveyor Scout staff see only the reference and delivery status.
  - Failed-delivery screens never show homeowner details.
- **Job seekers:**
  - Preferences, saved jobs and match scores are private.
  - Discovery by employers is opt-in, section by section, and uses an alias.
  - Contact requests reveal the seeker's name only when they accept.
  - Blocking hides the seeker from that firm or agency.
  - Recruiters can't advance anyone in their pipeline who hasn't applied or said Interested.
  - Résumé sections each have Public, Employers or Private visibility; contact details are never public.
- **Firms:**
  - Public profiles exclude email and private fields.
  - Unconfirmed office streets and ZIPs are hidden, and map pins can be generalized.
- **Marvin** is not given users' contact details. Guest chats stay in the browser.
- **Uploaded documents** (licence photos, verification documents) are visible only to admins.

### Mobile and installable app (PWA)

- **Installable.** The site has a web app manifest (standalone display, icons) and shows "Install app" in the account menu when the browser offers it. No service worker was found in the code.
- **Phone layouts.** These are tested for no sideways scrolling. On the home page, the search and globe fit on the first screen.
- **Offline behaviour.**
  - An offline banner reads "You are offline. Viewing cached data."
  - The directory can show firms cached on the device.
  - Contact messages and job applications made while offline are queued and sent later.
- **Tools on phones** open full screen from a launcher card.
- **Maps** can be hidden entirely with "List only".

### Search engine pages (SEO)

The crawlable public site at www.surveyorscout.com is served by Vercel middleware, which renders plain HTML from the backend's public data. It includes:

- **Landing pages:** `/survey`, `/survey/<state>` and `/survey/<state>/<slug>` (only pages admins have published).
- **Firm profiles:** `/surveyor/<slug>`, indexed only when complete, and a by-state list at `/surveyors`.
- **Job pages:** `/jobs/<slug>`, with Google JobPosting data. Imported jobs are not indexed, and closed jobs return "gone".
- **Job feed:** `/jobs.xml`, an aggregator feed listing only jobs posted on the site.
- **Site files:** `/sitemap.xml`, `/robots.txt` (AI crawlers allowed, the API disallowed) and `/llms.txt`.
- **Redirects and hosts:** old slugs and wrong states redirect permanently. Preview deployments are never indexed.
- **Caching:** pages are cached for 15 minutes.
- **Master switch:** an admin can empty the public landing site.

### Deployment architecture (high level)

- **Frontend.** A React/TypeScript single-page app. On websim it is served as-is. On Vercel it is bundled at build time, Tailwind is compiled, and libraries load from a CDN.
- **Backend.** One `server.js` file on websim. It uses websim's SQLite-style database, built-in AI and notifications, and trusted identity headers. It must stay under 1,000,000 bytes, so code comments live in `ops/SERVER-NOTES.md` and long AI instructions live in the database.
- **Vercel** proxies `/api/*` to the websim backend and serves the crawlable pages.
- **The maintenance worker** is a separate scheduled service, set up by the operator.
- **Outside services:** Stripe, Resend, Twilio, an optional external AI provider, eBay and job-board publishers. Each is optional and configured by the owner.

---

## Frequently asked questions

**What is Surveyor Scout?**
A website that helps property owners find licensed land surveyors by where the property is, and helps surveyors find jobs, build résumés, track continuing education and connect with the profession. Firms manage their listing, leads, quotes, invoices and hiring there. Recruiters and vendors have their own studios.

**Do I need an account to find a surveyor?**
No. Searching, browsing firm pages, State Shortlists and reviews, and using the contact form for claimed firms all work without an account. Sending a quote request or a "find me a surveyor" request, watching an area and tracking requests need a free websim sign-in.

**How does the search decide which firms to show first?**
By the areas firms say they serve (ZIP, county, radius or state), not by how close their office is. Firms that declared coverage of your property come first, ranked by fit with your project type, then by how specific their coverage is, then by licence check, availability and distance. Paid plans and shortlist rank don't change this order.

**Is my street address shared?**
Not from search: addresses typed into search are not used or stored. In a quote request you choose whether to share it. In a find-me request only the firm that claims it sees it.

**What's the difference between "Request a quote" and "Let Surveyor Scout find one"?**
A quote request goes to one firm. A find-me request goes to up to 8 nearby eligible firms. The first to claim it gets your contact details, and it closes after 72 hours if nobody claims it.

**What does "License checked" mean on a firm?**
An admin recorded a check of that credential with the state board within the last 365 days. Other statuses include "Last check is over a year old", "License expired", "Not yet checked" and "Could not be confirmed". "Managed by company" only means the listing has been claimed; it says nothing about licensing.

**What is a State Shortlist, and can firms pay to be on it?**
A curated list of up to 10 firms per state, chosen by a published 100-point method with credential verification. Reviews, advertising, payment and claiming never affect the score.

**How do I pay a surveyor through the site?**
If the firm has connected Stripe, you can pay its invoice by card. The money goes to the firm's own Stripe account; a deposit, if any, is due first. Otherwise you pay the firm directly.

**How do I claim my firm's listing?**
Sign in, find the firm under "List a company or post a job" or on its page, and submit a claim with your licence number and state. Optionally verify a business email on your firm's domain and upload a licence photo. An admin reviews it. If the admin has enabled the fast path, a matching verified company mailbox can approve it automatically.

**My firm isn't listed. What do I do?**
Submit it through the onboarding wizard. It is created hidden for review, and you can prepare your profile, offices, coverage and job drafts while you wait. There is a limit of 5 new firms per user per day.

**How many people can I add to my firm?**
Ten staff seats. Roles are manager, recruiter, branch recruiter, quote handler and moderator. Crew members (surveyors who list your firm as their workplace) don't use seats.

**What do the Pro and Featured plans do?**
Pro gives your firm a 10-minute head start on "find me a surveyor" jobs, plus text alerts. Featured puts your firm in the Featured strip on the directory. Neither changes search ranking or shortlist rank. Prices are set by the site admin, and plans need Stripe to be configured.

**Why don't I see "Request a quote" on a firm?**
The firm hasn't turned quote requests on and named an intake person, or it is "Not taking new projects". You'll see its phone and website instead.

**How do job alerts work, and will I get emails?**
Save a search with an alert, or set preferences and turn on notifications. Alerts arrive in your websim inbox right away, as a daily or weekly digest, or in-app only. There are no job-alert emails.

**Can employers see my résumé or my job search?**
Your preferences, saved jobs and match scores are always private. Each résumé section can be Public, Employers or Private, and contact details are never public. Employer discovery is opt-in, section by section, under an alias. Your name is shared only if you accept a contact request.

**How do recruiters contact me?**
Only if you allow recruiter contact (this defaults to your "Open to work" setting). You'll get an invitation you can answer Interested or Not interested, and you can block or report an agency.

**What can Marvin do?**
Answer surveying, career and site questions using live site data, Survey Academy lectures and an admin knowledge base. Run surveying calculations (inverse, traverse, curves, area, unit conversion) in your browser. Read a photo of a plat or field notes. Draft résumé and job text from templates. Offer one-tap actions such as starting a survey request. Guests get 3 questions a day; members get 30 AI requests an hour.

**Is Boundary AI legal advice?**
No. It writes a structured analysis of a described boundary dispute and ends with a note to consult a licensed surveyor and an attorney. Members get 15 analyses an hour.

**Does PinProof send my survey request to surveyors?**
Yes, if you leave "Send this request to licensed surveying firms near this address" ticked. The request goes to nearby firms as a find-me request (with your name, contact details and project description), and a copy stays in your PinProof workspace. Untick it to only save the request to your workspace.

**How do I track my PDH hours?**
Open the PDH tracker, add your licences with their cycle dates and required hours, and log courses by category. It is self-reported and doesn't check board rules or send reminders.

**How do I become a recruiter or vendor partner?**
Apply at `/join/recruiters` or `/join/vendors` while signed in, or join the waiting list with just an email. An admin approves applications, and studios open when the program launches. Free beta plans have limits (for example 5 live jobs for recruiters, 25 live products for vendors). Paid plans are off until an admin sets prices.

**Can I sell used survey equipment?**
Yes, if you're signed in. List items with photos, choose whether everyone or only followers can see them, and buyers message you. Listings last 60 days. The site doesn't process marketplace payments.

**Does it work on my phone? Can I install it?**
Yes. Layouts are designed for phones, and the site can be installed as an app when your browser offers it. Some data is available offline, and messages and applications made offline are sent when you reconnect.

**Why can't I sign in on www.surveyorscout.com?**
The public Vercel domain proxies data from the websim backend, but websim sessions don't travel through it, so everyone there is treated as signed out. Signing in, posting, claiming, applying and admin work on the websim-hosted site. Pressing "Continue to sign in" there takes you to it.

**Who are the admins, and what can they do?**
Project collaborators with a websim project role, and the project owner. They review claims and new listings, moderate reviews and listings, run the directory import pipeline and state licensing rules, manage job imports and matching, configure partners, landing pages and tools, and read error reports. Only the owner can change API keys and the AI instructions.

**What needs to be configured before everything works?**
- Resend, for email.
- Stripe, for plans; Stripe Connect, for client card payments.
- Twilio, for texts.
- A scheduler, for timely head starts, digests and renewals.
- The AI instructions loaded from the project file.
- Optionally, an external AI provider and a Google Maps key.
- Admin flags, to turn on Job Matches, notifications and Talent Desk discovery.
- Published affiliate providers and tools, for job backfill and tool buttons.
- An open partner program, for studios.
