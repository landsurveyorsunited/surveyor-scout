import test from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../ops/lp-site.mjs';
const base={id:'a',slug:'global-role',title:'Survey technician',description:'Professional geomatics work.',companyName:'Survey Co',employmentType:'Full-time',publishedAt:'2027-01-01T10:00:00Z',sourcing:{kind:'native'}};
async function pageOrFeed(job,path='/jobs/'+job.slug) {
  const fetchImpl=async url=>Response.json(new URL(url).pathname==='/api/jobs' ? {jobs:[job]} : {job});
  const res=await handle(new Request('https://www.surveyorscout.com'+path),{api:'https://fixture.invalid',fetchImpl});
  assert.equal(res.status,200);
  return res.text();
}
const posting=html=>JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'].find(x=>x['@type']==='JobPosting');

test('native global posting has explicit country and currency in JSON-LD and Indeed XML',async()=>{
 const job={...base,workLocation:{city:'Toronto',state:'ON',countryCode:'CA'},compensation:{type:'annual',min:60000,max:70000,currency:'CAD'}};
 const html=await pageOrFeed(job), schema=posting(html);
 assert.equal(schema.jobLocation.address.addressCountry,'CA');
 assert.equal(schema.baseSalary.currency,'CAD');
 assert.match(html,/CA-ON/);
 assert.match(html,/href="\/#\/job\/global-role\?utm_source=www"/,'apply remains hash app, not redirect loop');
 const xml=await pageOrFeed(job,'/jobs.xml');
 assert.match(xml,/<country><!\[CDATA\[CA\]\]><\/country>/);
 assert.match(xml,/<salary><!\[CDATA\[CAD/);
 assert.doesNotMatch(xml,/<country><!\[CDATA\[US\]\]>/);
});
test('unknown or conflicting country/currency is omitted rather than falsely inferred',async()=>{
 const job={...base,location:'London',countryCode:'ZZ',salaryRange:'$40,000-$50,000',isRemote:true};
 const html=await pageOrFeed(job), schema=posting(html);
 assert.equal(schema.jobLocation.address.addressCountry,undefined);
 assert.equal(schema.baseSalary,undefined);
 assert.equal(schema.applicantLocationRequirements,undefined);
 const xml=await pageOrFeed(job,'/jobs.xml');
 assert.doesNotMatch(xml,/<country>|<salary>/);
 const conflicting={...job,workLocation:{city:'London',countryCode:'GB'},countryCode:'US'};
 assert.equal(posting(await pageOrFeed(conflicting)).jobLocation.address.addressCountry,undefined);
});
test('native legacy US job still has verified US-convention country and USD pay',async()=>{
 const job={...base,location:'Austin, TX',salaryRange:'$60,000 - $72,000'};
 const schema=posting(await pageOrFeed(job));
 assert.equal(schema.jobLocation.address.addressCountry,'US');
 assert.equal(schema.baseSalary.currency,'USD');
 assert.match(await pageOrFeed(job,'/jobs.xml'),/<salary><!\[CDATA\[\$60,000 - \$72,000 per year\]\]><\/salary>/);
});
test('imported posting remains noindex and excluded from native aggregator feed',async()=>{
 const job={...base,sourcing:{kind:'imported'},workLocation:{city:'Toronto',state:'ON',countryCode:'CA'}};
 const html=await pageOrFeed(job);
 assert.equal(posting(html),undefined);
 assert.match(html,/content="noindex"/);
 assert.doesNotMatch(await pageOrFeed(job,'/jobs.xml'),/<job>/);
});
