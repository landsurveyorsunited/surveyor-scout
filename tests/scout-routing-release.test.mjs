import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import middleware from '../middleware.js';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
test('the Vercel router uses exact section outputs and preserves API proxy', () => {
  const v=JSON.parse(read('vercel.json'));
  assert.equal(v.rewrites[0].source,'/api/:path*');
  for(const p of ['jobs','directory','marketplace']) assert.ok(v.rewrites.some(r=>r.source==='/'+p && r.destination==='/'+p+'.html'));
  assert.ok(v.redirects.some(r=>r.source==='/job/:slug' && r.destination==='/jobs/:slug'));
  assert.equal(v.rewrites.find(r=>r.source==='/item/:slug').destination,'/item.html');
});
test('preview cannot mutate production or call private/side-effectful API',async()=>{
  const base='https://scout-preview.vercel.app';
  for(const path of ['/api/config','/api/companies','/api/market','/api/admin/job-import','/api/jobs/partners']) {
    assert.equal((await middleware(new Request(base+path))).status,403,path);
  }
  for(const method of ['POST','PUT','PATCH','DELETE']) assert.equal((await middleware(new Request(base+'/api/jobs',{method}))).status,403);
  assert.equal(await middleware(new Request(base+'/api/jobs')),undefined);
  assert.equal(await middleware(new Request('https://www.surveyorscout.com/api/config')),undefined);
});
test('static section outputs are meaningful, canonical and relative-asset safe after build',()=>{
  if(!existsSync(new URL('../dist/jobs.html',import.meta.url))) return;
  for(const path of ['jobs','directory','marketplace']) {
    const page=read('dist/'+path+'.html');
    assert.match(page,/<h1>[^<]+<\/h1>/);
    assert.ok(page.includes('https://www.surveyorscout.com/'+path));
    assert.ok(page.includes('src="/src/index.js"'));
    assert.doesNotMatch(page,/\b(?:src|href)="\.\//);
  }
  assert.match(read('dist/item.html'),/name="robots" content="noindex"/);
  assert.match(read('dist/app.html'),/name="robots" content="noindex"/);
  assert.equal(existsSync(new URL('../dist/uploads/SurveyorScout-LSU.xlsx',import.meta.url)),false);
  assert.equal(existsSync(new URL('../dist/uploads/Land-Surveying-Jobs-Expanded.opml',import.meta.url)),true);
});
