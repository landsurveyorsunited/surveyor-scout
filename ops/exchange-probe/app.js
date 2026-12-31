// Connection check for the A to Zenith Equipment Exchange (phase 0). Replaced by the exchange itself in phase 1.
const set = (k, ok, text) => { const li = document.querySelector(`[data-k="${k}"]`); li.className = ok ? 'ok' : 'bad'; li.querySelector('span').textContent = text; };
const json = async (path) => { const r = await fetch(path, { cache: 'no-store' }); return { status: r.status, body: await r.json().catch(() => ({})) }; };

let embedded = false;
try { embedded = window.top !== window.self && !/(^|\.)websim\.com$/.test(new URL(document.referrer || 'https://x.invalid').hostname); } catch { embedded = true; }
set('frame', true, embedded ? `Embedded in another page (${document.referrer ? new URL(document.referrer).hostname : 'unknown host'})` : 'Opened on its own (websim.com or its own address)');

try {
  const u = await window.websim?.getUser?.();
  set('page', !!u, u ? `@${u.username} · id ${u.id}` : 'Not signed in on this page');
} catch (e) { set('page', false, `Could not ask Websim: ${e.message}`); }

try {
  const { body } = await json('/api/probe');
  set('server', body.signedIn, body.signedIn ? `@${body.username} · id ${body.userId}` : body.anonymous ? 'Anonymous session (no account)' : 'Signed out');
} catch (e) { set('server', false, `Server not reachable: ${e.message}`); }

try {
  const { status, body } = await json('/api/probe/link');
  if (status !== 200) set('link', false, body.error || `Error ${status}`);
  else if (body.scoutStatus !== 200) set('link', false, body.scoutStatus === 404 ? 'Surveyor Scout does not have the link route yet (publish its latest version).' : body.scoutStatus === 403 ? 'Surveyor Scout refused the key. EXCHANGE_LINK_SECRET must be the same in both projects.' : body.error || `Surveyor Scout answered ${body.scoutStatus}`);
  else {
    const firms = body.companies.map((c) => `${c.name || c.id} (${c.role})`), orgs = body.orgs.map((o) => `${o.name} (${o.kind}, ${o.role})`);
    set('link', body.known, `${body.known ? 'Same account found in Surveyor Scout.' : 'Connected, but this account has no Surveyor Scout profile.'} Firms: ${firms.join(', ') || 'none'}. Studios: ${orgs.join(', ') || 'none'}.`);
  }
} catch (e) { set('link', false, `Could not check: ${e.message}`); }

window.websim?.screenshotReady?.();
