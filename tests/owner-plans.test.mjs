// Paid plans (Stripe), the Pro head start on Scout jobs, text alerts (Twilio), test sends and the demand map.
// Run: node --experimental-default-type=module --test tests/owner-plans.test.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHmac} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import server,{schema} from '../server.js';

const fx=JSON.parse(readFileSync(new URL('./fixtures/staging-directory.json',import.meta.url),'utf8'));
const json=(v,status=200)=>new Response(JSON.stringify(v),{status});
const calls=[];const future=Math.floor(Date.now()/1000)+30*86400;
const sessions={};
globalThis.fetch=async(url,init={})=>{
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
  if(u.host==='api.stripe.com'){
    const form=new URLSearchParams(init.body||'');
    calls.push({svc:'stripe',method:init.method||'GET',path:u.pathname,form,auth:init.headers?.Authorization});
    if(u.pathname==='/v1/checkout/sessions'&&init.method==='POST'){
      const id=`cs_test_${Object.keys(sessions).length+1}`;
      const md={companyId:form.get('metadata[companyId]'),plan:form.get('metadata[plan]')};
      sessions[id]={id,client_reference_id:form.get('client_reference_id'),status:'complete',metadata:md,
        subscription:{id:`sub_${md.plan}_${md.companyId}`,status:'active',customer:'cus_1',current_period_end:future,cancel_at_period_end:false,metadata:md}};
      return json({id,url:`https://checkout.stripe.test/${id}`});
    }
    const m=u.pathname.match(/^\/v1\/checkout\/sessions\/(.+)$/);
    if(m)return sessions[m[1]]?json(sessions[m[1]]):json({error:{message:'No such session'}},404);
    if(u.pathname==='/v1/billing_portal/sessions')return json({url:'https://billing.stripe.test/p'});
    // The webhook re-reads a subscription from Stripe rather than trusting the event body.
    const sm=u.pathname.match(/^\/v1\/subscriptions\/(.+)$/);
    const sub=sm&&Object.values(sessions).map(x=>x.subscription).find(x=>x.id===decodeURIComponent(sm[1]));
    if(sub)return json({...sub,...(globalThis.__stripeSubs?.[sub.id]||{})});
    return json({error:{message:'unexpected'}},400);
  }
  if(u.host==='api.twilio.com'){calls.push({svc:'twilio',form:new URLSearchParams(init.body)});return json({sid:'SM1'},201);}
  if(u.host==='api.resend.com'){calls.push({svc:'resend',body:JSON.parse(init.body)});return json({id:'em1'});}
  return json([]);
};

function harness(){
  const db=new DatabaseSync(':memory:');db.exec(schema);
  const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),async all(){return {results:db.prepare(sql).all(...args)};},
    async first(){return db.prepare(sql).get(...args)||null;},async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});
  const sent=[];const ctl={fail:0};
  const env={DB:{prepare:sql=>query(sql),async batch(st){db.exec('BEGIN');try{const r=[];for(const s of st)r.push(await s.run());db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}},
    NOTIFICATIONS:{async send(n){if(ctl.fail>0){ctl.fail--;throw new Error('inbox service unavailable');}if(!sent.some(s=>s.idempotencyKey===n.idempotencyKey))sent.push(n);return {delivered:1};}}};
  harness.lastEnv=env;
  async function request(path,method='GET',body,user){
    const headers={'Content-Type':'application/json'};
    if(user){headers['x-websim-user-id']=user;headers['x-websim-username']=user;}
    if(user==='admin')headers['x-websim-user-role']='owner';
    if(user==='collab'){headers['x-websim-user-role']='admin';}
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
function addRival(db){
  const t='2026-01-01T00:00:00.000Z';
  db.prepare('INSERT INTO companies(id,owner_id,owner_username,data,created_at,updated_at) VALUES (?,?,?,?,?,?)').run('stg-rival','rivalowner','rivalowner',JSON.stringify({name:'Rival Mesa Surveying (fixture)',slug:'rival-mesa',services:['Boundary Survey'],address:{city:'Mesa',state:'AZ'},location:{lat:33.41,lng:-111.83}}),t,t);
  db.prepare("INSERT INTO company_members(company_id,user_id,role,created_at) VALUES ('stg-rival','rivalowner','owner',?)").run(t);
  db.prepare("INSERT INTO org_offices(id,company_id,label,city,state,lat,lng,is_primary,source,created_at,updated_at) VALUES ('off-rival','stg-rival','Mesa office','Mesa','AZ',33.41,-111.83,1,'test',?,?)").run(t,t);
  db.prepare("INSERT INTO org_coverage(id,company_id,kind,state,county,source,created_at,updated_at) VALUES ('cov-rival','stg-rival','county','AZ','Maricopa','test',?,?)").run(t,t);
}
const R='stg-rival',RO='rivalowner',S='stg-serves',SO='servesowner';

test('plans: Stripe checkout turns on Pro and Featured; the webhook and billing portal work; only managers may pay', async()=>{
  const {db,request}=harness();addRival(db);
  let st=await request(`/api/org/${R}/plan`,'GET',undefined,RO);
  assert.equal(st.status,200,JSON.stringify(st.body));assert.equal(st.body.checkoutAvailable,false);assert.equal(st.body.pro,null);
  assert.equal((await request(`/api/org/${R}/checkout`,'POST',{plan:'pro'},RO)).status,503);
  assert.equal((await request('/api/admin/keys','PUT',{stripeKey:'pk_test_nope'},'admin')).status,400);
  assert.equal((await request('/api/admin/keys','PUT',{stripeKey:'sk_test_abcdefghij123'},'collab')).status,403,'collaborators cannot change keys');
  assert.equal((await request('/api/admin/keys','PUT',{stripeKey:'sk_test_abcdefghij123',stripeWebhookSecret:'whsec_testsecret12345',proPrice:39,featuredPrice:120},'admin')).status,200);
  st=await request(`/api/org/${R}/plan`,'GET',undefined,RO);
  assert.equal(st.body.checkoutAvailable,true);assert.equal(st.body.prices.pro,39);
  assert.equal((await request(`/api/org/${R}/checkout`,'POST',{plan:'pro'},'stranger')).status,403);
  const co=await request(`/api/org/${R}/checkout`,'POST',{plan:'pro',email:'owner@rival.test'},RO);
  assert.equal(co.status,200,JSON.stringify(co.body));assert.match(co.body.url,/checkout\.stripe\.test/);
  const made=calls.find(c=>c.path==='/v1/checkout/sessions');
  assert.equal(made.form.get('mode'),'subscription');assert.equal(made.form.get('line_items[0][price_data][unit_amount]'),'3900');
  assert.equal(made.form.get('line_items[0][price_data][recurring][interval]'),'month');assert.equal(made.form.get('subscription_data[metadata][companyId]'),R);
  assert.match(made.form.get('success_url'),/tab=plan&checkout=\{CHECKOUT_SESSION_ID\}$/);assert.equal(made.auth,'Bearer sk_test_abcdefghij123');
  // Returning from checkout: the session is read back from Stripe; another firm cannot use it.
  assert.equal((await request(`/api/org/${S}/checkout/confirm`,'POST',{sessionId:co.body.sessionId},SO)).status,403);
  const cf=await request(`/api/org/${R}/checkout/confirm`,'POST',{sessionId:co.body.sessionId},RO);
  assert.equal(cf.status,200,JSON.stringify(cf.body));assert.equal(cf.body.plan.active,true);assert.equal(cf.body.plan.plan,'pro');
  assert.equal((await request(`/api/org/${R}/checkout`,'POST',{plan:'pro'},RO)).status,409,'cannot buy twice');
  assert.equal((await request(`/api/org/${R}/insights`,'GET',undefined,RO)).body.plan.name,'pro');
  assert.ok(db.prepare("SELECT 1 FROM notification_outbox WHERE kind='owner_plan' AND user_id=?").get(RO),'owner told the plan started');
  // Featured sets the labelled Featured flag.
  const fe=await request(`/api/org/${R}/checkout`,'POST',{plan:'featured'},RO);
  await request(`/api/org/${R}/checkout/confirm`,'POST',{sessionId:fe.body.sessionId},RO);
  const flag=db.prepare('SELECT featured, featured_until FROM company_flags WHERE company_id=?').get(R);
  assert.equal(flag.featured,1);assert.ok(flag.featured_until>new Date().toISOString());
  // Billing portal for managing or cancelling.
  const bp=await request(`/api/org/${R}/billing`,'POST',{},RO);
  assert.equal(bp.status,200);assert.match(bp.body.url,/billing\.stripe\.test/);
  // Webhook: a bad signature is refused; a signed cancellation ends Pro.
  globalThis.__stripeSubs={[`sub_pro_${R}`]:{status:'canceled'}};
  const evt=JSON.stringify({type:'customer.subscription.deleted',data:{object:{id:`sub_pro_${R}`,status:'canceled',customer:'cus_1',current_period_end:future,metadata:{companyId:R,plan:'pro'}}}});
  const ts=Math.floor(Date.now()/1000);
  const good=`t=${ts},v1=${createHmac('sha256','whsec_testsecret12345').update(`${ts}.${evt}`).digest('hex')}`;
  const env=harness.lastEnv;
  const bad=await server.fetch(new Request('https://example.test/api/stripe/webhook',{method:'POST',headers:{'stripe-signature':`t=${ts},v1=deadbeef`},body:evt}),env);
  assert.equal(bad.status,400);
  const ok=await server.fetch(new Request('https://example.test/api/stripe/webhook',{method:'POST',headers:{'stripe-signature':good},body:evt}),env);
  assert.equal(ok.status,200,await ok.clone().text());
  st=await request(`/api/org/${R}/plan`,'GET',undefined,RO);
  assert.equal(st.body.pro.active,false);assert.equal(st.body.featured.active,true);
  const admin=await request('/api/admin/plans','GET',undefined,'admin');
  assert.equal(admin.body.plans.length,2);
});

test('Pro head start: Pro firms see a Scout job first; others get it 10 minutes later, or at once if Pro passes', async()=>{
  const {db,request,sent}=harness();addRival(db);
  await request(`/api/org/${R}/plan`,'GET',undefined,RO); // creates the plan table
  db.prepare("INSERT INTO firm_plans(company_id,plan,status,current_period_end,created_at,updated_at) VALUES (?,'pro','active',?,?,?)").run(R,new Date(Date.now()+20*864e5).toISOString(),'t','t');
  const a=(await request('/api/scout/requests','POST',ask('h1'),'homer')).body.request.id;
  assert.ok(sent.some(n=>n.idempotencyKey.startsWith(`scout:${a}:${R}:`)),'Pro firm alerted at once');
  assert.ok(!sent.some(n=>n.idempotencyKey.startsWith(`scout:${a}:${S}:`)),'other firm waits');
  assert.equal((await request(`/api/org/${S}/scout-offers`,'GET',undefined,SO)).body.offers.length,0);
  assert.equal((await request(`/api/scout/requests/${a}/claim`,'POST',{companyId:S},SO)).status,404);
  // After the head start the other firm is alerted and can claim.
  db.prepare("UPDATE scout_offers SET visible_at=? WHERE request_id=? AND company_id=?").run(new Date(Date.now()-1000).toISOString(),a,S);
  assert.equal((await request(`/api/org/${S}/scout-offers`,'GET',undefined,SO)).body.offers.length,1);
  assert.ok(sent.some(n=>n.idempotencyKey.startsWith(`scout:${a}:${S}:`)),'released');
  assert.equal((await request(`/api/scout/requests/${a}/claim`,'POST',{companyId:S},SO)).status,200);
  // Claimed during the head start: the other firm never hears of it, and its insights count it.
  const b=(await request('/api/scout/requests','POST',ask('h2'),'homer')).body.request.id;
  assert.equal((await request(`/api/scout/requests/${b}/claim`,'POST',{companyId:R},RO)).status,200);
  assert.equal(db.prepare('SELECT status FROM scout_offers WHERE request_id=? AND company_id=?').get(b,S).status,'head_start');
  assert.ok(!sent.some(n=>n.idempotencyKey.startsWith(`scout-slow:${b}:${S}`)));
  const ins=(await request(`/api/org/${S}/insights`,'GET',undefined,SO)).body.scout;
  assert.equal(ins.headStartLost,1);assert.equal(ins.offered,1);
  // Pro passes: the wait ends at once.
  const c=(await request('/api/scout/requests','POST',ask('h3'),'homer')).body.request.id;
  assert.equal((await request(`/api/scout/requests/${c}/pass`,'POST',{companyId:R},RO)).status,200);
  const offers=(await request(`/api/org/${S}/scout-offers`,'GET',undefined,SO)).body.offers;
  assert.ok(offers.some(o=>o.requestId===c),'released after Pro passed');
  // No Pro firm nearby: everyone at once (no head start).
  db.prepare("UPDATE firm_plans SET status='canceled'").run();
  const d=(await request('/api/scout/requests','POST',ask('h4'),'homer')).body.request.id;
  assert.ok(sent.some(n=>n.idempotencyKey.startsWith(`scout:${d}:${S}:`)));
});

test('text alerts: Pro only, confirmed by code, then sent through Twilio; admin test sends; demand map points', async()=>{
  const {db,request}=harness();addRival(db);
  await request(`/api/org/${R}/plan`,'GET',undefined,RO);
  let al=(await request(`/api/org/${R}/alerts`,'GET',undefined,RO)).body;
  assert.equal(al.smsAvailable,false);
  assert.equal((await request('/api/admin/keys','PUT',{twilioSid:'AC123',twilioToken:'x'},'admin')).status,400);
  assert.equal((await request('/api/admin/keys','PUT',{twilioSid:'AC'+'a'.repeat(32),twilioToken:'b'.repeat(32),twilioFrom:'+15125550000'},'admin')).status,200);
  assert.equal((await request(`/api/org/${R}/alerts/phone-code`,'POST',{phone:'5125550100'},RO)).status,402,'needs Pro');
  db.prepare("INSERT INTO firm_plans(company_id,plan,status,current_period_end,created_at,updated_at) VALUES (?,'pro','active',?,?,?)").run(R,new Date(Date.now()+20*864e5).toISOString(),'t','t');
  assert.equal((await request(`/api/org/${R}/alerts/phone-code`,'POST',{phone:'12'},RO)).status,400);
  const pc=await request(`/api/org/${R}/alerts/phone-code`,'POST',{phone:'(512) 555-0100'},RO);
  assert.equal(pc.status,200,JSON.stringify(pc.body));assert.equal(pc.body.phone,'+15125550100');
  const codeText=calls.filter(c=>c.svc==='twilio').at(-1).form;
  assert.equal(codeText.get('To'),'+15125550100');assert.equal(codeText.get('From'),'+15125550000');
  const code=codeText.get('Body').match(/(\d{6})/)[1];
  assert.equal((await request(`/api/org/${R}/alerts/phone-code`,'POST',{phone:'5125550100'},RO)).status,429,'one code a minute');
  assert.equal((await request(`/api/org/${R}/alerts/phone-verify`,'POST',{code:code==='111111'?'222222':'111111'},RO)).status,400);
  const v=await request(`/api/org/${R}/alerts/phone-verify`,'POST',{code},RO);
  assert.equal(v.status,200,JSON.stringify(v.body));assert.equal(v.body.phoneVerified,true);assert.equal(v.body.smsScout,true);
  const before=calls.filter(c=>c.svc==='twilio').length;
  await request('/api/scout/requests','POST',ask('t1'),'homer');
  const texts=calls.filter(c=>c.svc==='twilio').slice(before);
  assert.equal(texts.length,1);assert.match(texts[0].form.get('Body'),/New job near you/);assert.doesNotMatch(texts[0].form.get('Body'),/homer|602-555/);
  // Turning texts off stops them; removing the number clears it.
  await request(`/api/org/${R}/alerts`,'PUT',{smsScout:false,smsQuote:false},RO);
  const n=calls.filter(c=>c.svc==='twilio').length;
  await request('/api/scout/requests','POST',ask('t2'),'homer');
  assert.equal(calls.filter(c=>c.svc==='twilio').length,n);
  al=(await request(`/api/org/${R}/alerts`,'PUT',{phone:''},RO)).body;assert.equal(al.phone,'');assert.equal(al.phoneVerified,false);
  // Admin test sends.
  assert.equal((await request('/api/admin/keys/test-email','POST',{to:'a@b.test'},RO)).status,403);
  assert.equal((await request('/api/admin/keys/test-email','POST',{to:'a@b.test'},'admin')).status,409,'email not set up');
  await request('/api/admin/keys','PUT',{resendKey:'re_abcdefghijklmnopqrstuv',emailFrom:'alerts@scout.test'},'admin');
  assert.equal((await request('/api/admin/keys/test-email','POST',{to:'a@b.test'},'admin')).status,200);
  assert.deepEqual(calls.filter(c=>c.svc==='resend').at(-1).body.to,['a@b.test']);
  assert.equal((await request('/api/admin/keys/test-sms','POST',{to:'+15125550199'},'admin')).status,200);
  // Demand outside coverage carries a map point from looked-up places, and the firm's office.
  db.prepare("INSERT INTO scout_requests(id,user_id,reference,idem_key,site,contact,status,created_at) VALUES ('sx','u','SS-X','x',?,'{}','expired',?)").run(JSON.stringify({county:'Pima',state:'AZ'}),new Date().toISOString());
  db.prepare("INSERT OR REPLACE INTO geo_places(key,kind,county,state,lat,lng) VALUES ('zip:85701','zip','Pima County','AZ',32.22,-110.97)").run();
  const ins=(await request(`/api/org/${R}/insights`,'GET',undefined,RO)).body;
  const pima=ins.demand.find(d=>d.county==='Pima');
  assert.ok(pima,JSON.stringify(ins.demand));assert.equal(pima.lat,32.22);assert.deepEqual(ins.home,{lat:33.41,lng:-111.83});
});
