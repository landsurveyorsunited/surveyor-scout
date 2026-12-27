// Marvin streaming through a configured provider (Anthropic): SSE parsing and refusals. No network.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import server,{schema} from '../server.js';
import {seedServerText} from './server-text.mjs';

const db=new DatabaseSync(':memory:');db.exec(schema);seedServerText(db);
db.prepare("INSERT INTO kv_cache(key,value,updated_at) VALUES ('api_keys',?,?)").run(JSON.stringify({aiProvider:'anthropic',aiKey:'test-key'}),new Date().toISOString());
const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),
  async all(){return {results:db.prepare(sql).all(...args)};},
  async first(){return db.prepare(sql).get(...args)||null;},
  async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});
const env={DB:{prepare:sql=>query(sql),async batch(s){const r=[];for(const x of s)r.push(await x.run());return r;}},AI:{async chat(){throw new Error('builtin should not be used');}}};

const sse=(events)=>events.map(e=>`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
function mockFetch(body,seen){
  return async(url,init)=>{
    seen.push({url,body:JSON.parse(init.body)});
    // Split mid-event to check lines are reassembled across chunks.
    const chunks=[body.slice(0,37),body.slice(37,120),body.slice(120)];
    return new Response(new ReadableStream({start(c){for(const ch of chunks)c.enqueue(new TextEncoder().encode(ch));c.close();}}),{status:200,headers:{'content-type':'text/event-stream'}});
  };
}
async function ask(){
  const r=await server.fetch(new Request('https://example.test/api/ai/generate',{method:'POST',
    headers:{'Content-Type':'application/json','x-websim-user-id':'u1','x-websim-username':'u1'},
    body:JSON.stringify({stream:true,messages:[{role:'user',text:'Hi'},{role:'assistant',text:'Hello!'},{role:'user',text:'Shorter'}]})}),env);
  return (await r.text()).trim().split('\n').map(l=>JSON.parse(l));
}

test('Anthropic text deltas reach the chat in order',async()=>{
  const seen=[];const orig=globalThis.fetch;
  globalThis.fetch=mockFetch(sse([
    {type:'message_start',message:{id:'m'}},
    {type:'content_block_start',index:0,content_block:{type:'text',text:''}},
    {type:'content_block_delta',index:0,delta:{type:'text_delta',text:'A PLS is '}},
    {type:'content_block_delta',index:0,delta:{type:'text_delta',text:'a licensed surveyor.'}},
    {type:'message_delta',delta:{stop_reason:'end_turn'}},
    {type:'message_stop'},
  ]),seen);
  try{
    const lines=await ask();
    assert.equal(lines.map(l=>l.delta||'').join(''),'A PLS is a licensed surveyor.');
    assert.deepEqual(lines.at(-1),{done:true});
    const req=seen[0].body;
    assert.equal(req.stream,true);assert.equal(req.fallbacks,'default');
    assert.deepEqual(req.messages.map(m=>m.role),['user','assistant','user']);
    assert.match(req.system,/Marvin/);
  }finally{globalThis.fetch=orig;}
});

test('a refusal ends the stream with a friendly error',async()=>{
  const orig=globalThis.fetch;
  globalThis.fetch=mockFetch(sse([
    {type:'message_start',message:{id:'m'}},
    {type:'content_block_delta',index:0,delta:{type:'text_delta',text:'Partial'}},
    {type:'message_delta',delta:{stop_reason:'refusal'}},
  ]),[]);
  try{
    const lines=await ask();
    assert.match(lines.at(-1).error,/different way/);
  }finally{globalThis.fetch=orig;}
});
