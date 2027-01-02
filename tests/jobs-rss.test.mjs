// Isolated review fixture: no network, live sources, credentials or production data.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import server,{schema} from '../server.js';
globalThis.fetch=async()=>{throw Error('Unexpected network request');};
function harness(){
 const db=new DatabaseSync(':memory:');db.exec(schema);
 const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),async all(){return{results:db.prepare(sql).all(...args)}},async first(){return db.prepare(sql).get(...args)||null},async run(){return{meta:{changes:db.prepare(sql).run(...args).changes}}}});
 const env={DB:{prepare:sql=>query(sql),async batch(st){const out=[];for(const s of st)out.push(await s.run());return out;}}};
 async function request(path,user,method='GET',body){const headers={'x-forwarded-host':'malicious.example','Content-Type':'application/json'};if(user){headers['x-websim-user-id']=user;headers['x-websim-username']=user;}if(user==='admin')headers['x-websim-user-role']='admin';
 const r=await server.fetch(new Request('https://backend.example'+path,{headers,method,...(body?{body:JSON.stringify(body)}:{})}),env);const text=await r.text();return {status:r.status,type:r.headers.get('content-type'),text};}
 const today=new Date().toISOString(),post=new Date(Date.now()-3*864e5).toISOString(),future=new Date(Date.now()+30*864e5).toISOString(),past=new Date(Date.now()-864e5).toISOString();
 db.prepare('INSERT INTO companies(id,owner_id,data) VALUES(?,?,?)').run('firm','owner',JSON.stringify({name:'Survey & Mapping LLC',slug:'survey-mapping'}));
 function add(id,{title='Land Surveyor',country='US',roleFamily='licensed_surveyor',state='TX',expiresAt=future,status='active',review='published',permission='permitted',evidence='Test authorization',checked=today,sourcePosted=post,imported=true,hidden=false}={}){
 const src='src-'+id,item='item-'+id;
 db.prepare("INSERT INTO jobs(id,company_id,data,created_at)VALUES(?,?,?,?)").run(id,'firm',JSON.stringify({title,description:'private email applicant@example.test',contactEmail:'private@example.test',slug:id,roleFamily,status,expiresAt,postedDate:post,publishedAt:today,location:country,workLocation:{country,state},imported,employerHidden:hidden,source:imported?{sourceId:src,itemId:item}:undefined}),today);
 if(!imported)return;
 db.prepare("INSERT INTO feed_sources(id,name,kind,enabled,url)VALUES(?,?,'jobs',1,?)").run(src,src,'https://fixture.example/'+id);
 db.prepare("INSERT INTO feed_items(id,source_id,decision,job_id,published_at,extracted)VALUES(?,?,'imported',?,?,?)").run(item,src,id,sourcePosted,JSON.stringify({country,state}));
 db.prepare("INSERT INTO job_reviews(item_id,state,link_status,link_ok_at)VALUES(?,?,'ok',?)").run(item,review,checked);
 if(permission)db.prepare("INSERT INTO feed_source_terms(source_id,listing,evidence)VALUES(?,?,?)").run(src,permission,evidence);
 }
 return {db,request,add,post,past,future};
}
test('anonymous RSS is empty until eligible records, fails closed and keeps canonical links',async()=>{
 const h=harness();const empty=await h.request('/api/feeds/jobs.xml');assert.equal(empty.status,200);assert.match(empty.type,/rss\+xml/);assert.doesNotMatch(empty.text,/<item>/);
 h.add('authorized',{title:'Land Surveyor <GNSS> & crew'});h.add('native',{imported:false});h.add('indian',{country:'India',state:'',title:'Land Surveyor India'});
 h.add('denied',{permission:'not_permitted'});h.add('unknown',{permission:null});h.add('no-evidence',{evidence:''});h.add('old-check',{checked:new Date(Date.now()-14*864e5).toISOString()});h.add('held',{review:'held'});h.add('expired',{expiresAt:h.past});h.add('no-date',{sourcePosted:''});h.add('hidden',{hidden:true});h.add('draft',{status:'draft'});h.add('gis',{title:'GIS analyst',roleFamily:'gis_mapping'});h.add('quantity',{title:'Quantity Surveyor',roleFamily:'other'});
 const r=await h.request('/api/feeds/jobs.xml');assert.equal(r.status,200);assert.match(r.text,/^<\?xml/);assert.match(r.text,/Land Surveyor &lt;GNSS&gt; &amp; crew/);
 assert.match(r.text,/<guid isPermaLink="false">scout-job:authorized<\/guid>/);assert.match(r.text,/https:\/\/www\.surveyorscout\.com\/job\/authorized\?utm_source=rss&amp;utm_medium=feed/);
 assert.equal((r.text.match(/<item>/g)||[]).length,3);assert.ok(!r.text.includes('backend.example'));assert.ok(!r.text.includes('malicious.example'));assert.ok(!r.text.includes('applicant@'));assert.ok(!r.text.includes('private@'));assert.match(r.text,/<scout:expiresAt>/);assert.match(r.text,new RegExp(new Date(h.post).toUTCString().replace(/[.*+?^$`{}()|[\]\\]/g,'\\$&')));
 assert.equal((await h.request('/api/feeds/jobs/india.xml')).text.match(/<guid[^>]*>scout-job:indian<\/guid>/g)?.length,1);
 assert.doesNotMatch((await h.request('/api/feeds/jobs/region/asia.xml')).text,/scout-job:authorized/);
 assert.match((await h.request('/api/feeds/jobs/lane/geospatial.xml')).text,/scout-job:gis/);
 assert.match((await h.request('/api/feeds/jobs/lane/adjacent.xml')).text,/scout-job:quantity/);
 assert.match((await h.request('/api/feeds/jobs/role/licensed_surveyor.xml')).text,/scout-job:authorized/);
 assert.equal((await h.request('/api/feeds/jobs/region/unknown.xml')).status,404);
 assert.match(r.text,/https:\/\/www\.surveyorscout\.com\/jobs\/native/);
 h.add('island',{country:'FJ',state:'',title:'Land Surveyor Fiji'});
 assert.match((await h.request('/api/feeds/jobs/country/fj.xml')).text,/scout-job:island/);
 assert.match((await h.request('/api/feeds/jobs/region/oceania.xml')).text,/scout-job:island/);
 const catalog=await h.request('/api/feeds/jobs.opml');assert.equal(catalog.status,200);assert.match(catalog.text,/country\/fj\.xml/);assert.doesNotMatch(catalog.text,/fixture\.example/);
});
test('admin health and reconciliation are read-only; duplicate URLs not reinserted',async()=>{
 const h=harness();h.add('source');
 h.db.prepare("INSERT INTO feed_sources(id,name,kind,enabled,url,fail_count,last_error) VALUES('dupe','Duplicate','jobs',1,'https://fixture.example/source',3,'HTTP 530')").run();
 const before=h.db.prepare('SELECT COUNT(*) AS n FROM feed_sources').get().n;
 assert.equal((await h.request('/api/imports/health','member')).status,403);
 const r=await h.request('/api/imports/health','admin');assert.equal(r.status,200);const a=JSON.parse(r.text);
 assert.equal(a.sources.find(s=>s.id==='src-source').duplicateUrlCount,2);assert.equal(a.sources.find(s=>s.id==='dupe').health,'failing');assert.equal(a.sources.find(s=>s.id==='src-source').rights,'permitted');
 const imp=await h.request('/api/imports/sources','admin','POST',{sources:[{name:'Different name',url:'https://fixture.example/source',type:'rss'}]});assert.equal(imp.status,200);
 assert.equal(h.db.prepare('SELECT COUNT(*) AS n FROM feed_sources').get().n,before);
});
