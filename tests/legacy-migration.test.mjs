import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import server,{schema} from '../server.js';
import {importProposals, analyzeProposals, exportPreview, targetInfo} from '../src/utils/legacyMigration.mjs';
const old='https://jobs.landsurveyorsunited.org';
const scout='https://www.surveyorscout.com';
test('imports escaped CSV; detects site and ID aliases; untrusted approval reset',()=>{
 const rows=importProposals('siteId,oldUrl,targetUrl,classification,evidence\n1936,'+old+'/item/123/job,'+scout+'/job/a,pending,"Text, evidence"\n1936,'+old+'/123/other,'+scout+'/job/a,pending,');
 assert.equal(rows[0].legacyId,'123');assert.equal(rows[0].evidence,'Text, evidence');assert.equal(rows[0].identity,rows[1].identity);
 assert.equal(analyzeProposals(rows)[0].aliasCount,2);
 const malicious=importProposals(JSON.stringify([{oldUrl:old+'/123',targetUrl:scout+'/job/a',decision:'approved',verification:{record:'confirmed',publicHttp:200}}]));
 assert.equal(malicious[0].decision,'pending');assert.equal(malicious[0].verification,null);
});
test('conflicts, duplicates and expired records cannot leave as approved proposal',()=>{
 const make=(u,t,s='pending')=>({oldUrl:old+u,targetUrl:scout+t,classification:s,evidence:'test'});
 const rows=importProposals(JSON.stringify([make('/item/123/old','/job/a'),make('/123/alias','/job/b'),make('/456/x','/job/b'),make('/456/x','/job/b'),make('/789/x','/job/c','expired')]));
 const approved=rows.map(r=>({...r,decision:'approved',verification:{record:'confirmed',publicHttp:200}}));
 const result=exportPreview(approved);assert.equal(result.approvedPreview.length,1);assert.equal(result.rollback.length,1);
 assert.equal(result.approvedPreview[0].source,old+'/456/x');assert.match(result.rollback[0].previousRule,/UNKNOWN/);
});
test('rejects foreign/private hosts and generic redirect targets, permits country and XML categories',()=>{
 for(const r of [{oldUrl:'https://evil.test/123'},{oldUrl:old+'/123',targetUrl:scout+'/jobs'},{oldUrl:old+'/123',targetUrl:'https://evil.test/job/a'},{oldUrl:old+'/123?token=x'},{oldUrl:old+'/123',targetUrl:scout+'/job/a?email=x'},{oldUrl:old+'/feed/123',targetUrl:scout+'/jobs'}]){
  assert.throws(()=>importProposals(JSON.stringify([r])));
 }
 assert.equal(importProposals(JSON.stringify([{oldUrl:old+'/feed/123',targetUrl:scout+'/api/feeds/jobs/india.xml'}]))[0].kind,'feed');
 const x=importProposals(JSON.stringify([{oldUrl:old+'/us',targetUrl:scout+'/jobs/us'}]))[0];
 assert.equal(x.kind,'collection');assert.equal(targetInfo(x.targetUrl,x),scout+'/jobs/us');
});
test('backend endpoint checks real admin and does not fetch or mutate any listing', async()=>{
 const db=new DatabaseSync(':memory:');db.exec(schema);
 const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),async all(){return{results:db.prepare(sql).all(...args)}},async first(){return db.prepare(sql).get(...args)||null},async run(){return{meta:{changes:db.prepare(sql).run(...args).changes}}}});
 const env={DB:{prepare:sql=>query(sql),async batch(st){const r=[];for(const s of st)r.push(await s.run());return r;}}};
 async function get(user,qs=''){
  const headers={};if(user){headers['x-websim-user-id']=user;headers['x-websim-username']=user;}if(user==='admin')headers['x-websim-user-role']='admin';
  const r=await server.fetch(new Request('https://site.test/api/admin/legacy-migration/check'+qs,{headers}),env);
  return {status:r.status,body:await r.json()};
 }
 assert.equal((await get('nonadmin')).status,403);assert.equal((await get('admin')).body.authorized,true);
 const params=(site,target)=>'?'+new URLSearchParams({site,target});
 assert.equal((await get('admin',params('1936',scout+'/job/missing'))).body.record,'unmatched');
 const now=new Date().toISOString(), old=new Date(Date.now()-30*864e5).toISOString();
 db.prepare("INSERT INTO market_items(id,category,feed,title,data,first_seen,last_seen) VALUES(?,?,?,?,?,?,?)").run('ebay-123456789','Survey','feed','Rover','{}',now,now);
 const before=db.prepare('SELECT * FROM market_items').all();
 const found=await get('admin',params('3053',scout+'/item/ebay-123456789-rover'));assert.equal(found.body.record,'confirmed');
 db.prepare('UPDATE market_items SET last_seen=?').run(old);
 assert.equal((await get('admin',params('3053',scout+'/item/ebay-123456789-rover'))).body.record,'unmatched');
 assert.equal(db.prepare('SELECT COUNT(*) n FROM market_items').get().n,before.length);
 assert.equal((await get('admin',params('3053','https://evil.test/item/ebay-123456789-rover'))).status,400);
});
test('classifies legacy HelloBox feed and sitemap aliases without HTML collection fallback',()=>{
 for(const path of ['/site/contents/feed/1936','/site/contents/feed/1936/5891','/feed/123']){
  const r=importProposals(JSON.stringify([{oldUrl:old+path,targetUrl:scout+'/api/feeds/jobs/country/india.xml'}]))[0];
  assert.equal(r.kind,'feed');
  for(const scope of ['country','region','role','lane'])assert.equal(targetInfo(scout+'/api/feeds/jobs/'+scope+'/slug.xml',r),scout+'/api/feeds/jobs/'+scope+'/slug.xml');
  assert.throws(()=>targetInfo(scout+'/jobs',r));assert.throws(()=>targetInfo(scout+'/api/feeds/jobs/misc/x.xml',r));
 }
 for(const path of ['/system/feeds/sitemap','/site/contents/site-map/1936','/sitemap','/sitemap.xml']){
  const r=importProposals(JSON.stringify([{oldUrl:old+path,targetUrl:scout+'/sitemap.xml'}]))[0];
  assert.equal(r.kind,'sitemap');assert.throws(()=>targetInfo(scout+'/jobs',r));assert.throws(()=>targetInfo(scout+'/sitemap.xml?x=1',r));assert.throws(()=>targetInfo(scout+'/sitemap.xml/',r));
 }
 assert.throws(()=>importProposals(JSON.stringify([{oldUrl:old+'/site/contents/feed/1946'}])));
 const dir=importProposals(JSON.stringify([{oldUrl:'https://directory.landsurveyorsunited.com/feed'}]))[0];
 assert.equal(dir.kind,'feed');assert.equal(dir.targetUrl,'');assert.throws(()=>targetInfo(scout+'/api/feeds/jobs.xml',dir));
});
test('admin backend validates matching XML route scope and does not treat arbitrary targets as collections',async()=>{
 const db=new DatabaseSync(':memory:');db.exec(schema);
 const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),async all(){return{results:db.prepare(sql).all(...args)}},async first(){return db.prepare(sql).get(...args)||null},async run(){return{meta:{changes:db.prepare(sql).run(...args).changes}}}});
 const env={DB:{prepare:sql=>query(sql),async batch(st){const r=[];for(const s of st)r.push(await s.run());return r;}}};
 async function check(site,sourceKind,path){
  const headers={'x-websim-user-id':'admin','x-websim-username':'admin','x-websim-user-role':'admin'};
  const qs=new URLSearchParams({site,sourceKind,target:scout+path});
  const r=await server.fetch(new Request('https://site.test/api/admin/legacy-migration/check?'+qs,{headers}),env);
  return {status:r.status,body:await r.json()};
 }
 for(const scope of ['country','region','role','lane'])assert.equal((await check('1936','feed','/api/feeds/jobs/'+scope+'/slug.xml')).body.record,'manual');
 assert.equal((await check('1936','feed','/jobs')).status,400);
 assert.equal((await check('1946','feed','/api/feeds/jobs.xml')).status,400);
 assert.equal((await check('3053','feed','/api/feeds/marketplace/levels-lasers.xml')).body.record,'manual');
 assert.equal((await check('1946','sitemap','/sitemap.xml')).body.record,'manual');
 assert.equal((await check('1936','sitemap','/sitemap.xml?x=1')).status,400);
 assert.equal((await check('1946','collection','/privacy')).status,400);
 assert.equal((await check('1936','detail','/jobs')).status,400);
});
