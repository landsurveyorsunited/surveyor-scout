// A to Zenith Equipment Exchange: phase 0 connection check. Phase 1 replaces this with the exchange backend.
const SCOUT = 'https://h7eggk0pal4mop14xi4q.c.websim.com';

export default {
  async fetch(request, env) {
    const url = new URL(request.url), h = (n) => request.headers.get(n);
    const id = h('x-websim-user-id'), anonymous = h('x-websim-user-is-anonymous') === 'true';
    const me = { signedIn: !!id && !anonymous, userId: id || null, username: h('x-websim-username'), anonymous, role: h('x-websim-user-role') };
    if (request.method === 'GET' && url.pathname === '/api/probe') return Response.json(me);
    if (request.method === 'GET' && url.pathname === '/api/probe/link') {
      if (!me.signedIn) return Response.json({ error: 'Sign in to check the link.' }, { status: 401 });
      let key;
      try { key = await env.SECRETS.get('EXCHANGE_LINK_SECRET'); }
      catch { return Response.json({ error: 'Secret storage is unavailable. Try again shortly.' }, { status: 503 }); }
      if (!key) return Response.json({ error: "Add EXCHANGE_LINK_SECRET in this project's Settings → Secrets (the same value as in Surveyor Scout)." }, { status: 503 });
      const r = await fetch(`${SCOUT}/api/exchange/link?user=${encodeURIComponent(me.userId)}`, { headers: { 'x-exchange-key': key } });
      const body = await r.json().catch(() => ({}));
      return Response.json(r.ok ? { scoutStatus: 200, ...body } : { scoutStatus: r.status, error: body.error || `HTTP ${r.status}` });
    }
    return Response.json({ error: 'Not found' }, { status: 404 });
  },
};
