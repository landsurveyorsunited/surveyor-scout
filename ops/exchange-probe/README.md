# A to Zenith Exchange: phase 0 connection check

These four files are the starting point of the separate **Zenith Exchange** Websim project. They are not part of
Surveyor Scout's site: Websim only runs the root `server.js`, and the Vercel build skips `ops/`.

They check, for a signed-in person:
1. which account the exchange page sees (`websim.getUser()`),
2. which account the exchange server sees (identity headers),
3. whether the page is open on its own or embedded (Surveyor Scout → Admin → Tools),
4. whether Surveyor Scout's `GET /api/exchange/link` recognizes the same account and returns their firms and studios.

Setup: the same `EXCHANGE_LINK_SECRET` (a random string of 40+ characters) in **both** projects' Settings → Secrets.
Copy the four files to the new project's root unchanged. Phase 1 replaces them.
