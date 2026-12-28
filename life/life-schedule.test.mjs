import assert from 'node:assert/strict';
import * as E from './engine.mjs';
import {DB,calendar} from './life-schedule.mjs?v=26';
import {routePosition} from './navigation.mjs';
import {PLACES,NPCS,EVENTS} from './data.mjs';
const DAY=1440, epoch=Date.parse(DB.referenceDate+'T00:00:00Z');
const at=(date,h=8)=>Math.round((Date.parse(date+'T00:00:00Z')-epoch)/60000)+h*60;
const go=(s,t)=>assert(E.advance(s,t-s.minute));
const local=new Set(PLACES.map(p=>p.id));
const s=E.newState();
assert.equal(E.npcLocation(s,'father'),'home');assert.equal(E.npcLocation(s,'cc'),'davidHome');
assert.equal(calendar(s.minute).vacation,true);
go(s,at('2018-07-02',9));assert.equal(E.npcStatus(s,'cc').transit,true);
const from=E.place('davidHome').door,to=E.place('school').door;for(let k=0;k<=10;k++){const xy=routePosition(from,to,k/10);assert(xy&&E.walkable(...xy));}
go(s,s.minute+15);assert.equal(E.npcLocation(s,'cc'),'school');assert.equal(E.npcStatus(s,'cc').busy,false);
go(s,at('2018-09-17',10));assert.equal(E.npcStatus(s,'cc').busy,true);
s.met.push('cc');assert(!E.book(s,'cc','cafe',s.minute+60));
go(s,at('2018-09-17',15));assert(E.book(s,'cc','cafe',s.minute+120));
assert(E.addLifeCommitment(s,{id:'school-trip',npc:'cc',start:s.minute+100,end:s.minute+160,place:'school',activity:'학교 행사'}));assert.equal(s.appointments[0].status,'cancelled');
go(s,s.minute+120);assert.equal(E.npcStatus(s,'cc').activity,'학교 행사');
assert(!E.book(s,'cc','park',s.minute+30));
const snapshot=E.newState();const old={...snapshot,version:'0.2.1',training:9,minute:at('2023-10-01')};delete old.life;
const restored=E.restore({getItem:()=>JSON.stringify(old)});assert.equal(restored.training,9);assert.equal(restored.life.people.cc.phase,'model');assert.equal(restored.life.people.ines.city,'madrid');assert.equal(E.npcLocation(restored,'cc'),null);
assert.equal(E.dialogue({...restored,inside:null},'cc'),null);
assert(!E.book({...restored,met:['cc']},'cc','cafe',restored.minute+180));
const direct=E.newState(),daily=E.newState(),end=at('2030-07-02');
go(direct,end);
let samples=0;
for(let t=at('2018-07-03');t<=end;t+=DAY){
 go(daily,t);
 for(const id of NPCS.map(n=>n.id)){
  const r=E.npcStatus(daily,id);assert(r&&r.activity);
  if(r.city==='cadiz'&&r.place)assert(local.has(r.place),id+': '+r.place);
  if(r.city!=='cadiz')assert.equal(E.npcLocation(daily,id),null);
  samples++;
 }
}
assert.deepEqual(daily.life,direct.life);assert.equal(daily.life.people.cc.phase,'brandOwner');
assert.equal(daily.life.people.ines.phase,'sportsReporter');assert.equal(daily.life.people.ines.employer,'Marca');
assert.equal(daily.life.people.david.phase,'retired');assert.equal(daily.life.people.angelina.phase,'explore');
assert.equal(daily.life.people.father.phase,'dojoOwner');assert.equal(daily.completed.length,0);
assert.equal(new Set(daily.life.events.map(e=>e.id)).size,daily.life.events.length);
assert(!daily.life.events.some(e=>['david-coach','david-recover','ines-expertise','father-dojo-growth'].includes(e.id)));
const recovered=E.newState();assert(E.setLifeFact(recovered,'davidRecovered',true));go(recovered,end);
assert.equal(recovered.life.people.david.phase,'active');assert.equal(recovered.life.people.angelina.phase,'homemaker');
assert(E.setLifeFact(recovered,'davidRetire',true));assert.equal(recovered.life.people.angelina.phase,'explore');
assert(E.setLifeFact(recovered,'davidCoachOffer',true));assert.equal(recovered.life.people.david.phase,'retired');
assert(E.setLifeFact(recovered,'davidCoachAccepted',true));assert.equal(recovered.life.people.david.phase,'coach');
const store={v:null,getItem(){return this.v},setItem(k,v){this.v=v}};
assert(E.save(recovered,store));assert.deepEqual(E.restore(store),recovered);
assert(!E.advance(recovered,-1));assert(!E.advance(recovered,Infinity));
const bad=JSON.parse(store.v);bad.life.people.cc.phase='bad';assert.equal(E.restore({getItem:()=>JSON.stringify(bad)}).life.people.cc.phase,'brandOwner');
// Confirm each original story encounter can still occur at its venue in the first 21 days.
for(const e of EVENTS){
 const t=E.newState();let seen=false;
 for(let d=e.day||0;d<21&&!seen;d++)for(let h=8;h<=21;h++){
  t.minute=d*DAY+h*60+15;t.inside=e.place;t.completed=[...(e.requires||[])];
  if(E.npcLocation(t,e.npc)===e.place&&E.dialogue(t,e.npc)?.id===e.id){seen=true;break;}
 }
 assert(seen,e.id+' no longer reachable');
}
console.log('PASS: 12-year daily/jump equivalence, '+samples+' NPC daily samples, '+daily.life.events.length+' independent milestones, all original scenes reachable, commitments, conditional branches and legacy saves');
