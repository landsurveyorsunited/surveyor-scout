// Role welcome links: the URL parser the app uses, and /welcome/<role> on the Vercel site (ops/lp-site.mjs).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {handle} from '../ops/lp-site.mjs';
import {welcomeRoleFrom, WELCOME_ROLES} from '../src/data/welcomeRoles.ts';

const SITE='https://www.surveyorscout.com';
const indexHtml=readFileSync(new URL('../index.html',import.meta.url),'utf8');

test('welcomeRoleFrom reads /welcome/<role>, ?welcome= and #<role>, and nothing else',()=>{
  assert.equal(welcomeRoleFrom('/welcome/firm','',''),'firm');
  assert.equal(welcomeRoleFrom('/welcome/Employment/','',''),'employment');
  assert.equal(welcomeRoleFrom('/','?welcome=surveyor&utm_source=x',''),'surveyor');
  assert.equal(welcomeRoleFrom('/','','#public'),'public');
  assert.equal(welcomeRoleFrom('/','','#employment'),'employment');
  // Real app routes are left alone.
  assert.equal(welcomeRoleFrom('/','','#/surveyor'),null);
  assert.equal(welcomeRoleFrom('/','','#/surveyor/acme'),null);
  assert.equal(welcomeRoleFrom('/','','#/jobs'),null);
  assert.equal(welcomeRoleFrom('/welcome/admin','?welcome=recruiter','#lead'),null);
});

test('/welcome/<role> serves the app with that role\'s share tags',async()=>{
  const fetched=[];
  const fetchImpl=async url=>{fetched.push(String(url));return new Response(indexHtml);};
  for(const role of Object.keys(WELCOME_ROLES)){
    const r=await handle(new Request(`${SITE}/welcome/${role}`),{api:'https://api.test',fetchImpl});
    assert.equal(r.status,200);
    const html=await r.text();
    const s=WELCOME_ROLES[role].share;
    assert.match(html,/<head>\s*<base href="\/">/);
    assert.ok(html.includes(`<meta property="og:image" content="${SITE}${s.image}">`),role);
    assert.ok(html.includes(`<meta name="twitter:image" content="${SITE}${s.image}">`));
    assert.ok(html.includes(`<meta property="og:url" content="${SITE}/welcome/${role}">`));
    assert.ok(html.includes(`<link rel="canonical" href="${SITE}/welcome/${role}">`));
    assert.equal((html.match(/<title>/g)||[]).length,1);
    assert.equal((html.match(/property="og:title"/g)||[]).length,1);
    assert.ok(html.includes('<div id="root"'),'still the app');
    assert.ok(html.includes('og:image:width'),'size tags kept');
  }
  assert.ok(fetched.every(u=>u===`${SITE}/index.html`));
  // The four images exist.
  for(const role of Object.keys(WELCOME_ROLES))readFileSync(new URL(`..${WELCOME_ROLES[role].share.image}`,import.meta.url));
});

test('/welcome/<role> falls back safely when the page or role is missing',async()=>{
  const down=async()=>{throw new Error('offline');};
  const r=await handle(new Request(`${SITE}/welcome/firm`),{api:'https://api.test',fetchImpl:down});
  assert.equal(r.status,302);
  assert.equal(r.headers.get('location'),'/?welcome=firm');
  const u=await handle(new Request(`${SITE}/welcome/nope`),{api:'https://api.test',fetchImpl:down});
  assert.equal(u.status,302);
  assert.equal(u.headers.get('location'),'/');
  const p=await handle(new Request('https://preview.vercel.app/welcome/firm'),{api:'https://api.test',fetchImpl:async()=>new Response(indexHtml)});
  assert.equal(p.headers.get('x-robots-tag'),'noindex');
});
