// Event travel: trip dates, nearby airports, drive-or-fly, room blocks, booking links, and the AI "Ask" box
// (with a fake AI). No network.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import server,{schema} from '../server.js';
import {seedServerText} from './server-text.mjs';
import * as t from '../src/utils/travel.ts';
import {AIRPORTS} from '../src/data/airports.ts';

test('trip dates: arrive the day before, leave on the last day or the morning after a late finish',()=>{
  const one=t.tripDates({date:'2027-03-04'});
  assert.deepEqual([one.checkIn,one.checkOut,one.nights],['2027-03-03','2027-03-04',1]);
  const multi=t.tripDates({date:'2027-03-04',endDate:'2027-03-06'});
  assert.deepEqual([multi.checkIn,multi.checkOut,multi.nights],['2027-03-03','2027-03-06',3]);
  // Monday event: check in Sunday, across a month end.
  const monday=t.tripDates({date:'2027-03-01'});
  assert.equal(monday.checkIn,'2027-02-28');
  const late=t.tripDates({date:'2027-03-04',endDate:'2027-03-06',description:'Sessions run until 6:30 pm on Saturday.'});
  assert.equal(late.checkOut,'2027-03-07');assert.equal(late.late,true);
  assert.equal(t.tripDates({date:'2027-12-31',description:'Awards banquet to close the night.'}).checkOut,'2028-01-01');
  assert.equal(t.endsLate('Doors open 8 am, lunch at 12:30.'),false);
});

test('nearest airports, with a big hub kept in the list, and the drive-or-fly cutoff',()=>{
  const austin={lat:30.2672,lng:-97.7431};
  const near=t.nearestAirports(austin,AIRPORTS);
  assert.equal(near[0].code,'AUS');assert.ok(near[0].miles<15);assert.equal(near.length,3);
  // Small regional town: the nearest large hub within 150 miles makes the list.
  const bloomington={lat:40.4842,lng:-88.9937};
  const list=t.nearestAirports(bloomington,AIRPORTS);
  assert.deepEqual(list.map(a=>a.code),['BMI','PIA','MDW']);assert.ok(list[2].large);
  const phoenix={lat:33.4484,lng:-112.074},tucson={lat:32.2226,lng:-110.9747},tulsa={lat:36.154,lng:-95.9928};
  const short=t.driveEstimate(phoenix,tucson);
  assert.ok(short.suggestDrive);assert.ok(short.miles>100&&short.miles<200);
  assert.equal(t.driveEstimate(tulsa,austin).suggestDrive,false);
  assert.equal(t.formatDuration(358),'6 h');assert.equal(t.formatDuration(125),'2 h 5 min');
});

test('room blocks are pulled out of event descriptions',()=>{
  const a=t.extractRoomBlock('Join us in Austin. A room block is available at the Hilton Austin Downtown at $179/night. Use group code NSPS26 by May 1, 2027.');
  assert.deepEqual({hotel:a.hotel,code:a.code,rate:a.rate,deadline:a.deadline},{hotel:'Hilton Austin Downtown',code:'NSPS26',rate:'$179/night',deadline:'May 1, 2027'});
  const b=t.extractRoomBlock('Conference rate: Embassy Suites San Marcos, booking code TSPS. Cut-off date is 2/14.');
  assert.equal(b.hotel,'Embassy Suites San Marcos');assert.equal(b.code,'TSPS');assert.equal(b.deadline,'2/14');
  const c=t.extractRoomBlock('Discounted hotel rate available for attendees, see the registration page.');
  assert.ok(c&&!c.code&&!c.hotel);
  assert.equal(t.extractRoomBlock('A one-day CE course on boundary law. Lunch provided.'),null);
});

test('booking-site links carry the airports, dates and filters',()=>{
  const f=t.flightLinks({from:'PHX',to:'AUS',depart:'2027-03-03',ret:'2027-03-06',travellers:3,nonstop:true});
  const kayak=f.find(l=>l.id==='kayak-flights').url;
  assert.equal(kayak,'https://www.kayak.com/flights/PHX-AUS/2027-03-03/2027-03-06/3adults?sort=bestflight_a&fs=stops=0');
  assert.match(decodeURIComponent(f[0].url),/from PHX to AUS on 2027-03-03 through 2027-03-06 for 3 adults nonstop/);
  const h=t.hotelLinks({place:'Austin Convention Center',city:'Austin',state:'TX',checkIn:'2027-03-03',checkOut:'2027-03-06',maxPrice:180,radiusMiles:1});
  const booking=new URL(h.find(l=>l.id==='booking').url);
  assert.equal(booking.searchParams.get('checkin'),'2027-03-03');assert.equal(booking.searchParams.get('checkout'),'2027-03-06');
  assert.equal(booking.searchParams.get('nflt'),'price=USD-min-180-1');
  assert.match(decodeURIComponent(h[0].url),/hotels within 1 mile of Austin Convention Center, Austin, TX/);
  assert.ok(!h.some(l=>l.id==='airbnb'),'no Airbnb for a 3-night stay');
  assert.ok(t.hotelLinks({place:'',city:'Austin',state:'TX',checkIn:'2027-03-01',checkOut:'2027-03-06'}).some(l=>l.id==='airbnb'));
  // No link ever carries a price we made up: only the visitor's own budget appears.
  for(const l of [...f,...h])assert.ok(!/\$\d/.test(decodeURIComponent(l.url).replace('under $180','')),l.url);
});

function harness(reply){
  const db=new DatabaseSync(':memory:');db.exec(schema);seedServerText(db);
  const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),
    async all(){return {results:db.prepare(sql).all(...args)};},
    async first(){return db.prepare(sql).get(...args)||null;},
    async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});
  const calls=[];
  const env={DB:{prepare:sql=>query(sql),async batch(st){const r=[];for(const s of st)r.push(await s.run());return r;}},
    AI:{async chat(args){calls.push(args);return {content:typeof reply==='function'?reply(args):reply};}}};
  async function req(path,method='GET',body,user){
    const headers={'Content-Type':'application/json'};
    if(user){headers['x-websim-user-id']=user;headers['x-websim-username']=user;}
    const r=await server.fetch(new Request('https://example.test'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
    return {status:r.status,body:await r.json()};
  }
  return {req,calls};
}
const ASK={question:'Cheapest nonstop from Phoenix for me and 2 crew, hotel I can walk to under $180',
  event:{title:'TSPS Convention',venue:'Austin Convention Center',city:'Austin',state:'TX',date:'2027-03-04',endDate:'2027-03-06'},
  dates:{checkIn:'2027-03-03',checkOut:'2027-03-06'},origin:null,airports:{venue:[{code:'AUS',miles:8}],origin:[]}};

test('Ask turns a question into a structured search, needs sign-in, and never passes on prices',async()=>{
  const {req,calls}=harness(JSON.stringify({kind:'both',origin:{city:'Phoenix',state:'az'},travellers:3,nonstop:true,maxPrice:180,walk:true,
    arriveNightBefore:true,checkIn:null,checkOut:'2027-13-40',note:'Searching nonstops from PHX to AUS for 3. Fares start around $189 round trip. Stay within a mile of the venue.'}));
  const anon=await req('/api/travel/ask','POST',ASK);
  assert.equal(anon.status,401);assert.equal(calls.length,0);
  const r=await req('/api/travel/ask','POST',ASK,'u1');
  assert.equal(r.status,200);
  assert.deepEqual(r.body.search,{kind:'both',origin:{city:'Phoenix',state:'AZ'},travellers:3,nonstop:true,maxPrice:180,walk:true,arriveNightBefore:true,checkIn:null,checkOut:null});
  assert.equal(r.body.note,'Searching nonstops from PHX to AUS for 3. Stay within a mile of the venue.');
  assert.equal(r.body.live,false);
  const prompt=calls[0].messages.map(m=>m.content).join('\n');
  assert.match(prompt,/NO prices/);assert.match(prompt,/AUS \(8 mi\)/);assert.equal(calls[0].json,true);
});

test('Ask rejects a garbled AI answer and an event with no place',async()=>{
  const {req}=harness('not json at all');
  assert.equal((await req('/api/travel/ask','POST',ASK,'u1')).status,502);
  assert.equal((await req('/api/travel/ask','POST',{...ASK,event:{title:'Webinar',date:'2027-03-04'}},'u1')).status,400);
});

test('city lookup only takes "City, ST" in the US',async()=>{
  const {req}=harness('{}');
  assert.equal((await req('/api/travel/place?city=Paris&state=FR')).status,400);
});
