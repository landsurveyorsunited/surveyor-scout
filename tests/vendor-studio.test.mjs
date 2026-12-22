// Vendor Studio: products in the marketplace, limits, CSV import, inquiries, deals, booths, suspension and access.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import server,{schema} from '../server.js';

// Geocoding and outside fetches answer from a fixed table so nothing leaves the machine.
globalThis.fetch=async(url)=>{
  const u=String(url);
  if(u.includes('nominatim'))return new Response(JSON.stringify([{lat:'30.27',lon:'-97.74'}]),{status:200,headers:{'Content-Type':'application/json'}});
  return new Response('[]',{status:200});
};

function harness(){
  const db=new DatabaseSync(':memory:');db.exec(schema);
  const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),async all(){return {results:db.prepare(sql).all(...args)};},
    async first(){return db.prepare(sql).get(...args)||null;},async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});
  const env={DB:{prepare:sql=>query(sql),async batch(st){const r=[];for(const s of st)r.push(await s.run());return r;}}};
  const request=async function(path,method='GET',body,user){
    const headers={'Content-Type':'application/json'};
    if(user){headers['x-websim-user-id']=user;headers['x-websim-username']=user;}
    if(user==='admin')headers['x-websim-user-role']='admin';
    const r=await server.fetch(new Request('https://example.test'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
    const text=await r.text();let json=null;try{json=JSON.parse(text);}catch{}
    return {status:r.status,body:json,headers:r.headers};
  };
  request.db=db;
  return request;
}
async function setup(){
  const r=harness();
  for(const u of ['vic','buyer','mate','stranger'])r.db.prepare('INSERT INTO profiles (user_id,username,data,created_at,updated_at) VALUES (?,?,?,?,?)').run(u,u,JSON.stringify({name:u,state:u==='buyer'?'TX':''}),'2026-01-01','2026-01-01');
  await r('/api/partners/vendor','POST',{type:'application',name:'Vic',email:'vic@gnss.test',company:'GNSS Co',state:'TX',details:{categories:['GNSS / GPS'],brands:'Trimble'}},'vic');
  const app=(await r('/api/admin/partners?kind=vendor','GET',undefined,'admin')).body.applications[0];
  const org=(await r(`/api/admin/partners/${app.id}`,'POST',{status:'approved'},'admin')).body.studio.orgId;
  assert.ok(org);
  return {r,org};
}
const product=(o={})=>({title:'Trimble R12i GNSS receiver',category:'Survey Grade GPS',brand:'Trimble',condition:'New',price:18500,stock:3,warranty:'1 year',buyUrl:'https://store.example/r12i',...o});

test('studio stays closed until the program opens; strangers get no access',async()=>{
  const {r,org}=await setup();
  assert.equal((await r(`/api/studio/${org}/products`,'GET',undefined,'vic')).status,403);
  await r('/api/admin/partner-programs/vendor','PUT',{open:true},'admin');
  assert.equal((await r(`/api/studio/${org}/products`,'GET',undefined,'vic')).status,200);
  assert.equal((await r(`/api/studio/${org}/products`,'GET',undefined,'stranger')).status,404);
  assert.equal((await r(`/api/studio/${org}/products`,'POST',product(),'stranger')).status,404);
  assert.equal((await r(`/api/studio/${org}/products`,'GET')).status,401);
});

test('products respect the live limit, show in listings with vendor info, and team members can manage them',async()=>{
  const {r,org}=await setup();
  await r('/api/admin/partner-programs/vendor','PUT',{open:true,settings:{products:2}},'admin');
  const a=await r(`/api/studio/${org}/products`,'POST',product(),'vic');
  assert.equal(a.status,201,JSON.stringify(a.body));
  assert.equal(a.body.product.vendor.orgId,org);
  assert.equal((await r(`/api/studio/${org}/products`,'POST',product({title:'Leica GS18'}),'vic')).status,201);
  const over=await r(`/api/studio/${org}/products`,'POST',product({title:'Third receiver'}),'vic');
  assert.equal(over.status,409);assert.match(over.body.error,/2 live products/);
  assert.equal((await r(`/api/studio/${org}/products`,'POST',product({title:'Third receiver',status:'draft'}),'vic')).status,201,'drafts are allowed');
  // Team member added by username can manage products.
  assert.equal((await r(`/api/studio/${org}/team`,'POST',{username:'mate'},'vic')).status,200);
  const list=(await r(`/api/studio/${org}/products`,'GET',undefined,'mate')).body;
  assert.equal(list.products.length,3);
  // Public marketplace: two live vendor products with the vendor's name, never expiring.
  const pub=(await r('/api/listings?category=Survey+Grade+GPS')).body.listings;
  assert.equal(pub.length,2);
  assert.equal(pub[0].vendor.name,'GNSS Co');assert.equal(pub[0].vendor.slug,'gnss-co');
  assert.ok(pub[0].expiresAt>'9000');
  assert.equal((await r('/api/listings?vendor=0')).body.listings.length,0);
  assert.equal((await r('/api/listings?vendor=1')).body.listings.length,2);
  // The owner's personal "My listings" leaves vendor products out, and the member editor refuses them.
  assert.equal((await r('/api/listings?mine=1','GET',undefined,'vic')).body.listings.length,0);
  assert.equal((await r(`/api/listings/${a.body.product.id}`,'PATCH',{title:'x'},'vic')).status,409);
  // Detail page counts a view and offers the buy link through the click counter.
  const detail=(await r(`/api/listings/${a.body.product.slug}`,'GET',undefined,'buyer')).body.listing;
  assert.equal(detail.hasBuyLink,true);assert.equal(detail.buyUrl,undefined,'raw store link is not exposed');
  const click=await r(`/api/vendors/click/${a.body.product.id}`);
  assert.equal(click.status,302);
  assert.match(click.headers.get('location'),/utm_source=surveyorscout&utm_medium=marketplace/);
  const st=(await r(`/api/studio/${org}/products`,'GET',undefined,'vic')).body.products.find((p)=>p.id===a.body.product.id).stats;
  assert.equal(st.views,1);assert.equal(st.clicks,1);
});

test('imported rows (mapped from CSV in the browser) create products, update by SKU, and overflow becomes drafts',async()=>{
  const {r,org}=await setup();
  await r('/api/admin/partner-programs/vendor','PUT',{open:true,settings:{products:2}},'admin');
  const rows=[{title:'Prism pole 2.6m',category:'Tripods, Prisms & Accessories',price:'$189.00',sku:'PP-26',stock:'12'},
    {title:'Tripod heavy duty',category:'tripods, prisms & accessories',price:'240',sku:'TR-1'},
    {title:'Calibration service',kind:'service',category:'Other',sku:'CAL'},
    {title:'',sku:'bad'}];
  const res=(await r(`/api/studio/${org}/products/import`,'POST',{rows},'vic')).body;
  assert.equal(res.created,3);assert.equal(res.drafts,1);assert.equal(res.errors.length,1);
  const again=(await r(`/api/studio/${org}/products/import`,'POST',{rows:[{title:'Prism pole 2.6m',price:'175',sku:'PP-26'}]},'vic')).body;
  assert.equal(again.updated,1);assert.equal(again.created,0);
  const list=(await r(`/api/studio/${org}/products`,'GET',undefined,'vic')).body.products;
  const pole=list.find((p)=>p.sku==='PP-26');assert.equal(pole.price,175);assert.equal(pole.stock,12);
  const cal=list.find((p)=>p.sku==='CAL');assert.equal(cal.productKind,'service');assert.equal(cal.quoteOnly,true);
});

test('inquiries reach the vendor inbox as a conversation, and stages change',async()=>{
  const {r,org}=await setup();
  await r('/api/admin/partner-programs/vendor','PUT',{open:true},'admin');
  const p=(await r(`/api/studio/${org}/products`,'POST',product(),'vic')).body.product;
  assert.equal((await r('/api/vendors/inquiries','POST',{listingId:p.id,kind:'quote',message:'Price for 3 units?'})).status,401);
  const q=await r('/api/vendors/inquiries','POST',{listingId:p.id,kind:'quote',message:'Price for 3 units?'},'buyer');
  assert.equal(q.status,201);
  const inbox=(await r(`/api/studio/${org}/inquiries`,'GET',undefined,'vic')).body.inquiries;
  assert.equal(inbox.length,1);assert.equal(inbox[0].kind,'quote');assert.equal(inbox[0].stage,'new');assert.equal(inbox[0].asker_state,'TX');
  const conv=(await r('/api/messages','GET',undefined,'vic')).body.conversations;
  assert.equal(conv.length,1);assert.match(conv[0].lastText,/Quote request/);
  // A teammate replies through the messages system and the stage moves to replied.
  await r(`/api/studio/${org}/team`,'POST',{username:'mate'},'vic');
  const rep=await r(`/api/studio/${org}/inquiries/${inbox[0].id}/reply`,'POST',{text:'$54,000 for three, shipped.'},'mate');
  assert.equal(rep.status,200,JSON.stringify(rep.body));assert.equal(rep.body.stage,'replied');
  assert.equal((await r(`/api/studio/${org}/inquiries/${inbox[0].id}`,'PATCH',{stage:'won'},'vic')).body.stage,'won');
  assert.equal((await r(`/api/studio/${org}/inquiries/${inbox[0].id}`,'PATCH',{stage:'won'},'stranger')).status,404);
  const home=(await r(`/api/studio/${org}`,'GET',undefined,'vic')).body.home;
  assert.equal(home.liveProducts,1);assert.equal(home.week.inquiries,1);
});

test('deals show until they end, sponsorship needs the Featured plan, booths are public',async()=>{
  const {r,org}=await setup();
  await r('/api/admin/partner-programs/vendor','PUT',{open:true},'admin');
  const p=(await r(`/api/studio/${org}/products`,'POST',product(),'vic')).body.product;
  assert.equal((await r(`/api/studio/${org}/products/${p.id}`,'PATCH',{deal:{label:'10% off',endsAt:'2020-01-01'}},'vic')).status,400);
  const end=new Date(Date.now()+5*864e5).toISOString().slice(0,10);
  const d=(await r(`/api/studio/${org}/products/${p.id}`,'PATCH',{deal:{label:'10% off through month end',endsAt:end}},'vic')).body.product;
  assert.equal(d.deal.label,'10% off through month end');
  assert.equal((await r('/api/listings')).body.listings[0].deal.label,'10% off through month end');
  assert.equal((await r(`/api/studio/${org}/products/${p.id}`,'PATCH',{sponsored:true},'vic')).status,403);
  await r(`/api/admin/partner-orgs/${org}`,'POST',{plan:'featured'},'admin');
  assert.equal((await r(`/api/studio/${org}/products/${p.id}`,'PATCH',{sponsored:true},'vic')).body.product.sponsored,true);
  assert.equal((await r('/api/listings')).body.listings[0].sponsored,true);
  // Booths on the storefront answer the public booth lookup for that event.
  assert.equal((await r(`/api/studio/${org}/profile`,'PATCH',{booths:[{eventId:'tsps-2027',booth:'14'}]},'vic')).status,200);
  const b=(await r('/api/vendors/booths?event=tsps-2027')).body.booths;
  assert.deepEqual(b.map((x)=>[x.vendor,x.booth]),[['GNSS Co','14']]);
  assert.equal((await r('/api/vendors/booths?event=other')).body.booths.length,0);
  const pub=(await r('/api/vendors/gnss-co')).body;
  assert.equal(pub.vendor.name,'GNSS Co');assert.equal(pub.products.length,1);
});

test('suspending a vendor hides its products everywhere and drops sponsorship',async()=>{
  const {r,org}=await setup();
  await r('/api/admin/partner-programs/vendor','PUT',{open:true},'admin');
  await r(`/api/admin/partner-orgs/${org}`,'POST',{plan:'featured'},'admin');
  const p=(await r(`/api/studio/${org}/products`,'POST',product(),'vic')).body.product;
  await r(`/api/studio/${org}/products/${p.id}`,'PATCH',{sponsored:true},'vic');
  assert.equal((await r('/api/listings')).body.listings.length,1);
  await r(`/api/admin/partner-orgs/${org}`,'POST',{status:'suspended'},'admin');
  assert.equal((await r('/api/listings')).body.listings.length,0);
  assert.equal((await r(`/api/listings/${p.slug}`,'GET',undefined,'buyer')).status,404);
  assert.equal((await r('/api/vendors/gnss-co')).status,404);
  assert.equal((await r(`/api/vendors/click/${p.id}`)).status,404);
  assert.equal((await r('/api/vendors/inquiries','POST',{listingId:p.id,message:'hi'},'buyer')).status,404);
  assert.equal((await r(`/api/studio/${org}/products`,'GET',undefined,'vic')).status,404);
  assert.equal(r.db.prepare('SELECT data FROM listings WHERE id = ?').get(p.id).data.includes('"sponsored":false'),true);
  // Reports on vendor products still go to the existing listing reports.
  await r(`/api/admin/partner-orgs/${org}`,'POST',{status:'active'},'admin');
  assert.equal((await r(`/api/listings/${p.id}/report`,'POST',{reason:'Spam'},'buyer')).status,200);
  assert.equal(r.db.prepare('SELECT COUNT(*) AS n FROM listing_reports').get().n,1);
});
