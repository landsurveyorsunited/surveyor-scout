// Owner Hub: alerts, pipeline, quotes, ROI insights, review requests, clients, crew, plan interest, badge, admin health.
// Run: node --experimental-default-type=module --test tests/owner-hub.test.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import server,{schema} from '../server.js';

const fx=JSON.parse(readFileSync(new URL('./fixtures/staging-directory.json',import.meta.url),'utf8'));
const json=(v,status=200)=>new Response(JSON.stringify(v),{status});
globalThis.fetch=async(url)=>{
  const u=new URL(String(url));
  if(u.host==='api.zippopotam.us'){
    const z=fx.zips[u.pathname.split('/').pop()];
    return z?json({places:[{'place name':z.place,'state abbreviation':z.state,latitude:String(z.lat),longitude:String(z.lng)}]}):json({},404);
  }
  if(u.host==='geo.fcc.gov'){
    const lat=Number(u.searchParams.get('lat'));
    const r=lat>60?{county_name:'Anchorage Municipality',state_code:'AK'}:lat<34?{county_name:'Maricopa County',state_code:'AZ'}:{county_name:'Coconino County',state_code:'AZ'};
    return json({results:[r]});
  }
  return json([]); // Nominatim: nothing found (offices keep their listing coordinates)
};

function harness(){
  const db=new DatabaseSync(':memory:');db.exec(schema);
  const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),async all(){return {results:db.prepare(sql).all(...args)};},
    async first(){return db.prepare(sql).get(...args)||null;},async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});
  const sent=[];const ctl={fail:0};
  const env={DB:{prepare:sql=>query(sql),async batch(st){db.exec('BEGIN');try{const r=[];for(const s of st)r.push(await s.run());db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}},
    NOTIFICATIONS:{async send(n){if(ctl.fail>0){ctl.fail--;throw new Error('inbox service unavailable');}if(!sent.some(s=>s.idempotencyKey===n.idempotencyKey))sent.push(n);return {delivered:1};}}};
  async function request(path,method='GET',body,user){
    const headers={'Content-Type':'application/json'};
    if(user){headers['x-websim-user-id']=user;headers['x-websim-username']=user;}
    if(user==='admin')headers['x-websim-user-role']='admin';
    const r=await server.fetch(new Request('https://example.test'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
    const text=await r.text();let data;try{data=JSON.parse(text);}catch{data=text;}
    return {status:r.status,body:data};
  }
  const t='2026-01-01T00:00:00.000Z',ago=(d)=>new Date(Date.now()-d*864e5).toISOString();
  for(const c of fx.companies){
    const data=JSON.parse(JSON.stringify(c.data).replace('"__RECENT__"',JSON.stringify(ago(3))));
    db.prepare('INSERT INTO companies(id,owner_id,owner_username,data,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(c.id,c.owner||null,c.owner||null,JSON.stringify(data),t,t);
    if(c.owner){db.prepare("INSERT INTO company_members(company_id,user_id,role,created_at) VALUES (?,?,'owner',?)").run(c.id,c.owner,t);
      db.prepare('INSERT INTO company_membership_periods(id,company_id,user_id,started_at) VALUES (?,?,?,?)').run(`p-${c.id}`,c.id,c.owner,t);}
  }
  for(const m of fx.members)db.prepare('INSERT INTO company_members(company_id,user_id,role,created_at) VALUES (?,?,?,?)').run(m.company,m.user,m.role,t);
  for(const o of fx.offices)db.prepare("INSERT INTO org_offices(id,company_id,label,city,state,lat,lng,is_primary,source,created_at,updated_at) VALUES (?,?,?,?,?,?,?,1,'staging-fixture',?,?)").run(o.id,o.company,o.label,o.city,o.state,o.lat,o.lng,t,t);
  fx.coverage.forEach((c,i)=>db.prepare("INSERT INTO org_coverage(id,company_id,kind,state,county,source,created_at,updated_at) VALUES (?,?,?,?,?,'staging-fixture',?,?)").run(`cov${i}`,c.company,c.kind,c.state,c.county,ago(10),ago(10)));
  fx.credentials.forEach((c,i)=>db.prepare("INSERT INTO org_credentials(id,company_id,kind,jurisdiction,identifier,source,source_url,status,last_checked_at,created_at) VALUES (?,?,?,?,?,'Arizona Board of Technical Registration','https://btr.az.gov/',?,?,?)").run(`cred${i}`,c.company,c.kind,c.jurisdiction,c.identifier,c.status,ago(c.daysAgo),t));
  return {db,request,sent,ctl};
}

const ask=(key,extra={})=>({idempotencyKey:key,projectType:'boundary',timing:'two_weeks',site:{street:'123 W Example St',city:'Phoenix',state:'AZ',zip:'85004',notes:'Corner pins missing'},
  contact:{name:'Homer Owner',email:'homer@example.test',phone:'602-555-0199',preferred:'email'},message:'Need my back lot line marked for a fence.',...extra});
// A second managed firm that also lists Maricopa County, so two firms race for the job.
function addRival(db){
  const t='2026-01-01T00:00:00.000Z';
  db.prepare('INSERT INTO companies(id,owner_id,owner_username,data,created_at,updated_at) VALUES (?,?,?,?,?,?)').run('stg-rival','rivalowner','rivalowner',JSON.stringify({name:'Rival Mesa Surveying (fixture)',slug:'rival-mesa',services:['Boundary Survey']}),t,t);
  db.prepare("INSERT INTO company_members(company_id,user_id,role,created_at) VALUES ('stg-rival','rivalowner','owner',?)").run(t);
  db.prepare("INSERT INTO org_offices(id,company_id,label,city,state,lat,lng,is_primary,source,created_at,updated_at) VALUES ('off-rival','stg-rival','Mesa office','Mesa','AZ',33.41,-111.83,1,'test',?,?)").run(t,t);
  db.prepare("INSERT INTO org_coverage(id,company_id,kind,state,county,source,created_at,updated_at) VALUES ('cov-rival','stg-rival','county','AZ','Maricopa','test',?,?)").run(t,t);
}


test('owner hub: pipeline, quotes, insights, reviews, clients and permissions', async () => {
  const {db, request, sent} = harness(); addRival(db);
  const F = 'stg-rival', O = 'rivalowner';
  db.prepare("UPDATE companies SET data = json_set(data, '$.description', 'Boundary and topo surveys', '$.phone', '480-555-0100', '$.address', json('{\"city\":\"Mesa\",\"state\":\"AZ\"}')) WHERE id = ?").run(F);
  // Alerts: email for Scout jobs; strangers are refused.
  assert.equal((await request(`/api/org/${F}/alerts`, 'GET', undefined, 'stranger')).status, 403);
  const a = await request(`/api/org/${F}/alerts`, 'PUT', {email: 'owner@rival.test', scoutEmail: true, quoteEmail: true, autoReply: 'Thanks! We will call you within one business day.'}, O);
  assert.equal(a.status, 200, JSON.stringify(a.body));
  assert.equal(a.body.scoutEmail, true); assert.equal(a.body.canEditAutoReply, true); assert.equal(a.body.emailAvailable, false);
  assert.equal((await request(`/api/org/${F}/alerts`, 'PUT', {email: 'not-an-email'}, O)).status, 400);

  // A Scout request queues an alert email (no homeowner details in it) for the opted-in owner.
  const s = await request('/api/scout/requests', 'POST', ask('o1'), 'homer');
  assert.equal(s.status, 200, JSON.stringify(s.body));
  const mail = db.prepare("SELECT * FROM notification_outbox WHERE kind = 'owner_email' AND user_id = ?").get(O);
  assert.ok(mail, 'alert email queued');
  assert.equal(JSON.parse(mail.body).to, 'owner@rival.test');
  assert.doesNotMatch(mail.body, /homer@example|602-555|123 W Example/);
  assert.match(JSON.parse(mail.body).text, /leads=open&offer=/);

  // Claim it: the claim counts as the firm's first response.
  const c = await request(`/api/scout/requests/${s.body.request.id}/claim`, 'POST', {companyId: F}, O);
  assert.equal(c.status, 200, JSON.stringify(c.body));
  const inq = c.body.inquiryId;
  assert.ok(db.prepare('SELECT responded_at FROM inquiries WHERE id = ?').get(inq).responded_at);

  // Private notes, value and follow-up; others cannot touch them.
  assert.equal((await request(`/api/inquiries/${inq}/pipeline`, 'POST', {note: 'x'}, 'stranger')).status, 403);
  assert.equal((await request(`/api/inquiries/${inq}/pipeline`, 'POST', {note: 'x'}, 'homer')).status, 403);
  const soon = new Date(Date.now() + 2 * 864e5).toISOString();
  const p = await request(`/api/inquiries/${inq}/pipeline`, 'POST', {note: 'Called, site has old iron pins', value: 1800, followUpAt: soon}, O);
  assert.equal(p.status, 200, JSON.stringify(p.body));
  assert.equal(p.body.inquiry.value, 1800); assert.equal(p.body.inquiry.notes.length, 1);
  assert.equal((await request(`/api/inquiries/${inq}/pipeline`, 'POST', {value: 'lots'}, O)).status, 400);
  let ins = await request(`/api/org/${F}/insights`, 'GET', undefined, O);
  assert.equal(ins.status, 200, JSON.stringify(ins.body));
  assert.equal(ins.body.followUps.length, 1); assert.equal(ins.body.followUps[0].overdue, false);
  assert.equal(ins.body.scout.offered, 1); assert.equal(ins.body.scout.claimed, 1);
  assert.ok(ins.body.response.medianMinutes !== null);

  // Quote: validation, then sent; homeowner sees it without firm-private notes.
  assert.equal((await request(`/api/inquiries/${inq}/quote`, 'POST', {items: [{label: '', amount: 5}]}, O)).status, 400);
  assert.equal((await request(`/api/inquiries/${inq}/quote`, 'POST', {items: [{label: 'Survey', amount: 900}]}, 'homer')).status, 403);
  const qt = await request(`/api/inquiries/${inq}/quote`, 'POST', {items: [{label: 'Boundary survey', amount: 1500}, {label: 'Corner monuments', amount: 350.5}], note: 'Includes 4 pins', validDays: 30}, O);
  assert.equal(qt.status, 200, JSON.stringify(qt.body));
  assert.equal(qt.body.quote.total, 1850.5); assert.equal(qt.body.quote.status, 'sent');
  const inbox = await request(`/api/org/${F}/inquiries`, 'GET', undefined, O);
  const row = inbox.body.inquiries.find((x) => x.id === inq);
  assert.equal(row.status, 'quote_sent'); assert.equal(row.quotes.length, 1); assert.equal(row.notes.length, 1);
  ins = await request(`/api/org/${F}/insights`, 'GET', undefined, O);
  assert.equal(ins.body.roi.openQuotedValue, 1850.5);
  const mine = await request('/api/me/inquiries', 'GET', undefined, 'homer');
  const myRow = mine.body.inquiries.find((x) => x.id === inq);
  assert.equal(myRow.quotes.length, 1); assert.equal(myRow.notes, undefined); assert.equal(myRow.value, undefined);
  assert.ok(sent.some((n) => n.recipients[0] === 'homer' && /sent you a quote: \$1,850.50/.test(n.title)));

  // Only the homeowner can answer it; accepting marks the job Won with the quote total.
  assert.equal((await request(`/api/quotes/${qt.body.quote.id}/respond`, 'POST', {accept: true}, O)).status, 403);
  const acc = await request(`/api/quotes/${qt.body.quote.id}/respond`, 'POST', {accept: true}, 'homer');
  assert.equal(acc.status, 200, JSON.stringify(acc.body)); assert.equal(acc.body.quote.status, 'accepted');
  assert.equal((await request(`/api/quotes/${qt.body.quote.id}/respond`, 'POST', {accept: true}, 'homer')).status, 409);
  const won = db.prepare('SELECT status, value_cents FROM inquiries WHERE id = ?').get(inq);
  assert.equal(won.status, 'won'); assert.equal(won.value_cents, 185050);
  assert.ok(sent.some((n) => n.recipients[0] === O && /Quote accepted/.test(n.title)));
  ins = await request(`/api/org/${F}/insights`, 'GET', undefined, O);
  assert.equal(ins.body.roi.wonCount, 1); assert.equal(ins.body.roi.wonValue, 1850.5); assert.equal(ins.body.pipeline.won, 1);
  assert.equal(ins.body.followUps.length, 0, 'won jobs need no follow-up');
  // Homeowners cannot withdraw a job they already hired the firm for.
  assert.equal((await request(`/api/inquiries/${inq}`, 'PATCH', {withdraw: true}, 'homer')).status, 409);

  // Review request: once, only for won jobs; the review then shows as from a verified client.
  const rr = await request(`/api/inquiries/${inq}/review-request`, 'POST', {}, O);
  assert.equal(rr.status, 200, JSON.stringify(rr.body));
  assert.equal((await request(`/api/inquiries/${inq}/review-request`, 'POST', {}, O)).status, 409);
  assert.ok(sent.some((n) => n.recipients[0] === 'homer' && /review=1/.test(n.path)));
  assert.equal((await request(`/api/companies/${F}/reviews`, 'POST', {rating: 5, text: 'Found every corner, clear plat, on time.'}, 'homer')).status, 200);
  const revs = await request(`/api/companies/${F}/reviews`, 'GET');
  assert.equal(revs.body.reviews?.[0]?.verifiedClient ?? revs.body[0]?.verifiedClient, true);

  // Stage moves: lost with a reason, reopened; invalid moves refused.
  const s2 = await request('/api/scout/requests', 'POST', ask('o2', {contact: {name: 'Second Client', email: 'second@example.test', preferred: 'email'}}), 'homer2');
  const inq2 = (await request(`/api/scout/requests/${s2.body.request.id}/claim`, 'POST', {companyId: F}, O)).body.inquiryId;
  assert.equal((await request(`/api/inquiries/${inq2}`, 'PATCH', {status: 'lost', lostReason: 'Price'}, O)).status, 200);
  assert.equal(db.prepare('SELECT lost_reason FROM inquiries WHERE id = ?').get(inq2).lost_reason, 'Price');
  assert.equal((await request(`/api/inquiries/${inq2}`, 'PATCH', {status: 'won'}, O)).status, 409);
  assert.equal((await request(`/api/inquiries/${inq2}`, 'PATCH', {status: 'acknowledged'}, O)).status, 200);
  assert.equal((await request(`/api/inquiries/${inq2}`, 'PATCH', {status: 'site_visit'}, O)).status, 200);
  assert.equal((await request(`/api/inquiries/${inq2}`, 'PATCH', {status: 'won', value: 2400}, O)).status, 200);
  assert.equal(db.prepare('SELECT value_cents FROM inquiries WHERE id = ?').get(inq2).value_cents, 240000);
  assert.equal((await request(`/api/inquiries/${inq}/review-request`, 'POST', {}, O)).status, 409);

  // Clients: grouped by contact, exported as CSV with formula cells neutralised.
  db.prepare("UPDATE inquiries SET contact = json_set(contact, '$.name', '=HYPERLINK(1)') WHERE id = ?").run(inq2);
  const cl = await request(`/api/org/${F}/clients`, 'GET', undefined, O);
  assert.equal(cl.status, 200); assert.equal(cl.body.clients.length, 2);
  assert.equal(cl.body.clients.reduce((s, x) => s + x.wonValue, 0), 4250.5);
  const csv = await request(`/api/org/${F}/clients?format=csv`, 'GET', undefined, O);
  assert.match(csv.body, /^Name,Email,Phone/); assert.match(csv.body, /"'=HYPERLINK\(1\)"/);
  assert.equal((await request(`/api/org/${F}/clients`, 'GET', undefined, 'homer')).status, 403);
  assert.equal((await request(`/api/org/${F}/insights`, 'GET', undefined, 'stranger')).status, 403);
});

test('owner hub: auto reply, crew, plan interest, badge, responsiveness and admin health', async () => {
  const {db, request} = harness(); addRival(db);
  const F = 'stg-rival', O = 'rivalowner';
  assert.equal((await request(`/api/org/${F}/quote-settings`, 'PUT', {enabled: true, intakeOwnerId: O}, O)).status, 200);
  await request(`/api/org/${F}/alerts`, 'PUT', {autoReply: 'Got it - we reply within a day.', quoteEmail: true, email: 'office@rival.test'}, O);
  const r = await request('/api/firms/rival-mesa/inquiries', 'POST', ask('i1'), 'homer');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const mine = await request('/api/me/inquiries', 'GET', undefined, 'homer');
  assert.ok(mine.body.inquiries[0].events.some((e) => e.message === 'Got it - we reply within a day.'), 'auto reply in history');
  assert.ok(db.prepare("SELECT 1 FROM notification_outbox WHERE id LIKE 'inquiry-autoreply:%'").get());
  assert.ok(db.prepare("SELECT 1 FROM notification_outbox WHERE kind = 'owner_email' AND id LIKE 'owner-email:inquiry:%'").get());
  assert.equal(db.prepare('SELECT responded_at FROM inquiries WHERE id = ?').get(r.body.inquiry.id).responded_at, null, 'auto reply is not a response');

  // Crew: listed, owner removes; strangers cannot.
  assert.equal((await request('/api/crew', 'POST', {companyId: F, title: 'Party chief'}, 'pat')).status, 200);
  const crew = await request(`/api/org/${F}/crew`, 'GET', undefined, O);
  assert.equal(crew.body.crew.length, 1); assert.equal(crew.body.crew[0].hasSeat, false); assert.equal(crew.body.crew[0].title, 'Party chief');
  assert.equal((await request(`/api/org/${F}/crew/pat`, 'DELETE', undefined, 'stranger')).status, 403);
  assert.equal((await request(`/api/org/${F}/crew/pat`, 'DELETE', undefined, O)).status, 200);
  assert.equal((await request(`/api/org/${F}/crew`, 'GET', undefined, O)).body.crew.length, 0);

  // Plan waiting list: owners only, both plans per email, visible to admins and in insights.
  assert.equal((await request(`/api/org/${F}/plan-interest`, 'POST', {plan: 'pro', email: 'o@rival.test'}, 'stranger')).status, 403);
  assert.equal((await request(`/api/org/${F}/plan-interest`, 'POST', {plan: 'pro', email: 'bad'}, O)).status, 400);
  assert.equal((await request(`/api/org/${F}/plan-interest`, 'POST', {plan: 'pro', email: 'o@rival.test'}, O)).body.position, 1);
  assert.equal((await request(`/api/org/${F}/plan-interest`, 'POST', {plan: 'featured', email: 'o@rival.test', area: 'Maricopa County'}, O)).body.position, 1);
  assert.equal((await request('/api/admin/partners?kind=pro', 'GET', undefined, 'admin')).body.applications.length, 2);
  const ins = await request(`/api/org/${F}/insights`, 'GET', undefined, O);
  assert.equal(ins.body.plan.interest.length, 2);
  assert.ok(ins.body.gettingStarted.steps.find((x) => x.key === 'quotes').done);
  assert.ok(ins.body.gettingStarted.steps.find((x) => x.key === 'alerts').done);

  // Badge: escaped SVG, cached, 404 for unknown firms.
  db.prepare("UPDATE companies SET data = json_set(data, '$.name', 'A&B <Survey>') WHERE id = ?").run(F);
  const b = await request('/api/badge/rival-mesa.svg');
  assert.equal(b.status, 200); assert.match(b.body, /^<svg/); assert.match(b.body, /A&amp;B &lt;Survey&gt;/);
  assert.equal((await request('/api/badge/nope.svg')).status, 404);

  // Responsiveness shows only after 3 answered requests.
  let page = await request('/api/firms/rival-mesa/page');
  assert.equal(page.body.responsiveness, null);
  for (let i = 0; i < 3; i++) {
    const t = new Date(Date.now() - (i + 1) * 864e5).toISOString(), t2 = new Date(Date.parse(t) + 90 * 6e4).toISOString();
    db.prepare("INSERT INTO inquiries (id, user_id, company_id, reference, idem_key, site, contact, status, created_at, responded_at) VALUES (?, 'u', ?, 'R', ?, '{}', '{}', 'acknowledged', ?, ?)").run(`x${i}`, F, `k${i}`, t, t2);
  }
  page = await request('/api/firms/rival-mesa/page');
  assert.equal(page.body.responsiveness.medianMinutes, 90); assert.match(page.body.responsiveness.label, /within 2 hours/);

  // Admin owner health.
  assert.equal((await request('/api/admin/owner-health', 'GET', undefined, O)).status, 403);
  const h = await request('/api/admin/owner-health', 'GET', undefined, 'admin');
  assert.equal(h.status, 200);
  const me = h.body.firms.find((x) => x.id === F);
  assert.equal(me.openLeads >= 1, true); assert.equal(me.alertsOn, true); assert.deepEqual(h.body.planInterest, {pro: 1, featured: 1});
});

test('owner hub: weekly digest goes out once a week, only when something happened', async () => {
  const {db, request, sent} = harness(); addRival(db);
  const F = 'stg-rival', O = 'rivalowner';
  const run1 = await request('/api/maintenance/run', 'POST', {}, 'admin');
  assert.equal(run1.status, 200, JSON.stringify(run1.body));
  assert.equal(sent.filter((n) => /Your week at/.test(n.title)).length, 0, 'nothing happened: no digest');
  db.prepare('DELETE FROM owner_alerts').run();
  await request('/api/scout/requests', 'POST', ask('d1'), 'homer');
  await request('/api/maintenance/run', 'POST', {}, 'admin');
  const d = sent.filter((n) => n.recipients[0] === O && /Your week at/.test(n.title));
  assert.equal(d.length, 1); assert.match(d[0].body, /Scout job/); assert.match(d[0].path, /tab=home/);
  await request('/api/maintenance/run', 'POST', {}, 'admin');
  assert.equal(sent.filter((n) => n.recipients[0] === O && /Your week at/.test(n.title)).length, 1, 'not twice in a week');
});
