# A to Zenith Equipment Exchange service

Surveyor Scout's `server.js` is at its size limit, so the exchange's records and rules run in a separate Websim
project. Surveyor Scout stays the only thing people see: its `/api/zenith` route signs the request with the
signed-in member's id, admin flag and the companies they own or manage, and forwards it here. In-app notifications
and email go out through Surveyor Scout's existing outbox.

## Connect it (one time)

1. Create a new Websim project named **Zenith Exchange**.
2. Copy `ops/zenith-exchange/server.js` to that project's root as `server.js`. Add any small `index.html` (it is never shown to members).
3. Make a random secret of 40+ characters. Add it as `EXCHANGE_LINK_SECRET` in **both** projects' Settings → Secrets.
4. In Surveyor Scout's Settings → Secrets, add `ZENITH_EXCHANGE_PROJECT` = the new project's 20-character id.
5. Open Surveyor Scout → Admin → Equipment Exchange → Policy and publish the pilot policy. Reviews cannot start before that.

Tables are created on first use (`CREATE TABLE IF NOT EXISTS`, additive only). The live exchange starts empty.
Tests: `node --test tests/zenith-exchange.test.mjs` (in-memory databases only).
